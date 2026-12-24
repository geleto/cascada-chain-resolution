import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { appendFileSync,writeFileSync } from 'node:fs'
import { dirname,join } from 'node:path'
import { fileURLToPath } from 'node:url'
const root=dirname(dirname(fileURLToPath(import.meta.url)))
const [label, revisions, cases, sizes, modes='Unordered', schedules='reverse', repeats='1', profile='heap', concurrency='3']=process.argv.slice(2)
const workloadNames='push,push-lengths,push-views,unshift,splice-front,toSpliced-front,concat-front,reverse,toReversed,queue,fill-tail,copy-prefix,pop,shift,slice,with,toSorted,flat,join,at,includes-hit,includes-miss,indexOf,lastIndexOf,fill,copyWithin,sort,lookup,expression,key,capture,export,hasError,getErrors,status,error-short,error-collect,enter-read,cursor,cursor-closed,assign,delete,repair,import,method-import,enter-write,external,managed-read,managed-write,bridges,reject-repair,sparse-slice,cycle-copy'.split(',')
const out=join(root,'results',label+'.jsonl')
writeFileSync(out,'',{flag:'wx'})
const run=promisify(execFile), tasks=[]
for(let pass=0;pass<Number(repeats);pass++)for(const n of sizes.split(','))for(const mode of modes.split(','))for(const schedule of schedules.split(','))
    for(const name of cases==='all'?workloadNames:cases.split(','))for(const bundle of (pass%2?revisions.split(',').reverse():revisions.split(',')))
        tasks.push({bundle,name,n,mode,schedule,pass})
let passed=0,failed=0,next=0
async function worker(){
    while(next<tasks.length){
        const task=tasks[next++]
        let row
        try{
            const v=await run(process.execPath,['--unhandled-rejections=strict','--expose-gc','--max-old-space-size=384',join(root,'probes','lifecycle.mjs'),task.bundle,task.name,task.n,task.mode,task.schedule,profile],{timeout:45000,windowsHide:true,maxBuffer:1024*1024})
            row={...JSON.parse(v.stdout.trim()),pass:task.pass}; passed++
        }catch(e){row={...task,profile,error:e.stderr?.slice(0,1800)||e.message,code:e.code,killed:e.killed}; failed++}
        appendFileSync(out,JSON.stringify(row)+'\n')
    }
}
await Promise.all(Array.from({length:Number(concurrency)},worker))
console.log(JSON.stringify({label,total:tasks.length,passed,failed}))
if(failed)process.exitCode=1

