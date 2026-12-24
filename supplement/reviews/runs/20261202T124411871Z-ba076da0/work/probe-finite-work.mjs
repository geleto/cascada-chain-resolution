import path from'node:path';import{pathToFileURL}from'node:url';import{registerHooks}from'node:module';
const checkout=path.resolve(process.argv[2]),plain=process.argv[3]==='plain',counts={},anchors={};
globalThis.__flatReviewCount=k=>counts[k]=(counts[k]??0)+1;
if(!plain)registerHooks({load(url,context,nextLoad){const v=nextLoad(url,context);if(url!==pathToFileURL(path.join(checkout,'src/array-flat.js')).href)return v;let source=String(v.source);for(const[key,anchor]of Object.entries({receive:'    receive(array, depth) {',extend:'    extend(node) {',initialize:'    initialize(node) {',capture:'function finiteFlatLayout(array, depth, spent, work, read, output) {',substitute:'    function substitute(word, replacement, memo) {',initial:'    function initial(node, n) {'})){if(source.split(anchor).length!==2)throw Error('Anchor '+key);anchors[key]=true;source=source.replace(anchor,anchor+' globalThis.__flatReviewCount('+JSON.stringify(key)+');');}return{...v,source};}});
const r=await import(pathToFileURL(path.join(checkout,'src/index.js'))),{OrderedThenable}=await import(pathToFileURL(path.join(checkout,'test/ordered-thenable.js'))),tick=()=>new Promise(setImmediate);
const snapshot=()=>({...counts}),delta=(a,b)=>Object.fromEntries(Object.keys({...a,...b}).map(k=>[k,(b[k]??0)-(a[k]??0)])),rows=[],bad=[];
for(const mode of [0,1,2])for(const readers of [0,1,3])for(const delivery of ['native','ordered'])for(const depth of [2**20,2**21,2**22]){
 const ctx={execution:new r.Execution(),errorContext:'finite work'},gate=delivery==='ordered'?new OrderedThenable():Promise.withResolvers(),a=[];a.push(a);
 const source=new r.Chain([a],ctx,mode),pre=snapshot(),out=new r.Chain(r.run(source,[],'flat',[gate.promise??gate],ctx,{}),ctx,mode),holders=[];
 for(let i=0;i<readers;i++)holders.push(r.capturePath(out,[0],ctx));const issue=delta(pre,snapshot()),s=snapshot();gate.resolve(depth);await tick();await tick();const settle=delta(s,snapshot()),o=snapshot();
 const length=await r.lookupPath(out,['length'],ctx),item=r.capturePath(out,[0],ctx),identity=await r.run(new r.Chain([r.lookupPath(item,[],ctx)],ctx,mode),[],'includes',[r.lookupPath(source,[0],ctx)],ctx,{});
 for(const h of holders)if(await r.lookupPath(h,['length'],ctx)!==1)bad.push({stage:'values',mode,readers,delivery,depth});
 const observe=delta(o,snapshot()),z=snapshot();for(const h of [source,out,item,...holders])r.assignPath(h,[],null,ctx);await tick();const release=delta(z,snapshot());
 if(length!==1||identity!==true)bad.push({stage:'values',mode,readers,delivery,depth,length,identity});rows.push({mode,readers,delivery,depth,issue,settle,observe,release});
}
const series=[];for(const mode of[0,1,2])for(const readers of[0,1,3])for(const delivery of['native','ordered'])for(const phase of['issue','settle','observe','release'])for(const key of Object.keys(anchors)){
 const visits=rows.filter(x=>x.mode===mode&&x.readers===readers&&x.delivery===delivery).map(x=>x[phase][key]??0),pass=visits[1]<=visits[0]*2+16&&visits[2]<=visits[1]*2+16;series.push({mode,readers,delivery,phase,key,visits,pass});
}
const failed=series.filter(s=>!s.pass),active=plain||Object.keys(anchors).length===6&&counts.capture>0&&counts.substitute>0;
console.log(JSON.stringify({checkout,points:{
 'finite-compact-values':{area:'ordering and repair',expected:'54 million-depth singleton cyclic programs retain one exact aliased output and historical holders',actual:JSON.stringify({programs:rows.length,failures:bad}),pass:rows.length===54&&!bad.length},
 'finite-compact-work':{area:'work',expected:'Counted finite graph expansion stays bounded across million-depth doublings; zero counters are retained separately by phase',actual:JSON.stringify({plain,anchors,totals:counts,series:series.length,failed,samples:series.filter(s=>s.mode===1&&s.readers===1&&s.delivery==='native')}),pass:active&&!failed.length}
}}));
