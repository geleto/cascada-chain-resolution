const fs = require("fs"), f = process.argv[2]
let s = fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n")
const a = `function projectSuffixCapacity(input, size, cause, ctx) {
    if (size.maximum <= MAX_ARRAY_LENGTH) return input
`
if (!s.includes(a)) throw new Error("missing")
s = s.replace(a, `function projectSuffixCapacity(input, size, cause, ctx) {
    if (size.maximum <= MAX_ARRAY_LENGTH) return input
    // Experiment: decide the numeric overflow question before waiting for the suffix layout.
    const over = widthInRange(size, MAX_ARRAY_LENGTH)
    if (over === false) return input
    if (over !== true) {
        const projected = () => projectSuffixCapacityAfterOverflow(input, size, cause, ctx)
        const result = selectedSequence(input.operands, sequenceExtent(input), valueSignal(over, ctx), exceeds => exceeds ? projected() : input, ctx)
        if (!result.node) result.capacitySuffix = { input, size, cause }
        return result
    }
    return projectSuffixCapacityAfterOverflow(input, size, cause, ctx)
}

function projectSuffixCapacityAfterOverflow(input, size, cause, ctx) {
`)
fs.writeFileSync(f, s)
