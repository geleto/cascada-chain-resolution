import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual as eq} from 'node:util';
const checkout=path.resolve(process.argv[2]),from=p=>pathToFileURL(path.join(checkout,p)).href;
const r=await import(from('src/index.js')),{getRefCounter}=await import(from('src/refcounts.js'));
const {OrderedThenable}=await import(from('test/ordered-thenable.js'));
const tick=()=>new Promise(setImmediate),turn=async()=>{for(let i=0;i<3;i++)await tick()};
function hold(kind){if(kind==='ordered'){const p=new OrderedThenable();return {promise:p,resolve:v=>p.resolve(v)}}return Promise.withResolvers()}
function watch(p){let out={state:'pending'};Promise.resolve(p).then(value=>out={state:'fulfilled',value},error=>out={state:'rejected',error});return()=>out}
const rows=[],failures=[];
async function run(key){
 const {mode,receiving,indexed,route,delivery,cycle,failed,order}=key,ctx={execution:new r.Execution(),errorContext:'child index retirement'};
 const wrap=(v,m=mode)=>new r.Chain(v,ctx,m),data=hold(delivery),target=hold(delivery),status=hold(delivery);
 const payloadError=r.validationError('payload',ctx,r.ERROR_KIND.OperationInputFailed),flag=r.validationError('flag',ctx,r.ERROR_KIND.OperationInputFailed);
 const child={tag:'old',payload:data.promise};if(cycle)child.self=child;
 const alias=wrap(child),a=wrap(r.import([child,child,'C','D'],ctx));
 const row={...key};const check=(name,pass,actual)=>{row[name]=pass;if(!pass)failures.push({key,name,actual})};
 r.run(a,[],'copyWithin',[target.promise,0,2],ctx,{mutationScopeDepth:0});
 if(indexed){
  const activate=wrap({array:r.lookupPath(a,[],ctx),flag});
  check('index-active',r.hasError(activate,[],ctx)===true&&Boolean(getRefCounter(r.lookupPath(a,[],ctx),ctx)));
  r.assignPath(activate,[],null,ctx);
 }
 let saved;
 if(route==='capture')saved=r.capturePath(a,[0],ctx,receiving);
 else if(route==='lookup')saved=wrap(r.lookupPath(a,[0],ctx),receiving);
 else if(route==='at')saved=wrap(r.run(a,[],'at',[0],ctx,{}),receiving);
 else {const cursor=r.iterate(a,[],ctx,{windowEnd:1,onSkip(){}});saved=(await cursor.next()).value;await cursor.return()}
 check('ready-tag',r.lookupPath(saved,['tag'],ctx)==='old');
 const sourceQuery=watch(r.hasError(a,[],ctx)),pointQuery=watch(r.getErrors(saved,[],ctx));
 r.poisonPath(a,[0],status.promise,ctx);
 const statusCapture=r.capturePath(a,[0],ctx,receiving),oldFlag=watch(r.lookupPath(statusCapture,[],ctx));
 check('certain-flag',r.hasError(statusCapture,[],ctx)===true&&r.isPoisoned(a,[0],ctx)===true);
 check('repair-without-cause',r.repairPath(a,[0],ctx)===undefined&&r.lookupPath(a,[0,'tag'],ctx)==='old');
 r.assignPath(a,[],['replacement'],ctx);
 r.assignPath(alias,['tag'],'alias-later',ctx);r.assignPath(alias,['payload'],'alias-payload',ctx);
 if(cycle)r.assignPath(alias,['self'],null,ctx);
 check('supersession-query',r.hasError(a,[],ctx)===false&&r.getErrors(a,[],ctx)===null&&r.hasError(alias,[],ctx)===false);
 check('captured-old-tag',r.lookupPath(saved,['tag'],ctx)==='old');
 await turn();global.gc();await turn();
 check('payload-opposite',sourceQuery().state==='pending'&&pointQuery().state==='pending'&&oldFlag().state==='pending');
 if(order==='target-first')target.resolve(2);else data.resolve(failed?payloadError:'healthy');
 await turn();
 check('live-stays-replaced',eq(r.export(a,[],ctx),['replacement'])&&r.lookupPath(alias,['payload'],ctx)==='alias-payload');
 if(order==='target-first')data.resolve(failed?payloadError:'healthy');else target.resolve(2);
 status.resolve(flag);await turn();
 check('old-query-delivery',sourceQuery().state==='fulfilled'&&sourceQuery().value===failed&&pointQuery().state==='fulfilled'&&pointQuery().value===(failed?payloadError:null),{source:sourceQuery().state,sourceValue:sourceQuery().value,point:pointQuery().state});
 check('old-status-delivery',oldFlag().state==='fulfilled'&&oldFlag().value===flag);
 check('final-cow',r.lookupPath(saved,['tag'],ctx)==='old'&&r.lookupPath(saved,['payload'],ctx)===(failed?payloadError:'healthy')&&r.lookupPath(alias,['tag'],ctx)==='alias-later'&&eq(r.export(a,[],ctx),['replacement']));
 if(cycle){const out=failed?undefined:r.export(saved,[],ctx);check('cycle-identity',failed||out.self===out)}
 r.repairPath(statusCapture,[],ctx);
 check('captured-flag-repair',r.lookupPath(statusCapture,['tag'],ctx)==='old'&&r.getErrors(statusCapture,[],ctx)===(failed?payloadError:null));
 for(const h of [a,alias,saved,statusCapture])r.assignPath(h,[],null,ctx);
 await turn();rows.push(row);
}
for(const mode of [1,2])for(const receiving of [0,1,2])for(const indexed of [false,true])for(const route of ['lookup','at','capture','cursor'])for(const delivery of ['native','ordered'])for(const cycle of [false,true])for(const failed of [false,true])for(const order of ['target-first','payload-first'])
 await run({mode,receiving,indexed,route,delivery,cycle,failed,order});
const point=(area,expected,keys)=>({area,expected,actual:JSON.stringify({cases:rows.length,failures:failures.filter(x=>keys.includes(x.name))}),pass:!failures.some(x=>keys.includes(x.name))});
console.log(JSON.stringify({checkout,points:{
 'child-index-and-payload-progress':point('progress','Ready tags and exact repair progress while nested payload, shape and old own-cause observations keep their genuine dependencies',['index-active','ready-tag','certain-flag','repair-without-cause','payload-opposite']),
 'child-query-capture-order':point('ordering and repair','Earlier Error queries retain captured child/payload and status after current source supersession, for both target/payload delivery orders',['supersession-query','live-stays-replaced','old-query-delivery','old-status-delivery','captured-flag-repair']),
 'child-index-cow-and-cycles':point('representation and identity','Indexed and unindexed child captures preserve old tags, payload values and self-cycle identity against alias writes',['captured-old-tag','final-cow','cycle-identity'])
}}));
