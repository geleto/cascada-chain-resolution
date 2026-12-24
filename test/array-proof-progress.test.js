// Live freeze controls. The portable catalogue tests do not import the runtime.
import assert from "node:assert/strict"
import { execute, at, pending } from "./array-cases/runner.mjs"
import { widthCases } from "./array-cases/history.mjs"
import { methodCases } from "./array-cases/methods.mjs"
import { undef } from "./array-cases/program.mjs"

describe("Early Array answers", () => {
    it("reports an unavoidable copyWithin failure before the end settles", async () => {
        const cases = Array.from(methodCases()).filter(p => /^copy-(pair|one)-/.test(p.id))
        assert.equal(cases.length, 6)
        for (const p of cases) for (const mode of ["Stream", "Scatter"]) {
            const trace = await execute(p, mode)
            const label = mode + "/" + p.id
            const pair = p.id.startsWith("copy-pair-")
            assert.deepEqual(at(trace, "issue")["a.has"], pair ? true : pending, label)
            assert.equal(at(trace, "K")["a.has"], p.id !== "copy-one-small", label)
        }
    })

    it("releases a parked point when independent slice widths cross its threshold", async () => {
        for (const p of widthCases()) for (const mode of ["Stream", "Scatter"]) {
            const trace = await execute(p, mode)
            const label = mode + "/" + p.id
            const [first, second] = p.schedule
            const rise = p.controls.K.value === 2
            const value = rise ? p.id.includes("-fill-") ? 1 : 8 : undef
            assert.deepEqual(at(trace, first).point, pending, label)
            const parked = at(trace, second), fresh = at(trace, second + ".issue")
            assert.deepEqual(fresh.fresh, value, label)
            assert.deepEqual(parked.point, value, label)
            assert.deepEqual(parked[rise ? "upper" : "lower"], pending, label)
            assert.deepEqual(parked.length, pending, label)
            assert.equal(at(trace, "P").length, rise ? 5 : 1, label)
        }
    })
})
