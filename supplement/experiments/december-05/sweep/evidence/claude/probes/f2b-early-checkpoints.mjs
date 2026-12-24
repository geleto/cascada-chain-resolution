// F2b Endpoints, copies and edits: required early checkpoints while a control is
// held, with the opposite (must-wait) control beside each. Expectations from
// array-method-specification sections 1, 5, 6, 9 and poison-policy section 1.
// "ready:V" = must already be V at issuance; "pending" = must still wait.
// After settlement every value must equal the all-ready value.
import { Checker, h } from "./lib-check.mjs"
const { r } = h
const C = new Checker("F2b")
const stream = m => m !== "Complete"

// Each case: build(ctx, M, held) -> { value: result-or-holder, settle() }, expectation per mode.
const cases = [
    {
        name: "[A].concat(p,[Z])[0] (prefix point)", final: "A",
        run: (ctx, M, p) => r.lookupPath(new r.Chain(r.run(new r.Chain(["A"], ctx, M), [], "concat", [p, ["Z"]], ctx, {}), ctx, M), [0], ctx),
        early: m => stream(m) ? "A" : "pending", note: "spec 5: valid streaming receiver exposes A while part pending; Complete gates",
    },
    {
        name: "[A].concat(p,[Z]).at(-1) (known last)", final: "Z",
        run: (ctx, M, p) => r.run(new r.Chain(r.run(new r.Chain(["A"], ctx, M), [], "concat", [p, ["Z"]], ctx, {}), ctx, M), [], "at", [-1], ctx, {}),
        early: () => "pending", note: "unbounded earlier part: Z not yet proved below MAX (spec 5) [corrected expectation]",
    },
    {
        name: "[A].concat(p,[Z]).toReversed()[0]", final: "Z",
        run: (ctx, M, p) => r.lookupPath(new r.Chain(r.run(new r.Chain(r.run(new r.Chain(["A"], ctx, M), [], "concat", [p, ["Z"]], ctx, {}), ctx, M), [], "toReversed", [], ctx, {}), ctx, M), [0], ctx),
        early: () => "pending", note: "unbounded earlier part: capacity unproved [corrected expectation]",
    },
    {
        name: "[A].concat(p,[Z]) !pop() removed value", final: "Z",
        run: (ctx, M, p) => { const S = new r.Chain(r.run(new r.Chain(["A"], ctx, M), [], "concat", [p, ["Z"]], ctx, {}), ctx, M); return r.run(S, [], "pop", [], ctx, { mutationScopeDepth: 0 }) },
        early: () => "pending", note: "unbounded earlier part [corrected expectation]",
    },
    {
        name: "[A].concat(p,[Z]) !shift() removed value", final: "A",
        run: (ctx, M, p) => { const S = new r.Chain(r.run(new r.Chain(["A"], ctx, M), [], "concat", [p, ["Z"]], ctx, {}), ctx, M); return r.run(S, [], "shift", [], ctx, { mutationScopeDepth: 0 }) },
        early: m => stream(m) ? "A" : "pending",
    },
    {
        name: "[A].concat(p) !push(X) count (opposite control)", final: "3",
        run: (ctx, M, p) => { const S = new r.Chain(r.run(new r.Chain(["A"], ctx, M), [], "concat", [p], ctx, {}), ctx, M); return r.run(S, [], "push", ["X"], ctx, { mutationScopeDepth: 0 }) },
        early: () => "pending", note: "returned count depends on the part width",
    },
    {
        name: "[A].concat(p).slice(0,1)", final: "[A]",
        run: (ctx, M, p) => r.export(new r.Chain(r.run(new r.Chain(r.run(new r.Chain(["A"], ctx, M), [], "concat", [p], ctx, {}), ctx, M), [], "slice", [0, 1], ctx, {}), ctx, M), [], ctx),
        early: m => stream(m) ? "[A]" : "pending", note: "spec 11: [D].slice(0,p) analogue; determined restriction",
    },
    {
        name: "[A].concat(p).indexOf(A)", final: "0",
        run: (ctx, M, p) => r.run(new r.Chain(r.run(new r.Chain(["A"], ctx, M), [], "concat", [p], ctx, {}), ctx, M), [], "indexOf", ["A"], ctx, {}),
        early: m => stream(m) ? "0" : "pending", note: "spec 9: first eligible match with no earlier candidate",
    },
    {
        name: "[A].concat(p).lastIndexOf(A) (opposite)", final: "0",
        run: (ctx, M, p) => r.run(new r.Chain(r.run(new r.Chain(["A"], ctx, M), [], "concat", [p], ctx, {}), ctx, M), [], "lastIndexOf", ["A"], ctx, {}),
        early: () => "pending", note: "a later candidate in p could match",
    },
    {
        name: "[A].concat(p).includes(A)", final: "true",
        run: (ctx, M, p) => r.run(new r.Chain(r.run(new r.Chain(["A"], ctx, M), [], "concat", [p], ctx, {}), ctx, M), [], "includes", ["A"], ctx, {}),
        early: m => stream(m) ? "true" : "pending", note: "includes short-circuits on a definite match",
    },
    {
        name: "[A].concat(p).includes(Q) miss (opposite)", final: "false",
        run: (ctx, M, p) => r.run(new r.Chain(r.run(new r.Chain(["A"], ctx, M), [], "concat", [p], ctx, {}), ctx, M), [], "includes", ["Q"], ctx, {}),
        early: () => "pending",
    },
    {
        name: "[A,B,C,D] !splice(2,p,X); includes(X)", final: "true", held: 1,
        run: (ctx, M, p) => { const S = new r.Chain(["A", "B", "C", "D"], ctx, M); r.run(S, [], "splice", [2, p, "X"], ctx, { mutationScopeDepth: 0 }); return r.run(S, [], "includes", ["X"], ctx, {}) },
        early: m => stream(m) ? "true" : "pending", note: "spec 9 witness",
    },
    {
        name: "[A,B,C,D] !splice(2,p,X); includes(D) (opposite)", final: "false", held: 2,
        run: (ctx, M, p) => { const S = new r.Chain(["A", "B", "C", "D"], ctx, M); r.run(S, [], "splice", [2, p, "X"], ctx, { mutationScopeDepth: 0 }); return r.run(S, [], "includes", ["D"], ctx, {}) },
        early: () => "pending", note: "survival of D depends on the count",
    },
    {
        name: "[A,B,C,D] !splice(2,p,X); includes(Z) miss (opposite)", final: "false", held: 1,
        run: (ctx, M, p) => { const S = new r.Chain(["A", "B", "C", "D"], ctx, M); r.run(S, [], "splice", [2, p, "X"], ctx, { mutationScopeDepth: 0 }); return r.run(S, [], "includes", ["Z"], ctx, {}) },
        early: () => "pending", note: "spec 9: count failure introduces relevant structural Error slots",
    },
    {
        name: "[A,B,C,D] !splice(2,p,X); point[0]", final: "A", held: 1,
        run: (ctx, M, p) => { const S = new r.Chain(["A", "B", "C", "D"], ctx, M); r.run(S, [], "splice", [2, p, "X"], ctx, { mutationScopeDepth: 0 }); return r.lookupPath(S, [0], ctx) },
        early: m => stream(m) ? "A" : "pending", note: "poison-policy Complete access gate example: index 0 waits in Complete",
    },
    {
        name: "[A,B,C,D] !splice(2,p,X); point[2]", final: "X", held: 1,
        run: (ctx, M, p) => { const S = new r.Chain(["A", "B", "C", "D"], ctx, M); r.run(S, [], "splice", [2, p, "X"], ctx, { mutationScopeDepth: 0 }); return r.lookupPath(S, [2], ctx) },
        early: m => stream(m) ? "X" : "pending", note: "poison-policy 2: inserted X known at index 2 under the fallback too",
    },
    {
        name: "[A] fill(X,p,0)[0] (zero writes)", final: "A", held: 1,
        run: (ctx, M, p) => r.lookupPath(new r.Chain(r.run(new r.Chain(["A"], ctx, M), [], "fill", ["X", p, 0], ctx, {}), ctx, M), [0], ctx),
        early: () => "A", note: "spec 6: proof of zero writes forwards captured shape",
    },
    {
        name: "[A,B] copyWithin(0,0,p) mutation identity", final: "true",
        run: (ctx, M, p) => { const S = new r.Chain(["A", "B"], ctx, M); const before = new r.Chain([r.lookupPath(S, [], ctx)], ctx); r.run(S, [], "copyWithin", [0, 0, p], ctx, { mutationScopeDepth: 0 }); return r.run(before, [], "includes", [r.lookupPath(S, [], ctx)], ctx, {}) },
        early: () => "true", note: "proved self-copy prescribes no writes",
    },
    {
        name: "[A,B].concat(p).with(1,X)[1]", final: "X",
        run: (ctx, M, p) => r.lookupPath(new r.Chain(r.run(new r.Chain(r.run(new r.Chain(["A", "B"], ctx, M), [], "concat", [p], ctx, {}), ctx, M), [], "with", [1, "X"], ctx, {}), ctx, M), [1], ctx),
        early: m => stream(m) ? "X" : "pending", note: "spec 5: bounds may prove with-index validity before exact length",
    },
    {
        name: "[A].concat(p).with(3,X) (validity depends on p: opposite)", final: "poison(InvalidArrayOperation:Array index is out of range)",
        run: (ctx, M, p) => r.export(new r.Chain(r.run(new r.Chain(r.run(new r.Chain(["A"], ctx, M), [], "concat", [p], ctx, {}), ctx, M), [], "with", [3, "X"], ctx, {}), ctx, M), [], ctx),
        early: () => "pending",
    },
    {
        name: "[A].concat(p,[Z]) length (opposite)", final: "3",
        run: (ctx, M, p) => r.lookupPath(new r.Chain(r.run(new r.Chain(["A"], ctx, M), [], "concat", [p, ["Z"]], ctx, {}), ctx, M), ["length"], ctx),
        early: () => "pending",
    },
    {
        name: "[A].concat(p,[Z]).join() (opposite)", final: "A,B,Z",
        run: (ctx, M, p) => r.run(new r.Chain(r.run(new r.Chain(["A"], ctx, M), [], "concat", [p, ["Z"]], ctx, {}), ctx, M), [], "join", [], ctx, {}),
        early: () => "pending", note: "join waits for every contributing part",
    },
    // Bounded held part: [B,C].slice(0,p) has width <= 2, so Z is proved below MAX.
    {
        name: "[A].concat([B,C].slice(0,p),[Z]).at(-1) bounded", final: "Z", held: 1,
        run: (ctx, M, p) => r.run(new r.Chain(r.run(new r.Chain(["A"], ctx, M), [], "concat", [r.run(new r.Chain(["B", "C"], ctx, M), [], "slice", [0, p], ctx, {}), ["Z"]], ctx, {}), ctx, M), [], "at", [-1], ctx, {}),
        early: m => stream(m) ? "Z" : "pending", note: "spec 9 at / spec 5 known last below MAX",
    },
    {
        name: "[A].concat([B,C].slice(0,p),[Z]).toReversed()[0] bounded", final: "Z", held: 1,
        run: (ctx, M, p) => r.lookupPath(new r.Chain(r.run(new r.Chain(r.run(new r.Chain(["A"], ctx, M), [], "concat", [r.run(new r.Chain(["B", "C"], ctx, M), [], "slice", [0, p], ctx, {}), ["Z"]], ctx, {}), ctx, M), [], "toReversed", [], ctx, {}), ctx, M), [0], ctx),
        early: m => stream(m) ? "Z" : "pending", note: "spec 5: a known last value below MAX supplies index zero of a reversed copy",
    },
    {
        name: "[A].concat([B,C].slice(0,p),[Z]) !pop() bounded", final: "Z", held: 1,
        run: (ctx, M, p) => { const S = new r.Chain(r.run(new r.Chain(["A"], ctx, M), [], "concat", [r.run(new r.Chain(["B", "C"], ctx, M), [], "slice", [0, p], ctx, {}), ["Z"]], ctx, {}), ctx, M); return r.run(S, [], "pop", [], ctx, { mutationScopeDepth: 0 }) },
        early: m => stream(m) ? "Z" : "pending", note: "spec 1: established ends",
    },
    {
        name: "[A].concat([B,C].slice(0,p),[Z]).lastIndexOf(Z) bounded", final: "2", held: 1,
        run: (ctx, M, p) => r.run(new r.Chain(r.run(new r.Chain(["A"], ctx, M), [], "concat", [r.run(new r.Chain(["B", "C"], ctx, M), [], "slice", [0, p], ctx, {}), ["Z"]], ctx, {}), ctx, M), [], "lastIndexOf", ["Z"], ctx, {}),
        early: () => "pending", note: "numeric result needs the winning index (spec 9)",
    },
]

for (const timing of ["native", "ordered"]) for (const mode of ["Complete", "Sequential", "Unordered"]) for (const c of cases) {
    const ctx = h.context("F2b"), M = h.MODES[mode]
    const ctl = h.control(timing, ctx)
    const v = c.run(ctx, M, ctl.value)
    const early = h.now(v, ctx)
    const expected = c.early(mode)
    C.expect(`${timing}/${mode} ${c.name} early`, early, expected === "pending" ? "pending" : expected, c.note ?? "")
    ctl.resolve(c.held ?? ["B"])
    await h.turns(3)
    C.expect(`${timing}/${mode} ${c.name} final`, await h.settle(v, ctx), c.final)
}
process.exitCode = C.report() ? 1 : 0
