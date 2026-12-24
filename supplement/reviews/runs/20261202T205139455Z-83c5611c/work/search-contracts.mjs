import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2]),cases=[]
globalThis.describe=(_name,f)=>f()
globalThis.it=(name,body)=>cases.push({name,body})
await import(pathToFileURL(path.join(checkout,'test/array-search.test.js')))
delete globalThis.describe;delete globalThis.it
const failures=[]
for(const {name,body} of cases){
 try{await body.call({timeout(){}})}
 catch(e){if(e?.code!=='ERR_ASSERTION')throw e;failures.push({name,message:e.message.slice(0,250)})}
}
console.log(JSON.stringify({checkout,points:{'pinned-search-contracts':{area:'method and cursor surface',expected:'Every pinned search case passes, including sparse keys, descriptor failures, unfinished growth and captured identities',actual:JSON.stringify({cases:cases.length,failures}),pass:cases.length>0&&failures.length===0}}}))
