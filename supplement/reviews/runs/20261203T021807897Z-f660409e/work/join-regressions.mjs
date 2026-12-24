import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2]),tests=[],counts={},failures=[]
process.chdir(checkout)
let file
globalThis.describe=(name,body)=>body.call({timeout(){}})
globalThis.it=(name,body)=>tests.push({file,name,body})
for(file of ['join-failure-boundaries.test.js','array-argument-demand.test.js','array-iteration.test.js']){
 await import(pathToFileURL(path.join(checkout,'test',file)))
}
delete globalThis.describe;delete globalThis.it
for(const test of tests){
 counts[test.file]=(counts[test.file]??0)+1
 try {await test.body.call({timeout(){}})}catch(e){failures.push([test.file,test.name,e.message.slice(0,900)])}
}
console.log(JSON.stringify({checkout,points:{'pinned-text-demand-and-iteration':{area:'method and cursor surface',expected:'All pinned join failure-boundary, controlled argument-demand and Array iteration test cases pass through the target checkout.',actual:JSON.stringify({counts,failures}),pass:!failures.length&&Object.keys(counts).length===3}}}))
