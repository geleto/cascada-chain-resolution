const fs = require("fs"), f = process.argv[2]
let s = fs.readFileSync(f, "utf8")
const rep = (a, b) => { if (!s.includes(a)) throw new Error("missing " + a.slice(0, 70)); s = s.replace(a, b) }
rep(`        if (index >= extent.maximum) return hole
        const fromRear = rear => pointAt(input, rear, true, placement => capacityAtRear(placement, size, rear, cause, ctx))`,
`        console.log("PSC", id, "point", index, back)
        if (index >= extent.maximum) return hole
        const fromRear = rear => { console.log("PSC", id, "fromRear", rear); return pointAt(input, rear, true, placement => { console.log("PSC", id, "rear placement", rear, placement && placement.value); return capacityAtRear(placement, size, rear, cause, ctx) }) }
        if (!back) { const L = extent.length; console.log("PSC", id, "extent.length pending?", isPending(L, ctx), isPending(L, ctx) ? "" : L); if (isPending(L, ctx)) markPromiseHandled(continueGraphTransition(L, ctx, v => console.log("PSC", id, "extent.length settled", v)), ctx) }`)
rep(`    output.capacitySuffix = { input, size, cause }`, `    output.capacitySuffix = { input, size, cause }
    if (raw.signal?.pending) markPromiseHandled(continueGraphTransition(raw.signal.pending, ctx, () => console.log("PSC", id, "raw.signal fired")), ctx)
    console.log("PSC", id, "raw.signal keys", raw.signal && Object.keys(raw.signal))`)
fs.writeFileSync(f, s)
