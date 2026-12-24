import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const results=[]
for(const revision of process.argv.slice(2)){
 const {SAFEGUARDS}=await import(pathToFileURL(resolve(revision,'test/safeguards/registry.mjs')))
 const stale=[]
 let count=0
 for(const entry of SAFEGUARDS)for(const edit of entry.faults){
  count++
  if(!readFileSync(resolve(revision,edit.file),'utf8').replaceAll('\r\n','\n').includes(edit.find))stale.push({id:entry.id,path:edit.file})
 }
 results.push({revision,entries:SAFEGUARDS.length,edits:count,stale})
}
assert.deepEqual(results[0].stale,results[1].stale)
console.log(JSON.stringify(results))

