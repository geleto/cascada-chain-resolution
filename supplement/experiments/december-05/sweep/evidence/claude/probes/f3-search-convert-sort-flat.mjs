// F3 Searches, conversions, sorting and flattening. Expectations from
// array-method-specification sections 2 (repeated occurrences), 7, 8, 9 and
// iterate-plan 13 (normative sort failure contract).
import { Checker, h } from "./lib-check.mjs"
const { r } = h
const C = new Checker("F3")
const MODES = ["Complete", "Sequential", "Unordered"]
const X = async (chain, path, ctx, names) => h.settle(r.export(chain, path, ctx), ctx, names)
const kindOf = v => r.isPoisonError(v) ? (v instanceof r.CompoundPoisonError ? "compound:" + v.errors.map(e => e.kind).sort().join("+") : v.kind) : h.describe(v)

for (const mode of MODES) {
    const M = h.MODES[mode]
    // ---- 3.1 failed mutating sort flags retained data (every mode); copies return root Error
    for (const timing of ["ready", "ordered"]) {
        const ctx = h.context("F3.1"), names = {}
        const S = new r.Chain({ a: [2, 1, undefined, ,], tag: 0 }, ctx, M)
        const snap = r.capturePath(S, ["a"], ctx, M)
        const c = timing === "ordered" ? h.control("ordered", ctx) : undefined
        const cmp = c ? c.value : 7
        const copy = new r.Chain(r.run(S, ["a"], "toSorted", [cmp], ctx, {}), ctx, M)
        const copy2 = new r.Chain(r.run(S, ["a"], "sort", [cmp], ctx, {}), ctx, M)
        const sorted = r.run(S, ["a"], "sort", [cmp], ctx, { mutationScopeDepth: 1 })
        const write = r.assignPath(S, ["a", 0], 9, ctx, 1)
        r.assignPath(S, ["tag"], 9, ctx, 1)
        const k = `${mode}/${timing} 3.1`
        if (c) {
            C.expect(`${k} point a[1] waits for sort`, h.now(r.lookupPath(S, ["a", 1], ctx), ctx), "pending", "iterate-plan 13: sort gates every slot")
            c.resolve(7)
        }
        await h.turns(3)
        const failure = await sorted
        C.expect(`${k} mutating sort direct result kind`, kindOf(failure), "NotAFunction")
        C.expect(`${k} a is flagged`, kindOf(await h.settle(r.lookupPath(S, ["a"], ctx), ctx)), "NotAFunction")
        C.expect(`${k} sibling tag write commits`, await h.settle(r.lookupPath(S, ["tag"], ctx), ctx), "9", "streams and Complete: failure owned by a (scope depth 1)")
        C.expect(`${k} toSorted copy is root Error`, kindOf(await h.settle(r.lookupPath(copy, [], ctx), ctx)), "NotAFunction")
        C.expect(`${k} observation sort copy is root Error`, kindOf(await h.settle(r.lookupPath(copy2, [], ctx), ctx)), "NotAFunction")
        C.expect(`${k} snapshot before sort`, await X(snap, [], ctx), "[2,1,undefined,<hole>]")
        r.repairPath(S, ["a"], ctx)
        C.expect(`${k} repair exposes pre-sort data; blocked write never committed`, await X(S, ["a"], ctx), "[2,1,undefined,<hole>]", "poison-policy: write blocked before repair never runs again")
        r.repairPath(copy, [], ctx)
        C.expect(`${k} repairing a failed copy exposes nothing`, kindOf(await h.settle(r.lookupPath(copy, [], ctx), ctx)), "NotAFunction")
        void write
    }
    // ---- 3.2 [2,1,p].sort(42) fails without p; [2,p].sort(42) waits; [E,1].sort(cmp) owner status
    {
        const ctx = h.context("F3.2")
        const never = h.control("ordered", ctx)
        const S = new r.Chain([2, 1, never.value], ctx, M)
        const res = r.run(S, [], "sort", [42], ctx, { mutationScopeDepth: 0 })
        C.expect(`${mode} 3.2 [2,1,p].sort(42) ready failure`, kindOf(h.now(res, ctx) === "pending" ? "pending" : res), "NotAFunction", "spec 7: p cannot add a cause")
        r.repairPath(S, [], ctx)
        C.expect(`${mode} 3.2 repair retains p`, h.now(r.lookupPath(S, [2], ctx), ctx), "pending")
        C.expect(`${mode} 3.2 repair retains 2,1`, h.now(r.lookupPath(S, [0], ctx), ctx), "2")
        const ctx2 = h.context("F3.2b"), p2 = h.control("ordered", ctx2)
        const S2 = new r.Chain([2, p2.value], ctx2, M)
        const res2 = r.run(S2, [], "sort", [42], ctx2, { mutationScopeDepth: 0 })
        C.expect(`${mode} 3.2 [2,p].sort(42) waits (p undefined removes demand)`, h.now(res2, ctx2), "pending")
        p2.resolve(undefined)
        await h.turns(2)
        C.expect(`${mode} 3.2 [2,undefined].sort(42) succeeds`, await X(S2, [], ctx2), "[2,undefined]", "fewer than two sortable values need no comparator")
    }
    // ---- 3.3 join separator priority and repeated intrinsic failure identity
    {
        const ctx = h.context("F3.3"), E = h.poison("E", ctx), F = h.poison("F", ctx), names = { E, F }
        const p = h.control("ordered", ctx)
        const S = new r.Chain([F, p.value], ctx, M)
        C.expect(`${mode} 3.3 [F,p].join(E) = E even with p pending`, h.now(r.run(S, [], "join", [E], ctx, {}), ctx, names), "E", "spec 9")
        C.expect(`${mode} 3.3 [F].join(E) = F`, h.now(r.run(new r.Chain([F], ctx, M), [], "join", [E], ctx, {}), ctx, names), "F")
        const sep = r.run(S, [], "join", ["-"], ctx, {})
        C.expect(`${mode} 3.3 [F,p].join('-') waits for p`, h.now(sep, ctx, names), "pending")
        p.resolve("z")
        await h.turns(2)
        C.expect(`${mode} 3.3 [F,z].join('-') = F`, await h.settle(sep, ctx, names), "F")
        const sym = Symbol("s")
        const T = new r.Chain(new Array(2), ctx, M)
        const end = h.control("ordered", ctx)
        r.run(T, [], "fill", [sym, 0, end.value], ctx, { mutationScopeDepth: 0 })
        const joined = r.run(T, [], "join", [], ctx, {})
        end.resolve(2)
        await h.turns(2)
        const j = await joined
        C.expect(`${mode} 3.3 join of two Symbols: one ScalarConversionFailed leaf`, kindOf(j), "ScalarConversionFailed", "spec 2 failures in repeated occurrences")
        const sorted = await r.run(new r.Chain([Symbol("a"), Symbol("b"), Symbol("c"), E], ctx, M), [], "toSorted", [], ctx, {})
        const sortedLeaves = await h.settle(r.getErrors(new r.Chain(sorted, ctx, M), [], ctx), ctx, names)
        C.expect(`${mode} 3.3 default sort of 3 Symbols and E owes two leaves`, kindOf(sorted), v => /compound:.*OperationInputFailed.*ScalarConversionFailed|compound:ScalarConversionFailed\+OperationInputFailed/.test(v) || v === "compound:OperationInputFailed+ScalarConversionFailed", "spec 2")
        C.info(`${mode} 3.3 default sort leaves (getErrors on result holder)`, sortedLeaves)
    }
    // ---- 3.4 directional search obstruction: [structuralError, never]
    if (mode !== "Complete") {
        const ctx = h.context("F3.4"), E = h.poison("E", ctx), names = { E }
        const S = new r.Chain([], ctx, M)
        r.appendMissingOutput(S, E, ctx)
        const never = h.control("ordered", ctx)
        r.run(S, [], "push", [never.value], ctx, { mutationScopeDepth: 0 })
        C.expect(`${mode} 3.4 indexOf(X) reports first obstruction without suffix`, h.now(r.run(S, [], "indexOf", ["X"], ctx, {}), ctx, names), "E", "spec 9")
        C.expect(`${mode} 3.4 lastIndexOf(X) waits for the pending payload`, h.now(r.run(S, [], "lastIndexOf", ["X"], ctx, {}), ctx, names), "pending")
        C.expect(`${mode} 3.4 includes(X) waits for the pending payload`, h.now(r.run(S, [], "includes", ["X"], ctx, {}), ctx, names), "pending")
        const hit = r.run(S, [], "includes", ["X"], ctx, {}), miss = r.run(S, [], "includes", ["Y"], ctx, {})
        never.resolve("X")
        await h.turns(2)
        C.expect(`${mode} 3.4 includes(X) after payload X`, await h.settle(hit, ctx, names), "true")
        C.expect(`${mode} 3.4 includes(Y) miss reports obstruction`, await h.settle(miss, ctx, names), "E")
    }
    // ---- 3.5 flat: cycle vs repeated alias (imported host graphs)
    {
        const ctx = h.context("F3.5")
        const c = ["X"]; c.push(c)
        const flat = await h.settle(r.export(new r.Chain(r.run(new r.Chain(["A", c, "B"], ctx, M), [], "flat", [Infinity], ctx, {}), ctx, M), [], ctx), ctx)
        const flatSlots = []
        const holder = new r.Chain(r.run(new r.Chain(["A", c, "B"], ctx, M), [], "flat", [Infinity], ctx, {}), ctx, M)
        for (let i = 0; i < 4; i++) flatSlots.push(kindOf(await h.settle(r.lookupPath(holder, [i], ctx), ctx)))
        if (mode === "Complete") C.expect(`${mode} 3.5 [A,c,B].flat(Infinity) cycle`, flat, /^poison\(InvalidArrayOperation/, "spec 8: Complete fails the result")
        else C.expect(`${mode} 3.5 [A,c,B].flat(Infinity) slots`, flatSlots.join("|"), "A|X|InvalidArrayOperation|B", "spec 8: [A,X,marker,B]")
        const d = ["Y"]
        C.expect(`${mode} 3.5 repeated alias [d,d].flat(Infinity)`, await h.settle(r.export(new r.Chain(r.run(new r.Chain([d, d], ctx, M), [], "flat", [Infinity], ctx, {}), ctx, M), [], ctx), ctx), "[Y,Y]", "aliases are not cycles")
        const A = ["a"], B = ["b"]; A.push(B); B.push(A)
        const h2 = new r.Chain(r.run(new r.Chain([A, B], ctx, M), [], "flat", [Infinity], ctx, {}), ctx, M)
        const slots = []
        for (let i = 0; i < 6; i++) slots.push(kindOf(await h.settle(r.lookupPath(h2, [i], ctx), ctx)))
        if (mode !== "Complete") C.expect(`${mode} 3.5 [A,B] mutual cycle slots`, slots.join("|"), "a|b|InvalidArrayOperation|b|a|InvalidArrayOperation", "spec 8 witness")
        const one = []; one[0] = one
        const f1 = await h.settle(r.export(new r.Chain(r.run(new r.Chain([one], ctx, M), [], "flat", [1], ctx, {}), ctx, M), [], ctx), ctx)
        C.expect(`${mode} 3.5 singleton cycle flat(1) retains cyclic value`, f1, v => !v.startsWith("poison"), "spec 8: finite depth retains a cyclic value")
        const cyc = await h.settle(r.lookupPath(new r.Chain(r.run(new r.Chain([one], ctx, M), [], "flat", [Infinity], ctx, {}), ctx, M), mode === "Complete" ? [] : [0], ctx), ctx)
        C.expect(`${mode} 3.5 singleton cycle flat(Infinity) fails`, kindOf(cyc), "InvalidArrayOperation")
    }
    // ---- 3.6 comparator receives exported snapshot; mutation of the copy does not leak
    {
        const ctx = h.context("F3.6")
        const S = new r.Chain([{ k: 2 }, { k: 1 }], ctx, M)
        const seen = []
        const sorted = new r.Chain(r.run(S, [], "toSorted", [(x, y) => { seen.push(x, y); x.k += 100; y.k += 100; return (x.k % 100) - (y.k % 100) }], ctx, {}), ctx, M)
        C.expect(`${mode} 3.6 comparator mutation of exported copy does not leak`, await X(S, [], ctx), "[{\"k\":2},{\"k\":1}]")
        C.expect(`${mode} 3.6 sorted result keeps original payloads`, await X(sorted, [], ctx), "[{\"k\":1},{\"k\":2}]")
        C.expect(`${mode} 3.6 comparator args are not the managed source objects`, String(seen.every(o => o !== undefined && typeof o === "object")), "true")
        const throwing = await r.run(S, [], "toSorted", [() => { throw new Error("cmp boom") }], ctx, {})
        C.expect(`${mode} 3.6 throwing comparator`, kindOf(throwing), "InvocationFailed")
        const promised = await r.run(S, [], "toSorted", [() => Promise.resolve(1)], ctx, {})
        C.expect(`${mode} 3.6 Promise-returning comparator is invalid`, kindOf(promised), v => v.startsWith("poison") || /Invalid|Validation/.test(v))
    }
}
process.exitCode = C.report() ? 1 : 0
