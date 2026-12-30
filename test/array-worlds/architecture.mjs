// Exploratory evidence for the design before Prompt 2. The optional retention
// check uses plain native Errors in isolation. No proposed engine is loaded.
import assert from 'node:assert/strict'
import { setImmediate as turn } from 'node:timers/promises'

async function dependencies() {
    const { scan, roles, violations } = await import('../fixtures/array-dependencies.mjs')
    const graph = scan()
    const { default: baseline } = await import('../fixtures/array-imports-4699554.json', {with:{type:'json'}})
    assert.deepEqual(violations(graph,baseline),[])
    const layers = new Map(roles)
    const edges = () => Object.values(graph).reduce((n,v) => n+v.edges.length,0)
    const before = edges()
    const name = path => path+'.js'
    const add = (from,...to) => {
        const node = graph[name(from)]
        node.edges = [...new Set([...node.edges,...to.map(name)])]
    }
    const adapter = 'array/adapter'
    for (const [file,role] of Object.entries({
        adapter:'adapter', lower:'lowering', describe:'engine', evaluate:'engine', incremental:'incremental',
        edit:'indexed', coordinates:'pure', evidence:'pure', rope:'indexed', scatter:'scatter', container:'container'
    })) {
        const path = name('array/'+file)
        if (graph[path]) {
            assert.equal(layers.get(path),role,path)
            continue
        }
        layers.set(path,role)
        graph[path] = {edges:[],dispatch:[],access:[]}
    }
    for (const from of ['run','invocation','mutate-property','path-operation','enter',
        'language-conversion','array-search','iterate','observations','export']) add(from,adapter)
    add('run','invocation','array-search')
    add('invocation','language-conversion')
    add(adapter,'array/lower','array/describe','array/evaluate','array/incremental',
        'mutations','external-snapshot','array-view','array-remap','property-versions','internal-step',
        'captured-identity','ownership','refcounts','error','error-evidence','operation-lifecycle',
        'language-properties','placement-structure','language-values','meta')
    add('array/lower','array/describe')
    add('array/describe','array/edit','array/coordinates')
    add('array/incremental','array/evaluate')
    add('array/evaluate','array/describe','array/coordinates','array/edit','array/rope','array/scatter','array/evidence')
    add('array/edit','array/coordinates')
    add('array/scatter','array/container','array/evidence','array/coordinates','array/edit')
    assert.deepEqual(violations(graph,baseline,layers),[])
    const rejected = [
        [adapter,'language-conversion'], ['invocation','array-search'], ['mutations',adapter],
        ['property-versions',adapter], ['refcounts',adapter],
        ['array/lower','array/edit','lowering -> indexed'], ['array/edit','array/describe','indexed -> engine']
    ]
    for (const [from,to,reason='cycle'] of rejected) {
        const old = graph[name(from)].edges
        add(from,to)
        const found = violations(graph,baseline,layers)
        assert(found.some(x => x.includes(reason)),[from,to,found].join(' '))
        graph[name(from)].edges = old
    }
    return {before,after:edges(),rejected:rejected.length}
}

async function handoff() {
    const { Chain, Execution, lookupPath, lookupPathForExpression, createPoisonError, combineErrors,
        ERROR_KIND, getErrors } = await import('../../src/index.js')
    let runs = 0
    for (const expression of [false,true]) for (const path of ['then','await','resolve']) {
        const ctx = {execution:new Execution(),errorContext:'producer'}
        const fail = x => createPoisonError(new Error(x),ctx,ERROR_KIND.OperationInputFailed)
        const e = fail('E'), f = fail('F'), d = combineErrors([e,f])
        for (const group of [[d],[d,e],[e,d]]) assert.equal(combineErrors(group),d)
        assert.equal(getErrors(new Chain([d,e],ctx),[],ctx),d)
        const input = Promise.withResolvers()
        const root = new Chain({answer:Object.freeze(input.promise)},ctx)
        const read = expression ? lookupPathForExpression : lookupPath
        const result = read(root,['answer'],ctx)
        const pending = ctx.execution._pendingErrorEvidence
        assert(pending.has(result))
        assert.equal(Promise.resolve(result),result)
        // An unregistered native reaction can pass the same diagnostic as
        // data, as a rejection reason or inside the graph it constructs.
        const pass = x => x
        const nest = x => [x]
        const forwarded = result.then(pass,pass)
        const rejected = result.then(x => { throw x })
        const nested = result.then(nest,nest)
        const inputs = [forwarded,rejected,nested]
        for (const p of inputs) assert(!pending.has(p))
        const copy = new Chain(inputs,ctx)
        const received = [[0],[1],[2,0]].map(keys => lookupPath(copy,keys,ctx))
        function receive(value,rejected) {
            assert.equal(value,d)
            assert.equal(rejected,expression)
            assert(!pending.has(result))
        }
        async function direct() {
            let value
            try { value = await result } catch (e) { return receive(e,true) }
            receive(value,false)
        }
        const seen = path === 'await' ? direct() :
            (path === 'then' ? result : Promise.resolve(result)).then(x => receive(x,false),e => receive(e,true))
        input.resolve(d)
        await seen
        for (const p of received) assert.equal(await p,d)
        const ready = read(root,['answer'],ctx)
        assert.equal(expression ? ready.error : ready,d)
        runs++
    }
    // A mixed-source group need not contain any missing leaf source.
    const ctx = {execution:new Execution()}
    const cause = new Error('shared')
    const make = source => createPoisonError(cause,{...ctx,errorContext:source},ERROR_KIND.OperationInputFailed)
    const a = make('a'), b = make('b')
    const supply = d => createPoisonError(d,{...ctx,errorContext:'a'},ERROR_KIND.OperationInputFailed)
    const full = combineErrors([a,b])
    assert.equal(supply(full),full)
    const partial = combineErrors([b,make(undefined)])
    assert.deepEqual(supply(partial).errors.map(e => e.errorContext).sort(),['a','b'])
    assert.equal(supply(combineErrors([a,make(undefined)])),a)
    return {runs,forwarded:3*runs,attribution:3}
}

async function retention() {
    assert(global.gc,'Use --expose-gc')
    const info = Symbol('decision')
    const create = (leaf,answer) => Object.freeze(Object.assign(new Error('single'),
        {errors:Object.freeze([leaf]),[info]:answer}))
    const replace = (t,answer) => create(t.errors[0],answer)
    function watch(t,answer) {
        const check = () => assert(t.errors[0])
        answer.listeners.add(check)
        return () => answer.listeners.delete(check)
    }
    function batch(count,answer) {
        const leaf = Object.freeze(new Error('E'))
        let last = create(leaf,answer)
        const results = {unused:[],previous:[],active:[],closed:[]}
        for (let i=0;i<count;i++) {
            results.unused.push(new WeakRef(create(leaf,answer)))
            results.previous.push(new WeakRef(last))
            last = replace(last,answer)
            for (const group of ['active','closed']) {
                const t = create(leaf,answer)
                const close = watch(t,answer)
                if (group === 'closed') close()
                results[group].push(new WeakRef(t))
            }
        }
        return {last,leaf:new WeakRef(leaf),results}
    }
    async function sample(groups) {
        for (let i=0;i<8;i++) {
            await turn()
            global.gc()
        }
        return Object.fromEntries(Object.entries(groups).map(([k,refs]) => [k,refs.filter(r => r.deref()).length]))
    }
    for (const count of [128,256]) {
        const held = Promise.withResolvers(), answer = {listeners:new Set()}
        const ready = held.promise.then(value => {
            answer.ready = value
            for (const check of answer.listeners) check()
            answer.listeners.clear()
        })
        const {last,leaf,results} = batch(count,answer)
        const before = await sample(results)
        assert.equal(last.errors[0],leaf.deref())
        assert.equal(last[info].ready,undefined)
        held.resolve(true)
        await ready
        const after = await sample(results)
        assert.equal(last[info].ready,true)
        console.log({count,before,after})
        assert.deepEqual(before,{unused:0,previous:0,active:count,closed:0})
        assert.deepEqual(after,{unused:0,previous:0,active:0,closed:0})
    }
}

if (process.argv[2] === '--retention') await retention()
else console.log({node:process.version,dependencies:await dependencies(),handoff:await handoff()})
