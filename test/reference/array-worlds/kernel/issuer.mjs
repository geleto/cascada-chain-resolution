// Distinguish logical binding from the callback that observes a native
// Promise. The caller's first watch can first record that callback at drain.
import assert from 'node:assert/strict'
import { Trial } from '../cases/book.mjs'
import { bad, literal, view, read, openings, omit, append, missing, contribute, loopLength,
    traversal, effects, Cursor } from '../index.mjs'
import { policies, receipt } from './evidence.mjs'

const tree=(maximumCount,...events) => ({maximumCount,events})
const decisions=['seal','possible','append','nested-append','nested-missing','scope','append-first','missing-first']

function issuer(mode,action,order) {
    const policy=policies[mode]
    const t=new Trial(['issuer',mode,action,order].join('-'),policy)
    const pair=action.endsWith('-first')
    const reverse=action==='missing-first'
    const nested=pair || action.startsWith('nested-')
    const loss=pair || action==='nested-missing'
    const count=pair ? 2 : 1
    const scope=action==='scope'
    const possible=loss || action==='possible'
    t.setup={options:{maximumCount:count,mayPoisonScope:scope,mayEmitMissingOutput:possible},nested,order}
    const admission=policy==='complete'
    const prefixed=policy==='prefix'
    const written=pair || action.endsWith('append')
    const a=view(literal(['A']),policy)
    const E=bad('E'), F=bad('F'), error=receipt(E)
    const payload=[append('B'),append(F)]
    const choices=[omit,...payload,...possible ? [missing(E)] : []]
    const allowance=tree(count,...pair ? ['outer',tree(1,'inner')] : [nested ? tree(1,'inner') : 'inner'])
    const open=()=>openings(a,allowance,{inner:choices,...pair ? {outer:choices} : {},scope:scope ? [null,E] : [null]})
    function completions(sealed,supplied) {
        if (scope && !sealed || !sealed && !written && !loss) return open()
        const actual=supplied ? [payload[0]] : payload
        const options=pair ? {outer:reverse ? [missing(E)] : actual,inner:reverse ? actual : [missing(E)]} :
            {inner:written ? actual : loss ? [missing(E)] : [omit],scope:[scope ? E : null]}
        return openings(a,allowance,options)
    }
    const selected=x => x.issued
    const binding=x => {
        const {items,refused}=traversal(selected(x))
        return receipt(refused || items[0].value)
    }
    const width=x => receipt(x.issued.status || x.issued.length)
    const height=x => receipt(loopLength(x.issued))
    for (const when of ['issue','open','spent','between','final']) {
        const sealed=when==='final' || when==='between' && order==='seal'
        const supplied=when==='final' || when==='between' && order==='payload'
        const spent=!['issue','open'].includes(when)
        const fixed=sealed || spent && (loss || written)
        const rows=spent ? completions(sealed,supplied) : open()
        const ready=scope ? sealed : true
        const wait=!ready || admission && possible && !fixed
        const fail=scope && sealed || admission && loss && spent
        const first=x => receipt(read(x.issued,0))
        const past=x => receipt(read(x.issued,count+1))
        if (ready) {
            t.live(when,'first',rows,first,'held',scope ? error : 'A')
            t.live(when,'absent',rows,past,'bounds',scope ? error : undefined)
        } else {
            t.waits(when,'first',rows,first)
            t.waits(when,'absent',rows,past)
        }
        const credited=new Cursor(rows.map(r => r.result.issued)).grant(0,1).request()
        if (wait) {
            assert.equal(credited,null)
            t.waits(when,'binding',rows,binding)
        } else {
            assert(fail ? credited.failures : credited.byWorld)
            t.live(when,'binding',rows,binding,'credit',fail ? error : 'A')
        }
        // The private issuer knows the poison it just installed. Outside
        // readers still depend on the open scope until it seals.
        if (scope && spent) t.live(when,'poison',completions(true,supplied),x => receipt(x.issued.status),'host',error)
        if (fixed) {
            const n=1+Number(loss)+Number(written)
            t.live(when,'length',rows,width,'bounds',scope ? error : n)
            t.live(when,'loopLength',rows,height,'count',fail ? error : prefixed && reverse ? 2 : n)
            if (loss || written) t.live(when,'remaining',rows,x => x.remaining,'bounds',0)
            if (written || loss) {
                t.live(when,pair ? 'outer' : loss ? 'missing' : 'append',rows,x =>
                    x.issued.cells.slice(0,2).length,'bounds',2)
            }
            if (pair) {
                t.live(when,reverse ? 'append' : 'missing',rows,width,'bounds',3)
                for (const [i,q] of [[1,'one'],[2,'two']]) {
                    const get=x => receipt(read(x.issued,i))
                    const marker=i===(reverse ? 1 : 2)
                    if (marker || supplied) t.live(when,q,rows,get,'held',marker ? error : 'B')
                    else t.waits(when,q,rows,get)
                }
                t.live(when,'later',rows,x => contribute(x.issued,append('D')).length,'bounds',4)
            }
        } else {
            t.waits(when,'length',rows,width)
            t.waits(when,'loopLength',rows,height)
        }
        if (when==='final') {
            const issued=rows[0].result.issued
            const loop=effects(traversal(issued))
            t.check(when,'body count',loop.bodies.length,fail ? 0 : prefixed && reverse ? 2 : issued.length,'role')
            t.check(when,'else',loop.otherwise,false,'role')
            t.check(when,'missing target',loop.targets.map(receipt),fail ? [error] : [],'role')
        }
    }
    const refusal=traversal(view(contribute(a,missing(E)),'complete'))
    t.opposite('spent','missing alone refuses Complete',receipt(refusal.refused),error,'role')
    t.opposite('spent','payload alone admits Complete',loopLength(view(contribute(a,append(E)),'complete')),2,'count')
    const control=openings(a,tree(1,'actual',tree(1,'other')),{actual:[append('B')],other:[omit,append('C'),missing(E)]})
    t.opposite('spent','cannot spend parent allowance twice',control.length,1,'bounds')
    t.integration(6,'Enter ["A"] with maximumCount '+count+', mayEmitMissingOutput '+possible+' and mayPoisonScope '+scope+
        '. Keep the issuer open. Capture first, index '+(count+1)+', indexed and loop counts, then pull with credit one. Issue '+action+
        (pair ? ' using the nested issuer and an independent later parent append.' : '.')+' Deliver '+order+' first.',
        'Measure issue, drain, after expenditure, between payload and seal, then final. Record refusal, exact target effects, callback delivery and old absent position separately.',
        'Compare clean seal, healthy-only, possible missing, actual missing, poison gate and both pair orders. An ordinary appended Error is a payload.')
    return t
}
export function* issuerCases() {
    for (const mode in policies) for (const action of decisions) {
        for (const order of action.endsWith('-first') ? ['payload','seal'] : ['seal']) yield issuer(mode,action,order)
    }
}
