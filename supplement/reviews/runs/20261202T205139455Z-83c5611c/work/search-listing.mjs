import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
const checkout = path.resolve(process.argv[2])
const load = file => import(pathToFileURL(path.join(checkout,file)))
const r = await load('src/index.js')
const { ready, OrderedThenable } = await load('test/ordered-thenable.js')
const turn = () => new Promise(setImmediate)
const sizes = [12,33], rows = []
function watch(value) {
    const s = {state:'pending'}
    Promise.resolve(value).then(value=>Object.assign(s,{state:'ok',value}),error=>Object.assign(s,{state:'error',error}))
    return s
}
async function program(mode, method, kind, geometry, n, fault, window, hit) {
    const ctx = {execution:new r.Execution(),errorContext:'sparse search window'}
    const backwards = method === 'lastIndexOf', end = backwards ? 0 : n-1
    const far = backwards ? n-1 : 0
    const data = geometry === 'sparse' ? Array(n) : Array(n).fill('other')
    data[end] = hit ? 'target' : 'other'
    data[far] = 'other'
    const cause = new Error(fault)
    const range = window === 'narrow' ? end : window === 'outside' ? (backwards ? -n-1 : n) : far
    const native = data[method]('target',range)
    let armed = false, lists = 0
    const descriptors = [], effects = []
    const proxy = new Proxy(data,{
        ownKeys(target) {
            if (armed) {
                lists++
                if (fault === 'listing') throw cause
            }
            return Reflect.ownKeys(target)
        },
        getOwnPropertyDescriptor(target,key) {
            if (armed && /^\d+$/.test(String(key))) {
                descriptors.push(+key)
                if (fault === 'descriptor' && +key === far) throw cause
            }
            return Reflect.getOwnPropertyDescriptor(target,key)
        }
    })
    const receiver = new r.Chain(r.import(proxy,ctx),ctx,mode)
    const host = new r.ContextChain({sink:r.externalState({note(x) { effects.push(x); return x }})},ctx,{sink:{}})
    const gate = kind==='ordered' ? new OrderedThenable() : Promise.withResolvers()
    const input = kind==='ready' ? range : kind==='sync' ? ready(range) : gate.promise ?? gate
    armed = true
    const answer = r.run(receiver,[],method,['target',input],ctx,{})
    const observed = watch(answer)
    const call = watch(r.run(host,['sink'],'note',[answer],ctx,{mutationScopeDepth:1}))
    await turn()
    const pre = {state:observed.state,effects:[...effects],lists}
    if (kind === 'native' || kind === 'ordered') gate.resolve(range)
    await turn()
    function normalize(x) {
        if (x.state !== 'ok') return x.state
        if (!r.isPoisonError(x.value)) return x.value
        return x.value.kind===r.ERROR_KIND.InvocationFailed && x.value.cause===cause &&
            x.value.errorContext===ctx.errorContext ? 'original inspection failure' : 'different failure'
    }
    const actual = {answer:normalize(observed), call:normalize(call), effects:[...effects]}
    armed = false
    // The receiver is observational. A host failure never changes its own
    // status, data presence or future repaired/destructive writes.
    const old = r.capturePath(receiver,[],ctx)
    r.repairPath(receiver,[],ctx)
    r.assignPath(receiver,[end],'later',ctx)
    const preserved = await r.lookupPath(old,[end],ctx) === (hit ? 'target' : 'other') &&
        await r.lookupPath(receiver,[end],ctx) === 'later' && await r.getErrors(old,[],ctx) === null
    return {actual,pre,lists,descriptors, native,preserved}
}
for (const mode of Object.values(r.CHAIN_MODE)) for (const method of ['includes','indexOf','lastIndexOf'])
for (const geometry of ['sparse','dense']) for (const n of sizes) for (const fault of ['none','listing','descriptor'])
for (const window of ['narrow','broad','outside']) for (const hit of [false,true]) {
    const s = {mode,method,geometry,n,fault,window,hit}
    const base = await program(mode,method,'ready',geometry,n,fault,window,hit)
    // A representation that needs no listing even for a broad search may
    // return its native answer. Keep the all-ready implementation's choice
    // fixed across deliveries. The descriptor control must always fail.
    const shouldFail = window === 'broad' && (fault === 'descriptor' || fault === 'listing' && base.lists > 0)
    const expected = shouldFail ? {answer:'original inspection failure',call:'original inspection failure',effects:[]} :
        {answer:base.native,call:base.native,effects:[base.native]}
    for (const kind of ['ready','sync','native','ordered']) {
        const p = kind==='ready' ? base : await program(mode,method,kind,geometry,n,fault,window,hit)
        rows.push({...s,kind,...p,ok:isDeepStrictEqual(p.actual,expected) && p.preserved,
            equivalent:isDeepStrictEqual(p.actual,base.actual), expected})
    }
}
function point(area,expected,selected) {
    const bad = selected.filter(x=>!x.ok)
    const byMethod = Object.fromEntries(['includes','indexOf','lastIndexOf'].map(m=>[m,bad.filter(x=>x.method===m).length]))
    const sparseFailures = bad.filter(x=>x.geometry === 'sparse').length
    const readyListingFailures = selected.filter(x=>x.kind==='ready'&&x.expected.answer==='original inspection failure'&&x.fault==='listing').length
    return {area,expected,actual:JSON.stringify({total:selected.length,failures:bad.length,byMethod,sparseFailures,readyListingFailures,
        differingFromReady:selected.filter(x=>!x.equivalent).length,examples:bad.slice(0,4),
        firstPassing:selected.find(x=>x.ok)}), pass:selected.length>0 && !bad.length}
}
const endpoints = {
    'excluded-listing':point('ordering and repair','The endpoint-only search returns its native answer and invokes the host exactly once across all deliveries.',
        rows.filter(x=>x.window==='narrow' && x.fault==='listing')),
    'required-listing':point('ordering and repair','A broad scan that needs physical enumeration returns its original inspection cause and suppresses the host.',
        rows.filter(x=>x.window==='broad' && x.fault==='listing')),
    'qualified-descriptors':point('method and cursor surface','Point inspection is attributed only when its coordinate remains eligible, with exactly the prescribed effect.',
        rows.filter(x=>x.fault==='descriptor')),
    'range-controls':point('representation and identity','Accessible sparse and dense data agree with native search, and a wholly excluded range ignores the listing failure. Historical data survives the later write.',
        rows.filter(x=>x.fault==='none'||x.window==='outside'&&x.fault==='listing')),
}

async function interiorChecks() {
    const tick = () => new Promise(setImmediate)
    function gate(kind, value) {
        const control = kind === 'ordered' ? new OrderedThenable() : Promise.withResolvers()
        const pending = kind === 'native' || kind === 'ordered'
        return { input: pending ? control.promise ?? control : kind === 'sync' ? ready(value) : value,
            finish() { if (pending) control.resolve(value) } }
    }
    function watch(value) {
        const state = { status: 'pending' }
        Promise.resolve(value).then(value => Object.assign(state, { status: 'ok', value }),
            value => Object.assign(state, { status: 'rejected', value }))
        return state
    }
    async function program(s, kind) {
        const { mode, method, shape, boundFirst, blocked } = s
        const ctx = { execution: new r.Execution(), errorContext: 'two search inspection causes' }
        const backwards = method === 'lastIndexOf', first = backwards ? 3 : 12, next = first + (backwards ? -1 : 1)
        const raw = Array(16)
        raw[backwards ? 15 : 0] = 'outside'
        raw[first] = shape === 'first-hit' ? 'hit' : 'other'
        raw[next] = 'hit'
        const listError = new Error('keys'), slotError = new Error('slot')
        let armed = false, listings = 0
        const descriptors = [], effects = []
        const proxy = new Proxy(raw,{
            ownKeys(target) {
                if (armed) { listings++; throw listError }
                return Reflect.ownKeys(target)
            },
            getOwnPropertyDescriptor(target,key) {
                if (armed && /^\d+$/.test(String(key))) {
                    descriptors.push(+key)
                    if (shape === 'slot-error' && +key === first) throw slotError
                }
                return Reflect.getOwnPropertyDescriptor(target,key)
            }
        })
        const holder = new r.Chain(r.import(proxy,ctx),ctx,mode)
        // The same needle and bound are supplied in both orders. An optional
        // deferred receiver holds selection until both scalar inputs are available.
        const receiver = gate(blocked ? kind : 'ready',r.lookupPath(holder,[],ctx))
        const view = new r.Chain(receiver.input,ctx,mode)
        const operand = gate(kind,'hit'), bound = gate(kind,first)
        const sink = new r.ContextChain({log:r.externalState({write(value) {effects.push(value);return value}})},ctx,{log:{}})
        armed = true
        const search = r.run(view,[],method,[operand.input,bound.input],ctx,{})
        const observed = watch(search), call = watch(r.run(sink,['log'],'write',[search],ctx,{mutationScopeDepth:1}))
        r.assignPath(view,[],['replacement'],ctx)
        const [one,two] = boundFirst ? [bound,operand] : [operand,bound]
        one.finish(); await tick()
        const middle = {status:observed.status,effects:[...effects]}
        two.finish(); await tick()
        receiver.finish(); await tick()
        r.assignPath(holder,[],null,ctx)
        const describe = state => {
            if (state.status !== 'ok') return state.status
            if (!r.isPoisonError(state.value)) return state.value
            if (state.value.kind !== r.ERROR_KIND.InvocationFailed || state.value.errorContext !== ctx.errorContext)
                return 'unexpected error'
            if (state.value.cause === slotError) return 'slot'
            if (state.value.cause === listError) return 'keys'
            return 'unknown cause'
        }
        return { actual:[describe(observed),describe(call),effects], middle, listings, descriptors,
            replacement:await r.lookupPath(view,[0],ctx) }
    }
    const groups = { held:[], immediate:[] }
    for (const mode of Object.values(r.CHAIN_MODE)) for (const method of ['includes','indexOf','lastIndexOf'])
    for (const blocked of [true,false]) for (const boundFirst of [true,false]) for (const shape of ['first-hit','second-hit','slot-error']) {
        const s = { mode, method, blocked, boundFirst, shape }
        const ref = await program(s, 'ready')
        const first = method === 'lastIndexOf' ? 3 : 12
        const expectedAnswer = shape === 'slot-error' ? 'slot' : method === 'includes' ?
            (shape === 'first-hit' ? true : 'keys') : shape === 'first-hit' ? first : first + (method==='indexOf' ? 1 : -1)
        const expected = [expectedAnswer,expectedAnswer,typeof expectedAnswer === 'string' ? [] : [expectedAnswer]]
        for (const kind of ['ready','sync','native','ordered']) {
            const p = kind==='ready' ? ref : await program(s,kind)
            groups[blocked?'held':'immediate'].push({...s,kind,...p,expected,
                ok:isDeepStrictEqual(p.actual, expected) && isDeepStrictEqual(p.actual,ref.actual) && p.replacement==='replacement'})
        }
    }
    const point = data => {
        const bad = data.filter(x=>!x.ok)
        return {area:'ordering and repair',expected:'The original search observes its first eligible match or the exact required inspection cause and dependent effect after the receiver is replaced.',
            actual:JSON.stringify({count:data.length,bad:bad.length,byShape:Object.fromEntries(['first-hit','second-hit','slot-error'].map(k=>[k,bad.filter(x=>x.shape===k).length])),
                examples:bad.slice(0,3),passing:data.find(x=>x.ok)}),pass:bad.length===0}
    }
    return { held:point(groups.held), immediate:point(groups.immediate) }
}
const interior = await interiorChecks()
const { ["excluded-listing"]: endpoint, ...controls } = endpoints
const stages = { endpoint, ...interior }
const points = {
    "search-window-equivalence": {
        area: "ordering and repair",
        expected: "Every selected range returns its all-ready value or the original required descriptor error and preserves dependent effects after replacement.",
        actual: JSON.stringify(Object.fromEntries(Object.entries(stages).map(([key,p])=>[key,JSON.parse(p.actual)]))),
        pass: Object.values(stages).every(p=>p.pass),
    },
    ...controls,
}
console.log(JSON.stringify({checkout,points}))
