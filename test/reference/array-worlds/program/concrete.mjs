// Evaluate a fully available program, in issuance order. A table of
// snapshots is enough. No subscriptions, Promise emulation, refcounts or
// engine data structures. Cursor scheduling is deliberately a separate pass.
import assert from 'node:assert/strict'
import { Sequence, bad, failed, view, lookup, capture, command, run, cell, marker, version,
    nativeExport, query, ascending, equal, throwing, read } from '../index.mjs'
import { entryPlan, inputLabel, mentions, unresolved, writeOp } from './inputs.mjs'

const modes={Complete:'complete',Stream:'prefix',Scatter:'ordered'}
const sequence=v => v instanceof Sequence
const isObject=v => v && typeof v==='object' && !failed(v)
const boolean=v => Boolean(v)

// Distinguish an actual installation from exposing an old occurrence.
function decodeInput(controls,choices,holder,deliveries,names,variants) {
    const labels=new Map(), errors=new Map(), shared=new Map()
    function decode(x,name,cut) {
        if (x==null || typeof x!=='object') return x
        if (x.$==='undefined') return undefined
        if (x.$==='symbol') {
            const value=Symbol(x.name)
            names.set(value,name)
            return value
        }
        if (x.$==='infinity') return Infinity
        if (x.$==='hole') throw Error('hole outside Array')
        if (x.compare) return x.compare==='numeric' ? ascending : x.compare==='ties' ? equal : throwing
        if (x.control) {
            const key=x.control
            if (variants?.has(x)) return supplied(key,variants.get(x))
            if (!shared.has(key)) shared.set(key,supplied(key,choices[key]))
            return shared.get(key)
        }
        if (x.error) {
            const id=x.identity ?? x.error
            if (!errors.has(id)) errors.set(id,bad('leaf:'+x.error,'OperationInputFailed',id))
            return errors.get(id)
        }
        if (x.from) {
            return capture(holder(x.from,cut),x.path,false,name)
        }
        if (x.alias) {
            assert(labels.has(x.alias))
            return labels.get(x.alias)
        }
        const data=x.label ? x.value : x
        const array=Array.isArray(data)
        const out=array ? new Sequence([]) : {}
        names.set(out,name)
        if (x.label) labels.set(x.label,out)
        if (array) {
            for (let i=0;i<data.length;i++) {
                const label=name+'.'+i
                if (data[i]?.$==='hole' || !Object.hasOwn(data,i)) {
                    out.cells.push({...cell(undefined,label),present:false})
                } else out.cells.push(cell(decode(data[i],label,cut),label))
            }
        } else for (const [k,v] of Object.entries(data)) {
            Object.defineProperty(out,k,{value:decode(v,name+'.'+k,cut),enumerable:true,writable:true,configurable:true})
        }
        return out
    }
    function supplied(key,value) {
        return decode(value,inputLabel(controls,key,value),deliveries.get(key) ?? Infinity)
    }
    return decode
}

const segments = v => sequence(v) ? v.cells.map(c => c.data) : [v]

function methodProof(method) {
    if (['sort','toSorted'].includes(method)) return 'sort'
    if (['includes','indexOf','lastIndexOf'].includes(method)) return 'member'
    if (['concat','flat'].includes(method)) return 'expansion'
    if (['slice','splice','with','toSpliced','copyWithin','fill'].includes(method)) return 'copy'
    return 'bounds'
}

// Bind a reference at the point where it is supplied. A held input can
// depend on an already issued independent result. Evaluate that producer
// once in this world, using its own earlier holders and issuance ordinal.
export function issuance(p,steps) {
    const versions=new Map(), plan=[], deliveries=new Map()
    const publish=(id,item) => {
        if (!versions.has(id)) versions.set(id,[])
        versions.get(id).push(item)
    }
    // Count supplied positions once, even when the script builder uses
    // the same {control} token at multiple arguments or inside a path.
    // Reusing a captured holder retains its original positions.
    let position=0
    function positions(value) {
        if (!value || typeof value!=='object') return value
        if (value.control) return {...value,position:++position}
        if (Array.isArray(value)) return value.map(positions)
        return Object.fromEntries(Object.entries(value).map(([k,x]) => [k,positions(x)]))
    }
    // Initial holders are issued in declaration order. Leave ordinal 1
    // for the first command, including when there are no initial holders.
    let ordinal=-Object.keys(p.initial).length
    for (const [id,input] of Object.entries(p.initial)) {
        const item={id,input:positions(input),phase:0,ordinal:++ordinal}
        plan.push(item)
        publish(id,item)
    }
    for (const [phase,step] of steps.entries()) {
        if (step.settle) deliveries.set(step.settle,ordinal+1)
        for (const command of step.commands) {
            const [id,op,source]=command
            const item={id,command:positions(command),phase,ordinal:++ordinal}
            if (op==='entry') item.issuer=entryPlan(item.command)
            plan.push(item)
            if (writeOp(op)) publish(source,item)
            if (!p.discard?.includes(id)) publish(id,item)
        }
    }
    // A reference supplied synchronously binds once, at its first use.
    // Later uses see that same input even if its old holder was rewritten.
    const subscriptions=[]
    for (const [k,c] of Object.entries(p.controls)) if (!unresolved(c)) {
        const first=plan.find(item => mentions(item.command ?? item.input,k))
        if (!first) continue
        deliveries.set(k,first.ordinal)
        if (c.delivery.startsWith('sync')) subscriptions.push({name:k,phase:first.phase,cut:first.ordinal})
    }
    const before=(id,cut) => versions.get(id)?.findLast(item => item.ordinal<cut)
    return {plan,before,deliveries,subscriptions:subscriptions.sort((a,b) => a.cut-b.cut)}
}

export function concrete(p,steps,choices,policy,route,bindings=issuance(p,steps),variants) {
    const {plan,before,deliveries}=bindings
    const names=new WeakMap(), outputs=new Map(), active=new Set()
    const points=new Map(),readers=new Map(),actions=[],writes=new Map()
    let signals
    const remember=(value,label) => {
        if (isObject(value) && !names.has(value)) names.set(value,label)
        return value
    }
    function holder(id,cut) {
        const producer=before(id,cut)
        assert(producer,id+' must already have been issued')
        evaluate(producer)
        assert(outputs.get(producer).has(id),'no holder '+id)
        return outputs.get(producer).get(id)
    }
    const inputOf=decodeInput(p.controls,choices,holder,deliveries,names,variants)
    function evaluate(item) {
        if (outputs.has(item)) return
        assert(!active.has(item),'cyclic control reference at '+item.id)
        active.add(item)
        const out=new Map()
        issue(item,(label,value) => out.set(label,remember(value,label)))
        outputs.set(item,out)
        active.delete(item)
    }
    function issue({command:instruction,id,phase,ordinal,input,issuer},keep) {
        const decode=(x,name) => inputOf(x,name,ordinal)
        function ask(question,value,proof='relevance',kind='direct',operation) {
            const object=kind==='direct' && isObject(value)
            points.set(question,{phase,value,kind,proof,identity:object ? names.get(value) ?? question : null,action:0,operation})
        }
        if (!instruction) {
            const raw=decode(input,'original.'+id)
            const a=sequence(raw) ? view(raw,policy) : raw
            remember(a,'initial.'+id)
            if (route==='move') {
                keep(id,lookup(a))
                ask('move.'+id,undefined,'assignment')
            } else keep(id,route==='select' ? capture(a) : a)
            return
        }
        const [,op,source,...raw]=instruction
        if (op==='pull' || op==='close' || op==='grant' || op==='drop') return
        const original=holder(source,ordinal), a=lookup(original)
        if (op==='open') {
            readers.set(id,capture(original,raw[0]?.path?.map(k => decode(k,id+'.path')),false,id))
            return
        }
        if (op==='capture' || op==='receive') {
            let item=capture(original,raw[0]?.map(k => decode(k,id+'.path')),op==='capture' || route!=='move',id)
            if (sequence(item) && raw[1] && !item.status) item=view(item,modes[raw[1]])
            if (op==='receive' && route==='move') ask('move.'+id,undefined,'assignment')
            keep(id,item)
            return
        }
        const args=raw.map((x,i) => decode(x,id+'.arg'+i))
        let after=original, result, proof='relevance', kind='direct', prescribed=[],used=[],operation
        let prerequisite
        const opts={source:id,ordinal}
        switch (op) {
        case 'read': case 'move':
            operation={args}
            result=capture(original,args,false,id)
            proof=args.at(-1)==='length' ? 'bounds' : 'held'
            break
        case 'lengthKey':
            prerequisite=failed(a) ? a : a.length
            result=failed(a) ? a : read(a,a.length-1)
            proof='bounds'
            break
        case 'same':
            result=run(new Sequence([cell(a,'comparison')]),'includes',args,opts).result
            proof='identity'
            break
        case 'poisoned': case 'has': case 'errors': case 'export': {
            const target=capture(original,args,false,id)
            operation={args,owner:target}
            if (op==='poisoned') result=failed(target)
            else if (op==='has') result=boolean(query(target,id))
            else if (op==='errors') result=query(target,id)
            else {
                result=nativeExport(target)
                kind='export'
            }
            proof=op==='export' ? 'copy' : 'error'
            break
        }
        case 'set': case 'delete': {
            proof='assignment'
            const method=op==='set' ? 'assign' : 'delete'
            const path=Array.isArray(raw[0]) ? segments(args[0]) : [args[0]]
            if (!path.length) {
                after=op==='set' ? args[1] : null
                prescribed=['root']
                break
            }
            const last=path.at(-1)
            const spelling=p.keyForm?.[id] ?? ((Array.isArray(raw[0]) ? raw[0].at(-1) : raw[0])==='length' ? 'static' : 'computed')
            const staticKey=spelling==='static' && last==='length'
            if (path.length===1 && sequence(original)) {
                const r=run(original,staticKey ? op==='delete' ? 'deleteLength' : 'length' : method,
                    staticKey ? [args[1]] : [last,args[1]],opts)
                after=r.after
                prescribed=r.writes
            } else {
                const r=command(original,path.slice(0,-1),method,[last,args[1]],{...opts,staticKey})
                after=r.after
                prescribed=r.writes.length ? r.writes : r.publications
            }
            break
        }
        case 'repair': {
            const r=command(original,args,op,[],opts)
            after=r.after
            result=r.result
            prescribed=r.publications
            proof='assignment'
            break
        }
        case 'flag': {
            const path=Array.isArray(raw[0]) ? segments(args[0]) : [args[0]]
            const r=command(original,path,op,[args[1]],opts)
            after=r.after
            result=r.result
            prescribed=r.writes
            proof='error'
            break
        }
        case 'missing':
            after=version(a,{cells:a.cells.concat(marker(args[0],id))})
            result=after.length
            prescribed=['length','marker']
            proof='expansion'
            break
        case 'entry': {
            const first=run(a,'push',[args[1]],opts)
            after=first.after
            ask(id+'.push',first.result,'bounds')
            prescribed=[...first.writes]
            const signal=args[2]
            signals??=new Map()
            signals.set(id,{value:signal,identity:names.get(signal)})
            const extra=choices[issuer.control] ?? (args[0]!==1 && !failed(signal) && signal ? ['second'] : [])
            if (extra.length) {
                const batch=extra.map((x,i) => decode(x,id+'.reserved.'+i))
                const more=run(after,'push',batch,{source:id+'.reserved',ordinal})
                after=more.after
                prescribed.push(...more.writes)
                ask(id+'.reserved',more.result,'bounds','reserved')
            }
            result=failed(signal) ? signal : undefined
            kind='entry'
            proof='held'
            break
        }
        case 'scoped': case 'repairCall': {
            const repairing=op==='repairCall'
            const [target,method,...operands]=repairing ? args : args.slice(1)
            const where=segments(target)
            // Both opcodes encode a mutation scope. The method name alone
            // cannot recover that authority, especially on failed lookup.
            const r=command(original,where,method,operands,{
                ...opts,bang:true,scope:repairing ? where.length : args[0],repairFirst:repairing })
            after=r.after
            prescribed=r.writes.length ? [...r.publications.filter(x => x==='repair'),...r.writes] : r.publications
            used=r.actions
            result=r.result
            proof='held'
            break
        }
        default: {
            const bang=op.endsWith('!')
            const method=bang ? op.slice(0,-1) : op
            const r=method==='foo' || !sequence(a) && !failed(a) ? command(original,[],method,args,{...opts,bang}) :
                run(a,method,args,{...opts,bang})
            after=failed(a) ? original : r.after
            prescribed=r.writes ?? r.publications
            used=r.actions
            result=r.result
            proof=methodProof(method)
            if (['includes','flat','copyWithin','copyWithinCount','fill','fillCount','slice','at'].includes(method)) {
                operation={action:r,owner:after,args}
            }
            if (failed(result) && ['MutationCalledAsObservation','ObservationCalledAsMutation']
                .includes(result.error.kind)) proof='authority'
            break
        }
        }
        if (writeOp(op)) {
            keep(source,remember(after,id+'.published'))
            writes.set(id,{phase,changed:!Object.is(after,original),prescribed,root:names.get(after) ?? null,operation})
        }
        for (const call of used) actions.push({...call,phase,id,ordinal})
        if (!p.discard?.includes(id)) {
            keep(id,result)
            ask(id,result,proof,kind,operation)
            // A successful receiver return exposes this issued version.
            // Its eventual equality with a predecessor is a separate
            // question, represented by writes and explicit comparisons.
            if (writeOp(op) && sequence(result) && result===after) {
                points.get(id).identity=id+'.receiver'
            }
            if (prerequisite!==undefined) points.get(id).prerequisite=prerequisite
            if (op==='slice' && raw[0]?.from) points.get(id).computed=args[0]
        }
    }
    for (const item of plan) evaluate(item)
    actions.sort((a,b) => a.ordinal-b.ordinal)
    for (const [i,{id}] of actions.entries()) if (points.has(id)) points.get(id).action=i+1
    return {points,writes,actions,readers,names,signals}
}
