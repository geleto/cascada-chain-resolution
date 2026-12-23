// Preserve the three original experiments unchanged. In a second process add
// observation taps in memory. Fail on a moved site or if any reported totals differ.
import { spawnSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import assert from "node:assert/strict"

const root = fileURLToPath(new URL("../../", import.meta.url))
const experiments = ["architecture-audit", "sparse-selection-audit", "selection-model"]
function launch(args, input) {
    const run = spawnSync(process.execPath, ["--unhandled-rejections=strict", ...args], {
        cwd: root, encoding: "utf8", timeout: 90000, input, maxBuffer: 24 * 1024 * 1024, windowsHide: true
    })
    if (run.error) throw run.error
    assert(!run.signal && !run.stderr, run.stderr || run.signal)
    return run
}

function instrument(name, source) {
    const tap = (line, addition, count = 1) => {
        assert.equal(source.split(line).length, count + 1, "Experiment site changed in " + name + " at " + line)
        source = source.replaceAll(line, line + "\n" + addition)
    }
    const common = `
const capture = []
function observed(...args) { capture.push(args) }
const tables = []
console.table = row => tables.push(row)
function reportValue(v) {
    if (v === undefined) return "undefined"
    if (typeof v === "symbol") return v.description
    if (v === null || typeof v !== "object") return v
    if (v.errors) return v.errors.map(reportValue)
    return [v.kind, v.message, v.errorContext]
}
`
    if (name === "architecture-audit") {
        tap("const row = rows.get(trial.name)\n        row.cases++\n        checkpoint(row, trial.must, trial.status.value)",
            "trial.first = reportValue(trial.status.value)", 2)
        tap("const exact = await settled(trial.exact.done, trial.name)\n        if (status !== Boolean(cause) || exact !== cause) rows.get(trial.name).finalDisagreements++",
            'observed("edge",mode,back,rank,nested,delivery,trial.name,trial.must,trial.first,status,reportValue(exact))')
        tap("if (status !== (failRoot || trial.must) || !matches) rows.get(trial.name).finalDisagreements++",
            'observed("consumer",mode,role,failRoot,trial.name,trial.must,trial.first,status,reportValue(exact))')
        tap("    row.cases++\n    await nextTurn()\n    checkpoint(row, both, status.value)", "const first = reportValue(status.value)")
        tap("else if (!indexFirst) checkpoint(row, both, status.value)",
            "const intermediate = reportValue(status.value)")
        tap('const cause = await settled(exact.done, "with exact")',
            'observed("with",mode,gated,shape,indexFirst,at,both,first,intermediate,actual,reportValue(cause),' +
            '{survives,scored:gated||!indexFirst,required:indexFirst?gated&&survives:both})')
        tap("const isScatter = producer === scatterMode",
            "const before = [...status,...lengths].map(s => reportValue(s.value))")
        tap("schedules++", 'observed("splice",producer,receiver,delivery,before,after,' +
            'await Promise.all(lengths.map(v=>v.done)).then(v=>v.map(reportValue)),' +
            'await Promise.all([earlier,source,direct,successor].map(async v=>{' +
            'const out=await r.export(v,[],x.ctx);return Array.isArray(out)?out:reportValue(out)})))')
    } else if (name === "sparse-selection-audit") {
        tap("await Promise.all([status.done, exact.done])",
            'observed("sparse",label,badOnSuccess,reportValue(first),status.value,reportValue(exact.value))')
    } else {
        tap("const values = completions.map(a => nativeSlot(a, back, rank))",
            "observed(pointCounts.histories,back,rank,reportValue(predicted),...values.map(reportValue))")
        tap("overwriteCounts.arrays++", 'observed("erase",input.map(p => p.join("")).join("/"),everyChoiceFails)')
    }
    return common + source + '\nconsole.log("OBSERVED " + JSON.stringify({tables,capture}))'
}

function summarize(name, out) {
    if (name === "selection-model") return JSON.parse(out.trim())
    return out.split(/\r?\n/).filter(l => l.startsWith("{") || l.startsWith("Splice fallback"))
        .map(l => l.startsWith("{") ? JSON.parse(l) : l)
}

export function originalExperiments() {
    return experiments.map(name => {
        const source = "test/experiments/array-" + name + ".mjs"
        const file = new URL("../../" + source, import.meta.url)
        const original = launch([source])
        const totals = summarize(name, original.stdout)
        const patched = instrument(name, readFileSync(file, "utf8").replaceAll("\r", ""))
        const tapped = launch(["--input-type=module", "-"], patched)
        const [normal, data] = tapped.stdout.split("OBSERVED ")
        assert.deepEqual(summarize(name, normal), totals)
        assert.equal(tapped.status, original.status)
        const { tables, capture } = JSON.parse(data)
        // Keep each coordinate with its dictionary key, independent of generator order.
        const dictionary = new Map(), rows = []
        for (const row of capture) {
            const point = name === "selection-model" && row[0] !== "erase"
            const key = JSON.stringify(point ? row.slice(3) : row)
            if (!dictionary.has(key)) dictionary.set(key, dictionary.size)
            rows.push(point ? [dictionary.get(key), ...row.slice(0, 3)] : dictionary.get(key))
        }
        return { source, status: original.status, totals, tables,
            count: capture.length, values: Array.from(dictionary.keys(), v => JSON.parse(v)), rows }
    })
}
