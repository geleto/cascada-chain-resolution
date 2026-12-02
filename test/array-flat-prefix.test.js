import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import * as r from "../src/index.js"
import { OrderedThenable } from "./ordered-thenable.js"
import { assertGraph } from "./graph-oracle.js"

const tick = () => new Promise(setImmediate)
const watch = value => {
    const state = { pending: true }
    if (value?.then) value.then(value => Object.assign(state, { pending: false, value }),
        error => Object.assign(state, { pending: false, error }))
    else Object.assign(state, { pending: false, value })
    return state
}

describe("finite flat prefix publication", function () {
    this.timeout(45000)

    for (const mode of Object.values(r.CHAIN_MODE)) for (const ordered of [false, true])
        it(`preserves descent counts through adjacent repeated references: ${mode}, ordered=${ordered}`, async () => {
            const ctx = { execution: new r.Execution(), errorContext: "finite repeated references" }
            const gate = () => ordered ? new OrderedThenable() : Promise.withResolvers()
            const first = gate(), back = gate(), self = gate()
            const a = [first.promise ?? first], b = [], c = [b, back.promise ?? back, self.promise ?? self]
            b.push(c, c)
            const wrap = value => new r.Chain(value, ctx, mode)
            const result = wrap(r.run(wrap([a]), [], "flat", [7], ctx, {}))
            first.resolve(c)
            await tick()
            back.resolve(a)
            await tick()
            const full = watch(r.export(result, [], ctx))
            await tick()
            assert(full.pending)
            self.resolve(c)
            await tick()
            const modelA = [], modelB = [], modelC = [modelB, modelA]
            modelA.push(modelC); modelB.push(modelC, modelC); modelC.push(modelC)
            assert(!full.pending)
            assertGraph(full.value, [modelA].flat(7))
            assert.equal(ctx.execution.fatalError, null)
        })

    for (const mode of Object.values(r.CHAIN_MODE)) for (const delivery of ["native", "ordered"])
        for (const failed of [false, true]) it(`separates a proved prefix from required discovery: ${mode}, ${delivery}, failed=${failed}`, async () => {
            const ctx = { execution: new r.Execution(), errorContext: "finite prefix" }
            const gate = delivery === "native" ? Promise.withResolvers() : new OrderedThenable()
            const cause = r.validationError("late discovery", ctx, r.ERROR_KIND.OperationInputFailed)
            const array = ["A"]
            array.push(array, gate.promise ?? gate)
            const source = new r.Chain([array], ctx, mode)
            const result = new r.Chain(r.run(source, [], "flat", [4], ctx, {}), ctx, mode)
            const point = watch(r.lookupPath(result, [1], ctx))
            const crop = new r.Chain(r.run(result, [], "slice", [1, 2], ctx, {}), ctx, mode)
            const search = watch(r.run(crop, [], "includes", ["A"], ctx, {}))
            const full = watch(r.export(result, [], ctx))
            await tick()
            assert(full.pending)
            if (mode === r.CHAIN_MODE.Complete) { assert(point.pending); assert(search.pending) }
            else { assert.equal(point.value, "A"); assert.equal(search.value, true) }
            r.assignPath(source, [], ["later"], ctx)
            gate.resolve(failed ? cause : [])
            await tick()
            assert(!full.pending)
            if (failed) assert.equal(full.value, cause)
            else {
                const model = ["A"]; model.push(model, [])
                assert.equal(full.value.length, [model].flat(4).length)
                assert.deepEqual(full.value.slice(0, 4), ["A", "A", "A", "A"])
            }
            assert.deepEqual(r.export(source, [], ctx), ["later"])
            assert.equal(ctx.execution.fatalError, null)
        })

    for (const mode of [r.CHAIN_MODE.Sequential, r.CHAIN_MODE.Unordered])
        it(`opens a newly selected contribution while another stays open: ${mode}`, async () => {
            const ctx = { execution: new r.Execution(), errorContext: "finite open contribution" }
            const wrap = value => new r.Chain(value, ctx, mode)
            const link = Promise.withResolvers(), first = Promise.withResolvers(), tail = Promise.withResolvers()
            const cycle = wrap(r.run(wrap(["A", link.promise]), [], "concat", [first.promise, ["B"], tail.promise], ctx, {}))
            link.resolve(r.lookupPath(cycle, [], ctx))
            await tick()
            const result = wrap(r.run(wrap([r.lookupPath(cycle, [], ctx)]), [], "flat", [3], ctx, {}))
            const initial = watch(r.lookupPath(result, [1], ctx)), selected = watch(r.lookupPath(result, [4], ctx))
            await tick()
            assert.equal(initial.value, "A")
            assert(selected.pending)
            first.resolve([])
            await tick()
            assert.equal(selected.value, "B")
            const beyond = watch(r.lookupPath(result, [5], ctx))
            await tick()
            assert(beyond.pending)
            tail.resolve([])
            await tick()
            assert.equal(beyond.value, "B")
            assert.equal(await r.lookupPath(result, ["length"], ctx), 7)
        })

    for (const mode of [r.CHAIN_MODE.Sequential, r.CHAIN_MODE.Unordered])
        it(`retains depth-zero presence without consuming the payload: ${mode}`, async () => {
            const ctx = { execution: new r.Execution(), errorContext: "finite presence" }, gate = Promise.withResolvers()
            const array = []; array.push(array, [gate.promise])
            const source = new r.Chain([array], ctx, mode)
            const result = new r.Chain(r.run(source, [], "flat", [3], ctx, {}), ctx, mode)
            const item = watch(r.lookupPath(result, [0], ctx)), exported = watch(r.export(result, [], ctx))
            await tick()
            assert(!item.pending)
            assert(exported.pending)
            gate.resolve(7)
            await tick()
            assert(!exported.pending)
            assert.equal(ctx.execution.fatalError, null)
        })

    for (const [fixture, expected] of [["array-flat-prefix", 768], ["array-flat-prefix-huge", 18]])
        it(`checks native finite graphs and compact depth with ${fixture}`, () => {
            const child = spawnSync(process.execPath, [...process.execArgv, "--unhandled-rejections=strict",
                "--max-old-space-size=256", `test/fixtures/${fixture}.mjs`], { encoding: "utf8", timeout: 40000 })
            assert.equal(child.status, 0, child.error?.message ?? child.stderr)
            const result = JSON.parse(child.stdout)
            assert.equal(result.programs ?? result.cases, expected)
        })

    for (const control of ["normal", "loader", "counter"])
        it(`bounds progressive discoveries with ${control} instrumentation`, () => {
            const child = spawnSync(process.execPath, [...process.execArgv, "--unhandled-rejections=strict",
                "test/fixtures/array-flat-prefix-work.mjs"], { encoding: "utf8", timeout: 15000,
                env: { ...process.env, CASCADA_WORK_NOOP_LOADER: control === "loader" ? "1" : "0",
                    CASCADA_FLAT_PREFIX_NOOP_COUNTER: control === "counter" ? "1" : "0" } })
            assert.equal(child.status, control === "normal" ? 0 : 1, child.error?.message ?? child.stderr)
            if (control === "normal") assert.equal(JSON.parse(child.stdout).cases, 15)
            else assert.match(child.stderr, control === "loader" ? /requires its runtime counter loader/ : /must count executed graph work/)
        })
})
