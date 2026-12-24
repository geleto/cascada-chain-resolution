import path from 'node:path';
import {pathToFileURL} from 'node:url';
const checkout=process.argv[2];
const r=await import(pathToFileURL(path.join(checkout,'src/index.js')).href);
const {captureIdentity}=await import(pathToFileURL(path.join(checkout,'src/captured-identity.js')).href);
const {OrderedThenable}=await import(pathToFileURL(path.join(checkout,'test/ordered-thenable.js')).href);
const tick=()=>new Promise(setImmediate),cases=[],points={};
if(!global.gc)throw new Error('Run through evidence.mjs');
function setup(mode,history,delivery,winning) {
 const ctx={execution:new r.Execution(),errorContext:'search short-circuit release'},wrap=v=>new r.Chain(v,ctx,mode),clear=a=>r.assignPath(a,[],null,ctx);
 const held=Promise.withResolvers(),bound=delivery==='ordered'?new OrderedThenable():Promise.withResolvers();
 const payload={tag:'old'},alias=wrap(payload),original={k:1},owner=wrap(r.import(original,ctx)),before=wrap(r.lookupPath(owner,[],ctx));
 const entry=r.enter(owner,['absent'],ctx,true,()=>held.promise);
 const after=r.lookupPath(owner,[],ctx),needle=r.lookupPath(before,[],ctx);
 const key=captureIdentity(after,ctx),source=wrap(r.import([after,payload,winning?needle:{different:true}],ctx)),saved=history?wrap(r.lookupPath(source,[],ctx)):null;
 const result=r.run(source,[],'includes',[needle,bound.promise??bound],ctx,{});
 const state={kind:'pending'};
 if(result instanceof Promise)result.then(value=>Object.assign(state,{kind:'ready',value}));else Object.assign(state,{kind:'ready',value:result});
 const registered=key.cell.queries?.size??0;
 clear(source);clear(before);clear(owner);r.assignPath(alias,['tag'],'later',ctx);clear(alias);
 return {ctx,mode,history,delivery,winning,held,bound,entry,result,state,key,saved,registered,payload:new WeakRef(payload)};
}
for(const mode of [r.CHAIN_MODE.Complete,r.CHAIN_MODE.Sequential,r.CHAIN_MODE.Unordered])for(const history of [false,true])for(const delivery of ['native','ordered'])for(const winning of [false,true])cases.push(setup(mode,history,delivery,winning));
for(const c of cases)c.bound.resolve(0);
await tick();await tick();
const before=cases.map(c=>({mode:c.mode,history:c.history,delivery:c.delivery,winning:c.winning,registered:c.registered,queries:c.key.cell.queries?.size??0,state:c.state.kind,value:c.state.value}));
for(let i=0;i<16;i++){await tick();global.gc()}
const ownership=cases.map(c=>({mode:c.mode,history:c.history,delivery:c.delivery,winning:c.winning,retained:!!c.payload.deref()}));
points['later-hit-closes-identity-query']={area:'work',expected:'all winning searches register one comparison then detach it before the entry settles',actual:JSON.stringify(before.filter(c=>c.winning)),pass:before.filter(c=>c.winning).every(c=>c.registered===1&&c.queries===0&&c.state==='ready'&&c.value===true)};
points['unresolved-identity-opposite']={area:'progress',expected:'without a later hit every query remains pending and registered',actual:JSON.stringify(before.filter(c=>!c.winning)),pass:before.filter(c=>!c.winning).every(c=>c.registered===1&&c.queries===1&&c.state==='pending')};
points['shortcircuit-data-release']={area:'ownership',expected:'no historical holder releases payload while live histories preserve it',actual:JSON.stringify(ownership),pass:ownership.every(c=>c.retained===c.history)};
let values=true;
for(const c of cases){c.held.resolve();await c.entry;values&&=await c.result===true;if(c.saved)values&&=await r.lookupPath(c.saved,[1,'tag'],c.ctx)==='old'}
points['closed-and-live-query-final-values']={area:'ordering and repair',expected:'all final results true and live history old values preserved',actual:String(values),pass:values};
console.log(JSON.stringify({checkout,points}));
