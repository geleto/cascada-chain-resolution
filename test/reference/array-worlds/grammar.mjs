// Public, finite L0 input language. The two enumerators deliberately have
// different axes. A word ranges over sequences, a role over argument slots.
// Neither reads an implementation, an incumbent answer or a catalogue check.
import { methods, mutators, views, view, run, axis, bad, NUMBER, filter, asUse, failed, literal, Site, ascending,
    throwing, worlds, cell, hole } from './index.mjs'

const original = bad('K')
const payload = bad('P')
const invalid = Symbol('invalid control')
const skipped = filter('int',original)
const alias = {x:'shared'}
const nested = literal([alias,,1],'nested')
const empty = literal([],'empty')
const holes = literal([,],'holes')
const values = [0,undefined,payload]
// K is an open language use here and in the role matrix. Its listed
// alternatives include an ordinary failure and a D32 filtered veto.
// program/inputs.mjs instead describes ordinary host deliveries.
const wordDomains = { K:[-1,0,1,invalid,original,skipped], P:values }
const modes = ['assign','delete','length']
export const commands = [...methods,...modes]

// Each entry names *uses* of arguments. No argument is fabricated for a
// nullary method. It gets an independently variable receiver position.
export const roles = {
    push:['value'], pop:[], shift:[], unshift:['value'], splice:['start','count','value'],
    reverse:[], fill:['value','start','end'], copyWithin:['target','start','end'], sort:['compare'],
    at:['signed'], slice:['start','end'], concat:['part'], flat:['depth'], with:['signed','value'],
    toReversed:[], toSpliced:['start','count','value'], toSorted:['compare'], includes:['needle','from'],
    indexOf:['needle','from'], lastIndexOf:['needle','from'], join:['separator'], toString:[],
    growTo:['length'], trimTo:['length'], growBy:['length'], trimBy:['length'], setAt:['signed','value'],
    deleteAt:['signed'], fillCount:['value','start','count'], copyWithinCount:['target','start','count'],
    hasOwnAt:['signed'], lengthAtLeast:['threshold'], lastOffsetOf:['needle'], sliceCount:['start','count'],
    loopLength:[], assign:['key','value'], delete:['key'], length:['length']
}
const defaults = { value:'X', part:nested, start:0, end:3, signed:-1, from:0, threshold:1,
    count:1, length:2, depth:1, key:0, compare:ascending, target:1, needle:1, separator:'|' }

function alternatives(role,n) {
    const ordinary = asUse(original,NUMBER,false)
    const valid = role==='compare' ? [undefined,ascending,throwing]
        : ['value','part','needle','receiver'].includes(role) ? [alias,nested,1,undefined]
        : role==='key' ? [0,n-1,n,'length','01']
        : role==='separator' ? [',',undefined,nested]
        : role==='depth' ? [0,1,2,Infinity]
        : role==='length' ? [0,1,n,n+1,-1,1.5]
        : [...axis(n),NaN,-Infinity,Infinity,undefined]
    return [...new Set([...valid, invalid, original, ordinary, skipped])]
}

export function* cases(names = commands) {
    for (const method of names) for (const policy of views) {
        const slots = roles[method].length ? roles[method] : ['receiver']
        for (const [slot,role] of slots.entries()) for (let n=0; n<=5; n++) {
            const id=[method,policy,n,role].join('/')
            const K=alternatives(role,n)
            // An untyped part may supply no indexed items. A one-hole
            // Array distinguishes direct expansion from positive depth.
            if (role==='part') K.push(empty,holes)
            const P=method==='flat' ? [...values,empty,holes] : values
            yield { id,method,policy,n,role,slot,domains:{K,P} }
        }
    }
}

export function inputKind(value) {
    if (value===skipped) return 'skip'
    if (value===original) return 'reject'
    if (failed(value)) return 'typed'
    if (value===invalid) return 'symbol'
    if (value===throwing) return 'throw'
    return 'other'
}

function root(n,policy,K,P,role) {
    const native=[P,,nested,alias,alias].slice(0,n)
    if (n && role==='receiver') native[n-1]=K
    return view(literal(native,'input'),policy)
}
export function evaluate(test,prior = a => a) {
    const {method,policy,n,role,slot,domains}=test
    const checks=new Map()
    const bases=new Map()
    return worlds(domains,({K,P}) => {
        if (role!=='receiver' && !bases.has(P)) bases.set(P,prior(root(n,policy,K,P,role)))
        const before=role==='receiver' ? prior(root(n,policy,K,P,role)) : bases.get(P)
        const args=roles[method].map((r,i) => i===slot ? K : defaults[r])
        // The same intrinsic failure at this call has one concrete identity
        // across the alternatives. Calls and sites are otherwise independent.
        const site=new Site(test.id)
        site.checks=checks
        const action=run(before,method,args,{site,source:test.id,ordinal:1})
        // This generator varies one argument position independently of P.
        return {action,owner:continued(action,method),args}
    })
}

// A copy result becomes the next receiver. A failed copy remains a failed
// result. All other calls leave the next step on their receiver, including
// a splice whose direct result is the batch. Keep both observable.
export const copies = new Set(['slice','concat','flat','with','toReversed','toSpliced','toSorted','sliceCount'])
function continued(action,name) {
    return copies.has(name) ? action.result : action.after
}

// Enumerate full words by extending each prefix once. Sharing evaluation of a
// common prefix does not merge worlds, choices or identical visible values.
function wordArguments(name,K,P) {
    switch (name) {
    case 'push': case 'unshift': return [P]
    case 'concat': return [K,nested]
    case 'fill': case 'fillCount': return [P,0,K]
    case 'splice': case 'toSpliced': return [K,1,P]
    case 'copyWithin': case 'copyWithinCount': return [1,0,K]
    case 'with': case 'setAt': return [K,P]
    case 'slice': case 'sliceCount': return [0,K]
    case 'includes': case 'indexOf': case 'lastIndexOf': return [P,K]
    case 'lastOffsetOf': return [P]
    case 'sort': case 'toSorted': return [typeof K==='number' ? (K<0 ? throwing : ascending) : K]
    default: return roles[name].length ? [K] : []
    }
}
// A proof may forget the equality of arguments in different positions.
// A relaxed row can rule out a deadline. It is never a feasible completion,
// a counterexample to safety, or part of the concrete coverage count.
// The word mapping uses each control at most once in one argument list.
// Form its distinct tuples independently of every predecessor instead of
// enumerating a second product for positions that are already independent.
function proofStep(parent,method,issue,concrete) {
    const cache=new Map()
    const mutations=copies.has(method) || mutators.has(method)
    const used=wordArguments(method,'K','P').filter(v => v==='K' || v==='P')
    const inputs=new Set([...parent.inputs,...used])
    const repeated=new Set([...parent.repeated,...used.filter(k => parent.inputs.has(k))])
    function* extra(live) {
        if (![...repeated].some(k => live.some(row => row.controls[k]!==live[0].controls[k]))) return
        const ids=live.map(r => r.id)
        const tuples=[], covered=new Map()
        for (const {result:{action:{before},args}} of live) {
            let tuple=tuples.find(t => args.every((v,i) => Object.is(v,t[i])))
            if (!tuple) tuples.push(tuple=args)
            if (!covered.has(before)) covered.set(before,new Set())
            covered.get(before).add(tuple)
        }
        for (const owner of parent.owners(ids)) {
            const done=covered.get(owner)
            for (const args of tuples) if (!done?.has(args)) yield issue(owner,args)
        }
    }
    function owners(ids) {
        if (!mutations) return parent.owners(ids)
        const key=ids.join(',')
        if (!cache.has(key)) {
            const live=ids.map(i => concrete[i])
            const values=new Set(live.map(r => r.result.owner))
            for (const r of extra(live)) values.add(r.owner)
            cache.set(key,values)
        }
        return cache.get(key)
    }
    return {extra,owners,inputs:mutations ? inputs : parent.inputs,repeated:mutations ? repeated : parent.repeated}
}

export function* words(depth = 3, alphabet = methods, domains = wordDomains) {
    for (const policy of views) {
        const roots=new Map(domains.P.map(P => [P,root(3,policy,null,P)]))
        const inputs=worlds(domains,({P}) => ({owner:roots.get(P),trace:[]}))
        function* visit(rows,prefix,parent) {
            for (const method of alphabet) {
                const program=[...prefix,method]
                const source=program.join('/')
                const checks=new Map()
                function issue(before,args) {
                    const site=new Site(source)
                    site.checks=checks
                    const action=run(before,method,args,{source,site,ordinal:program.length})
                    return {owner:continued(action,method),action,args}
                }
                const next=rows.map(({id,controls,result}) => {
                    const args=wordArguments(method,controls.K,controls.P)
                    const step=issue(result.owner,args)
                    return {id,controls,result:{...step,trace:[...result.trace,{method,action:step.action}]}}
                })
                const proof=proofStep(parent,method,issue,next)
                for (const {result} of next) result.independent=proof.extra
                yield {policy,program,rows:next}
                if (program.length<depth) yield* visit(next,program,proof)
            }
        }
        yield* visit(inputs,[],{inputs:new Set(['P']),repeated:new Set(),
            owners:ids => new Set(ids.map(i => inputs[i].result.owner))})
    }
}

// Reachable leaf witnesses for the §5.3 observer cross-product. The state
// is a real slot with independent status and loss, including flagged absence.
export function* leavesAtZero() {
    const status=bad('overlay')
    const data=[hole,undefined,NaN,'A',alias,original,skipped,nested]
    for (const value of data) for (const flag of [null,status]) {
        yield cell(value,'i','i',flag)
    }
    for (const flag of [null,status]) yield cell(original,'i','i',flag,original)
}
