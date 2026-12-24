// F2a Argument demand: "Irrelevant arguments never introduce poison" (AGENTS.md
// Errors; iterate-plan section 2 universal rule; data-limitations Logical Arrays).
// For each case one argument is irrelevant given the others. Variants of that
// argument: healthy, ready poison, never-settling thenable, later rejection.
// Expect: direct result ready at issuance, equal to the healthy result; receiver
// identity as prescribed; an immediate later read is not gated (Complete too).
import { Checker, h } from "./lib-check.mjs"
const { r } = h
const C = new Checker("F2a")

const IRR = Symbol("irrelevant")
// [label, initial, method, args (IRR marks the irrelevant slot), mutation, identity: "same"|"new"|undefined]
const cases = [
    ["empty-range fill payload", ["A", "B"], "fill", [IRR, 2, 1], true, "same"],
    ["fill on empty receiver (payload)", [], "fill", [IRR], true, "same"],
    ["fill(X,p,0) start", ["A"], "fill", ["X", IRR, 0], true, "same"],
    ["fill(X,p,0) start (observation)", ["A"], "fill", ["X", IRR, 0], false, undefined],
    ["copyWithin(0,0,p) end", ["A", "B"], "copyWithin", [0, 0, IRR], true, "same"],
    ["[A,B].copyWithin(0,p,1) start", ["A", "B"], "copyWithin", [0, IRR, 1], true, "same"],
    ["copyWithin on empty receiver target", [], "copyWithin", [IRR, 0], true, "same"],
    ["[1].indexOf(2,p) fromIndex", [1], "indexOf", [2, IRR], false, undefined],
    ["[1].includes(2,p) fromIndex", [1], "includes", [2, IRR], false, undefined],
    ["[1].lastIndexOf(2,p) fromIndex", [1], "lastIndexOf", [2, IRR], false, undefined],
    ["[].includes(p) needle", [], "includes", [IRR], false, undefined],
    ["[].indexOf(p) needle", [], "indexOf", [IRR], false, undefined],
    ["[].at(p) index", [], "at", [IRR], false, undefined],
    ["[A].join(p) separator", ["A"], "join", [IRR], false, undefined],
    ["[].join(p) separator", [], "join", [IRR], false, undefined],
    ["[A].with(5,p) replacement (invalid index)", ["A"], "with", [5, IRR], false, undefined],
    ["[].slice(p) start", [], "slice", [IRR], false, undefined],
    ["[].slice(0,p) end", [], "slice", [0, IRR], false, undefined],
    ["[A].sort(p) comparator (one sortable)", ["A"], "sort", [IRR], true, "new"],
    ["[A].toSorted(p) comparator", ["A"], "toSorted", [IRR], false, undefined],
    ["[].sort(p) comparator", [], "sort", [IRR], true, "same"],
    ["[A,undefined].sort(p) comparator", ["A", undefined], "sort", [IRR], true, "new"],
    ["[A,B].flat(p) depth (leaves only)", ["A", "B"], "flat", [IRR], false, undefined],
    ["[].splice(p,q,X) start (empty receiver)", [], "splice", [IRR, 0, "X"], true, "new"],
    ["[A].splice(p,0) start (no items, count 0)", ["A"], "splice", [IRR, 0], true, "new"],
    ["[A].splice(0,0,p) item payload: count result", ["A"], "push", [IRR], true, "new"],
    ["[].toSpliced(p) start", [], "toSpliced", [IRR], false, undefined],
    ["[A].lastIndexOf(B,p) fromIndex (no candidate)", ["A"], "lastIndexOf", ["B", IRR], false, undefined],
]
// For the payload-only push case the direct result is the count, independent of the payload value.

const variants = ["healthy", "readyPoison", "never", "laterReject"]
for (const modeName of ["Complete", "Sequential", "Unordered"]) for (const [label, initial, method, args, mutation, identity] of cases) {
    let healthyResult, healthyExport
    for (const variant of variants) {
        const ctx = h.context("F2a"), E = h.poison("irrelevant", ctx), names = { E }
        const M = h.MODES[modeName]
        const S = new r.Chain(structuredClone(initial), ctx, M)
        const before = new r.Chain([r.lookupPath(S, [], ctx)], ctx)
        let ctl
        const irrelevant = variant === "healthy" ? (method === "sort" || method === "toSorted" ? (x, y) => 0 : method === "join" ? "-" : method === "with" || method === "push" ? "V" : 1)
            : variant === "readyPoison" ? E : (ctl = h.control("ordered", ctx), ctl.value)
        const result = r.run(S, [], method, args.map(a => a === IRR ? irrelevant : a), ctx, mutation ? { mutationScopeDepth: 0 } : {})
        const holder = new r.Chain(result, ctx, M)
        const resultNow = h.now(r.export(holder, [], ctx), ctx, names)
        const read0 = h.now(r.lookupPath(S, ["length"], ctx), ctx, names)
        const k = `${modeName} ${label} [${variant}]`
        if (variant === "laterReject") ctl.reject(E)
        await h.turns(2)
        const final = await h.settle(r.export(holder, [], ctx), ctx, names)
        if (variant === "healthy") { healthyResult = final; healthyExport = await h.settle(r.export(S, [], ctx), ctx, names) }
        const pushPayload = method === "push"
        C.expect(`${k} result ready at issuance`, resultNow, v => v !== "pending", "irrelevant argument must not delay")
        C.expect(`${k} result equals healthy`, final, healthyResult, "irrelevant argument must not change or poison the result")
        C.expect(`${k} receiver length readable at issuance`, read0, v => v !== "pending")
        if (!pushPayload) C.expect(`${k} receiver equals healthy`, await h.settle(r.export(S, [], ctx), ctx, names), healthyExport)
        if (identity) C.expect(`${k} identity ${identity}`, await h.settle(r.run(before, [], "includes", [r.lookupPath(S, [], ctx)], ctx, {}), ctx), identity === "same" ? "true" : "false", "write-based identity")
        C.expect(`${k} receiver hasError`, await h.settle(r.hasError(S, [], ctx), ctx, names), pushPayload && variant !== "healthy" ? (variant === "never" ? "<still-pending>" : "true") : "false")
    }
}
process.exitCode = C.report() ? 1 : 0
