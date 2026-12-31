// Catalogue input driver. The oracle and its expectations are not loaded.
// Host answers are supplied at their own checkpoint. Every earlier command
// is re-evaluated on the graph it issued, with neither future choices nor
// any incumbent layout, reader order or readiness information.
import assert from "node:assert/strict"
import * as D from "../../src/array/describe.js"
import * as E from "../../src/array/evaluate.js"
import * as W from "../../src/array/transfer.js"
import * as R from "../../src/array/rope.js"
import * as F from "../../src/array/facts.js"
import * as L from "../../src/array/lower.js"
import { WAIT, HOLE } from "../../src/array/facts.js"
import { contribution, union, visitEvidence } from "../../src/array/evidence.js"
import { handle } from "../../src/array/adapter.js"
import { COMPARE } from "../../src/array/sort.js"

export const policy={Complete:F.COMPLETE,Stream:F.PREFIX,Scatter:F.ORDERED}
const none={$:"undefined"},hole={$:"hole"}
const visibleValue=x=>x===undefined ? none : x
const managed=identity=>({$:"managed",identity})
export function diagnosis(group) {
    if (!group) return null
    const seen=new Map()
    visitEvidence(group,x=>seen.set(JSON.stringify(x),x))
    const leaves=[...seen.keys()].sort().map(key=>seen.get(key))
    return leaves.length===1 ? leaves[0] : {causes:leaves}
}

export function valueOf(cell) {
    if (cell===WAIT) return WAIT
    const use=F.selected(cell)
    if (use===WAIT || use.blockers) return WAIT
    if (F.failure(use)) return diagnosis(use.origins)
    if (use.array) return use.array.root ? valueOf(use.array.root) : managed(use.id)
    return visibleValue(use.value)
}
const point=(i)=>({kind:D.RANGE,from:i<0?-i-1:i,rear:i<0})
const deep={kind:D.ERROR_BOUND}
const length={kind:D.SHAPE}

// Supply the converted controls the pilot accepts. The arity already
// encodes optional endpoints (splice(i) differs from splice(i,undefined)).
// Required payloads omitted by a caller are present undefined values.
function prepare(desc,uses,arg,ctx) {
    const {operation:op,counted}=desc
    return desc.roles.map((role,i)=>{
        const x=uses[i] ?? arg(undefined,i)
        if (role!==D.CONTROL || x.blockers || F.failure(x)) return x
        const raw=x.value
        if (op===D.LENGTH || op===D.TRIM || op===D.GROW) {
            const n=Number(raw)
            return Number.isInteger(n) && n>=0 && n<=2**32-1 ? F.payload(n) : F.failed(ctx.capacity)
        }
        if (raw===undefined) {
            if (op===D.EXPAND) return F.payload(1)
            if (!counted && (op===D.SELECT && i===1 || (op===D.FILL || op===D.COPY) && i===2))
                return F.payload(Infinity)
        }
        return F.payload(Math.trunc(raw) || 0)
    })
}

function query(x,kind) {
    if (x===WAIT) return WAIT
    const bool=kind==="has"
    if (x.record) {
        let refs
        for (const field of Object.values(x.record)) {
            const q=query(field,kind)
            if (q===WAIT || bool && q) return q
            if (!bool && q) refs=union(refs,q)
        }
        return bool ? false : refs
    }
    if (x.array) {
        const info=x.ask(deep)
        return bool ? info.has : info.exact
    }
    const cell=x
    if (bool && F.failure(cell)) return true
    if (cell.blockers) return WAIT
    return bool ? !!F.sources(cell) : F.sources(cell)
}

export function exported(x) {
    if (x===WAIT) return WAIT
    const bad=query(x,"errors")
    if (bad===WAIT) return WAIT
    if (bad) return diagnosis(bad)
    if (!x.array) return valueOf(x)
    const size=x.ask(length).length
    if (size===WAIT) return WAIT
    const result=[]
    for (let i=0;i<size;i++) {
        const {cell}=x.ask(point(i))
        if (cell.present===undefined) return WAIT
        const value=cell.present ? cell.array ? exported(cell) : valueOf(cell) : hole
        if (value===WAIT) return WAIT
        result.push(value)
    }
    return result
}

function writeList(step,id,index,operation) {
    const {flags,from,end,count}=step.write
    if (flags===WAIT) return WAIT
    const list=[]
    if (flags&W.LENGTH) list.push("length")
    if (flags&W.REJECTION) list.push("rejection")
    if (flags&W.REPAIR) list.push("repair")
    if (flags&W.STATUS) list.push("status")
    if (flags&W.MISSING_WRITE) list.push("marker")
    const cut=step.write.remove ?? step.plan?.cut
    if (cut) for (let i=cut.i;i<cut.j;i++) list.push("remove:"+i)
    if (flags&W.LOSS) for (let i=from;i<end;i++)
        list.push(operation===D.REPLACE ? "loss:"+i : id+"#"+index+":trim-loss."+i)
    if (flags&(W.INSERT|W.EXTEND)) {
        const field=flags&W.INSERT ? "insert." : "append."
        for (let i=0;i<count;i++) list.push(id+"#"+index+":"+field+i)
    }
    if (flags&W.GAP && operation!==D.REFLECT) list.push(flags&W.LENGTH ? "evidence" : "gap:"+from)
    if (!(flags&W.LOSS)) for (const [lo,hi] of step.write.spans ?? [[from,end]])
        for (let i=lo;i<hi;i++) list.push("slot:"+i)
    if (flags&W.GAP && operation===D.REFLECT) list.push("reverse-gaps")
    return list
}

function schedule(p) {
    const stages=[]
    for (const [name,c] of Object.entries(p.controls))
        if (c.delivery==="sync" || c.delivery==="sync-reject") stages.push({when:"callback."+name+".1"})
    function issue(prefix,commands) {
        stages.push({when:prefix+"issue",commands},{when:prefix+"drained"})
    }
    issue("",p.commands)
    if (p.parked) issue("parked.",p.parked)
    for (const k of p.schedule) {
        if (p.before?.[k]) stages.push({when:k+".before",commands:p.before[k]})
        stages.push({when:k,settle:k})
        if (p.after?.[k]) issue(k+".",p.after[k])
    }
    return stages
}

function step(p,mode,route,known,commands,work) {
    const roots=new Map(), readers=new Map(), choices=new Map(), actions=[]
    const values={},effects={}
    const sourcePolicy=policy[mode]
    let index=0
    const ref=(value)=>{
        const id=JSON.stringify(value)
        if (!choices.has(id)) choices.set(id,contribution(choices.size,value))
        return choices.get(id)
    }
    function captured(link,view,id,array=E.read(link,E.scan,work).value) {
        // Checkpoint facts are immutable. Reuse this projection for all
        // readers, and keep the issued link for subsequent operations.
        const h=handle(E.snapshot(array,view),view,E.scan,work)
        return {present:true,array,link,id,h,view,ask:h.ask}
    }
    function access(x,i,raw=false) {
        if (x===WAIT || !x) return WAIT
        if (x.record) return x.record[i]
        if (x.array?.root) return x.array.root
        if (i==="length") {
            const n=x.ask(length).length
            return n===WAIT ? WAIT : F.payload(n)
        }
        const {cell}=x.ask(point(i))
        return raw ? cell : F.selected(cell)
    }
    function path(x,parts,raw=false) {
        for (const key of parts) x=access(x,key,raw)
        return x
    }
    function input(item,id) {
        if (Array.isArray(item)) {
            const builder=new R.Builder()
            item.forEach((v,i)=>builder.append(R.span(1,input(v,id+"."+i))))
            return captured(E.literal(builder.finish()),F.ORDERED,id)
        }
        if (item?.from) return path(roots.get(item.from),item.path)
        if (item?.control) {
            const k=item.control
            if (known.has(k)) return input(p.controls[k].value,id)
            // The ordinary catalogue declares conversion cannot veto.
            return {...F.held(ref({control:k}),F.ANY,F.OK|F.ORDINARY),token:id}
        }
        if (item?.error) {
            const info={error:item.error,kind:"OperationInputFailed",source:"leaf:"+item.error}
            return {...F.failed(ref(info)),token:id}
        }
        if (item?.$==="hole") return {...HOLE,token:id}
        if (item?.$==="undefined") return {...F.payload(undefined),token:id}
        if (item && typeof item==="object" && !item.compare) return {record:{},id}
        return {...F.payload(item),token:id}
    }
    for (const [name,initial] of Object.entries(p.initial)) {
        let x=input(initial,"original."+name)
        if (x.array && sourcePolicy!==x.view) {
            const h=x.h.select(sourcePolicy)
            x={...x,h,ask:h.ask,view:h.view,id:"initial."+name}
        }
        if (route==="move") values["move."+name]=none
        if (x.array && route!=="direct") {
            // Ordinary handoff or reselection using the same policy.
            x=route==="move" ? {...x} : {...x,h:x.h.select(sourcePolicy)}
            assert.equal(x.h.view,x.view)
        }
        roots.set(name,x)
    }
    const answer=(id,cell)=>{
        roots.set(id,cell)
        if (!p.discard?.includes(id)) values[id]=valueOf(cell)
    }
    function effect(id,writes,owner,changed=writes===WAIT ? WAIT : writes.length>0) {
        effects[id]={identity:changed,writes,owner}
    }
    for (const [id,op,name,...args] of commands) {
        index++
        const x=roots.get(name),[a,b]=args
        const arg=(raw,i)=>input(raw,id+".arg"+i)
        if (op==="open") {
            readers.set(id,{target:x,end:a?.end ?? Number.MAX_SAFE_INTEGER})
            continue
        }
        if (["pull","close","grant"].includes(op)) continue
        if (op==="capture" || op==="receive") {
            const assignment=op==="receive" && route==="move"
            let target=path(x,a ?? [],!assignment)
            if (assignment) values["move."+id]=none
            if (b && target.array && policy[b]!==target.view)
                target={...target,h:target.h.select(policy[b]),id,view:policy[b]}
            roots.set(id,target)
            continue
        }
        if (op==="move" || op==="read") {
            const z=path(x,args)
            answer(id,op==="move" && z!==WAIT && !z.array ? F.visible(z) : z)
            continue
        }
        if (op==="same") {
            const y=arg(a,0)
            const test=F.compare(x,y)
            values[id]=typeof test==="boolean" || test===WAIT ? test : diagnosis(test)
            continue
        }
        if (["at","includes","indexOf","lastIndexOf","lastOffsetOf","lengthAtLeast","hasOwnAt","loopLength"].includes(op)) {
            answer(id,x.h.observe(L.lower(op,args.length),args.map(arg)))
            continue
        }
        if (op==="export") { values[id]=exported(x);continue }
        if (op==="has" || op==="errors") {
            const result=query(x,op)
            values[id]=op==="has" || result===WAIT ? result : diagnosis(result)
            continue
        }
        if (op==="poisoned") {
            const root=x.array.root
            values[id]=!root ? false : F.failure(root) ? true : WAIT
            continue
        }
        if (op==="set" && Array.isArray(a) && !a.length) {
            const y=arg(b,1)
            roots.set(name,y)
            effect(id,["root"],y.id)
            values[id]=none
            continue
        }
        if (op==="set" && x.record) {
            roots.set(name,{id:id+".published",record:{...x.record,[a]:arg(b,1)}})
            effect(id,["assign"],id+".published")
            values[id]=none
            continue
        }
        if (op==="repair" && !x.array) {
            roots.set(name,F.clear(x))
            effect(id,x.ownFailure ? ["repair"] : [],null)
            values[id]=none
            continue
        }
        if (op==="flag" || op==="repair" && a!==undefined) {
            const old=x.ask(point(a)).cell
            const next=op==="flag" ? F.flag(old,arg(b,1)) : F.clear(old)
            const owner=next===old ? x.id : id+".published"
            if (next!==old) {
                const {output}=E.issue(L.assignment,x.link,[F.payload(a),next])
                roots.set(name,captured(output,x.view,owner))
            }
            effect(id,op==="flag" ? ["flag:"+a] : old===next ? [] : ["repair"],owner)
            values[id]=op==="flag" ? valueOf(next) : none
            continue
        }
        let desc,uses=args.map(arg)
        const miss=ref({kind:"PropertyValidation",source:id})
        const ctx={miss,token:id+".write",capacity:ref({kind:"InvalidArrayLength",source:id})}
        if (op==="set" && a==="length") {
            desc=L.lengthWrite
            uses=uses.slice(1)
        } else if (op==="set" || op==="delete") {
            desc=op==="set" ? L.assignment : L.deletion
            const k=uses[0]
            if (!k.blockers && !F.failure(k)) {
                const j=Number(k.value)
                uses[0]=Number.isInteger(j) && j>=0 && String(j)===String(k.value) ? F.payload(j) : F.failed(miss)
            }
        } else if (op==="repair") desc=L.repair
        else if (op==="missing") desc=L.missing
        else desc=L.lower(op.endsWith("!") ? op.slice(0,-1) : op,args.length)
        uses=prepare(desc,uses,arg,ctx)
        const {output,result}=E.issue(desc,x.link,uses,ctx)
        let issued=E.read(output,E.scan,work)
        if (issued.action?.kind===COMPARE && !uses[0]?.blockers && (!uses[0] || !F.failure(uses[0]))) {
            // The catalogue supplies a two-element host action. Demand
            // and the subsequent publication both belong to the engine.
            actions.push([access(x,1).value,access(x,0).value])
            ctx.host=uses[0]?.value?.compare==="throw" ?
                {failure:F.failed(ref({kind:"ControlledCallbackFailed",source:id}))} : {order:[0,1]}
            issued=E.read(output,E.scan,work)
        }
        if (desc.port!==D.RESULT) {
            const changed=issued.write.changed
            let owner=changed===WAIT ? WAIT : changed ? id+".published" : x.id
            if (op==="repair" && x.original!==undefined && changed===true) owner=x.original
            const next=captured(output,x.view,owner,issued.value)
            if (issued.value.baseline) next.original=x.id
            roots.set(name,next)
            effect(id,writeList(issued,id,index,desc.operation),owner,changed)
        }
        if (["set","delete","repair"].includes(op)) values[id]=none
        else if (op==="push!" || op==="unshift!" || op==="missing") answer(id,access(roots.get(name),"length"))
        else if (op==="pop!" || op==="shift!") answer(id,issued.item ?? issued.value.root ?? WAIT)
        else answer(id,captured(result,x.view,desc.port===D.RECEIVER ? id+".receiver" : id,
            result===output ? issued.value : undefined))
    }
    if (p.actions) {
        values["host.count"]=actions.length
        actions.forEach((value,i)=>values["host."+(i+1)]=value)
    }
    return {values,effects,readers}
}

export function simulate(p,mode,route,work=E.counters()) {
    const known=new Set(Object.keys(p.controls).filter(k=>["sync","sync-reject","ready"].includes(p.controls[k].delivery)))
    const issued=[]
    const timeline=schedule(p).map(stage=>{
        if (stage.settle) known.add(stage.settle)
        issued.push(...stage.commands ?? [])
        return {...stage,...step(p,mode,route,known,issued,work)}
    })
    return {timeline,work}
}
