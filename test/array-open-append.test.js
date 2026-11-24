import assert from "node:assert/strict"
import * as r from "../src/index.js"
import { ArrayView } from "../src/array-view.js"

const context = () => ({ execution: new r.Execution(), errorContext: "open append" })
const access = { mayPoisonScope: false, maximumCount: 2 }
const push = (chain, value, ctx) => r.run(chain, [], "push", [value], ctx, { mutationScopeDepth: 0 })

describe("ordered open append contributions", () => {
    for (const hasItem of [false, true]) it(`bounds discovery of a repeated open contribution, item=${hasItem}`, async () => {
        const ctx = context(), source = new r.Chain([], ctx), hold = Promise.withResolvers()
        const opened = r.enter(source, [], ctx, { ...access, maximumCount: 1 }, () => hold.promise)
        const shared = ArrayView.order(r.lookupPath(source, [], ctx), ctx)
        let result = hasItem ? new r.Chain(r.run(source, [], "concat", ["B"], ctx, {}), ctx) : source
        for (let i = 0; i < 12; i++)
            result = new r.Chain(r.run(result, [], "concat", [r.lookupPath(result, [], ctx)], ctx, {}), ctx)
        const before = shared.listeners.size
        const cursor = r.iterate(result, [], ctx, { windowEnd: 2 }), pull = cursor.next()
        assert(shared.listeners.size - before <= 24, "demand expands only the paths it can use")
        if (hasItem) {
            assert.equal(r.run(result, [], "includes", ["B"], ctx, {}), true)
            const step = await pull
            assert.equal(r.lookupPath(step.value, [], ctx), "B")
            assert(r.isPending(step.index, ctx))
            await cursor.return()
        }
        hold.resolve()
        await opened
        if (hasItem) assert.equal(await (await pull).index, 0)
        else assert((await pull).done)
        assert.equal(await r.lookupPath(result, ["length"], ctx), hasItem ? 4096 : 0)
    })

    it("discovers a guaranteed item before an unrelated unbounded concat tail", async () => {
        const ctx = context(), before = new r.Chain([], ctx), first = Promise.withResolvers(), tail = Promise.withResolvers()
        const opened = r.enter(before, [], ctx, { ...access, maximumCount: 1 }, () => first.promise)
        const partial = new r.Chain(r.run(before, [], "concat", [["B"], tail.promise], ctx, {}), ctx)
        const joined = new r.Chain(r.run(partial, [], "concat", ["later"], ctx, {}), ctx)
        assert.equal(r.run(joined, [], "includes", ["B"], ctx, {}), true)
        const cursor = r.iterate(joined, [], ctx, { windowEnd: 2, metadata: ["index0", "revindex0"] })
        const step = await cursor.next()
        assert.equal(r.lookupPath(step.value, [], ctx), "B")
        assert(r.isPending(step.index, ctx))
        assert(r.isPending(step.metadata.revindex0, ctx))
        await cursor.return()
        first.resolve()
        await opened
        assert.equal(await step.index, 0)
        tail.resolve(["C"])
        assert.equal(await step.metadata.revindex0, 2)
    })
    it("settles Boolean endpoints independently of unknown prefix and suffix widths", async () => {
        const ctx = context(), before = new r.Chain([], ctx), after = new r.Chain([], ctx)
        const first = Promise.withResolvers(), last = Promise.withResolvers()
        let earlier
        const openBefore = r.enter(before, [], ctx, access, ref => { earlier = ref; return first.promise })
        const openAfter = r.enter(after, [], ctx, access, () => last.promise)
        const combined = new r.Chain(r.run(before, [], "concat", [["B"], r.lookupPath(after, [], ctx), ["D"]], ctx, {}), ctx)
        const cursor = r.iterate(combined, [], ctx, { metadata: ["first", "last", "index0", "revindex0"] })
        const step = await cursor.next()
        assert.equal(r.lookupPath(step.value, [], ctx), "B")
        assert.equal(step.metadata.last, false)
        assert(r.isPending(step.metadata.revindex0, ctx))
        assert(r.isPending(step.metadata.first, ctx))
        await cursor.return()
        push(earlier, "A", ctx)
        assert.equal(await step.metadata.first, false)
        assert(r.isPending(step.metadata.index0, ctx))
        first.resolve()
        last.resolve()
        await Promise.all([openBefore, openAfter])
        assert.equal(await step.metadata.index0, 1)
        assert.equal(await step.metadata.revindex0, 1)
    })
    it("exposes a complete-mode prefix only when every permitted append fits", async () => {
        for (const maximumCount of [1, undefined]) {
            const ctx = context(), chain = new r.Chain(["A"], ctx, r.CHAIN_MODE.Complete), hold = Promise.withResolvers()
            let inside
            const entry = r.enter(chain, [], ctx, { ...access, maximumCount }, ref => { inside = ref; return hold.promise })
            const first = r.lookupPath(chain, [0], ctx)
            if (maximumCount === 1) assert.equal(first, "A")
            else assert(r.isPending(first, ctx))
            assert.equal(push(inside, "B", ctx), 2)
            hold.resolve()
            await entry
            assert.equal(await first, "A")
            assert.deepEqual(await r.export(chain, [], ctx), ["A", "B"])
        }
    })
    for (const missing of [false, true])
        it(`admits a bounded later contribution before an optional earlier one ends (${missing})`, async () => {
            const ctx = context(), source = new r.Chain([], ctx, r.CHAIN_MODE.Unordered), hold = Promise.withResolvers()
            let inner
            const opened = r.enter(source, [], ctx, { ...access, maximumCount: 1 }, ref => { inner = ref; return hold.promise })
            const result = push(source, "B", ctx)
            const metadata = ["index", "index0", "first", "length", "last", "revindex", "revindex0"]
            const cursor = r.iterate(source, [], ctx, { windowEnd: 2, metadata })
            const item = await cursor.next()
            assert.equal(r.lookupPath(item.value, [], ctx), "B")
            assert(r.isPending(item.index, ctx))
            assert.equal(item.metadata.last, true)
            assert.equal(item.metadata.revindex, 1)
            assert.equal(item.metadata.revindex0, 0)
            assert(r.isPending(item.metadata.first, ctx))
            assert.equal(r.run(source, [], "includes", ["B"], ctx, {}), true)
            const cause = r.validationError("missing", ctx, r.ERROR_KIND.OperationInputFailed)
            if (missing) r.appendMissingOutput(inner, cause, ctx)
            hold.resolve()
            await opened
            assert.equal(await item.index, missing ? 1 : 0)
            assert.equal(await item.metadata.index0, missing ? 1 : 0)
            assert.equal(await item.metadata.index, missing ? 2 : 1)
            assert.equal(await item.metadata.length, missing ? 2 : 1)
            assert.equal(await item.metadata.first, !missing)
            assert.equal(await result, missing ? 2 : 1)
            if (missing) await assert.rejects(cursor.next(), e => e === cause)
            else assert((await cursor.next()).done)
        })
    for (const mode of [r.CHAIN_MODE.Sequential, r.CHAIN_MODE.Unordered]) {
        it(`splices a known prefix without closing the append issuer in mode ${mode}`, async () => {
            const ctx = context(), chain = new r.Chain(["A"], ctx, mode), gate = Promise.withResolvers()
            let inside
            const entry = r.enter(chain, [], ctx, access, ref => { inside = ref; return gate.promise })
            const removed = r.run(chain, [], "splice", [0, 1, "X"], ctx, { mutationScopeDepth: 0 })
            assert(!r.isPending(removed, ctx))
            assert.deepEqual(r.export(new r.Chain(removed, ctx), [], ctx), ["A"])
            assert.equal(r.lookupPath(chain, [0], ctx), "X")
            const replaced = new r.Chain(r.run(chain, [], "with", [0, "Y"], ctx, {}), ctx, mode)
            assert.equal(r.lookupPath(replaced, [0], ctx), "Y")
            assert.equal(push(inside, "B", ctx), 2)
            gate.resolve()
            await entry
            assert.deepEqual(await r.export(chain, [], ctx), ["X", "B"])
            assert.deepEqual(await r.export(replaced, [], ctx), ["Y", "B"])
        })
        it(`finds a retained marker while the append issuer is still open in mode ${mode}`, async () => {
            const ctx = context(), chain = new r.Chain([], ctx, mode), hold = Promise.withResolvers()
            let inside
            const opened = r.enter(chain, [], ctx, access, ref => { inside = ref; return hold.promise })
            const earlier = r.hasError(chain, [], ctx), all = r.getErrors(chain, [], ctx)
            const cause = r.validationError("missing item", ctx, r.ERROR_KIND.OperationInputFailed)
            r.appendMissingOutput(inside, cause, ctx)
            assert.equal(r.hasError(chain, [], ctx), true)
            assert.equal(await earlier, true)
            assert(r.isPending(all, ctx))
            assert.equal(r.isPoisoned(chain, [], ctx), false)
            hold.resolve()
            await opened
            assert.equal(await all, cause)
        })
        it(`reserves earlier appends before a later parent push in mode ${mode}`, async () => {
            const ctx = context(), chain = new r.Chain(["A"], ctx, mode), gate = Promise.withResolvers()
            let inside
            const entry = r.enter(chain, [], ctx, access, ref => { inside = ref; return gate.promise })
            const before = new r.Chain(r.lookupPath(chain, [], ctx), ctx, mode)
            assert.equal(r.lookupPath(before, [0], ctx), "A")
            assert.equal(r.lookupPath(inside, ["length"], ctx), 1)
            const parentLength = push(chain, "D", ctx)
            assert(r.isPending(parentLength, ctx))
            assert.equal(r.run(chain, [], "at", [-1], ctx, {}), "D")
            assert.equal(push(inside, "B", ctx), 2)
            assert.equal(r.lookupPath(before, [1], ctx), "B")
            const cause = r.validationError("missing", ctx, r.ERROR_KIND.OperationInputFailed)
            assert.equal(r.appendMissingOutput(inside, cause, ctx), 3)
            gate.resolve()
            await entry
            assert.equal(await parentLength, 4)
            assert.equal(r.lookupPath(chain, [2], ctx), cause)
            assert.equal(r.lookupPath(chain, [3], ctx), "D")
            assert.equal(r.lookupPath(before, ["length"], ctx), 3)
            assert.equal(r.lookupPath(before, [3], ctx), undefined)
        })
        it(`keeps nested issuance independent of its parent's closure in mode ${mode}`, async () => {
            const ctx = context(), chain = new r.Chain([], ctx, mode), hold = Promise.withResolvers()
            let inner, nested
            r.enter(chain, [], ctx, access, outer => {
                nested = r.enter(outer, [], ctx, access, ref => { inner = ref; return hold.promise })
                push(outer, "B", ctx)
            })
            const later = push(chain, "C", ctx)
            assert.equal(push(inner, "A", ctx), 1)
            hold.resolve()
            await nested
            assert.equal(await later, 3)
            assert.deepEqual(await r.export(chain, [], ctx), ["A", "B", "C"])
        })
    }
    for (const mode of Object.values(r.CHAIN_MODE))
        it(`orders a possible whole-scope failure before outside reads, writes, and repair in mode ${mode}`, async () => {
            const ctx = context(), chain = new r.Chain(["A"], ctx, mode), gate = Promise.withResolvers()
            let inside
            const entry = r.enter(chain, [], ctx, { mayPoisonScope: true }, ref => {
                inside = ref
                return gate.promise
            })
            const cursor = r.iterate(chain, [], ctx), item = cursor.next()
            const later = push(chain, "C", ctx)
            assert(r.isPending(later, ctx))
            assert.equal(push(inside, "B", ctx), 2)
            const cause = r.validationError("whole", ctx, r.ERROR_KIND.OperationInputFailed)
            r.poisonPath(inside, [], cause, ctx)
            gate.resolve()
            await entry
            await assert.rejects(item, e => e === cause)
            assert.equal(await later, cause)
            r.repairPath(chain, [], ctx)
            assert.deepEqual(r.export(chain, [], ctx), ["A", "B"])
        })
})
