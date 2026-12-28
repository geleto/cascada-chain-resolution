// Compare visible contracts. The incumbent never exposed the D33 source
// fields or the oracle’s write trace. Keep them as new obligations instead of
// retrospectively attributing hidden state to a baseline.
import assert from 'node:assert/strict'
import { sameEncoding, REQUIRED, UNSAFE, OPTIONAL, forRuntime, rules } from '../reference/array-worlds/index.mjs'
import { readable } from './ordinary.mjs'

// Keep the deciding rule in the digest. A wording edit to a named
// clause cannot change a delivery, proof, input or witness.
const keys=new Map(Object.entries(rules).map(([k,v]) => [v,k]))
export function observations(data) {
    return JSON.stringify(data,function(k,v) {
        if ((k==='clause' || k==='basis') && this.timing && keys.has(v)) return keys.get(v)
        return v
    })
}

const absent={$:'unissued'}
const compare=(a,b) => JSON.stringify(a).localeCompare(JSON.stringify(b),'en')
// Exported records can have fields called kind, source or causes.
const leafShape=v => typeof v?.kind==='string' && Object.hasOwn(v,'source') && Object.hasOwn(v,'error') &&
    Object.keys(v).every(key => ['error','kind','source','identity'].includes(key))
export function normalize(value) {
    if (value==null || typeof value!=='object') return value
    if (Array.isArray(value)) return value.map(normalize)
    if (leafShape(value)) {
        const {kind,source}=value
        const leaf=typeof source==='string' && source.startsWith('leaf:')
        const identity=leaf && Object.hasOwn(value,'identity') ? {identity:value.identity} : {}
        return {...(leaf ? {error:value.error} : {}),...identity,kind,source}
    }
    if (Array.isArray(value.causes) && Object.keys(value).length===1 && value.causes.every(leafShape))
        return {causes:value.causes.map(normalize).sort(compare)}
    return Object.fromEntries(Object.entries(value).map(([k,v]) => [k,normalize(v)]))
}
export function contrast(point,seen) {
    const old=normalize(seen), missing=old?.$==='unissued', held=old?.$==='pending'
    // A missing incumbent receipt is no evidence of a pending result.
    if (missing) return point.timing===REQUIRED ? 'unissued' : 'unobserved'
    if (point.timing===UNSAFE) return held ? 'wait' : 'early'
    if (point.timing===OPTIONAL && held) return 'allowed delay'
    if (held) return 'late'
    if (!sameEncoding(old,normalize(readable(point.value)))) return 'changed'
    return point.timing===OPTIONAL ? 'allowed early' : 'same'
}
const agrees=new Set(['wait','same','allowed delay','allowed early'])
function comparePath(path,trace,name) {
    const differences=[],counts={},runtime={}
    // A counterexample rejects an unconditional value even on an open
    // input. A matching sample proves no delivery or delay was required.
    function record(point,comparison) {
        const key=comparison==='unobserved' || forRuntime(point).timing ? comparison :
            comparison==='changed' ? 'contradicted by sample' :
            comparison==='late' || comparison==='unissued' || comparison==='allowed delay' ?
                'ungraded delay' : 'ungraded agreement'
        runtime[key]=(runtime[key] ?? 0)+1
    }
    const extra={},untested={}
    for (const [when,values] of path) {
        const actual=trace.get(when) ?? {}
        for (const [q,point] of Object.entries(values)) {
            if (q.includes('.source.') || q===name+'.refusal') {
                untested[q]=(untested[q] ?? 0)+1
                continue
            }
            const seen=Object.hasOwn(actual,q) ? actual[q] : absent
            const comparison=contrast(point,seen)
            record(point,comparison)
            counts[comparison]=(counts[comparison] ?? 0)+1
            if (comparison!=='unobserved' && !agrees.has(comparison)) differences.push({when,q,comparison,seen,point})
        }
        if (name) for (const [q,old] of Object.entries(actual)) {
            if (!q.startsWith(name+'.') || !/^(\d+|skip|byRank|logical)(\.|$)/.test(q.slice(name.length+1))) continue
            if ((when==='order') !== (q===name+'.logical' || q===name+'.byRank')) continue
            if (Object.hasOwn(values,q) || old?.$==='pending') continue
            if (!Object.hasOwn(extra,q)) {
                extra[q]={when,q,comparison:q.includes('.skip.') ? 'retired skip' : 'old only',seen:old}
            }
        }
        if (!name) for (const [q,old] of Object.entries(actual)) {
            if (/^host\.\d+$/.test(q) && !Object.hasOwn(values,q) && !Object.hasOwn(extra,q)) {
                extra[q]={when,q,comparison:'old only',seen:old}
            }
        }
    }
    for (const diff of Object.values(extra)) {
        counts[diff.comparison]=(counts[diff.comparison] ?? 0)+1
        differences.push(diff)
    }
    return {differences,counts,runtime,untested}
}
function followsEarlyBinding(reader,actual,name,index) {
    for (let i=index;i>=0;i--) {
        const key=name+'.'+i
        if (actual[key]!=='bound') return false
        if (reader[key]) return reader[key].timing===UNSAFE
    }
    return false
}

export function compareModel(model,trace,{feedback,inspect,initial}={}) {
    const actual=new Map(), deliver={}
    const extra={}
    // Each inspected input is an indexed source. The pinned runner counts
    // descriptor traps cumulatively. Check the actual keys and changes,
    // leaving the exact number of re-inspections to the physical replay.
    const expected=new Set()
    if (inspect) for (const [i,v] of initial[inspect].entries()) {
        if (v?.$!=='hole' && Object.hasOwn(initial[inspect],i)) expected.add('probe.'+i)
    }
    let state={}
    for (const [when,changes] of trace) {
        state={...state,...changes}
        actual.set(when,state)
        for (const [key,x] of Object.entries(changes)) {
            if (key.endsWith('.release')) deliver[key]=x
            else if (key.startsWith('probe.')) {
                assert(expected.has(key) && Number.isSafeInteger(x) && x>(extra[key] ?? 0),
                    'unexpected inspection '+when+' '+key+' '+x)
                extra[key]=x
            } else if (key.startsWith('sync.')) extra[key]=x
        }
    }
    for (const key of expected) assert(actual.get('issue')?.[key],'missing initial inspection '+key)
    const ordered=model.timeline.map(({when,values}) => [when,values])
    const out=comparePath(ordered,actual)
    const paths={}
    for (const [name,legal] of Object.entries(model.readers)) {
        let best
        for (const [i,path] of legal.entries()) {
            const comparison=comparePath(path,actual,name)
            if (!best || comparison.differences.length<best.differences.length ||
                comparison.differences.length===best.differences.length &&
                (comparison.counts.unobserved ?? 0)<(best.counts.unobserved ?? 0)) {
                best=comparison
                paths[name]=i
            }
            if (best.differences.length===0 && !best.counts.unobserved) break
        }
        out.differences.push(...best.differences)
        for (const [k,v] of Object.entries(best.counts)) out.counts[k]=(out.counts[k] ?? 0)+v
        for (const [k,v] of Object.entries(best.runtime)) out.runtime[k]=(out.runtime[k] ?? 0)+v
        Object.assign(out.untested,best.untested)
    }
    // A caller-driven release is tested before, and independently from, the
    // selected delivery. Exercising the continuation cannot rescue the proof.
    const releases=[]
    for (const [name,[q,expected]] of Object.entries(feedback ?? {})) {
        const at=model.timeline.findIndex(t => t.when===name)
        assert(at>0)
        const step=model.timeline[at-1]
        const options=model.readers[q.split('.')[0]]
        const possible=options ? options.map(path => path.find(([k]) => k===step.when)[1][q]) : [step.values[q]]
        const owed=possible.every(point => point?.timing===REQUIRED && sameEncoding(readable(point.value),expected))
        const observed=deliver[name+'.release']
        assert(['answer','manual rescue'].includes(observed))
        const graded=possible.every(point => point && forRuntime(point).timing)
        releases.push({name,q,expected,owed,graded,observed})
    }
    // Account for every *recorded change*, not just the proposal names.
    // There may be a second callback on a reused synchronous input. Its
    // subscription count is physical evidence, not a second result.
    const fields={}
    const primary=new Map(ordered)
    const readers=new Map(Object.entries(paths).map(([name,i]) => [name,new Map(model.readers[name][i])]))
    for (const [when,changes] of trace) for (const [q,old] of Object.entries(changes)) {
        const reader=readers.get(q.split('.')[0])
        let category
        if (q.startsWith('probe.')) category='inspection'
        else if (q.startsWith('sync.')) category='subscription'
        else if (q.endsWith('.release')) category='feedback'
        else if (primary.get(when)?.[q]) category='question'
        else if (reader?.get(when)?.[q] || readers.values().some(r => r.get(when)?.[q])) category='reader'
        else if (q.includes('.skip.')) category='retired skip'
        else if (reader && old?.$==='pending') {
            // The old reader watches fields and asks for its next binding
            // only after delivery. A premature delivery can therefore create
            // pending observations with no counterpart on the legal path.
            const [name,index,field]=q.split('.')
            assert(followsEarlyBinding(reader.get(when),actual.get(when),name,field ? +index : +index-1),
                'unexplained pending receipt '+when+' '+q)
            category=field ? 'field after early binding' : 'pull after early binding'
        }
        else if (out.differences.some(d => d.q===q && d.comparison==='old only')) category='extra receipt'
        else assert.fail('uncompared incumbent field '+JSON.stringify([when,q,old]))
        fields[category]=(fields[category] ?? 0)+1
    }
    return {...out,paths,releases,extra,fields,checkpoints:trace.length}
}
