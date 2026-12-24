import {r,context,observe,flush,assert} from './probe-lib.mjs';
let cases=0;
for(const mode of [r.CHAIN_MODE.Sequential,r.CHAIN_MODE.Unordered]){
 const ctx=context('indefinitely held'),never=Promise.withResolvers();
 const source=new r.Chain({a:['A','B',never.promise],side:0},ctx,mode);
 const saved=r.capturePath(source,['a'],ctx),old=observe(r.export(saved,[],ctx));
 const prefix=new r.Chain(r.run(saved,[],'slice',[0,2],ctx,{}),ctx,mode);
 const cropped=observe(r.export(prefix,[],ctx)),match=observe(r.run(saved,[],'includes',['A'],ctx,{}));
 r.deletePath(source,['a',2],ctx);r.assignPath(source,['side'],7,ctx);
 const after=observe(r.export(source,[],ctx)),query=observe(r.getErrors(source,[],ctx));
 await flush();assert.equal(old.state,'pending');assert.deepEqual(cropped.value,['A','B']);assert.equal(match.value,true);
 assert.equal(after.state,'fulfilled');assert.deepEqual(after.value,{a:['A','B',,],side:7});assert.equal(2 in after.value.a,false);assert.equal(query.value,null);
 // never.resolve is deliberately never called. The old capture still needs it.
 cases++;
}
for(const mode of [r.CHAIN_MODE.Sequential,r.CHAIN_MODE.Unordered]){
 const ctx=context('held nested entry'),hold=Promise.withResolvers(),source=new r.Chain({a:['A'],side:0},ctx,mode);
 const old=r.capturePath(source,['a'],ctx);let inner;
 const entry=r.enter(source,['a'],ctx,{mayPoisonScope:false,maximumCount:2},outer=>{
  r.enter(outer,[],ctx,{mayPoisonScope:false,maximumCount:1},inside=>{inner=inside;return hold.promise;});
  r.run(outer,[],'push',['B'],ctx,{mutationScopeDepth:0});
 });
 const snapshot=r.capturePath(source,['a'],ctx),first=observe(r.iterate(snapshot,[],ctx,{windowEnd:1}).next());
 const full=observe(r.export(snapshot,[],ctx));
 const parent=observe(r.run(source,['a'],'push',['P'],ctx,{mutationScopeDepth:1}));
 r.assignPath(source,['side'],7,ctx);await flush();
 assert.equal(first.state,'fulfilled');assert.equal(await r.lookupPath(first.value.value,[],ctx),'A');
 assert.equal(full.state,'pending');assert.equal(parent.state,'pending');assert.deepEqual(await r.export(old,[],ctx),['A']);assert.equal(r.lookupPath(source,['side'],ctx),7);
 // The inner issuer can still append one item. Keep its closure relevant and pending.
 assert(inner);cases++;
}
console.log(JSON.stringify({cases,heldPromisesNeverResolved:true}));
