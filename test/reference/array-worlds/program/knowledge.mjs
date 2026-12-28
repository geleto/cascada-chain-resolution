// Dependencies belong to issued versions. Updating a holder later cannot
// rewrite a question already asked of the old version. Use the same command
// order and cuts as the concrete interpreter, independent of delivery values.
import { certificates } from './certificates.mjs'
import { SAMPLE } from '../index.mjs'
import { boundedDepth, boundedSelector, usesArgument, writeOp } from './inputs.mjs'

// One normalized position may stand for its whole input. A second
// position or a raw use removes that certificate on this lineage.
function record(state,k,selector) {
    if (state.inputs.has(k) && state.inputs.get(k)!==selector) selector=null
    state.inputs.set(k,selector)
}
const extend = (target,source) => {
    for (const [k,selector] of source?.inputs ?? []) record(target,k,selector)
    for (const p of source?.positions ?? []) target.positions.add(p)
}
const fresh = () => ({inputs:new Map(),positions:new Set()})
const isRecord = x => x && typeof x==='object' && !Array.isArray(x) &&
    !(x.control || x.from || x.label || x.alias || x.compare || x.error || x.$)
const keyed = new Set(['read','move','has','errors','poisoned','export'])
export function provenance(input,{plan,before,deliveries},policy,axes) {
    const questions=new Map(), published=new Map(), labels=new Map()
    const resolve=(id,cut) => published.get(before(id,cut))?.get(id)
    // Trace an alias through the labelled input at its original cut. The
    // label may be nested or cyclic, and the original holder can change.
    function dependencies(value,state,cut,normalized=false,seen) {
        if (!value || typeof value!=='object') return
        if (value.control) {
            record(state,value.control,normalized ? value : null)
            if (value.position) state.positions.add(value)
        } else if (value.from) extend(state,resolve(value.from,cut))
        else if (value.alias || value.label) {
            const name=value.alias ?? value.label
            seen??=new Set()
            if (seen.has(name)) return
            seen.add(name)
            if (value.label) labels.set(name,{data:value.value,cut})
            const ref=labels.get(name)
            if (ref) dependencies(ref.data,state,ref.cut,false,seen)
        } else for (const v of Object.values(value)) dependencies(v,state,cut,false,seen)
    }
    const hosts=[]
    for (const item of plan) {
        const {id,command,ordinal}=item
        if (!command) {
            const state=fresh()
            // A literal record is already available. Its identity and a
            // named placement do not consume pending sibling deliveries.
            if (isRecord(item.input)) {
                state.fields=new Map()
                state.identity=fresh()
                for (const [k,v] of Object.entries(item.input)) {
                    const field=fresh()
                    dependencies(v,field,ordinal)
                    state.fields.set(k,field)
                    extend(state,field)
                }
            } else dependencies(item.input,state,ordinal)
            if (Array.isArray(item.input)) {
                state.width=item.input.length
                state.fields=new Map([['length',fresh()]])
                state.boundedDepth=boundedDepth(item.input)
            }
            published.set(item,new Map([[id,state]]))
            continue
        }
        const [,op,source,...args]=command
        const method=op==='scoped' ? args[2] : op==='repairCall' ? args[1] : op
        if (['sort!','toSorted','sort','host'].includes(method)) hosts.push(item)
        const base=resolve(source,ordinal)
        const reset=(op==='set' || op==='delete') && Array.isArray(args[0]) && !args[0].length
        const whole=(op==='capture' || op==='receive') && !args[0]?.length ||
            (op==='read' || op==='move') && !args.length
        const state=fresh()
        const field=base?.fields?.get(args[0])
        const indexWrite=op==='set' && !Array.isArray(args[0]) &&
            (args[0]!=='length' || input.keyForm?.[id]==='computed')
        const compared=op==='same' && args[0]?.from && !args[0].path?.length &&
            resolve(args[0].from,ordinal)?.identity
        if (base?.identity && compared) {
            // The identical issued record is equal to itself even if
            // its relationship to an earlier version still depends on P.
            if (base.identity!==compared) {
                extend(state,base.identity)
                extend(state,compared)
            }
        } else if (!reset) extend(state,keyed.has(op) && field ? field : base)
        for (const [i,v] of args.entries()) {
            if (base?.identity && compared && i===0) continue
            if (base?.width!==undefined && !usesArgument(op,i)) continue
            // On an empty Array there is no destination for the payload.
            if (base?.width===0 && (indexWrite || op==='with') && i===1) continue
            const depth=op==='flat' && i===0 && base?.boundedDepth
            const name=v?.control
            dependencies(v,state,ordinal,depth || boundedSelector(op,i,base?.width,axes[name],input.controls[name]?.choices))
        }
        // Only a whole capture keeps all the predecessor's proofs. Derive
        // new ones for the published receiver and the direct result separately.
        const output=new Map()
        published.set(item,output)
        if (whole) Object.assign(state,base)
        const observes=['has','errors','poisoned','export'].includes(op)
        if (observes || op==='loopLength' || op==='read' || op==='move') {
            if (base?.computed) state.computed=base.computed
        }
        if (['slice','sliceCount','toReversed','toSorted','with'].includes(op)) state.width=base?.width
        if (op==='concat' && base?.width!==undefined) {
            let width=base.width
            for (const v of args) {
                if (Array.isArray(v)) width+=v.length
                else if (v?.from && !v.path?.length && resolve(v.from,ordinal)?.width!==undefined)
                    width+=Math.max(1,resolve(v.from,ordinal).width)
                else { width=undefined; break }
            }
            state.width=width
        }
        if (op==='slice') {
            state.cuts=[...base?.point ? [] : base?.cuts ?? [],id]
            if (args[0]?.from && args[0].path?.at(-1)==='length') state.computed=id
            else if (base?.computed) state.computed=base.computed
        }
        if ((op==='at' || (op==='read' || op==='move') && args.length===1 && args[0]!=='length') &&
            base?.cuts && !base.point) {
            state.cuts=base.cuts
            state.point=id
        }
        if (op==='lengthKey') state.key=id
        if (op==='flat') state.depth=id
        const fixed=['copyWithin!','copyWithinCount!','fill!','fillCount!'].includes(op)
        if (fixed && (base?.copy || op.startsWith('copyWithin'))) state.copy=[...base?.copy ?? [],id]
        if (base?.copy && (['slice','sliceCount','toReversed','reverse!'].includes(op) ||
            op==='concat' && args.every(x => Array.isArray(x) && !x.length))) state.copy=base.copy

        const question={...state,op,args,source}
        if (op==='open' && !args[0]?.path?.length || op==='loopLength' || op==='read' && args[0]==='length')
            question.depth=base?.depth
        if (base?.key && !reset) question.key=base.key
        // Replacing a root releases the old value. Only a comparison
        // with that predecessor still needs both versions.
        if (reset) {
            const comparison=fresh()
            extend(comparison,base?.identity ?? base)
            extend(comparison,state)
            question.change=Symbol(id+'.identity')
            questions.set(question.change,comparison)
        }
        if (op==='entry') question.seal=item.issuer.control
        else if (!reset && base?.seal) question.seal=base.seal
        if (op==='has' || op==='errors' || op==='export') {
            question.cuts=base?.cuts
            question.point=base?.point
            question.copy=base?.copy
        }
        questions.set(id,question)
        // Scalar projections consume the shape proof here. They cannot
        // transfer it to a new query on the scalar, or to a removed batch.
        const plain={inputs:state.inputs,positions:state.positions}
        if (writeOp(op)) {
            let after={...state}
            if (op==='entry') {
                // The producer's receiver depends on issued values and
                // remaining output. Only its direct result needs the seal.
                after=fresh()
                extend(after,base)
                questions.set(id+'.push',base)
                questions.set(id+'.reserved',base)
                dependencies(args[1],after,ordinal)
                const {issuer}=item
                const signal=fresh()
                dependencies(args[2],signal,ordinal)
                if (args[2]?.from) signal.seal=resolve(args[2].from,ordinal)?.seal
                questions.set(id+'.signal',signal)
                if (args[0]!==1) {
                    const counts=issuer.widths ? issuer : null
                    record(after,issuer.control,counts)
                    record(question,issuer.control,counts)
                }
                if (base?.width!==undefined && Number.isInteger(args[0])) after.width=base.width+args[0]
            }
            if (base?.identity && op==='set' && typeof args[0]==='string' && args[0]!=='then') {
                const value=fresh()
                dependencies(args[1],value,ordinal)
                after.fields=new Map(base.fields).set(args[0],value)
                after.identity=fresh()
            }
            // A mutation scoped below a known record key leaves
            // captures of its siblings independent of the call.
            if (base?.identity && (op==='repairCall' || op==='scoped' && args[0]>0)) {
                const path=op==='scoped' ? args[1] : args[0]
                const key=Array.isArray(path) ? path[0] : path
                if (typeof key==='string' || typeof key==='number') {
                    after.fields=new Map(base.fields)
                    after.fields.delete(String(key))
                }
            }
            if (base?.identity && field && (op==='flag' || op==='repair' && args.length===1)) {
                // Flag installation, clearing a known flag and repeating
                // a repair have known write decisions. The first repair
                // of an unexamined value can discover a damaged child.
                const next={...fresh(),last:op}
                extend(next,field)
                if (op==='flag') dependencies(args[1],next,ordinal)
                else question.finalRepair=true
                after.fields=new Map(base.fields).set(args[0],next)
                if (op==='repair' && field.last==='repair') after.identity=base.identity
                else {
                    after.identity=fresh()
                    extend(after.identity,base.identity)
                    if (op==='repair' && !field.last) extend(after.identity,field)
                }
            }
            if (base?.width!==undefined) {
                if (op==='splice!') after.width=base.width+Math.max(0,args.length-2)
                if (op==='push!' || op==='unshift!') after.width=base.width+args.length
                if (op==='pop!' || op==='shift!') after.width=Math.max(0,base.width-1)
                const slotFlag=op==='flag' && Number.isInteger(args[0]) && args[0]>=0 && args[0]<base.width
                if (slotFlag || fixed || op==='reverse!' || indexWrite) after.width=base.width
                // Carry only facts proved by the last indexed write. In
                // particular an unknown earlier key cannot cover a later
                // definite overwrite or change the literal's length.
                if (after.width===base.width && op!=='splice!' && base.fields) {
                    const [key,v]=args
                    after.fields=new Map([['length',base.fields.get('length')]])
                    if (indexWrite && Number.isInteger(key) && key>=0 && key<base.width) {
                        const value=fresh()
                        dependencies(v,value,ordinal)
                        after.fields.set(key,value)
                    }
                }
                if (op==='set' && args[0]==='length' && args[1]?.error && input.keyForm?.[id]!=='computed')
                    after.width=base.width
            }
            output.set(source,after)
            output.set(id,op==='entry' ? {...questions.get(id+'.signal'),seal:item.issuer.control} : fixed || op==='reverse!' ? {...plain,copy:state.copy} : plain)
        } else {
            if (!whole && op!=='slice') delete state.computed
            output.set(id,state)
        }
    }
    function at(known) {
        const cache=new Map(), bySelector=new Map()
        let certified
        function scope(q) {
            if (cache.has(q)) return cache.get(q)
            const deps=fresh()
            extend(deps,questions.get(q))
            let settled=true, coverage
            // A delivered reference can still carry other held placements.
            // Substitute only the references visible at this checkpoint.
            for (const k of deps.inputs.keys()) {
                const c=input.controls[k]
                const cut=deliveries.get(k) ?? Infinity
                for (const v of known.has(k) ? [c.value] : c.choices ?? []) dependencies(v,deps,cut)
            }
            for (const [k,selector] of deps.inputs) if (!known.has(k)) {
                settled=false
                if (!input.controls[k].choices && (!selector || selector.widths)) coverage=SAMPLE
            }
            const byName=new Map()
            for (const p of deps.positions) if (!known.has(p.control)) {
                if (!byName.has(p.control)) byName.set(p.control,[])
                byName.get(p.control).push(p)
            }
            const positions=[...byName.values()].flatMap(list => list.slice(1))
            const fact={settled,coverage,positions,depth:questions.get(q)?.depth}
            if (coverage) {
                certified??=certificates(input,plan,known,policy)
                fact.answer=certified.answers.has(q)
                const op=questions.get(q)?.op
                const write=op && writeOp(op)
                if (write) {
                    fact.effect=certified.effects.has(q)
                    fact.publication=certified.publications.has(q)
                }
                if (certified.readers.has(q)) fact.readers=[certified.readers.get(q)]
                // A bounded selector and an unrestricted payload may
                // occur together. Hold the payload opaque through every
                // normalized choice. Do not multiply independent axes.
                for (const [k,selector] of deps.inputs) {
                    if (fact.answer && (!write || fact.effect)) break
                    if (!selector || known.has(k)) continue
                    if (!bySelector.has(selector)) {
                        // A producer can supply any payload at each of
                        // its remaining positions. Vary only the count,
                        // keeping all those payloads opaque.
                        const alternatives=selector.widths ?? axes[k]
                        const proofs=alternatives.map(value => certificates(input,plan,known,policy,selector,value))
                        const common=field => proofs.map(p => p[field]).reduce((a,b) => a.intersection(b))
                        bySelector.set(selector,{answers:common('answers'),effects:common('effects'),
                            publications:common('publications'),readers:proofs.map(p => p.readers)})
                    }
                    const {answers,effects,publications,readers}=bySelector.get(selector)
                    fact.answer ||= answers.has(q)
                    if (write) {
                        fact.effect ||= effects.has(q)
                        fact.publication ||= publications.has(q)
                    }
                    if (readers.every(r => r.has(q))) fact.readers=readers.map(r => r.get(q))
                }
                fact.quiet=certified.quiet.has(q)
            }
            cache.set(q,fact)
            return fact
        }
        return scope
    }
    return {get:q => questions.get(q),at,hosts}
}
