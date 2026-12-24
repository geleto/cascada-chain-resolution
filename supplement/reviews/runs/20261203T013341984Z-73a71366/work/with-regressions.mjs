import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {spawnSync} from 'node:child_process'
const checkout=path.resolve(process.argv[2]),tests=[]
let file,pathNames=[]
globalThis.describe=(name,body)=>{pathNames.push(name);try{body.call({timeout(){}})}finally{pathNames.pop()}}
globalThis.it=(name,body)=>tests.push({file,name:[...pathNames,name].join(' / '),body})
for(file of ['array-argument-demand.test.js','array-capacity-layout.test.js','array-partial-captures.test.js','array-native-equivalence.test.js'])
 await import(pathToFileURL(path.join(checkout,'test',file)))
delete globalThis.describe;delete globalThis.it
const errors=[],counts={}
for(const t of tests){
 counts[t.file]=(counts[t.file]??0)+1
 try{await t.body.call({timeout(){}})}catch(e){errors.push([t.file,t.name,e.message])}
}
const fixture=spawnSync(process.execPath,['--expose-gc','--unhandled-rejections=strict',path.join(checkout,'test/fixtures/preparation-output-release.mjs')],{cwd:checkout,encoding:'utf8',timeout:75000,windowsHide:true})
if(fixture.error)throw fixture.error
console.log(JSON.stringify({checkout,points:{
 'pinned-argument-capacity-and-copy-cases':{area:'method and cursor surface',expected:'Every registered test in the pinned argument-demand, capacity-layout, partial-capture and native-equivalence suites passes.',actual:JSON.stringify({cases:tests.length,counts,errors}),pass:tests.length>75&&errors.length===0},
 'pinned-preparation-release':{area:'ownership',expected:'The pinned GC fixture passes both released and still-needed witnesses, including diagnostics still collecting causes.',actual:JSON.stringify({status:fixture.status,signal:fixture.signal,output:(fixture.stderr||fixture.stdout).slice(-1400)}),pass:fixture.status===0}
}}))
