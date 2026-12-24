import path from 'node:path';import {pathToFileURL} from 'node:url';
const checkout=path.resolve(process.argv[2]),from=f=>pathToFileURL(path.join(checkout,f));
const counts={};globalThis.ancestryHit=k=>counts[k]=(counts[k]??0)+1;
const {instrumentRuntime}=await import(from('test/runtime-transform.js'));
const hooks=[['function project(record, budget, spent, ancestry) {','project'],['function build(record, budget, spent, ancestry, key) {','build'],['function captureFlatInput(array, ctx, inspect) {','capture'],['function findFlatAncestor(ancestry, identity, work) {','ancestor']];
const calibrated=instrumentRuntime([['array-flat-stream.js',hooks.map(([s,k])=>[s,s+`globalThis.ancestryHit('${k}');`])]],true,from('src/'));
const r=await import(from('src/index.js')),{OrderedThenable}=await import(from('test/ordered-thenable.js'));
const tick=()=>new Promise(setImmediate),observe=v=>{const s={state:'pending'};Promise.resolve(v).then(value=>Object.assign(s,{state:'value',value}),error=>Object.assign(s,{state:'error',error}));return s};
const rows=[];
for(const mode of[1,2])for(const delivery of['native','ordered'])for(const write of[false,true])for(const [depth,warm,whole]of[[9,false,false],[Infinity,true,false],[Infinity,false,true]]){
 const c={mode,delivery,write,depth,warm,whole},ctx={execution:new r.Execution(),errorContext:'ancestry cache deletion'},gate=delivery==='ordered'?new OrderedThenable():Promise.withResolvers(),signal=gate.promise??gate;
 const failedRead=new Error('old index'),storage=[];let armed=false,reads=0;
 const original=new Proxy(storage,{ownKeys(target){if(armed&&whole){reads++;throw failedRead}return Reflect.ownKeys(target)},getOwnPropertyDescriptor(target,key){if(armed&&key==='0'){reads++;throw failedRead}return Reflect.getOwnPropertyDescriptor(target,key)}});
 const shared=['s',original];storage.push(shared,7);
 const wrap=v=>new r.Chain(v,ctx,mode),source=wrap(original),snapshot=wrap(r.lookupPath(source,[],ctx));
 const entry=r.enter(source,[1],ctx,true,inside=>signal.then(()=>{if(write)r.assignPath(inside,[],8,ctx)}));
 const entered=r.lookupPath(source,[],ctx),root=wrap(warm?[r.lookupPath(snapshot,[0],ctx),entered]:[entered]);
 armed=true;const output=wrap(r.run(root,[],'flat',[depth],ctx,{})),item=observe(r.lookupPath(output,[warm?4:1],ctx));
 await tick();
 const pending=depth===Infinity?item.state==='pending':item.state==='value'&&item.value.cause===failedRead;
 const prefix=r.lookupPath(output,[0],ctx)==='s',beforeReads=reads;
 gate.resolve();await entry;await tick();await tick();
 let got=item.value,preRepair=got;
 if(depth===Infinity&&!write&&warm&&mode===1){await r.repairPath(output,[4],ctx);got=await r.lookupPath(output,[4],ctx)}
 const expectCycle=depth===Infinity&&!write;
 const correct=item.state==='value'&&(expectCycle?got?.kind===r.ERROR_KIND.InvalidArrayOperation:got?.cause===failedRead);
 const flag=!expectCycle||!warm||mode!==1||preRepair?.cause===failedRead;
 const length=await r.lookupPath(output,['length'],ctx),expectedLength=whole?3:warm?write?7:6:4;
 rows.push({c,pending,prefix,beforeReads,reads,correct,flag,length,expectedLength,kind:got?.kind,cause:got?.cause?.message});
 for(const ch of[source,snapshot,root,output])r.assignPath(ch,[],null,ctx);
}
calibrated('ancestry cache counter hooks');
const make=(area,expected,predicate,test)=>{const selected=rows.filter(predicate),bad=selected.filter(x=>!test(x));return{area,expected,actual:JSON.stringify({cases:selected.length,failures:bad,rows:selected}),pass:bad.length===0}};
console.log(JSON.stringify({checkout,points:{
 'warmed-logical-backedge':make('ordering and repair','No-op alias must cut its logical back-edge before the old physical Array descriptor failure',x=>x.c.warm&&!x.c.write,x=>x.correct&&x.flag&&x.length===x.expectedLength),
 'effective-write-and-cold-opposite':make('ordering and repair','Effective writes keep the descriptor cause, cold no-op aliases still cut cycles, and finite depth never waits for logical identity',x=>!x.c.warm||x.c.write,x=>x.correct&&x.flag&&x.length===x.expectedLength),
 'ancestry-required-wait':make('progress','Infinity waits for identity while finite depth exposes its physical descriptor Error immediately',()=>true,x=>x.pending&&x.prefix&&(!x.c.whole||x.beforeReads===0)),
 'ancestry-measured-work':{area:'work',expected:'Entry ancestry checks and captured projections are both exercised',actual:JSON.stringify(counts),pass:counts.ancestor>0&&counts.project>counts.capture}
}}));
