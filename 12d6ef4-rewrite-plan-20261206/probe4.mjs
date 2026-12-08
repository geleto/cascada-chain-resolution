import * as r from "file:///C:/Projects/cascada-chain-resolution/src/index.js"
class Api { constructor() { this.v = 1 } }
for (const [name, mode] of Object.entries(r.CHAIN_MODE)) {
  const out = []
  for (const route of ["at(-1)", "toReversed().at(0)", "slice(-1).at(0)"]) {
    const ctx = { execution: new r.Execution(), errorContext: "p4" }
    const root = new r.ContextChain({ arr: [new Api()] }, ctx, { arr: { "0": {} } }, mode)
    const a = new r.Chain(r.lookupPath(root, ["arr"], ctx), ctx, mode)
    const call = (c, m, args) => new r.Chain(r.run(c, [], m, args, ctx, {}), ctx, mode)
    const res = route === "at(-1)" ? call(a, "at", [-1]) : route === "toReversed().at(0)" ? call(call(a, "toReversed", []), "at", [0]) : call(call(a, "slice", [-1]), "at", [0])
    out.push(route + "=" + ((await r.getErrors(res, [], ctx))?.kind ?? "none"))
  }
  console.log(name, out.join(" "))
}
