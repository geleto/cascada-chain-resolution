const fs = require("fs"), f = process.argv[2]
let s = fs.readFileSync(f, "utf8")
const nl = s.includes("\r\n") ? "\r\n" : "\n"
function ins(after, text) { const i = s.indexOf(after); if (i < 0) throw new Error("missing " + after); s = s.slice(0, i + after.length) + nl + text + s.slice(i + after.length) }
const desc = 'const desc = n => n && JSON.stringify(Array.from({ length: n.length }, (_, i) => { const p = restrict(n, i, i + 1); return p.covered ? (p.placement ? p.placement.value : "?stored") : "_" }))'
ins("                const masked = yield* windowPredecessor(source, request, selection, ctx)",
`                if (globalThis.__trace) { ${desc}; console.log("cw request", first, end, back, "masked?", Boolean(masked), "sel.done", selection.done, "pendingBounds", pendingBounds(selection)); if (masked) { console.log("  masked node", desc(masked.node), masked.minimum, masked.maximum); if (!masked.node) observeSequenceLayout(masked, ctx, n => console.log("  masked settled", first, end, desc(n))) } }`)
ins("    const ranges = [[first, end]]", "")
ins("    ranges.sort((a, b) => a[0] - b[0])", `    if (globalThis.__trace) console.log("  wp ranges", JSON.stringify(ranges), "window", JSON.stringify(window), "size", size.minimum, size.maximum)`)
ins("                const scoped = selection.intervalMapping(masked ?? source, payload, choice, cause, undefined, request)",
`                if (globalThis.__trace) { ${desc}; const w = finishRange(captureWindowSteps(scoped, first, end, back, ctx)); console.log("  scoped window node", desc(w.node)); if (!w.node) observeSequenceLayout(w, ctx, n => console.log("  scoped window settled", first, end, desc(n))); if (!scoped.node) observeSequenceLayout(scoped, ctx, n => console.log("  scoped full settled", desc(n))) }`)
fs.writeFileSync(f, s)
