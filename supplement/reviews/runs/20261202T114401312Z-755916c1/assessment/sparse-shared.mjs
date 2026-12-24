import { pathToFileURL } from "node:url"
import { resolve } from "node:path"
import assert from "node:assert/strict"
const source = resolve(process.argv[2])
const url = file => pathToFileURL(resolve(source, file)).href
const { instrumentRuntime } = await import(url("test/runtime-transform.js"))
let reads = 0
const count = { get(node, key) { reads++; return node[key] } }
globalThis.ancestryNode = node => new Proxy(node, count)
const verify = instrumentRuntime([["array-flat-stream.js", [[
    "function pushAncestor(path, key, identity) {",
    "$& return globalThis.ancestryNode(makeAncestor(path, key, identity)) }\nfunction makeAncestor(path, key, identity) {"
]]]], true, url("src/") + "/")
const r = await import(url("src/index.js"))
verify("ancestry reads")
for (const size of [8, 16, 32, 64]) {
    const ctx = { execution: new r.Execution(), errorContext: "sparse shared ancestry" }, mode = r.CHAIN_MODE.Unordered
    const wrap = value => new r.Chain(value, ctx, mode), gate = Promise.withResolvers()
    const leaf = ["L"], source = wrap([leaf, 7]), before = r.capturePath(source, [], ctx, mode)
    const old = r.lookupPath(before, [], ctx)
    const entry = r.enter(source, [1], ctx, true, () => gate.promise)
    let branch = []
    for (let i = 0; i < size; i++) branch = [leaf, branch]
    const root = wrap([old, r.lookupPath(source, [], ctx), branch])
    reads = 0
    const result = wrap(r.run(root, [], "flat", [Infinity], ctx, {})), visits = reads
    gate.resolve()
    await entry
    assert.deepEqual(await r.export(result, [], ctx), ["L", 7, "L", 7, ...Array(size).fill("L")])
    console.log(size, visits)
}
