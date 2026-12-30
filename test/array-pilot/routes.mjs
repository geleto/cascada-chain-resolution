// Test-only receipt. A caught throw, an unhandled rejection or process
// exit cannot retract a hit. Preload in the parent and every child realm.
import { appendFileSync, readFileSync, mkdirSync, writeFileSync } from "node:fs"
import { registerHooks } from "node:module"
import { fileURLToPath } from "node:url"
import { spawnSync } from "node:child_process"
import assert from "node:assert/strict"

const here=import.meta.url
const report=process.env.ARRAY_PILOT_RECEIPT
if (report) {
    const used=new Set()
    globalThis.traceArrayPilot=(route,id)=>{
        if (route==="candidate") {
            if (used.has(id)) return
            used.add(id)
        }
        appendFileSync(report,JSON.stringify({pid:process.pid,route,id})+"\n")
    }
    const root=new URL("../../src/array/",here).href
    const incumbent=new URL("../../src/array-",here).href
    registerHooks({load(url,context,next) {
        const loaded=next(url,context)
        // Pure runs have no reason to load a legacy Array module at
        // all, including in an auxiliary process or delayed callback.
        if (url.startsWith(incumbent)) {
            const id=url.slice(url.lastIndexOf("/")+1)
            globalThis.traceArrayPilot(process.env.ARRAY_PROBE_KERNEL ? "module" : "incumbent",id)
        }
        if (!url.startsWith(root)) return loaded
        let code=String(loaded.source)
        if (url===root+"lower.js") {
            const marker='throw new Error("Unimplemented Array operation: "+name)'
            assert(code.includes(marker))
            code=code.replace(marker,'globalThis.traceArrayPilot("stub",name)\n    '+marker)
        }
        if (process.env.ARRAY_PILOT_TRACE) {
            for (const [file,entry] of [["lower","lower"],["transfer","transfer"],
                ["evaluate","evaluate"],["traversal","project"]]) {
                if (url!==root+file+".js") continue
                const start=code.indexOf("export function "+entry+"(")
                const body=code.indexOf(") {",start)
                assert(start>=0 && body>start)
                code=code.slice(0,body+3)+'\n    globalThis.traceArrayPilot("candidate","'+entry+'")'+code.slice(body+3)
            }
        }
        code+='\nglobalThis.traceArrayPilot("module",'+JSON.stringify(url.slice(root.length))+')\n'
        return {...loaded,source:code}
    }})
}

export function check(records,required) {
    for (const r of records) assert(["module","candidate"].includes(r.route),"unexpected "+r.route+" "+r.id)
    for (const id of required) assert(records.some(r=>r.id===id &&
        r.route===(id.endsWith(".js")?"module":"candidate")),"missing pilot route "+id)
}

export function run(file,args,tag,required,settings=[],kernel=false) {
    const folder=new URL("../../logs/phase2/",here)
    mkdirSync(folder,{recursive:true})
    const output=fileURLToPath(new URL(tag+".ndjson",folder))
    writeFileSync(output,"")
    const trace=required?.some(id=>!id.endsWith(".js"))
    // NODE_OPTIONS also covers a fresh execFile child that inherits no
    // execArgv. Keep invocation counters out of the measured runs.
    const options=[process.env.NODE_OPTIONS,"--import="+here].filter(Boolean).join(" ")
    const result=spawnSync(process.execPath,["--expose-gc","--unhandled-rejections=strict",...settings,
        fileURLToPath(new URL(file,here)),...args],{windowsHide:true,encoding:"utf8",maxBuffer:64*1024*1024,
        env:{...process.env,NODE_OPTIONS:options,ARRAY_PROBE_KERNEL:kernel?"1":"",
            ARRAY_PILOT_RECEIPT:output,ARRAY_PILOT_TRACE:trace?"1":""}})
    const records=readFileSync(output,"utf8").trim().split(/\r?\n/).filter(Boolean).map(line=>JSON.parse(line))
    assert.equal(result.status,0,result.stderr || result.error?.message)
    if (required) check(records,required)
    return {records,output:result.stdout}
}

if (import.meta.main) {
    const {records}=run("./trip.mjs",[],"deliberate")
    assert.equal(new Set(records.filter(r=>r.route==="stub").map(r=>r.pid)).size,2)
    for (const id of ["late","child"]) {
        const hits=records.filter(r=>r.id===id)
        assert.equal(hits.length,1)
        assert.throws(()=>check(hits,[]),/unexpected stub/)
    }
    assert.throws(()=>check([],["lower.js"]),/missing pilot route/)
    assert.throws(()=>check([{route:"module",id:"lower"}],["lower"]),/missing pilot route/)
    const fallback=records.filter(r=>r.id==="array-invocation.js")
    assert.equal(fallback.length,1)
    assert.throws(()=>check(fallback,[]),/unexpected incumbent/)
    console.log("Detected deferred, child, fallback and absent routes")
}
