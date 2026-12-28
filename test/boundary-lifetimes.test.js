import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"

describe("boundary contract and lifetime regressions", () => {
    for (const stackLimit of [10, 1000]) for (const suite of ["controls", "direct"]) {
        it(`releases fill! payloads (${suite}, stack limit ${stackLimit})`, function () {
            this.timeout(70000)
            const run = spawnSync(process.execPath, [...process.execArgv,
                "--unhandled-rejections=strict", "--expose-gc",
                `--stack-trace-limit=${stackLimit}`, fileURLToPath(new URL("./fixtures/array-fill-release.mjs", import.meta.url)), suite],
            { env: { ...process.env, CASCADA_ARRAY_SHADOW: "0" }, encoding: "utf8", timeout: 60000, windowsHide: true })
            assert.ifError(run.error)
            if (suite === "direct" && run.status === 2) {
                // §8.3. Remove this exception when migrating fill!, before retiring array-interval.
                assert.deepEqual(JSON.parse(run.stdout), { cases: 3,
                    retained: ["Complete/ready/conversion", "Complete/sync/conversion"] })
                this.skip()
            }
            assert.equal(run.status, 0, run.stdout + run.stderr)
            assert.deepEqual(JSON.parse(run.stdout), { cases: suite === "direct" ? 3 : 34, retained: [] })
        })
    }

    for (const fixture of ["array-cursor-release", "array-failure-release", "array-reflection-release", "array-surface", "array-view-failure-retention", "array-range-failure-retention",
        "array-validation-retention", "array-remap-failure-retention", "deferred-validation-retention", "placement-capture-failure-retention",
        "boundary-release", "call-selection-release", "capture-fatal", "discarded-argument-leaves", "external-owner-release",
        "flat-completion", "inspection-failure-retention", "mutation-failure-retention", "path-release", "preparation-authority", "preparation-output-release", "prepared-boundaries",
        "public-surface-release", "receiver-identity", "registration-release", "result-contract", "terminal-release", "outward-registration-release"])
    for (const stackLimit of ["array-view-failure-retention", "array-range-failure-retention", "preparation-output-release",
        "array-validation-retention", "array-remap-failure-retention", "deferred-validation-retention", "placement-capture-failure-retention"].includes(fixture) ? [10, 50, 1000] : [10, 1000]) {
        it(`checks ${fixture} at stack limit ${stackLimit}`, function () {
            this.timeout(70000)
            const result = spawnSync(process.execPath, [...process.execArgv,
                "--unhandled-rejections=strict", "--expose-gc", `--stack-trace-limit=${stackLimit}`,
                `test/fixtures/${fixture}.mjs`], { encoding: "utf8", timeout: 60000, maxBuffer: 4 * 1024 * 1024 })
            assert.equal(result.error, undefined, String(result.error))
            assert.equal(result.status, 0, result.stdout + result.stderr)
        })
    }

    for (const stackLimit of [50, 1000]) {
        it(`checks completed-work-retention at stack limit ${stackLimit}`, function () {
            this.timeout(70000)
            const result = spawnSync(process.execPath, [...process.execArgv,
                "--unhandled-rejections=strict", "--expose-gc", `--stack-trace-limit=${stackLimit}`,
                "test/fixtures/completed-work-retention.js"],
            { encoding: "utf8", timeout: 60000, maxBuffer: 4 * 1024 * 1024 })
            assert.equal(result.error, undefined, String(result.error))
            assert.equal(result.status, 0, result.stdout + result.stderr)
        })
    }

    for (const plain of [false, true]) {
        it(`completes finite preparation back-references, plain=${plain}`, function () {
            this.timeout(190000)
            const result = spawnSync(process.execPath, [...process.execArgv, "--unhandled-rejections=strict",
                "test/fixtures/preparation-back-references.mjs", ...(plain ? ["--plain"] : [])],
            { encoding: "utf8", timeout: 180000, maxBuffer: 4 * 1024 * 1024 })
            assert.equal(result.error, undefined, String(result.error))
            assert.equal(result.status, 0, result.stdout + result.stderr)
        })
    }
})
