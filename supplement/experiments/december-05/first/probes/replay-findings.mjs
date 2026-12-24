import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import fs from 'node:fs'
const folder=fileURLToPath(new URL('..',import.meta.url))
const jobs=[
  ['at example', ['probes/at-example.mjs'],0],
  ['numeric conversion', ['probes/coercion-finding.mjs'],1],
  ['early and later observers', ['probes/bound-evidence.mjs'],1],
  ['marked calls and receiver', ['probes/marked-conversion.mjs'],1],
  ['cursor reachability', ['--expose-gc','probes/cursor-retention.mjs'],1],
  ['cursor representation', ['probes/cursor-shape-trace.mjs'],0],
]
const rows=[]
for(const [name,args,expected] of jobs){
  const child=spawnSync(process.execPath,['--unhandled-rejections=strict',...args],{cwd:folder,encoding:'utf8',timeout:45_000})
  rows.push({name,status:child.status,signal:child.signal,error:child.error?.message,out:child.stdout,err:child.stderr})
  console.log(name,child.status,child.stdout?.trim())
  if(child.error||child.status!==expected)process.exitCode=1
}
fs.writeFileSync(new URL('../receipts/finding-replay.json',import.meta.url),JSON.stringify({timeoutMsPerWitness:45000,rows},null,2))
