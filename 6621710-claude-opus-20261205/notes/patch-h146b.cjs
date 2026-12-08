const fs = require("fs"), f = process.argv[2]
let s = fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n")
const a = `        if (take && back && (source.capacityInput || source.capacitySuffix)) {
            // A suffix of a suffix has the same original rear coordinates.
            const suffix = source.capacitySuffix
            const kept = yield rangeSteps(suffix?.input ?? source.capacityInput, count, true, true, ctx)
            result = projectSuffixCapacity(kept, suffix?.size ?? sequenceExtent(source), suffix?.cause ?? source.capacityCause, ctx)
            break
        }`
const b = `        if (take && back && source.capacityInput) {
            const size = sequenceExtent(source), cause = source.capacityCause
            const kept = yield rangeSteps(source.capacityInput, count, true, true, ctx)
            const padding = extentHoles(projectedCount(size, -count, ctx), ctx)
            const masked = capacitySequence(concatSequence(padding, kept, ctx, { extent: size }), ctx, cause)
            const clipped = projectEdge(masked, count, true, true, ctx, true)
            const over = widthInRange(size, MAX_ARRAY_LENGTH)
            if (typeof over === "boolean") result = over ? clipped : kept
            else {
                result = selectedSequence(kept.operands, sequenceExtent(kept), valueSignal(over, ctx),
                    exceeds => exceeds ? clipped : kept, ctx)
                projectEdgePoints(result, masked, sequenceExtent(kept), count, true, true, ctx)
            }
            break
        }`
if (!s.includes(a)) throw new Error("missing rangeSteps hunk")
s = s.replace(a, b)
fs.writeFileSync(f, s)
