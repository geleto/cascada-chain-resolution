// Derive the table once from the same case used for the hand assertions.
// A delivery selects a row. It cannot change which alternatives existed.
import assert from 'node:assert/strict'
import { worlds, checkpoints, specified, legal, REQUIRED, UNSAFE, isDeepStrictEqual,
    failed, sources, read } from '../index.mjs'
import { E, F, arr } from '../checks/helpers.mjs'
import { encode } from './book.mjs'

const invalid=Symbol('invalid')
export const value=x => failed(x) ? {error:sources(x),kind:x.error.kind,skip:x.skip} : encode(x)
const deliveries=['ready','synchronous','held','invalid','rejected','never']
const transfer=['ready','synchronous','held','reverse','reject','never']
const names=x => x===invalid ? 'Symbol' : value(x)
function timing(delivery) {
    if (delivery==='reverse') return {mode:{K:'later',P:'later'},order:['P','K']}
    const mode=delivery==='synchronous' ? 'sync' : delivery==='ready' || delivery==='invalid' ? 'ready' :
        delivery==='never' ? 'never' : 'later'
    return {mode:{K:mode},order:mode==='later' ? ['K'] : []}
}
function trace(table,choice,delivery,rule) {
    const k=delivery==='reject' || delivery==='rejected' ? E : delivery==='invalid' ? invalid : choice
    const axes={K:[...table.keys()]}
    // Give the independent sibling its own demand and witnesses. After
    // delivering P, every K question must still have its original deadline.
    const reverse=delivery==='reverse'
    if (reverse) axes.P=[0,F]
    const rows=worlds(axes,({K,P}) => reverse ? {...table.get(K),siblingP:value(read(arr(P),0))} : table.get(K))
    const selected=rows.find(({controls:c}) => Object.is(c.K,k) && (!reverse || c.P===F))
    const {result}=selected
    const stages=[]
    const given=new Map()
    for (const step of checkpoints(rows,selected,timing(delivery))) {
        const answers={}
        for (const key of Object.keys(result)) {
            const input=key==='siblingP' ? 'P' : 'K'
            const ready=Object.hasOwn(step.known,input)
            const v=specified(step.rows,o => o[key],rule,isDeepStrictEqual,ready)
            if (given.has(key)) assert(legal(v,true,given.get(key),isDeepStrictEqual),key+' changed after delivery')
            if (v.timing===REQUIRED) {
                given.set(key,v.value)
                answers[key]={timing:v.timing,value:v.value,clause:v.clause}
            } else {
                assert.equal(v.timing,UNSAFE)
                assert(!isDeepStrictEqual(v.pair[0].answer,v.pair[1].answer))
                answers[key]={timing:v.timing,clause:v.clause,pair:v.pair.map(p =>
                    ({[input]:names(p.controls[input]),answer:p.answer}))}
            }
        }
        stages.push({when:step.name,live:step.rows.length,answers})
    }
    if (delivery!=='never') assert.deepEqual(Object.fromEntries(given),result)
    return {delivery,stages}
}
function scheduled(t,choice,build,rule,alternatives,orders) {
    const inputs=new Set([choice,...alternatives,invalid,E])
    const table=new Map([...inputs].map(k => [k,build(k)]))
    const out=orders.map(d => trace(table,choice,d,rule))
    const end=s => s.stages.at(-1).answers
    assert.deepEqual(end(out[0]),end(out[1]),t.id)
    assert.deepEqual(end(out[0]),end(out[2]),t.id)
    const issue=out[2].stages[0]
    for (const s of out) {
        if (s.delivery==='never' || s.delivery==='reject' || s.delivery==='rejected') {
            assert.deepEqual(s.stages[0],issue,t.id)
        }
        if (s.delivery==='reverse') for (const {when,answers} of s.stages) {
            const {siblingP,...onlyK}=answers
            assert.equal(siblingP.timing,when==='issue' || when==='drained' ? UNSAFE : REQUIRED)
            assert.deepEqual(onlyK,when.startsWith('K') ? end(out[0]) : issue.answers,t.id)
        }
    }
    t.refinements=out
    return t
}

export const directional=(t,choice,build,rule='resize') =>
    scheduled(t,choice,build,rule,[0,1,2,3,4,-1],deliveries)
export const typed=(t,choice,build,alternatives=[0,1,2,42,'X','text',F]) =>
    scheduled(t,choice,build,'type',alternatives,transfer)
