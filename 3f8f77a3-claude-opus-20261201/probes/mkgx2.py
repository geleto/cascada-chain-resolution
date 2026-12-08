import sys
s = open('gx.mjs').read()
def rep(a, b):
    global s
    if a not in s:
        sys.exit("missing: " + a[:80])
    s = s.replace(a, b)

rep('''    const p = { seed, mode: process.env.MODE ?? pick(MODES), base: pick(BASES), steps: [], held: [] }''', '''    const p = { seed, mode: process.env.MODE ?? pick(MODES), base: pick(BASES), steps: [], held: [] }
    p.anc = process.env.ANC ? process.env.ANC === "1" : R() < 0.5
    p.open = process.env.OPEN ? process.env.OPEN === "1" : R() < 0.35''')
rep('''    const nsteps = 1 + int(3)''', '''    if (p.open) {
        const name = "h" + p.held.length
        const d = [[], ["X"], ["X", "Y"], [, "Y"]].sort(() => R() - 0.5).slice(0, 2)
        if (R() < 0.5) d.push("F")
        p.held.push({ name, dom: d, kind: "part", shape: pick(["native", "ordered"]) })
        p.openTail = { held: name }
    }
    const nsteps = 1 + int(3)''')
rep('''            p.steps.push({ kind, holder, m, args })
        } else if (kind === "copy") {''', '''            p.steps.push({ kind, holder, m, args, root: p.anc && holder === 0 && R() < 0.5 })
        } else if (kind === "copy") {''')
rep('''            const op = pick(["assign", "length", "delete", "repair", "enter", "enter"])''', '''            const op = pick(["assign", "length", "delete", "repair", "enter", "enter", ...(p.anc && holder === 0 ? ["sib", "sib", "rootRepair"] : [])])''')
rep('''            } else if (op === "length") p.steps.push({ kind, holder, op, n: arg("len", true) })''', '''            } else if (op === "length") p.steps.push({ kind, holder, op, n: arg("len", true), root: p.anc && holder === 0 && R() < 0.5 })
            else if (op === "sib" || op === "rootRepair") p.steps.push({ kind, holder, op })''')
rep('''    "join", "has", "isp", "errs", "cur", "sexp"]''', '''    "join", "has", "isp", "errs", "cur", "cur1", "curB", "sexp"]''')
rep('''    const mode = r.CHAIN_MODE[p.mode]
    const holders = [new r.Chain(baseValue(p.base, ctx), ctx, mode)]
    const S = r.capturePath(holders[0], [], ctx)
    const results = []
    for (const st of p.steps) {
        const X = holders[st.holder]
        if (st.kind === "mut") results.push(new r.Chain(r.run(X, [], st.m, st.args.map(value), ctx, M), ctx))
        else if (st.kind === "copy") {
            const out = r.run(X, [], st.m, st.args.map(value), ctx, {})
            holders[st.out] = st.toMode ? new r.Chain(out, ctx, r.CHAIN_MODE[st.toMode]) : new r.Chain(out, ctx, X._mode)
        } else if (st.op === "assign") r.assignPath(X, [st.k], value(st.v), ctx)
        else if (st.op === "length") r.assignPath(X, ["length"], value(st.n), ctx)
        else if (st.op === "delete") r.deletePath(X, [st.k], ctx)
        else if (st.op === "repair") r.repairPath(X, [], ctx)''', '''    const mode = r.CHAIN_MODE[p.mode]
    let rootChain
    if (p.open) {
        const pre = new r.Chain(baseValue(p.base, ctx), ctx, mode)
        const opened = r.run(pre, [], "concat", [value(p.openTail)], ctx, {})
        rootChain = new r.Chain(p.anc ? { a: opened, t: "t0" } : opened, ctx, mode)
    } else rootChain = new r.Chain(p.anc ? { a: baseValue(p.base, ctx), t: "t0" } : baseValue(p.base, ctx), ctx, mode)
    const holders = [[rootChain, p.anc ? ["a"] : []]]
    const S = r.capturePath(rootChain, p.anc ? ["a"] : [], ctx)
    const results = []
    for (const st of p.steps) {
        const [X, P] = holders[st.holder]
        if (st.kind === "mut") results.push(new r.Chain(r.run(X, P, st.m, st.args.map(value), ctx, st.root ? M : { mutationScopeDepth: P.length }), ctx))
        else if (st.kind === "copy") {
            const out = r.run(X, P, st.m, st.args.map(value), ctx, {})
            holders[st.out] = [st.toMode ? new r.Chain(out, ctx, r.CHAIN_MODE[st.toMode]) : new r.Chain(out, ctx, X._mode), []]
        } else if (st.op === "assign") r.assignPath(X, [...P, st.k], value(st.v), ctx)
        else if (st.op === "length") r.assignPath(X, [...P, "length"], value(st.n), ctx, st.root ? 0 : P.length + 1)
        else if (st.op === "delete") r.deletePath(X, [...P, st.k], ctx)
        else if (st.op === "repair") r.repairPath(X, P, ctx)
        else if (st.op === "sib") r.assignPath(X, ["t"], "t9", ctx)
        else if (st.op === "rootRepair") r.repairPath(X, [], ctx)''')
rep('''            if (plan.ready) r.enter(X, [k], ctx, true, child => { doIt(child) })
            else {
                const gate = Promise.withResolvers()
                r.enter(X, [k], ctx, true, child => gate.promise.then(() => doIt(child)))''', '''            if (plan.ready) r.enter(X, [...P, k], ctx, true, child => { doIt(child) })
            else {
                const gate = Promise.withResolvers()
                r.enter(X, [...P, k], ctx, true, child => gate.promise.then(() => doIt(child)))''')
rep('''    const X = holders[p.final]
    const records = new Map()
    const call = (m, args) => r.run(X, [], m, args, ctx, {})''', '''    const [X, XP] = holders[p.final]
    const records = new Map()
    const call = (m, args) => r.run(X, XP, m, args, ctx, {})''')
rep('''        case "lk0": case "lk1": case "lk2": case "lk3": pr = r.lookupPath(X, [+id.slice(2)], ctx); break''', '''        case "lk0": case "lk1": case "lk2": case "lk3": pr = r.lookupPath(X, [...XP, +id.slice(2)], ctx); break
        case "lkt": pr = r.lookupPath(X, ["t"], ctx); break
        case "rexp": pr = r.export(X, [], ctx); break''')
rep('''        case "len": pr = r.lookupPath(X, ["length"], ctx); break
        case "exp": pr = r.export(X, [], ctx); break''', '''        case "len": pr = r.lookupPath(X, [...XP, "length"], ctx); break
        case "exp": pr = r.export(X, XP, ctx); break''')
rep('''        case "has": pr = r.hasError(X, [], ctx); break
        case "isp": pr = r.isPoisoned(X, [], ctx); break
        case "errs": pr = r.getErrors(X, [], ctx); break''', '''        case "has": pr = r.hasError(X, XP, ctx); break
        case "isp": pr = r.isPoisoned(X, XP, ctx); break
        case "errs": pr = r.getErrors(X, XP, ctx); break''')
rep('''        case "cur": {
            const cursor = r.iterate(X, [], ctx, {}), items = []''', '''        case "cur1": {
            const cursor = r.iterate(X, XP, ctx, {})
            const un = X._mode === r.CHAIN_MODE.Unordered
            pr = cursor.next().then(s => s.done ? "done" : un ? "item" : Promise.all([s.index, r.export(s.value, [], ctx)]).then(([i, v]) => i + ":" + canon(v)))
            cursor.return()
            break
        }
        case "curB": case "cur": {
            let rEnd = 1
            const cursor = r.iterate(X, XP, ctx, id === "curB" ? { windowEnd: 1, onSkip: (f, e, c, count) => { rEnd += count; cursor.setWindow(0, rEnd) } } : {}), items = []''')
rep('''                entry.p = Promise.all([s.index, r.export(s.value, [], ctx)]).then(([i, v]) => { entry[0] = i; entry[1] = canon(v) }, e => { entry[1] = "IREJ" })
                return pull()''', '''                entry.p = Promise.all([s.index, r.export(s.value, [], ctx)]).then(([i, v]) => { entry[0] = i; entry[1] = canon(v) }, e => { entry[1] = "IREJ" })
                if (id === "curB") { rEnd += 1; cursor.setWindow(0, rEnd) }
                return pull()''')
rep('''    const readers = [...READERS, ...p.steps.flatMap((s, i) => [])]''', '''    const readers = [...READERS, ...(p.anc ? ["lkt", "rexp"] : [])]''')
open('gx2.mjs', 'w').write(s)
print("ok")
s = open('gx2.mjs').read()
def rep2(a, b):
    global s
    if a not in s: sys.exit("missing2: " + a[:80])
    s = s.replace(a, b)
rep2('''    p.open = process.env.OPEN ? process.env.OPEN === "1" : R() < 0.35''', '''    p.open = process.env.OPEN ? process.env.OPEN === "1" : R() < 0.35
    if (R() < 0.3 && p.base.length) {
        const name = "h" + p.held.length, i = int(p.base.length)
        p.base = p.base.slice(); p.base[i] = "$P"
        p.held.push({ name, dom: R() < 0.5 ? ["P1", "F"] : ["P1", "A"], kind: "pay", shape: pick(["native", "ordered"]) })
        p.basePay = { held: name }
    }''')
rep2('''function baseValue(base, ctx) {
    const out = new Array(base.length)
    for (let i = 0; i < base.length; i++) if (i in base) {
        const x = base[i]
        out[i] = x === "$E" ? poison("E", ctx) : Array.isArray(x) ? x.slice() : x''', '''function baseValue(base, ctx, value, p) {
    const out = new Array(base.length)
    for (let i = 0; i < base.length; i++) if (i in base) {
        const x = base[i]
        out[i] = x === "$E" ? poison("E", ctx) : x === "$P" ? value(p.basePay) : Array.isArray(x) ? x.slice() : x''')
s = s.replace('baseValue(p.base, ctx)', 'baseValue(p.base, ctx, value, p)')
open('gx2.mjs', 'w').write(s)
print("ok2")
