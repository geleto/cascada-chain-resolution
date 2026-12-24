import assert from 'node:assert/strict'
import { performance } from 'node:perf_hooks'
const [a,b,round='0']=process.argv.slice(2)
const repos=await Promise.all([a,b].map(n=>import(new URL('../'+n+'/src/index.js',import.meta.url))))
const contexts=repos.map(r=>({execution:new r.Execution(),errorContext:'interleaved ready lookup'}))
const targets=repos.map((r,i)=>new r.Chain([2,3],contexts[i]))
const choice=Number(round)%2===0?[0,1]:[1,0], chunks=[]
async function measure(q){
    const r=repos[q],ctx=contexts[q],target=targets[q]
    const start=performance.now(), c=process.cpuUsage()
    let n=0
    for(let j=0;j<128;j++){
        for(let k=0;k<64;k++)if(r.run(target,[],'includes',[2],ctx,{}))n++
        await new Promise(setImmediate)
    }
    assert.equal(n,8192)
    const cpu=process.cpuUsage(c)
    return {cpu:(cpu.user+cpu.system)/n,wall:(performance.now()-start)*1000/n}
}
for(let j=0;j<2;j++)for(const q of choice)await measure(q)
for(let j=0;j<8;j++)for(const q of j%2?choice.toReversed():choice){global.gc();chunks.push({q,...await measure(q)})}
console.log(JSON.stringify({round,chunks}))
