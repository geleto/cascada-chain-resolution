// Longer histories with independent all-ready executions. Check one
// legal pull order per view and schedule, without enumerating permutations.
// An early decision needs a proof. Agreement of these samples alone does
// not impose a new deadline on a still-pending answer.
import assert from "node:assert/strict"
import {isDeepStrictEqual} from "node:util"
import * as O from "../reference/array-worlds/index.mjs"
import * as F from "../../src/array/facts.js"
import {LIMIT} from "../../src/array/coordinates.js"
import * as L from "../../src/array/lower.js"
import {block,union} from "../../src/array/evidence.js"
import {observe} from "../../src/array/readers.js"
import {project} from "../../src/array/traversal.js"
import * as E from "../../src/array/evaluate.js"
import {array,apply,cell,held,bad,shape,slot,visible,source,part,
    k,j,p,e,f,g,w,HOLE,WAIT,ORDERED,PREFIX,COMPLETE} from "./fixture.mjs"
import {observations,verify,reportsFailure} from "./checkpoints.mjs"

const keys=["K","J","P"],signals={K:k,J:j,P:p}
const labels=Array.from({length:8},(_,i)=>source(10+i,"op"+i))
const errors={E:e,F:f,G:g,W:w}
const values={...Object.fromEntries(Object.entries(errors).map(([name,ref])=>[name,bad(ref)])),_:HOLE}
const original={...Object.fromEntries(Object.keys(errors).map(name=>[name,O.bad(name)])),_:O.hole,
    asc:O.ascending,desc:O.descending,throw:O.throwing}
const commands={assign:L.assignment,delete:L.deletion,repair:L.repair}
const copies=new Set(["slice","sliceCount","toSpliced","with","toReversed","concat","flat","toSorted"])
const policies=[[ORDERED,"ordered"],[PREFIX,"prefix"],[COMPLETE,"complete"]]
const display=x=>O.failed(x) ? "<"+O.sources(x).join("+")+">" : x
const modelArray=a=>O.literal(a.map(x=>original[x] ?? x))

// The tokens @, $ and ^ refer to the original, the previous version and
// the capture after the first command. All three are issued values.
function sequential({a,steps,inputs}) {
    let v=modelArray(a),last
    const saved={"@":v,"^":v,empty:O.literal([]),gap:O.edit(O.literal([1]),"splice",original.G,0,9)}
    for (const [i,[op,...args]] of steps.entries()) {
        const operand=name=>{
            const x=inputs[name] ?? name
            return x==="$" ? v : saved[x] ?? original[x] ?? x
        }
        last=O.run(v,op,args.map(operand),{source:labels[i].source})
        v=copies.has(op) ? last.result : last.after
        if (!i) saved["^"]=v
    }
    return {v,last}
}

function literal(a) {
    return array(...a.map((x,token)=>({...values[x] ?? cell(x),token})))
}

// A declared host outcome on a captured, fully available list. Indices
// describe the native stable order of sortable scalar values only.
// No order is supplied while its inputs are unknown.
function host(v,cmp,site,pending) {
    if (v.root || cmp?.blockers || cmp && F.failure(cmp)) return
    const n=shape(v).length
    if (n===WAIT) return {blockers:pending}
    let refs
    const sortable=[]
    for (let i=0;i<n;i++) {
        const {cell,use}=slot(v,i)
        if (cell.present===undefined || use===WAIT || use.blockers) return {blockers:pending}
        if (F.failure(use)) refs=union(refs,use.origins)
        else if (cell.present && use.value!==undefined) sortable.push({i,value:use.value})
    }
    if (refs || cmp?.value==="throw") return {failure:bad(refs ?? site)}
    const direction=cmp?.value==="desc" ? -1 : 1
    sortable.sort(({value:a},{value:b})=>cmp ? direction*(a-b) :
        String(a)<String(b) ? -1 : String(a)>String(b) ? 1 : 0)
    return {order:sortable.map(x=>x.i)}
}

function evaluate({a,steps,inputs,order},ready) {
    let v=literal(a),result
    const pending=order.slice(ready).reduce((set,id)=>block(set,signals[id]),undefined)
    const saved={"@":v,"^":v,empty:array(),gap:apply(array(1),"splice",[bad(g),0,9]).next}
    for (const [i,[op,...args]] of steps.entries()) {
        function operand(name,r) {
            const x=order.indexOf(name)>=ready ? name : inputs[name] ?? name
            const prior=x==="$" ? v : saved[x]
            const use=prior ? part(prior) : signals[x] ? held(signals[x]) : values[x] ?? cell(x)
            return {...use,token:"arg"+i+"."+r}
        }
        const uses=args.map(operand),site=labels[i]
        const ctx={token:site.source,miss:site,segment:site,capacity:site}
        if (op==="sort" || op==="toSorted") ctx.host=host(v,uses[0],site,pending)
        const step=apply(v,commands[op] ?? op,uses,ctx)
        v=copies.has(op) ? step.direct : step.next
        if (!i) saved["^"]=v
        result={v,direct:step.direct,item:step.item,write:step.write}
    }
    return result
}

function compare(key,got,want,final=false) {
    if (got===WAIT && !final || Object.is(got,want) || isDeepStrictEqual(got,want)) return
    throw Error(JSON.stringify({key,got,want}))
}

function refine(previous,current,op) {
    if (!previous) return
    if (current.lo<previous.lo || Math.min(current.hi,LIMIT)>previous.hi)
        throw Error(JSON.stringify({key:"bounds",before:[previous.lo,previous.hi],after:[current.lo,current.hi]}))
    for (const [field,x] of Object.entries(previous.out)) {
        if (field==="failed" && !reportsFailure(op)) continue
        if (x!==WAIT) compare("withdrew "+field,current.out[field],x,true)
    }
}

function inspect(reader,entry) {
    const {binding}=entry
    const hit=reader.inspect(binding)
    if (!hit) throw Error("missing occurrence")
    if (hit.rank>hit.end || hit.rank<entry.low || hit.end>entry.high) throw Error("rank bounds")
    const row={...hit.loop,value:visible(hit.value())}
    for (const [key,x] of Object.entries(hit.source)) row["source."+key]=x
    for (const [key,x] of Object.entries(entry.row))
        if (x!==WAIT) compare("binding "+key,row[key],x,true)
    entry.binding=hit.binding
    entry.row=row
    entry.low=hit.rank
    entry.high=hit.end
}

// Check exactly-once delivery separately from refinement. On the last
// delivery the independent model determines every field of every item.
function cursor(state,v,final,reverse) {
    const {sent,policy,expected:{items,refused}}=state
    const reader=project(v,policy)
    if (reader===WAIT) {
        if (final || sent.length || state.refusal) throw Error("lost admission")
        return
    }
    if (reader.refused) {
        if (sent.length || !refused) throw Error("unexpected refusal")
        state.refusal=true
        return
    }
    if (state.refusal || refused) throw Error("unexpected admission")
    compare("loop count",reader.count,items.length,final)
    for (const entry of sent) inspect(reader,entry)
    for (;;) {
        let pick
        reader.offer(0,Infinity,sent.map(x=>x.binding),x=>{
            pick=x
            return reverse
        })
        if (!pick) break
        if (sent.length>=items.length) throw Error("extra binding")
        const entry={binding:pick.binding,row:{},low:pick.rank,high:pick.end}
        inspect(reader,entry)
        sent.push(entry)
    }
    const seen=new Set()
    for (const {row,low,high} of sent) {
        const i=row.index0
        if (i===WAIT && !final) continue
        if (i===WAIT || i<low || i>high || !items[i]) throw Error("unresolved rank")
        if (seen.has(i)) throw Error("duplicate rank")
        seen.add(i)
        const item=items[i]
        compare("body value",row.value,display(item.value),final)
        for (const [key,x] of Object.entries(item.loop)) compare("loop."+key,row[key],x,final)
        for (const [key,x] of Object.entries(item.source)) compare("source."+key,row["source."+key],x,final)
    }
    if (final) compare("delivered",sent.length,items.length,true)
}

const includes=L.lower("includes",1)
export function check(input) {
    const {steps,order,reverse}=input
    const answer=sequential(input),op=steps.at(-1)[0],target=answer.v
    const cursors=policies.map(([policy,name])=>({policy,sent:[],expected:O.traversal(O.view(target,name))}))
    const searches=[1,2].map(x=>[cell(x),display(O.call(target,"includes",x))])
    // Use the same probes at every checkpoint. Include both directions
    // and the first miss at each end of the independent final result.
    const n=target.cells?.length ?? 0
    const points=Array.from({length:2*n+2},(_,i)=>i-n-1)
    let previous
    for (let ready=0;ready<=order.length;ready++) {
        const current=evaluate(input,ready),v=current.v
        const final=ready===order.length
        const obs=observations(current,points)
        if (!v.root) {
            for (const [x,want] of searches) {
                const got=observe((q,take)=>E.ask(v,q,E.scan,undefined,take),ORDERED,includes,[x])
                const name="includes"+x.value
                obs.out[name]=visible(got)
                compare(name,obs.out[name],want,final)
            }
        }
        verify(obs,answer,op,points,final)
        refine(previous,obs,op)
        previous=obs
        for (const state of cursors) cursor(state,v,final,reverse)
    }
    return cursors.reduce((n,x)=>n+x.sent.length,0)
}

function issue(input) {
    try {check(input)}
    catch (error) {
        const line=error.stack.split("\n").find(x=>x.includes("/src/array/"))
        let key=error.message
        if (key.startsWith('{"key"')) key=JSON.parse(key).key
        return {key,detail:error.message,line}
    }
}

// Reduce only while the same observation fails. Keep the delivery
// order, then minimize the remaining controls and input positions.
export function shrink(input,key) {
    const keep=x=>x.steps.length && issue(x)?.key===key
    for (;;) {
        const before=input
        for (const field of ["steps","a","order"]) {
            for (let i=input[field].length-1;i>=0;i--) {
                const trial={...input,[field]:input[field].toSpliced(i,1)}
                if (keep(trial)) input=trial
            }
        }
        if (input===before) {
            const {steps,order,inputs}=input
            return {...input,steps:steps.map(([op,...args])=>[op,...args.map(x=>
                order.includes(x) ? x : inputs[x] ?? x)]),inputs:Object.fromEntries(order.map(x=>[x,inputs[x]]))}
        }
    }
}

// Minimized failures, with neighbours on each side of the decisive
// cut. Exhaust these small products, including every delivery order.
const key=[0,1,2,"W"],insert=[0,1,2,"F"],width=[0,1,2,3,"F"]
const examples=[
    // A cut can keep every indexed position while excluding a tie
    // only at the largest width. A gap at zero alone can disappear.
    [[1],[["splice","G",0,9],["splice",0,"K"],["splice","J",0,9],["slice",-2]],
        {K:key,J:[-2,0,1,3,"F"]}],
    [[1],[["splice","G",0,9],["trimTo","K"],["splice","J",0,9],["slice",-2]],
        {K:key,J:[-2,0,1,3,"F"]}],
    [[],[["resize","G"],["push",1],["trimTo","K"],["splice","J",0,9],["slice",-2]],
        {K:key,J:[-2,0,1,3,"F"]}],
    [[1],[["splice",0,"K"],["splice","J",0,9],["slice",0,1]],{K:key,J:insert}],
    // Once the uncertain suffix disappears, the known prefix can
    // cover the entire result, even if the old suffix could be lost.
    [[1],[["slice",-1,"K"],["toSpliced",0,"J",9],["splice",1,1]],{K:key,J:insert}],
    // Once the count settles, a signed insertion retains the slots
    // outside the affected interval on both sides of the cut.
    ...[[1,1],["E"],[1,"_"]].flatMap(a=>[-1,-2].map(k=>
        [a,[["concat","P","@"],["toSpliced",k,"J",9],["reverse"]],{P:[0,"empty","G"],J:insert}])),
    [[2,1],[["slice",0,"E"],["concat","$"],["growTo","P"],["splice",-2,"J",1]],{P:[1,5,"G"],J:insert}],
    [[1,2],[["growTo","P"],["toSpliced",-1,"J",9]],{P:[1,3,"G"],J:insert}],
    [[1,"_"],[["sliceCount","K","F"],["slice",-2,"P"],["splice",1,1,7],["unshift",2],
        ["trimBy",1],["trimBy",1]],{K:[-1,0,2,"W"],P:[0,1,"G"]}],
    [[1],[["trimTo","P"],["unshift",2],["slice",1],["setAt","K",1],["with",0,1]],
        {K:[0,3,"W"],P:[0,1,"G"]}],
    [["E",2],[["splice","K","J",1],["resize",2],["concat",1,"@"],["flat","E"]],{K:key,J:insert}],
    [["_","_"],[["concat","P","@"],["setAt","K",2],["pop"],["deleteAt",1],["flat","E"]],
        {K:[-1,0,"W"],P:[0,"empty","G"]}],
    [[1,"E",2],[["flat","P"],["sliceCount","K","J"],["concat","^"],["concat","$"]],
        {P:[0,1,"G"],K:[-2,1,"W"],J:[1,"F"]}],
    [["E","_"],[["toSpliced","K","J",9],["concat","@"],["repair"],["slice",1]],{K:key,J:insert}],
    [[1],[["splice","K","J","P"],["resize",2],["concat","$"],["trimBy",1],
        ["toSpliced","P",0,6],["trimBy",1],["concat","$"]],{K:[0,2,"W"],J:[0,"F"],P:[1,"G"]}],
    [[],[["concat","gap"],["sliceCount","K",3],["toSpliced","P",0,6],
        ["slice",1,-1],["splice","E",1,9]],{K:key,P:[0,1,"G"]}],
    // Multiple held arguments on one edit. Delivering just the count,
    // index or payload may change the representation of the next edit.
    [[2,"_",1],[["slice","K","J"],["splice",0,0,9],["splice",3,1,9],["unshift",2],["reverse"]],
        {K:[0,3,"W"],J:[1,2,3,"F"]}],
    [[0],[["toSpliced","K","J",9],["delete",0],["repair"]],{K:[-1,0,1,"W"],J:insert}],
    [[],[["resize","P"],["splice","K","J",1]],{P:[0,1,"G"],K:[-2,1,"W"],J:[0,1,"F"]}],
    [[1,"_"],[["splice","E",1,9],["setAt","K","J"],["flat","E"]],{K:[-1,0,2,"W"],J:insert}],
    [[1],[["concat","G",9],["copyWithin",0,"K","J"],["flat",1]],{K:[-1,0,1,2,"W"],J:insert}],
    [["E"],[["splice",0,"J",9],["toSpliced","K",0,7],["concat","$"],["splice",-1,0,9]],
        {K:[-1,0,"W"],J:insert}],
    // An anchored write supersedes an old occurrence in both point
    // reads and whole-Array observers, including on the way to a sort.
    [[2,"_"],[["trimTo","J"],["toSpliced","P",0,2],["toSpliced",2,0,7],["assign",0,1]],
        {J:insert,P:[0,1,"G"]}],
    [["E",2],[["growTo","P"],["toSpliced",-1,0,7],["with",0,1]],{P:[1,3,"G"]}],
    [["E",2],[["growTo","P"],["toSpliced",-1,0,7],["with",0,1],["toSorted","K"]],
        {P:[1,3,"G"],K:["asc","W"]}],
    [[1,1],[["trimTo","F"],["growTo","K"],["toSpliced","P",0,7],["with",0,1]],
        {P:[-1,0,"G"],K:key}],
    [[1],[["concat","J"],["splice",2,0,9],["delete",0]],{J:["empty",1,"gap","F"]}],
    [[],[["concat","J",2],["splice",-2,0,9],["setAt",-1,1]],{J:["empty",1,"gap","F"]}],
    // A pop or trim can shorten the moving part while leaving a prefix
    // binding clear on either outcome of the previous key.
    [[1,2],[["splice",0,"J",9],["splice",2,0,9],["assign","K",1],["with",0,1],["pop"]],
        {J:[-1,1,2,"F"],K:["length",0,"W"]}],
    [[1,2],[["splice",0,"J",9],["splice",2,0,9],["assign","K",1],["with",0,1],["trimBy",1]],
        {J:[-1,1,2,"F"],K:["length",0,"W"]}],
    // An empty extension can keep the reversal from writing. A
    // sliced hole can then have a different name at the same rank.
    [["_","_"],[["concat","J"],["reverse"],["slice",1],["concat",0,"$",0]],
        {J:["empty",1,"F","gap"]}],
    [["_","_","_"],[["concat","J"],["reverse"],["splice",-2,1,7],["concat","K","$"],["toReversed"]],
        {J:["empty",1,"F","gap"],K:[0,1,"W"]}],
    [["E"],[["splice","G",0,9],["repair"],["with","K","J"],["flat","E"]],{K:key,J:insert}],
    [[2],[["toSpliced","K","J",9],["resize","P"],["resize",2],["reverse"],
        ["toSpliced",0,0,8],["concat","$"]],{K:[0,"W"],J:[0,"F"],P:[0,2,"G"]}],
    [["_","_","_"],[["assign",0,1],["trimTo","P"],["splice","K","J",1],["concat","^"],["repair"]],
        {K:[0,3,"W"],J:[0,"F"],P:[0,2,"G"]}],
    [[1,1],[["toSorted"],["resize","P"],["with","K",3],["concat",0,"^"],["trimBy",1]],
        {K:[0,3,"W"],P:[0,2,"G"]}],
    [["_"],[["fill","P","K","J"],["concat","gap"],["flat","P"],["reverse"]],
        {P:[0,1,"G"],K:[0,1,"W"],J:[0,1,"F"]}],
    [[1,"_"],[["push","G"],["copyWithin",0,"J","G"],["flat",0],["copyWithin",0,1],["flat","E"],["reverse"]],
        {J:insert}],
    [[1,"_",2],[["delete",0],["trimTo","P"],["unshift",2],["splice","K","F","P"],["concat","^"],["repair"]],
        {K:[-1,0,"W"],P:[0,1,"G"]}],
    [[1,"_"],[["toSpliced","K","J",9],["repair"],["push","P"],["slice",1]],
        {K:[0,3,"W"],J:[1,"F"],P:[3,"G"]}],
    [[1],[["splice","K","J","P"],["repair"],["fill",1],["growTo","P"]],
        {K:[-2,1,"W"],J:[0,"F"],P:[1,3,"G"]}],
    [[1,"E",2],[["unshift",2],["fill","P",0,"J"],["copyWithin",1,0],["splice","E",1,9],
        ["toSpliced","P",0,6]],{J:[0,2,3,"F"],P:[1,3,"G"]}],
    [[],[["concat","K","@"],["splice",0,"P",9],["concat","F","@"],["shift"]],
        {K:["@","gap",1,"W"],P:[0,1,"G"]}],
    // After the last slot disappears, only a surviving gap or
    // rejection can still depend on an earlier selector.
    [[0],[["splice","J",1],["splice","K",1],["shift"],["splice",0,0,9]],{J:insert,K:key}],
    [[1],[["toSpliced","K",0,7],["concat","P"],["slice",-1],["trimBy",1],["concat","^"]],
        {P:["G","gap","empty","@"],K:key}],
    // A clean hole may stay in place when a reversal makes no write.
    // Adjacent stamped holes can be one compressed run.
    ...[[],[["splice","K",0,9]],[["splice",1,0,9]],[["concat","$"]]].map(tail=>
        [[],[["resize",6],["fill",1,0,2],["copyWithin",0,3],["growTo","J"],["reverse"],...tail],
            tail[0]?.includes("K") ? {J:[5,6,7,"F"],K:key} : {J:[5,6,7,"F"]}]),
    ...[0,"E"].map(depth=>[[1],[["resize","K"],["push",1],["push",1],["slice",1],
        ["slice","P"],["flat",depth]],{K:key,P:[0,1,"G"]}]),
    [[1],[["splice","J",1],["growTo","K"],["concat","@"],["slice",1,-1],["flat","E"]],
        {J:insert,K:key}],
    // A contraction tightens the successful upper bound while the
    // original producer keeps its overflow decision.
    [[2,1],[["concat","K","@"],["splice","J",0,9],["pop"]],
        {J:insert,K:["empty","gap","@","W"]}],
    [[2],[["growTo","J"],["concat","K","@"],["slice",1]],
        {J:width,K:["empty","@","W"]}],
    [[1,"_"],[["growTo","J"],["splice","K",0,9],["shift"]],{J:width,K:key}],
    [[1,2],[["splice","G",0,9],["growTo","P"],["fill",1,"J"],["concat",0,"^"],
        ["toSpliced",0,0,8],["pop"]],{J:insert,P:width}],
    [[1],[["sliceCount","J",1],["splice","K",0,9],["sort"]],{J:width,K:key}],
    [["E",2],[["slice",0,"J"],["splice",0,"K",9],["splice",0,2,9],["sort"]],
        {J:[-1,0,1,"F"],K:key}],
    // Selecting a comparator does not remove a known obstruction.
    [["E",2],[["push","J"],["toSorted","K"]],{J:[1,"F"],K:["asc","throw","W"]}],
    [[2,1],[["sort","K"],["repair"],["shift"]],{K:["desc","asc","throw","W"]}],
    // Equal uses and sparse destinations do not identify an occurrence.
    [["_",7],[["toSpliced","K",0,7],["splice","E",1]],{K:key}],
    [["_",2],[["delete","K"],["copyWithin",1,0],["splice","J",0,9]],{K:key,J:insert}],
    [[2],[["sliceCount","P",1],["toSpliced","K",0,7],["resize",2],
        ["toSpliced","J",0,7],["copyWithin",0,1]],{P:[0,"G"],K:[1,"W"],J:insert}],
    [["_",2],[["growTo","J"],["reverse"],["concat","$"]],{J:width}],
    [["_",2],[["growTo","J"],["reverse"],["splice","K",0,9]],{J:width,K:key}],
    // Reusing a rejected version, moving a sparse copy and mapping
    // unplaced losses around a later deletion or contraction.
    [[1,"_"],[["splice","J",1],["assign",0,1],["delete","length"],
        ["splice","K",0,9],["concat","$"]],{J:insert,K:key}],
    [[1],[["splice","J",0,9],["splice","G",0,9],["splice",0,"K",9],
        ["concat","gap","@"]],{J:insert,K:key}],
    [[1,1],[["concat","$"],["concat","J"],["concat","K"],["trimTo",2]],
        {J:["gap","empty"],K:["@",1,"W"]}],
    [[2,1],[["concat","gap"],["toSpliced","K",0,7],["concat","P","@"],
        ["splice","J",0,9],["trimTo",2],["slice",-1]],{K:[1,"W"],P:["G","@"],J:[-1,0,"F"]}],
    [["_"],[["toSpliced","P",0,7],["concat","J"],["flat",0]],{P:[0,1,"G"],J:["@","gap"]}],
    [["_"],[["concat","gap"],["fill",1,"K"],["with","J",2],
        ["toSpliced",0,0,8],["flat",1]],{K:key,J:insert}],
    [["E"],[["splice","J",0,9],["assign","K",1],["concat","^"],["pop"],["flat",1]],
        {K:[0,3,"W"],J:insert}],
    [["E"],[["trimTo","J"],["splice",0,0,9],["concat",0,"^"],["push","K"],["flat","P"]],
        {J:[0,1,"F"],P:[0,1,"G"],K:[0,"W"]}],
    // Presence, width, status and last-position knowledge survive
    // changes in representation while other suppliers are still held.
    [[1,1],[["copyWithin","K",0],["slice",0,"J"],["concat",0,"^"]],{K:key,J:insert}],
    [[2],[["concat","K"],["slice",-1],["sliceCount","P",1],["toSorted"]],
        {K:["W","gap","empty","@"],P:[0,1,"G"]}],
    [[1],[["slice",0,"P"],["splice","J",0,9],["assign",0,1],["growTo","K"]],
        {P:[0,1],J:insert,K:[1,2,"W"]}],
    [[1],[["splice","K",1],["concat","^"],["setAt","P",2],["flat","J"],["slice",1,-1]],
        {K:[0,1],P:[0,2,"G"],J:[0,1,"F"]}],
    [[2],[["sliceCount","J",1],["splice","P",0,9],["growTo",3],["growTo","K"]],
        {J:[0,"F"],P:[1,"G"],K:[0,3,"W"]}],
    [["E"],[["sliceCount","K",1],["splice","J",1],["with",0,1],["concat",0,"^"]],
        {K:key,J:[-1,0,"F"]}],
    [[1,2],[["copyWithin",0,"P"],["concat","gap"],["push","J"],["unshift",2],["flat","K"]],
        {P:[1,"G"],J:[1,"F"],K:key}],
    [[1,2],[["splice","E",1,9],["splice","K","J",1],["toSpliced",3,0,6],["repair"]],
        {K:key,J:insert}],
    [[1,2],[["fill",1,"J"],["fill",1,"P"],["slice",0,"K"],["concat","^"],["shift"]],
        {J:[0,2],P:[0,2,"G"],K:key}]
]

export function* regressions() {
    for (const [a,steps,choices] of examples) {
        function* plans(inputs,order,remaining) {
            if (!remaining.length) {
                for (const reverse of [false,true]) yield {a,steps,inputs,order,reverse}
                return
            }
            for (const [i,name] of remaining.entries()) for (const x of choices[name])
                yield* plans({...inputs,[name]:x},[...order,name],remaining.toSpliced(i,1))
        }
        yield* plans({},[],Object.keys(choices))
    }
}

const sources=[[],[1],[1,1],[1,2],[2,1],["_",2],["E",2],[2,"_",1],[1,"_",1]]
const stable=[
    ["slice"],["slice",1],["slice",-1],["slice",-2],["slice",0,1],["slice",1,-1],
    ["slice",0,"E"],["splice","G",0,9],["splice","E",1],["splice",0,0,9],["splice",1,1,7],
    ["toSpliced",0,0,8],["with",0,1],["assign",0,1],["delete",0],["deleteAt",1],["delete","length"],
    ["fill",1],["fill",1,0,1],["copyWithin",1,0],["copyWithin",0,1],["copyWithin",1,0,2],
    ["repair"],["resize",0],["resize",2],["trimTo",2],["growTo",3],["trimBy",1],
    ["push",1],["unshift",2],["pop"],["shift"],["reverse"],["toReversed"],
    ["concat","gap"],["concat","empty"],["concat","@"],["concat","$"],["concat",0,"^"],
    ["flat",0],["flat",1],["flat","E"],["sort"],["toSorted"],["sort","E"]
]
function variable(x) {
    return [["slice",x],["slice",0,x],["sliceCount",x,1],["trimTo",x],["resize",x],["growTo",x],
        ["splice",x,0,9],["splice",x,1],["splice",0,x,9],["toSpliced",x,0,7],
        ["assign",x,1],["setAt",x,2],["delete",x],["deleteAt",x],["with",x,2],
        ["fill",1,x],["copyWithin",x,0],["copyWithin",1,0,x],["copyWithin",0,x],
        ["concat",x],["concat",x,"@"],["push",x],["flat",x],["sort",x],["toSorted",x]]
}
const variableSteps=Object.fromEntries(keys.map(x=>[x,variable(x)]))
export function* programs(count,seed=844) {
    const pick=list=>{
        seed=(Math.imul(seed,1664525)+1013904223)>>>0
        return list[Math.floor(seed*list.length/2**32)]
    }
    for (let i=0;i<count;i++) {
        const a=pick(sources),n=pick([4,5,6,7])
        const steps=Array.from({length:n},()=>pick(stable))
        const indexes=steps.map((_,j)=>j)
        function replace(step) {
            const j=pick(indexes)
            indexes.splice(indexes.indexOf(j),1)
            steps[j]=step
        }
        const order=pick([["J","K"],["K","J"],["P","K","J"],["J","P","K"]])
        const inputs={}
        for (const x of order) {
            const step=pick(variableSteps[x]),op=step[0]
            replace(step)
            const err={K:"W",J:"F",P:"G"}[x]
            inputs[x]=pick(op==="concat" ? ["empty","gap","@",1,err] :
                op==="sort" || op==="toSorted" ? ["asc","desc","throw",err] :
                op==="delete" || op==="assign" ? [0,1,3,"length","push","01",err] :
                ["trimTo","growTo","resize"].includes(op) ? [0,1,2,3,err] : [-1,0,1,2,err])
        }
        if (i%4===0) replace(pick([["sort"],["toSorted"],["repair"]]))
        if (i%4===1) replace(pick([["concat","^"],["concat","@"],["concat","$"]]))
        yield {a,steps,inputs,order,reverse:!!pick([0,1])}
    }
}

// Hold at least two arguments of one command. P can occur in both
// commands, for example as a new payload and as a later control.
// Keep the other commands and vary their order around these two.
export function* jointInputs(count,seed=8142) {
    let state=1239747
    const index=n=>{
        state=(Math.imul(state,1664525)+1013904223)>>>0
        return (state>>>8)%n
    }
    const pick=list=>list[index(list.length)]
    const base=[[1,"_",2],[1,1,"_","_"],[1,"E",2],["_",2,"E",1],["_","_","_"],["E","_",1,"E"]]
    const extra=[["reverse"],["trimBy",1],["growTo",3],["flat","E"],["toSorted"],["repair"],
        ["toReversed"],["splice","E",1,9],["fill",2,1],["slice",1,-1],["concat","$"],
        ["concat","gap"],["toSpliced",1,0,8],["concat",0,"^"]]
    const together=[["splice","K","J",1],["toSpliced","K","J",9],["slice","K","J"],["sliceCount","K","J"],
        ["copyWithin","K","J",3],["copyWithin",0,"K","J"],["copyWithin","K","J","P"],["fill",1,"K","J"],
        ["fill","P","K","J"],["with","K","J"],["setAt","K","J"],["splice","K","J","P"]]
    const separate=[["splice","P",1,9],["toSpliced","P",0,6],["copyWithin","P",0],["delete","P"],
        ["assign","P",2],["concat","P","@"],["growTo","P"],["trimTo","P"],["resize","P"],
        ["slice",-2,"P"],["push","P"],["fill",6,1,"P"],["flat","P"]]
    for (const sample of programs(count,seed)) {
        const order=pick([["K","J","P"],["J","P","K"],["P","K","J"],["P","J","K"],["J","K","P"],["K","P","J"]])
        const a=index(2) ? pick(base) : sample.a
        const inputs={K:pick([0,1,2,3,-1,-2,"W"]),J:pick([0,1,2,3,"F"]),P:pick([0,1,2,3,"G"])}
        const steps=sample.steps.filter(t=>!t.some(x=>order.includes(x)))
        const pair=[pick(together),pick(separate)]
        while (steps.length<3) steps.push(pick(extra))
        for (const command of pair) steps.splice(index(steps.length+1),0,command)
        if (steps.length<7) steps.push(pick(extra))
        yield {...sample,a,steps,order,inputs}
    }
}

// Compare the receiving Array. The commands have different direct
// results. A pending answer on just one side earns no deadline here.
function spellings() {
    let pairs=0
    for (const a of sources) for (const K of [0,1,"W"]) for (const J of [0,2,"F"])
    for (const order of [["K","J"],["J","K"]]) {
        const setup=[["trimTo","K"],["assign",0,7],["push",8]]
        for (const [left,right] of [
            [["unshift",9],["splice",0,0,9]],
            [["concat","empty"],["slice"]]
        ]) {
            const pair=[left,right].map(step=>({a,steps:[...setup,step,["splice","J",0,6]],
                order,inputs:{K,J},reverse:order[0]==="J"}))
            for (const input of pair) check(input)
            const [x,y]=pair.map(input=>sequential(input).v)
            // The model names insertion sites differently for splice
            // and unshift. Compare their observable slots and evidence.
            const result=v=>[v.cells.map(({data,present,flag,loss})=>({data,present,flag,loss})),
                v.tokens,v.rejects]
            assert.deepEqual(result(x),result(y))
            const points=Array.from({length:x.length+1},(_,i)=>i)
            for (let ready=0;ready<=order.length;ready++) {
                const [u,v]=pair.map(input=>observations(evaluate(input,ready),points).out)
                for (const [key,value] of Object.entries(u))
                    if (value!==WAIT && v[key]!==WAIT) compare("equivalent "+key,value,v[key],true)
            }
            pairs++
        }
    }
    return pairs
}

export function campaign(inputs,log) {
    let count=0,bindings=0,checkpoints=0,sorts=0,aliases=0,failures=0
    for (const input of inputs) {
        count++
        try {bindings+=check(input)}
        catch (error) {
            const {key}=issue(input)
            const small=shrink(input,key)
            const failure={count,small,...issue(small)}
            if (!log) throw Error(JSON.stringify(failure),{cause:error})
            log(failure,input)
            failures++
        }
        checkpoints+=input.order.length+1
        if (input.steps.some(([op])=>op==="sort" || op==="toSorted")) sorts++
        if (input.steps.some(step=>step.some(x=>x==="@" || x==="$" || x==="^"))) aliases++
    }
    return {count,checkpoints,bindings,sorts,aliases,failures}
}

if (import.meta.main) {
    const count=process.argv.includes("--sample") ? 100000 : 1500
    const reduced=campaign(regressions())
    const pairs=spellings()
    const requested=process.argv.find(x=>x.startsWith("--seed="))
    const seed=requested ? Number(requested.slice(7)) : 844
    assert(Number.isInteger(seed) && seed>=0 && seed<2**32)
    const sampled=campaign(programs(count,seed))
    const joint=campaign(jointInputs(process.argv.includes("--sample") ? 36000 : 500,seed))
    console.log(JSON.stringify({reduced,pairs,seed,sampled,joint}))
}
