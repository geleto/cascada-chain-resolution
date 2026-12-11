// From any checkout, pass the directory of the frozen kernel as the argument.
import assert from "node:assert/strict"
import { resolve } from "node:path"
import { setImmediate as nextTurn } from "node:timers/promises"
import { pathToFileURL } from "node:url"

const kernel = await import(pathToFileURL(resolve(process.argv[2] ?? ".", "src/index.js")))
const scatterMode = kernel.CHAIN_MODE.Scatter ?? kernel.CHAIN_MODE.Unordered
const waiting = Symbol("waiting")

function track(result) {
    const state = { value: waiting }
    state.done = Promise.resolve(result).then(value => { state.value = value })
    return state
}

// A failed prefix makes each consumer's result an Error. On success the
// range contains one slot. flat and indexOf skip an absent slot. The other
// three consumers observe its flag even when the underlying slot is absent.
async function probe(mode, method, consumer, role, delivery) {
    const ctx = { execution: new kernel.Execution(), errorContext: "sparse selection audit" }
    const wrap = (value, policy = mode) => new kernel.Chain(value, ctx, policy)
    const call = (source, name, args = []) => kernel.run(source, [], name, args, ctx, {})
    const flagged = role !== "clean hole"
    const present = role === "flagged undefined" || method === "toReversed"
    const consumesAbsence = consumer === "whole" || consumer === "includes" || consumer === "at"
    const badOnSuccess = flagged && (present || consumesAbsence)
    const slotError = kernel.createPoisonError("slot flag", ctx)
    const rootError = kernel.createPoisonError("operand failure", ctx)
    const end = wrap(role === "flagged undefined" ? [undefined] : Array(1), scatterMode)
    if (flagged) kernel.poisonPath(end, [0], slotError, ctx)
    const block = kernel.lookupPath(end, [], ctx)

    function observe(source) {
        const reversed = wrap(call(source, method))
        if (consumer === "whole") return reversed
        return wrap(call(reversed, consumer, consumer === "at" || consumer === "flat" ? [0] : [undefined]))
    }

    const label = [mode, method, consumer, role, delivery].join(" / ")
    const ready = observe(wrap(block))
    assert.equal(await kernel.hasError(ready, [], ctx), badOnSuccess, label)
    assert.equal(await kernel.getErrors(ready, [], ctx), badOnSuccess ? slotError : null, label)

    const prefix = Promise.withResolvers()
    const joined = wrap(call(wrap([], kernel.CHAIN_MODE.Complete), "concat", [prefix.promise, block]))
    const subject = observe(wrap(call(joined, "slice", [-1])))
    const status = track(kernel.hasError(subject, [], ctx))
    const exact = track(kernel.getErrors(subject, [], ctx))
    await nextTurn()
    const first = status.value
    assert.equal(exact.value, waiting, label + " chose a cause during the hold")
    if (badOnSuccess) assert(first === true || first === waiting, label + " excluded a certain failure")
    else assert.equal(first, waiting, label + " decided a conditional result")

    prefix.resolve(delivery === "failure" ? rootError : delivery === "empty" ? [] : [7, 8])
    // Every required input is now available. A turn also drains native Promise reactions.
    await nextTurn()
    const expected = delivery === "failure" ? rootError : badOnSuccess ? slotError : null
    assert.equal(status.value, Boolean(expected), label + " final status")
    assert.equal(exact.value, expected, label + " final cause")
    await Promise.all([status.done, exact.done])
    assert.equal(ctx.execution.fatalError, null, label)
    return !badOnSuccess ? "conditional" : first === true ? "early" : "delayed"
}

const totals = { early: 0, delayed: 0, conditional: 0 }
const rows = []
for (const method of ["reverse", "toReversed"]) {
    for (const consumer of ["flat", "indexOf", "includes", "at", "whole"]) {
        const row = { method, consumer, early: 0, delayed: 0, conditional: 0 }
        for (const mode of Object.values(kernel.CHAIN_MODE)) {
            for (const role of ["clean hole", "flagged hole", "flagged undefined"]) {
                for (const delivery of ["empty", "nonempty", "failure"]) {
                    const outcome = await probe(mode, method, consumer, role, delivery)
                    row[outcome]++
                    totals[outcome]++
                }
            }
        }
        rows.push(row)
    }
}
console.table(rows)
console.log(JSON.stringify(totals))
if (totals.delayed) process.exitCode = 1
