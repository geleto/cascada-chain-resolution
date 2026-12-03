import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"

describe("Array review history bounds", function () {
    this.timeout(60000)
    for (const disabled of [false, true]) it(disabled ? "rejects missing work instrumentation" : "bounds query, selection and copied-overlay histories", () => {
        const result = spawnSync(process.execPath, [...process.execArgv, "--expose-gc", "test/fixtures/array-review-work.mjs",
            ...(disabled ? ["--no-op-loader"] : [])], { encoding: "utf8", timeout: 50000, windowsHide: true })
        assert.ifError(result.error)
        if (disabled) {
            assert.notEqual(result.status, 0)
            assert.match(result.stderr, /Array review history counters/)
        } else assert.equal(result.status, 0, result.stdout + result.stderr)
    })
})
