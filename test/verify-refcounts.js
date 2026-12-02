import { getPromiseVersion } from "./verify-storage.js"
import { isCounterCut, logicalVersionEntries } from "./verify-parents.js"
// Test-only consistency oracle. It independently recounts projected
// placements, verifies cycle-cut shape and both parent-edge directions, and
// rejects cycles in the projected parent graph. It also runs the storage
// oracle, so every consistency check covers the facts retirement relies on.
import * as errorUtils from "../src/error.js"
import * as metadata from "../src/meta.js"
import * as propertyVersions from "../src/property-versions.js"
import * as languageProperties from "../src/language-properties.js"
import * as languageValues from "../src/language-values.js"
import { verifyStorage } from "./verify-storage.js"
import { verifyParents } from "./verify-parents.js"
import { ArrayView } from "../src/array-view.js"

function verifyRefCounts(operationContext, ...roots) {
    verifyParents(operationContext, ...roots)
    const seen = new Set()
    for (const root of roots) verifyReachable(root, seen, operationContext)

    const parentStates = new Map()
    for (const node of seen) verifyParentGraph(node, parentStates, operationContext)
    verifyStorage(operationContext, ...roots)
}

function verifyReachable(node, seen, operationContext) {
    if (!languageValues.isTraversable(node, operationContext) || seen.has(node)) return
    seen.add(node)
    verifyCycleCuts(node, operationContext)

    const counter = getRefCounter(node, operationContext)
    if (counter) {
        let frontierCount = 0
        let errorCount = 0
        const childEdges = new Map()
        const region = ArrayView.region(node, operationContext)
        if (region?.indexed?.has(node)) {
            if (!region.pending || counter.indexedRegion !== region) fatal("Stale Array region counter", operationContext)
            frontierCount++
        } else if (counter.indexedRegion) fatal("Missing Array region counter registration", operationContext)

        for (const key of languageProperties.enumerableLanguageKeys(
            node,
            operationContext,
        )) {
            const state = recountProperty(node, key, operationContext)
            const { child } = state
            if (
                languageValues.isTraversable(child, operationContext) &&
                !getRefCounter(child, operationContext)
            ) {
                fatal("Ref-indexed parent contains non-ref-indexed child", operationContext)
            }

            frontierCount += state.frontierCount
            errorCount += state.errorCount
            if (getRefCounter(child, operationContext)) {
                childEdges.set(child, (childEdges.get(child) ?? 0) + 1)
            }
        }

        if (counter.frontierCount !== frontierCount ||
            counter.errorCount !== errorCount) {
            fatal("Counter totals are inconsistent", operationContext)
        }
        for (const [child, count] of childEdges) {
            if (getRefCounter(child, operationContext).parents.get(node) !== count) {
                fatal("Parent edge count is inconsistent", operationContext)
            }
        }
        const expectedChildren = new Set([...childEdges.keys()].map(child => getRefCounter(child, operationContext).parents))
        const actualChildren = counter.counterChildren ?? new Set()
        if (expectedChildren.size !== actualChildren.size || [...expectedChildren].some(parents => !actualChildren.has(parents)))
            fatal("Counter child links are inconsistent", operationContext)
        verifyStoredParentEdges(node, operationContext)
    }

    // Cuts omit parent edges and count propagation, but every traversable
    // target in a ref-indexed raw graph still owns an independent counter.
    for (const key of languageProperties.enumerableLanguageKeys(
        node,
        operationContext,
    )) {
        const child = readPropertyForRecount(node, key, operationContext)
        if (
            counter &&
            languageValues.isTraversable(child, operationContext) &&
            !getRefCounter(child, operationContext)
        ) {
            fatal("Ref-indexed parent contains non-ref-indexed child", operationContext)
        }
        verifyReachable(child, seen, operationContext)
    }
    if (counter) {
        for (const parent of counter.parents.keys()) {
            verifyReachable(parent, seen, operationContext)
        }
    }
}

function verifyCycleCuts(node, operationContext) {
    const meta = metadata.metaOf(node, operationContext)
    const plainCuts = meta?.cycleCuts
    if (plainCuts && !(plainCuts instanceof Set)) {
        fatal("Plain cycle cuts must be stored in a Set", operationContext)
    }

    if (plainCuts) {
        for (const key of plainCuts) {
            if (typeof key !== "string") {
                fatal("Cycle cut keys must be strings", operationContext)
            }
            if (!languageProperties.hasLanguageProperty(node, key, operationContext)) {
                fatal("Cycle cut names a missing or non-enumerable property", operationContext)
            }
            if (languageValues.isPending(
                languageProperties.readLanguageProperty(node, key, operationContext),
                operationContext,
            )) {
                fatal("Pending Promise property also has a cycle cut", operationContext)
            }
            if (!languageValues.isTraversable(
                languageProperties.readLanguageProperty(node, key, operationContext),
                operationContext,
            )) {
                fatal("Cycle cut must contain a traversable value", operationContext)
            }
        }
    }

    for (const [key] of logicalVersionEntries(meta)) {
        const version = propertyVersions.getPlacementVersion(node, key, operationContext)
        // Installed versions are logical placements, even when absent or not
        // mirrored in storage. Edge/count checks below use that same surface.
        if (!Object.hasOwn(version, "value") ||
            languageProperties.classifyLanguageProperty(node, key, operationContext) !== languageProperties.ORDINARY_PROPERTY ||
            (languageValues.isPending(version.value, operationContext) && !version.promiseBacked)) {
            fatal("Invalid logical placement version", operationContext)
        }
    }
}

function verifyStoredParentEdges(node, operationContext) {
    const counter = getRefCounter(node, operationContext)
    for (const [parent, count] of counter.parents) {
        if (!languageValues.isTraversable(parent, operationContext)) {
            fatal("Parent edge points to a non-traversable value", operationContext)
        }
        if (!getRefCounter(parent, operationContext)) {
            fatal("Parent edge points to non-ref-indexed parent", operationContext)
        }
        if (!getRefCounter(parent, operationContext).counterChildren?.has(counter.parents))
            fatal("Counter parent edge has no reciprocal child link", operationContext)

        let actualCount = 0
        for (const key of languageProperties.enumerableLanguageKeys(
            parent,
            operationContext,
        )) {
            if (recountProperty(parent, key, operationContext).child === node) {
                actualCount++
            }
        }
        if (actualCount !== count) {
            fatal("Parent edge count is inconsistent", operationContext)
        }
    }
}

function verifyParentGraph(node, states, operationContext) {
    if (!getRefCounter(node, operationContext)) return
    const state = states.get(node)
    if (state === "done") return
    if (state === "active") {
        fatal("Ref-count parent graph contains a cycle", operationContext)
    }

    states.set(node, "active")
    for (const parent of getRefCounter(node, operationContext).parents.keys()) {
        verifyParentGraph(parent, states, operationContext)
    }
    states.set(node, "done")
}

// Recount each property here instead of using the count helpers being checked.
function recountProperty(node, key, operationContext) {
    const placement = languageProperties.readLanguagePlacement(node, key, operationContext)
    // A published selection may prove poison before it can name the cause.
    // A still-undecided transition remains a frontier even if it covers an old flag.
    const knownFailure = placement.transition ? placement.transition.structuralError :
        placement.ownFailure || placement.role === propertyVersions.STRUCTURAL_ERROR || placement.role === propertyVersions.ERROR_PAYLOAD
    if (knownFailure) return { child: undefined, frontierCount: 0, errorCount: 1 }
    const promiseVersion = getPromiseVersion(node, key, operationContext)
    let child = propertyVersions.placementValue(placement)
    let frontierCount = 0
    let errorCount = 0
    if (languageValues.isPending(child, operationContext)) {
        if (!promiseVersion) {
            fatal("Indexed promise property has no Promise version", operationContext)
        }
        if (metadata.metaOf(node, operationContext)?.cycleCuts?.has(key)) {
            fatal("Pending Promise property also has a cycle cut", operationContext)
        }
        child = undefined
        frontierCount = 1
    } else if (isCounterCut(node, key, operationContext)) {
        child = undefined
        frontierCount = 1
    } else if (errorUtils.isPoisonError(child)) {
        errorCount = 1
    } else if (languageValues.isTraversable(child, operationContext)) {
        const counter = getRefCounter(child, operationContext)
        if (counter) {
            frontierCount = counter.frontierCount === 0 ? 0 : 1
            errorCount = counter.errorCount === 0 ? 0 : 1
        }
    }
    return { child, frontierCount, errorCount }
}

function readPropertyForRecount(node, key, operationContext) {
    return languageProperties.readLanguageProperty(node, key, operationContext)
}

function getRefCounter(node, operationContext) {
    const meta = metadata.metaOf(node, operationContext)
    return meta?.parents ? meta : undefined
}

function fatal(message, operationContext) {
    errorUtils.failExecution(operationContext, new Error(message))
}

export { verifyRefCounts }
