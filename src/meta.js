import { reconsider } from "./ownership.js"
import { activateRelationships, visitParentPlacements } from "./parent-placements.js"
import * as errorUtils from "./error.js"

const TYPE = Object.freeze({
    Error: 1,
    Array: 2,
    Function: 3,
    String: 4,
    Primitive: 5,
    Record: 6,
    ManagedClass: 7,
    External: 8,
})

const DECLARATION_MANAGED = 1
const DECLARATION_EXTERNAL = 2

const IDENTITY_DECLARATIONS = new WeakMap()
const MANAGED_PROTOTYPES = new Set()

function metaOf(value, operationContext) {
    return operationContext.execution._metadata.get(value)
}

function getOrCreateMeta(
    value,
    operationContext,
    type = undefined,
    admittedPrototype = undefined,
) {
    if (type === undefined) return requireMeta(value, operationContext)
    const metadata = operationContext.execution._metadata
    let meta = metadata.get(value)
    if (!meta) {
        meta = admittedPrototype === undefined ? { type } : { type, admittedPrototype }
        if (
            (meta.type === TYPE.Record || meta.type === TYPE.ManagedClass) &&
            meta.admittedPrototype === undefined
        ) {
            throw new TypeError("Managed container admission requires a prototype")
        }
        metadata.set(value, meta)
    } else if (meta.type !== type) {
        throw new TypeError("Admitted type cannot change")
    }
    return meta
}

// The consuming boundary owns reflection failure, including its poison kind
// and graph effect. A failed inspection must not select a different category.
function inspectAdmissionMetaFacts(value, operationContext) {
    return classifyTypeFacts(value, action => errorUtils.runExternalAction(operationContext, action))
}

function classifyTypeFacts(value, reflect) {
    try {
        // This order is the admission-precedence contract.
        if (errorUtils.isPoisonError(value)) return { type: TYPE.Error }
        if (Error.isError(value)) return { type: TYPE.External }
        if (typeof value === "function") return { type: TYPE.Function }
        const declaration = IDENTITY_DECLARATIONS.get(value)
        if (declaration === DECLARATION_EXTERNAL) return { type: TYPE.External }
        if (reflect(() => Array.isArray(value))) return { type: TYPE.Array }

        const admittedPrototype = reflect(() => Object.getPrototypeOf(value))
        if (admittedPrototype === null || isPlainObjectPrototype(admittedPrototype, reflect))
            return { type: TYPE.Record, admittedPrototype }

        return declaration === DECLARATION_MANAGED ||
            MANAGED_PROTOTYPES.has(admittedPrototype)
            ? { type: TYPE.ManagedClass, admittedPrototype }
            : { type: TYPE.External, admittedPrototype }
    } finally { value = undefined }
}

function isPlainObjectPrototype(prototype, reflect) {
    let constructor
    try {
        if (prototype === Object.prototype) return true
        if (prototype === null) return false
        if (reflect(() => Object.getPrototypeOf(prototype)) !== null) return false
        constructor = reflect(() => Object.getOwnPropertyDescriptor(prototype, "constructor"))?.value
        // A null-rooted class also has a constructor pointing back to its
        // prototype. Only the native Object constructor identifies a realm's base.
        return typeof constructor === "function" &&
            reflect(() => Object.getOwnPropertyDescriptor(constructor, "prototype"))?.value === prototype &&
            Function.prototype.toString.call(constructor) === Function.prototype.toString.call(Object)
    } finally { prototype = constructor = undefined }
}

// Declarations stop at the first invalid prototype; snapshots collect failures
// through the remaining chain. The boundary owns diagnostics and may return a
// failure from onUnsafe to stop inspection.
function inspectManagedPrototype(prototype, reflect, onUnsafe) {
    try {
        while (prototype !== null) {
            if (isPlainObjectPrototype(prototype, reflect)) return undefined
            const descriptor = reflect(() => Object.getOwnPropertyDescriptor(prototype, "then"))
            if (descriptor && (!("value" in descriptor) || typeof descriptor.value === "function")) {
                const failure = onUnsafe()
                if (failure) return failure
            }
            prototype = reflect(() => Object.getPrototypeOf(prototype))
        }
    } finally { prototype = undefined }
}

function identityDeclarationOf(value) {
    return IDENTITY_DECLARATIONS.get(value)
}

function setIdentityDeclaration(value, declaration) {
    IDENTITY_DECLARATIONS.set(value, declaration)
}

function addManagedPrototype(prototype) {
    MANAGED_PROTOTYPES.add(prototype)
}

function isObjectLike(value) {
    return value !== null && (
        typeof value === "object" ||
        typeof value === "function"
    )
}

function requireMeta(value, operationContext) {
    const meta = metaOf(value, operationContext)
    if (!meta) {
        throw new TypeError("Value metadata requires prior admission")
    }
    return meta
}

function requiresCopyOnWrite(value, operationContext, ownsPlacement) {
    const meta = metaOf(value, operationContext)
    if (meta?.imported || meta?.readLeaseCount || meta?.retentionParents) return true
    let count = 0
    const allowed = ownsPlacement ? 0 : 1
    visitParentPlacements(value, operationContext, (owner, key) => {
        if (!ownsPlacement?.(owner, key)) count++
        return count <= allowed
    })
    return count > allowed
}

function isTraversableType(type) {
    return type === TYPE.Array ||
        type === TYPE.Record ||
        type === TYPE.ManagedClass
}

function hasReadLease(value, operationContext) {
    return (metaOf(value, operationContext)?.readLeaseCount ?? 0) > 0
}

function incrementReadLease(value, operationContext) {
    if (!isObjectLike(value)) return false
    const meta = requireMeta(value, operationContext)
    if (!isTraversableType(meta.type)) return false
    activateRelationships(value, operationContext)
    meta.readLeaseCount = (meta.readLeaseCount ?? 0) + 1
    return true
}

function decrementReadLease(value, operationContext) {
    if (!isObjectLike(value)) return
    const meta = requireMeta(value, operationContext)
    const count = meta.readLeaseCount ?? 0
    if (count < 1) {
        throw new Error("Read lease underflow")
    }
    if (count === 1) {
        delete meta.readLeaseCount
        // A later write can now reuse the source in place.
        delete meta.cursorSuffix
    } else meta.readLeaseCount = count - 1
    reconsider(value, operationContext)
}

function markImported(value, operationContext) {
    const meta = requireMeta(value, operationContext)
    meta.imported = true
}

function isImported(value, operationContext) {
    return metaOf(value, operationContext)?.imported === true
}

export {
    TYPE,
    DECLARATION_EXTERNAL,
    DECLARATION_MANAGED,
    addManagedPrototype,
    decrementReadLease,
    getOrCreateMeta,
    hasReadLease,
    incrementReadLease,
    isImported,
    identityDeclarationOf,
    inspectAdmissionMetaFacts,
    inspectManagedPrototype,
    classifyTypeFacts,
    isObjectLike,
    isPlainObjectPrototype,
    isTraversableType,
    markImported,
    metaOf,
    requireMeta,
    requiresCopyOnWrite,
    setIdentityDeclaration,
}
