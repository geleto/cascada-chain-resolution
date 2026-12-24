import path from'node:path';import{pathToFileURL}from'node:url';
const checkout=process.argv[2],url=p=>pathToFileURL(path.join(checkout,p)).href;
const {instrumentRuntime}=await import(url('test/runtime-transform.js'));
globalThis.rankShape={created:0,advanced:0,projected:0,shifted:0};
const verified=instrumentRuntime(new Map([['array-insertion-ranks.js',[
 ['constructor(groups, length, ctx) {','constructor(groups, length, ctx) { globalThis.rankShape.created++;'],
 ['this.next--','globalThis.rankShape.advanced++; this.next--'],
 ['for (let i = this.next; i >= this.target; i--) {','for (let i = this.next; i >= this.target; i--) { globalThis.rankShape.projected++;'],
 ['shifted(rank, offset) {','shifted(rank, offset) { globalThis.rankShape.shifted++;']
]]]));
const r=await import(url('src/index.js')),tick=()=>new Promise(setImmediate),cases=[],points={},fields=['index0','index','first','last','length','revindex0','revindex'];
async function setup(n,readers,reverse,keep){
 globalThis.rankShape={created:0,advanced:0,projected:0,shifted:0};
 const ctx={execution:new r.Execution(),errorContext:'numeric insertion ranks'},mode=r.CHAIN_MODE.Unordered,wrap=v=>new r.Chain(v,ctx,mode);
 const objects=Array.from({length:n+2},(_,i)=>({tag:'v'+i})),refs=objects.map(v=>new WeakRef(v));
 const source=wrap(r.import(objects.slice(0,2),ctx)),alias=wrap(objects[0]),gates=[];
 for(let i=0;i<n;i++){const gate=Promise.withResolvers();gates.push(gate);r.run(source,[],'splice',[gate.promise,0,objects[i+2]],ctx,{mutationScopeDepth:0})}
 const history=keep?r.capturePath(source,[],ctx):undefined,observations=[];
 for(let reader=0;reader<readers;reader++){
  const cursor=r.iterate(source,[],ctx,{metadata:fields});
  for(let i=0;i<n+2;i++){const item=await cursor.next();observations.push({tag:await r.lookupPath(item.value,['tag'],ctx),metadata:item.metadata});r.assignPath(item.value,[],null,ctx)}
  await cursor.return();
 }
 r.assignPath(alias,['tag'],'later',ctx);r.assignPath(alias,[],null,ctx);r.assignPath(source,[],null,ctx);
 return {n,readers,reverse,keep,ctx,gates,refs,history,observations,issue:{...globalThis.rankShape}};
}
for(const n of [8,16,32])for(const readers of [1,2])for(const reverse of [false,true])for(const keep of [false,true])cases.push(await setup(n,readers,reverse,keep));
for(let i=0;i<16;i++){await tick();global.gc()}
const ownership=cases.map(c=>({n:c.n,readers:c.readers,reverse:c.reverse,keep:c.keep,retained:c.refs.filter(x=>x.deref()).length}));
points['rank-shape-releases-data']={area:'ownership',expected:'numeric insertion ranks outlive payloads; a historical snapshot keeps every child',actual:JSON.stringify(ownership),pass:ownership.every(c=>c.retained===(c.keep?c.n+2:0))};
let correct=true;const measures=[];
for(const c of cases){
 globalThis.rankShape={created:0,advanced:0,projected:0,shifted:0};
 const order=c.reverse?[...c.gates].reverse():c.gates;for(const gate of order){gate.resolve(0);await tick()}
 const native=Array.from({length:c.n},(_,i)=>'v'+(c.n+1-i)).concat(['v0','v1']);
 for(const o of c.observations){const idx=native.indexOf(o.tag),rev=native.length-1-idx,expected={index0:idx,index:idx+1,first:idx===0,last:rev===0,length:native.length,revindex0:rev,revindex:rev+1};for(const[k,v]of Object.entries(o.metadata))correct&&=await v===expected[k]}
 if(c.history)correct&&=JSON.stringify((await r.export(c.history,[],c.ctx)).map(x=>x.tag))===JSON.stringify(native);
 measures.push({n:c.n,readers:c.readers,reverse:c.reverse,keep:c.keep,issue:c.issue,settle:{...globalThis.rankShape}});
}
const workBad=[];
for(const readers of [1,2])for(const reverse of [false,true])for(const keep of [false,true]){
 const group=measures.filter(x=>x.readers===readers&&x.reverse===reverse&&x.keep===keep);
 for(let i=1;i<group.length;i++)for(const phase of ['issue','settle'])for(const key of ['created','advanced','projected','shifted'])if(group[i][phase][key]>3*group[i-1][phase][key]+16)workBad.push({readers,reverse,keep,phase,key,previous:group[i-1][phase][key],current:group[i][phase][key]});
}
points['rank-history-work']={area:'work',expected:'nonzero rank work grows below 3x+16 when inserted history and delivered occurrences double',actual:JSON.stringify({measures,workBad}),pass:measures.every(x=>x.issue.created>0&&x.settle.advanced>0)&&workBad.length===0};
points['rank-captured-metadata']={area:'representation and identity',expected:'one and two readers preserve all old occurrence coordinates and aliases in both cut settlement orders',actual:JSON.stringify({cases:cases.length,correct}),pass:correct};
verified('rank shape instrument loaded');console.log(JSON.stringify({checkout,points}));
