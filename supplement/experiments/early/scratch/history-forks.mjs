import assert from 'node:assert/strict';
import {instrumentRuntime} from '../repo/test/runtime-transform.js';
let counts;globalThis.__auditCount=k=>{if(counts)counts[k]=(counts[k]??0)+1;};
const anchors={
 'array-width.js':[['root() {','widthRoots'],['const bound = block.bound','blocks'],['low = Math.max(low, block.bound.low - loss)','blocks'],['high = Math.min(high, block.bound.high - removed)','blocks'],['function notifyReader(reader, active) {','notifications'],['const question = from.entries[from.first++]','questions'],['retain(parent) {','retain'],['release(parent) {','release']],
 'array-sequence-layout.js':[['const [part, source] = stack.pop()','operands'],['const part = stack.pop()\n            if (!part || part.height) continue','selectionBuild'],['const part = stack[stack.length - 1], left = part.left, right = part.right','assembly']],
 'array-sequence.js':[['while (value instanceof PointReference) {','points'],['function projectEdge(source, count, back, take, ctx, fold = false) {','crops']],
};
const receipt=instrumentRuntime(Object.entries(anchors).map(([file,list])=>[file,list.map(([a,k])=>[a,a+'; globalThis.__auditCount('+JSON.stringify(k)+');'])]));
const r=await import('../repo/src/index.js');const tick=()=>new Promise(setImmediate);
async function one(n,timing,order,readers){
 const ctx={execution:new r.Execution(),errorContext:'history'},mode=r.CHAIN_MODE.Unordered;
 const chain=new r.Chain(['A','B','C'],ctx,mode),qs=[],answers=[],forks=[];
 counts={};
 for(let i=0;i<n;i++){
  const s=Promise.withResolvers(),d=Promise.withResolvers();qs.push({s,d});
  r.run(chain,[],'splice',[timing==='ready-start'?1:s.promise,timing==='ready-count'?0:d.promise],ctx,{mutationScopeDepth:0});
  if(readers==='historical')answers.push(r.lookupPath(chain,[i%3],ctx));
  if(readers==='forks'){
   const f=r.capturePath(chain,[],ctx);forks.push(f);
   r.assignPath(f,[0],i,ctx);answers.push(r.lookupPath(f,[2],ctx));
  }
 }
 if(readers==='one')answers.push(r.lookupPath(chain,[2],ctx));
 const issued=counts;counts={};
 const indexes=Array.from({length:n},(_,i)=>i);
 if(order==='newest')indexes.reverse();if(order==='alternating')indexes.sort((a,b)=>(b%2-a%2)||a-b);
 for(const i of indexes){qs[i].d.resolve(0);}
 await tick();const countDelivery=counts;counts={};
 for(const i of indexes){qs[i].s.resolve(1);}
 await tick();const startDelivery=counts;counts={};
 const actual=await Promise.all(answers);
 assert.deepEqual(actual,readers==='historical'?Array.from({length:n},(_,i)=>['A','B','C'][i%3]):Array(answers.length).fill('C'));
 assert.deepEqual(await r.export(chain,[],ctx),['A','B','C']);
 for(const f of forks)r.assignPath(f,[],undefined,ctx);r.assignPath(chain,[],undefined,ctx);
 await tick();const release=counts;counts=undefined;
 return {n,timing,order,readers,issued,countDelivery,startDelivery,release};
}
const rows=[];
for(const timing of ['ready-start','ready-count','pending-both'])for(const order of ['oldest','newest','alternating'])for(const readers of ['zero','one','historical','forks']){
 const small=await one(64,timing,order,readers),big=await one(128,timing,order,readers);rows.push(small,big);
 const totals=x=>Object.values(x).reduce((a,b)=>a+b,0);
 console.log(JSON.stringify({timing,order,readers,ratios:Object.fromEntries(['issued','countDelivery','startDelivery','release'].map(k=>[k,[totals(small[k]),totals(big[k])]]))}));
}
receipt('audit history counters');
await (await import('node:fs/promises')).writeFile(new URL('./history-forks-results.json',import.meta.url),JSON.stringify(rows,null,2));
