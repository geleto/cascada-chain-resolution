const fs = require("fs"), f = process.argv[2]
let s = fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n")
const rep = (a, b) => { if (!s.includes(a)) throw new Error("missing " + a.slice(0, 70)); s = s.replace(a, b) }
rep(`    const extent = sequenceExtent(input), raw = captureSequenceLayout(input, ctx)
    const output = selectedSequence(input.operands, extent, raw.signal ?? {},
        () => projectKnownSuffix(readSequenceLayout(raw), size, cause, ctx), ctx)`,
`    const extent = sequenceExtent(input), raw = captureSequenceLayout(input, ctx)
    const id = (globalThis.__psc = (globalThis.__psc ?? 0) + 1)
    console.log("PSC", id, "size", size.minimum, size.maximum, "extent", extent.minimum, extent.maximum, "input.node", Boolean(input.node), "raw.node", Boolean(raw.node), "signal", raw.signal ? (raw.signal.pending ? "pending" : "settled") : "NONE")
    const output = selectedSequence(input.operands, extent, raw.signal ?? {},
        () => { console.log("PSC", id, "select"); const r = projectKnownSuffix(readSequenceLayout(raw), size, cause, ctx); console.log("PSC", id, "known node", Boolean(r.node)); return r }, ctx)
    console.log("PSC", id, "output.node", Boolean(output.node))`)
fs.writeFileSync(f, s)
