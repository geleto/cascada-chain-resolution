import assert from 'node:assert/strict';
const r=await import(process.env.AUDIT_RUNTIME??'../repo/src/index.js');
function issue(){
 const ctx={execution:new r.Execution(),errorContext:'retention control'},p=Promise.withResolvers(),child={id:'excluded'};
 const wrap=v=>new r.Chain(v,ctx,r.CHAIN_MODE.Unordered),source=wrap(['A',child,'B']);
 const edited=wrap(r.run(source,[],'toSpliced',[1,p.promise],ctx,{}));
 const result=r.lookupPath(edited,[2],ctx);for(const h of [source,edited])r.assignPath(h,[],undefined,ctx);
 return {p,result,weak:new WeakRef(child)};
}
const t=issue();for(let i=0;i<16;i++){await new Promise(setImmediate);global.gc();}
const retained=!!t.weak.deref();t.p.resolve(0);assert.equal(await t.result,'B');
console.log({retained});assert.equal(retained,false,'excluded child retained');
