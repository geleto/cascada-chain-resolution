import {r,modes,context,observe,flush,assert,mutation} from './probe-lib.mjs';
let cases=0;
for(const [,producer]of modes.filter(([n])=>n!=='Complete'))for(const [,receiver]of modes)for(const close of [false,true]){
 const ctx=context('cursors'),q=Promise.withResolvers(),E=r.validationError('marker',ctx,r.ERROR_KIND.OperationInputFailed);
 const source=new r.Chain(['A'],ctx,producer);r.appendMissingOutput(source,q.promise,ctx);r.run(source,[],'push',['B'],ctx,mutation);
 const capture=r.capturePath(source,[],ctx,receiver),output=new r.Chain([],ctx,producer);
 let skips=0,cur;const facts={windowEnd:1,metadata:['index0','last','length'],onSkip(first,end,cause,count,markers){
  skips+=count;r.appendMissingOutput(output,cause,ctx,markers);cur.setWindow(end,end+1);
 }};
 cur=r.iterate(capture,[],ctx,facts);const other=r.iterate(capture,[],ctx);
 const first=await cur.next();assert.equal(r.lookupPath(first.value,[],ctx),'A');r.run(output,[],'push',['A'],ctx,mutation);
 assert.equal(r.lookupPath((await other.next()).value,[],ctx),'A');
 const outstanding=observe(cur.next()),second=observe(other.next());
 if(close)await cur.return();
 if(receiver===r.CHAIN_MODE.Unordered)cur.setWindow(1,2);
 await flush();
 if(receiver===r.CHAIN_MODE.Unordered){
  assert.equal(outstanding.state,'fulfilled');assert.equal(r.lookupPath(outstanding.value.value,[],ctx),'B');assert.equal(skips,1);
  assert.deepEqual(outstanding.value.metadata,{index0:2,last:true,length:3});r.run(output,[],'push',['B'],ctx,mutation);
 }else {assert.equal(outstanding.state,'pending');assert.equal(skips,0);}
 // Superseding the live source must not replace either issued capture.
 r.assignPath(source,[],['later'],ctx);
 q.resolve(E);await flush();
 if(receiver===r.CHAIN_MODE.Unordered){
  assert.equal(r.lookupPath(second.value.value,[],ctx),'B');
  const terminal=observe(other.next());await flush();assert.equal(terminal.state,'rejected');assert.equal(terminal.value,E);
  assert.equal(await r.getErrors(output,[],ctx),E);assert.equal(r.lookupPath(output,[2],ctx),'B');
 }else{assert.equal(outstanding.state,'rejected');assert.equal(outstanding.value,E);assert.equal(second.state,'rejected');assert.equal(second.value,E);}
 await cur.return();await other.return();assert.equal((await cur.next()).done,true);cases++;
}
console.log(JSON.stringify({cases}));
