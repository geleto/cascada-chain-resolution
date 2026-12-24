import assert from 'node:assert/strict'
import { performance } from 'node:perf_hooks'
const [revision,method,trial]=process.argv.slice(2)
const r=await import(new URL('../'+revision+'/src/index.js',import.meta.url))
const ctx={execution:new r.Execution(),errorContext:'ready runtime cost'}
const root=new r.Chain({a:{x:1}},ctx), arr=new r.Chain([2,3],ctx), mut={mutationScopeDepth:0}
let checksum=0
const workloads={
    lookup:i=>r.lookupPath(root,['a','x'],ctx),
    assign:i=>{r.assignPath(root,['a','x'],i%2+1,ctx);return 1},
    search:i=>Number(r.run(arr,[],'includes',[2],ctx,{})),
    endpoint:i=>{r.run(arr,[],'push',[i],ctx,mut);return Number(r.run(arr,[],'pop',[],ctx,mut)===i)},
}
const run=workloads[method],batch=32,blocks=128
async function sample(){
    const cpu=process.cpuUsage(), wall=performance.now()
    for(let k=0;k<blocks;k++){for(let j=0;j<batch;j++)checksum+=run(k*batch+j);await new Promise(setImmediate)}
    const used=process.cpuUsage(cpu)
    return {cpuMicrosecondsPerIteration:(used.user+used.system)/(batch*blocks),wallMilliseconds:performance.now()-wall}
}
await sample();await sample();const samples=[]
for(let i=0;i<5;i++){global.gc();samples.push(await sample())}
assert.equal(checksum,7*batch*blocks)
assert.equal(ctx.execution.fatalError,null)
console.log(JSON.stringify({revision,method,trial,iterations:batch*blocks,samples}))
