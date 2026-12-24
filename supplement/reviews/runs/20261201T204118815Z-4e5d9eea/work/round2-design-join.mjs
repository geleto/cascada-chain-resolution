import path from 'node:path';
import {pathToFileURL} from 'node:url';
const checkout=path.resolve(process.argv[2]),from=f=>pathToFileURL(path.join(checkout,f)).href;
const r=await import(from('src/index.js')),{ready,OrderedThenable}=await import(from('test/ordered-thenable.js'));
const tick=()=>new Promise(setImmediate),points={},healthy=[],failures=[],shapes=[];
const leaves=value=>value?.errors?value.errors.flatMap(leaves):r.isPoisonError(value)?[value]:[];
function signal(delivery,value){const gate=delivery==='ordered'?new OrderedThenable():Promise.withResolvers();return {gate,input:delivery==='ready'?value:delivery==='sync'?ready(value):gate.promise??gate};}
function observe(value){const state={status:value instanceof Promise?'pending':'ready',value:value instanceof Promise?undefined:value};Promise.resolve(value).then(v=>{state.status='ready';state.value=v},e=>{state.status='rejected';state.value=e});return state;}
for(const mode of [0,1,2])for(const delivery of ['ready','sync','native','ordered'])for(const kind of ['holes','nested','cycle','flag'])for(const method of ['join','toString']){
 const ctx={execution:new r.Execution(),errorContext:'shared join layout'},wrap=v=>new r.Chain(v,ctx,mode),control=signal(delivery,'Z');
 const cycle=['C'];cycle.push(cycle);
 const source=kind==='holes'?['A',,null,undefined,control.input]:kind==='nested'?[[1,,2],,control.input]:kind==='cycle'?[cycle,control.input]:[,control.input];
 const chain=wrap(r.import(source,ctx)),flag=kind==='flag'?r.validationError('flagged hole',ctx,r.ERROR_KIND.OperationInputFailed):undefined;
 if(flag)r.poisonPath(chain,[0],flag,ctx);
 const result=r.run(chain,[],method,method==='join'?['|']:[],ctx,{}),state=observe(result);
 const before=state.status;control.gate.resolve('Z');const value=await result;
 const native=kind==='holes'?['A',,null,undefined,'Z']:kind==='nested'?[[1,,2],,'Z']:kind==='cycle'?[cycle,'Z']:undefined;
 const expected=flag??native.join(method==='join'?'|':',');
 healthy.push({mode,delivery,kind,method,before,pass:value===expected,fatal:ctx.execution.fatalError===null});
}
for(const mode of [0,1,2])for(const delivery of ['ready','sync','native','ordered']){
 const ctx={execution:new r.Execution(),errorContext:'complete join reflection causes'},cause=new Error('first descriptor');
 const middle=r.validationError('middle poison',ctx,r.ERROR_KIND.OperationInputFailed),last=r.validationError('last poison',ctx,r.ERROR_KIND.OperationInputFailed),control=signal(delivery,last);
 let armed=false,failedReads=0;
 const raw=new Proxy([1,middle,control.input],{getOwnPropertyDescriptor(target,key){if(armed&&key==='0'){failedReads++;throw cause;}return Reflect.getOwnPropertyDescriptor(target,key);}});
 const chain=new r.Chain(r.import(raw,ctx),ctx,mode);armed=true;
 const result=r.run(chain,[],'join',['|'],ctx,{}),state=observe(result);await tick();
 const held=state.status;control.gate.resolve(last);const value=await result,found=leaves(value);
 const actual=found.map(e=>e===middle?'middle':e===last?'last':e.cause===cause?'reflection':String(e.kind)).sort();
 failures.push({mode,delivery,held,failedReads,actual,pass:actual.join(',')==='last,middle,reflection',wait:(delivery==='ready'||delivery==='sync')?held==='ready':held==='pending',fatal:ctx.execution.fatalError===null});
}
for(const mode of [0,1,2])for(const delivery of ['ready','native','ordered'])for(const add of [false,true]){
 const ctx={execution:new r.Execution(),errorContext:'join unresolved indexed extent'},chain=new r.Chain(['A'],ctx,mode),control=signal(delivery,add);
 const entry=r.enter(chain,[5],ctx,true,inner=>delivery==='ready'?(add?r.assignPath(inner,[],'Z',ctx):undefined):control.input.then(value=>value?r.assignPath(inner,[],'Z',ctx):undefined));
 const result=r.run(chain,[],'join',['|'],ctx,{}),state=observe(result);await tick();const held=state.status;
 control.gate.resolve(add);await entry;const value=await result;
 shapes.push({mode,delivery,add,held,actual:value,pass:value===(add?'A|||||Z':'A'),wait:delivery==='ready'?held==='ready':held==='pending',fatal:ctx.execution.fatalError===null});
}
function point(key,area,expected,actual,pass){points[key]={area,expected,actual:JSON.stringify(actual),pass};}
point('shared-join-sparse-values','representation and identity','96 sparse/nested/cyclic/flagged joins match native text or the captured exact flag',{cases:healthy.length,failures:healthy.filter(x=>!x.pass||!x.fatal)},healthy.length===96&&healthy.every(x=>x.pass&&x.fatal));
point('complete-conversion-causes','ordering and repair','each supported descriptor failure still collects independent middle and last poison leaves',{cases:failures.length,failures:failures.filter(x=>!x.pass||!x.fatal)},failures.length===12&&failures.every(x=>x.pass&&x.fatal));
point('later-conversion-still-waits','progress','a failed earlier descriptor cannot complete join before a required later conversion arrives',{cases:failures.length,failures:failures.filter(x=>!x.wait)},failures.every(x=>x.wait));
point('unresolved-shape-opposite','progress','18 indexed-entry shapes retain their required wait and final sparse separator count',{cases:shapes.length,failures:shapes.filter(x=>!x.pass||!x.wait||!x.fatal)},shapes.length===18&&shapes.every(x=>x.pass&&x.wait&&x.fatal));
point('descriptor-branch-calibration','work','the supported failing descriptor is actually reached in every Error-collection case',{failedReads:failures.map(x=>x.failedReads)},failures.every(x=>x.failedReads>0));
console.log(JSON.stringify({checkout,points}));
