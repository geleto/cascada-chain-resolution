import {r,modes,context,ready,observe,flush,assert,mutation} from './probe-lib.mjs';
const specs={at:[-2],concat:[[8,,9]],copyWithin:[1,3,5],fill:[9,1,3],flat:[1],includes:[1],indexOf:[1],join:['|'],lastIndexOf:[1],pop:[],push:[8,9],reverse:[],shift:[],slice:[1,4],sort:[],splice:[1,2,8],toReversed:[],toSorted:[],toSpliced:[1,2,8],toString:[],unshift:[8,9],with:[1,8]};
const writes=new Set(['copyWithin','fill','pop','push','reverse','shift','sort','splice','unshift']);let cases=0,failures=0;
for(const [pn,pm]of modes)for(const [rn,rm]of modes)for(const timing of ['ready','sync','forward','reverse'])for(const [method,values]of Object.entries(specs))for(const write of writes.has(method)?[false,true]:[false]){
 const label=[pn,rn,timing,method,write].join('/'),ctx=context(label),signals=[];
 const input=v=>{if(timing==='ready')return v;if(timing==='sync')return ready(v);const q=Promise.withResolvers();signals.push([q,v]);return q.promise;};
 const baseline=method==='flat'?[3,,[1,,2],undefined]:[3,,1,undefined,2];
 const src=new r.Chain(input(baseline.slice()),ctx,pm),before=r.capturePath(src,[],ctx,pm);
 const args=values.map(v=>input(Array.isArray(v)?v.slice():v));
 const returned=new r.Chain(r.run(src,[],method,args,ctx,write?mutation:{}),ctx,rm);
 const exported=observe(r.export(returned,[],ctx));
 const live=observe(r.export(src,[],ctx));
 r.run(src,[],'push',[99],ctx,mutation);
 if(timing==='reverse')signals.reverse();
 for(const [q,v]of signals){q.resolve(v);await flush();}
 await flush();
 const model=baseline.slice(),result=Reflect.apply(Array.prototype[method],model,values);
 const expected=!write&&writes.has(method)?model:result;
 try{
  assert.equal(exported.state,'fulfilled',label+' result stuck');assert.deepEqual(exported.value,expected,label+' result');
  assert.equal(live.state,'fulfilled',label+' receiver stuck');assert.deepEqual(live.value,write?model:baseline,label+' receiver');
  assert.deepEqual(await r.export(before,[],ctx),baseline,label+' old capture');
 }catch(e){failures++;console.log('FAIL',label,e.message);if(failures>8)throw e;}
 cases++;
}
let transfers=0;
for(const [pn,pm]of modes)for(const [rn,rm]of modes)for(const timing of ['ready','sync','deferred']){
 const ctx=context('failed handoff'),q=Promise.withResolvers();
 const E=r.validationError('cut',ctx,r.ERROR_KIND.OperationInputFailed);
 const input=timing==='ready'?E:timing==='sync'?ready(E):q.promise;
 const a=new r.Chain(['A','B'],ctx,pm);
 const direct=new r.Chain(r.run(a,[],'splice',[input,0,'X'],ctx,mutation),ctx,rm);
 const cap=r.capturePath(a,[],ctx,rm);
 const raw=new r.Chain(r.lookupPath(a,[],ctx),ctx,rm);
 const cursor=r.iterate(cap,[],ctx,{bindingMode:rm});const step=observe(cursor.next());
 q.resolve(E);await flush();
 assert.equal(await r.lookupPath(direct,[],ctx),E,'direct required start failure');
 if(pm===r.CHAIN_MODE.Complete){
  assert.equal(step.state,'rejected');assert.equal(step.value,E);
  assert.equal(await r.lookupPath(raw,[],ctx),E);r.repairPath(raw,[],ctx);assert.equal(await r.lookupPath(raw,[],ctx),E);
  r.repairPath(cap,[],ctx);assert.deepEqual(await r.export(cap,[],ctx),['A','B']);
 } else if(pm===r.CHAIN_MODE.Sequential){
  if(rm===r.CHAIN_MODE.Unordered){assert.equal(step.state,'rejected');}else assert.equal(step.state,'rejected');
  for(let i=0;i<3;i++)await r.repairPath(cap,[i],ctx);
  assert.deepEqual(await r.export(cap,[],ctx),['A','B','X']);
 } else {assert.equal(step.state,'fulfilled');assert.deepEqual(await r.export(cap,[],ctx),['A','B','X']);}
 await cursor.return();transfers++;
}
console.log(JSON.stringify({cases,failures,transfers}));
