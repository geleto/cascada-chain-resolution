import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {spawnSync} from 'node:child_process'
const checkout=path.resolve(process.argv[2]),registry=[]
let file,stack=[]
globalThis.describe=(name,body)=>{stack.push(name);try{body.call({timeout(){}})}finally{stack.pop()}}
globalThis.it=(name,body)=>registry.push({file,name:[...stack,name].join(' / '),body})
for(file of ['array-sort-boundaries.test.js','array-shared-diagnostics.test.js','array-partial-captures.test.js']){
 await import(pathToFileURL(path.join(checkout,'test',file)))
}
delete globalThis.it;delete globalThis.describe
const selected=registry.filter(t=>t.file==='array-sort-boundaries.test.js'||/sort|compar|permutation/i.test(t.name))
const errors=[]
for(const t of selected){try{await t.body.call({timeout(){}})}catch(e){errors.push([t.name,e.message])}}
const counts=Object.fromEntries([...new Set(selected.map(t=>t.file))].map(f=>[f,selected.filter(t=>t.file===f).length]))
const fixture=spawnSync(process.execPath,['--expose-gc','--unhandled-rejections=strict',path.join(checkout,'test/fixtures/preparation-output-release.mjs')],{cwd:checkout,encoding:'utf8',timeout:75000,windowsHide:true})
if(fixture.error)throw fixture.error
console.log(JSON.stringify({checkout,points:{
 'existing-sort-assertions':{area:'method and cursor surface',expected:'Every existing captured sort, permutation and comparator test in the three selected pinned suites passes.',actual:JSON.stringify({counts,errors}),pass:selected.length>15&&!errors.length},
 'existing-preparation-lifetimes':{area:'ownership',expected:'The pinned preparation-output-release fixture passes its existing collection and still-owned historical controls with GC enabled.',actual:JSON.stringify({status:fixture.status,signal:fixture.signal,output:(fixture.stderr||fixture.stdout).slice(-1400)}),pass:fixture.status===0}
}}))
