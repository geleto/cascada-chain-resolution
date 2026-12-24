// Portable counterexamples for the 5c340cc ledger. All runtime code and
// instrumentation come from the checkout passed by the evidence runner.
import path from "node:path"
import { pathToFileURL } from "node:url"
import { isDeepStrictEqual, inspect } from "node:util"

const [checkout, key] = process.argv.slice(2)
const from = relative => pathToFileURL(path.join(checkout,relative)).href
const cursorWork = key === "cursor-unbalanced-summary-work"
const countWork = cursorWork || key === "concat-haserror-width-fanout"
let installed
if (countWork) {
    const { instrumentRuntime } = await import(from("test/runtime-transform.js"))
    const file = cursorWork ? "array-occurrences.js" : "array-width.js"
    const anchors = cursorWork ? ["function summarize(node) {"] : ["function notifyReader(reader, active) {","const [update, lo, hi] = pending[i]","root() {"]
    globalThis.auditVisits = 0
    installed = instrumentRuntime([[file,anchors.map(s => [s,s+"\n        globalThis.auditVisits++"]) ]])
}
const r = await import(from("src/index.js"))
const held = Symbol("pending"), mutation = {mutationScopeDepth:0}, points = {}
const tick = () => new Promise(setImmediate)
const gate = () => Promise.withResolvers()
const show = v => v === held ? "pending" : inspect(v,{depth:2,breakLength:Infinity})
function observe(result) {
    let answer = held
    Promise.resolve(result).then(v => { answer = v })
    return () => answer
}
function record(id,area,expected,actual) {
    points[id] = {area,expected:show(expected),actual:show(actual),pass:isDeepStrictEqual(actual,expected)}
}
function setup() {
    const ctx = {execution:new r.Execution(),errorContext:"portable Array witness"}
    const wrap = v => new r.Chain(v,ctx,r.CHAIN_MODE.Unordered)
    const call = (chain,method,args = [],options = {}) => r.run(chain,[],method,args,ctx,options)
    const concat = (chain,...args) => wrap(call(chain,"concat",args))
    const enter = (chain,index,signal,value) => r.enter(chain,[index],ctx,true,
        child => signal.promise.then(() => value === undefined ? undefined : r.assignPath(child,[],value,ctx)))
    const crop = (chain,...args) => r.export(wrap(call(chain,"slice",args)),[],ctx)
    return {ctx,wrap,call,concat,enter,crop}
}
async function progressWitness(opposite) {
    const {ctx,wrap,call,concat,enter,crop} = setup()
    const p = gate(), q = gate(), low = gate(), high = gate()
    switch (key) {
        case "reverse-lost-indexed-cut": {
            const a = concat(wrap(["A"]),p.promise)
            enter(a,8,high)
            const result = observe(call(wrap(call(a,"toReversed")),"at",[-5]))
            p.resolve([])
            if (opposite) high.resolve()
            await tick()
            return [undefined,result()]
        }
        case "capacity-rear-crop-demand": {
            const a = concat(wrap(["A","B"]),p.promise)
            call(a,"splice",[3,q.promise],mutation)
            const result = observe(crop(wrap(call(a,"toReversed")),-2))
            p.resolve(["Q","C"])
            if (opposite) q.resolve(0)
            await tick()
            return [["B","A"],result()]
        }
        case "mapped-edge-error-wakeup": {
            const a = wrap(["A"])
            enter(a,4,low,opposite ? undefined : r.createPoisonError("four",ctx))
            enter(a,5,high)
            const result = observe(r.hasError(wrap(call(a,"toReversed")),[],ctx))
            low.resolve()
            await tick()
            return [opposite ? held : true,result()]
        }
        case "flat-partial-contribution":
        case "sort-comparator-demand": {
            const a = opposite ? concat(wrap(["A"]),p.promise,q.promise) : concat(wrap(["A"]),p.promise,["B"],q.promise)
            const error = r.createPoisonError("original comparator",ctx)
            const sort = key === "sort-comparator-demand"
            const result = observe(sort ? call(a,"toSorted",[error]) : r.lookupPath(wrap(call(a,"flat",[1])),[1],ctx))
            p.resolve([])
            await tick()
            const actual = result()
            return [opposite ? held : sort ? "original Error" : "B",actual === error ? "original Error" : actual]
        }
        case "flat-front-crop-wakeup": {
            const a = concat(wrap([]),p.promise)
            enter(a,4,high,"x4")
            const result = observe(crop(wrap(call(a,"flat")),1,3))
            p.resolve(["B","C","D","E","F","G","H"])
            if (opposite) high.resolve()
            await tick()
            return [["C","D"],result()]
        }
        case "indexed-drop-take-push-wakeup": {
            const a = wrap(["A","B","C","D","E"])
            call(a,"splice",[1,p.promise],mutation)
            enter(a,5,low)
            enter(a,6,high,"w6")
            if (!opposite) call(a,"push",["P"],mutation)
            const result = observe(crop(a,5,6))
            low.resolve()
            await tick()
            high.resolve()
            await tick()
            return [Array(1),result()]
        }
        case "negative-at-requires-exact-length": {
            const a = wrap(["B","A"])
            if (!opposite) call(a,"splice",[-1,low.promise],mutation)
            const result = observe(call(concat(a,p.promise),"at",[-1]))
            p.resolve(["P","Q"])
            await tick()
            return ["Q",result()]
        }
        case "fill-fixed-width-error-wakeup": {
            const a = wrap(["A"])
            call(a,"splice",[low.promise,2,p.promise],mutation)
            const result = observe(r.hasError(wrap(call(wrap(call(a,"flat",[1])),"fill",["X",q.promise])),[],ctx))
            low.reject(Error("start"))
            await tick()
            q.resolve(opposite ? 0 : 1)
            await tick()
            if (opposite) { p.resolve("A"); await tick() }
            return [!opposite,result()]
        }
        case "sort-certain-owner-failure": {
            const a = concat(wrap(["A"]),p.promise,q.promise)
            call(a,"sort",opposite ? [() => 0] : [],mutation)
            const result = observe(r.hasError(a,[],ctx))
            r.assignPath(a,[0],"written",ctx,1)
            r.repairPath(a,[],ctx)
            const restored = observe(r.lookupPath(a,[0],ctx))
            p.resolve([Symbol("key")])
            await tick()
            return [opposite ? [held,held] : [true,"A"],[result(),restored()]]
        }
        case "sort-capacity-marker-double-count": {
            const limit = 0xffffffff, error = r.createPoisonError("single marker",ctx)
            const marked = call(wrap([]),"concat",[error,new Array(3)])
            const holes = call(wrap(new Array(6)),"slice",[0,p.promise])
            const a = concat(wrap(new Array(limit-4)),holes,marked)
            const result = observe(call(a,"toSorted",[42]))
            p.resolve(opposite ? 2 : 0)
            await tick()
            const value = result()
            let actual = value
            if (r.isPoisonError(value)) actual = value.kind === r.ERROR_KIND.NotAFunction ? "invalid comparator" : "different Error"
            else if (value !== held) actual = await r.lookupPath(wrap(value),[0],ctx) === error ? "original marker" : "other value"
            return [opposite ? "invalid comparator" : "original marker",actual]
        }
        default: throw Error("Unknown ledger key "+key)
    }
}

async function retention(keepPredecessor) {
    const {ctx,wrap,call,concat} = setup(), tail = gate()
    function issue() {
        const child = {tag:"displaced"}, ref = new WeakRef(child)
        const source = wrap(r.import([child,"B"],ctx)), joined = concat(source,tail.promise)
        const saved = keepPredecessor ? wrap(r.lookupPath(joined,[],ctx)) : undefined
        const result = wrap(call(joined,"copyWithin",[0,1,2]))
        r.assignPath(source,[],undefined,ctx)
        r.assignPath(joined,[],undefined,ctx)
        return {ref,saved,result}
    }
    const {ref,saved,result} = issue()
    for (let i = 0; i < 8; i++) { await tick(); global.gc() }
    const live = ref.deref() !== undefined
    // Establish that both intended keepers remained reachable up to the observation.
    if (saved && (await r.lookupPath(saved,[0],ctx)).tag !== "displaced") throw Error("lost control snapshot")
    const overwritten = observe(r.lookupPath(result,[0],ctx))
    await tick()
    if (keepPredecessor) return [true,live]
    return [[false,"B"],[live,overwritten()]]
}

async function historyWork(n) {
    const {ctx,wrap,concat} = setup(), controls = []
    let a = wrap(["A","B","C"])
    for (let i=0; i<n; i++) {
        const p=gate()
        controls.push(p)
        a=concat(a,p.promise,[i])
    }
    async function drain() {
        const c = r.iterate(a,[],ctx)
        let total = 0
        while (!(await c.next()).done) total++
        return total
    }
    globalThis.auditVisits=0
    const result=cursorWork ? drain() : r.hasError(a,[],ctx)
    for (const p of controls.reverse()) { p.resolve(cursorWork ? [] : ["X"]); await tick() }
    return {visits:globalThis.auditVisits,value:await result}
}
async function depth(n) {
    const {ctx,wrap,call,enter} = setup(), a = wrap(["A","B","C"]), controls = [], issued = []
    // Consume all operation results even if this execution reports a fatal.
    function keep(out) { issued.push(Promise.resolve(out).then(() => null,e => e)) }
    try {
        for (let i=0; i<n; i++) {
            const p=gate(), entry=gate()
            keep(call(a,"splice",[1,p.promise,i],mutation))
            keep(enter(a,6,entry))
            controls.push([p,entry])
        }
        for (const [p,entry] of controls.reverse()) { p.resolve(1); entry.resolve(); await tick() }
        const faults = (await Promise.all(issued)).filter(Boolean)
        if (faults.length) throw faults[0]
        return await r.export(a,[],ctx)
    } catch (e) {
        const cause = r.isFatalError(e) ? e.cause : e
        if (cause instanceof RangeError && /Maximum call stack size exceeded/.test(cause.message)) return cause.message
        throw e
    }
}
if (countWork) {
    const small=await historyWork(64), large=await historyWork(128)
    installed("portable work counters")
    if (small.visits <= 0 || large.visits <= 0) throw Error("work counter never fired")
    points.primary={area:"work",expected:"fewer than 2.8 times as many visits when 64 appends double to 128",
        actual:small.visits+" -> "+large.visits,pass:large.visits < 2.8*small.visits}
    record("opposite","method and cursor surface",cursorWork ? [67,131] : [false,false],[small.value,large.value])
} else if (key === "alternating-entry-splice-width-stack") {
    for (const [id,n] of [["opposite",12],["primary",1200]]) record(id,"work",["A",n-1,"C"],await depth(n))
} else {
    for (const opposite of [false,true]) {
        const memory = key === "copywithin-keeps-overwritten-child"
        const [expected,actual] = memory ? await retention(opposite) : await progressWitness(opposite)
        record(opposite ? "opposite" : "primary",memory ? "ownership" : key === "sort-certain-owner-failure" ? "ordering and repair" : "progress",expected,actual)
    }
}
console.log(JSON.stringify({checkout,points}))
