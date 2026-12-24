import assert from 'node:assert/strict';
import {instrumentRuntime} from '../repo/test/runtime-transform.js';
let phase,work,stack;globalThis.auditVisit=k=>{if(work){work[k]=(work[k]??0)+1;if(k==='notifications'&&!stack)stack=new Error('notification route').stack;}};
const runtimeRoot=new URL(process.env.AUDIT_RUNTIME_ROOT??'../repo/src/',import.meta.url);
const receipt=instrumentRuntime([['array-width.js',[
 ['function notifyReader(reader, active) {','$&\n globalThis.auditVisit("notifications");'],
 ['root() {','$&\n globalThis.auditVisit("roots");'],
 ['const bound = block.bound','$&; globalThis.auditVisit("blocks");'],
 ['low = Math.max(low, block.bound.low - loss)','$&; globalThis.auditVisit("blocks");'],
 ['high = Math.min(high, block.bound.high - removed)','$&; globalThis.auditVisit("blocks");'],
]]],true,runtimeRoot);
const r=await import(new URL('index.js',runtimeRoot));
const kind=process.argv[2]??'write',route=process.argv[3]??'no-read';
for(const mode of [r.CHAIN_MODE.Sequential,r.CHAIN_MODE.Unordered])for(const n of (process.env.AUDIT_SMALL?[32]:[32,64,128,256])){
 const ctx={execution:new r.Execution(),errorContext:'fork-history'},source=new r.Chain(['A','B','C'],ctx,mode),counts=[],starts=[],forks=[],reads=[];
 stack=undefined;work={};
 for(let i=0;i<n;i++){
  const s=Promise.withResolvers(),d=Promise.withResolvers();starts.push(s);counts.push(d);
  r.run(source,[],'splice',[s.promise,d.promise],ctx,{mutationScopeDepth:0});
  const fork=r.capturePath(source,[],ctx);forks.push(fork);
  if(kind==='write')r.assignPath(fork,[0],i,ctx);
  if(kind==='delete')r.deletePath(fork,[0],ctx);
  if(route==='read')reads.push(r.lookupPath(fork,[2],ctx));
 }
 const issue=work;work={};stack=undefined;
 for(let i=n-1;i>=0;i--)counts[i].resolve(0);
 await new Promise(setImmediate);
 const settle=work,routeStack=stack;work={};
 for(let i=0;i<n;i++)assert.deepEqual(await r.export(forks[i],[],ctx),kind==='write'?[i,'B','C']:kind==='delete'?[, 'B','C']:['A','B','C']);
 assert.deepEqual(await r.export(source,[],ctx),['A','B','C']);
 const validate=work;work={};
 for(const f of forks)r.assignPath(f,[],undefined,ctx);r.assignPath(source,[],undefined,ctx);await new Promise(setImmediate);
 const release=work;work=undefined;
 console.log(JSON.stringify({mode,n,kind,route,issue,settle,validate,release}));
 if(process.env.AUDIT_EXPECT_TRIANGULAR)assert.equal(settle.notifications,n*(n+1)/2,'extra width-reader visits detected');
 if(n===32&&routeStack)console.log(routeStack);
}
receipt('actual width counters loaded');
