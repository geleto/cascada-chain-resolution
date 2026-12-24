import assert from 'node:assert/strict';
import {instrumentRuntime} from '../repo/test/runtime-transform.js';
let visits=0;globalThis.auditVisit=()=>visits++;
const receipt=instrumentRuntime([['array-width.js',[
 ['function notifyReader(reader, active) {','$&\n globalThis.auditVisit();']
]]]);
const r=await import('../repo/src/index.js');
const n=Number(process.argv[2]??128),ctx={execution:new r.Execution(),errorContext:'fork work'};
const source=new r.Chain(['A','B','C'],ctx,r.CHAIN_MODE.Unordered);
const starts=[],counts=[],forks=[];
for(let i=0;i<n;i++){
 const start=Promise.withResolvers(),count=Promise.withResolvers();starts.push(start);counts.push(count);
 r.run(source,[],'splice',[start.promise,count.promise],ctx,{mutationScopeDepth:0});
 const fork=r.capturePath(source,[],ctx);r.assignPath(fork,[0],i,ctx);forks.push(fork);
}
visits=0;
for(let i=n-1;i>=0;i--)counts[i].resolve(0);
await new Promise(setImmediate);
console.log({n,settlementVisits:visits,triangular:n*(n+1)/2});
for(let i=0;i<n;i++)assert.deepEqual(await r.export(forks[i],[],ctx),[i,'B','C']);
assert.deepEqual(await r.export(source,[],ctx),['A','B','C']);
receipt('width reader instrumentation loaded');
