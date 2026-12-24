import {r,modes,context,ready,observe,flush,assert} from './probe-lib.mjs';
let cases=0;
for(const [pn,pm]of modes)for(const [rn,rm]of modes)for(const timing of ['ready','sync','deferred']){
 const ctx=context('identity-route'),p=Promise.withResolvers(),child={x:timing==='ready'?7:timing==='sync'?ready(7):p.promise};child.self=child;
 const raw=[child,child,,undefined],host=new r.Chain(r.externalState({get(){return raw}}),ctx,pm);
 const imported=new r.Chain(r.import(raw,ctx),ctx,pm);
 const returned=new r.Chain(r.run(host,[],'get',[],ctx,{}),ctx,rm);
 const admitted=new r.Chain(r.importMethodResult(raw,ctx),ctx,rm);
 const view=new r.Chain(r.run(imported,[],'slice',[0,4],ctx,{}),ctx,rm);
 const candidate=r.lookupPath(returned,[0],ctx);
 const queries=['includes','indexOf','lastIndexOf'].map(method=>r.run(view,[],method,[candidate],ctx,{}));
 const paired=new r.Chain([r.lookupPath(view,[0],ctx),r.lookupPath(admitted,[1],ctx)],ctx,rm);
 const output=observe(r.export(paired,[],ctx));
 const expression=r.lookupPathForExpression(returned,[0,'x'],ctx);
 r.assignPath(imported,[],['replacement'],ctx);
 p.resolve(7);await flush();
 assert.deepEqual(await Promise.all(queries),[true,0,1]);assert.equal(await expression,7);
 assert.equal(output.state,'fulfilled');assert.equal(output.value[0],output.value[1]);assert.equal(output.value[0].self,output.value[0]);
 const saved=await r.export(view,[],ctx);assert.equal(saved.length,4);assert.equal(2 in saved,false);assert.equal(3 in saved,true);assert.equal(saved[0],saved[1]);assert.equal(saved[0].self,saved[0]);
 const E=r.validationError('own-array-status',ctx,r.ERROR_KIND.OperationInputFailed);r.poisonPath(view,[],E,ctx);
 const extracted=new r.Chain(r.lookupPath(view,[],ctx),ctx,rm),captured=r.capturePath(view,[],ctx,rm);
 assert.equal(await r.lookupPath(extracted,[],ctx),E);r.repairPath(extracted,[],ctx);assert.equal(await r.lookupPath(extracted,[],ctx),E);
 r.repairPath(captured,[],ctx);assert.equal((await r.export(captured,[],ctx))[0].x,7);assert.equal(await r.lookupPath(view,[],ctx),E);
 assert.equal(raw.length,4);assert.equal(raw[0],child);assert.equal(2 in raw,false);cases++;
}
console.log(JSON.stringify({cases}));
