// Match the Phase 1 100k benchmark in both process orders. A separate
// untimed probe confirms the real descriptor capture route was selected.
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import { median,ratio } from "./budgets.mjs"

const script=fileURLToPath(new URL("../array-worlds/work/dense.mjs",import.meta.url))
const cwd=fileURLToPath(new URL("../../",import.meta.url))
const hook=new URL("./descriptor.mjs",import.meta.url).href
function child(pilot,...args) {
    const flags=pilot ? ["--import",hook] : []
    const output=execFileSync(process.execPath,["--unhandled-rejections=strict","--expose-gc",
        ...flags,script,cwd,...args],{encoding:"utf8",windowsHide:true})
    const rows=output.trim().split(/\r?\n/).map(s=>JSON.parse(s))
    assert.equal(rows.length,12)
    return rows
}
const probes=child(true,"--probe")
assert(probes.every(x=>x.hits))
const samples=[]
for (const [order,runs] of [[0,1],[1,0]].entries()) {
    for (const pilot of runs)
        samples.push(...child(pilot,"--child",pilot ? "mapping" : "incumbent",String(order+1)))
}
const rows=probes.map(({job,mode,size})=>{
    const batch=samples.filter(x=>x.job===job && x.mode===mode)
    const summarize=run=>{
        const rows=batch.filter(x=>x.run===run)
        assert.equal(rows.length,2)
        return {cpu:median(rows.flatMap(x=>x.cpuMs)),elapsed:median(rows.flatMap(x=>x.elapsedMs))}
    }
    const initial=summarize("incumbent"),candidate=summarize("mapping")
    return {job,mode,size,initial,candidate,cpuRatio:ratio(candidate.cpu,initial.cpu),
        elapsedRatio:ratio(candidate.elapsed,initial.elapsed)}
})
console.log(JSON.stringify({probes,samples,rows}))
