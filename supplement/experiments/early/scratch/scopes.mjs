import {r,modes,context,ready,observe,flush,assert,mutation} from './probe-lib.mjs';
let cases=0;
for(const [pn,pm]of modes)for(const [rn,rm]of modes)for(const timing of ['ready','sync','deferred'])for(const family of ['sort','length','computed-length','poison'])for(const success of [false,true]){
 const ctx=context('scope-'+family),q=Promise.withResolvers(),n=Promise.withResolvers(),effects=[];
 const E=r.validationError('scope-cause',ctx,r.ERROR_KIND.OperationInputFailed);
 const value=success?1:E;
 const input=v=>timing==='ready'?v:timing==='sync'?ready(v):q.promise;
 const root=new r.Chain({scope:{a:[2,1],tag:0},side:0},ctx,pm),old=r.capturePath(root,['scope','a'],ctx,pm);
 let command;
 if(family==='sort')command=r.run(root,['scope','a'],'sort',[input(success?((a,b)=>a-b):E)],ctx,{mutationScopeDepth:1});
 if(family==='length')command=r.assignPath(root,['scope','a','length'],input(value),ctx,1);
 if(family==='computed-length'){
  const key=timing==='ready'?'length':timing==='sync'?ready('length'):q.promise;
  command=r.assignPath(root,['scope','a',key],timing==='deferred'?n.promise:value,ctx,1,2);
 }
 if(family==='poison')command=success?r.assignPath(root,['scope','a',0],input(1),ctx,1):r.poisonPath(root,['scope'],input(E),ctx);
 const captured=r.capturePath(root,['scope','a'],ctx,rm),cursor=r.iterate(captured,[],ctx,{windowEnd:1});
 const step=observe(cursor.next().then(x=>{if(!x.done)effects.push('body');return x;}));cursor.return();
 const write=r.assignPath(root,['scope','tag'],9,ctx);
 const ownsArray=family==='sort'&&pm!==r.CHAIN_MODE.Complete;
 const repair=r.repairPath(root,ownsArray?['scope','a']:['scope'],ctx);
 const pushed=r.run(root,['scope','a'],'push',[3],ctx,{mutationScopeDepth:2});
 r.assignPath(root,['side'],7,ctx);
 assert.equal(r.lookupPath(root,['side'],ctx),7,'disjoint sibling');
 assert.deepEqual(r.export(old,[],ctx),[2,1],'earlier capture');
 if(timing==='deferred'){
  await flush();
  if(!(family==='poison'&&success))assert.equal(step.state,'pending','no body or final failure before owning transition');
  if(family==='computed-length'){q.resolve('length');await flush();assert.equal(step.state,'pending');n.resolve(value);}
  else q.resolve(family==='sort'&&success?((a,b)=>a-b):family==='poison'&&success?1:value);
 }
 await flush();await repair;await pushed;
 if(success){assert.equal(step.state,'fulfilled');assert.equal(effects.length,1);}
 else {assert.equal(step.state,'rejected');assert.equal(step.value,E);assert.deepEqual(effects,[]);}
 const wantA=success?(family==='sort'?[1,2,3]:family==='length'||family==='computed-length'?[2,3]:[1,1,3]):[2,1,3];
 assert.deepEqual(await r.export(root,[],ctx),{scope:{a:wantA,tag:success||ownsArray?9:0},side:7},pn+'/'+rn+'/'+timing+'/'+family+'/'+success);
 await command;await write;cases++;
}
console.log(JSON.stringify({cases}));
