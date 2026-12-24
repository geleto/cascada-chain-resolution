import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
const checkout = process.argv[2];
const from = rel=>pathToFileURL(path.join(checkout,rel)).href;
const r=await import(from('src/index.js'));
const {OrderedThenable,ready}=await import(from('test/ordered-thenable.js'));
const points={}, tick=()=>new Promise(setImmediate), held='pending';
function record(id,area,expected,actual) {const show=v=>typeof v==='string'?v:JSON.stringify(v);points[id]={area,expected:show(expected),actual:show(actual),pass:isDeepStrictEqual(expected,actual)}}
function observer(value) { let state=held; Promise.resolve(value).then(v=>state=v,e=>state={rejected:e.message}); return ()=>state }
function control(delivery){if(delivery==='ordered'){const p=new OrderedThenable();return {promise:p,resolve:v=>p.resolve(v)}}return Promise.withResolvers()}
async function run({mode,delivery,timing='early',start=2,mutation=false,reader='point',ending=0}) {
 const ctx={execution:new r.Execution(),errorContext:'copy refinement'};
 const wrap=v=>new r.Chain(v,ctx,mode), call=(a,m,args=[],facts={})=>r.run(a,[],m,args,ctx,facts);
 const p=control(delivery),q=control(delivery), a=wrap(['A','B','C','D']);
 const previous=wrap(r.lookupPath(a,[],ctx));
 const allReady=delivery==='ready'||delivery==='sync';
 call(a,'splice',[allReady?(delivery==='sync'?ready(start):start):p.promise,allReady?(delivery==='sync'?ready(ending):ending):q.promise],{mutationScopeDepth:0});
 const result=call(a,'copyWithin',[0,1,2],mutation?{mutationScopeDepth:0}:{});
 const out=mutation?a:wrap(result);
 const issue=()=>observer(reader==='point'?r.lookupPath(out,[0],ctx):r.export(wrap(call(out,'slice',[0,2])),[],ctx));
 let early;if(timing!=='fresh')early=issue();
 if(!allReady)p.resolve(start);
 await tick();
 let fresh;if(timing!=='early')fresh=issue();
 await tick();
 const during={early:early?.(),fresh:fresh?.()};
 if(!allReady)q.resolve(ending);
 await tick();
 const after=early?early():fresh();
 return {during,after,old:await r.export(previous,[],ctx)};
}
const failures=[],opposites=[],finals=[],readyResults=[],freshResults=[],combined=[];
for(const mode of [r.CHAIN_MODE.Sequential,r.CHAIN_MODE.Unordered])
 for(const delivery of ['native','ordered'])for(const mutation of [false,true])for(const reader of ['point','crop']) {
 const label={mode,delivery,mutation,reader};
 const expected=reader==='point'?'B':['B','B'];
 const early=await run({...label});
 failures.push({...label,expected,actual:early.during.early});
 finals.push({pass:isDeepStrictEqual(early.after,expected)&&isDeepStrictEqual(early.old,['A','B','C','D'])});
 const fresh=await run({...label,timing:'fresh'});
 freshResults.push(isDeepStrictEqual(fresh.during.fresh,expected));
 const both=await run({...label,timing:'both'});
 combined.push({...label,early:both.during.early,fresh:both.during.fresh});
 const opposite=await run({...label,start:0,ending:1});
 opposites.push(opposite.during.early===held && isDeepStrictEqual(opposite.after,reader==='point'?'C':['C','C']));
 for(const d of ['ready','sync']) {
   const v=await run({...label,delivery:d});readyResults.push(isDeepStrictEqual(v.during.early,expected));
 }
}
record('refined-copy-delivers','progress','all 16 earlier readers deliver the determined copied prefix',failures.every(x=>isDeepStrictEqual(x.actual,x.expected))?'all 16 earlier readers deliver the determined copied prefix':failures);
record('ambiguous-source-waits','progress',true,opposites.every(Boolean));
record('fresh-reader-delivers','progress',true,freshResults.every(Boolean));
record('ready-and-sync-reference','ordering and repair',true,readyResults.every(Boolean));
record('settled-values-and-old-capture','representation and identity',true,finals.every(x=>x.pass));
console.log(JSON.stringify({checkout,points,combined}));
