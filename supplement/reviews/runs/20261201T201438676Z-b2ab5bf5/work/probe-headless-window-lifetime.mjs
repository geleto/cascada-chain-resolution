import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual as eq} from 'node:util';
const checkout=path.resolve(process.argv[2]),selectedCase=process.argv[3],from=f=>pathToFileURL(path.join(checkout,f)).href;
const copiedCandidate=selectedCase==='candidate-copy';
const r=await import(from('src/index.js'));
const {OrderedThenable,ready}=await import(from('test/ordered-thenable.js'));
const tick=()=>new Promise(setImmediate),points={},cases=[];
if(!global.gc)throw new Error('Run through evidence runner with --expose-gc');
function setup(mode,method,history,delivery,outcome){
 const ctx={execution:new r.Execution(),errorContext:'headless restricted interval'};
 const wrap=v=>new r.Chain(v,ctx,mode),clear=c=>r.assignPath(c,[],null,ctx);
 const A={tag:'HEADLESS_EXCLUDED_SENTINEL'},C={tag:'C-old'},raw=[C,'B',A,'D'];
 const aa=wrap(A),ca=wrap(C),base=wrap(r.import(raw,ctx));
 const saved=history==='full'?wrap(r.lookupPath(base,[],ctx)):history==='point'?wrap(r.lookupPath(base,[2],ctx)):null;
 const gate=delivery==='ordered'?new OrderedThenable():Promise.withResolvers();
 const cause=r.validationError('end failed',ctx,r.ERROR_KIND.OperationInputFailed),endValue=outcome==='fail'?cause:outcome;
 const end=delivery==='ready'?endValue:delivery==='sync'?ready(endValue):gate.promise??gate;
 const source=wrap(r.run(base,[],method,method==='copyWithin'?[0,copiedCandidate?2:1,end]:['F',0,end],ctx,{}));clear(base);
 const output=wrap(r.run(source,[],'slice',[0,1],ctx,{}));clear(source);
 const result=r.export(output,[],ctx);clear(output);
 const state={status:'pending'};Promise.resolve(result).then(value=>{state.status='fulfilled'},error=>{state.status='rejected'});
 r.assignPath(aa,['tag'],'A-later',ctx);r.assignPath(ca,['tag'],'C-later',ctx);clear(aa);clear(ca);
 return{ctx,mode,method,history,delivery,outcome,gate,cause,result,saved,state,
  child:new WeakRef(A),candidate:new WeakRef(C),raw:new WeakRef(raw)};
}
for(const mode of [1,2])for(const method of ['copyWithin','fill'])
for(const history of ['none','point','full'])for(const delivery of ['ready','sync','native','ordered'])for(const outcome of [0,2,4,'fail']){
 if((selectedCase==='copy-one'||copiedCandidate)&&method!=='copyWithin'||selectedCase==='fill-one'&&method!=='fill')continue;
 cases.push(setup(mode,method,history,delivery,outcome));
}
for(let i=0;i<16;i++){await tick();global.gc()}
const rows=cases.map(c=>({mode:c.mode,method:c.method,history:c.history,delivery:c.delivery,outcome:c.outcome,
 child:!!c.child.deref(),candidate:!!c.candidate.deref(),raw:!!c.raw.deref(),status:c.state.status}));
const excluded=rows.filter(c=>c.history==='none'),historical=rows.filter(c=>c.history!=='none'),pending=rows.filter(c=>['native','ordered'].includes(c.delivery));
function point(key,area,expected,actual,pass){points[key]={area,expected,actual:JSON.stringify(actual),pass};}
if(copiedCandidate) {
 const relevant=excluded.filter(c=>['native','ordered'].includes(c.delivery));
 point('live-copied-source-opposite','ownership','pending first-slot export retains interior A when its copied source is index2',
  {cases:relevant.length,failures:relevant.filter(c=>!c.child)},relevant.every(c=>c.child));
}else point('headless-window-excludes-interior','ownership','no-history first-slot export releases interior A while its bound stays pending',
 {cases:excluded.length,retained:excluded.filter(c=>c.child)},excluded.every(c=>!c.child));
point('historical-interior-opposite','ownership','all saved original points or full histories retain A',
 {cases:historical.length,failures:historical.filter(c=>!c.child)},historical.every(c=>c.child));
point('original-backing-collected','ownership','no original imported array remains without a historical holder',
 {cases:excluded.length,failures:excluded.filter(c=>c.raw)},excluded.every(c=>!c.raw));
point('pending-first-slot-waits','progress','every deferred first-slot export waits and retains genuine candidate C',
 {cases:pending.length,failures:pending.filter(c=>c.status!=='pending'||!c.candidate)},pending.every(c=>c.status==='pending'&&c.candidate));
const failures=[];
for(const c of cases){
 c.gate.resolve(c.outcome==='fail'?c.cause:c.outcome);
 const actual=await c.result,expected=c.outcome==='fail'?c.cause:c.outcome===0||copiedCandidate&&c.outcome===2?[{tag:'C-old'}]:[copiedCandidate?{tag:'HEADLESS_EXCLUDED_SENTINEL'}:c.method==='fill'?'F':'B'];
 const historical=c.saved?await r.lookupPath(c.saved,c.history==='full'?[2,'tag']:['tag'],c.ctx):'HEADLESS_EXCLUDED_SENTINEL';
 if(!eq(actual,expected)||historical!=='HEADLESS_EXCLUDED_SENTINEL')failures.push({mode:c.mode,method:c.method,history:c.history,delivery:c.delivery,outcome:c.outcome,actual,expected,historical});
}
point('headless-values-and-alias-captures','ordering and repair','all settled values/errors and historical tags match captured issuance order',
 {cases:cases.length,failures},!failures.length);
for(const c of cases){if(c.saved)r.assignPath(c.saved,[],null,c.ctx);c.saved=null;c.result=null;c.gate=null;}
for(let i=0;i<16;i++){await tick();global.gc()}
const leaks=cases.filter(c=>c.child.deref()||c.candidate.deref()).map(c=>({mode:c.mode,method:c.method,history:c.history,delivery:c.delivery,outcome:c.outcome}));
point('settled-headless-window-releases','ownership','all children collect after completion and last holder release',{cases:cases.length,failures:leaks},!leaks.length);
console.log(JSON.stringify({checkout,points}));
