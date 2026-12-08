// Power-check gx (or another oracle script) against the repo's executable safeguard faults.
// node power.mjs <oracle.mjs> <programs> <filterRegex> [concurrency]
import { pathToFileURL } from "node:url"
import fs from "node:fs"
import path from "node:path"
import { spawn } from "node:child_process"

const BASE = "C:/Users/Gele/AppData/Local/Temp/cascada-array-audits/6621710-claude-opus-20261205"
const CLONE = BASE + "/src-clone"
const [oracle = "gx.mjs", programs = "400", filter = "^array-", conc = "4"] = process.argv.slice(2)
const { SAFEGUARDS } = await import(pathToFileURL(CLONE + "/test/safeguards/registry.mjs").href)
const skipWitness = /bounds|releases|retain|retention|work|collect|stack|depth|memory|heap|leak|counter|quadratic|notif/i
const selected = SAFEGUARDS.filter(s => new RegExp(filter).test(s.id) && !s.open && !s.witnesses.every(w => skipWitness.test(w)))
console.log(`selected ${selected.length} of ${SAFEGUARDS.length}`)
const work = path.join(BASE, "power-runs")
fs.rmSync(work, { recursive: true, force: true })
fs.mkdirSync(work)

function prepare(s, i) {
    const dir = path.join(work, String(i))
    fs.cpSync(CLONE + "/src", dir + "/src", { recursive: true })
    fs.cpSync(CLONE + "/test/ordered-thenable.js", dir + "/test/ordered-thenable.js")
    for (const f of s.faults) {
        const file = path.join(dir, f.file)
        const text = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n")
        const find = f.find.replace(/\r\n/g, "\n")
        if (!text.includes(find)) return null
        fs.writeFileSync(file, text.replace(find, f.replace))
    }
    return dir
}
function runOne(dir) {
    return new Promise(resolve => {
        const p = spawn(process.execPath, [path.join(BASE, "probes", oracle), "1", programs], { env: { ...process.env, SRC: dir } })
        let out = ""
        p.stdout.on("data", d => out += d)
        p.stderr.on("data", d => out += d)
        const t = setTimeout(() => p.kill(), 300000)
        p.on("close", code => { clearTimeout(t); resolve({ code, out }) })
    })
}
const results = []
let next = 0
async function worker() {
    while (next < selected.length) {
        const i = next++, s = selected[i]
        const dir = prepare(s, i)
        if (!dir) { results.push(`${s.id}: FAULT TEXT NOT FOUND`); continue }
        const { code, out } = await runOne(dir)
        const m = out.match(/done \d+ programs from \d+: (\d+) with problems, (\d+) errors/)
        const detected = m ? Number(m[1]) + Number(m[2]) : -1
        results.push(`${detected > 0 ? "DETECT" : detected === 0 ? "miss  " : "crash "} ${s.id} problems=${m ? m[1] : "?"} errors=${m ? m[2] : "?"} exit=${code}`)
        fs.rmSync(dir, { recursive: true, force: true })
    }
}
await Promise.all(Array.from({ length: Number(conc) }, worker))
results.sort()
console.log(results.join("\n"))
console.log(`detected ${results.filter(x => x.startsWith("DETECT")).length} / ${results.length}`)
