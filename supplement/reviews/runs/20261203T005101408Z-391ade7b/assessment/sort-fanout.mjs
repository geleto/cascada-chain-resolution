import { pathToFileURL } from "node:url"
import path from "node:path"
const r = await import(pathToFileURL(path.resolve(process.argv[2], "src/index.js")))
const tick = () => new Promise(setImmediate)
for (const method of ["point", "overwrite", "secondSort"]) for (const mode of Object.values(r.CHAIN_MODE)) {
    const ctx = { execution: new r.Execution(), errorContext: "sort evidence to two consumers" }
    const wrap = (value, m = mode) => new r.Chain(value, ctx, m)
    const source = Promise.withResolvers(), tail = Promise.withResolvers()
    const open = r.run(wrap([Symbol("bad"), 1], r.CHAIN_MODE.Sequential), [], "concat", [tail.promise], ctx, {})
    const sorted = wrap(r.run(wrap(source.promise), [], "toSorted", [], ctx, {}))
    let first, late
    const observed = Promise.resolve(r.isPoisoned(sorted, [], ctx)).then(v => { first = v })
    const through = method === "point" ? r.capturePath(sorted, [0], ctx) :
        wrap(r.run(sorted, [], method === "overwrite" ? "fill" : "toSorted", method === "overwrite" ? [42] : [], ctx, {}))
    source.resolve(open)
    await tick()
    const reading = Promise.resolve(r.isPoisoned(through, [], ctx)).then(v => { late = v })
    await tick()
    const beforeRelease = [first, late]
    tail.resolve([])
    await Promise.all([observed, reading])
    console.log(JSON.stringify({mode, method, beforeRelease, final: [first,late]}))
}
