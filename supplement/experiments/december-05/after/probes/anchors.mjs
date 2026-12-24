import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
const root=path.resolve(process.argv[2])
const {SAFEGUARDS}=await import(pathToFileURL(path.join(root,'test/safeguards/registry.mjs')))
const stale=[]
for(const item of SAFEGUARDS)for(const e of item.faults) {
 const src=fs.readFileSync(path.join(root,e.file),'utf8').replaceAll('\r\n','\n')
 if(!src.includes(e.find))stale.push({id:item.id,file:e.file,anchor:e.find})
}
console.log(JSON.stringify({registered:SAFEGUARDS.length,stale},null,2))
process.exitCode=Number(stale.length>0)
