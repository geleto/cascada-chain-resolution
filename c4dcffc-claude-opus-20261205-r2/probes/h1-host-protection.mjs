// H1: imported host data is never modified. Host Arrays (plain, frozen, sealed, nested-frozen, Proxy, sparse,
// non-extensible) enter as receivers, payloads or concat parts; every mutating method then runs through the
// kernel, including nested-path mutation of the imported child. Checks: host originals deep-equal their
// pre-snapshot; kernel results equal native on a copy; ready vs native-delayed delivery of the host value agree.
import { r, MODES, MODE_NAME, context, control, track, show, fmt, turns } from "./lib.mjs"

const M0 = { mutationScopeDepth: 0 }
const deepSnap = (v, seen = new Map()) => {
    if (!v || typeof v !== "object") return v
    if (seen.has(v)) return "<cycle>"
    seen.set(v, true)
    const o = Array.isArray(v) ? { arr: true, len: v.length, items: Object.keys(v).map(k => [k, deepSnap(v[k], seen)]), frozen: Object.isFrozen(v), ext: Object.isExtensible(v) } :
        { obj: Object.keys(v).map(k => [k, deepSnap(v[k], seen)]), frozen: Object.isFrozen(v) }
    seen.delete(v)
    return o
}
const hosts = {
    plain: () => ["a", "b", ["c", "d"]],
    frozen: () => Object.freeze(["a", "b", ["c", "d"]]),
    deepFrozen: () => Object.freeze(["a", "b", Object.freeze(["c", "d"])]),
    sealed: () => Object.seal(["a", "b", ["c", "d"]]),
    nonExt: () => Object.preventExtensions(["a", "b", ["c", "d"]]),
    sparse: () => { const x = ["a"]; x[2] = ["c", "d"]; x.length = 4; return x },
    proxy: () => new Proxy(["a", "b", ["c", "d"]], {}),
    readonlyIdx: () => { const x = ["a", "b", ["c", "d"]]; Object.defineProperty(x, 1, { value: "b", writable: false, enumerable: true, configurable: false }); return x },
}
const methods = [
    ["push", ["p"]], ["pop", []], ["shift", []], ["unshift", ["u"]], ["reverse", []], ["sort", []],
    ["splice", [1, 1, "s"]], ["fill", ["f", 1]], ["copyWithin", [0, 1]], ["sort", [(x, y) => (String(x) < String(y) ? 1 : -1)]],
]
const routes = ["receiver", "payload", "concat-part", "nested-child", "assign-then-mutate"]

let problems = 0, total = 0
const out = []
for (const [hostName, mk] of Object.entries(hosts)) for (const [m, args] of methods) for (const route of routes) for (const mode of MODES) for (const kind of ["ready", "native"]) {
    total++
    const ctx = context("H1")
    const host = mk()
    const before = JSON.stringify(deepSnap(host))
    const X = control(kind, { value: host })
    const issues = []
    let kernelFinal, nativeFinal
    try {
        let target, path = []
        X.input = r.import(X.input, ctx)
        if (route === "receiver") { target = new r.Chain(X.input, ctx, mode) }
        else if (route === "payload") { target = new r.Chain([], ctx, mode); r.run(target, [], "push", [X.input], ctx, M0); path = [0] }
        else if (route === "concat-part") { target = new r.Chain(r.run(new r.Chain(["z"], ctx, mode), [], "concat", [[X.input]], ctx, {}), ctx, mode); path = [1] }
        else if (route === "nested-child") { target = new r.Chain(X.input, ctx, mode); path = [2] }
        else { target = new r.Chain({}, ctx, mode); r.assignPath(target, ["h"], X.input, ctx); path = ["h"] }
        const res = track(r.run(target, path, m, args, ctx, { mutationScopeDepth: path.length }))
        X.settle()
        await turns(6)
        kernelFinal = show(track(r.export(target, path, ctx)))
        await turns(3)
        kernelFinal = show(track(r.export(target, path, ctx)))
        await turns(3)
        // native reference on a structured copy of the host
        const copy = structuredClone(Array.from({ length: host.length }, (_, i) => i in host ? host[i] : undefined).map((v, i) => i in host ? v : undefined))
        const nat = mk()
        const natCopy = []
        for (let i = 0; i < nat.length; i++) if (i in nat) natCopy[i] = Array.isArray(nat[i]) ? [...nat[i]] : nat[i]
        natCopy.length = nat.length
        const sub = route === "nested-child" ? natCopy[2] = [...natCopy[2]] : natCopy
        try { sub[m](...args) } catch (e) { issues.push("native threw " + e.message) }
        nativeFinal = fmt(route === "nested-child" ? sub : sub)
        if (kernelFinal !== nativeFinal && !kernelFinal.startsWith("<pending>")) issues.push(`result ${kernelFinal} vs native ${nativeFinal}`)
        if (kernelFinal === "<pending>") issues.push("pending")
        void copy
    } catch (e) { issues.push("crash " + String(e?.stack ?? e).split("\n").slice(0, 2).join(" / ")) }
    const after = JSON.stringify(deepSnap(host))
    if (after !== before) issues.push(`HOST MUTATED ${after}`)
    if (issues.length) { problems++; out.push(`${hostName} ${m}(${args.length}) route=${route} ${MODE_NAME[mode]} ${kind}: ${issues.join(" | ")}`) }
}
console.log(out.join("\n"))
console.log(`done ${total} runs, ${problems} with problems`)
