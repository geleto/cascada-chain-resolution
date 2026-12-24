import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {appendFileSync,writeFileSync} from 'node:fs'
import {join,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
const run=promisify(execFile), root=dirname(dirname(fileURLToPath(import.meta.url)))
const [label, script, ...dimensions]=process.argv.slice(2)
const jobs=dimensions.reduce((xs,field)=>xs.flatMap(task=>field.split(',').map(x=>[...task,x])),[[]])
const path=join(root,'results',label+'.jsonl')
writeFileSync(path,'',{flag:'wx'})
let index=0, failures=0
async function worker(){
    while(index<jobs.length){
        const args=jobs[index++]
        let row
        try{
            const r=await run(process.execPath,['--unhandled-rejections=strict','--expose-gc','--max-old-space-size=384',join(root,'probes',script+'.mjs'),...args],{timeout:90000,windowsHide:true})
            row=JSON.parse(r.stdout.trim().split(/\r?\n/).at(-1))
        }catch(e){row={args,error:e.stderr?.slice(0,1800)||e.message};failures++}
        appendFileSync(path,JSON.stringify(row)+'\n')
    }
}
await Promise.all(Array.from({length:3},worker))
console.log(JSON.stringify({label,total:jobs.length,failures}))
if(failures)process.exitCode=1
