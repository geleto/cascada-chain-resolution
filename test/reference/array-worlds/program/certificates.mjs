// A proof of independence from arbitrary host deliveries. Keep an opaque
// payload as one cell. A producer can emit any number of ordinary cells.
// An unclassified concat input can also deliver a managed Array with
// unplaced loss. A whole unknown layout can hide a rejection too.
// Only run operations which transport those symbols without inspecting them.
// Unsupported paths lose the proof. Concrete worlds still decide the answer.
import { M, Sequence, bad, call, command, copy, dense, failed, hole, leaves, literal, marker, mutators, occupied, version,
    run, view, visible } from '../index.mjs'
import { inputLabel, usesArgument, writeOp } from './inputs.mjs'

const opaque=Symbol('unknown value'), part=Symbol('open part'), layout=Symbol('open layout')
const array=v => v instanceof Sequence
const gap=c => c.data===part || c.data===layout
const open=a => view(literal([layout]),a.policy)
const diagnostic=bad('open diagnostic')
const exact=v => !failed(v) || !leaves(v.error).includes(diagnostic.error)
const scalar=v => v!==opaque && v!==part && v!==layout && (v===null || typeof v!=='object' || failed(v) && exact(v))
// A selected Array or record already has a handle. Only a deep
// observation such as export needs all of its descendants.
const direct=v => scalar(v) || array(v) || v instanceof Map
const complete=v => scalar(v) || array(v) && v.rejects.every(exact) &&
    v.tokens.every(t => t.causes.every(exact)) &&
    v.cells.every(c => complete(c.data) && exact(c.loss) && exact(c.flag))
// One bad member proves conversion failure even when a sibling can
// still add a cause. Unknown values also use Symbols in this interpreter.
const failsText=v => failed(v) || typeof v==='symbol' && scalar(v) ||
    array(v) && (v.tokens.length>0 || v.cells.some(c => failsText(visible(c))))
// A failed cut may collect the discarded payloads. Omitting insertions
// alone never inspects them.
const knownLoss=(a,[start,count]) => failed(start) && Number.isInteger(count) &&
    (count===0 || complete(a))
const modes={Complete:'complete',Stream:'prefix',Scatter:'ordered'}

// The minimum omits every variable part. A front cut or a deletion
// can preserve a fixed suffix even when it crosses an open region.
const minimum=a => a.cells.filter(c => !gap(c)).length
function retainTail(a,count) {
    const n=Math.min(a.length-a.cells.findLastIndex(gap)-1,count)
    if (n<=0 || a.tokens.length) return open(a)
    return copy(a,[...open(a).cells,...a.cells.slice(-n)])
}

// Keep only the definite prefix of an edit before an open region.
// The rest can contain an unknown number of cells and unplaced losses.
function retainHead(a,cells) {
    return call(copy(a,cells),'concat',open(a))
}

// Only for a known failed control destroying every candidate. A
// hidden member can enlarge the failure but cannot remove its cause.
function lossInputs(a) {
    return version(a,{cells:a.cells.map(c => complete(c.data) ? c : {...c,data:diagnostic})})
}

// A positive index must be before the first open part. A negative one
// must be within the fixed suffix. Keep an actual hole distinct from a
// variable-width part even when the point value would be undefined.
const clearCut=(a,key) => !(key>=0 ? a.cells.slice(0,key) : a.cells.slice(key)).some(gap)
function point(a,key) {
    if (!Number.isInteger(key) || !clearCut(a,key<0 ? key : key+1)) return opaque
    return visible(a.cells.at(key))
}
function selected(a,keys=[]) {
    for (const key of keys) {
        if (a===opaque) return opaque
        if (failed(a)) return a
        if (scalar(a)) return bad('broken prefix')
        if (typeof key!=='string' && typeof key!=='number') return opaque
        if (a instanceof Map) a=a.get(String(key))
        else if (key==='length') a=a.cells.some(gap) ? opaque : a.length
        else if (Number.isInteger(+key) && +key>=0 && String(+key)===String(key)) a=point(a,+key)
        else return opaque
    }
    return a
}

// A binding can survive with neither coordinate known. Match the same
// issued occurrence in the symbolic Array, never the sampled payload.
function member(a,{byWorld}) {
    const tag=byWorld.values().next().value.tag
    if (tag===undefined) return
    for (const item of byWorld.values()) if (item.tag!==tag) return
    const slot=a.cells.findIndex(c => !gap(c) && c.tag===tag)
    if (slot>=0) return slot
}

// Test the grant on the original binding. Losing even one sampled
// receipt can change all later pull numbers.
function reader(a,name,identified) {
    const last=a.cells.findLastIndex(gap)
    const terminalKnown=a.tokens.length>0 || a.rejects.length>0 || !a.cells.some(c => c.data===layout)
    const fixed=last<0
    const definite=a.cells.flatMap((c,i) => gap(c) ? [] : [i])
    const end=a.cells.findIndex(c => gap(c) || a.policy==='prefix' && c.loss)
    const limit=end<0 ? a.length : end
    const first=a.policy==='prefix' ? Math.min(limit,...a.tokens.map(t => t.gap)) : limit
    const known=complete(a)
    return (values,bound) => {
        const slots=[]
        for (const [j,binding] of bound.entries()) {
            if (!fixed && a.policy==='complete') break
            const index=values[name+'.'+j+'.source.index0']?.value
            if (Number.isInteger(index) && (fixed || index<first)) {
                slots.push(index)
                continue
            }
            const slot=member(a,binding)
            if (!fixed) {
                if (a.policy!=='ordered' || slot===undefined) break
                const before=definite.indexOf(slot), after=definite.length-before-1
                // The indexed rank cannot exceed M-after-1. All
                // unplaced evidence follows the last indexed slot.
                if (binding.first>before || binding.end<M-after) break
            }
            slots.push(slot)
        }
        return field => {
            const [pull,kind,fieldName]=field.split('.')
            const i=slots[pull]
            if (!fixed && i===undefined) return false
            if (kind==='value') return known || i!==undefined && identified(visible(a.cells[i]))
            if (fixed || !kind) return true
            const key=kind==='source' ? fieldName : kind
            if (key==='present' || key==='errorPosition' || key==='structuralError') return true
            // A guaranteed neighbour can prove a negative flag while
            // both the forward and reverse coordinates still vary.
            if (key==='first' && i>definite[0] || key==='last' && i<definite.at(-1)) return true
            if (i<first) return ['index','index0','metadata','first'].includes(key)
            return i>last && (kind==='source' || terminalKnown) && ['last','revindex','revindex0'].includes(key)
        }
    }
}

// An untyped Error obstructs every comparison that a hidden input
// could change. If the search still gives a definite result it has
// skipped the unknowns or found a decisive match independently.
function search(a,op,[needle,...rest],comparable) {
    if (rest.length && !Number.isInteger(rest[0])) return opaque
    if (a.cells.some(gap)) {
        const [from=0]=rest
        const range=from===0 ? a.cells : from<0 ? a.cells.slice(from) : []
        if (op==='includes' && scalar(needle) && !failed(needle) &&
            (!from || !range.some(gap)) && range.some(c => visible(c)===needle)) return true
        return opaque
    }
    const cells=a.cells.map(c => comparable(visible(c)) ? c : {...c,data:diagnostic})
    const result=call(version(a,{cells}),op,comparable(needle) ? needle : diagnostic,...rest)
    return exact(result) ? result : opaque
}

export function certificates(input,plan,known,policy,position,choice) {
    const holders=new Map(), evidence=new Set()
    const answers=new Set(), effects=new Set(), publications=new Set()
    const readers=new Map(), quiet=new Set()
    // A placeholder for many cells may turn a real write into a no-op
    // or vice versa. A known handle alone cannot prove identity.
    const uncertainIdentity=new Set()
    const comparable=v => v!==opaque && !uncertainIdentity.has(v)
    const identified=v => direct(v) && comparable(v)
    const get=id => holders.has(id) ? holders.get(id) : opaque
    const received=new Map()
    function decode(x,name,supplied=false) {
        if (!x || typeof x!=='object') return x
        if (x.control) {
            if (x===position) return decode(choice)
            if (!known.has(x.control)) return opaque
            if (!received.has(x.control)) {
                const v=input.controls[x.control].value
                received.set(x.control,decode(v,inputLabel(input.controls,x.control,v),true))
            }
            return received.get(x.control)
        }
        if (x.error) return bad('leaf:'+x.error)
        // A supplied reference captured its holder at delivery. Preserve
        // the surrounding literal shape without re-reading that holder.
        if (x.from) return supplied ? opaque : selected(get(x.from),x.path)
        if (x.$==='hole') return hole
        if (x.$==='undefined') return undefined
        if (x.$==='symbol') return Symbol(x.name)
        if (x.$==='infinity') return Infinity
        if (x.$ || x.alias || x.label || x.compare) return opaque
        if (Array.isArray(x)) return literal(x.map((v,i) => decode(v,name+'.'+i,supplied)),name)
        return new Map(Object.entries(x).map(([k,v]) => [k,decode(v,name+'.'+k,supplied)]))
    }
    for (const {id,command:instruction,input:initial,ordinal,issuer} of plan) {
        if (!instruction) {
            const v=decode(initial,'original.'+id)
            holders.set(id,array(v) ? view(v,policy) : v)
            continue
        }
        const [,op,source,...raw]=instruction
        const base=get(source)
        // Read operands before changing their own holder.
        const decoded=raw.map((x,i) => decode(x,id+'.arg'+i))
        // Preserve the occurrence labels of the concrete issuance.
        const apply=(a,method,args) => run(a,method,args,{source:id,ordinal})
        // A known publication need not have a known write list. A
        // no-op must also preserve a known predecessor identity.
        const publish=(after,allWrites=true) => {
            holders.set(source,after)
            if (after!==base || comparable(base)) {
                publications.add(id)
                if (allWrites) effects.add(id)
            }
        }
        if (writeOp(op)) {
            holders.set(source,opaque)
            evidence.delete(source)
        }
        let result=opaque
        if (op==='capture' || op==='receive' || op==='open') {
            const keys=(op==='open' ? raw[0]?.path : raw[0]) ?? []
            result=selected(base,keys.map(k => decode(k)))
            if (array(result) && raw[1]) result=view(result,modes[raw[1]])
            if (op==='open' && array(result)) readers.set(id,reader(result,id,identified))
        } else if (op==='read' || op==='move') {
            result=selected(base,decoded)
        } else if (op==='set') {
            const path=Array.isArray(raw[0]) ? raw[0] : [raw[0]]
            const key=path[0]
            const v=decoded[1]
            if (!path.length) {
                holders.set(source,v)
                if (identified(v)) publications.add(id)
            }
            else if (path.length===1 && base instanceof Map && typeof key==='string' && key!=='then')
                publish(new Map(base).set(key,v))
            else if (path.length===1 && array(base) && !base.cells.some(gap)) {
                const at=decode(key)
                if (scalar(at)) publish(apply(failed(at) ? lossInputs(base) : base,'assign',[at,v]).after)
            }
        } else if (op==='resize!' && array(base) && !base.cells.some(gap)) {
            const [n]=decoded
            // An exact cut transports retained payloads without observing
            // them. A failed resize can consume their causes instead.
            if (Number.isInteger(n) && n>=0 && n<=M || failed(n) && complete(base)) {
                const r=apply(base,'resize',[n])
                publish(r.after)
                result=r.result
            } else if (n===opaque) publish(open(base),false)
        } else if (op==='flag' && base instanceof Map && typeof decoded[0]==='string') {
            const [key,cause]=decoded
            if (failed(cause)) {
                publish(new Map(base).set(key,cause))
                result=cause
            }
        } else if (op==='has' || op==='errors' || op==='export' || op==='poisoned') {
            const v=selected(base,decoded)
            if (complete(v) || op==='has' && (failed(v) || !raw.length && evidence.has(source) ||
                array(v) && (v.tokens.length || v.rejects.length ||
                v.cells.some(c => c.loss || failed(visible(c))))) ||
                op==='poisoned' && array(v)) answers.add(id)
        } else if (array(base) && mutators.has(op)) {
            result=run(base,op,[],{bang:false}).result
        } else if (array(base)) {
            const args=decoded.filter((_,i) => usesArgument(op,i))
            const fixed=!base.cells.some(gap)
            if (['splice!','toSpliced','sliceCount'].includes(op) && !failed(args[0]) && failsText(args[0]))
                args[0]=diagnostic
            const [k]=args
            switch (op) {
            case 'same':
                if (array(k) && comparable(base) && comparable(k)) answers.add(id)
                break
            case 'missing':
                // D11 fixes the indexed loss role, regardless of which
                // diagnostic supplies its eventual contents.
                publish(version(base,{cells:[...base.cells,marker(diagnostic,id)]}))
                if (fixed) answers.add(id)
                break
            case 'entry': {
                let after=apply(base,'push',[args[1]]).after
                if (fixed) {
                    answers.add(id+'.push')
                    answers.add(id+'.reserved')
                }
                const signal=args[2]
                if (direct(signal)) answers.add(id+'.signal')
                if (known.has(issuer.control)) {
                    answers.add(id)
                    if (direct(signal)) result=failed(signal) ? signal : undefined
                }
                if (k!==1) {
                    const extra=issuer===position ? Array(choice).fill(opaque) :
                        !known.has(issuer.control) || signal===opaque ? [part] :
                        !failed(signal) && signal ? ['second'] : []
                    if (extra.length) after=run(after,'push',extra,{source:id+'.reserved',ordinal}).after
                }
                publish(after,k===1 || issuer===position || known.has(issuer.control) && signal!==opaque)
                break
            }
            case 'lengthKey':
                if (fixed) result=point(base,-1)
                break
            case 'with':
                if (fixed && (Number.isInteger(k) || failed(k)))
                    result=apply(failed(k) ? lossInputs(base) : base,op,args).result
                else if (!fixed && !base.tokens.length && Number.isInteger(k) && k>=0) {
                    const front=base.cells.findIndex(gap)
                    result=k<front ? apply(base,op,args).result : retainHead(base,base.cells.slice(0,front).map(dense))
                }
                break
            case 'toSpliced': case 'sliceCount':
                if (fixed && (args.slice(0,2).every(Number.isInteger) || knownLoss(base,args)))
                    result=apply(base,op,args).result
                break
            case 'join':
                if (base.length<=1 && complete(base)) result=call(base,op)
                else if (failsText(base)) result=diagnostic
                break
            case 'includes': case 'indexOf': case 'lastIndexOf': case 'lastOffsetOf':
                result=search(base,op,args,comparable)
                break
            case 'concat':
                result=apply(base,op,args.map(v => v===opaque ? literal([layout]) : v)).result
                break
            case 'at': result=point(base,k); break
            case 'slice':
                // A cut reached from its own end crosses no variable
                // region. Preserve the region intact when selected, even
                // on a whole copy. Ordinary D26 ties apply at both ends.
                if (fixed && args.every(scalar)) {
                    const canFail=args.some(x => failed(x) || typeof x==='symbol' || typeof x==='bigint')
                    result=apply(canFail ? lossInputs(base) : base,op,args).result
                } else if (args.every(x => x===undefined || Number.isInteger(x) && clearCut(base,x)))
                    result=apply(base,op,args).result
                else if (!fixed && args.length===1 && Number.isInteger(k) && k>=0)
                    result=retainTail(base,minimum(base)-k)
                break
            case 'flat':
                if (!base.length || fixed && k===0) result=apply(base,op,[0]).result
                else if (fixed && (k===1 || k===undefined) && base.cells.every(c => c.data!==opaque))
                    result=apply(base,op,[1]).result
                else if (k===1 || k===undefined) result=open(base)
                break
            case 'toReversed': result=call(base,op); break
            case 'pop!': case 'shift!': case 'reverse!': case 'push!': case 'unshift!': case 'splice!': {
                if (!fixed && (op==='pop!' || op==='shift!')) {
                    result=point(base,op==='pop!' ? -1 : 0)
                    break
                }
                if (op==='splice!') {
                    const decided=args.slice(0,2).every(Number.isInteger)
                    if (!fixed || !decided && !knownLoss(base,args)) {
                        if (decided) result=open(base)
                        let after=open(base)
                        if (!fixed && decided && args.length>1) {
                            const left=k<0 ? Math.min(-k,minimum(base)) : minimum(base)-k
                            after=retainTail(base,left-Math.max(0,args[1]))
                            // Zero removed and zero inserted still writes length.
                            if (args[1]<=0 && args.length===2) after=version(base)
                        }
                        publish(after,false)
                        break
                    }
                }
                const r=apply(base,op.slice(0,-1),args)
                if (fixed || op==='push!' || op==='unshift!') publish(r.after)
                // At most one occupied cell can be the unmoved centre.
                else if (op==='reverse!' && base.cells.filter(c => !gap(c) && occupied(c)).length>=2)
                    publish(r.after,false)
                else holders.set(source,r.after)
                if (fixed || op==='reverse!') result=r.result
                break
            }
            case 'flag': case 'repair':
                if (fixed && !args.length && op==='repair') {
                    publish(apply(base,'repair',[]).after)
                    result=undefined
                } else if (fixed && Number.isInteger(k) && k>=0 && k<base.length &&
                    (op==='flag' || args.length===1 && complete(base.cells[k].data))) {
                    const cause=args[1]===opaque ? diagnostic : args[1]
                    const r=command(base,[k],op,[cause])
                    publish(r.after)
                    result=r.result
                }
                break
            case 'fill!': case 'fillCount!': case 'copyWithin!': case 'copyWithinCount!': {
                // Fixed edits preserve gap evidence even when their
                // unresolved controls prevent every position proof.
                if (base.tokens.length) evidence.add(source)
                const decided=args.slice(op.startsWith('fill') ? 1 : 0).every(Number.isInteger)
                if (decided) answers.add(id)
                if (fixed && decided) {
                    const r=apply(base,op.slice(0,-1),args)
                    publish(r.after)
                    result=r.result
                } else if (!fixed && !base.tokens.length && op==='fill!') {
                    const [,start=0,end=Infinity]=args
                    if (Number.isInteger(start) && start>=0 && (end===Infinity || Number.isInteger(end))) {
                        const stop=Math.min(base.cells.findIndex(gap),end<0 ? minimum(base)+end : end)
                        const head=base.cells.slice(0,Math.max(0,stop))
                        const r=apply(copy(base,head),'fill',[k,start])
                        const after=retainHead(base,r.after.cells)
                        if (r.changed) publish(after,false)
                        else holders.set(source,after)
                    }
                }
                break
            }
            case 'sort!': case 'toSorted':
                if (fixed && base.length<=1 ||
                    complete(base) && base.cells.filter(c => c.present && visible(c)!==undefined).length<=1) {
                    const r=run(base,op==='sort!' ? 'sort' : op)
                    if (op==='sort!') publish(r.after)
                    result=r.result
                    quiet.add(id)
                } else if (!args.length || args[0]===undefined || raw[0]?.control && !known.has(raw[0].control))
                    quiet.add(id)
                break
            }
            // Ordinary host failures cannot veto these copies. Preserve
            // the new handle even when no individual cell is proved.
            if (result===opaque && ['slice','sliceCount','toSpliced','with'].includes(op)) result=open(base)
        }
        if (op==='reverse!' || op==='fill!') {
            const after=get(source)
            if (array(after) && after.cells.some(gap) && !publications.has(id)) {
                // A no-op on a one-cell placeholder can hide a write.
                // Keep the uncertainty off earlier captures of the base.
                const next=after===base ? version(after) : after
                uncertainIdentity.add(next)
                holders.set(source,next)
                if (result===after) result=next
            }
        }
        holders.set(id,result)
        // Opening a cursor is a request for field proofs, not a result
        // question. Keep testing each bounded selector for that reader.
        // A mutator's own receiver handle is issued unconditionally.
        // Reading its identity through another holder requires the write.
        if (op!=='open' && (identified(result) || array(result) && writeOp(op) && result===get(source)))
            answers.add(id)
    }
    return {answers,effects,publications,readers,quiet}
}
