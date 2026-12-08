import sys
s = open('gx2.mjs').read()
def rep(a, b):
    global s
    if a not in s:
        sys.exit("missing: " + a[:90])
    s = s.replace(a, b)

rep('''const BASES = [''', '''const BASES = [["A", "$S"], ["$S", "B", "A"], ''')
rep('''const CMP = { asc: (x, y) => x < y ? -1 : x > y ? 1 : 0, desc: (x, y) => x < y ? 1 : x > y ? -1 : 0, bad: 42 }''',
    '''const CMP = { asc: (x, y) => x < y ? -1 : x > y ? 1 : 0, desc: (x, y) => x < y ? 1 : x > y ? -1 : 0, bad: 42, thr: () => { throw new Error("cmp") } }''')
rep('''depth: [0, 1, Infinity], cmp: ["asc", "desc", "bad"],''', '''depth: [0, 1, Infinity], cmp: ["asc", "desc", "bad", "thr"],''')
# generator: new path ops
rep('''            const op = pick(["assign", "length", "delete", "repair", "enter", "enter", ...(p.anc && holder === 0 ? ["sib", "sib", "rootRepair"] : [])])''',
    '''            const op = pick(["assign", "length", "delete", "repair", "enter", "append", "append", "poison", ...(p.anc && holder === 0 ? ["sib", "sib", "rootRepair"] : [])])''')
rep('''            if (op === "enter") {''', '''            if (op === "append") {
                if (p.held.length >= 3) { s--; continue }
                const name = "h" + p.held.length
                const mc = pick([1, 2, undefined])
                const acts = ["none", "push1", "miss", ...(mc === 1 ? [] : ["push2", "pushmiss"])]
                p.held.push({ name, dom: acts.sort(() => R() - 0.5).slice(0, 2), kind: "act", shape: "native" })
                p.steps.push({ kind, holder, op, mc, act: { held: name }, mayMiss: true })
                continue
            }
            if (op === "poison") { p.steps.push({ kind, holder, op, k: R() < 0.5 ? int(4) : undefined }); continue }
            if (op === "enter") {''')
# runner
rep('''        else if (st.op === "sib") r.assignPath(X, ["t"], "t9", ctx)''', '''        else if (st.op === "sib") r.assignPath(X, ["t"], "t9", ctx)
        else if (st.op === "poison") r.poisonPath(X, st.k === undefined ? P : [...P, st.k], poison("PP", ctx), ctx)
        else if (st.op === "append") {
            const name = st.act.held, act = comp[name]
            const doIt = child => {
                const pushes = act === "push1" ? ["a1"] : act === "push2" ? ["a1", "a2"] : act === "pushmiss" ? ["a1"] : []
                for (const v of pushes) r.run(child, [], "push", [v], ctx, M)
                if (act === "miss" || act === "pushmiss") r.appendMissingOutput(child, poison("MISS", ctx), ctx)
            }
            const facts = { mayPoisonScope: false, mayEmitMissingOutput: true, ...(st.mc ? { maximumCount: st.mc } : {}) }
            if (plan.ready) r.enter(X, P, ctx, facts, child => { doIt(child) })
            else {
                const gate = Promise.withResolvers()
                r.enter(X, P, ctx, facts, child => gate.promise.then(() => doIt(child)))
                deliveries[name] = () => gate.resolve()
            }
        }''')
# readers with poisoned irrelevant args and metadata
rep('''    "join", "has", "isp", "errs", "cur", "cur1", "curB", "sexp"]''', '''    "join", "has", "isp", "errs", "cur", "cur1", "curB", "sexp", "atE", "incAE", "idxAE", "joinE", "str", "meta"]''')
rep('''        case "lkt": pr = r.lookupPath(X, ["t"], ctx); break''', '''        case "lkt": pr = r.lookupPath(X, ["t"], ctx); break
        case "atE": pr = call("at", [poison("ARG", ctx)]); break
        case "incAE": pr = call("includes", ["A", poison("ARG", ctx)]); break
        case "idxAE": pr = call("indexOf", ["A", poison("ARG", ctx)]); break
        case "joinE": pr = call("join", [poison("ARG", ctx)]); break
        case "str": pr = call("toString", []); break
        case "meta": {
            if (X._mode === r.CHAIN_MODE.Unordered) { pr = "skip"; break }
            const cursor = r.iterate(X, XP, ctx, { metadata: ["index0", "length", "last", "revindex0"] })
            pr = cursor.next().then(s => s.done ? "done" : Promise.all([s.metadata.index0, s.metadata.length, s.metadata.last, s.metadata.revindex0])
                .then(v => v.join("/"), e => "MREJ<" + canon(e) + ">"))
            cursor.return()
            break
        }''')
open('gx3.mjs', 'w').write(s)
print("ok")
s = open('gx3.mjs').read()
a = '''out[i] = x === "$E" ? poison("E", ctx) :'''
assert a in s
s = s.replace(a, '''out[i] = x === "$S" ? Symbol("s") : x === "$E" ? poison("E", ctx) :''')
open('gx3.mjs', 'w').write(s)
print("ok3")
