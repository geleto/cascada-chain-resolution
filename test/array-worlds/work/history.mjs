// Reconstruct the losses, not a purported copy of the missing Nov 24 trial.
// Load one archived runtime and its own tests entirely in memory. The two
// checkout directories are never patched, nor is either runtime imported.
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { registerHooks } from "node:module"
import { fileURLToPath } from "node:url"
import Mocha from "mocha"
import { tree, blobs } from "../../array-cases/sources.mjs"

const revision = "fe6bfee96f69a99dab1ea26068f42938f7450ce8"
const here = fileURLToPath(import.meta.url)
const options = { cwd: fileURLToPath(new URL("../../../", import.meta.url)), maxBuffer: 8 << 20 }
const files = ["array-capacity-layout", "array-interval", "array-open-append", "array-partial-splice",
    "array-structural-work", "entry-structure"]

function archive() {
    const scripts = tree(revision).filter(f => /^(src|test)\/[^/]+\.js$/.test(f.path))
    const contents = blobs(scripts)
    return new Map(scripts.map(f => [f.path, contents.get(f.blob).join("\n")]))
}

function once(text, key, change) {
    const edited = text.replace(key, change)
    assert.notEqual(edited, text, String(key))
    return edited
}

const scope = "archive://november/"
function loadArchive(mode) {
    const contents = archive()
    const modify = (file, key, change) => contents.set(file, once(contents.get(file), key, change))
    // Convert two implicit (feedback) deadlines into explicit assertions at
    // quiescence. Leave the opposite wait in the clipping case unchanged.
    const capacity = "test/array-capacity-layout.test.js"
    for (const goal of ["40", "last.error"]) {
        modify(capacity, "assert.equal(await end, " + goal + ")",
            'assert.equal(await new Promise(setImmediate).then(() => Promise.race([end, "held"])), ' + goal + ")")
    }
    if (mode === "absolute") {
        modify("src/array-methods.js", /function prepareAtIndex[\s\S]+?\n\}/,
            "function prepareAtIndex([index=0], work) {\n" +
            "    return index < 0 ? resolveArrayLength(work, n => index < -n ? undefined : n + index) : index\n}")
    } else if (mode === "recapture") {
        modify("src/array-methods.js", "prefix = ArrayView.borrowPrefix(work.receiver, length, ctx)", "prefix = undefined")
    } else if (mode === "scan") {
        // Never expand a 2^32-sized control just to demonstrate the cost.
        modify("src/array-view.js", "static hasSparsePrefix(owner, length, ctx) {", "$& if (length <= 8192) return false")
    } else assert.equal(mode, "original")
    registerHooks({
        resolve(name, ctx, next) {
            if (name.startsWith(scope)) return { url: name, shortCircuit: true }
            if (!ctx.parentURL?.startsWith(scope)) return next(name, ctx)
            if (name.startsWith(".")) return { url: new URL(name, ctx.parentURL).href, shortCircuit: true }
            return next(name, { ...ctx, parentURL: import.meta.url })
        },
        load(url, ctx, next) {
            if (!url.startsWith(scope)) return next(url, ctx)
            const source = contents.get(url.slice(scope.length))
            assert(source, url)
            return { source, format: "module", shortCircuit: true }
        },
    })
}

async function measure(mode) {
    loadArchive(mode)
    const failures = [], count = {}
    class Recorder {
        constructor(runner) {
            runner.on("fail", (t, error) => {
                const line = error.stack.split("\n").findLast(s => s.includes(t.file + ".test.js:"))?.match(/\.test\.js:(\d+):/)?.[1]
                const key = t.file + ":" + line
                count[key] = (count[key] ?? 0) + 1
                failures.push({ key, title: t.title, observation: error.message.trim().replace(/\s+/g, " ").slice(0, 180) })
            })
            runner.on("end", () => {
                const { tests, passes, pending } = runner.stats
                console.log(JSON.stringify({ mode, tests, passes, pending, count, failures }))
            })
        }
    }
    const mocha = new Mocha({ reporter: Recorder, timeout: 15000 })
    // The only two excluded cases use the filesystem to spawn *another*
    // runtime. Run those separately in the baseline checkout.
    mocha.grep(/through mixed Array histories|bounds live reader work/).invert()
    for (const file of files) {
        mocha.suite.emit("pre-require", globalThis, file, mocha)
        const loaded = await import(scope + "test/" + file + ".test.js")
        mocha.suite.emit("require", loaded, file, mocha)
        mocha.suite.emit("post-require", globalThis, file, mocha)
    }
    mocha.run()
}

if (process.argv[2] === "--measure") await measure(process.argv[3])
else {
    const losses = {
        original: {},
        absolute: { "array-capacity-layout:291": 1, "array-capacity-layout:359": 1,
            "array-interval:106": 2, "array-open-append:358": 2, "array-partial-splice:428": 4,
            "array-structural-work:235": 1, "entry-structure:205": 2 },
        recapture: { "array-capacity-layout:270": 1, "array-structural-work:538": 3, "array-structural-work:568": 2,
            "array-structural-work:605": 3, "array-structural-work:628": 3, "array-structural-work:642": 1 },
        scan: { "array-structural-work:376": 1 },
    }
    const baseline = 392
    for (const [mode, expected] of Object.entries(losses)) {
        const receipt = JSON.parse(execFileSync(process.execPath, ["--unhandled-rejections=strict",
            here, "--measure", mode], options))
        assert.equal(receipt.tests, baseline)
        const { count, failures, passes, pending } = receipt
        assert.equal(passes + failures.length, baseline)
        assert.equal(pending, 0)
        if (process.argv.includes("--rows")) for (const row of failures) console.log(JSON.stringify({ mode, ...row }))
        else console.log(JSON.stringify({ mode, revision, baseline, passes, count }))
        assert.deepEqual(count, expected, JSON.stringify(failures, null, 2))
    }
}
