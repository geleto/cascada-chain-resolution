import {r,modes,context,observe,flush,assert,mutation,ready} from './probe-lib.mjs';
const MAX=0xffffffff;let cases=0;
for(const [pn,pm]of modes.filter(([n])=>n!=='Complete'))for(const [rn,rm]of modes)for(const prefix of ['empty','symbol','pending']){
 const ctx=context('producer'),p=Promise.withResolvers(),s=new r.Chain(new Array(MAX),ctx,pm);
 if(prefix!=='empty')r.run(s,[],'fill',[prefix==='symbol'?Symbol('S'):p.promise],ctx,mutation);
 const pushed=r.run(s,[],'push',['lost-1','lost-2'],ctx,mutation);assert(r.isPoisonError(pushed));
 const a=r.capturePath(s,[],ctx,rm),query={execution:ctx.execution,errorContext:'full-query'};
 assert.equal(r.lookupPath(a,[MAX],ctx),pushed);assert.equal(r.lookupPath(a,[MAX+1],ctx),pushed);
 for(const result of [r.getErrors(a,[],query),r.export(a,[],query),r.run(a,[],'join',[''],query,{}),r.run(a,[],'toString',[],query,{})]){
  const o=observe(result);await flush();assert.equal(o.state,'fulfilled');assert.equal(o.value.kind,r.ERROR_KIND.InvalidArrayLength);assert.equal(o.value.errorContext,'full-query');
 }
 assert.equal(r.hasError(a,[],query),true);
 const E=r.validationError('separator',query,r.ERROR_KIND.OperationInputFailed);
 assert.equal(r.run(a,[],'join',[E],query,{}),E);
 const bounded=new r.Chain(r.run(a,[],'slice',[MAX,MAX+2],query,{}),query,rm);
 assert.equal(await r.getErrors(bounded,[],query),pushed);
 r.assignPath(a,['length'],1,query);assert.equal(r.lookupPath(a,['length'],query),1);
 assert.equal(r.lookupPath(s,['length'],ctx),MAX+2,'historical oversized source');
 p.resolve('P');await flush();cases++;
}
for(const [,mode]of modes)for(const timing of ['ready','sync','deferred']){
 const ctx=context('intrinsic'),q=Promise.withResolvers(),s=Symbol('S');
 const a=new r.Chain([0,0,0],ctx,mode);
 const end=timing==='ready'?3:timing==='sync'?ready(3):q.promise;
 r.run(a,[],'fill',[s,0,end],ctx,mutation);
 const result=observe(r.run(a,[],'join',[],ctx,{}));q.resolve(3);await flush();
 assert.equal(result.state,'fulfilled');assert.equal(result.value.kind,r.ERROR_KIND.ScalarConversionFailed);assert.equal(result.value.errors,undefined);
 const repeated=new r.Chain([result.value,result.value],ctx,mode);
 assert.equal(r.run(repeated,[],'join',[],ctx,{}),result.value);
 cases++;
}
console.log(JSON.stringify({cases}));
