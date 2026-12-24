import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual as eq} from 'node:util';
const checkout=path.resolve(process.argv[2]),from=p=>pathToFileURL(path.join(checkout,p)).href;
const {instrumentRuntime}=await import(from('test/runtime-transform.js'));
let phase='setup',counts={};
globalThis.indexStatusCount=key=>{const p=counts[phase]??={};p[key]=(p[key]??0)+1};
const calibrated=instrumentRuntime([
 ['refcounts.js',[
  ['function indexRegionPoint(version, owner, key, operationContext) {','function indexRegionPoint(version, owner, key, operationContext) { globalThis.indexStatusCount("indexed-point");'],
  ['function retireRefIndex(owner, operationContext) {','function retireRefIndex(owner, operationContext) { globalThis.indexStatusCount("retire-index");']
 ]],
 ['array-sequence-layout.js',[
  ['        const [part, source] = stack.pop()','        const [part, source] = stack.pop(); globalThis.indexStatusCount((read?"read-":"graph-")+(retain?"retain":"release"));']
 ]]
]);
const r=await import(from('src/index.js'));
const {getRefCounter}=await import(from('src/refcounts.js'));
const {ready,OrderedThenable}=await import(from('test/ordered-thenable.js'));
const tick=()=>new Promise(setImmediate),turn=async()=>{for(let i=0;i<3;i++)await tick()};
function hold(delivery){if(delivery==='ordered'){const p=new OrderedThenable();return {promise:p,resolve:v=>p.resolve(v)}}return Promise.withResolvers()}
function observed(value){let out={state:'pending'};Promise.resolve(value).then(v=>out={state:'fulfilled',value:v},error=>out={state:'rejected',error});return()=>out}
const rows=[],bad=[];
function requireRow(row,key,ok,actual){row[key]=ok;if(!ok)bad.push({row:row.id,key,actual})}
async function point(a,route,ctx,mode){
 if(route==='capture')return r.capturePath(a,[0],ctx,mode);
 if(route==='lookup')return new r.Chain(r.lookupPath(a,[0],ctx),ctx,mode);
 if(route==='at')return new r.Chain(r.run(a,[],'at',[0],ctx,{}),ctx,mode);
 const cursor=r.iterate(a,[],ctx,{windowEnd:1,onSkip(){}}),step=await cursor.next();
 await cursor.return();return step.value;
}
async function program({mode,receiving,indexed,route,delivery,order,n}){
 const row={id:{mode,receiving,indexed,route,delivery,order,n}};
 const ctx={execution:new r.Execution(),errorContext:'indexed point status'},wrap=(v,m=mode)=>new r.Chain(v,ctx,m);
 const child=[{tag:'old'}],alias=wrap(child),a=wrap(r.import([child,['B'],'C','D'],ctx));
 const controls=[],initial=[],error=r.validationError('own status',ctx,r.ERROR_KIND.OperationInputFailed),sentinel=r.validationError('index activator',ctx,r.ERROR_KIND.OperationInputFailed);
 counts={};
 const warm=()=>{
  if(!indexed)return false;
  const owner=wrap({array:r.lookupPath(a,[],ctx),sentinel});
  const result=r.hasError(owner,[],ctx);
  const actual=Boolean(getRefCounter(r.lookupPath(a,[],ctx),ctx));
  r.assignPath(owner,[],null,ctx);
  return result===true&&actual;
 };
 phase='issue';let indexedCount=0;
 for(let i=0;i<n;i++){
  const p=hold(delivery);controls.push(p);
  r.run(a,[],'copyWithin',[p.promise,0,2],ctx,{mutationScopeDepth:0});
  indexedCount+=Number(warm());
  const h=await point(a,route,ctx,receiving);initial.push(h);
  requireRow(row,'front-ready-'+i,r.lookupPath(h,[0,'tag'],ctx)==='old');
 }
 requireRow(row,'index-calibrated',!indexed||indexedCount===n,{indexedCount,n});
 phase='retire';for(const h of initial)r.assignPath(h,[],null,ctx);initial.length=0;
 await turn();global.gc();
 phase='reentry';const historical=await point(a,route,ctx,receiving);
 requireRow(row,'reentry-ready',r.lookupPath(historical,[0,'tag'],ctx)==='old');
 phase='status';const status=hold(delivery),cause=delivery==='ready'?error:delivery==='sync'?ready(error):status.promise;
 r.poisonPath(a,[0],cause,ctx);
 const raw=wrap(r.lookupPath(a,[0],ctx),receiving),at=wrap(r.run(a,[],'at',[0],ctx,{}),receiving);
 const saved=r.capturePath(a,[0],ctx,receiving),repaired=r.capturePath(a,[0],ctx,receiving);
 const cursor=r.iterate(a,[0],ctx,{windowEnd:1,onSkip(){}}),step=observed(cursor.next()),closing=observed(cursor.return());
 const rawRead=observed(r.lookupPath(raw,[],ctx)),atRead=observed(r.lookupPath(at,[],ctx)),savedRead=observed(r.lookupPath(saved,[],ctx));
 requireRow(row,'certain-own-status',r.isPoisoned(a,[0],ctx)===true&&r.hasError(a,[0],ctx)===true&&r.hasError(saved,[],ctx)===true);
 const selectedRepair=r.repairPath(repaired,[],ctx),liveRepair=r.repairPath(a,[0],ctx);
 requireRow(row,'repair-progress',selectedRepair===undefined&&liveRepair===undefined&&r.lookupPath(repaired,[0,'tag'],ctx)==='old'&&r.lookupPath(a,[0,0,'tag'],ctx)==='old');
 r.assignPath(alias,[0,'tag'],'alias-later',ctx);
 r.assignPath(a,[0,0,'tag'],'live-later',ctx);
 requireRow(row,'captured-cow',r.lookupPath(historical,[0,'tag'],ctx)==='old'&&r.lookupPath(repaired,[0,'tag'],ctx)==='old'&&r.lookupPath(alias,[0,'tag'],ctx)==='alias-later'&&r.lookupPath(a,[0,0,'tag'],ctx)==='live-later');
 await turn();
 requireRow(row,'close-immediate',closing().state==='fulfilled'&&closing().value.done===true);
 if(delivery==='native'||delivery==='ordered')requireRow(row,'own-cause-waits',rawRead().state==='pending'&&atRead().state==='pending'&&savedRead().state==='pending'&&step().state==='pending');
 phase='settle';if(delivery==='native'||delivery==='ordered')status.resolve(error);
 for(const p of order==='oldest'?controls:controls.toReversed())p.resolve(2);
 await turn();
 requireRow(row,'old-status-delivery',rawRead().value===error&&atRead().value===error&&savedRead().value===error&&step().state==='rejected'&&step().error===error);
 requireRow(row,'independent-repair',r.lookupPath(historical,[0,'tag'],ctx)==='old'&&r.lookupPath(repaired,[0,'tag'],ctx)==='old'&&r.lookupPath(a,[0,0,'tag'],ctx)==='live-later');
 r.repairPath(raw,[],ctx);r.repairPath(at,[],ctx);
 requireRow(row,'raw-error-not-repairable',r.lookupPath(raw,[],ctx)===error&&r.lookupPath(at,[],ctx)===error);
 const final=await r.export(a,[],ctx);
 requireRow(row,'final-copy-order',eq(final,[[{tag:'live-later'}],['B'],[{tag:'old'}],['B']])&&final[0]!==final[2]);
 phase='query';const freshHas=r.hasError(a,[],ctx),freshErrors=r.getErrors(a,[],ctx);
 requireRow(row,'repaired-query',freshHas===false&&freshErrors===null,{freshHas,freshErrors});
 phase='release';for(const h of [a,alias,historical,raw,at,saved,repaired])r.assignPath(h,[],null,ctx);await turn();
 row.counts=counts;rows.push(row);
}
for(const mode of [1,2])for(const receiving of [0,1,2])for(const indexed of [false,true])for(const route of ['lookup','at','capture','cursor'])for(const delivery of ['native','ordered'])for(const order of ['oldest','newest'])
 await program({mode,receiving,indexed,route,delivery,order,n:4});
// Ready and synchronous own-cause controls retain the same pending layout;
// only status delivery changes, so the own-status boundary remains calibrated.
for(const mode of [1,2])for(const indexed of [false,true])for(const route of ['lookup','at','capture','cursor'])for(const delivery of ['ready','sync'])
 await program({mode,receiving:mode,indexed,route,delivery,order:'oldest',n:1});
calibrated('optional-index status/publication coverage');
const check=(area,expected,match)=>({area,expected,actual:JSON.stringify({cases:rows.length,failures:bad.filter(b=>match(b.key))}),pass:!bad.some(b=>match(b.key))});
console.log(JSON.stringify({checkout,points:{
 'indexed-ready-point-publication':check('progress','Ready invariant front points remain available through optional indexing, holder retirement and re-entry',k=>k.startsWith('front-ready')||k==='reentry-ready'||k==='index-calibrated'),
 'pending-own-cause-opposite':check('progress','Known own poison supplies Boolean certainty while raw reads and an issued nested cursor await the causal Error; exact source/capture repair is already available',k=>['certain-own-status','repair-progress','own-cause-waits','close-immediate'].includes(k)),
 'indexed-capture-repair-order':check('ordering and repair','Captured status and data preserve their issuance version through independent repair, alias/live writes and both copy target settlement orders',k=>['old-status-delivery','independent-repair','raw-error-not-repairable','final-copy-order','repaired-query'].includes(k)),
 'indexed-point-cow':check('ownership','Every historical and repaired point keeps its old child while alias and live owner publish distinct later children',k=>k==='captured-cow'),
 'indexed-publication-calibration':{area:'work',expected:'Optional indexing reaches actual region-point publication; phase counters are retained for diagnosis, with known managed reader work not reclassified',actual:JSON.stringify(rows.map(x=>({id:x.id,counts:x.counts}))),pass:rows.some(x=>x.id.indexed&&Object.values(x.counts).some(p=>p['indexed-point']>0))}
}}));
