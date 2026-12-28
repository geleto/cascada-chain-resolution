// The axes depend only on the program, never on a hidden delivery.
// Public controls are ordinary host inputs. Rejection has no D32 skip
// permission. A concrete closed test may supply choices. The raw-input sampler is
// separately identified and cannot certify a universal timing result.
import { copies, roles as methodRoles } from '../grammar.mjs'
import { methods, mutators } from '../index.mjs'
import { sameEncoding } from '../worlds.mjs'
export const writeOp=op => op.endsWith('!') || ['set','delete','flag','repair','repairCall','scoped','entry','missing'].includes(op)
// A controlled call of the wrong kind and surplus arguments never
// consume these inputs. Use only after establishing an Array receiver.
export function usesArgument(op,index) {
    const bang=op.endsWith('!'), method=bang ? op.slice(0,-1) : op
    if (!methods.includes(method)) return true
    if (mutators.has(method)!==bang) return false
    return ['push','unshift','splice','toSpliced','concat'].includes(method) ||
        index<methodRoles[method].length
}

const paths=new Set(['read','move','capture','receive','open','has','errors','poisoned','export','repair'])
export function instructions({commands,parked,before,after,schedule}) {
    return [...commands,...parked ?? [],
        ...schedule.flatMap(k => [...before?.[k] ?? [],...after?.[k] ?? []])]
}

export function mentions(v,name) {
    return v && typeof v==='object' &&
        (v.control===name || Object.values(v).some(x => mentions(x,name)))
}
function roles(p,name) {
    const set=new Set()
    if (mentions(p.initial,name)) set.add('payload')
    for (const [id,op,,...args] of instructions(p)) {
        const method=op.endsWith('!') ? op.slice(0,-1) : op
        const scope=op==='scoped' ? 1 : op==='repairCall' ? 0 : -1
        const key=Array.isArray(args[0]) ? args[0].at(-1) : args[0]
        for (const [i,v] of args.entries()) {
            if (!mentions(v,name)) continue
            if (op==='entry') set.add(['length','payload','condition'][i])
            else if (op==='missing' || op==='flag' && i===1) set.add('diagnostic')
            else if (paths.has(op) ||
                ['set','delete','flag'].includes(op) && i===0 || scope===i) set.add('bracket')
            else if (op==='set' && key==='length' && p.keyForm?.[id]!=='computed') set.add('length')
            else if (op==='set' || op==='same' || v.control!==name) set.add('payload')
            else {
                const m=scope<0 ? method : args[scope+1]
                const j=scope<0 ? i : i-scope-2
                const role=methodRoles[m]?.[j] ?? (m==='concat' ? 'part' : 'value')
                set.add(role==='value' || role==='separator' ? 'payload' :
                    role==='compare' ? 'comparator' :
                    ['part','depth','needle','length'].includes(role) ? role : 'numeric')
            }
        }
    }
    return set
}

// Candidates are independent holders established by the issuing prefix.
// Avoid manufacturing a dependency through the result of the same input.
function references(p) {
    const independent=new Set()
    function ready(v) {
        // A shared label can include the very input we are varying. Only
        // suggest independent producers when that fact is established.
        return !v || typeof v!=='object' || (!v.control && !v.alias && (!v.from || independent.has(v.from)) &&
            Object.values(v).every(ready))
    }
    for (const [id,v] of Object.entries(p.initial)) if (ready(v)) independent.add(id)
    const result=[]
    for (const [id,op,source,...args] of [...p.commands,...p.parked ?? []]) {
        const eligible=independent.has(source) && ready(args)
        if (!eligible && writeOp(op)) independent.delete(source)
        if (p.discard?.includes(id)) continue
        if (!eligible) {
            // A pure result can replace a formerly independent holder.
            independent.delete(id)
            continue
        }
        independent.add(id)
        if (copies.has(op) || op==='splice!' || op==='capture' || op==='receive') result.push({from:id,path:[]})
    }
    // A suggested reference must be independent at *every* possible
    // delivery cut. Exclude holders rewritten around deliveries, including
    // the final cut used to model a never-settling control. Explicit inputs
    // still capture the exact version at their own cut.
    for (const k of p.schedule) for (const [id,op,source] of [...p.before?.[k] ?? [],...p.after?.[k] ?? []]) {
        if (!p.discard?.includes(id)) independent.delete(id)
        if (writeOp(op)) independent.delete(source)
    }
    return result.filter(x => independent.has(x.from))
}

const undef={$:'undefined'},invalid={$:'symbol',name:'invalid'}
const sampleLimit=256

// A public callback exposes its allowance and pushes already issued.
// Its future instructions are separate from choices for the input it
// awaits. The first push spends one position.
export function entryPlan([id,,,limit]) {
    // For small finite declarations check every possible remaining
    // count. A larger allowance can still give counterexamples.
    const widths=limit<=sampleLimit ? Array.from({length:limit},(_,i) => i) : null
    return {control:id+'.remaining',widths}
}

// null selects the real callback. Other rows represent compatible
// completions of the open producer. A selected payload can fail without
// a missing contribution. Only a separate proof may use agreement here.
export function emissions({control,widths}) {
    if (widths?.length===1) return [null]
    return [null,[],...(widths ?? [0,1]).slice(1).flatMap(n => [
        Array(n).fill('second'),Array(n).fill({error:control})
    ])]
}

const clipped=new Set(['signed','from','target','count','start','end','threshold'])

// On the public untyped input grammar these positions consume a key or
// ToInteger coordinate only. Every hit, each strict overrun, undefined,
// invalid conversion and rejection has a representative in alternatives.
// A payload, a resizer or a receiver of uncertain width gets no such proof.
export function boundedSelector(op,index,width,axis,choices) {
    if (!axis) return false
    const path=op==='set' || op==='delete'
    if (path ? index!==0 : !clipped.has(methodRoles[op.replace(/!$/,'')]?.[index])) return false
    // A closed set of integer cuts needs no representatives outside it.
    if (choices?.every(Number.isInteger)) return true
    if (width===undefined || width>sampleLimit) return false
    // A reference can append several cells even when its spelling
    // contributed just one to the sampler. Check the actual domain.
    const values=new Set(axis)
    for (let i=0;i<=width+1;i++) if (!values.has(i) || !path && !values.has(-i)) return false
    return true
}

// The depth axis visits every expansion boundary of an unshared
// literal up to three Array levels, including discovery at an Error.
export function boundedDepth(x,levels=3) {
    if (Array.isArray(x)) return levels>0 && x.every(v => boundedDepth(v,levels-1))
    return !x || typeof x!=='object' || Boolean(x.error || x.$)
}

function thresholds(p) {
    const cuts=new Set([0,1,2,3,4,5])
    const add=i => {
        if (!Number.isSafeInteger(i) || i<0 || i>sampleLimit) return
        cuts.add(i)
        cuts.add(i+1)
        if (i) cuts.add(i-1)
    }
    // A sampler can grow past its initial length before the first
    // unknown cut. Include interior positions as well as both boundaries.
    let width=0
    for (const v of Object.values(p.initial)) if (Array.isArray(v)) width=Math.max(width,v.length)
    for (const [,op,,...args] of instructions(p)) {
        const offset=op==='scoped' ? 3 : op==='repairCall' ? 2 : 0
        const method=offset ? args[offset-1] : op.replace(/!$/,'')
        const operands=args.slice(offset)
        switch (method) {
        case 'push': case 'unshift': width+=operands.length; break
        case 'splice': case 'toSpliced': width+=Math.max(0,operands.length-2); break
        case 'concat': width+=operands.reduce((n,x) => n+(Array.isArray(x) ? x.length : 1),0); break
        case 'growBy': case 'growTo':
            if (Number.isSafeInteger(operands[0]) && operands[0]>0) {
                width=method==='growTo' ? Math.max(width,operands[0]) : width+operands[0]
            }
            break
        case 'set':
            if (args[0]==='length' && Number.isSafeInteger(args[1])) width=Math.max(width,args[1])
            break
        }
        const path=paths.has(op) || ['set','delete','flag'].includes(op)
        const keys=path ? op==='set' || op==='flag' ? [args[0]] : args : operands.filter((_,i) =>
            clipped.has(methodRoles[method]?.[i]))
        for (const k of keys.flat()) {
            if (typeof k==='number' || typeof k==='string') add(Math.abs(Number(k)))
        }
    }
    for (let i=0;i<=Math.min(width,sampleLimit)+1;i++) cuts.add(i)
    return [...cuts].sort((a,b) => a-b)
}

function alternatives(name,p,positive,refs) {
    const answer=[]
    const add=(...values) => answer.push(...values)
    const uses=roles(p,name)
    for (const role of uses) switch (role) {
    case 'condition': add(0,1); break
    case 'diagnostic': break
    case 'length': add(...positive,2.5,-1,invalid); break
    case 'bracket': add(...positive,'1','01','length',-1,null); break
    case 'numeric':
        add(...positive,...positive.slice(1).map(x => -x),undef,invalid,{$:'infinity'})
        break
    case 'comparator': add({compare:'ties'},{compare:'throw'},{compare:'numeric'},undef,4); break
    case 'depth': add(0,1,2,3,-1,{$:'infinity'},invalid); break
    case 'part':
        add([],['other'],['x','y'],[1,2,3,4,5],[{$:'hole'},{error:'E'}],['A'],[7],42,'X',invalid,...refs)
        for (const n of positive) if (n>2) add(Array.from({length:n},(_,i) => i))
        break
    case 'needle': add(0,7,'X','A','B','Z',undef,...Object.values(p.initial).flat().filter(x =>
        typeof x==='number' || typeof x==='string')); break
    case 'payload':
        add(0,7,'A','X',undef,invalid,[],[1,2],[{error:'F'}],...refs)
        break
    }
    if (!uses.size) add(0)
    add({error:'E'},{error:'other-'+name})
    return answer.filter((x,i) => answer.findIndex(y => sameEncoding(x,y))===i)
}
export const unresolved=control => ['held','reject','never'].includes(control.delivery)
export function domains(p) {
    const axes={}, positive=thresholds(p), refs=references(p)
    for (const [name,control] of Object.entries(p.controls)) {
        if (!unresolved(control)) axes[name]=[control.value]
        else axes[name]=control.choices ?? alternatives(name,p,positive,refs)
    }
    return axes
}

// Different literal choices can supply different managed identities.
// A reference or alias keeps the identity of its own captured producer.
export function inputLabel(controls,name,value) {
    const choices=controls[name].choices
    const index=choices?.findIndex(x => sameEncoding(x,value))
    return 'input.'+name+(index>0 ? '#'+index : '')
}

export function select(axes,name,control) {
    const index=axes[name].findIndex(x => sameEncoding(x,control.value))
    if (index<0 && control.choices) throw Error('Delivery outside the declared domain for '+name)
    return index
}

// The plan records deliveries, not the implementation’s waiting graph.
// Each issued command remains a question at all subsequent checkpoints.
export function steps(p) {
    const phases=[]
    const append=(when,commands=[],settle) => phases.push({when,commands,settle})
    const issue=(prefix,cmds) => {
        append(prefix+'issue',cmds)
        append(prefix+'drained')
    }
    issue('',p.commands)
    if (p.parked) issue('parked.',p.parked)
    for (const k of p.schedule) {
        if (p.before?.[k]) append(k+'.before',p.before[k])
        append(k,[],k)
        if (p.after?.[k]) issue(k+'.',p.after[k])
    }
    return phases
}
