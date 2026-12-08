const { r, context, track, show } = await import("../probes/lib.mjs")
const mode = r.CHAIN_MODE[process.argv[2] ?? "Sequential"]
const ctx = context("fG"), d0 = Promise.withResolvers(), d1 = Promise.withResolvers()
const tag = label => { for (const s of globalThis.__sel ?? []) s.__log.push("--- " + label) }
const b = new r.Chain(r.run(new r.Chain(["a", "b", "c", "d"], ctx, mode), [], "toSpliced", [-1, d0.promise, "b"], ctx, {}), ctx, mode)
r.run(b, [], "copyWithin", [-1, d1.promise, 5], ctx, { mutationScopeDepth: 0 }); tag("copyWithin issued")
const c = new r.Chain(r.run(b, [], "toReversed", [], ctx, {}), ctx, mode); tag("toReversed issued")
const obs = track(r.run(c, [], "indexOf", ["x"], ctx, {})); tag("indexOf issued")
const out = track(r.export(c, [], ctx)); tag("export issued")
d1.resolve(2); await new Promise(res => setImmediate(res)); tag("C1 settled")
d0.resolve(1); await new Promise(res => setImmediate(res)); tag("C0 settled")
process.on("beforeExit", () => {
    console.log(`indexOf=${show(obs)} export=${show(out)}`)
    for (const s of globalThis.__sel ?? []) {
        if (!s.resolve) continue
        console.log(`#${s.__id} UNRESOLVED child=${Boolean(s.child)} choice=${s.choice === undefined ? "cleared" : s.choice.pending ? "pending" : "decided"} uses=${s.uses}/${s.readUses} watching=${Boolean(s.unwatch)}\n   created: ${s.__at}\n   log: ${s.__log.join(" | ")}`)
    }
    process.removeAllListeners("beforeExit")
})
