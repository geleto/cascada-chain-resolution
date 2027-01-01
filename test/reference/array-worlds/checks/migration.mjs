// Target programs for claims split during migration. The old tests and their
// kernel-only assertions stay runnable, with their original API, until cutover.
import assert from 'node:assert/strict'
import { command, capture, call, edit, literal, run, view, views, nativeExport, dataArray,
    read, query, bad, failed, repair, version, traversal, Cursor, worlds, replay, REQUIRED,
    UNSAFE, Site } from '../index.mjs'
import { E, F, arr, expectErrors, atOnce, uncertain } from './helpers.mjs'

const get = (v,...path) => capture(v,path,false)
const resize = (a,n) => issue(a,[],'resize',[n])

function issue(root,path,name,args,options) {
    const out = command(root,path,name,args,options)
    if (name === 'resize') {
        if (!failed(out.result)) assert.equal(out.result,get(out.after,...path))
        else expectErrors(query(out.after),out.result)
    } else assert.equal(out.result,undefined)
    return out.after
}

function records() {
    // Refused storage is a boundary fact. No actual Proxy or managed write here.
    const rejected = bad('rhs','AssignmentValueFailed',new Error('rhs'))
    const storage = bad('storage','PropertyMutationFailed',new Error('refused'))
    const then = () => {}
    let checkpoints = 0
    for (const before of [{}, {then:undefined}, {then:1}]) {
        const cases = worlds({V:[then,rejected,3]}, ({V}) => {
            const out = command(before,[],'assign',['then',V],{source:'install'})
            const fixed = command(out.after,['then'],'repair')
            return { out, fixed }
        })
        for (const {answers,settled,selected} of replay(cases,{
            receipt:[r => r.out.result,'assignment'],
            changed:[r => r.out.after !== before,'identity'],
            read:[r => get(r.out.after,'then'),'held'],
            repaired:[r => get(r.fixed.after,'then'),'held']
        })) {
            checkpoints++
            assert.equal(answers.receipt.timing,REQUIRED)
            assert.equal(answers.receipt.value,undefined)
            assert.equal(answers.changed.value,true)
            assert.equal(answers.read.timing,settled ? REQUIRED : UNSAFE)
            assert.equal(answers.repaired.timing,settled ? REQUIRED : UNSAFE)
            if (!settled) continue
            const {out,fixed} = selected.result
            assert.equal(fixed.result,undefined)
            if (selected.controls.V === then) {
                const cause = get(out.after,'then')
                assert.equal(cause.error.source,'install')
                assert.equal(cause.error.kind,'PropertyValidation')
                expectErrors(nativeExport(out.after),cause)
                assert.deepEqual(nativeExport(fixed.after),before)
                assert.equal(Object.hasOwn(fixed.after,'then'),Object.hasOwn(before,'then'))
                assert(!call(arr(before,out.after),'includes',fixed.after))
                assert.equal(get(out.after,'then').error,cause.error)
                const denied = command(out.after,['then'],'repair',[],{preflight:F})
                assert.equal(denied.after,out.after)
                expectErrors(denied.result,F)
            } else {
                assert.equal(get(out.after,'then'),selected.controls.V)
                assert.equal(fixed.after,out.after)
                if (selected.controls.V === rejected) expectErrors(nativeExport(fixed.after),rejected)
            }
        }
    }
    const original = {k:1}
    for (const name of ['assign','delete']) {
        const cases = worlds({K:['k','absent',E,{}]},({K}) =>
            command(original,[],name,[K,1],{refusal:storage}))
        for (const {answers,settled,selected} of replay(cases,{
            receipt:[o => o.result,'assignment'],
            member:[o => get(o.after,'k'),'held']
        })) {
            checkpoints++
            assert.equal(answers.receipt.timing,REQUIRED)
            assert.equal(answers.receipt.value,undefined)
            assert.equal(answers.member.timing,settled ? REQUIRED : UNSAFE)
            if (!settled) continue
            const {after} = selected.result, {K} = selected.controls
            if (typeof K === 'string') {
                if (K === 'absent' && name === 'delete') assert.equal(after,original)
                else {
                    expectErrors(get(after,K),storage)
                    assert.notEqual(after,original)
                    assert.deepEqual(issue(after,[K],'repair'),original)
                }
            } else {
                if (K === E) expectErrors(get(after),E)
                else assert.equal(get(after).error.kind,'InvalidPathSegment')
                assert.equal(issue(after,[],'repair'),original)
            }
        }
        const broad = issue({r:original},['r'],name,['k',1],{scope:0,refusal:storage})
        expectErrors(get(broad),storage)
        assert.equal(get(issue(broad,[],'repair'),'r'),original)
        for (const value of [null,undefined,1,E]) {
            const broken = issue({k:value},['k'],name,['x',7])
            if (value === E) expectErrors(get(broken,'k'),E)
            else assert.equal(get(broken,'k').error.kind,value == null ? 'NullLookup' : 'ScalarLookup')
            assert.equal(get(issue(broken,['k'],'repair'),'k'),value)
        }
    }
    const nested = [,original]
    nested[2] = nested
    const saved = issue(original,[],'assign',['__proto__',nested])
    const out = nativeExport(saved)
    assert.equal(Object.getPrototypeOf(out),Object.prototype)
    assert(Object.hasOwn(out,'__proto__'))
    assert(Array.isArray(out.__proto__))
    assert(!Object.hasOwn(out.__proto__,0))
    assert.equal(out.__proto__[2],out.__proto__)
    assert.deepEqual(issue(saved,[],'delete',['__proto__']),original)
    return checkpoints
}

function keys(p) {
    for (const key of [0,-0,'0',2,'2']) {
        const a = view(arr(),p)
        const rejected = issue(a,[],'assign',[key,1])
        assert.equal(rejected.length,0)
        expectErrors(rejected,'assign')
        assert.equal(issue(a,[],'delete',[key]),a)
        const accepted = issue(resize(a,Number(key)+1),[],'assign',[key,1])
        assert.equal(read(accepted,Number(key)),1)
        assert.equal(get(accepted,'length'),Number(key)+1)
        assert.deepEqual(nativeExport(issue(accepted,[],'delete',[key])),Array(accepted.length))
    }
    for (const key of ['01','1.0','1e0','-0','4294967295','name']) {
        const physical = [1,,3]
        physical[key] = 'outside'
        const a = view(literal(physical),p)
        assert.equal(get(a,key),undefined)
        for (const op of ['assign','delete']) {
            const out = issue(a,[],op,[key,4])
            assert.equal(out.length,3)
            assert.equal(out.rejects.length,Number(op === 'assign'))
            assert.equal(out.cells,a.cells)
            if (op === 'assign') assert.equal(query(out).error.kind,'PropertyValidation')
            else assert.equal(out,a)
            assert.equal(physical[key],'outside')
            const empty = view(arr(),p)
            const none = issue(empty,[],op,[key,4])
            assert.equal(none.length,0)
            assert.equal(none.rejects.length,Number(op === 'assign'))
            assert.equal(none === empty,op === 'delete')
        }
    }
    const start = { item:view(literal([1,,3]),p) }
    const first = new Site('first'), second = new Site('second')
    const choices = worlds({A:['length',0,E],B:['length',1,F]}, ({A,B}) => {
        const firstWrite = command(start,['item'],'assign',[A,0],{site:first})
        const lastWrite = command(firstWrite.after,['item'],'assign',[B,4],{site:second})
        return { firstWrite,lastWrite,fixed:issue(lastWrite.after,['item'],'repair').item }
    })
    let phases = 0
    for (const {answers,settled,selected} of replay(choices,{
        receipts:[r => [r.firstWrite.result,r.lastWrite.result],'assignment'],
        length:[r => r.fixed.length,'assignment'],
        old:[() => nativeExport(start.item),'held'],
        output:[r => read(r.fixed,1),'held']
    })) {
        phases++
        assert.equal(answers.receipts.timing,REQUIRED)
        assert.deepEqual(answers.receipts.value,[undefined,undefined])
        assert.equal(answers.length.value,3)
        assert.deepEqual(answers.old.value,[1,,3])
        if (!settled) continue
        const {A,B} = selected.controls, {lastWrite,fixed} = selected.result
        assert.equal(fixed.rejects.length,0)
        if (A === 'length' && B === 'length') {
            assert.equal(lastWrite.after.item.rejects.length,2)
            assert.deepEqual(nativeExport(fixed),[1,,3])
        }
        if (B === 1) assert.equal(read(fixed,1),4)
    }
    for (const spelling of ['dot','literal']) {
        const opts = {source:spelling}
        const empty = issue(start,['item'],'resize',[0],opts)
        const grown = issue(empty,['item'],'resize',[4],opts)
        assert.deepEqual(nativeExport(grown.item),Array(4))
        for (const {item} of [empty,start,grown]) {
            const removed = issue({item},['item'],'delete',['length'],opts)
            assert.equal(get(removed,'item','length'),item.length)
            assert.equal(removed.item.cells,item.cells)
            assert.equal(query(removed).error.kind,'PropertyValidation')
            assert.equal(query(removed).error.source,spelling)
            assert.deepEqual(nativeExport(repair(removed.item)),nativeExport(item))
            const invalid = issue({item},['item'],'resize',[-1],opts)
            assert.equal(get(invalid,'item','length'),item.length)
            assert.equal(query(invalid).error.kind,'InvalidArrayLength')
            assert.equal(query(invalid).error.source,spelling)
            assert.equal(invalid.item.tokens.length,item.length === 0 ? 1 : 0)
        }
    }
    assert.equal(get(start,'item','length','x').error.kind,'ScalarLookup')
    return phases
}

function paths(p) {
    for (const inBounds of [false,true]) {
        const a = view(arr(1),p)
        const root = {list:inBounds ? resize(a,5) : a,other:2}
        const implicit = issue(root,['list',4],'assign',['missing',3],{source:'broken'})
        assert.equal(get(implicit,'other'),2)
        assert.equal(get(implicit,'list',0),1)
        assert.equal(get(implicit,'list','length'),inBounds ? 5 : 1)
        assert(!call(implicit.list,'hasOwnAt',4))
        expectErrors(implicit.list,'broken')
        const whole = issue(implicit,['list'],'repair')
        const exact = issue(implicit,['list',4],'repair')
        if (inBounds) {
            assert.equal(whole,implicit)
            expectErrors(get(whole,'list',4),'broken')
            assert.deepEqual(nativeExport(exact),nativeExport(root))
            assert(!call(exact.list,'hasOwnAt',4))
        } else {
            assert.equal(exact,implicit)
            assert.equal(get(exact,'list',4),undefined)
            assert.deepEqual(nativeExport(whole),nativeExport(root))
            const attempt = command(implicit,['list',4,'x'],'repair')
            assert.equal(attempt.after,implicit)
            assert.equal(attempt.result.error.kind,'NullLookup')
        }
        for (const scope of [0,1]) {
            const broad = issue(root,['list',4],'assign',['missing',3],{scope,source:'broken'})
            const path = scope ? ['list'] : []
            expectErrors(get(broad,...path),'broken')
            if (scope) assert.equal(get(broad,'other'),2)
            else expectErrors(get(broad,'other'),'broken')
            const restored = issue(broad,path,'repair')
            assert.equal(restored.list,root.list)
            assert.deepEqual(nativeExport(restored),nativeExport(root))
        }
    }
    const a = view(arr(1),p)
    const rhs = bad('assigned','AssignmentValueFailed',new Error('input'))
    const rows = worlds({P:[rhs,6]}, ({P}) => {
        const hit = issue(resize(a,6),[],'assign',[5,P])
        const more = issue(resize(hit,7),[],'assign',[6,7])
        const cleared = issue(more,[],'delete',[5])
        return { hit,more,cleared,miss:issue(a,[],'assign',[5,P]) }
    })
    atOnce(rows,r => [r.hit.length,r.more.length,read(r.more,6),r.cleared.length,r.miss.length],
        'assignment',[6,7,7,7,1])
    atOnce(rows,r => nativeExport(r.cleared),'relevance',[1,,,,,,7])
    atOnce(rows,r => query(r.miss).error.kind,'assignment','PropertyValidation')
    uncertain(rows,r => read(r.hit,5))
    expectErrors(read(rows[0].result.more,5),rhs)
    expectErrors(rows[0].result.miss,'assign')
}

// Run each small backing example twice. Extending an already rejected Array
// cannot retroactively install the value discarded on the first attempt.
function growth(a,key,value,expected) {
    const n = expected.length
    const base = dataArray(a)
    const held = call(a,'slice')
    const miss = issue(a,[],'assign',[key,value],{source:'miss'})
    assert.notEqual(miss,a)
    assert.equal(miss.length,a.length)
    assert.deepEqual(dataArray(miss),base)
    expectErrors(miss,'miss')
    const later = resize(miss,n)
    assert.equal(read(later,key),undefined)
    assert(!call(later,'hasOwnAt',key))
    expectErrors(later,'miss')
    const retry = issue(later,[],'assign',[key,value])
    expectErrors(retry,'miss')
    assert.deepEqual(nativeExport(repair(retry)),expected)
    const target = issue(resize(a,n),[],'assign',[key,value])
    assert.equal(target.policy,a.policy)
    assert.deepEqual(nativeExport(target),expected)
    assert.deepEqual(dataArray(a),base)
    assert.deepEqual(dataArray(held),base)
    return target
}

function clipped(p) {
    const from = a => view(literal(a),p)
    const earlier = edit(from(Array(96)),'fill','old')
    const shorter = resize(earlier,2)
    const expanded = growth(shorter,6,'new',['old','old',,,,,'new'])
    for (let i=2;i<=5;i++) assert(!call(expanded,'hasOwnAt',i))
    assert.equal(read(earlier,4),'old')
    for (const offset of [0,2]) {
        const backing = from([...Array(offset).fill(0),1,2,3])
        const current = offset ? call(backing,'slice',offset) : backing
        const first = call(current,'slice',0,1)
        const after = edit(current,'pop')
        growth(after,3,9,[1,2,,9])
        assert.deepEqual(nativeExport(call(after,'concat',literal(Array(2)))),[1,2,,,])
        assert.deepEqual(nativeExport(first),[1])
    }
    growth(call(from([1,2,3,4]),'slice',0,1),3,9,[1,,,9])
    const restricted = Object.defineProperty([1],'length',{writable:false})
    growth(from(restricted),1,2,[1,2])
    assert.deepEqual(restricted,[1])
    const sealed = Object.preventExtensions([,2])
    assert.deepEqual(nativeExport(issue(from(sealed),[],'assign',[0,1])),[1,2])
    assert(!Object.hasOwn(sealed,0))
    let phases = 0
    for (const method of ['pop','slice','splice']) {
        const original = from(['A',,'C'])
        const all = worlds({W:[0,1,E],P:['S',F]},({W,P}) => {
            const prior = edit(original,'splice',1,W)
            const release = run(prior,method,method === 'pop' ? [] : method === 'slice' ? [0,2] : [2,1])
            const old = method === 'slice' ? release.result : release.after
            return { prior,old,result:release.result,next:issue(resize(old,5),[],'assign',[4,P]),
                miss:issue(old,[],'assign',[4,P]) }
        })
        for (const {known,answers,selected} of replay(all,{
            old:[r => nativeExport(r.old),'held'],
            next:[r => nativeExport(r.next),'held'],
            item:[r => read(r.next,4),'assignment'],
            width:[r => r.next.length,'assignment']
        })) {
            phases++
            const {W,P} = selected.controls
            const {old,prior,result,next,miss} = selected.result
            const before = W===0 ? ['A',,'C'] : ['A',W===1 ? 'C' : E]
            const clipped = method==='pop' ? before.slice(0,-1) : before.slice(0,2)
            assert.deepEqual(dataArray(prior),before)
            assert.deepEqual(dataArray(old),clipped)
            assert.deepEqual(dataArray(miss),clipped)
            assert.equal(miss.length,clipped.length)
            const errors=clipped.includes(E) ? [E] : []
            expectErrors(miss,...errors,'assign')
            assert.equal(answers.width.value,5)
            assert.equal(read(next,2),undefined)
            assert.equal(answers.old.timing,'W' in known ? REQUIRED : UNSAFE)
            if ('W' in known) {
                if (errors.length) expectErrors(answers.old.value,E)
                else assert.deepEqual(answers.old.value,clipped)
            }
            assert.equal(answers.item.timing,'P' in known ? REQUIRED : UNSAFE)
            // Pop always discards the last of the two remaining cells
            // after a one-item removal or failed count. Growth then hides
            // the distinction between that miss and the original hole.
            const released='P' in known && (method==='pop' || 'W' in known)
            assert.equal(answers.next.timing,released ? REQUIRED : UNSAFE)
            if (released) {
                if (P===F) errors.push(F)
                if (errors.length) expectErrors(answers.next.value,...errors)
                else {
                    const expected=clipped.slice()
                    expected[4]='S'
                    assert.deepEqual(answers.next.value,expected)
                }
            }
            if (method==='pop') assert.deepEqual(result,before.at(-1))
            if (method==='splice') assert.deepEqual(nativeExport(result),before.slice(2))
        }
    }
    for (const flagged of [false,true]) {
        const tail = {n:3}, added = {n:4}
        const input = from(['L','A',,tail])
        const prior = flagged ? version(input,{cells:input.cells.with(3,{...input.cells[3],flag:E})}) : input
        const before = edit(prior,'splice',2,0)
        const selected = call(before,'slice',1,3)
        const after = growth(selected,4,added,['A',,,,added])
        assert.equal(read(before,3),flagged ? E : tail)
        assert.equal(call(after,'includes',tail),false)
        assert.equal(call(after,'lastIndexOf',added),4)
        assert.deepEqual(traversal(after).items.map(i => i.value),['A',undefined,undefined,undefined,added])
    }
    return phases
}

// Separate the three obligations in array-range-preparation:263. A saved
// capture uses the producer's selected view through a transparent holder.
function handoff() {
    const child = {tag:'old'}, prefix = arr(child,1,2,3)
    const inputs = [arr(),E,arr(E)]
    let pulls = 0, modes = 0
    for (const policy of views) {
        const rows = worlds({tail:inputs},({tail}) => view(call(prefix,'concat',tail),policy))
        for (const {id,controls} of rows) for (const timing of ['ready','sync','native','ordered']) {
            const held = timing === 'ordered' || timing === 'native'
            const c = new Cursor(rows.map(r => r.result)).grant(0,1)
            if (!held) c.refine(i => i === id)
            const first = c.request()
            assert.equal(first === null,held && policy === 'complete')
            c.close()
            const other = issue(child,[],'assign',['tag','later'])
            assert.equal(other.tag,'later')
            c.refine(i => i === id)
            const step = first || c.request()
            if (controls.tail === E && policy === 'complete') {
                assert.equal(step.failures.length,1)
                expectErrors(step.failures[0],E)
            } else {
                const item = step.byWorld.get(id)
                assert.equal(item.source.index0,0)
                assert.equal(item.value.tag,'old')
                assert.equal(item.value,child)
            }
            assert.deepEqual(c.request(),{done:true})
            pulls++
        }
        for (const method of ['fill','copyWithin']) {
            const args = method === 'fill' ? ['X',4,E] : [4,E]
            const cases = worlds({tail:[arr(),arr(4)]},({tail}) => {
                const a = view(call(prefix,'concat',tail),policy)
                return { a, wrong:run(a,method,args,{bang:false}), right:run(a,method,args,{bang:true}) }
            })
            atOnce(cases,r => [r.wrong.result.error.kind,r.wrong.after === r.a,r.wrong.actions.length],
                'authority',['MutationCalledAsObservation',true,0])
            atOnce(cases,r => read(r.right.after,0),'relevance',child,Object.is)
            uncertain(cases,r => r.right.changed)
            uncertain(cases,r => failed(r.right.result))
            for (const {answers,settled,selected} of replay(cases,{
                write:[r => r.right.changed,'identity'], result:[r => failed(r.right.result),'held']
            })) {
                modes++
                assert.equal(answers.write.timing,settled ? REQUIRED : UNSAFE)
                assert.equal(answers.result.timing,settled ? REQUIRED : UNSAFE)
                if (!settled) continue
                const {a,right} = selected.result
                if (a.length === 4) {
                    assert.equal(right.result,a)
                    assert.deepEqual(right.writes,[])
                } else {
                    expectErrors(right.result,E)
                    assert.deepEqual(right.writes,['slot:4'])
                    expectErrors(read(right.after,4),E)
                    assert.equal(read(a,4),4)
                    assert.equal(traversal(right.after).refused,null)
                }
            }
        }
    }
    return { pulls,modes }
}

// Reproduce the 32 published input programs, including their random number
// consumption. Sampling depends on the native trajectory. Never resample a
// smaller index for the bounded control after its length diverges.
const values = [undefined,null,false,true,-0,0,1,-2,3.5,NaN,Infinity,-Infinity,'','0','2','x']
function generated(caseIndex) {
    let seed = 0x51f15e + caseIndex
    const random = () => {
        let v = seed += 0x6d2b79f5
        v = Math.imul(v ^ v >>> 15,v | 1)
        v ^= v + Math.imul(v ^ v >>> 7,v | 61)
        return ((v ^ v >>> 14) >>> 0) / 0x100000000
    }
    const pick = cap => Math.floor(random()*cap)
    const source = Array(caseIndex < 4 ? caseIndex : pick(9))
    for (let i=0;i<source.length;i++) if (caseIndex%4 === 1 || random() < 0.65) {
        source[i] = values[pick(values.length)]
    }
    const native = source.slice()
    const steps = []
    for (let i=0;i<12;i++) {
        const kind = pick(3)
        if (!kind) {
            const k = pick(native.length+4), v = values[pick(values.length)]
            native[k] = v
            steps.push(['assign',String(k),v,native.slice()])
        } else if (kind === 1) {
            native.length = pick(12)
            steps.push(['resize','length',native.length,native.slice()])
        } else {
            const k = pick(native.length+3)
            delete native[k]
            steps.push(['delete',String(k),undefined,native.slice()])
        }
    }
    return {source,steps}
}

function propertyPrograms() {
    let checks = 0, resizes = 0, misses = 0
    for (let i=0;i<32;i++) {
        const {source,steps} = generated(i)
        for (const p of views) for (const grow of [false,true]) {
            const expected = source.slice(), rejections = []
            let a = view(literal(source),p)
            for (const [j,[op,key,v,native]] of steps.entries()) {
                const label = i + '.' + j
                const length = op === 'resize'
                const beyond = op === 'assign' && Number(key) >= expected.length
                if (grow && beyond) {
                    expected.length = Number(key)+1
                    a = resize(a,expected.length)
                    assert.deepEqual(nativeExport(a),expected)
                    if (p === 'ordered') resizes++
                }
                const wrote = op === 'assign' || Object.hasOwn(expected,key)
                const next = issue(a,[],op,length ? [v] : [key,v],{source:label})
                assert.equal(a !== next,wrote)
                if (beyond && !grow) {
                    if (p === 'ordered') misses++
                    rejections.push(label)
                } else if (op === 'delete') delete expected[key]
                else expected[key] = v
                if (length && !v) rejections.length = 0
                if (grow) assert.deepEqual(expected,native)
                assert.deepEqual(dataArray(next),expected)
                assert.deepEqual(nativeExport(repair(next)),expected)
                expectErrors(next,...rejections)
                assert.equal(next.policy,p)
                a = next
                checks++
            }
        }
    }
    assert(resizes > 0 && misses >= resizes)
    return { checks,resizes,misses }
}

// array-open-append:266,306,317. Only the middle example used an
// out-of-range write to set up a hole. Keep the two genuine live choices.
function openPoints(p) {
    const rows = worlds({add:[false,true]},({add}) => {
        const part = view(add ? arr('A') : arr(),p)
        const join = (...xs) => call(part,'concat',arr(...xs))
        const before = join('B','C','D')
        const short = join('B','C')
        return { before, after:edit(before,'assign',3,'W'),
            short, miss:edit(short,'assign',4,'W'), grow:edit(resize(short,5),'assign',4,'W'),
            covered:edit(join(E),'assign',1,'W') }
    })
    const has = (a,v,i) => call(a,'includes',v,i)
    atOnce(rows,r => has(r.after,'C',1),'member',true)
    uncertain(rows,r => has(r.after,'W',3))
    uncertain(rows,r => has(r.after,'C',2))
    uncertain(rows,r => has(r.after,'D',1))
    uncertain(rows,r => Boolean(query(r.covered)))
    atOnce(rows,r => has(r.grow,undefined,3),'member',true)
    atOnce(rows,r => has(r.miss,undefined,3),'bounds',false)
    for (const {controls:{add},result:{before,after,short,miss,grow,covered}} of rows) {
        assert.equal(has(after,'W',3),add)
        assert.equal(has(after,'D',1),!add)
        assert.equal(has(after,'C',2),add)
        assert.equal(after.length,before.length)
        assert.equal(after.rejects.length,Number(!add))
        assert.deepEqual(nativeExport(repair(after)),add ? ['A','B','C','W'] : ['B','C','D'])
        assert.equal(miss.length,short.length)
        expectErrors(miss,'assign')
        assert.equal(grow.length,5)
        assert(!call(grow,'hasOwnAt',3))
        assert.equal(read(grow,4),'W')
        if (add) expectErrors(covered)
        else expectErrors(covered,E,'assign')
    }
}

export function migrationChecks() {
    views.forEach(paths)
    views.forEach(openPoints)
    return { records:records(), keys:views.map(keys), clipped:views.map(clipped),
        handoff:handoff(), generated:propertyPrograms() }
}
if (import.meta.main) console.log(migrationChecks())
