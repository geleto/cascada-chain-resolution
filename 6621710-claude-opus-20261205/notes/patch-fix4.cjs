const fs = require("fs"), f = process.argv[2]
let s = fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n")
const rep = (a, b) => { if (!s.includes(a)) throw new Error("missing " + a.slice(0, 60)); s = s.replace(a, b) }
rep("        return capturedCapacityPoint(point, sequenceExtent(input), index, cause, ctx)",
    "        return capturedCapacityPoint(point, inRange(input, sumWidths(MAX_ARRAY_LENGTH, index)), cause, ctx)")
rep(`function capturedCapacityPoint(point, size, index, cause, ctx) {
    // The pending point owns its captured candidates. Its continuation needs
    // only their rear coordinate and the numeric size of the original Array.
    return { release: point.release, placement: continueGraphTransition(point.placement, ctx,
        placement => capacityAtRear(placement, size, index, cause, ctx)) }
}`, `function capturedCapacityPoint(point, overflow, cause, ctx) {
    const project = p => capacityPlacement(p, cause, ctx)
    return { release: point.release, placement: continueGraphTransition(overflow, ctx, lost =>
        lost ? continueGraphTransition(point.placement, ctx, project) : point.placement) }
}`)
fs.writeFileSync(f, s)
