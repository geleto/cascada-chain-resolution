const fs = require("fs"), f = process.argv[2]
let s = fs.readFileSync(f, "utf8")
const nl = s.includes("\r\n") ? "\r\n" : "\n"
const a = "        yield* within(requireMeta(this.producers, this.operationContext).outgoingPlacements)"
if (!s.includes(a)) throw new Error("missing")
// Experiment: an open selection gate still belongs to the region's own sequence; do not mask it.
s = s.replace(a, "        const open = this.gates" + nl +
"        for (const i of within(requireMeta(this.producers, this.operationContext).outgoingPlacements)) if (!open?.has(i) || !open.get(i).owner) yield i")
fs.writeFileSync(f, s)
