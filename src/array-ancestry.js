import { compareIdentities } from "./captured-identity.js"
import { continueGraphTransition } from "./internal-step.js"
import { isPending } from "./language-values.js"

// Each suspended occurrence keeps its own path. Extending it copies only the
// branch for this source or identity domain, so siblings can share the rest.
function activeAncestors(path, key) {
    while (path && key) {
        path = path[key % 2]
        key = Math.floor(key / 2)
    }
    return path?.top
}

function pushAncestor(path, key, identity) {
    if (!key) return { ...path, top: { identity, parent: path?.top } }
    const bit = key % 2
    return { ...path, [bit]: pushAncestor(path?.[bit], Math.floor(key / 2), identity) }
}

function findAncestor(ancestry, identity, work) {
    for (let current = ancestry; current; current = current.parent) {
        const same = compareIdentities(current.identity, identity, work)
        if (isPending(same, work.operationContext))
            return continueGraphTransition(same, work.operationContext,
                same => same ? current : findAncestor(current.parent, identity, work), undefined, work)
        if (same) return current
    }
}

export { activeAncestors, pushAncestor, findAncestor }
