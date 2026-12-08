const { r, context, track, show } = await import("../probes/lib.mjs")
const mode = r.CHAIN_MODE[process.argv[2] ?? "Sequential"]
const withObserver = process.argv[3] !== "noobs"
const ctx = context("fG"), d = Promise.withResolvers()
const tag = label => { for (const s of globalThis.__sel ?? []) s.__log.push("--- " + label) }
const b = new r.Chain(r.run(new r.Chain(["a", "b", "c", "d"], ctx, mode), [], "toSpliced", [-1, d.promise, "b"], ctx, {}), ctx, mode)
r.run(b, [], "copyWithin", [-1, 2], ctx, { mutationScopeDepth: 0 }); tag("copyWithin issued")
const c = new r.Chain(r.run(b, [], "toReversed", [], ctx, {}), ctx, mode); tag("toReversed issued")
const obs = withObserver && track(r.run(c, [], "indexOf", ["x"], ctx, {})); tag("indexOf issued")
const out = track(r.export(c, [], ctx)); tag("export issued")
d.resolve(1)
process.on("beforeExit", () => {
    console.log(`indexOf=${obs ? show(obs) : "-"} export=${show(out)}`)
    for (const s of globalThis.__sel ?? []) {
        console.log(`#${s.__id} unresolved=${Boolean(s.resolve)} child=${Boolean(s.child)} choicePending=${Boolean(s.choice?.pending)} uses=${s.uses} readUses=${s.readUses} watching=${Boolean(s.unwatch)}\n   created: ${s.__at}\n   log: ${s.__log.join(" | ")}`)
    }
    process.removeAllListeners("beforeExit")
})
