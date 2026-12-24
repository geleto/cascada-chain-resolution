import assert from 'node:assert/strict';
import * as r from '../repo/src/index.js';
function issue() {
 const ctx={execution:new r.Execution(),errorContext:'crop retention'};
 const p=Promise.withResolvers(),child={id:'excluded'};
 const wrap=v=>new r.Chain(v,ctx,r.CHAIN_MODE.Unordered);
 const source=wrap(['A',child,'B']);
 const edited=wrap(r.run(source,[],'toSpliced',[1,p.promise],ctx,{}));
 const crop=wrap(r.run(edited,[],'slice',[2,3],ctx,{}));
 const result=r.export(crop,[],ctx);
 for(const h of [source,edited,crop])r.assignPath(h,[],undefined,ctx);
 return {p,result,weak:new WeakRef(child)};
}
const t=issue();
for(let i=0;i<16;i++){await new Promise(setImmediate);global.gc();}
const retained=Boolean(t.weak.deref());
t.p.resolve(0);
const result=await t.result;
console.log({retained,result});
assert.deepEqual(result,['B']);
assert.equal(retained,false,'The excluded child has no possible remaining consumer');
