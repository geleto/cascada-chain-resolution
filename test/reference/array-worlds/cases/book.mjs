// An explicit contract book. No imports from the catalogue or receipts.
// Points are questions. Opposing controls run on their own inputs, never
// obtained by inverting the target answer or reclassifying an old receipt.
import assert from 'node:assert/strict'
import { specified, REQUIRED, UNSAFE, rules, diagnostic, sameGraph, failed, sources, hole,
    Sequence, visible, read, capture } from '../index.mjs'

export function encode(v) {
    if (v===hole) return {$:'hole'}
    if (typeof v==='number' && (!Number.isFinite(v) || Object.is(v,-0))) return {$:Object.is(v,-0) ? '-0' : String(v)}
    if (v===undefined) return {$:'undefined'}
    if (failed(v)) {
        const leaves=sources(v)
        if (leaves.length>1) return leaves.map(error => ({error}))
        return ['E','F','G','W','R'].includes(leaves[0]) ? {error:leaves[0]} :
            {kind:v.error.kind,source:leaves[0]}
    }
    if (v instanceof Sequence) return v.cells.map(c => c.present ? encode(visible(c)) : {$:'hole'})
    if (Array.isArray(v)) return Array.from({length:v.length},(_,i) => Object.hasOwn(v,i) ? encode(v[i]) : {$:'hole'})
    if (typeof v==='bigint') return {$:String(v)+'n'}
    if (typeof v==='symbol') return {$:'symbol'}
    return v
}
export class Trial {
    constructor(id,policy,variant='main') {
        this.id=id
        this.policy=policy
        this.variant=variant
        this.checks=[]
        this.controls=[]
        this.kernel=[]
    }
    part(...labels) {
        const scope=Object.create(this)
        scope.subcase=[this.subcase,...labels].filter(x => x!==undefined).join('/')
        return scope
    }
    key(when,question) {
        return [this.id,this.policy,this.variant,this.subcase,when,question].filter(x => x!==undefined).join('/')
    }
    record(point,opposes) {
        const list=opposes ? this.controls : this.checks
        if (this.subcase) point.subcase=this.subcase
        const {when,question,subcase}=point
        assert(!list.some(p => p.when===when && p.question===question && p.subcase===subcase),
            this.key(when,question)+' ambiguous')
        list.push(point)
    }
    parked(when,question,binding,obligation,opposes=false) {
        assert.equal(binding,null)
        this.record({when,question,obligation,timing:UNSAFE,clause:rules.credit},opposes)
    }
    check(when,question,actual,expected,proof='settled',opposes=false) {
        const key=this.key(when,question)
        // These include normalized records of observations (e.g. leaf IDs).
        // Aliasing of those records is immaterial. Compare whole native
        // graphs before encoding them at the live projection below.
        assert.deepEqual(actual,expected,key)
        assert(rules[proof])
        this.record({when,question,timing:REQUIRED,value:encode(expected),clause:rules[proof]},opposes)
    }
    opposite(when,question,actual,expected,proof) {
        this.check(when,question,actual,expected,proof,true)
    }
    live(when,question,rows,fn,proof,expected,opposes=false) {
        const v=specified(rows,fn,proof,sameGraph)
        assert.equal(v.timing,REQUIRED,this.key(when,question)+' '+JSON.stringify(diagnostic(v)))
        this.check(when,question,v.value,expected,proof,opposes)
        assert(sameGraph(v.value,expected),this.key(when,question)+' alias or representative')
    }
    waits(when,question,rows,fn,opposes=false) {
        const v=specified(rows,fn,'coincidence',sameGraph)
        assert.equal(v.timing,UNSAFE,this.key(when,question)+' '+JSON.stringify(diagnostic(v)))
        this.record({when,question,...diagnostic(v)},opposes)
    }
    integration(phase,steps,checkpoint,control) {
        this.kernel.push({phase,steps,checkpoint,control})
    }
}
export function delivered(a,route,i) {
    switch (route) {
    case 0: return read(a,i)
    case 1: return read(capture(a),i)
    case 2: return capture({kept:a},['kept',i],false)
    case 3: return read(capture({temporary:a},['temporary'],true),i)
    default: throw Error('unknown handoff')
    }
}
