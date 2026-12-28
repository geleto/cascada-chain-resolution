// Navigation between *issued programs*, after evaluation. No control
// predicts the answer of the test it accompanies. Preserve comparisons of
// two equivalent routes separately from changes to the underlying inputs.
import assert from 'node:assert/strict'

// Cross-family pairs where the discriminating control is issued elsewhere,
// or where changing a delivery alone would miss the important distinction.
const specific = {
    'sparse-loop':['metadata-close','role-slot'],
    'metadata-close':['body-shift','sparse-loop'],
    'known-input':['payload-hit-oldFirst','payload-covered-oldFirst'],
    'payload-two-errors':['payload-failed-oldFirst','payload-hit-oldFirst'],
    'failed-cover-full':['failed-cover-ordinary','failed-cover-old'],
    'path-in-range':['path-out','path-broken'],
    'path-flagged-hole':['path-out','path-in-range'],
    'path-out':['path-in-range','path-flagged-hole'],
    'path-broken':['path-in-range'],
    'copy-self':['copy-equal-fail','copy-one-large'],
    'ignored-from-index':['search-failure','search-success'],
    'mutating-includes':['plain-push','search-success'],
    'eq-computed-control':['eq-computed-length-0','eq-rear-length-0'],
    'rank-1':['rank-2'],'rank-2':['rank-1'],
    'self-capture':['singleton-backedge','flat-cycle-native'],
    'singleton-backedge':['self-capture','flat-cycle-singleton'],
    'audit-revisit':['audit-f4-true','probe40-none'],
    probe29:['path-flagged-hole','path-out'],
    'body-shift':['metadata-close','grant-front'],
    'fixed-payload':['held-final-set-0','role-payload'],
    'end-count':['zero-splice-rejected','far-splice-bad'],
    'remap-gap':['gap-transfer-one','gap-transfer-none'],
    'supplier-unused':['supplier-new-ok','supplier-old-ok'],
    'failed-sparse-delete':['failed-set-sparse','failed-delete-empty'],
    'native-cycle-limited-1':['native-cycle-one-3','native-cycle-two-3']
}

const split = id => id.replace(/--/g,'-minus').split('-')
const family = id => {
    const part = split(id)
    if (['audit','coord','optional','copy','program','zero','failed','sort'].includes(part[0])) {
        if (part[0] === 'sort') return id.startsWith('sort-gap-') ? 'gap-sort' : 'order'
        if (part[0] === 'copy') return id.startsWith('copy-hole-') ? 'copy-presence' : 'copy-range'
        if (part[0] === 'optional') return id.startsWith('optional-key-') ? 'optional-key' : 'optional'
        if (part[0] === 'failed') return part[1] === 'cover' ? 'cover' : part[1] === 'slice' ? 'failed-slice' : 'point'
        return part.slice(0,2).join('/')
    }
    return part[0]
}

function singleChanges(p,group) {
    // All one-factor siblings. E.g. reverse just J/K, change a moving
    // address from hit to miss, or keep timing and change room to full.
    const a=split(p.id)
    return group.filter(other => {
        if (other===p) return false
        const b=split(other.id)
        return a.length===b.length && a.filter((v,i) => v!==b[i]).length===1
    }).map(r => r.id)
}

export function comparisons(programs) {
    const result = new Map()
    const ids = new Set(programs.map(p => p.id))
    const groups = Object.groupBy(programs,p => family(p.id))
    const peers = Object.groupBy(programs.filter(p => p.equivalence),p => p.equivalence.group)
    for (const p of programs) {
        const {id,equivalence:eq} = p
        const variants = eq ? peers[eq.group].filter(other => other!==p).map(other => other.id) : []
        let siblings = []
        if (eq) {
            // Compare the same method route with another presence, status,
            // prefix or identity, including a real key dependency.
            const alternate = id.replace(/-(clean|hole|flagHole|flagValue|undefined|held|leaf|record|repeated|length|sparse|empty|shared|distinct)-(\d+)$/,
                (_,k,v) => '-' + (k === 'clean' ? 'hole' : 'clean') + '-' + v)
            if (alternate!==id && ids.has(alternate)) siblings.push(alternate)
            else siblings = singleChanges(p,groups.eq).filter(q => !variants.includes(q) &&
                split(q)[1]===split(id)[1])
        } else if (p.coordinate) {
            siblings = singleChanges(p,groups[family(id)]).filter(q => {
                const a=split(id),b=split(q)
                return a[2]!==b[2] || a.at(-1)!==b.at(-1) || Math.abs(+a[3]-b[3])===1
            })
        } else siblings = singleChanges(p,groups[family(id)])
        const controls = [...specific[id] ?? []]
        if (id.startsWith('plain-')) controls.push('mutating-includes')
        if (id.startsWith('extra-')) controls.push('copy-equal-fail','separator-two')
        if (id.startsWith('callback-')) controls.push('shared-input-sync')
        if (id.startsWith('remove-')) controls.push(id.includes('rejected') ? 'zero-splice-rejected' : 'zero-splice-ok')
        if (id.startsWith('zero-splice-')) controls.push('end-count')
        if (id.startsWith('share-')) controls.push('zero-splice-rejected')
        if (id.startsWith('held-final-')) controls.push('fixed-payload')
        if (id.startsWith('write-')) controls.push('resize-full')
        const opposing = [...new Set([...controls,...siblings])].filter(q => q!==id)
        assert(opposing.length,'No opposing factor for '+id)
        for (const q of opposing) assert(ids.has(q),q)
        result.set(id,{opposing,variants})
    }
    return result
}

// Directed family links are navigation hints until compared. Use one
// fixed route for this audit, across all contract questions that can be
// addressed on both programs. A coincident projection need not imply an
// equivalent program, especially with a different set of observations.
export function projection(model) {
    const points=new Map()
    const add=(when,q,v) => {
        const key=when+' / '+q
        if (!points.has(key)) points.set(key,new Set())
        const value=v.value?.$==='managed' ? {$:'managed'} : v.value
        points.get(key).add(JSON.stringify([v.timing,value]))
    }
    for (const {when,values,effects} of model.timeline) {
        for (const [q,v] of Object.entries(values)) add(when,q,v)
        for (const [q,parts] of Object.entries(effects)) {
            for (const [k,v] of Object.entries(parts)) if (v?.timing) add(when,q+' / '+k,v)
        }
    }
    for (const paths of Object.values(model.readers ?? {})) {
        for (const path of paths) for (const [when,values] of path) {
            for (const [q,v] of Object.entries(values)) add(when,q,v)
        }
    }
    return Object.fromEntries([...points].map(([q,values]) => [q,JSON.stringify([...values].sort())]))
}

export function classify(id,links,snapshots) {
    const a=snapshots.get(id)
    assert(a,id+' missing ordered/direct control projection')
    return links.map(other => {
        const b=snapshots.get(other)
        assert(b,other+' missing ordered/direct control projection')
        let shared=0
        for (const [key,x] of Object.entries(a)) {
            if (!Object.hasOwn(b,key)) continue
            if (x!==b[key]) return {other,kind:'contrast',at:key}
            shared++
        }
        if (!shared) return {other,kind:'no common question'}
        return {other,kind:shared===Object.keys(a).length && shared===Object.keys(b).length ?
            'invariant' : 'matching overlap',shared}
    })
}

// A zero-deletion splice with no insertion is invariant under rejection
// of its start. Holding the same start with one inserted item makes the
// length and membership depend on it. Change no other input.
export function insertionControl(p,baseline,derive) {
    const commands=p.commands.map(c => c[0]==='batch' ? [...c,'X'] : c)
    const control=derive({...p,commands},'Scatter','direct')
    const question=(model,q,index) => model.timeline.at(index).values[q]
    assert.equal(question(baseline,'a.n',0).value,1)
    assert.equal(question(baseline,'a.has',-1).value,false)
    const length=question(control,'a.n',0)
    assert.deepEqual(new Set(length.pair.map(w => w.answer)),new Set([1,2]))
    const rejected=p.controls.K.delivery==='reject'
    assert.equal(question(control,'a.n',-1).value,rejected ? 1 : 2)
    assert.equal(question(control,'a.has',-1).value,rejected)
    return {change:'insert X',at:'issue / a.n',outcomes:[1,2]}
}
