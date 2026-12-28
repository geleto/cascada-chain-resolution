import assert from 'node:assert/strict'
import { worlds, view, views, literal, edit, run, call, filter, failed, capture, command, lookup, read,
    query, sources, repair, traversal, nativeExport, Masked, managedCopies, hole, Cursor, effects } from '../index.mjs'
import { arr, specimen, E, F, G, atOnce, uncertain, expectErrors, sequence, cells, gaps } from './helpers.mjs'

const get = (value,...path) => capture(value,path,false)
const has = value => Boolean(query(value))
const act = (value,path,op,args,options) => command(value,path,op,args,options).after
const fix = (value,...path) => act(value,path,'repair')

function host(policy) {
    const x = filter('int',E)
    const service = {name:'service'}
    let orders = 0
    for (const external of [false,true]) for (const value of [x,arr(x),E,filter('int',E,0)]) {
        const invoke = (a,v) => command(a,[],'host',[v],{external})
        const first = invoke(service,value)
        const old = query(first.after)
        const second = invoke(first.after,7)
        const third = invoke(fix(second.after),7)
        const calls = [...first.actions,...second.actions,...third.actions].map(a => a.args[0])
        if (value === 0) {
            assert.deepEqual(calls,[0,7,7])
            assert.equal(old,null)
        } else {
            assert.deepEqual(calls,[7])
            assert.equal(second.after,first.after)
            assert(failed(lookup(first.after)))
            expectErrors(old,E)
            assert(!first.result.skip)
            assert.equal(first.result.error,E.error)
            assert(x.skip)
        }
        const readOnly = command(service,[],'host',[value],{external,bang:false})
        assert.equal(readOnly.after,service)
        if (value !== 0) expectErrors(readOnly.result,E)
        const throws = command(service,[],'host',[0],{external,throws:F})
        assert.equal(throws.actions.length,1)
        expectErrors(query(throws.after),F)
        assert.equal(fix(throws.after),service)
        const direct = command(service,[],'host',[7],{external,returned:G})
        assert.equal(direct.actions.length,1)
        expectErrors(direct.result,G)
        expectErrors(query(direct.after),G)
        assert.equal(command(direct.after,[],'host',[7],{external}).actions.length,0)
        assert.equal(fix(direct.after),service)
        const native = new Error('ordinary data')
        for (const outcome of [{returned:native},{importFailure:G}]) {
            const success = command(service,[],'host',[7],{external,...outcome})
            assert.equal(success.result,outcome.returned ?? G)
            assert(!has(success.after))
            assert.equal(fix(success.after),success.after)
            assert.equal(command(success.after,[],'host',[7],{external}).actions.length,1)
        }
        orders++
    }
    const managed = {rows:edit(view(arr(1),policy),'assign',2,9)}
    for (const arg of [7,F]) {
        const call = command(managed,[],'host',[arg])
        assert.equal(call.actions.length,0)
        expectErrors(call.result,...[managed.rows.rejects[0],arg].filter(failed))
        assert.equal(query(call.after).error,call.result.error)
        assert.equal(fix(call.after),managed)
    }
    assert.equal(command(managed,[],'host',[7],{external:true}).actions.length,1)
    const child = repair(managed.rows)
    const [prepared] = command({a:child,b:child},[],'host',[child,child]).actions
    assert.equal(prepared.receiver.a,prepared.receiver.b)
    assert.equal(prepared.args[0],prepared.args[1])
    assert.notEqual(prepared.args[0],prepared.receiver.a)
    const rows = view(arr(service,service),policy)
    const first = command(rows,[0],'host',[x])
    assert.equal(first.after.rejects.length,0)
    expectErrors(read(first.after,0),E)
    assert.equal(read(first.after,1),service)
    expectErrors(fix(first.after),E)
    assert.equal(fix(first.after,0).cells[0].data,service)
    assert.equal(command(first.after,[1],'host',[7]).actions.length,1)
    assert.equal(command(first.after,[0],'host',[7]).actions.length,0)
    const stored = edit(rows,'push',x)
    const rejected = edit(rows,'assign',x,9)
    assert.equal(get(stored,2),x)
    assert.equal(rejected.rejects.length,1)
    const blocked = command(service,[],'host',[rejected])
    assert(!blocked.result.skip)
    assert.equal(blocked.actions.length,0)
    const deferred = worlds({P:[0,F]},({P}) => command(service,[],'host',[x,P]))
    atOnce(deferred,r => r.actions,'authority',[])
    atOnce(deferred,r => r.result.skip,'type',false)
    uncertain(deferred,r => sources(r.result))
    for (const scope of [0,1]) {
        const o = { service, other:7 }
        const c = command(o,['service'],'host',[x],{scope})
        assert.equal(failed(get(c.after,'other')),scope === 0)
        expectErrors(get(c.after,'service'),E)
        assert.equal(get(fix(c.after),'other'),7)
        if (scope === 0) assert.equal(get(fix(c.after),'service'),service)
        else expectErrors(get(fix(c.after),'service'),E)
        assert.equal(command(c.after,['service'],'host',[7],{scope}).actions.length,0)
        assert.equal(command(c.after,['service'],'host',[7],{scope,repairFirst:true}).actions.length,1)
    }
    return orders
}

function selection(p) {
    const external = [1]
    const no = [1,'x',{},external,async function* generator(){}]
    for (const x of no) assert.equal(view(x,p).error.kind,'InvalidArrayOperation')
    const e = filter('int',E)
    assert.equal(view(e,p),e)
    for (const x of [arr(1),call(arr(1),'concat',E,arr(9)),edit(arr(1),'splice',E,0,9)]) {
        const old = view(x,p)
        const alias = old
        const saved = view(x,p)
        assert.equal(saved === old,p === 'ordered')
        assert.equal(view(old,p),old)
        const q = view(view(view(x,'prefix'),'complete'),'ordered')
        assert.deepEqual(sequence(q),sequence(x))
        assert.deepEqual(gaps(q),gaps(x))
        assert.equal(call(arr(x),'includes',q),false)
        assert.equal(call(arr(old),'includes',view(old,p)),true)
        const temporary = capture({old},['old'])
        assert.equal(temporary,old)
        const current = edit(old,'push',10)
        const other = edit(alias,'unshift',11)
        assert.equal(read(other,0),11)
        assert.equal(call(current,'at',-1),10)
        assert.deepEqual(cells(old),cells(x))
        const held = [new Cursor([old]),new Cursor([alias])]
        const corrected = repair(current)
        assert.equal(corrected.policy,p)
        for (const c of held) {
            const step = c.request()
            if (traversal(old).refused) assert(step.failures)
            else assert(step.byWorld)
        }
    }
    const scratch = []
    scratch.push(scratch)
    const original = literal(scratch)
    const saved = view(original,p)
    assert.equal(read(saved,0),original)
    const pasted = call(arr(),'concat',saved)
    assert.equal(read(pasted,0),original)
    assert.equal(call(pasted,'includes',pasted),false)
    const out = nativeExport(saved)
    assert.equal(out === out[0],p === 'ordered')
    assert.equal(out[0][0],out[0])
    const nested = view(literal([1,,3]),p)
    const adopted = managedCopies(nested,nested,nested)
    assert.equal(adopted.kept.policy,p)
    assert.notEqual(adopted.kept,nested)
    assert.equal(adopted.kept,adopted.returned)
    assert.equal(adopted.saved,adopted.kept)
    assert.equal(adopted.prepared,nested)
    assert.equal(adopted.newItems.policy,'ordered')
    assert.equal(adopted.detached.policy,'ordered')
    assert.notEqual(adopted.detached,nested)
    assert.deepEqual(cells(adopted.detached),[1,hole,3])
    const moved = worlds({ K:[arr(),arr(4),E], P:[7,F] },({K,P}) => {
        const a = call(view(arr(1,2,3),p),'concat',K,arr(5,6))
        const o = {list:a,other:P}
        return { a,b:a,o,t:get(o,'list') }
    })
    atOnce(moved,r => [r.b === r.a,r.t === r.a,read(r.b,0),call(r.t,'at',-1)],'held',[true,true,1,6])
    for (const {result:{a,b,t},controls:{K}} of moved) {
        assert.equal(a.policy,p)
        if (K === E) {
            assert.deepEqual(cells(b),[1,2,3,'<E>',5,6])
            assert.equal(t.cells[3].loss.error,E.error)
        }
    }
    const open = worlds({K:[0,1,E]},({K}) => view(call(arr(7),'slice',0,K),p))
    atOnce(open,a => view(a,p) === a,'identity',true)
    atOnce(open,a => read(a,1),'bounds',undefined)
    uncertain(open,a => read(a,0))
    const { u } = specimen()
    const pending = worlds({P:['v',F]},({P}) => ({ a:call(arr(1),'concat',E,arr({x:P})),s:u }))
    atOnce(pending,r => has({a:r.a}),'error',true)
    uncertain(pending,r => sources(query(r)))
    atOnce(pending,r => has({s:r.s}),'error',true)
    const base = worlds({P:[7,E,u]},({P}) => {
        const old = { a:P, other:7 }
        return {old,repaired:command(old,['a'],'repair')}
    })
    atOnce(base,o => o.repaired.result,'assignment',undefined)
    uncertain(base,o => o.repaired.after === o.old)
    atOnce(base,o => command({a:new Masked(o.old.a,F)},['a'],'repair').changed,'identity',true)
}

function move(p,q) {
    const initial = view(arr(1,2,3,4),p)
    const parent = view(arr(initial),q)
    const outer = act(act(parent,[0],'splice',[3,E]),[0],'push',[5,6])
    const a = get(outer,0)
    const children = [a,call(outer,'at',0),traversal(outer).items[0].value,
        run(outer,'pop').result,run(outer,'shift').result,capture({outer},['outer',0])]
    for (const x of children) {
        assert.equal(x,a)
        assert.equal(x.policy,p)
        assert.equal(call(x,'at',-1),6)
        assert.equal(call(outer,'includes',x),true)
        if (p === 'complete') {
            assert.equal(effects(traversal(x)).bodies.length,0)
            expectErrors(traversal(x).refused,E)
        }
        assert.deepEqual(sequence(view(x,'ordered')),[1,2,3,'<E>',5,6])
    }
    const reversed = run(a,'reverse')
    assert.equal(reversed.after,reversed.result)
    assert.equal(call(reversed.result,'at',-1),1)
    const alternative = worlds({K:[0,1,E]},({K}) => {
        const old = act(act(parent,[0],'splice',[3,K]),[0],'push',[5,6])
        const r = run(old,'pop')
        return { old, child:r.result, after:edit(r.after,'push',7) }
    })
    atOnce(alternative,o => [call(o.old,'includes',o.child), read(o.child,0),
        call(o.child,'at',-1),nativeExport(o.after)],'held',[true,1,6,[7]])
    const distinct = view(arr(a,a),q)
    const changed = act(distinct,[0],'reverse')
    assert.equal(read(changed,1),a)
    assert.notEqual(read(changed,0),a)
    assert.equal(read(distinct,0),a)
    const {u} = specimen()
    const tracked = {list:view(call(u,'concat',arr(1)),p)}
    const left = act(tracked,['list'],'push',['L'])
    const right = act(fix(tracked,'list'),['list'],'push',['R'])
    assert.deepEqual(cells(left.list),[1,'L'])
    assert.deepEqual(cells(right.list),['<E>',1,'R'])
    assert.deepEqual(gaps(tracked.list),[0])
}

function ownData() {
    const raw = [0,1,undefined]
    const record = {items:raw}
    for (const [o,key] of [[raw,0],[record,'computed']]) {
        Object.defineProperty(o,key,{enumerable:true,get() { assert.fail('observed accessor') }})
    }
    Object.defineProperty(raw,1,{enumerable:false,value:E})
    raw.flatMap = raw.forEach = () => assert.fail('called Array property')
    raw.extra = F
    raw[3] = raw
    const input = literal(raw)
    assert.equal(query(input),null)
    assert.equal(query(record),null)
    assert.equal(get(record,'computed'),undefined)
    assert.equal(act(record,[],'delete',['computed']),record)
    const saved = act(record,[],'assign',['__proto__',7])
    assert.equal(get(saved,'__proto__'),7)
    for (const out of [nativeExport(input),nativeExport(saved).items]) {
        assert.deepEqual(Object.keys(out),['2','3'])
        assert.equal(out[2],undefined)
        assert.equal(out[3],out)
    }
    expectErrors(nativeExport({items:[raw,E]}),E)
}

export function handoffChecks() {
    ownData()
    let calls = 0
    for (const p of views) {
        calls += host(p)
        selection(p)
        for (const q of views) move(p,q)
    }
    return { hosts:calls, moves:views.length**2 }
}
if (import.meta.main) console.log(handoffChecks())
