import path from 'node:path'
import { pathToFileURL } from 'node:url'
const checkout = path.resolve(process.argv[2])
const load = f => import(pathToFileURL(path.join(checkout, f)))
const { instrumentRuntime } = await load('test/runtime-transform.js')
const measured = process.argv[3] !== 'plain'
const promises = new WeakSet()
let row
globalThis.searchCounters = {
    candidate(value, pending) {
        if (!row) return
        row.comparisons++
        if (pending) promises.add(value)
    },
    subscribe(target) { if (row && promises.has(target)) row.needleSubscriptions++ },
    resume() { if (row) row.directionalResumes++ },
    equal() { if (row) row.identities++ },
}
const insert = (anchor, body) => [anchor, anchor + '\n' + body]
const verified = measured && instrumentRuntime([
    ['array-search.js', [
        insert('const needle = inputs.needle()', 'globalThis.searchCounters.candidate(needle, isPending(needle, ctx))'),
        insert('markPromiseHandled(transition(comparison, equal => {', 'globalThis.searchCounters.resume()'),
    ]],
    ['language-values.js', [
        ['return Reflect.apply(then, value, [fulfill, reject])', 'globalThis.searchCounters.subscribe(value); return Reflect.apply(then, value, [fulfill, reject])'],
    ]],
    ['captured-identity.js', [
        insert('function compareIdentities(left, right, owner, sameValueZero = false) {','globalThis.searchCounters.equal()'),
    ]],
])
const r = await load('src/index.js')
const { ready, OrderedThenable } = await load('test/ordered-thenable.js')
const turn = () => new Promise(setImmediate)
const context = () => ({ execution: new r.Execution(), errorContext: 'search needle' })
const seen = value => {
    const out = { state:'pending' }
    Promise.resolve(value).then(value => Object.assign(out, {state:'fulfilled',value}), error => Object.assign(out,{state:'rejected',error}))
    return out
}
function signal(kind, value) {
    const deferred = kind === 'native' || kind === 'ordered'
    const gate = kind === 'ordered' ? new OrderedThenable() : Promise.withResolvers()
    return { deferred, input:deferred ? gate.promise ?? gate : kind === 'sync' ? ready(value) : value,
        finish() { if (deferred) gate.resolve(value) } }
}
const rows = [], identity = [], lifetime = []
const counters = () => ({comparisons:0,identities:0,needleSubscriptions:0,directionalResumes:0})
for (const mode of Object.values(r.CHAIN_MODE)) for (const method of ['indexOf','lastIndexOf']) {
    for (const n of [16,64,256]) for (const kind of ['ready','sync','native','ordered']) {
        const ctx = context(), source = new r.Chain(Array.from({length:n},(_,i)=>i),ctx,mode)
        const value = signal(kind, -1)
        row = counters()
        const result = seen(r.run(source,[],method,[value.input],ctx,{}))
        await turn()
        const issue = {...row}, held = result.state
        row = counters()
        value.finish()
        await turn()
        const delivery = {...row}
        row = undefined
        rows.push({mode,method,n,kind,issue,delivery,ok:result.state === 'fulfilled' && result.value === -1 &&
            held === (value.deferred?'pending':'fulfilled') &&
            (!measured || issue.identities + delivery.identities === n && issue.comparisons + delivery.comparisons === n)})
    }
}

// The resolved comparison operand is a captured identity token. Its generation can
// still depend on an earlier entry, and an effective equal-value write separates it.
for (const mode of Object.values(r.CHAIN_MODE)) for (const method of ['indexOf','lastIndexOf','includes'])
for (const write of [false,true]) for (const kind of ['ready','sync','native','ordered']) {
    const ctx = context(), gate = Promise.withResolvers(), source = new r.Chain({k:1},ctx,mode)
    const before = r.capturePath(source,[],ctx)
    const entry = r.enter(source,['k'],ctx,true,ref=>gate.promise.then(()=>write ? r.assignPath(ref,[],1,ctx) : undefined))
    const receiver = new r.Chain([r.lookupPath(source,[],ctx)],ctx,mode)
    const input = signal(kind,r.lookupPath(before,[],ctx))
    const result = seen(r.run(receiver,[],method,[input.input],ctx,{}))
    input.finish()
    await turn()
    const held = result.state === 'pending'
    r.assignPath(before,[],null,ctx)
    r.assignPath(receiver,[],null,ctx)
    gate.resolve()
    await entry
    await turn()
    const expected = method === 'includes' ? !write : write ? -1 : 0
    identity.push({method,mode,kind,write,held,ok:held && result.state === 'fulfilled' && result.value === expected})
}

// Only a source-free identity is owed during this wait. A saved historic
// holder is the opposite and must keep both the object and its old contents.
function pendingEquality(saved, method) {
    const ctx = context(), value = {k:1}, gate = Promise.withResolvers()
    const owner = new r.Chain(value,ctx), before = r.capturePath(owner,[],ctx)
    const hold = saved ? r.capturePath(owner,[],ctx) : undefined
    const entry = r.enter(owner,['k'],ctx,true,()=>gate.promise)
    const list = new r.Chain([r.lookupPath(owner,[],ctx)],ctx)
    const delivery = Promise.withResolvers()
    const result = seen(r.run(list,[],method,[delivery.promise],ctx,{}))
    delivery.resolve(r.lookupPath(before,[],ctx))
    return (async () => {
        await turn()
        for (const chain of [before,owner,list]) r.assignPath(chain,[],null,ctx)
        return {ctx,saved,method,gate,entry,result,hold,ref:new WeakRef(value)}
    })()
}
const pending = []
for (const saved of [false,true]) for (const method of ['indexOf','lastIndexOf','includes'])
    pending.push(await pendingEquality(saved,method))
for (let i=0; i<14; i++) { await turn(); global.gc() }
for (const p of pending) {
    const alive = p.ref.deref() !== undefined
    const during = p.result.state
    const old = p.saved && await r.lookupPath(p.hold,['k'],p.ctx)
    p.gate.resolve()
    await p.entry
    await turn()
    lifetime.push({saved:p.saved,method:p.method,alive,during,ok:alive === p.saved &&
        (!p.saved || old === 1) && during === 'pending' && p.result.value === (p.method === 'includes' ? true : 0)})
}
if (verified) verified('directional needle work')
const point = (area,expected,data) => ({area,expected,actual:JSON.stringify(data),pass:data.every(x=>x.ok)})
console.log(JSON.stringify({checkout,points:{
    'directional-needle-work':point('work','Every miss compares all N selected items and preserves the required first wait. Report actual subscriptions and resumed scans separately at issue and delivery.',rows),
    'publication-opposite':point('progress','Same-domain equality remains pending after delivery until the entry decides whether it wrote.',identity),
    'source-free-identity':point('ownership','The selected identity comparison releases unheld data while a saved historical value stays readable.',lifetime),
}}))
