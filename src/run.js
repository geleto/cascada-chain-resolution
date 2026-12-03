import * as arrayInvocation from "./array-invocation.js"
import * as errorUtils from "./error.js"
import * as invocation from "./invocation.js"
import * as languageProperties from "./language-properties.js"
import * as languageValues from "./language-values.js"
import * as managedInvocation from "./managed-invocation.js"
import { CHAIN_MODE } from "./chain.js"
import { capturePlacement } from "./property-versions.js"
import { certainPoison, wholeArrayEvidence, supplyErrorEvidence } from "./error-evidence.js"
import {
    transformProperty,
    walkMutationPath,
} from "./mutations.js"

function run(chain, path, method, args, operationContext, facts, delivery) {
    const operation = new invocation.InvocationWork(chain, path, operationContext, facts, method, [...args])
    operation.delivery = delivery
    delivery.carriesEvidence = true
    if (!operation.repair) {
        const permutation = method === "sort" || method === "toSorted" || method === "reverse" || method === "toReversed"
        const preservesRange = permutation || method === "concat" || operation.mode === CHAIN_MODE.Complete &&
            (method === "fill" || method === "copyWithin")
        // A gated push-only Array supplies an unchanged prefix even before
        // dispatch. Propagate only positions every successful edit preserves.
        const start = args[method === "fill" ? 1 : 0], end = args[2]
        const prefix = preservesRange && typeof start === "number" && start > 0 ? Math.trunc(start) : 0
        const suffix = method === "fill" && typeof end === "number" && end >= 0 ? Math.trunc(end) : Infinity
        operation.receiveEvidence = (inspect, terminal, queue) => {
            if (inspect === certainPoison) supplyErrorEvidence(operation.resultEvidence, inspect, queue)
            else if (terminal && preservesRange && inspect.range) {
                if (permutation || method === "concat") {
                    const retained = permutation ? wholeArrayEvidence(inspect) : inspect
                    return supplyErrorEvidence(operation.resultEvidence, retained, queue)
                }
                const preserved = (query, first, limit) => {
                    inspect.range(query, first, Math.min(prefix, limit))
                    inspect.range(query, Math.max(suffix, first), limit)
                }
                const proof = query => preserved(query, 0, Infinity)
                proof.range = preserved
                if (inspect.root) proof.root = inspect.root
                supplyErrorEvidence(operation.resultEvidence, proof, queue)
            } else if (inspect.root) supplyErrorEvidence(operation.resultEvidence, inspect.root, queue)
        }
    }
    path = args = undefined
    const mutation = operation.mutation
    const result = invocation.invokeMethod(
        operation,
        selectMethodDescription,
        (invokeWithReceiver, beforeWait) => {
            const invokeMutation = (receiver, state) => {
                operation.preserveReceiverBaseline = state.preserveBaseline
                return invokeWithReceiver(receiver, state.present)
            }
            operation.beforeWait = beforeWait
            const native = access => access.selectReceiver(access.end,
                errorUtils.ERROR_KIND.InvocationFailed, invokeWithReceiver)
            if (!mutation || operation.route.externalScope) return operation.observe(invokeWithReceiver, native)
            return operation.mutate((scope, state, working, start) => {
                if (start === operation.route.path.length) return invokeMutation(scope, state)
                return runMutation(working, start, operation, invokeMutation)
            })
        },
        delivery,
    )
    const append = mutation && chain._openAppend
    if (append) append.update(capturePlacement(chain._state, "value", operationContext))
    chain = undefined
    const output = mutation ? operation.finishMutation(result) : operation.finish(result)
    if (append && typeof output === "number" && output > append.maximum)
        throw new Error("Push exceeds the entry's declared maximum contribution")
    return output
}

function runMutation(scope, start, operation, invokeMutation) {
    const { operationContext } = operation
    return walkMutationPath(
        scope.holder,
        operation,
        target => {
            if (
                target.propertyKind !==
                languageProperties.ORDINARY_PROPERTY
            ) {
                const error = languageProperties.propertyValidationError(
                    "run cannot use an Array or String length property " +
                    "as a mutation receiver",
                    operationContext,
                )
                target.replaceReceiver(error)
                return error
            }
            return transformProperty(target, operationContext, invokeMutation)
        }, { start, publication: scope.publication,
            onTargetCaptured: operation.mode !== CHAIN_MODE.Complete ? () => {
                scope.targetCaptured = true
                operation.narrowScope?.()
            } : undefined },
    )
}

function selectMethodDescription(invocationWork, externalAccess) {
    const {
        method,
        mutation,
        receiver,
        receiverPresent,
    } = invocationWork
    if (errorUtils.isPoisonError(receiver)) return receiver
    if (!receiverPresent) {
        return errorUtils.validationError(
            "run receiver path does not exist",
            invocationWork.operationContext,
            errorUtils.ERROR_KIND.NullLookup,
        )
    }
    if (method === "constructor") {
        return invocation.methodNotCallableError(
            method,
            invocationWork.operationContext,
        )
    }

    const type = invocationWork.receiverCapture?.roots[0].type ??
        languageValues.typeOf(receiver, invocationWork.operationContext)
    if (mutation && (invocationWork.appendOnly || invocationWork.missingOutput) && (type !== languageValues.TYPE.Array || externalAccess))
        return errorUtils.validationError("Push-only mutation requires a managed Array", invocationWork.operationContext,
            errorUtils.ERROR_KIND.InvalidArrayOperation)
    if (externalAccess && type === languageValues.TYPE.External) {
        return {
            prepareArguments: () => invocationWork.exportArguments(),
            invoke: args => externalAccess.call(invocationWork.receiver, method, args, invocationWork.retainOutput),
        }
    }

    if (type === languageValues.TYPE.Array) {
        return arrayInvocation.selectArrayMethodDescription(invocationWork)
    }
    if (
        type === languageValues.TYPE.Record ||
        type === languageValues.TYPE.ManagedClass
    ) {
        return managedInvocation.selectManagedMethodDescription(invocationWork)
    }
    if (mutation) {
        return errorUtils.validationError(
            "run receiver does not support mutation",
            invocationWork.operationContext,
            errorUtils.ERROR_KIND.UnsupportedMutation,
        )
    }
    if (type === languageValues.TYPE.String) {
        const callable = getStringMethod(
            method,
            invocationWork.operationContext,
        )
        if (errorUtils.isPoisonError(callable)) return callable
        return invocation.selectFunctionMethodDescription(callable, invocationWork)
    }
    return errorUtils.validationError(
        "run receiver does not support methods",
        invocationWork.operationContext,
        errorUtils.ERROR_KIND.NotAFunction,
    )
}

function getStringMethod(method, operationContext) {
    const descriptor = Object.getOwnPropertyDescriptor(
        String.prototype,
        method,
    ) ?? Object.getOwnPropertyDescriptor(Object.prototype, method)
    if (!descriptor) {
        return invocation.methodNotCallableError(method, operationContext, false)
    }
    return "value" in descriptor && typeof descriptor.value === "function"
        ? descriptor.value
        : invocation.methodNotCallableError(method, operationContext)
}

export { run }
