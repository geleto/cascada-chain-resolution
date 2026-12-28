// Isolate mixed private fixtures in the real incumbent tree, separately
// from L0 and from the archive reconstructions. Run timing by itself.
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import { resolve } from "node:path"

const repo = fileURLToPath(new URL("../../../", import.meta.url))
const base = resolve(process.argv[2])
const expected = "4699554a4582add923812ea3fd562e1e221cd980"
const git = args => execFileSync("git", ["-c", "safe.directory=" + base.replaceAll("\\", "/"), ...args],
    { cwd: base, encoding: "utf8" }).trim()
assert.equal(git(["rev-parse", "HEAD"]), expected)
git(["diff", "--exit-code", "HEAD", "--", "src", "test/experiments", "test/fixtures"])
function run(cwd, path, args = [], flags = []) {
    const out = execFileSync(process.execPath, ["--unhandled-rejections=strict", "--expose-gc", ...flags, path, ...args],
        { cwd, encoding: "utf8", maxBuffer: 8 << 20 })
    return out.trim()
}
const rows = text => text.split(/\r?\n/).map(x => JSON.parse(x))
for (const name of ["progress", "work"]) console.log(run(repo, "test/reference/array-worlds/checks/" + name + ".mjs"))
console.log(run(repo, "test/array-worlds/work/history.mjs"))
console.log(run(repo, "test/array-worlds/work/storage.mjs", [base]))
const dense = rows(run(repo, "test/array-worlds/work/dense.mjs", [base, "--smoke"]))
assert.equal(new Set(dense.map(r => r.job + "/" + r.mode)).size, 12)
console.log("denseStorage", dense.length, "call and mode pairs exercised")
console.log(run(repo, "test/array-worlds/work/repeat.mjs", [base], ["--max-old-space-size=128"]))
console.log(run(base, "test/experiments/array-shrinking-history.mjs", ["--check-bound"]))
const splice = rows(run(base, "test/experiments/array-splice-work.mjs", ["--check-storage"]))
assert.equal(splice.length, 54)
console.log(JSON.stringify({ splice: splice.length,
    managed: splice.filter(r => r.managed && r.n === 160).map(r => r.issued) }))
for (const path of ["array-enumeration-work", "array-range-work"]) {
    const { samples } = JSON.parse(run(base, "test/fixtures/" + path + ".js"))
    assert(samples.length)
    console.log(path, samples.length)
}
for (const path of ["array-history-depth", "array-pending-history", "array-region-memory", "array-sequence-lifetimes",
    "array-cursor-release"]) {
    const out = run(base, "test/fixtures/" + path + ".mjs")
    console.log(path, "passed", out.split(/\r?\n/).at(-1))
}
