// Run serially in fresh processes. Protect the samples from instrumentation
// inside other fixtures and the lifetime tests from previous module state.
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import { writeFileSync } from "node:fs"
import { run } from "./routes.mjs"

const trials=[
    "gate","composition-review","demand","observer-work","supply","suppliers","consumers","refinement","interleavings","checkpoints","long-histories","coordinates","runs","scatter","stored","leaves","reports","agreement",
    "decisions-l0","composition","validity","replacement","blocking","transport","physical","status","expand","compact","cycles",
    "credit","cursor-refinement","members","capacity-work","overwrite","directional","repair",
    "writes","ranks","cuts","live-widths","views","evidence","typing-work","ownership",
    "structural-work","patterns","pattern-spans","histories","depth","width --counts","healthy --counts",
    "rope","dense","width","width-kernel","public-healthy","healthy",
]

// Only explicit matched experiments may load incumbent code. Each
// standalone control must still reach its candidate module. Trace the
// actual evaluator entries on the gate, outside all timed samples.
const kernel=new Set(["agreement","blocking","cycles","evidence","physical","repair","ownership",
    "status","transport","rope","dense","width","width-kernel","public-healthy"])
const moduleFor={
    supply:"incremental",
    "public-healthy":"array-invocation",coordinates:"coordinates",runs:"gap-runs",scatter:"scatter",
    patterns:"container",stored:"recovery",ranks:"ranks",rope:"rope",dense:"transfer",
    width:"width","width-kernel":"width",credit:"traversal","capacity-work":"capacity",
    "structural-work":"container","pattern-spans":"adapter",cuts:"refine"
}

const selected=process.argv.slice(2)
for (const name of selected) assert(trials.some(spec=>spec.split(" ")[0]===name),name)
execFileSync(process.execPath,[fileURLToPath(new URL("routes.mjs",import.meta.url))],
    {stdio:"inherit",windowsHide:true})
let count=0
for (const spec of trials) {
    const [name,...args]=spec.split(" ")
    if (selected.length && !selected.includes(name)) continue
    const tag="pilot-"+spec.replace(" --","-")
    if (name==="gate") args.push("--ledger",fileURLToPath(
        new URL("../../logs/phase2/"+tag+".ledger.ndjson",import.meta.url)))
    const start=performance.now()
    const required=name==="gate" ? ["lower","transfer","evaluate","project"] : [
        (moduleFor[name] ?? "evaluate")+".js"]
    const flags=name==="ownership" ? ["--max-old-space-size=128"] :
        name==="members" || name==="compact" ? ["--max-old-space-size=256"] : []
    const {output,records}=name==="public-healthy" ?
        run("../array-cases/run.mjs",["--healthy"],tag,required,flags,true) :
        run("./"+name+".mjs",args,tag,required,flags,kernel.has(name))
    const data=JSON.parse(output)
    writeFileSync(new URL("../../logs/phase2/"+tag+".json",import.meta.url),output)
    const seconds=((performance.now()-start)/1000).toFixed(2)
    console.log(spec,seconds+"s",new Set(records.map(r=>r.pid)).size,"instrumented processes")
    if (name==="gate") console.log(JSON.stringify(data))
    if (spec==="healthy") {
        const samples=data.rows.flatMap(row=>row.samples)
        console.log("Standalone samples over reference budget",samples.filter(x=>x.over).length,"of",samples.length)
    }
    count++
}
console.log(count,"pilot trials complete. Results and receipts in logs/phase2/")
