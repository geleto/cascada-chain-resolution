// Pass a clean git archive of 12d6ef4 containing src/ and package.json.
// Keep the historical mode spellings in the receipt.
import { resolve } from "node:path"
import { readdirSync, readFileSync } from "node:fs"
import { createHash } from "node:crypto"
import { pathToFileURL } from "node:url"
import { setImmediate as drain } from "node:timers/promises"
import assert from "node:assert/strict"
import { git, original } from "./evidence.mjs"

// An extracted archive has no .git directory. Check each Git blob before
// loading the package. Several distinct older trees produce the same answers.
function checkSource(directory) {
    const entries = git("ls-tree", "-r", original, "--", "src", "package.json").split("\n")
    const paths = ["package.json", ...readdirSync(resolve(directory, "src")).sort().map(f => "src/" + f)]
    assert.deepEqual(paths, entries.map(line => line.split("\t")[1]), "Unexpected reference files")
    for (const [i, file] of paths.entries()) {
        const bytes = Buffer.from(readFileSync(resolve(directory, file), "utf8").replaceAll("\r\n", "\n"))
        const blob = createHash("sha1").update("blob " + bytes.length + "\0").update(bytes).digest("hex")
        assert.equal(blob, entries[i].split(/[\t ]/)[2], "Expected " + original + ":" + file)
    }
}

export async function reference(directory) {
    checkSource(directory)
    const r = await import(pathToFileURL(resolve(directory, "src/index.js")))
    assert.deepEqual(Object.keys(r.CHAIN_MODE), ["Complete", "Sequential", "Unordered"])
    const rows = []
    const describe = v => r.isPoisonError(v) ? { kind: v.kind, at: v.errorContext } :
        v instanceof Promise ? "pending" : v === undefined ? "undefined" :
            Array.isArray(v) ? Array.from({ length: v.length }, (_, i) =>
                Object.hasOwn(v, i) ? describe(v[i]) : { $: "hole" }) : v
    for (const [name, mode] of Object.entries(r.CHAIN_MODE)) {
        for (const method of ["shift", "pop", "none"]) {
            const ctx = { execution: new r.Execution(), errorContext: "probe40" }
            const owner = new r.Chain(["A", "B", "C", "D"], ctx, mode)
            const p = Promise.withResolvers()
            r.run(owner, [], "splice", [1, p.promise], ctx, { mutationScopeDepth: 0 })
            if (method !== "none") r.run(owner, [], method, [], ctx, { mutationScopeDepth: 0 })
            const key = method === "none" ? 4 : 3
            const read = r.lookupPath(owner, [key], ctx)
            const issue = describe(read)
            let held = issue
            if (read instanceof Promise) read.then(v => { held = describe(v) })
            await drain()
            const before = held
            p.resolve(1)
            rows.push({ id: "probe40-" + method, name, key, issue, held: before, final: describe(await read) })
        }

        for (const kind of ["path", "ready", "pending"]) {
            const ctx = { execution: new r.Execution(), errorContext: "probe29" }
            const owner = new r.Chain(kind === "path" ? [1] : [1, ,], ctx, mode)
            const p = Promise.withResolvers(), key = kind === "path" ? 3 : 1
            const E = r.validationError("E", ctx, r.ERROR_KIND.OperationInputFailed)
            const write = kind === "path" ? r.assignPath(owner, [key, "x"], 1, ctx) :
                r.poisonPath(owner, [key], kind === "ready" ? E : p.promise, ctx)
            const length = r.lookupPath(owner, ["length"], ctx)
            const status = r.hasError(owner, [], ctx), prior = r.getErrors(owner, [], ctx)
            const old = r.capturePath(owner, [], ctx, mode)
            const repair = r.repairPath(owner, [key], ctx), clean = r.hasError(owner, [], ctx)
            const data = r.export(owner, [], ctx)
            const issue = [write, length, status, prior, repair, clean, data].map(describe)
            p.resolve(E)
            const exported = await data
            rows.push({ id: "probe29-" + kind, name, issue, key,
                old: describe(await r.getErrors(old, [], ctx)), length: exported.length,
                present: Object.hasOwn(exported, key), healthy: !(await r.hasError(owner, [], ctx)) })
        }
    }
    return rows
}
