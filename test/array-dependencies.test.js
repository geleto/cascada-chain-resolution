import assert from "node:assert/strict"
import baseline from "./fixtures/array-imports-4699554.json" with { type: "json" }
import { inspect, scan, snapshot, violations } from "./fixtures/array-dependencies.mjs"

describe("Array source boundaries (§5.11)", () => {
    it("checks all production modules, their call sites and paths back through the kernel", () => {
        assert.deepEqual(violations(scan(), baseline), [])
    }).timeout(10_000)
    it("rejects a new edge even inside an existing cycle", () => {
        const graph = {
            "a.js": inspect("a.js", 'import "./b.js"'),
            "b.js": inspect("b.js", 'export * from "./c.js"'),
            "c.js": inspect("c.js", 'import("./a.js")')
        }
        const original = snapshot(graph)
        assert.deepEqual(violations(graph, original), [])
        graph["a.js"] = inspect("a.js", 'import "./b.js"; import "./nested/../c.js"')
        assert.deepEqual(violations(graph, original), ["cycle a.js -> c.js -> a.js"])
        assert.deepEqual(inspect("b.js", 'import(`./a.js`)').edges, ["a.js"])
        assert.throws(() => inspect("b.js", 'import(`./${path}.js`)'), /untraceable/)
        assert.throws(() => inspect("b.js", 'import(path)'), /untraceable/)
    })
    it("checks the import directions, dispatch and private operations independently", () => {
        const roles = new Map([["array/math.js", "pure"], ["array/e.js", "engine"],
            ["array/c.js", "container"], ["array/s.js", "scatter"], ["client.js", "client"]])
        const graph = Object.fromEntries([...roles.keys()].map(f => [f, inspect(f, "")]))
        graph["array/s.js"] = inspect("array/s.js", 'import "./c.js"; t.reports()')
        graph["array/e.js"] = inspect("array/e.js", 'import "./math.js"')
        assert.deepEqual(violations(graph, {}, roles), [])
        graph["array/math.js"] = inspect("array/math.js", 'import "../client.js"')
        graph["client.js"] = inspect("client.js", 'import "./array/c.js"; x["reports"](); const {countBeforeGap: count} = x; if (m === "fill") failedWriteSpan()')
        const errors = violations(graph, {}, roles).join("\n")
        for (const reason of ["pure -> client", "private Scatter container", "private reports",
            "method dispatch", "private countBeforeGap", "private failedWriteSpan"]) assert(errors.includes(reason), errors)
    })
    it("keeps ready call issuance and opaque lowering separate from client dispatch", () => {
        const roles = new Map([["array/lower.js", "lowering"], ["array/question.js", "engine"],
            ["array/adapter.js", "adapter"], ["client.js", "client"]])
        const graph = {
            "client.js": inspect("client.js", 'import "./array/adapter.js"; run(a, [], "push", x)'),
            "array/adapter.js": inspect("array/adapter.js", 'import "./lower.js"'),
            "array/lower.js": inspect("array/lower.js", 'import "./question.js"; switch (m) {case "at": break}'),
            "array/question.js": inspect("array/question.js", "")
        }
        assert.deepEqual(violations(graph, {}, roles), [])
        graph["array/question.js"] = inspect("array/question.js", 'import "../client.js"')
        const errors = violations(graph, {}, roles)
        assert(errors.some(e => e.includes("engine -> client")))
        assert.equal(errors.filter(e => e.startsWith("cycle ")).length, 4)
    })
    it("keeps the incremental evaluator downstream and adapters independent of clients", () => {
        const roles = new Map([["array/evaluate.js", "engine"], ["array/incremental.js", "incremental"],
            ["array/adapter.js", "adapter"], ["client.js", "client"]])
        const graph = Object.fromEntries([...roles.keys()].map(f => [f, inspect(f, "")]))
        graph["array/incremental.js"] = inspect("array/incremental.js", 'import "./evaluate.js"')
        graph["array/adapter.js"] = inspect("array/adapter.js", 'import "./incremental.js"')
        assert.deepEqual(violations(graph, {}, roles), [])
        graph["array/adapter.js"] = inspect("array/adapter.js", 'import "../client.js"')
        graph["array/evaluate.js"] = inspect("array/evaluate.js", 'import "./incremental.js"')
        graph["array-helper.js"] = inspect("array-helper.js", "")
        graph["evaluate.js"] = inspect("evaluate.js", "")
        roles.set("evaluate.js", "engine")
        const errors = violations(graph, {}, roles).join("\n")
        for (const reason of ["cycle", "engine -> incremental", "adapter -> client",
            "array-helper.js: missing layer", "evaluate.js: engine module belongs in src/array/"]) {
            assert(errors.includes(reason), errors)
        }
    })
    it("allows acyclic collaboration within each layer but rejects the return edge", () => {
        for (const role of ["pure", "scatter", "indexed", "container", "storage", "engine",
            "incremental", "adapter", "lowering", "kernel", "client"]) {
            const roles = new Map([["array/a.js", role], ["array/b.js", role]])
            const graph = { "array/a.js": inspect("array/a.js", 'import "./b.js"'), "array/b.js": inspect("array/b.js", "") }
            assert.deepEqual(violations(graph, {}, roles), [], role)
            graph["array/b.js"] = inspect("array/b.js", 'import "./a.js"')
            assert(violations(graph, {}, roles).some(issue => issue.startsWith("cycle ")), role)
        }
    })
    it("checks selection on method tables and permits data declarations", () => {
        for (const code of [
            'const h = { push: run, at: get }; h[method](args)',
            'const h = { push: run }; h[request.action](args)',
            'const h = new Map([["push", run]]); h.get(selected)()',
            'const h = Object.freeze({ "fill": f }); h[work.method](a)',
            'const h = new Map([["slice", fn]]); h.get(op)()',
            'const s = new Set(["sort"]); s.has(m)',
            '["push", "pop"].includes(method)',
            'const table = { fill }; Object.hasOwn(table, key)',
            'const f = name => { switch(name) { case "pop": return 1 } }',
            'if (fnName === "push") push()',
            'if (getMethod() !== "push") push()',
            'if (`push` === work.method) push()',
            'switch (verb) { case `pop`: break }',
            'const h = {}; h.push = run; h[method]()',
            'const h = new Map(); h.set(`sort`, run); h.get(op)()',
            'const h = {}; Object.assign(h, {toSpliced: fn}); h[work.method]()'
        ]) {
            const file = "array/module.js"
            const graph = { [file]: inspect(file, code) }
            assert(violations(graph, {}, new Map([[file, "client"]])).some(e => e.includes("method dispatch")), code)
            assert.deepEqual(violations(graph, {}, new Map([[file, "lowering"]])), [])
        }
        const data = inspect("data.js", 'const methods = ["at", "flat"]; const orientation = "flat"; ' +
            'if (orientation === "flat") trace(methods[0]); run(a, [], "push", x)')
        assert.deepEqual(data.dispatch, [])
        for (const source of [
            'const opts = new Map([["flat", 1]]); opts.get(key)',
            'const limit = 2; const sizes = { flat: limit }; const read = style => sizes[style]',
            'const tags = ["at", "join"]; tags.includes(name)',
            'const {at} = {at: fn}; obj.value[method]',
            'const f = x => x.reports; const {locate} = record; locate()',
            'const list = ["sort", "push"]; record("at", list)'
        ]) {
            const graph = {"client.js": inspect("client.js", source)}
            assert.deepEqual(violations(graph, {}, new Map([["client.js", "client"]])), [], source)
        }
        for (const lookup of ["registry[method](args)", "registry.get(op)()"]) {
            const imported = inspect("client.js", 'import { operations as registry } from "./table.js"; ' + lookup)
            assert(imported.dispatch.length, lookup)
        }
    })
    it("preserves incumbent client edges while requiring the adapter for new dependencies", () => {
        const roles = new Map([["client.js", "client"], ["array/view.js", "storage"],
            ["array/adapter.js", "adapter"], ["array/span.js", "pure"]])
        const graph = Object.fromEntries([...roles.keys(), "meta.js"].map(f => [f, inspect(f, "")]))
        graph["client.js"] = inspect("client.js", 'import "./array/view.js"')
        const original = snapshot(graph)
        graph["client.js"] = inspect("client.js", 'import "./array/view.js"; import "./array/adapter.js"')
        graph["array/view.js"] = inspect("array/view.js", 'import "../meta.js"; import "./span.js"')
        assert.deepEqual(violations(graph, original, roles), [])
        assert.deepEqual(violations(graph, {}, roles), ["client.js -> array/view.js: layer client -> storage"])
        graph["client.js"] = inspect("client.js", 'import "./array/span.js"')
        graph["array/view.js"] = inspect("array/view.js", 'import "./adapter.js"')
        assert.deepEqual(violations(graph, original, roles), [
            "client.js -> array/span.js: layer client -> pure",
            "array/view.js -> array/adapter.js: layer storage -> adapter"
        ])
    })
})
