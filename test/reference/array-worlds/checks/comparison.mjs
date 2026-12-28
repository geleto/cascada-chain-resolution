import assert from 'node:assert/strict'
import { worlds, view, views, literal, edit, run, call, filter, failed, facts, read, query, traversal,
    loopLength, nativeExport, repair, Cursor, NUMBER, BOOLEAN, version } from '../index.mjs'
import { arr, specimen, E, F, W, atOnce, uncertain, expectErrors, sequence, cells } from './helpers.mjs'

const names = ['includes','indexOf','lastIndexOf','lastOffsetOf']
const test = (a,v) => names.map(name => call(a,name,v))
const miss = [false,-1,-1,-1]
const admitted = a => !traversal(view(a,'complete')).refused
const has = a => !!query(a)

function repeat(p) {
    const x = filter('int',E)
    const source = worlds({K:[0,1,W]},({K}) => call(view(arr(1),p),'slice',0,K))
    const sample = (a,value = x) => edit(edit(a,'push',0),'fill',value)
    for (const [j,name] of names.entries()) {
        const compare = a => call(a,name,42)
        const v = atOnce(source,b => compare(sample(b)),'use',compare(arr(x))).value
        assert.equal(v.domain,j ? NUMBER : BOOLEAN)
        assert.equal(v.error,E.error)
        assert(v.skip)
        atOnce(source,b => call(sample(b),name,'text'),'type',miss[j])
        uncertain(source,b => compare(edit(b,'fill',x)))
        if (j === 2) uncertain(source,b => compare(sample(b,42)))
        else atOnce(source,b => compare(sample(b,42)),'member',j ? 0 : true)
        atOnce(source,b => call(sample(b,NaN),name,NaN),'member',j ? -1 : true)
    }
    const p0 = worlds({K:[7,'s',E]},({K}) => K)
    for (const ty of ['number','string']) {
        const other = ty === 'number' ? 'text' : 42
        atOnce(p0,k => test(arr(other),filter(ty,k)),'type',miss)
        atOnce(p0,k => test(arr(filter(ty,k)),other),'type',miss)
        uncertain(p0,k => has(arr(filter(ty,k))))
        const failure = filter(ty,E)
        const match = ty === 'number' ? 1.5 : 's'
        for (const r of [...test(arr(failure),match), ...test(arr(match),failure)]) {
            assert.equal(r.error,E.error)
            assert(r.skip)
        }
    }
    const pushes = p0.map(row => ({...row,result:edit(view(arr('A'),p),'push',filter('string',row.result))}))
    atOnce(pushes,b => call(b,'includes',42),'type',false)
    atOnce(pushes,b => call(b,'includes','A'),'member',true)
    uncertain(pushes,b => call(b,'includes','hello'))
    uncertain(pushes,has)
    atOnce(p0,k => has(arr(filter('string',k,''))),'type',false)
    atOnce(p0,k => call(arr(filter('string',k),7),'indexOf',7),'type',1)
    uncertain(p0,k => call(arr(filter('string',k),'X'),'indexOf','X'))
    for (const method of ['indexOf','includes','join']) {
        const choices = p0.map(({id,controls,result:k}) => ({id,controls,result:method === 'join'
            ? call(arr(k),'join',',') : call(arr(7),method,k)}))
        const needle = method === 'join' ? 42 : 's'
        atOnce(choices,value => test(arr(value),needle),'type',miss)
        atOnce(choices,value => test(arr(needle),value),'type',miss)
        atOnce(choices,value => admitted(call(arr(),'concat',value)),'expansion',true)
        const outcome = choices.at(-1).result
        assert(failed(outcome) && !outcome.skip)
        const compatible = method === 'indexOf' ? 1 : method === 'join' ? 's' : true
        for (const value of [...test(arr(outcome),compatible),...test(arr(compatible),outcome)]) {
            expectErrors(value,E)
            assert(!value.skip)
        }
    }
    const num = filter('int',E), ordinary = call(arr(7),'indexOf',F)
    for (const [v,w] of [[num,ordinary],[ordinary,num]]) {
        const combined = test(arr(v),w)
        for (const r of combined) {
            assert(!r.skip)
            expectErrors(r,E,F)
        }
    }
    const one = call(arr(7),'indexOf',E)
    for (const op of [one,filter('int',one)]) {
        const b = run(arr('B'),'splice',[op,0,'X'])
        assert.equal(b.veto,op !== one)
    }
    const e = new Error('ordinary payload')
    assert.equal(call(arr(e),'includes',e),true)
    assert.equal(call(arr(e),'includes','Alice'),false)
    expectErrors(call(arr(E),'includes','Alice'),E)
    expectErrors(call(arr(E,'Alice'),'indexOf','Alice'),E)
    assert.equal(call(arr(E,'Alice'),'lastIndexOf','Alice'),1)
    assert.equal(call(arr(E,'Alice'),'includes','Alice'),true)
    const xcopy = call(arr(1),'with',filter('int',E),0)
    const marker = call(arr(),'concat',xcopy)
    assert(!admitted(marker))
    expectErrors(call(marker,'includes','X'),E)
    const opaque = version(arr(x),{cells:[{...arr(x).cells[0],flag:F}]})
    expectErrors(call(opaque,'includes','X'),F)
    for (const item of [F,filter('int',F)]) {
        const text = call(arr(num,item),'join')
        assert.equal(text.skip,item !== F)
        assert.equal(call(arr(42),'includes',text),false)
        expectErrors(call(arr('match'),'indexOf',text),E,F)
    }
}

function candidates(p) {
    const rows = worlds({K:[0,1,2,-1,E]},({K}) => K)
    const clean = view(arr('A','B'),p)
    const before = view(arr('A','X','B'),p)
    const copy = k => run(before,'copyWithin',[0,1,filter('number',k)])
    atOnce(rows,k => call(copy(k).after,'includes','X'),'copy',true)
    uncertain(rows,k => call(copy(k).after,'indexOf','X'))
    uncertain(rows,k => failed(copy(k).result))
    expectErrors(call(edit(before,'copyWithin',0,1,E),'includes','X'),E)
    for (const def of [false,true]) {
        const key = k => def ? filter('int',k,0) : filter('int',k)
        const start = k => run(clean,'splice',[key(k),0,'X'])
        const a = k => start(k).after
        const fixed = k => edit(clean,'splice',1,key(k),'X')
        atOnce(rows,k => [loopLength(a(k)),start(k).changed,call(a(k),'includes','A')],'count',[3,true,true])
        atOnce(rows,k => call(arr('text'),'includes',a(k).length),'type',false)
        atOnce(rows,k => read(fixed(k),0),'held','A')
        uncertain(rows,k => call(a(k),'indexOf','X'))
        if (def) {
            atOnce(rows,k => [a(k).length,call(a(k),'includes','X'),read(fixed(k),1)],'type',[3,true,'X'])
            atOnce(rows,k => nativeExport(start(k).result),'type',[])
            assert.deepEqual(cells(a(E)),['X','A','B'])
        } else {
            for (const fn of [k => a(k).length,k => call(a(k),'includes','X'),k => read(fixed(k),1),
                k => failed(start(k).result), k => loopLength(edit(clean,'splice',key(k),0,'X','Y')),
                k => loopLength(edit(edit(clean,'assign',2,0),'splice',key(k),0,'X'))]) uncertain(rows,fn)
            assert.deepEqual(sequence(a(E)),['A','B','<E>'])
        }
        atOnce(rows,k => edit(clean,'assign',key(k),9) !== clean,'identity',true)
        uncertain(rows,k => edit(clean,'delete',key(k)) !== clean)
        atOnce(rows,k => {
            const r = run(clean,'splice',[key(k),0])
            return [r.changed,nativeExport(r.result)]
        },'identity',[true,[]])
        atOnce(rows,k => nativeExport(edit(clean,'splice',2,key(k),'X')),'relevance',['A','B','X'])
    }
    const empty = view(arr(),p)
    const source = view(arr('A'),p)
    for (const how of ['expected','default','bare']) {
        const key = k => how === 'expected' ? filter('int',k) : how === 'default' ? filter('int',k,0) : k
        const b = k => call(source,'with',key(k),'X')
        const s = k => call(source,'slice',0,key(k))
        const o = k => call(empty,'with',key(k),F)
        const look = k => failed(b(k)) ? b(k) : b(k).length
        const check = k => failed(b(k)) ? b(k) : has(call(b(k),'slice',0,0))
        const point = k => read(s(k),1)
        if (how === 'expected') {
            for (const fn of [look,check,point,k => admitted(b(k)),k => failed(o(k))]) uncertain(rows,fn)
            assert.equal(new Cursor(rows.map(r => b(r.result))).request(),null)
        } else {
            atOnce(rows,look,'bounds',1)
            atOnce(rows,check,'bounds',false)
            atOnce(rows,point,'bounds',undefined)
            atOnce(rows,k => failed(o(k)),'type',false)
        }
        atOnce(rows,k => has(o(k)),'assignment',true)
        if (how === 'default') assert.equal(facts(rows.map(r => key(r.result))).guaranteed,true)
    }
    const pair = worlds({K:[0,1,E],J:[0,1,W]},({K,J}) => [call(arr(0),'slice',0,K),call(arr(1),'slice',0,J)])
    for (const order of [['L','X'],['X','L']]) {
        const made = ([l,r]) => call(l,'concat',arr(...order),call(r,'slice',0))
        for (const observation of [a => call(a,'includes','X',1), a => call(call(a,'slice',1),'includes','X')]) {
            if (order[1] === 'X') atOnce(pair,r => observation(made(r)),'member',true)
            else uncertain(pair,r => observation(made(r)))
        }
    }
}

function contributions(p) {
    const subjects = worlds({K:[2,7,'a',E]},({K}) => K)
    for (const expression of [k => filter('number',k),k => filter('string',k),k => call(arr(7),'indexOf',k),
        k => call(arr(42),'includes',k),k => call(arr(42),'includes',filter('int',k))]) {
        const part = subjects.map(r => ({...r,result:expression(r.result)}))
        for (const make of [x => call(view(arr(),p),'concat',x), x => call(view(arr(),p),'concat',arr(x)),
            x => call(view(arr(x),p),'flat',1), x => call(view(arr(x),p),'flat',filter('int',W))]) {
            atOnce(part,x => [make(x).length,admitted(make(x)),call(make(x),'hasOwnAt',0)],'expansion',[1,true,true])
            atOnce(part,x => read(make(x),0) === x,'use',true)
            uncertain(part,x => has(make(x)))
            const failedValue = make(part.at(-1).result)
            expectErrors(nativeExport(failedValue),E)
            assert.equal(repair(failedValue),failedValue)
            expectErrors(edit(failedValue,'assign',0,42))
            const binding = new Cursor(part.map(r => view(make(r.result),'complete'))).grant(0,1).request()
            assert(binding.byWorld)
        }
    }
    const { u } = specimen()
    const gapsOnly = worlds({K:[0,1,E],P:['A','B',F]},({K,P}) => call(u,'includes',P,K))
    uncertain(gapsOnly,v => v)
    for (const name of names.slice(0,3)) {
        const tail = call(arr('A'),'concat',u)
        atOnce(subjects,v => call(tail,name,v,F).error,'relevance',F.error)
        atOnce(subjects,v => call(u,name,v).error,'relevance',E.error)
        assert.equal(call(literal([]),name,F,E),name === 'includes' ? false : -1)
    }
}

export function comparisonChecks() {
    for (const p of views) {
        repeat(p)
        candidates(p)
        contributions(p)
    }
    return { searches:names.length, views:views.length, expressions:5 }
}
if (import.meta.main) console.log(comparisonChecks())
