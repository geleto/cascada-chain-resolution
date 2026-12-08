import sys
p = sys.argv[1]
s = open(p, encoding='utf8').read()
old = "        let point = input.capturePoint?.(index, true)\n"
new = old + r"""        if (globalThis.__shape && !globalThis.__shown) {
            globalThis.__shown = true
            const describe = (x, d = 0) => !x || d > 3 ? String(x) : "{" + Object.keys(x).filter(k => !["obstructions"].includes(k)).join(",") +
                ` min=${x.minimum} max=${x.maximum} tail=${x.tail?.length} head=${x.head?.length} node=${x.node?.length}` +
                (x.parts ? ` parts=[${x.parts.map(q => describe(q, d + 1)).join(" ; ")}]` : "") +
                (x.mappedInput ? ` mapped=${describe(x.mappedInput, d + 1)}` : "") + (x.capacityInput ? ` cap=${describe(x.capacityInput, d + 1)}` : "") + "}"
            console.log("capacity input:", describe(input))
        }
"""
assert s.count(old) == 1
s = s.replace(old, new)
open(p, 'w', encoding='utf8', newline='').write(s)
