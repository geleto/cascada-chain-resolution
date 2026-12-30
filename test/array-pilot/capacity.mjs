import assert from "node:assert/strict"
import * as C from "../../src/array/capacity.js"
import * as R from "../../src/array/rope.js"
import * as E from "../../src/array/evaluate.js"
import { handle } from "../../src/array/adapter.js"
import { LIMIT as M } from "../../src/array/coordinates.js"
import { project } from "../../src/array/traversal.js"
import { held,source,k,p,array,apply,copy,edit,node,shape,slot,part,read,exported,WAIT,HOLE,
    policies,bound,pull } from "./fixture.mjs"
import { inputOf } from "../array-worlds/ordinary.mjs"
import { validate } from "../array-cases/catalogue.mjs"
import { limits,groups } from "../array-cases/limits.mjs"
import { isolated } from "../reference/array-worlds/program/isolated.mjs"
import { classify,pilots } from "./compare.mjs"
import { policy } from "./program.mjs"
import { compareTrials } from "./decisions.mjs"

const undef={$:"undefined"},managed={$:"managed"}
const sparse=n=>node(R.span(n,HOLE))
const problem=name=>source(100,{kind:"ArrayCapacityExceeded",source:name})
const error=v=>v.root && v.root.origins.source
const active=v=>error(v) ?? managed
const item=(v,i)=>error(v) ?? read(v,i)
const length=v=>error(v) ?? shape(v).length
const has=v=>!!v.root || bound(v).has
const publication=(owner,key)=>({owner,identity:true,writes:[key]})

function received(value,view,route) {
    if (route==="move") return slot(array(part(value)),0).cell.array
    if (route==="select") {
        const h=handle(E.snapshot(value,view),view)
        assert.equal(h.select(view),h)
        assert.equal(h.width().length,shape(value).length)
    }
    return value
}

function run(input,view,route) {
    const {controls,initial}=input
    const feedback=!!controls.K.value.from
    const base=received(array(...initial.a),view,route)
    const capacity=problem(input.commands[0][0])
    const timeline=[]
    const values={},effects={}
    const capture=when=>timeline.push({when,values:{...values},effects:{...effects}})
    if (route==="move") for (const name of Object.keys(initial)) values["move."+name]=undef
    const delivery=controls.K.delivery
    if (delivery==="sync") capture("callback.K.1")
    function join(K,P) {
        const parts=feedback ? controls.P ? [K,P] : [K] : [K,part(array("footer"))]
        return apply(base,"concat",parts,{capacity}).direct
    }
    const pending=delivery==="held"
    const initialK=pending ? held(k) : part(sparse(controls.K.value.length))
    const start=C.adopt(join(initialK,held(p)))
    const selected=feedback ? copy(start,"slice",0,1) : copy(start,"slice",-1)
    const ticket=start.producer
    assert.equal(selected.producer,ticket)
    assert(!selected.local,"a proved one-slot result needs no local decision")
    if (pending) assert(ticket)
    const release=ticket && C.retain(ticket)
    const selectedLink=E.snapshot(selected,view)
    if (feedback) Object.assign(values,{x:active(start),t:active(selected),
        cell:item(selected,0),width:length(selected),copy:exported(selected),count:length(start)})
    else {
        Object.assign(values,{joined:active(start),cut:active(selected),early:item(start,-1),
            n:length(start),parent:undef,deep:has(selected),change:undef})
        effects.parent=publication("record","t")
        effects.change=publication("joined","root")
    }
    capture("issue")
    capture("drained")
    let output=start
    for (const key of input.schedule) {
        if (feedback && key==="K") C.depend(ticket,selected.producer,true)
        const K=feedback ? part(selected) : part(sparse(controls.K.value.length))
        const P=key==="P" ? part(sparse(controls.P.value.length)) : held(p)
        output=join(K,P)
        values[feedback ? "count" : "n"]=length(output)
        if (output.local) assert.equal(C.status(ticket).state,C.OPEN)
        else {
            C.prove(ticket,output.root)
            assert.equal(C.status(ticket).state,output.root ? C.FAILED : C.FIT)
        }
        capture(key)
    }
    const cut=C.current(E.read(selectedLink).value)
    if (feedback) {
        values.fresh=error(cut) ?? exported(cut)
        values.late=item(output,1)
        if (input.after[input.schedule.at(-1)].some(x=>x[0]==="whole")) values.whole=exported(output)
    } else {
        Object.assign(values,{late:item(output,-1),lateDeep:has(cut),child:item(cut,0),current:exported(array())})
    }
    const prefix=pending ? input.schedule.at(-1) : "parked"
    capture(prefix+".issue")
    capture(prefix+".drained")
    release?.()
    return timeline
}

export function sparseTrials(ledger) {
    const ids=pilots()
    const stats={ids:0,variants:0,questions:0,effects:0}
    for (const group of groups) for (const raw of limits(group)) {
        if (!ids.has(raw.id)) continue
        stats.ids++
        const program=validate(raw),input=inputOf(program)
        for (const mode of program.modes) for (const route of program.routes) {
            const actual=run(input,policy[mode],route)
            const oracle=isolated(input,Object.keys(policies).find(key=>policies[key]===policy[mode]),route)
            assert.equal(actual.length,oracle.timeline.length)
            stats.variants++
            for (const [j,{when,values,effects}] of oracle.timeline.entries()) {
                const out=actual[j]
                assert.equal(out.when,when)
                const verify=(key,v,got)=>{
                    const status=classify(got,v)
                    const row={id:program.id,mode,route,when,key,status}
                    assert(!["unsound","missing","late"].includes(status),JSON.stringify({...row,v,got}))
                    stats[status]=(stats[status]??0)+1
                    ledger?.(row)
                }
                for (const [name,v] of Object.entries(values)) {
                    stats.questions++
                    verify(name,v,out.values[name])
                }
                for (const [name,x] of Object.entries(effects)) {
                    stats.effects++
                    assert.equal(out.effects[name].owner,x.owner)
                    for (const field of ["writes","identity"]) verify(name+"."+field,x[field],out.effects[name][field])
                }
            }
        }
    }
    assert.equal(stats.variants,81)
    return stats
}

// A captured, indexed parent has exactly one child here. These are the
// pure changes of the count. Real topology is repeated at the adapter gate.
function retirement({group}) {
    for (const order of ["before","after"]) for (const n of [M,M-1]) {
        const add=group(order+"/"+n)
        const capacity=problem("concat")
        const produce=K=>apply(array(),"concat",[K,part(array("footer"))],{capacity}).direct
        const result=C.adopt(produce(held()))
        const child=copy(result,"slice",-1)
        const old=read(child,0)
        add("issue","footer",old)
        const parent={child,active:true,errors:Number(has(child))}
        add("issue","parent hasError",parent.errors!==0)
        parent.active=false
        const reenter=()=>{
            parent.active=true
            parent.errors=Number(has(C.current(parent.child)))
        }
        if (order==="before") {
            reenter()
            add("reenter first","child",item(C.current(child),0))
        }
        const published=produce(part(sparse(n)))
        C.prove(result.producer,published.root)
        if (parent.active) parent.errors=Number(has(C.current(child)))
        else reenter()
        const current=C.current(parent.child)
        if (parent.errors) {
            add("K","original",published.root===current.root && error(published)===error(current))
            add("K","producer",[error(current).source,error(current).kind])
        } else add("K","fitting",{child:exported(current)})
        add("K","earlier read",old)
    }
}

function crossings({add,policy}) {
    const entered=C.adopt(copy(array(1),"concat",held(),part(array("footer"))))
    const h=handle(E.snapshot(entered,policy),policy)
    const saved=slot(array(part(entered)),0).cell.array
    add("issue","direct",[item(saved,0),item(saved,-1),Object.keys(policies).find(k=>policies[k]===h.view)])
    add("mutate","new tail",item(edit(entered,"push","later"),-1))
    add("issue","full data",exported(saved))
    const wrapper=held()
    add("wrapper","ordinary availability",wrapper.blockers ? WAIT : wrapper.value)
    add("delivered","identity",pull(project(copy(array(1),"concat",part(array()),part(array("footer"))),
        policy),[],1).value().value)
}

export const producers={covers:id=>id==="retired-capacity" || id==="two-engines",
    run:x=>x.id==="two-engines" ? crossings(x) : retirement(x)}

if (import.meta.main) {
    console.log(JSON.stringify(sparseTrials()))
    console.log(JSON.stringify(await compareTrials([producers])))
}
