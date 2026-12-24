// §10.2 triage of the frozen run. A held input of an earlier producer
// can change the producer even when a later projection is independent.
// Keep each new case visible until its dependency has been reviewed.
import assert from "node:assert/strict"
import { expand, progress } from "./record.mjs"

function disposition(id, mode) {
    const complete = mode === "Complete"
    if (id === "plain-sort")
        return "The incumbent copying sort needs K to compare two cells. D24 rejects the call form before conversion."
    if (id === "payload-miss-discarded")
        return "Index 100 grows the incumbent receiver. The stored V can add another Error. D30 rejects this write."
    if (id === "double-bad-never" && mode === "Scatter")
        return "A zero count permits healthy Scatter fallback. A positive or failed count can affect old positions. D26 records the failed start even at zero."
    if (id === "supplier-unused" && mode === "Scatter")
        return "Incumbent Scatter places P at the end on a failed start. P may match or fail. D26 omits that insertion."
    if (id === "empty-projection-with-never")
        return "K decides whether the incumbent with result exists. D30 keeps an accessible copy on a miss."
    if (id === "save-never")
        return "K controls a source part and possible capacity loss. D33 also changes what survives a saved selection, nested handoff and explicit reselection."
    if (complete && /^(probe40-(none|pop!|shift!)|audit-revisit|bounded-deletion-never|priority-fill-never|assigned-after-delete-never|empty-projection-concat-never)$/.test(id))
        return "A required earlier structural control can fail the Complete source. The rewrite tests these projections on shared recovery."
    if (id === "fill-rear-never")
        return complete ? "A failed bound can fail the Complete source before append and fill." :
            "The slice bound changes membership. The later append and covering fill prove a rear value despite the unknown count. Keep this composition delay."
    if (id === "edge-never" || /^(eq-(rear|includes)-prefix|one-(tail|flag-(sparse|dense)))-host-never(-[012])?$/.test(id))
        return "A host part changes width and can push the suffix past the incumbent native limit. Complete can fail and the other modes can mark lost positions. Compare D12."
    if (/^(eq-(rear|includes)-prefix|one-(tail|flag-(sparse|dense)))-bounded-never(-[012])?$/.test(id))
        return complete ? "The bounded slice can fail Complete validation before the suffix is consumed." :
            "The earlier slice changes width. A proven suffix still suffices for the later search. Compare the direct negative start with the cropped route."
    assert.fail("Unclassified §10.2 wait in " + id + "/" + mode)
}

// Only final, still-pending scalar obligations in completed receipts count.
// A missing receipt, a rescued release, an earlier deadline miss or a
// separate cursor membership check is a different kind of evidence.
export function finalWaits(programs, rows, isolated, batches) {
    const saved = new Map(rows.map(row => [row.id, row]))
    const limited = new Map(batches.flatMap(b => b.runs.map(r => [r.id, r.trace])))
    const cases = []
    let runs = 0
    for (const p of [...programs, ...isolated]) {
        const held = Object.keys(p.controls).filter(k => p.controls[k].delivery === "never")
        if (!held.length) continue
        for (const mode of p.modes) {
            const observations = {}
            for (const route of p.routes) {
                const key = mode + "/" + route
                const trace = saved.has(p.id) ? expand(saved.get(p.id), key) : limited.get(p.id + "/" + key)
                if (!trace) continue
                const last = trace.at(-1)[0]
                const keys = progress(p, trace, mode).filter(q => q.phase === last &&
                    q.rule === "must-progress" && q.comparison === "pending").map(q => q.key)
                if (!keys.length) continue
                observations[route] = keys
                runs++
            }
            const routes = Object.keys(observations)
            if (!routes.length) continue
            const first = observations[routes[0]]
            const same = routes.every(route => JSON.stringify(observations[route]) === JSON.stringify(first))
            cases.push({ id: p.id, mode, held, ...same ? { routes, keys: first } : { observations },
                disposition: "catalogue only", reason: disposition(p.id, mode) })
        }
    }
    return { programs: new Set(cases.map(c => c.id)).size, programModes: cases.length, runs, cases }
}
