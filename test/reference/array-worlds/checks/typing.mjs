import assert from 'node:assert/strict'
import { worlds, run, call, edit, view, views, read, nativeExport, query, repair, traversal, ANY, NUMBER,
    STRING, ARRAY, facts, failed, sources, bad, typeOf, filter, checkDefault, operator, extract, agrees,
    sameMembership, leaves } from '../index.mjs'
import { E, F, W, arr, expectErrors, atOnce, uncertain, cells } from './helpers.mjs'

const admitted = a => !traversal(view(a,'complete')).refused
const declared = (rows,get = v => v) => facts(rows.map(r => get(r.result)))
const has = value => Boolean(query(value))

function filters() {
    const reject = Symbol('reject')
    let hooks = 0
    const hostile = { toString() { hooks++ }, [Symbol.toPrimitive]() { hooks++ } }
    // Hand-label raw checks. Expression extraction is a separate boundary.
    const cases = [
        [23,23,23,'23'], ['23',23,reject,'23'], [2.75,2.75,reject,'2.75'],
        ['2.75',2.75,reject,'2.75'], ['2e2',200,reject,'2e2'], ['0x10',16,reject,'0x10'],
        ['',reject,reject,''], ['\t  ',reject,reject,'\t  '], [' 2 ',2,reject,' 2 '],
        ['123abc',reject,reject,'123abc'], ['1_000',reject,reject,'1_000'], ['NaN',reject,reject,'NaN'],
        ['Infinity',Infinity,reject,'Infinity'], [NaN,NaN,reject,'NaN'], [Infinity,Infinity,reject,'Infinity'],
        [-Infinity,-Infinity,reject,'-Infinity'], [false,0,reject,'false'], [true,1,reject,'true'],
        [23n,reject,reject,'23'], [-0,-0,-0,'0'], [Number.MAX_SAFE_INTEGER+1,2**53,reject,'9007199254740992'],
        [Number.MIN_SAFE_INTEGER,Number.MIN_SAFE_INTEGER,Number.MIN_SAFE_INTEGER,'-9007199254740991'],
        ...[{},[23],arr(23),new Error('data'),hostile,() => {},null,undefined,Symbol(),E].map(x =>
            [x,reject,reject,reject])
    ]
    for (const [v,...expected] of cases) for (const [i,name] of ['number','int','string'].entries()) {
        const fallback = [0,1,'fallback'][i]
        const raw = filter(name,v)
        const guaranteed = filter(name,v,fallback)
        const fails = expected[i] === reject
        assert.equal(typeOf(raw),name === 'string' ? STRING : NUMBER)
        assert.equal(guaranteed,fails ? fallback : expected[i])
        if (fails) {
            assert(raw.skip)
            if (v === E) assert.equal(raw.error,E.error)
            else assert.equal(raw.error.kind,'ScalarConversionFailed')
        } else assert.equal(raw,expected[i])
        const expression = extract(v)
        if (failed(expression) && v !== E) {
            const result = filter(name,expression)
            assert.equal(result.error,expression.error)
            assert.equal(result.error.kind,'InvalidExpressionValue')
        }
    }
    assert.equal(hooks,0)
    for (const name of ['number','int','string']) {
        const fallback = name === 'string' ? '' : -1
        const arg = { literal:true,value:fallback }
        assert(checkDefault(name,[]))
        assert(checkDefault(name,[arg]))
        assert(!checkDefault(name,[arg,arg]))
        assert(!checkDefault(name,[{literal:false,value:fallback}]))
        for (const bad of name === 'string' ? [1,undefined] : name === 'int' ? [1.5,2**53,'1'] : ['1',false]) {
            assert(!checkDefault(name,[{literal:true,value:bad}]))
            assert.throws(() => filter(name,fallback,bad),TypeError)
        }
    }
    assert.equal(filter('int',E,0),0)
    const k = filter('number',1.5,0)
    const input = arr('A','B')
    assert.equal(call(input,'at',k),'B')
    assert.equal(call(input,'sliceCount',0,k).length,1)
    const length = run(input,'growBy',[k])
    assert(!length.veto && !length.result.skip)
    assert.equal(length.result.error.kind,'InvalidArrayLength')
    for (const key of [k,filter('int',-1,0)]) {
        const op = run(input,'assign',[key,7])
        assert(!op.veto)
        assert.equal(read(op.after,0).error.kind,'PropertyValidation')
        assert.equal(read(op.after,0).skip,false)
    }
    assert.equal(call(input,'at',filter('int',-1,0)),'B')
    assert.equal(call(input,'setAt',filter('int','23',1),'X').cells[1].data,'X')
    assert.equal(call(arr('A'),'setAt',filter('int','23',1),'X').error.kind,'PropertyValidation')
    return cases.length * 3
}

function operators() {
    const nums = [-Infinity,0,1,Infinity,NaN,E]
    const math = (op,values,convert) => worlds({x:values,y:values},({x,y}) =>
        operator('script',op,convert(x),convert(y)))
    for (const op of ['+','-','*']) {
        const safe = math(op,[Number.MAX_SAFE_INTEGER,-1,1,E],x => filter('int',x,0))
        assert(declared(safe).guaranteed)
        const arithmetic = math(op,nums,x => filter('number',x,0))
        assert(!declared(arithmetic).expected)
        assert.deepEqual(declared(arithmetic).domains,[NUMBER])
    }
    for (const [x,op,y] of [[Infinity,'+',-Infinity],[Infinity,'-',Infinity],[0,'*',Infinity],[NaN,'+',1]]) {
        const z = operator('script',op,filter('number',x,0),filter('number',y,1))
        assert.equal(z.error.kind,'NaNResult')
        assert(!z.skip)
    }
    const a = worlds({x:nums},({x}) => operator('script','+',filter('int',x),1))
    assert(declared(a).expected && !declared(a).guaranteed)
    const huge = operator('script','+',Number.MAX_SAFE_INTEGER,1)
    assert.equal(huge,2**53)
    assert.equal(filter('int',huge,1),1)
    assert.equal(operator('script','+',1,'b').error.kind,'IncompatibleOperands')
    assert.equal(operator('template','+',1,'b'),'1b')
    for (const lang of ['script','template']) {
        assert.equal(operator(lang,'~',1,'b'),'1b')
        const rows = worlds({P:[2,'str']},({P}) => operator(lang,'+',filter('number',E),P))
        atOnce(rows,r => r.error,'type',E.error)
        uncertain(rows,r => call(arr('s'),'includes',r))
        assert.equal(call(arr('s'),'includes',rows[0].result),false)
        expectErrors(call(arr('s'),'includes',rows[1].result),E)
        assert.equal(rows[1].result.domain,lang === 'template' ? STRING : ANY)
        const mix = operator(lang,'+',filter('int',E),F)
        assert.equal(mix.skip,false, 'mixed uses cannot authorize skipping')
        expectErrors(mix,E,F)
        assert.equal(operator(lang,'+',filter('int',E),filter('int',F)).skip,true)
    }
    const choices = worlds({P:['ok',F]},({P}) => call(arr(E,P),'join',','))
    atOnce(choices,j => filter('string',j,'fallback'),'type','fallback')
    atOnce(choices,j => run(arr(1),'splice',[filter('string',j),0,'X']).veto,'type',true)
    uncertain(choices,j => sources(j))
    const deep = worlds({P:['ok',F]},({P}) => call(arr({x:E},P),'join',','))
    uncertain(deep,j => filter('string',j,'fallback'))
    const text = worlds({P:['a',F]},({P}) => call(arr(P),'join',','))
    atOnce(text,j => filter('int',j,1),'type',1)
    uncertain(text,j => sources(filter('int',j)))
    uncertain(worlds({P:[1,1.5]},({P}) => filter('int',P,0)),r => r)
}

function oneError(policy) {
    const a = view(arr('A','B'),policy)
    const uses = view(arr(E,filter('int',E),filter('int',E,1)),policy)
    assert(uses.cells.every(c => c.present))
    expectErrors(uses,E)
    const copy = call(uses,'slice')
    const after = edit(uses,'fill',0)
    expectErrors(after)
    for (const old of [copy,uses]) for (const order of [[0,1,2],[2,1,0]]) {
        for (const i of order) {
            const x = read(old,i)
            if (i < 2) {
                assert.equal(x.error,E.error)
                assert.equal(x.skip,i === 1)
            } else assert.equal(x,1)
            const op = run(a,'assign',[x,'X'])
            assert.equal(op.result,undefined)
            assert.equal(op.veto,i === 1)
            assert(op.changed)
            const expected = [['<E>','<E>'],['A','B'],['A','X']][i]
            assert.deepEqual(cells(op.after),expected)
            assert.deepEqual(cells(repair(op.after)),expected)
            assert.equal(op.after.rejects.length,Number(i !== 2))
            if (i < 2) expectErrors(op.after,E)
            else expectErrors(op.after)
        }
    }
    const x = filter('int',E)
    const stored = run(a,'push',[x])
    assert.equal(stored.result,3)
    const removed = run(stored.after,'pop')
    assert(removed.changed && !removed.veto)
    assert.equal(removed.result,x)
    expectErrors(removed.after)
    assert(run(a,'splice',[removed.result,0,'X']).veto)
    const y = call(a,'at',x)
    assert(y.skip && y.domain === ANY)
    assert.equal(y.error,E.error)
    for (const [name,args,i] of [['fill',[x],0],['setAt',[0,x],0],['assign',[0,x],0],
        ['unshift',[x],0],['splice',[1,0,x],1],['with',[0,x],0]]) {
        const out = run(a,name,args)
        const owner = name === 'with' ? out.result : out.after
        assert(!failed(out.result) && !out.veto)
        assert.equal(read(owner,i),x)
        assert.equal(read(repair(owner),i),x)
        expectErrors(nativeExport(owner),E)
    }
}

function selecting(policy) {
    const a = view(arr('A'),policy)
    const start = value => run(a,'splice',[value,0,'X'])
    const x = filter('number',E)
    const rows = worlds({ L:[0,2,F] },({L}) => {
        const b = edit(arr(x,E),'copyWithin',0,1,filter('number',L,0))
        const held = read(call(b,'slice'),0)
        const q = call(arr(7),'indexOf',held)
        const op = start(held)
        return {b,held,q,op,byQ:start(q),expanded:call(arr(),'concat',held)}
    })
    for (const path of ['held','q']) {
        const evidence = declared(rows,r => r[path])
        assert(evidence.certain && !evidence.common, 'different permissions prevent agreement')
        assert.equal(evidence.permission,undefined)
        assert.equal(evidence.representative,E.error)
        assert.equal(evidence.scalar,path === 'q')
        uncertain(rows,r => start(r[path]).veto)
    }
    atOnce(rows,r => call(arr('text'),'includes',r.q),'type',false)
    atOnce(rows,r => call(arr(),'concat',r.q).length,'type',1)
    atOnce(rows,r => query(r.b).error,'error',E.error)
    atOnce(rows,r => [r.op.changed,read(r.op.after,0),read(r.byQ.after,0)],'assignment',[true,'A','A'])
    uncertain(rows,r => admitted(r.expanded))
    uncertain(rows,r => admitted(r.op.after))
    uncertain(rows,r => cells(repair(r.op.after)))
    for (const {controls:{L},result:{b,held,op,expanded,byQ}} of rows) {
        const skip = L !== 2
        expectErrors(op.result,E)
        assert.equal(op.veto,skip)
        assert.equal(byQ.veto,skip)
        assert.equal(has(call(op.after,'slice')),!skip)
        assert.deepEqual(cells(repair(op.after)),skip ? ['A'] : ['<E>','A'])
        assert.equal(admitted(expanded),skip)
        assert.equal(!!traversal(view(expanded,'prefix')).items[0].cell,skip)
        assert(admitted(call(arr(),'concat',arr(held))))
        assert.equal(held,read(b,0))
        assert.equal(held.error,E.error)
    }
    const missing = call(a,'with',filter('int',E),'X')
    assert.equal(missing.domain,ARRAY)
    for (const v of [filter('string',E),missing]) {
        const selected = worlds({K:[0,1,W]},({K}) => {
            const i = filter('int',K,0)
            const b = edit(arr(x),'splice',i,0,v)
            return read(b,0)
        })
        const facts = declared(selected)
        assert.equal(facts.permission,true)
        assert.equal(facts.representative,E.error)
        atOnce(selected,z => call(arr(),'concat',z).length,'expansion',1)
        if (v !== missing) {
            for (const compare of [z => call(arr(true),'includes',z),z => call(arr(z),'includes',true)]) {
                atOnce(selected,compare,'type',false)
            }
            atOnce(selected,z => admitted(call(arr(),'concat',z)),'type',true)
            atOnce(selected,z => call(arr(z),'flat',1).length,'type',1)
            uncertain(selected,z => call(arr('text'),'includes',z))
        } else {
            uncertain(selected,z => admitted(call(arr(),'concat',z)))
            uncertain(selected,z => admitted(call(arr(z),'flat',1)))
            atOnce(selected,z => admitted(call(arr(z),'flat',0)),'role',true)
        }
        atOnce(selected,z => run(a,'concat',[z],{limit:1}).result.error.kind,'capacity','ArrayCapacityExceeded')
    }
}

function agreement() {
    const held = (x,y,w=W) => worlds({K:[0,1,w]},({K}) => {
        const a = edit(call(arr(1),'slice',0,K),'push',x,y)
        const r = read(a,1)
        const c = call(a,'slice',1,2)
        const back = call(call(a,'toReversed'),'at',-2)
        const b = run(arr('B'),'splice',[r,0,'Y'])
        return {a, r, c, back, b}
    })
    const x = filter('int',E)
    for (const w of [E,W]) for (const y of [x,E,filter('string',E)]) {
        const rows = held(x,y,w)
        assert.equal(declared(rows,r => r.r).common,x === y)
        atOnce(rows,r => admitted(r.c),'role',true)
        atOnce(rows,r => r.back === read(r.c,0) && r.back === r.r,'use',true)
        atOnce(rows,r => r.r.error,'error',E.error)
        if (y === x) {
            atOnce(rows,r => call(arr('text'),'includes',r.r),'use',false)
            atOnce(rows,r => nativeExport(call(r.b.after,'slice')),'use',['B'])
        } else {
            uncertain(rows,r => call(arr('text'),'includes',r.r))
            if (y === E) uncertain(rows,r => cells(repair(r.b.after)))
            else atOnce(rows,r => r.b.veto,'type',true)
        }
        expectErrors(rows[2].result.a,w,E)
    }
    const pending = worlds({K:[0,1,W],Q:[1,2,E]},({K,Q}) => {
        const x = filter('int',Q)
        return read(edit(call(arr(1),'slice',0,K),'push',x,x),1)
    })
    atOnce(pending,r => call(arr('text'),'includes',r),'type',false)
    uncertain(pending,has)
    atOnce(pending,r => has(filter('int',r,0)),'type',false)
    const cause = new Error('one native cause')
    for (const first of ['A','B']) {
        const left = bad('A','ChainValueFailed',cause)
        const right = bad(first,'ChainValueFailed',cause)
        const x = filter('int',left)
        const y = filter('int',call(arr(left,right),'join',','))
        assert.deepEqual(y.origins,[left.error,right.error])
        assert.equal(leaves(y.error).length,first === 'A' ? 1 : 2)
        if (first === 'A') assert.equal(y.error,left.error)
        const rows = held(x,y)
        assert(!declared(rows,r => r.r).common, 'shared reports preserve distinct origins')
        atOnce(rows,r => call(arr('text'),'includes',r.r),'type',false)
        atOnce(rows,r => r.b.veto,'type',true)
        if (first === 'B') uncertain(rows,r => sources(r.r))
        const same = filter('int',call(arr(left,left),'join',','))
        assert(agrees(same,x), 'equivalent repeated failures agree')
        assert(declared(held(same,x),r => r.r).common)
        const reversed = filter('int',call(arr(right,left),'join',','))
        assert(sameMembership(leaves(reversed.error),leaves(y.error)))
        if (first === 'A') {
            assert.equal(reversed.error,right.error)
            assert(!agrees(reversed,y))
            const routed = held(y,reversed)
            uncertain(routed,r => r.r.error,Object.is)
            for (const {result,controls:{K}} of routed) {
                const expected = K === 0 ? right.error : left.error
                for (const value of [result.r,read(result.c,0),result.back]) assert.equal(value.error,expected)
            }
        }
    }
}

function rawCauses() {
    // A missing cause is different from a present undefined. Map equality
    // belongs to the cause alone. Source contexts use Object.is.
    const shared = new Error('one cause')
    const kind = 'OperationInputFailed'
    const pairs = [
        [bad('a',kind,undefined),bad('a',kind,undefined),1],
        [bad('a',kind,undefined),bad('a',kind),2],
        [bad('a',kind),bad('a',kind),2],
        [bad('a',kind,null),bad('a',kind,false),2],
        [bad('a',kind,0),bad('a',kind,-0),1],
        [bad('a',kind,NaN),bad('a',kind,NaN),1],
        [bad(-0,kind,shared),bad(0,kind,shared),2],
        [bad(NaN,kind,shared),bad(NaN,kind,shared),1],
        [bad('a',kind,shared),bad('a','InvocationFailed',shared),2],
        [bad('a',kind,{}),bad('a',kind,{}),2]
    ]
    for (const [left,right,size] of pairs) for (const [x,y] of [[left,right],[right,left]]) {
        const a = arr(x,y,x)
        const joined = call(a,'join',',')
        assert.deepEqual(joined.origins,[x.error,y.error])
        for (const use of [joined,query(a),nativeExport(a)]) {
            if (size === 1) assert.equal(use.error,x.error)
            else {
                assert.equal(use.error.errors.length,2)
                assert(use.error.errors.includes(x.error) && use.error.errors.includes(y.error))
            }
        }
    }
    return pairs.length*2
}

export function typingChecks() {
    const converted = filters()
    operators()
    for (const p of views) {
        oneError(p)
        selecting(p)
    }
    agreement()
    return { converted, origins:2, causeOrders:rawCauses(), operators:['template','script'], uses:3 }
}
if (import.meta.main) console.log(typingChecks())
