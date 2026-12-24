import path from 'node:path';import {pathToFileURL} from 'node:url';
const checkout=process.argv[2],from=p=>pathToFileURL(path.join(checkout,p)).href,r=await import(from('src/index.js'));
const {OrderedThenable,ready}=await import(from('test/ordered-thenable.js'));
const tick=()=>new Promise(setImmediate),rows=[],points={};
function observe(p,format=x=>x){let value='pending';Promise.resolve(p).then(v=>value=format(v),e=>value={rejected:e.kind??e.name});return()=>value}
async function run({mode,method,mutation,delivery,kept,ending,route,variant='initial'}){
 const ctx={execution:new r.Execution(),errorContext:'splice retained Error'},payload=r.validationError('payload',ctx,r.ERROR_KIND.OperationInputFailed),failure=r.validationError('count',ctx,r.ERROR_KIND.ScalarConversionFailed);
 const p=delivery==='ordered'?new OrderedThenable():Promise.withResolvers(),value=ending==='fail'?failure:ending,held=delivery==='native'||delivery==='ordered';
 const refinement=Promise.withResolvers();
 const source=new r.Chain(kept?[variant==='payload-arrives'?refinement.promise:payload,'B','C']:['A',payload,'C'],ctx,mode),old=r.capturePath(source,[],ctx);
 const direct=new r.Chain(r.run(source,[],method,[variant==='start-refines'?refinement.promise:1,held?(p.promise??p):delivery==='sync'?ready(value):value],ctx,mutation?{mutationScopeDepth:0}:{}),ctx,mode);
 const target=mutation?source:direct;
 const selected=route==='direct'?target:route==='capture'?r.capturePath(target,[],ctx,r.CHAIN_MODE.Complete):new r.Chain(r.lookupPath(target,[],ctx),ctx,r.CHAIN_MODE.Complete);
 const status=observe(r.hasError(selected,[],ctx)),exact=observe(r.getErrors(selected,[],ctx),x=>x===payload?'payload':x===failure?'count':x===null?'none':'compound');
 const removed=mutation?observe(r.hasError(direct,[],ctx)):undefined;
 if(variant!=='initial'){await tick();refinement.resolve(variant==='start-refines'?1:payload)}
 await tick();await tick();const during={status:status(),exact:exact(),removed:removed?.()};
 if(held)p.resolve(value);for(let i=0;i<3;i++)await tick();
 const after={status:status(),exact:exact(),removed:removed?.(),old:await r.getErrors(old,[],ctx)===payload};
 return {mode,method,mutation,delivery,kept,ending,route,variant,held,during,after};
}
for(const variant of ['start-refines','payload-arrives'])for(const [method,mutation] of [['splice',true],['splice',false],['toSpliced',false]])for(const delivery of ['native','ordered'])for(const route of ['direct','capture','lookup'])
 rows.push(await run({mode:r.CHAIN_MODE.Complete,method,mutation,delivery,route,ending:0,kept:true,variant}));
for(const mode of Object.values(r.CHAIN_MODE))for(const [method,mutation] of [['splice',true],['splice',false],['toSpliced',false]])for(const delivery of ['native','ordered'])for(const route of ['direct','capture','lookup']){
 for(const ending of [0,2,'fail'])rows.push(await run({mode,method,mutation,delivery,route,ending,kept:true}));
 rows.push(await run({mode,method,mutation,delivery,route,ending:2,kept:false}));
 for(const timing of ['ready','sync'])rows.push(await run({mode,method,mutation,delivery:timing,route,ending:0,kept:true}));
}
function record(id,area,expected,pass,actual){points[id]={area,expected,actual:typeof actual==='string'?actual:JSON.stringify(actual),pass}}
const positives=rows.filter(x=>x.held&&x.kept),opposite=rows.filter(x=>!x.kept),readyRows=rows.filter(x=>!x.held),mutating=rows.filter(x=>x.mutation&&x.kept&&x.ending!=='fail');
record('retained-prefix-certainty','progress','every retained-prefix query answers true while splice count remains held',positives.every(x=>x.during.status===true),positives.filter(x=>x.during.status!==true).map(({mode,method,mutation,delivery,route,variant,during})=>({mode,method,mutation,delivery,route,variant,during})));
record('removable-error-waits','progress','queries whose only Error may be removed wait, then answer false after count=2',opposite.every(x=>x.during.status==='pending'&&x.after.status===false),`${opposite.length} removable Error controls`);
record('ready-and-sync-controls','ordering and repair','ready and synchronous traces retain the prefix Error immediately',readyRows.every(x=>x.during.status===true&&x.after.exact==='payload'),`${readyRows.length} ready/synchronous traces`);
record('removed-result-distinct','representation and identity','a retained receiver Error does not make the successfully removed result erroneous',mutating.every(x=>x.after.removed===false),`${mutating.length} successful removed-result controls`);
record('final-causes-and-snapshots','ownership','all final queries match their requested edit and old captures retain the original Error',rows.every(x=>x.after.old&&x.after.status===(x.kept||x.ending==='fail')&&(x.ending==='fail'||x.after.exact===(x.kept?'payload':'none'))),`${rows.length} final traces`);
console.log(JSON.stringify({checkout,points}));
