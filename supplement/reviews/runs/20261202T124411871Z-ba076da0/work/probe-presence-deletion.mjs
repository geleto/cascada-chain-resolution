import path from 'node:path';import{pathToFileURL}from'node:url';import{isDeepStrictEqual}from'node:util';
const checkout=path.resolve(process.argv[2]),r=await import(pathToFileURL(path.join(checkout,'src/index.js'))),{ready,OrderedThenable}=await import(pathToFileURL(path.join(checkout,'test/ordered-thenable.js')));
const tick=()=>new Promise(setImmediate),failures=[],rows=[];
const watch=v=>{const s={pending:true};if(v?.then)v.then(value=>Object.assign(s,{pending:false,value}),error=>Object.assign(s,{pending:false,error}));else Object.assign(s,{pending:false,value:v});return s;};
function graph(v,seen=new Map()){if(!v||typeof v!=='object')return v;if(r.isPoisonError(v))return {error:v.kind};if(seen.has(v))return {ref:seen.get(v)};const id=seen.size;seen.set(v,id);return Array.isArray(v)?{id,array:Array.from({length:v.length},(_,i)=>i in v?graph(v[i],seen):'<hole>')}:{id,record:Object.fromEntries(Object.entries(v).map(([k,x])=>[k,graph(x,seen)]))};}
for(const mode of [0,1,2])for(const delivery of ['ready','sync','native','ordered'])for(const leafHole of [false,true])for(const observer of ['early','fresh','paired']){
 const ctx={execution:new r.Execution(),errorContext:'finite presence deletion'},gate=delivery==='ordered'?new OrderedThenable():Promise.withResolvers(),pending=delivery==='native'||delivery==='ordered';
 const child=new r.Chain({tag:'old'},ctx,mode),delivered=r.lookupPath(child,[],ctx),input=delivery==='ready'?delivered:delivery==='sync'?ready(delivered):gate.promise??gate;
 const b=leafHole?new Array(1):[input],a=[];a.push(a,b);
 const source=new r.Chain([a],ctx,mode),out=new r.Chain(r.run(source,[],'flat',[3],ctx,{}),ctx,mode),holders=[],reads=[];
 function observe(){const hold=r.capturePath(out,[0],ctx);holders.push(hold);reads.push(watch(r.lookupPath(hold,[],ctx)));}
 if(observer!=='fresh')observe();await tick();if(observer==='fresh'||observer==='paired')observe();await tick();
 const required=mode!==0||leafHole||!pending;
 if(reads.some(s=>s.pending===required))failures.push({stage:'boundary',mode,delivery,leafHole,observer,expected:required?'ready retained Array':'pending Complete validity',actual:reads.map(x=>x.pending?'pending':'ready')});
 const full=watch(r.export(out,[],ctx));await tick();
 if(pending&&!leafHole&&!full.pending)failures.push({stage:'opposite',mode,delivery,observer,expected:'export waits for retained payload',actual:graph(full.value)});
 if(pending){(gate.promise??gate).then(()=>r.assignPath(child,['tag'],'later',ctx));gate.resolve(delivered);}else r.assignPath(child,['tag'],'later',ctx);
 await tick();await tick();
 const expectedB=leafHole?new Array(1):[{tag:'old'}],expectedA=[];expectedA.push(expectedA,expectedB);
 const actual=graph(full.value),expected=graph([expectedA].flat(3));
 if(full.pending||!isDeepStrictEqual(actual,expected)||r.lookupPath(child,['tag'],ctx)!=='later')failures.push({stage:'values',mode,delivery,leafHole,observer,expected,actual});
 for(const h of [source,out,child,...holders])r.assignPath(h,[],null,ctx);
 rows.push({mode,delivery,leafHole,observer});
}
const points={};for(const [name,area,stage,expected]of[
 ['finite-presence-boundary','progress','boundary','A finite cycle retains a present pending leaf at depth zero without consuming it; Complete discovery gates remain intact'],
 ['finite-presence-export-opposite','progress','opposite','Full export still waits for the retained pending payload'],
 ['finite-presence-native-cow','ordering and repair','values','Every final finite graph equals native flat and preserves old captured values across a same-input FIFO alias write']]){
 const bad=failures.filter(f=>f.stage===stage);points[name]={area,expected,actual:JSON.stringify({programs:rows.length,failures:bad.length,samples:bad.slice(0,16)}),pass:!bad.length};
}console.log(JSON.stringify({checkout,points}));
