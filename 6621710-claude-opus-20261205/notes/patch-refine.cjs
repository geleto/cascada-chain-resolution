const fs = require("fs"), f = process.argv[2]
let s = fs.readFileSync(f, "utf8")
const nl = s.includes("\r\n") ? "\r\n" : "\n"
function ins(after, text) { const i = s.indexOf(after); if (i < 0) throw new Error("missing " + after); s = s.slice(0, i + after.length) + nl + text + s.slice(i + after.length) }
const desc = 'const desc = n => n && JSON.stringify(Array.from({ length: n.length }, (_, i) => { const p = restrict(n, i, i + 1); return p.covered ? (p.placement ? p.placement.value : "?stored") : "_" }))'
ins("            const refine = window && (() => {",
`                if (globalThis.__trace) { ${desc}; console.log("  refine start window", JSON.stringify(window), "source.node", desc(source.node), "source.current", desc(source.current?.node)) }`)
ins("                source = finishRange(windowPredecessor(source, window, this, ctx)) ?? source",
`                if (globalThis.__trace) { ${desc}; console.log("  refine new source node", desc(source.node), source.minimum, source.maximum); if (!source.node) observeSequenceLayout(source, ctx, n => console.log("  refine new source settled", desc(n))) }`)
fs.writeFileSync(f, s)
