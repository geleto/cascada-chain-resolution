import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
const checkout=path.resolve(process.argv[2]), from=p=>pathToFileURL(path.join(checkout,p)).href;
const r=await import(from('src/index.js'));
const {OrderedThenable,ready}=await import(from('test/ordered-thenable.js'));
const tick=()=>new Promise(setImmediate), rows=[];
function norm(v){
 if(r.isPoisonError(v))return {error:v.kind??v.name};
 if(v===undefined)return '<undefined>';
 if(Array.isArray(v))return Array.from({length:v.length},(_,i)=>i in v?norm(v[i]):'<hole>');
 if(v&&typeof v==='object')return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,norm(x)]));
 return v;
}
function seen(p){let state='<pending>';Promise.resolve(p).then(v=>state=norm(v),e=>state={rejected:norm(e)});return()=>state}
const methods=['splice','fill','copyWithin','sort','length'];
async function run({mode,method,scope,failed,delivery,close}){
 const ctx={execution:new r.Execution(),errorContext:'scope matrix'}, effects=[];
 const host=new r.ContextChain({log:r.externalState({note(x){effects.push(x)}})},ctx,{log:{}});
 const root=new r.Chain({scope:{a:[3,,1],tag:0},outside:'S'},ctx,mode), old=r.capturePath(root,[],ctx);
 const p=delivery==='ordered'?new OrderedThenable():Promise.withResolvers(), signal=p.promise??p;
 const value=failed?r.validationError('control',ctx,r.ERROR_KIND.OperationInputFailed):method==='sort'?((a,b)=>a-b):method==='length'?2:1;
 const arg=delivery==='ready'?value:delivery==='sync'?ready(value):signal;
 let operation;
 const opts={mutationScopeDepth:scope};
 if(method==='length')operation=r.assignPath(root,['scope','a','length'],arg,ctx,scope);
 else operation=r.run(root,['scope','a'],method,method==='splice'?[1,arg]:method==='fill'?['F',arg,3]:method==='copyWithin'?[0,arg,3]:[arg],ctx,opts);
 const directHolder=method==='length'?undefined:new r.Chain(operation,ctx,mode);
 const captured=r.capturePath(root,['scope','a'],ctx,r.CHAIN_MODE.Complete), cursor=r.iterate(captured,[],ctx);
 const step=seen(cursor.next().then(item=>{
  if(item.done)return 'done';
  r.run(host,['log'],'note',['body'],ctx,{mutationScopeDepth:1});
  return r.export(item.value,[],ctx);
 }));
 const closed=close?seen(cursor.return()):undefined;
 const tag=seen(r.assignPath(root,['scope','tag'],9,ctx));
 const slot=seen(r.assignPath(root,['scope','a',0],'W',ctx));
 const repaired=seen(r.repairPath(root,['scope','a'].slice(0,scope),ctx));
 const append=seen(r.run(root,['scope','a'],'push',['P'],ctx,{mutationScopeDepth:2}));
 const side=seen(r.assignPath(root,['outside'],'T',ctx));
 const output=seen(r.export(root,[],ctx));
 const original=seen(r.export(old,[],ctx));
 const direct=seen(directHolder?r.export(directHolder,[],ctx):undefined);
 await tick();await tick();
 const during={step:step(),effects:[...effects],tag:tag(),slot:slot(),repaired:repaired(),append:append(),side:side(),closed:closed?.()};
 if(delivery!=='ready'&&delivery!=='sync')p.resolve(value);
 for(let i=0;i<5;i++)await tick();
 // Mutation acknowledgements do not prove deferred publication. Compare the
 // actual data/effects and the methods' independently retained direct result.
 const after={step:step(),effects:[...effects],repaired:repaired(),append:append(),output:output(),old:original(),direct:direct()};
 await cursor.return();return {during,after};
}
let total=0;const gated=[],closed=[],old=[];
for(const mode of Object.values(r.CHAIN_MODE))for(const method of methods)for(const scope of [0,1,2])for(const failed of [false,true])for(const close of [false,true]){
 const key={mode,method,scope,failed,close}, reference=await run({...key,delivery:'ready'});
 for(const delivery of ['sync','native','ordered']){
  const current=await run({...key,delivery});total++;
  if(delivery!=='sync'&&(mode===r.CHAIN_MODE.Complete||method==='sort'||method==='length'))gated.push(current.during.step==='<pending>'&&current.during.effects.length===0);
  if(close)closed.push(isDeepStrictEqual(current.during.closed,{done:true}));
  old.push(isDeepStrictEqual(current.after.old,{scope:{a:[3,'<hole>',1],tag:0},outside:'S'}));
  if(!isDeepStrictEqual(current.after,reference.after))rows.push({...key,delivery,reference,current});
 }
}
console.log(JSON.stringify({checkout,points:{
 'scope-equivalence':{area:'ordering and repair',expected:'540 matching cursor, in-memory callback, repaired data and direct-result traces',actual:rows.length?JSON.stringify(rows):`${total} matching cursor, in-memory callback, repaired data and direct-result traces`,pass:total===540&&rows.length===0},
 'whole-scope-gate':{area:'progress',expected:'every applicable whole-scope gate withholds the requested item and callback while its control is held',actual:`${gated.filter(Boolean).length}/${gated.length} held gates`,pass:gated.length>0&&gated.every(Boolean)},
 'close-preserves-issued-step':{area:'method and cursor surface',expected:'local return finishes immediately while the outstanding step retains its original result',actual:`${closed.filter(Boolean).length}/${closed.length} closes and ${rows.length} trace differences`,pass:closed.every(Boolean)&&rows.length===0},
 'old-sparse-capture':{area:'representation and identity',expected:'all 540 old captures preserve values and the hole after later writes and repairs',actual:`${old.filter(Boolean).length}/${old.length} preserved`,pass:old.length===540&&old.every(Boolean)}
}}));
