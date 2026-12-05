import { retainOperands } from "./array-sequence-layout.js"
import { OperationOwner, releaseOnClose } from "./operation-lifecycle.js"
import { captureIdentity } from "./captured-identity.js"
import { ArrayView, isLogicalArray } from "./array-view.js"
import { activeAncestors, pushAncestor, findAncestor } from "./array-ancestry.js"
import * as internalSteps from "./internal-step.js"
import * as errorUtils from "./error.js"
import * as languageProperties from "./language-properties.js"
import * as languageValues from "./language-values.js"
import * as metadata from "./meta.js"
import * as propertyVersions from "./property-versions.js"
import { captureSequence } from "./array-sequence.js"
import { consumeArrayValue } from "./array-layout.js"
import { markPromiseHandled } from "./thenable-subscription.js"

const stringConcat = String.prototype.concat
const arrayJoin = Array.prototype.join

function toStringValue(value, ancestry, operation) {
    return internalSteps.continueGraphTransition(
        toPrimitiveValue(value, ancestry, operation),
        operation.operationContext,
        primitive => {
            if (errorUtils.isPoisonError(primitive)) return primitive
            if (typeof primitive === "symbol")
                return conversionError(operation, "Cannot convert a Symbol value to a string")
            // Logical conversion leaves only primitives; no host coercion remains.
            return Reflect.apply(stringConcat, "", [primitive])
        },
        undefined,
        operation,
    )
}

function toNumberValue(value, operation) {
    return internalSteps.continueGraphTransition(
        toPrimitiveValue(value, undefined, operation),
        operation.operationContext,
        primitive => {
            if (errorUtils.isPoisonError(primitive)) return primitive

            if (typeof primitive === "symbol" || typeof primitive === "bigint")
                return conversionError(operation, `Cannot convert ${typeof primitive} to a number`)
            return +primitive
        },
        undefined,
        operation,
    )
}

function toPrimitiveValue(value, ancestry, operation) {
    // Call inputs and selected graph values have already crossed reception.
    // Their internal availability cannot introduce another recoverable rejection.
    return internalSteps.continueGraphTransition(
        value,
        operation.operationContext,
        resolved => {
            if (errorUtils.isPoisonError(resolved)) return resolved

            if (isLogicalArray(resolved, operation.operationContext))
                return ancestry ? nestedArrayText(resolved, ancestry, operation) : joinLogicalArray(resolved, ",", undefined, operation)
            if (
                resolved === null ||
                (
                    typeof resolved !== "object" &&
                    typeof resolved !== "function"
                )
            ) return resolved
            const type = languageValues.typeOf(resolved, operation.operationContext)
            if (type === languageValues.TYPE.Record) {
                return metadata.requireMeta(
                    resolved,
                    operation.operationContext,
                ).admittedPrototype === null
                    ? conversionError(operation)
                    : "[object Object]"
            }
            return type === languageValues.TYPE.ManagedClass
                ? "[object Object]"
                : conversionError(operation)
        },
        undefined,
        operation,
    )
}

// These primitives have infallible numeric conversion without host inspection.
function isNumericPrimitive(value) {
    return value == null || typeof value === "number" || typeof value === "string" || typeof value === "boolean"
}

function toIntegerOrInfinity(value, operation) {
    return internalSteps.continueGraphTransition(
        toNumberValue(value, operation),
        operation.operationContext,
        number => {
            if (errorUtils.isPoisonError(number)) return number

            if (Number.isNaN(number) || number === 0) return 0
            if (!Number.isFinite(number)) return number
            return Math.trunc(number)
        },
        undefined,
        operation,
    )
}

// Range geometry may consume a failed conversion before its intrinsic join
// has collected every cause. Only a consumer that selects the failure takes
// its diagnostic past the lifetime of the optional numeric argument.
class PendingNumericError extends propertyVersions.PendingFailure {
    constructor(cause, ctx, retain) {
        super(cause, ctx)
        this.retain = retain
    }
    retainDiagnostic() {
        this.retain?.()
        this.retain = undefined
    }
}

function numericControl(value, owner) {
    const ctx = owner.operationContext
    if (!isLogicalArray(value, ctx)) return toIntegerOrInfinity(value, owner)
    const conversion = new OperationOwner(ctx)
    conversion.intrinsicFailures = owner.intrinsicFailures ??= []
    let failed = false, signal, exact, unregister, pending
    conversion.preparationFailed = () => {
        failed = true
        conversion.preparationFailed = undefined
        owner.preparationFailed?.()
        if (signal) {
            signal.resolve(pending = new PendingNumericError(exact, ctx, detach))
            signal = undefined
        }
    }
    const result = toIntegerOrInfinity(value, conversion)
    value = undefined
    if (!languageValues.isPending(result, ctx)) { conversion.close(); return result }
    unregister = releaseOnClose(owner, () => conversion.close())
    exact = internalSteps.continueGraphTransition(result, ctx, number => {
        detach()
        if (pending) pending.retain = undefined
        pending = undefined
        conversion.close()
        signal?.resolve(number)
        signal = undefined
        return number
    }, undefined, conversion)
    if (!languageValues.isPending(exact, ctx)) return exact
    markPromiseHandled(exact, ctx)
    if (failed) return pending = new PendingNumericError(exact, ctx, detach)
    signal = Promise.withResolvers()
    return signal.promise

    function detach() { unregister?.(); unregister = undefined }
}

function conversionError(operation, message = "Cannot convert object to primitive value", cause) {
    return errorUtils.intrinsicValidationError(operation, errorUtils.ERROR_KIND.ScalarConversionFailed, message, cause)
}

// Only actual descents extend the persistent path. Siblings share their parent's extension.
function nestedArrayText(array, ancestry, operation) {
    const conversions = ancestry.nestedText ??= new WeakMap()
    let text = conversions.get(array)
    if (text !== undefined) return text
    const ctx = operation.operationContext
    const index = ancestry.index ??= { domains: new WeakMap(), next: 0 }
    if (!ancestry.path) {
        const domain = ancestry.identity.domain
        let key = index.domains.get(domain)
        if (key === undefined) index.domains.set(domain, key = index.next++)
        ancestry.path = pushAncestor(ancestry.parentPath, key, ancestry.identity)
    }
    const identity = captureIdentity(array, ctx), key = index.domains.get(identity.domain)
    const ancestor = key === undefined ? undefined : findAncestor(activeAncestors(ancestry.path, key), identity, operation)
    const child = { identity, index, parentPath: ancestry.path }
    if (!languageValues.isPending(ancestor, ctx)) text = ancestor ? "" : joinLogicalArray(array, ",", child, operation)
    else {
        const unread = retainUnreadArray(array, operation)
        text = internalSteps.continueGraphTransition(ancestor, ctx, same => {
            try { return same ? "" : joinLogicalArray(unread.array, ",", child, operation) }
            finally { if (!--unread.uses) unread.release() }
        }, undefined, operation)
    }
    conversions.set(array, text)
    return text
}

// A pending identity decision has not yet captured this physical Array's placements.
// Each occurrence can still read them until its own decision cuts or hands off the read.
function retainUnreadArray(array, operation) {
    const pending = operation.unreadArrays ??= new Map()
    let unread = pending.get(array)
    if (!unread) {
        const ctx = operation.operationContext
        metadata.incrementReadLease(array, ctx)
        unread = { array, uses: 0, release }
        pending.set(array, unread)
        array = undefined
        let unregister
        unregister = releaseOnClose(operation, release)
        function release() {
            if (!unread.array) return
            unregister?.()
            pending.delete(unread.array)
            metadata.decrementReadLease(unread.array, ctx)
            unread.array = undefined
            if (!pending.size) operation.unreadArrays = undefined
        }
    }
    unread.uses++
    return unread
}

function joinLogicalArray(array, separator = ",", ancestry = undefined, operation) {
    ancestry ??= { identity: captureIdentity(array, operation.operationContext) }
    return consumeArrayValue(array, operation, selected => joinArrayText(selected, separator, ancestry, operation), error => error)
}

function joinArrayText(array, separator, ancestry, operation) {
    const operationContext = operation.operationContext
    if (ArrayView.region(array, operationContext)) {
        const capture = errorUtils.catchExternalThrow(() => captureSequence(array, operationContext),
            operationContext, errorUtils.ERROR_KIND.ScalarConversionFailed)
        array = undefined
        if (errorUtils.isPoisonError(capture)) return capture
        const layout = capture.ready
        const release = languageValues.isPending(layout, operationContext) ? retainOperands(capture.operands, operationContext) : undefined
        const unregister = release && releaseOnClose(operation, release)
        return internalSteps.continueGraphTransition(layout, operationContext, node => {
            try { return joinLayout(node, separator, ancestry, operation) }
            finally { unregister?.(); release?.() }
        }, undefined, operation)
    }
    const shape = errorUtils.catchExternalThrow(
        () => ({ length: ArrayView.captureLength(array, operationContext, operation) }),
        operationContext, errorUtils.ERROR_KIND.ScalarConversionFailed)
    if (errorUtils.isPoisonError(shape)) return shape
    const keys = []
    let conversions = []
    const converted = value => {
        // Failed text still collects every required Error, but its length can
        // no longer affect the result. Do not retain that success-only question.
        if (errorUtils.isPoisonError(value)) shape.length?.release?.()
        return value
    }
    errorUtils.catchExternalThrow(() => {
        for (const key of languageProperties.enumerableLanguageKeyCandidates(array, operationContext)) {
            const conversion = errorUtils.catchExternalThrow(() => {
                const value = propertyVersions.resolvePropertyValueAtKey(array, key, operationContext)
                return internalSteps.continueGraphTransition(value, operationContext, value => {
                    if (errorUtils.isPoisonError(value)) return value
                    return value === undefined || value === null ? "" : toStringValue(value, ancestry, operation)
                }, undefined, operation)
            }, operationContext, errorUtils.ERROR_KIND.ScalarConversionFailed)
            keys.push(key)
            conversions.push(internalSteps.continueGraphTransition(conversion, operationContext, converted, undefined, operation))
        }
    }, operationContext, errorUtils.ERROR_KIND.ScalarConversionFailed, failure => conversions.push(converted(failure)))
    array = undefined
    const result = internalSteps.prepareInputs(conversions, operationContext, values =>
        internalSteps.continueGraphTransition(shape.length?.read ? shape.length.read() : shape.length,
            operationContext, length => {
                // Candidates are in numeric order. Holes produce no text
                // with an empty separator, even at the native Array limit.
                const dense = keys.length === length && (!length || Number(keys[length - 1]) === length - 1)
                let failure
                try {
                    if (dense) return Reflect.apply(arrayJoin, values, [separator])
                    let text = "", previous = 0
                    for (let i = 0; i < keys.length; i++) {
                        const at = Number(keys[i])
                        if (at >= length) break
                        if (separator && at > previous) text += separator.repeat(at - previous)
                        text += values[i]
                        previous = at
                    }
                    return separator && length > previous + 1 ? text + separator.repeat(length - previous - 1) : text
                } catch (reason) {
                    failure = reason
                }
                if (!(failure instanceof RangeError)) throw failure
                return conversionError(operation, "Invalid string length", failure)
            }, undefined, operation), operation)
    conversions = undefined
    return result
}

function joinLayout(node, separator, ancestry, operation) {
    const ctx = operation.operationContext
    const { parts, inputs } = captureJoinParts(node, ancestry, operation)
    node = undefined
    return internalSteps.prepareInputs(inputs, ctx, values => {
        const text = []
        try {
            for (const part of parts) {
                if (part.left !== undefined) text.push(text[part.left] + separator + text[part.right])
                else {
                    let value = values[part.input] ?? ""
                    if (part.length > 1 && (value || separator)) value += (separator + value).repeat(part.length - 1)
                    text.push(value)
                }
            }
            return text.at(-1) ?? ""
        } catch (reason) {
            if (!(reason instanceof RangeError)) throw reason
            return conversionError(operation, "Invalid string length", reason)
        }
    }, operation)
}

function captureJoinParts(root, ancestry, operation) {
    const parts = [], inputs = [], seen = new Map(), ctx = operation.operationContext
    function visit(node) {
        if (seen.has(node)) return seen.get(node)
        let part
        if (node.left) part = { left: visit(node.left), right: visit(node.right) }
        else {
            part = { length: node.length }
            if (node.length && node.placement) {
                part.input = inputs.length
                inputs.push(propertyVersions.resolveVisiblePlacement(node.placement, ctx, selected => {
                    const value = propertyVersions.placementValue(selected)
                    return value == null ? "" : toStringValue(value, ancestry, operation)
                }))
            }
        }
        const index = parts.push(part) - 1
        seen.set(node, index)
        return index
    }
    visit(root)
    seen.clear()
    return { parts, inputs }
}

export {
    isNumericPrimitive,
    joinLogicalArray,
    numericControl,
    PendingNumericError,
    toIntegerOrInfinity,
    toNumberValue,
    toStringValue,
}
