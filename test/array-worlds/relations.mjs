// Peers have distinct operations and owners. Check only the listed
// observations under their common premise. In contrast, the three ways of
// receiving one program must preserve the whole contract, including writes.
import assert from 'node:assert/strict'
import { catalogue } from '../array-cases/catalogue.mjs'
import { REQUIRED, sameEncoding } from '../reference/array-worlds/index.mjs'
import { derive, readable } from './ordinary.mjs'

const point=p => [p.timing,readable(p.value)]
function projection(model,eq) {
    const phases=model.timeline.map(t => t.when)
    const {agreement,partial,readyAt}=eq
    if (agreement==='length') assert(phases.includes(readyAt))
    if (partial) assert(phases.includes(partial.until))
    const result=[]
    for (const [i,{when,values}] of model.timeline.entries()) {
        if (agreement==='settled' && i!==phases.length-1) continue
        if (agreement==='length' && i<phases.indexOf(readyAt)) continue
        const current={when}
        if (agreement==='length') {
            assert.equal(values.length.timing,REQUIRED,eq.group)
            current.length=values.length.value
        }
        const keys=partial && i<phases.indexOf(partial.until) ? partial.observations : eq.observations
        for (const name of keys) {
            assert(values[name],eq.group+'/'+name)
            current[name]=point(values[name])
        }
        result.push(current)
    }
    return result
}
function receiving(model) {
    const timeline=model.timeline.map(({when,values,effects}) =>
        ({when,effects,values:Object.fromEntries(Object.entries(values).filter(([k]) => !k.startsWith('move.')))}))
    return {timeline,readers:model.readers}
}
export class Peers {
    groups=new Map()
    transport=new Map()
    programs=new Set()
    counts={groups:0,programs:0,programRuns:0,routeGroups:0,checkpoints:0,reception:0,readerPaths:0,partial:0}
    observe(p,mode,route,model) {
        const name=p.id+'/'+mode
        const now=receiving(model)
        // Keep only unfinished route sets. Select and move can be visited
        // before direct without borrowing another program's baseline.
        if (!this.transport.has(name)) this.transport.set(name,new Map())
        const routes=this.transport.get(name)
        assert(!routes.has(route),name+'/'+route)
        routes.set(route,now)
        if (routes.size===p.routes.length) {
            const direct=routes.get('direct')
            assert(direct,name+' missing direct')
            for (const r of p.routes) assert(sameEncoding(routes.get(r),direct),name+'/'+r+' changed on reception')
            this.counts.reception+=direct.timeline.length
            for (const paths of Object.values(direct.readers)) this.counts.readerPaths+=paths.length
            this.transport.delete(name)
        }
        const eq=p.equivalence
        if (!eq) return
        this.programs.add(p.id)
        this.counts.programRuns++
        const key=[eq.group,mode,route].join('/')
        const values=projection(model,eq)
        if (!this.groups.has(key)) {
            this.groups.set(key,{id:p.id,values,variants:new Set([eq.variant])})
            this.counts.checkpoints+=values.length
            this.counts.routeGroups++
            if (eq.partial) this.counts.partial++
            return
        }
        const g=this.groups.get(key)
        assert(!g.variants.has(eq.variant))
        g.variants.add(eq.variant)
        assert(sameEncoding(values,g.values),key+' '+p.id+' disagrees with '+g.id)
    }
    finish() {
        assert.equal(this.transport.size,0,'incomplete reception runs')
        this.counts.programs=this.programs.size
        for (const g of this.groups.values()) assert(g.variants.size>=2,g.id)
        this.counts.groups=new Set(Array.from(this.groups.keys(),k => k.split('/')[0])).size
        return this.counts
    }
}
if (import.meta.main) {
    const peers=new Peers()
    for (const p of catalogue()) {
        if (!p.equivalence) continue
        for (const mode of p.modes) for (const route of p.routes) peers.observe(p,mode,route,derive(p,mode,route))
    }
    console.log(peers.finish())
}
