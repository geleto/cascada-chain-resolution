const fs = require("fs"), f = process.argv[2]
let s = fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n")
const a = `    const extent = sequenceExtent(input), raw = captureSequenceLayout(input, ctx)
    const output = selectedSequence(input.operands, extent, raw.signal ?? {},
        () => projectKnownSuffix(readSequenceLayout(raw), size, cause, ctx), ctx)
    if (output.node) return output`
if (!s.includes(a)) throw new Error("missing")
s = s.replace(a, `    // Experiment: the overflow question selects first; only actual loss waits for the suffix layout.
    const over = widthInRange(size, MAX_ARRAY_LENGTH)
    if (over === false) return input
    const extent = sequenceExtent(input), raw = captureSequenceLayout(input, ctx)
    const known = () => selectedSequence(input.operands, extent, raw.signal ?? {},
        () => projectKnownSuffix(readSequenceLayout(raw), size, cause, ctx), ctx)
    const output = over === true ? known() :
        selectedSequence(input.operands, extent, valueSignal(over, ctx), exceeds => exceeds ? known() : input, ctx)
    if (output.node) return output`)
fs.writeFileSync(f, s)
