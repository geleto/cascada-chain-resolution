// Expectation helpers: every probe states its expected value before observing.
import * as h from "./lib.mjs"

export class Checker {
    constructor(name) { this.name = name; this.rows = []; this.fail = 0 }
    // expected: string (exact) | RegExp | function(actual)->bool ; note: contract reference
    expect(label, actual, expected, note = "") {
        const ok = typeof expected === "function" ? expected(actual) : expected instanceof RegExp ? expected.test(actual) : actual === expected
        this.rows.push({ ok, label, actual, expected: String(expected), note })
        if (!ok) this.fail++
        return ok
    }
    info(label, actual, note = "") { this.rows.push({ ok: null, label, actual, note }) }
    report() {
        for (const row of this.rows) {
            const tag = row.ok === null ? "INFO" : row.ok ? "ok  " : "FAIL"
            console.log(`${tag} ${this.name} | ${row.label} | actual=${row.actual}${row.ok === false ? ` | expected=${row.expected}` : ""}${row.note ? ` | ${row.note}` : ""}`)
        }
        console.log(`SUMMARY ${this.name}: ${this.rows.filter(r => r.ok).length} ok, ${this.fail} fail, ${this.rows.filter(r => r.ok === null).length} info`)
        return this.fail
    }
}
export { h }
