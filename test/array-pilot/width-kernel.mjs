// E7. Matched public calls with the same historical readers. The arithmetic
// is the only change. WidthRun and the new observers are measured apart.
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import { median,ratio } from "./budgets.mjs"

const trials=process.argv.includes("--trials")
const hook=new URL("./width-hook.mjs",import.meta.url).href
const base=new URL("../experiments/array-shrinking-history.mjs",import.meta.url)
const sizes=[120,240,480]

function child(candidate,url,...args) {
    return execFileSync(process.execPath,["--unhandled-rejections=strict","--expose-gc",
        ...candidate ? ["--import",hook] : [],fileURLToPath(url),...args],{encoding:"utf8",windowsHide:true})
}

// Time the original numeric provider separately from command dispatch,
// graph construction, and the standalone projection. The common workload
// retains the pushed and kept lengths. The fixed prefix and the selected
// suffix rejoin at the same cut. Keep the original continuation machinery.
async function numericTrial() {
    const {Execution}=await import("../../src/index.js")
    const {fixedWidth,captureWidth,sumExtent,projectedCount}=await import("../../src/array-width.js")
    const {selectedExtent}=await import("../../src/array-sequence.js")

    async function history(n) {
        const ctx={execution:new Execution(),errorContext:"E7 numeric projections"}
        const controls=[],reads=[],expected=[]
        const prefix=fixedWidth(1),pair=fixedWidth(2)
        let current=fixedWidth(3)
        const start=performance.now()
        for (let i=0;i<n;i++) {
            const c=Promise.withResolvers()
            controls.push(c)
            const grown=sumExtent(current,pair,ctx)
            reads.push(captureWidth(grown).read())
            const rest=projectedCount(grown,-1,ctx)
            const kept=selectedExtent(c.promise,count=>projectedCount(rest,-count,ctx),rest,ctx)
            current=sumExtent(prefix,kept,ctx)
            reads.push(captureWidth(current).read())
            expected.push(Math.max(1,3-i)+2,Math.max(1,2-i))
        }
        const issued=performance.now()
        for (const c of controls.reverse()) {
            c.resolve(3)
            await new Promise(setImmediate)
        }
        const values=await Promise.all(reads)
        const settled=performance.now()
        assert.deepEqual(values,expected)
        assert.equal(current.minimum,1)
        assert.equal(current.maximum,1)
        return {issue:issued-start,settle:settled-issued}
    }
    const rows=sizes.map(n=>({n,samples:[]}))
    for (let i=-3;i<12;i++)
        for (const row of i%2 ? rows : rows.toReversed()) {
            const result=await history(row.n)
            if (i>=0) row.samples.push(result)
        }
    for (const r of rows) {
        r.issue=median(r.samples.map(s=>s.issue))
        r.settle=median(r.samples.map(s=>s.settle))
    }
    return rows
}

if (process.argv.includes("--numeric")) {
    console.log(JSON.stringify(await numericTrial()))
} else if (trials) {
    const {incumbent}=await import("./width.mjs")
    const samples=[]
    for (let i=-2;i<10;i++) for (const n of i%2 ? sizes : sizes.toReversed()) {
        await new Promise(setImmediate)
        global.gc()
        const result=await incumbent(n)
        if (i>=0) samples.push({n,...result})
    }
    console.log(JSON.stringify(samples))
} else {
    const run=candidate=>child(candidate,base,"--check-bound").trim().split(/\r?\n/).map(s=>JSON.parse(s))
    const numeric=JSON.parse(child(false,import.meta.url,"--numeric"))
    const original=run(false),substitution=run(true)
    assert.deepEqual(substitution,original)
    const samples=[[],[]]
    for (const pair of [[0,1],[1,0]]) for (const variant of pair)
        samples[variant].push(...JSON.parse(child(variant,import.meta.url,"--trials")))
    const {exponent}=await import("./rope.mjs")
    const rows=sizes.map(n=>{
        const medians=field=>samples.map(set=>median(set.filter(s=>s.n===n).map(s=>s[field])))
        const [issue0,issue1]=medians("issueMs"),[settle0,settle1]=medians("settleMs")
        return {n,issue0,issue1,settle0,settle1,issue:ratio(issue1,issue0),settle:ratio(settle1,settle0)}
    })
    const slopes=["issue0","issue1","settle0","settle1"].map(field=>exponent(rows,r=>r[field]))
    console.log(JSON.stringify({numeric,original,substitution,samples,rows,slopes}))
}
