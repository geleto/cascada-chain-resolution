// Join after deriving L0 only. --rows prints one JSON line per checkpoint
// and --row <section>:<index> limits this to a published input ordinal.
import assert from 'node:assert/strict'
import { isDeepStrictEqual } from 'node:util'
import { receipt, options } from './reports.mjs'
import { codexTargets } from '../reference/array-worlds/codex.mjs'

const [arg,wanted]=options({'--row':1,'--rows':0})
const prepared=codexTargets()
const {experiments}=await import('../array-cases/verify.mjs')
const sections=experiments()
const groups={},basis={}
const controls=new Map(), splices=new Map()
let found=false
function normalize(v,key) {
    if (v===null) return null
    if (Array.isArray(v[0])) return v.map(e => normalize(e,key)).sort().join('+')
    if (v[0]==='ScalarConversionFailed') return key.at(-1)
    if (v[1]==='operand failure' || v[1]==='prefix') return 'operand'
    if (v[1]==='slot flag' || v[1]==='slot') return 'member'
    return v[1]
}

function* compare(id,key,t,old) {
    const family=typeof key[0]==='number' ? 'point' : key[0]
    const before=old.slice(key.length)
    const port=t.wrongMode ? 'D24 valid owner' : 'same call'
    const result=[]
    const compare=(stage,question,actual,target,clause,route=port) => {
        let evidence='recorded'
        if (stage.endsWith('duty') || stage==='ready' && question==='has') evidence='historical expectation'
        else if (stage==='held' && question==='get') evidence='asserted pending'
        else if (stage==='ready' && question==='get') evidence='from boolean'
        else if (question==='get' || question.endsWith('.export') || stage==='delivered' && question.endsWith('.length')) evidence='normalized'
        basis[evidence]=(basis[evidence] ?? 0)+1
        if (actual==='waiting' || actual==='undecided') actual='pending'
        const kind=isDeepStrictEqual(actual,target) ? (target==='pending' ? 'wait' : 'same')
            : target==='pending' ? 'too early' : actual==='pending' ? 'new deadline' : 'value'
        const group=[family,route,stage,question,clause,kind].join('/')
        const g=groups[group] ??= {count:0,example:id}
        g.count++
        result.push({stage,question,actual,target,clause,route,kind,evidence})
    }
    const pair=(stage,actual,target,clause,route) => {
        for (const [j,question] of ['has','get'].entries()) {
            compare(stage,question,actual[j],target[j],clause,route)
        }
    }
    if (['edge','consumer','sparse'].includes(family)) {
        const [required,observed,status,exact]=before
        const ready=[required,required ? true : null]
        const literal=t.wrongMode && [true,t.wrongMode]
        // The experiments assert the held exact answer is pending at
        // every selected edge, including the sparse control.
        const first=[observed,'pending']
        const final=[status,normalize(exact,key)]
        const clause=family==='consumer' && key[2]==='payload' && ['includes','indexOf','lastIndexOf'].includes(key[4])
            ? 'D18' : 'D11/D12'
        pair('held',first,t.hold,clause)
        pair('delivered',final,t.final,clause)
        if (literal) {
            pair('held',first,literal,'D24','as written')
            pair('delivered',final,literal,'D24','as written')
        }
        if (t.ready) {
            compare('ready','has',required,t.ready[0],clause)
            if (literal) compare('ready','has',required,true,'D24','as written')
            if (family==='sparse') {
                compare('ready','get',ready[0] ? 'member' : null,t.ready[1],clause)
                if (literal) compare('ready','get',ready[0] ? 'member' : null,t.wrongMode,'D24','as written')
            }
        }
        if (t.control!==undefined && key[3]>=0) {
            const base=JSON.stringify(key.slice(0,-1))
            // array-architecture-audit.mjs asserts this once per base
            // outside its route loop. The rows contain no control field.
            if (!controls.has(base)) controls.set(base,{answer:t.control,routes:new Set()})
            const {answer,routes}=controls.get(base)
            assert.equal(t.control,answer,base)
            assert(!routes.has(key.at(-1)))
            routes.add(key.at(-1))
        }
        // A label saying "not required true" is not a recorded false.
        compare('old duty','must be true',required,t.hold[0]===true,clause)
    } else if (family==='with') {
        const [required,first,next,status,exact,scoring]=before
        compare('old duty','must be true',required,t.hold[0]===true,'§5.6')
        compare('held','has',first,t.hold[0],'§5.6')
        compare('first delivery','has',next,t.next[0],'§5.6')
        if (scoring.scored) compare('first duty','must be true',scoring.required,t.next[0]===true,'§5.6')
        pair('delivered',[status,normalize(exact,key)],t.final,'§5.6')
    } else if (family==='splice') {
        const [hold,status,lengths,exports]=before
        const base=JSON.stringify([key[1],key[3]])
        if (splices.has(base)) assert.deepEqual(splices.get(base),t)
        else splices.set(base,t)
        const decode=v => Array.isArray(v) && v[0]==='OperationInputFailed' ? normalize(v,key) : v
        for (const [j,q] of ['old','receiver','direct','successor'].entries()) {
            compare('held',q+'.has',hold[j],t.hold[j],'D26')
            compare('delivered',q+'.has',status[j],t.final[0][j],'D26')
            compare('delivered',q+'.export',decode(exports[j]),t.final[2][j],'D26')
        }
        for (const [j,q] of ['receiver','successor'].entries()) {
            compare('held',q+'.length',hold[j+4],t.hold[j+4],'D26')
            compare('delivered',q+'.length',decode(lengths[j]),t.final[1][j],'D26')
        }
    } else if (family==='erase') {
        compare('held','certain',before[0],t.hold===true,'§5.6')
    } else {
        const [oldHold,...samples]=before
        compare('held','slot',oldHold,t.hold,'§5.4')
        for (const [j,sample] of samples.entries()) compare('sample '+j,'slot',sample,t.samples[j],'§5.3')
        assert.deepEqual(t.samples,samples)
        if (oldHold!=='undecided') assert.equal(t.hold,oldHold)
    }
    yield {id,key,old,target:t,checks:result}
}

let questions=0,comparisons=0
for (const [i,section] of sections.entries()) {
    const targets=new Map(prepared[i].map(entry => [JSON.stringify(entry.key),entry]))
    assert.equal(targets.size,section.count)
    for (const [n,input] of section.rows.entries()) {
        const size={edge:7,consumer:5,with:6,splice:4,erase:2,sparse:2}[input[0]] || 3
        const inputKey=JSON.stringify(input.slice(0,size))
        const data=targets.get(inputKey)
        assert(data,'unmatched '+inputKey)
        assert(targets.delete(inputKey))
        const id=['architecture','sparse','selection'][i]+':'+(n+1)
        for (const item of compare(id,data.key,data.target,input)) {
            questions++
            comparisons+=item.checks.length
            if (id===wanted || arg==='--rows') {
                console.log(JSON.stringify(item))
                found=true
            }
        }
    }
    assert.equal(targets.size,0)
}
if (wanted) assert(found,'unknown row '+wanted)
const totals={}
for (const [k,v] of Object.entries(groups)) {
    const kind=k.split('/').at(-1)
    totals[kind]=(totals[kind]||0)+v.count
}
assert.equal(controls.size,144)
for (const {routes,answer} of controls.values()) {
    assert.equal(routes.size,32)
    assert.equal(answer,true,'historical base assertion')
}
assert.equal(splices.size,9)
assert.equal(Object.values(basis).reduce((a,b) => a+b,0),comparisons)
const summary={questions,comparisons,basis,baseAssertions:controls.size,
    spliceTargets:splices.size,spliceReceipts:splices.size*3,totals,groups}
receipt(new URL('codex.json',import.meta.url),summary,arg==='--write')
if (!found) console.log({questions,comparisons,basis,baseAssertions:controls.size,totals})
