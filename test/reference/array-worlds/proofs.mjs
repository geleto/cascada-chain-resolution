// D12 event oracle. Evaluate the live input table again at each named
// checkpoint. No dependency subscriptions, graph cache or engine state.
import { isDeepStrictEqual } from 'node:util'
import { M } from './data.mjs'
import { Site, report } from './uses.mjs'
import { overflow } from './boundary.mjs'
import { REQUIRED, UNSAFE, specified, restrict, worlds, sameGraph, sameReport, evidence } from './worlds.mjs'

// A proven failure closes the layout. Its final report can still depend
// on a required control. Keep the chosen capacity leaf across refinements
// and project the diagnostic of this same producer in each completion.
// Traverse only the dependencies actually selected in this completion.
// Potential local excess is evidence for pending(), never a failure here.
function inspect(node, controls, limit, seen = new Set()) {
    if (node.failure) return { failures:[node.failure], open:[] }
    const failures = [], open = []
    if (!seen.has(node)) {
        seen.add(node)
        for (const dep of node.deps.flatMap(d => typeof d === 'function' ? d(controls) : [d])) {
            const found = inspect(dep,controls,limit,seen)
            failures.push(...found.failures)
            open.push(...found.open)
        }
        if (limit !== undefined && node.width(controls) > limit) open.push(node.site.source)
    }
    return { failures, open }
}

function errorAt(node, controls) {
    if (!node || node.error) return node?.error
    const failure = node.failure ?? (controls && inspect(node,controls).failures[0])
    if (!failure) return null
    const error = failure.reports.get(controls)
    if (!error) throw Error('Project an incomplete capacity diagnostic on a live completion')
    return error
}

export class Proofs {
    constructor(domains, limit = M, ready = {}) {
        this.rows = restrict(worlds(domains,x => x),ready)
        this.limit = limit
        this.outputs = []
        this.at = 'issue'
        this.committed = new Map()
        this.events = []
    }
    produce(source, width, deps = [], required = () => []) {
        const node = { site:new Site(source), width, required, deps:[...deps], failure:null, error:null, proof:null }
        this.outputs.push(node)
        this.check()
        return node
    }
    refine(name, choices) {
        this.at = name
        this.rows = restrict(this.rows,choices)
        if (!this.rows.length) throw Error('impossible delivery')
        this.check()
    }
    check() {
        let changed
        do {
            changed = false
            for (const node of this.outputs) {
                if (node.failure) continue
                const branches = this.rows.map(r => inspect(node,r.controls,this.limit))
                const inherited = branches[0].failures.filter(f =>
                    branches.every(branch => branch.failures.includes(f)))
                const widths = this.rows.map(r => node.width(r.controls))
                if (inherited.length) node.failure = inherited[0]
                else if (widths.every(w => w > this.limit)) {
                    const capacity = overflow(widths[0],node.site,this.limit)
                    const reports = new Map()
                    for (const {controls} of this.rows) {
                        const owed = node.required(controls)
                        reports.set(controls,owed.length ? report([capacity,...owed]) : capacity)
                    }
                    node.failure = { capacity, reports }
                }
                if (node.failure) {
                    node.proof = this.at
                    this.events.push({ at:this.at, producer:node.site.source,
                        sufficient:inherited.length ? inherited.map(f => f.capacity) : [node.failure.capacity] })
                    changed = true
                }
            }
        } while (changed)
        for (const node of this.outputs) if (node.failure && !node.error) {
            node.error = specified(this.rows,c => errorAt(node,c),'error',sameReport).value
        }
    }
    pending(node) {
        if (node.failure) return []
        const names = this.rows.flatMap(r => {
            const { open, failures } = inspect(node,r.controls,this.limit)
            return [...open,...failures.map(f => f.capacity.error.source)]
        })
        return [...new Set(names)]
    }
    // Successful independent delivery stands. A new demand gets a new id.
    observe(id, select, proof, same = isDeepStrictEqual) {
        if (this.committed.has(id)) return this.committed.get(id)
        const v = specified(this.rows,select,proof,same)
        if (v.timing === REQUIRED) {
            v.at = this.at
            this.committed.set(id,v)
        }
        return v
    }
    // For each selected use, discard only the private candidate of a
    // failed producer. A sibling using P has its own entry. A complete copy
    // may commit while overflow alone remains possible.
    collect(id, uses, alreadyFailed = []) {
        if (this.committed.has(id)) return this.committed.get(id)
        const live = uses.filter(u => !u.producer?.failure)
        const selected = (u, controls) => errorAt(u.producer,controls) || u.read(controls)
        const read = controls => {
            const values = uses.map(u => selected(u,controls))
            return report([...alreadyFailed,...values]) || values
        }
        const answer = this.observe(id,read,'capacity',sameGraph)
        if (answer.timing === UNSAFE) {
            answer.evidence = evidence(this.rows,read)
            answer.waits = live.filter(u => specified(this.rows,c => selected(u,c),'relevance',isDeepStrictEqual)
                .timing === UNSAFE).map(u => u.input)
            answer.depends = [...new Set(live.flatMap(u => u.producer ? this.pending(u.producer) : []))]
        }
        return answer
    }
}

// A visible value loses the status repair right at the receiving placement.
// An enclosing Record and a reached placement keep their own copies of it.
export function captureGrowth(node, prior, provisional, route = 'placement', ancestor = null) {
    return function access(repair = false, controls) {
        if (ancestor) return ancestor
        // Restoring a proved blocker needs no final diagnostic.
        if (repair && route !== 'value' && node.failure) return prior
        const status = errorAt(node,controls)
        if (!status) return provisional
        if (route === 'value') return status
        return repair ? prior : { ...prior, status, baseline:prior }
    }
}

// Recorded commits belong to the particular outer version. Making a fresh
// sibling edit creates a new record. Reading an earlier record never chases it.
export function outer(node, child, other, broad) {
    const status = controls => broad ? errorAt(node,controls) : null
    return {
        status, child, other,
        lookup:controls => status(controls) || other,
        commit:(value,controls) => broad && (node.failure || status(controls)) ? null : outer(node,child,value,broad),
        repair:controls => ({ other, arr:child(false,controls) })
    }
}
