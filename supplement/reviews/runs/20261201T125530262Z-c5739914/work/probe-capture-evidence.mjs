import path from 'node:path';import {pathToFileURL} from 'node:url';import {isDeepStrictEqual as eq} from 'node:util';
const checkout=process.argv[2],from=p=>pathToFileURL(path.join(checkout,p)).href,r=await import(from('src/index.js'));
const {OrderedThenable,ready}=await import(from('test/ordered-thenable.js'));
const tick=()=>new Promise(setImmediate),rows=[],points={};
function observe(p,format=x=>x){let value='pending';Promise.resolve(p).then(v=>value=format(v),e=>value={rejected:e});return()=>value}
for(const mode of Object.values(r.CHAIN_MODE))for(const depth of [0,1,2])for(const receive of Object.values(r.CHAIN_MODE))for(const delivery of ['ready','sync','native','ordered']){
 const ctx={execution:new r.Execution(),errorContext:'capture evidence'},source=new r.Chain({scope:{a:['A','B'],tag:0},side:'S'},ctx,mode),before=r.capturePath(source,['scope','a'],ctx,receive);
 const p=delivery==='ordered'?new OrderedThenable():Promise.withResolvers(),cause=r.validationError('held cause',ctx,r.ERROR_KIND.OperationInputFailed),scope=['scope','a'].slice(0,depth),held=delivery==='native'||delivery==='ordered';
 r.poisonPath(source,scope,held?(p.promise??p):delivery==='sync'?ready(cause):cause,ctx);
 const saved=r.capturePath(source,['scope','a'],ctx,receive);
 const status=observe(r.hasError(saved,[],ctx)),exact=observe(r.getErrors(saved,[],ctx),e=>e===cause?'same cause':e===null?'none':'other');
 const cursor=r.iterate(saved,[],ctx),step=observe(cursor.next(),s=>s.done?'done':'item');
 await cursor.return();
 r.repairPath(saved,[],ctx);
 const savedValue=observe(r.export(saved,[],ctx),v=>v===cause?'same cause':v);
 r.assignPath(source,['scope','a',0],'blocked',ctx);
 const repair=observe(r.repairPath(source,scope,ctx),()=> 'done');
 r.assignPath(source,['scope','a',1],'later',ctx);
 const sourceValue=observe(r.export(source,[],ctx));
 await tick();await tick();
 const during={status:status(),exact:exact(),saved:savedValue(),repair:repair(),source:sourceValue(),step:step()==='pending'?'pending':step().rejected===cause?'same cause':step()};
 if(held)p.resolve(cause);for(let i=0;i<3;i++)await tick();
 rows.push({mode,depth,receive,delivery,held,during,after:{status:status(),exact:exact(),saved:savedValue(),source:sourceValue(),step:step()?.rejected===cause?'same cause':step(),old:await r.export(before,[],ctx)}});
}
const ancestor=rows.filter(x=>x.held&&x.depth<2),own=rows.filter(x=>x.held&&x.depth===2), expected={scope:{a:['A','later'],tag:0},side:'S'};
function record(id,area,expected,pass,actual){points[id]={area,expected,actual:typeof actual==='string'?actual:JSON.stringify(actual),pass}}
record('ancestor-certainty-before-cause','progress','all 36 strict-ancestor captures prove hasError true before the held cause',ancestor.length===36&&ancestor.every(x=>x.during.status===true),ancestor.map(x=>({mode:x.mode,receive:x.receive,depth:x.depth,delivery:x.delivery,status:x.during.status})));
record('own-placement-certainty-control','progress','all 18 own-placement captures prove hasError true and expose repaired data before the cause',own.length===18&&own.every(x=>x.during.status===true&&eq(x.during.saved,['A','B'])),own.map(x=>({mode:x.mode,receive:x.receive,delivery:x.delivery,status:x.during.status,saved:x.during.saved})));
record('repair-and-issued-step','ordering and repair','108 cases preserve exact old failure, blocked write, repaired data and later parent write',rows.length===108&&rows.every(x=>x.after.exact==='same cause'&&x.after.step==='same cause'&&eq(x.after.source,expected)&&eq(x.after.saved,x.depth===2?['A','B']:'same cause')&&(!x.held||x.during.exact==='pending'&&x.during.step==='pending'&&x.during.repair==='done'&&eq(x.during.source,expected))),rows.filter(x=>x.after.exact!=='same cause'||x.after.step!=='same cause'||!eq(x.after.source,expected)||!eq(x.after.saved,x.depth===2?['A','B']:'same cause')));
record('earlier-capture-isolation','ownership','all earlier captures retain [A,B] through repairs and later source writes',rows.every(x=>eq(x.after.old,['A','B'])),`${rows.length} earlier captures checked`);
const deferred=[];
for(const mode of Object.values(r.CHAIN_MODE))for(const length of [0,1])for(const delivery of ['native','ordered']){
 const ctx={execution:new r.Execution(),errorContext:'deferred child selection'},end=Promise.withResolvers(),index=delivery==='ordered'?new OrderedThenable():Promise.withResolvers();
 const input=new r.Chain(['A'],ctx,r.CHAIN_MODE.Unordered),array=new r.Chain(r.run(input,[],'slice',[0,end.promise],ctx,{}),ctx,mode);
 const result=new r.Chain(r.run(array,[],'with',[index.promise??index,'X'],ctx,{}),ctx,mode);
 const child=r.capturePath(result,[0],ctx,mode),known=observe(r.hasError(child,[],ctx)),exact=observe(r.getErrors(child,[],ctx),x=>r.isPoisonError(x)?'error':'other');
 const before=known(),cause=r.validationError('index',ctx,r.ERROR_KIND.OperationInputFailed);index.resolve(cause);await tick();await tick();
 const during={known:known(),exact:exact()};end.resolve(length);for(let i=0;i<3;i++)await tick();
 deferred.push({mode,length,delivery,before,during,after:{known:known(),exact:exact()}});
}
record('deferred-selection-certainty','progress','all 12 captured children receive established Boolean failure while exact selection stays pending',deferred.every(x=>x.before==='pending'&&x.during.known===true&&x.during.exact==='pending'&&x.after.known===true&&x.after.exact==='error'),deferred);
console.log(JSON.stringify({checkout,points}));
