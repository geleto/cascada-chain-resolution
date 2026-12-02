const getOwnPropertyDescriptor = Object.getOwnPropertyDescriptor

// A private control Error carries a throw from one exact host action to the
// owning boundary. It is never a language result or an execution's fatal state.
class ActionThrowError extends Error {
    constructor(reason) {
        super("Host action threw", { cause: reason })
        this.name = "ActionThrowError"
    }
}

function isActionThrowError(reason) {
    return Error.isError(reason) && Object.getPrototypeOf(reason) === ActionThrowError.prototype
}

const ERROR_KIND = Object.freeze({
    ChainValueFailed: "ChainValueFailed",
    ContextValueFailed: "ContextValueFailed",
    AssignmentValueFailed: "AssignmentValueFailed",
    OperationInputFailed: "OperationInputFailed",
    PathSegmentFailed: "PathSegmentFailed",
    InvalidPathSegment: "InvalidPathSegment",
    ThenAccessFailed: "ThenAccessFailed",
    ThenInvocationFailed: "ThenInvocationFailed",
    ImportReflectionFailed: "ImportReflectionFailed",
    DeclarationValidation: "DeclarationValidation",
    DeclarationReflectionFailed: "DeclarationReflectionFailed",
    NullLookup: "NullLookup",
    ScalarLookup: "ScalarLookup",
    LookupReflectionFailed: "LookupReflectionFailed",
    InvalidExpressionValue: "InvalidExpressionValue",
    QueryReflectionFailed: "QueryReflectionFailed",
    MissingFunction: "MissingFunction",
    NotAFunction: "NotAFunction",
    InvocationFailed: "InvocationFailed",
    ControlledCallbackFailed: "ControlledCallbackFailed",
    InvalidCallbackResult: "InvalidCallbackResult",
    ScalarConversionFailed: "ScalarConversionFailed",
    UnsupportedMutation: "UnsupportedMutation",
    ExportReflectionFailed: "ExportReflectionFailed",
    PropertyMutationFailed: "PropertyMutationFailed",
    PropertyValidation: "PropertyValidation",
    InvalidManagedReceiver: "InvalidManagedReceiver",
    InvalidArrayLength: "InvalidArrayLength",
    InvalidArrayOperation: "InvalidArrayOperation",
    ExternalLocationConflict: "ExternalLocationConflict",
    ExternalPropertyReadFailed: "ExternalPropertyReadFailed",
    ExternalPropertyWriteFailed: "ExternalPropertyWriteFailed",
    ExternalPropertyDeleteFailed: "ExternalPropertyDeleteFailed",
    ExternalCapabilityEscape: "ExternalCapabilityEscape",
    InvalidExternalSnapshot: "InvalidExternalSnapshot",
    DivideByZero: "DivideByZero",
    ImportBindingMissing: "ImportBindingMissing",
    IncompatibleOperands: "IncompatibleOperands",
    InvalidConcurrentLimit: "InvalidConcurrentLimit",
    InvalidTextValue: "InvalidTextValue",
    IteratorFailed: "IteratorFailed",
    LoadFailed: "LoadFailed",
    NaNResult: "NaNResult",
    NotDestructurable: "NotDestructurable",
    NotIterable: "NotIterable",
    UnknownVariable: "UnknownVariable",
    Multiple: "Multiple",
})

class PoisonError extends Error {
    constructor(message, errorContext, kind, options) {
        super(message, options)
        this.name = "PoisonError"
        this.errorContext = errorContext
        this.kind = kind
    }
}

class CompoundPoisonError extends PoisonError {
    constructor(leaves) {
        const kind = leaves.every(error => error.kind === leaves[0].kind)
            ? leaves[0].kind
            : ERROR_KIND.Multiple
        const context = leaves[0].errorContext
        const commonContext = leaves.every(error => Object.is(error.errorContext, context))
            ? context : undefined
        super("Multiple Errors", commonContext, kind)
        this.name = "CompoundPoisonError"
        this.errors = Object.freeze(leaves)
    }
}

class FatalError extends Error {
    constructor(cause, errorContext) {
        super(
            errorMessage(cause, "Cascada execution failed with a non-Error value"),
            { cause },
        )
        this.name = "FatalError"
        this.errorContext = errorContext
    }
}

function isPoisonError(error) {
    if (!Error.isError(error)) return false
    const prototype = Object.getPrototypeOf(error)
    return prototype === PoisonError.prototype || prototype === CompoundPoisonError.prototype
}
function isFatalError(error) {
    return Error.isError(error) && Object.getPrototypeOf(error) === FatalError.prototype
}

function createFatalError(reason, errorContext) {
    return isFatalError(reason)
        ? reason
        : Object.freeze(new FatalError(reason, errorContext))
}

function failExecution(operationContext, reason) {
    throw operationContext.execution.fail(
        createFatalError(reason, operationContext.errorContext),
    )
}

// Entry and continuation callers select live work before this shared envelope.
// It classifies escaping defects; it does not repeat their routing/lifetime checks.
function runWithFatalGuard(operationContext, work, value) {
    try {
        if (operationContext.execution._externalActionActive) {
            throw new Error(
                "Cascada execution cannot be re-entered from external code",
            )
        }
        return work(value)
    } catch (reason) {
        failExecution(
            operationContext,
            isActionThrowError(reason) ? reason.cause : reason,
        )
    }
}

// Exact-action producers share one private escape protocol. Their consumers
// supply classification after surrounding runtime helpers unwind.
function runExternalAction(operationContext, action) {
    const execution = operationContext.execution
    const previousExternalActionActive = execution._externalActionActive
    execution._externalActionActive = true
    try {
        try {
            return action()
        } finally {
            execution._externalActionActive = previousExternalActionActive
            const fatal = execution.fatalError
            if (fatal !== null) throw fatal
        }
    } catch (reason) {
        if (isFatalError(reason)) failExecution(operationContext, reason)
        throw new ActionThrowError(reason)
    }
}

// Configuration uses the same host-action escape, without an execution.
function runDeclarationAction(action) {
    try {
        return action()
    } catch (reason) {
        if (isFatalError(reason)) throw reason
        throw new ActionThrowError(reason)
    }
}

function runDeclarationBoundary(work) {
    try {
        return catchExternalAction(() => work(runDeclarationAction), reason =>
            isPoisonError(reason) ? reason : Object.freeze(new PoisonError(
                errorMessage(reason, "Could not inspect declaration input"),
                undefined,
                ERROR_KIND.DeclarationReflectionFailed,
                { cause: reason },
            )))
    } catch (reason) {
        // A valid configuration call can expose a runtime defect even though
        // there is no execution to fail or source location to attribute.
        throw createFatalError(reason)
    }
}

// Consume only the private ActionThrowError from an exact action. An ordinary internal throw
// passes through unchanged to the fatal guard, even when it is a PoisonError.
function catchExternalAction(work, onFailure) {
    let failure
    try {
        return work()
    } catch (reason) {
        if (!isActionThrowError(reason)) throw reason
        failure = reason.cause
    }
    // The owning transition's classification and failure effect are outside
    // recovery. A defect in either must escape to the fatal envelope.
    return onFailure(failure)
}

function catchExternalThrow(
    work,
    operationContext,
    kind,
    onFailure = value => value,
) {
    return catchExternalAction(work, failure =>
        onFailure(createPoisonError(failure, operationContext, kind)))
}

// Successful native Error values are data; fatal results still fail immediately.
function runExternalBoundary(operationContext, kind, action) {
    const value = catchExternalThrow(
        () => runExternalAction(operationContext, action),
        operationContext,
        kind,
    )
    if (isFatalError(value)) failExecution(operationContext, value)
    return isPoisonError(value) ? createPoisonError(value, operationContext, kind) : value
}

function createPoisonError(reason, operationContext, kind) {
    if (isFatalError(reason)) failExecution(operationContext, reason)
    if (isPoisonError(reason)) {
        if (reason.errorContext !== undefined || operationContext.errorContext === undefined) return reason
        if (reason instanceof CompoundPoisonError) {
            // A mixed-source group has no group context, but its sourced
            // leaves must keep theirs. Attribute only unclaimed leaves.
            if (reason.errors.every(error => error.errorContext !== undefined)) return reason
            return combineErrors(reason.errors.map(error => createPoisonError(error, operationContext, error.kind)))
        }
        return Object.freeze(new PoisonError(reason.message, operationContext.errorContext, reason.kind, {
            // A validation diagnostic has no raw cause. Its original identity
            // anchors deduplication across separate receptions at this source.
            cause: Object.hasOwn(reason, "cause") ? reason.cause : reason,
        }))
    }
    return Object.freeze(
        new PoisonError(
            errorMessage(reason, "External action failed with a non-Error value"),
            operationContext.errorContext,
            kind,
            { cause: reason },
        ),
    )
}

function validationError(message, operationContext, kind) {
    return Object.freeze(
        new PoisonError(
            message,
            operationContext.errorContext,
            kind,
        ),
    )
}

// Intrinsic checks use a fixed vocabulary. Repeating the same check in one
// source operation reports one failure, including across deferred deliveries.
function intrinsicValidationError(work, kind, message, cause) {
    const failures = work.intrinsicFailures ??= []
    const existing = failures.find(error => error.kind === kind && error.message === message)
    if (existing) return existing
    const error = cause === undefined ? validationError(message, work.operationContext, kind) :
        Object.freeze(new PoisonError(message, work.operationContext.errorContext, kind, { cause }))
    failures.push(error)
    return error
}

function declarationValidationError(message) {
    return Object.freeze(new PoisonError(message, undefined, ERROR_KIND.DeclarationValidation))
}

function pathAccessError(value, operationContext) {
    return validationError(
        "Cannot access property through missing or primitive value",
        operationContext,
        value === null || value === undefined
            ? ERROR_KIND.NullLookup
            : ERROR_KIND.ScalarLookup,
    )
}

// Preserve Object.is source equality in Maps, which otherwise merge signed zeros.
const NEGATIVE_ZERO_CONTEXT = Symbol("negative zero Error context")

// Compounds contain deduplicated leaves. Consume the input once and keep the
// largest existing union for reuse. A lone input needs no traversal or index.
const MAX_DIAGNOSTIC_LEAVES = 0xffffffff
function combineErrors(errors, operationContext = undefined) {
    let first, leaves, causes, largest
    for (const error of errors) {
        if (!isPoisonError(error)) throw new TypeError("Error collection requires poison")
        if (!first) { first = error; continue }
        if (error === first) continue
        if (!leaves) {
            leaves = []
            causes = new Map()
            add(first)
        }
        if (!add(error)) return Object.freeze(new PoisonError(
            "Invalid Array length", operationContext?.errorContext, ERROR_KIND.InvalidArrayLength))
    }
    if (!first) throw new TypeError("Error combination requires at least one poison")
    if (!leaves) return first
    // Every input is a subset of the union. Equal size proves completeness.
    if (largest?.errors.length === leaves.length) return largest
    return leaves.length === 1 ? leaves[0] : Object.freeze(new CompoundPoisonError(leaves))

    function add(error) {
        if (!(error instanceof CompoundPoisonError)) return addLeaf(error)
        if (!largest || error.errors.length > largest.errors.length) largest = error
        for (const leaf of error.errors) if (!addLeaf(leaf)) return false
        return true
    }

    function addLeaf(error) {
        const cause = Object.hasOwn(error, "cause") ? error.cause : error
        let sources = causes.get(cause)
        if (!sources) causes.set(cause, (sources = new Map()))
        const source = Object.is(error.errorContext, -0) ? NEGATIVE_ZERO_CONTEXT : error.errorContext
        let kinds = sources.get(source)
        if (!kinds) sources.set(source, (kinds = new Set()))
        if (!kinds.has(error.kind)) {
            if (leaves.length === MAX_DIAGNOSTIC_LEAVES) return false
            kinds.add(error.kind)
            leaves.push(error)
        }
        return true
    }
}

function errorMessage(reason, objectFallback) {
    if (Error.isError(reason)) {
        const descriptor = getOwnPropertyDescriptor(reason, "message")
        return descriptor && "value" in descriptor &&
            typeof descriptor.value === "string"
            ? descriptor.value
            : objectFallback
    }
    return reason === null || (
        typeof reason !== "object" &&
        typeof reason !== "function"
    )
        ? String(reason)
        : objectFallback
}

export {
    CompoundPoisonError,
    ERROR_KIND,
    FatalError,
    PoisonError,
    catchExternalAction,
    catchExternalThrow,
    combineErrors,
    createPoisonError,
    failExecution,
    declarationValidationError,
    isActionThrowError,
    isFatalError,
    isPoisonError,
    pathAccessError,
    runDeclarationBoundary,
    runExternalAction,
    runExternalBoundary,
    runWithFatalGuard,
    validationError, intrinsicValidationError,
}
