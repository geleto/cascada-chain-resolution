import path from 'node:path';
import {pathToFileURL} from 'node:url';
const checkout=process.argv[2],r=await import(pathToFileURL(path.join(checkout,'src/index.js')).href);
const tick=()=>new Promise(setImmediate),points={},cases=[];
if(!global.gc)throw new Error('run via evidence runner with --expose-gc');
function setup(mode,saved,reverse){
 const ctx={execution:new r.Execution(),errorContext:'last-use ownership'},wrap=v=>new r.Chain(v,ctx,mode),call=(a,m,args=[])=>r.run(a,[],m,args,ctx,{});
 // Imported storage cannot become writable backing for these result views.
 // This excludes the explicitly permitted whole-native-backing retention.
 const tail=Promise.withResolvers();const child={tag:'old'},other=wrap(child),base=wrap(r.import([child,'B'],ctx));
 const joined=wrap(call(base,'concat',[tail.promise]));
 const history=saved?wrap(r.lookupPath(joined,[],ctx)):undefined;
 let result=wrap(call(joined,'copyWithin',[0,1,2]));
 if(reverse)result=wrap(call(result,'toReversed'));
 const selected=wrap(call(result,'slice',reverse?[-2]:[0,2]));
 r.assignPath(base,[],undefined,ctx);r.assignPath(joined,[],undefined,ctx);r.assignPath(result,[],undefined,ctx);
 r.assignPath(other,['tag'],'later',ctx);r.assignPath(other,[],undefined,ctx);
 return {ctx,mode,saved,reverse,tail,history,selected,child:new WeakRef(child)};
}
for(const mode of [r.CHAIN_MODE.Sequential,r.CHAIN_MODE.Unordered])for(const saved of [false,true])for(const reverse of [false,true])cases.push(setup(mode,saved,reverse));
for(let i=0;i<12;i++){await tick();global.gc()}
const observed=cases.map(c=>({mode:c.mode,saved:c.saved,reverse:c.reverse,retained:Boolean(c.child.deref()),prefix:r.export(c.selected,[],c.ctx)}));
const discarded=observed.filter(x=>!x.saved).every(x=>!x.retained),retained=observed.filter(x=>x.saved).every(x=>x.retained);
points['discarded-overwritten-child']={area:'ownership',expected:'all four excluded children collected while tail stays held',actual:JSON.stringify(observed.filter(x=>!x.saved).map(({prefix,...x})=>x)),pass:discarded};
points['live-history-preserves-child']={area:'ownership',expected:'all four live histories retain their old child',actual:JSON.stringify(observed.filter(x=>x.saved).map(({prefix,...x})=>x)),pass:retained};
let final=true;
for(const c of cases){c.tail.resolve([]);await tick();const out=await r.export(c.selected,[],c.ctx);final&&=JSON.stringify(out)==='["B","B"]';if(c.saved)final&&=await r.lookupPath(c.history,[0,'tag'],c.ctx)==='old'}
points['live-values-after-delivery']={area:'ownership',expected:'true',actual:String(final),pass:final};
console.log(JSON.stringify({checkout,points}));
