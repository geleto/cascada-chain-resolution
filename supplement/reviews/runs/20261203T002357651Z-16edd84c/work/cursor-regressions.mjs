import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2])
const cases=[]
globalThis.describe=(_name,body)=>body()
globalThis.it=(name,body)=>cases.push({name,body})
await import(pathToFileURL(path.join(checkout,'test/array-iteration.test.js')))
delete globalThis.describe
delete globalThis.it
const failed=[]
for(const {name,body} of cases){
    try {await body.call({timeout(){}})}
    catch(e){failed.push([name,e.message])}
}
console.log(JSON.stringify({checkout,points:{
 'pinned-cursor-regressions':{area:'method and cursor surface',expected:'Every case in the pinned captured Array iteration suite passes with the existing public assertions.',actual:JSON.stringify({cases:cases.length,failures:failed}),pass:cases.length>114&&!failed.length}
}}))
