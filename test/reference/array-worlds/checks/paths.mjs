import assert from 'node:assert/strict'
import { worlds, view, views, literal, edit, run, call, filter, failed, capture, command, lookup, restore,
    read, query, repair, nativeExport, Masked, methods, mutators, throwing, bad } from '../index.mjs'
import { arr, E, F, G, W, atOnce, uncertain, expectErrors, cells, gaps } from './helpers.mjs'

const get = (value,...path) => capture(value,path,false)
const has = value => Boolean(query(value))
const act = (value,path,op,args,options) => command(value,path,op,args,options).after
const fix = (value,...path) => act(value,path,'repair')
const int = k => filter('int',k)
const names = ['length',...methods,'then','01','prefix','constructor']

function arrayNames(p) {
    for (const n of [0,1,3]) {
        const original = view(literal(Array(n).fill('cell')),p)
        for (const name of ['assign','delete']) {
            const rows = worlds({i:[0,1],K:[...names,E]},({i,K}) => {
                const a = arr(original,original)
                const r = command(a,[i],name,[K,2],{source:'key'})
                assert.equal(get(a,i,'length'),n)
                assert.equal(get(r.after,1-i),original)
                return { r, a:get(r.after,i) }
            })
            atOnce(rows,r => r.r.result,'assignment',undefined)
            for (const {result:{r,a},controls:{K}} of rows) {
                assert.equal(a.length,n)
                if (name === 'delete' && K!==E && K!=='length' && !methods.includes(K)) {
                    assert.equal(a,original)
                    assert(!r.changed)
                } else if (K===E) {
                    if (name==='delete') assert(r.changed,'failed name can address a read-only property')
                    expectErrors(a,E)
                } else {
                    assert(has(a),'read-only names report even on an empty Array')
                    assert.equal(a.cells,original.cells)
                    assert.deepEqual(r.writes,['rejection'])
                    assert.equal(query(a).error.kind,'PropertyValidation')
                    assert.equal(query(a).error.source,'key')
                    if (K==='length') assert.match(query(a).error.advice,/resize!/)
                    assert.deepEqual(nativeExport(repair(a)),nativeExport(original))
                    assert.equal(call(a,'push',3),n+1)
                }
            }
        }
        const source = { row:original }
        const captured = capture(source,['row'])
        const changed = command(captured,[],'resize',[1])
        assert.equal(changed.after.length,1)
        assert.equal(changed.result,changed.after)
        assert.equal(source.row.length,n)
    }
    const record = { length:4, value:0 }
    for (const key of ['length','value',E,{},'missing']) {
        for (const name of ['assign','delete']) {
            const out = command(record,[],name,[key,E])
            assert.equal(out.result,undefined)
            if (key === 'length') {
                if (name === 'delete') assert(!Object.hasOwn(out.after,key))
                else assert.equal(out.after.length,E)
            }
        }
    }
    const callable = command(record,[],'assign',['then',()=>{}])
    assert.equal(callable.result,undefined)
    assert.equal(get(callable.after,'then').error.kind,'PropertyValidation')
    assert.deepEqual(fix(callable.after,'then'),record)
}

function indexed(p) {
    // Unchanged primitive baselines include NaN. A real store of the
    // identical value and a mutation through a broken prefix still publish.
    const scalar = view(arr(NaN),p)
    for (const [owner,path] of [[scalar,[0]],[{a:NaN},['a']],[NaN,[]]]) {
        for (const operation of ['repair','at']) {
            const r = command(owner,path,operation,[0])
            assert.equal(r.changed,false)
            assert.deepEqual(r.publications,[])
            assert.equal(r.after,owner)
            if (operation === 'at') assert.equal(r.result.error.kind,'NotAFunction')
        }
        assert(command(owner,path,'assign',['n',1]).changed)
    }
    assert(command(scalar,[],'assign',[0,NaN]).changed)
    for (const [owner,key] of [[view(literal([,undefined,null]),p),0],[{},'x']]) {
        assert.equal(command(owner,[key],'foo').result.error.kind,'NullLookup')
    }
    for (const value of [undefined,null,1,false]) {
        const owner=view(arr(value),p)
        assert.equal(command(owner,[0],'foo').result.error.kind,'NotAFunction')
        assert.equal(command(owner,[0],'push',[1]).result.error.kind,'UnsupportedMutation')
        assert.equal(get(owner,0,E).error.kind,value==null?'NullLookup':'ScalarLookup')
    }
    assert.equal(command({foo:1},[],'foo').result.error.kind,'NotAFunction')
    assert.equal(command({},[],'foo').result.error.kind,'MissingFunction')
    assert.equal(command(scalar,['length'],'foo').result.error.kind,'NotAFunction')
    for (const [owner,path,kind] of [[{n:1},['n'],'UnsupportedMutation'],
        [scalar,['length'],'PropertyValidation'],[{n:1},['n','x'],'ScalarLookup']]) {
        const r = command(owner,path,'push',[1])
        assert.equal(r.result.error.kind,kind)
        assert.equal(query(r.after).error,r.result.error)
    }
    const hidden = command(view(arr(arr(E,1)),p),[0],'sort',[42],{source:'cmp'}).after
    expectErrors(hidden,'cmp')
    expectErrors(fix(hidden,0),E)
    expectErrors(read(edit(hidden,'assign',F,9),0),E,F,'cmp')
    const distinct = bad('E')
    expectErrors(arr(E,E),E,E)
    expectErrors(arr(E,distinct),E,distinct)
    const v = { n:1 }
    const captures = worlds({K:[0,1,E]},({K}) => {
        const a = call(view(arr(v),p),'slice',0,K)
        const r = command(a,[0],'assign',['n',5],{source:'child'})
        return { a,r, direct:edit(a,'assign',0,9), d:command(a,[0],'delete',['absent']) }
    })
    atOnce(captures,o => o.r.result,'assignment',undefined)
    uncertain(captures,o => get(o.r.after,0))
    uncertain(captures,o => o.r.changed)
    atOnce(captures,o => o.direct !== o.a,'identity',true)
    for (const {controls:{K},result:{a,r,d,direct}} of captures) {
        if (K === 0) {
            assert.equal(r.after.length,0)
            expectErrors(r.after,'child')
            assert.equal(repair(r.after).length,0)
        } else if (K === 1) {
            assert.equal(get(r.after,0,'n'),5)
            assert.equal(get(a,0),v)
            assert.equal(d.after,a)
        } else {
            expectErrors(a,E)
            assert.equal(r.after,a)
            assert.equal(d.after,a)
            assert.equal(get(direct,0),9)
        }
    }
    const selected = worlds({K:[0,1,E]},({K}) => {
        const a = call(view(arr(1),p),'slice',0,K)
        const old = edit(edit(a,'push',v),'fill',v)
        return { old, changed:command(old,[0],'assign',['n',5]), no:command(old,[0],'delete',['absent']) }
    })
    atOnce(selected,({old,changed,no}) => [changed.changed,no.changed,get(changed.after,0,'n'),
        get(old,0,'n'),v.n,changed.publications.length],'held',[true,false,5,1,1,1])
    atOnce(selected,({old,no}) => call(arr(old),'includes',no.after),'identity',true)
    for (const {result:{changed}} of selected) if (changed.after.length > 1) assert.equal(read(changed.after,1),v)
    const other = {n:1}
    const different = worlds({K:[0,1,E]},({K}) => edit(call(view(arr(v),p),'slice',0,K),'push',other))
    uncertain(different,a => get(a,0),Object.is)
    const old = view(arr(v,other),p)
    const failedKey = command(old,[E],'assign',['n',7])
    expectErrors(lookup(failedKey.after),E)
    const skip = command(old,[int(E),'items'],'push',[9])
    assert(skip.veto)
    assert.equal(skip.after.cells,old.cells)
    expectErrors(skip.after,E)
    assert.equal(fix(skip.after).cells,old.cells)
    const denied = command(old,[int(E)],'repair')
    assert.equal(denied.after,old)
    expectErrors(denied.result,E)
    assert.equal(capture(old,[int(E)]).error,E.error)
    expectErrors(old)

    const base = view(arr(),p)
    // D30. Final deletion needs no child. Deeper commands do, and
    // broader authority chooses where a failure to reach it is recorded.
    const root = { a:base, other:7 }
    const absent = command(root,['a'],'delete',[5])
    assert.equal(absent.result,undefined)
    assert.equal(absent.after,root)
    for (const [name,args] of [['delete',['x']],['push',[1]]]) {
        const path = ['a',5]
        const local = command(root,path,name,args)
        const owner = get(local.after,'a')
        assert.equal(owner.length,0)
        assert.equal(get(owner,5),undefined)
        assert.equal(owner.rejects.length,1)
        const [cause] = owner.rejects
        assert.equal(cause.error.kind,'PropertyValidation')
        assert.equal(local.result?.error,name==='delete' ? undefined : cause.error)
        assert.equal(get(local.after,'other'),7)
        assert.deepEqual(nativeExport(fix(local.after,'a')),{ a:[], other:7 })
        for (const scope of [0,1]) {
            const broad = command(root,path,name,args,{scope})
            const failure = get(broad.after,'a')
            assert.equal(failure.error.kind,'PropertyValidation')
            assert.equal(broad.result?.error,name==='delete' ? undefined : failure.error)
            assert.equal(get(broad.after,'other'),scope ? 7 : failure)
            const recovered = fix(broad.after,...path.slice(0,scope))
            assert.equal(get(recovered,'a'),base)
            assert.equal(query(recovered),null)
        }
    }
    const bind = a => () => command(a,[1],'assign',['x',1],{source:'inside'})
    const entered = bind(base)
    expectErrors(base)
    const missed = entered()
    assert.equal(missed.after.length,0)
    assert.equal(edit(missed.after,'delete',1),missed.after)
    expectErrors(missed.after,'inside')
    assert.deepEqual(nativeExport(fix(missed.after)),[])
    const extended = edit(base,'resize',2)
    const broken = bind(extended)().after
    assert(!call(broken,'hasOwnAt',1))
    expectErrors(read(broken,1),'inside')
    assert.equal(fix(broken),broken)
    const restored = fix(broken,1)
    assert.deepEqual(nativeExport(restored),Array(2))
    assert.equal(read(restored,1),undefined)
    const failedWrite = edit(broken,'assign',E,G)
    expectErrors(read(failedWrite,1),E,'inside')
    for (const b of [fix(fix(failedWrite,1)),fix(fix(failedWrite),1)]) {
        expectErrors(read(b,1),E,'inside')
        assert(call(b,'hasOwnAt',1))
        assert.equal(bind(b)().after,b)
    }
    const rows = worlds({K:[0,1]},({K}) => edit(broken,'delete',K))
    atOnce(rows,a => a.length,'bounds',2)
    uncertain(rows,has)
    const clear = worlds({K:[0,1,int(E),'01']},({K}) => edit(extended,'delete',K))
    atOnce(clear,a => a === extended,'identity',true)
    for (const key of [E,filter('string',E)]) {
        const failed = run(extended,'delete',[key])
        assert(failed.changed,'failed name can address a read-only property')
        assert.deepEqual(failed.writes,['rejection'])
        expectErrors(failed.after,E)
        assert.deepEqual(cells(failed.after),cells(extended))
        assert.deepEqual(cells(repair(failed.after)),cells(extended))
    }
    const named = worlds({K:[0,E,'length','push']},({K}) => edit(extended,'delete',K))
    uncertain(named,has)
    uncertain(named,a => a === extended)
    atOnce(named,a => call(a,'push','tail'),'bounds',3)
    atOnce(named,a => call(a,'hasOwnAt',1),'bounds',false)
    const late = worlds({n:[0,7,8,9,E]},({n}) => {
        const sized = edit(base,'resize',n)
        const r = command(sized,[7],'assign',['x',1])
        return { r, corrected:edit(r.after,'assign',7,v) }
    })
    atOnce(late,o => o.r.result,'assignment',undefined)
    uncertain(late,o => read(o.corrected,7))
    const earlier = new Masked({list:extended},W)
    assert.equal(command(earlier,['list',1],'push',[1]).after,earlier)
    assert.equal(restore(capture(earlier,['list'])),W)
}

function authority(p) {
    for (const name of methods) {
        const a = view(arr(2,1),p)
        const mutating = mutators.has(name)
        const v = worlds({K:[0,E,throwing]},({K}) => run(a,name,[K],{bang:!mutating}))
        atOnce(v,r => [r.result.error.kind,r.changed,r.actions.length],'authority',[
            mutating ? 'MutationCalledAsObservation' : 'ObservationCalledAsMutation',!mutating,0])
        for (const {result:{result,after}} of v) {
            assert.equal(result.error.advice,'Call '+name+(mutating ? '!()' : '()'))
            if (mutating) assert.equal(after,a)
            else assert.equal(result.error,after.status.error)
            assert.deepEqual(cells(repair(after)),[2,1])
            assert.equal(a.status,null)
        }
    }
    const root = { child:view(arr(2,1),p), other:7 }
    for (const scope of [0,1]) {
        const failedSort = command(root,['child'],'sort',[throwing],{scope})
        assert.equal(failedSort.actions.length,1)
        const cause = failedSort.result
        assert.equal(get(failedSort.after,'child').error,cause.error)
        const saved = capture(failedSort.after,['child'])
        const accessible = fix(failedSort.after)
        assert.equal(get(accessible,'other'),7)
        assert.equal(get(accessible,'child').error,cause.error)
        if (scope === 0) assert.equal(restore(saved).error,cause.error)
        else assert.deepEqual(cells(restore(saved)),[2,1])
        const recovered = fix(accessible,'child')
        const push = act(recovered,['child'],'push',['tail'])
        assert.deepEqual(cells(get(push,'child')),[2,1,'tail'])
        assert.equal(failedSort.actions.length,1)
        assert.equal(get(root,'other'),7)
        const earlier = command(accessible,['child'],'push',['bad'],{scope:0})
        assert.equal(earlier.after,accessible)
        for (const typed of [false,true]) {
            const live = worlds({K:[0,1,E]},({K}) => command(root,['child'],'splice',
                [typed ? int(K) : K,0,9],{scope}))
            const sibling = o => get(o.after,'other')
            if (typed || scope) atOnce(live,sibling,'authority',7)
            else uncertain(live,sibling)
            const rejected = live[2].result
            assert(rejected.changed)
            const through = fix(rejected.after)
            assert.equal(get(through,'child').policy,p)
            assert.deepEqual(gaps(get(through,'child')),typed ? [] : [0,1,2])
            assert.equal(get(through,'child').rejects.length,Number(typed))
            const write = act(rejected.after,[],'assign',['other',2])
            assert.equal(get(fix(write),'other'),typed || scope ? 2 : 7)
        }
        const payload = act(root,['child'],'push',[E],{scope})
        const popped = command(payload,['child'],'pop',[],{scope})
        assert.equal(get(popped.after,'other'),7)
        assert.equal(popped.result,E)
        const denied = command(root,['child'],'splice',[int(E),0,'skip'],{scope,preflight:W})
        expectErrors(denied.result,W)
        assert.equal(get(fix(fix(denied.after),'child'),'child'),root.child)
        assert(!denied.veto)
    }
    const opaque = command(root,['child'],'foo',[],{bang:true})
    assert(failed(opaque.result))
    expectErrors(query(opaque.after),'foo')
    for (const [name,args,options] of [['at',[0],{}],['push',[7],{bang:false}],['foo',[],{}]]) {
        for (const key of [0,1,int(E)]) {
            const list = view(arr(root.child),p)
            const observed = command(list,[key],name,args,options)
            assert.equal(observed.after,list)
            assert.deepEqual(observed.publications,[])
            if (key===0 && name==='at') assert.equal(observed.result,2)
            else if (key===0) assert.equal(observed.result.error.kind,
                name==='push' ? 'MutationCalledAsObservation' : 'MissingFunction')
            else if (key===1) assert.equal(observed.result.error.kind,'NullLookup')
            else expectErrors(observed.result,E)
        }
    }
    const b = edit(root.child,'assign',10,3)
    const before = new Masked(b,F)
    const denied = command(before,[],'push',[1],{repairFirst:true,preflight:W})
    assert.equal(denied.after,before)
    expectErrors(denied.result,W)
    const success = command(before,[],'push',[1],{repairFirst:true})
    assert.deepEqual(success.publications,['repair','push'])
    assert.deepEqual(nativeExport(success.after),[2,1,1])
    const next = command(before,[],'splice',[int(E),0,1],{repairFirst:true})
    expectErrors(next.after,E)
    expectErrors(query(before),F)
    expectErrors(b,'assign')
}

export function pathChecks() {
    for (const p of views) {
        arrayNames(p)
        indexed(p)
        authority(p)
    }
    return { mismatch:methods.length*views.length, knownNames:names.length, scopes:2 }
}
if (import.meta.main) console.log(pathChecks())
