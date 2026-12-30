// A total converted start guarantees the insertion. Keep the bare
// control beside it to test the weaker guarantee on ordinary failure.
import assert from "node:assert/strict"
import * as F from "../../src/array/facts.js"
import * as L from "../../src/array/lower.js"
import { handle } from "../../src/array/adapter.js"
import { snapshot } from "../../src/array/evaluate.js"
import { project, MEMBER } from "../../src/array/traversal.js"
import { array,apply,exported,visible,slot,shape,bound,exact,held,k,j,source,WAIT,PREFIX,
    part,pull } from "./fixture.mjs"
import { compareTrials } from "./decisions.mjs"

const miss=source(10,"edit")
const item=v=>({...F.payload(v),token:v})

function program(policy,route,action,start,key) {
    const insertion=apply(array(item("A")),"splice",[start,0,item("X")])
    let a=insertion.next
    if (route==="move") a=slot(array(part(a)),0).cell.array
    if (route==="select") {
        const h=handle(snapshot(a,policy),policy)
        assert.equal(h,h.select(policy))
    }
    const assign=action==="set"
    const {next}=apply(a,assign ? L.assignment : L.deletion,assign ? [key,1] : [key],{miss})
    return {a,next,result:insertion.direct,view:project(next,policy)}
}

// Pick the newly inserted occurrence first on a tie between two
// survivors. Also follow every other choice to the next request.
function choices(view,limit,seen) {
    const options=[]
    view.offer(0,limit,seen,x=>options.push(x.binding))
    if (options.length===2 && options[0].kind===MEMBER) options.reverse()
    return options
}

function orders(view,limit,seen) {
    const paths=[]
    for (const option of choices(view,limit,seen)) {
        const branch=[...seen,option]
        assert(branch.length<=limit)
        paths.push(...orders(view,limit,branch))
    }
    return paths.length ? paths : [seen]
}

function test(add,policy,route,action,key,start,first) {
    const last=first==="J" ? "K" : "J"
    const phases=["issue","drained",first,first+".drained",last,last+".drained"]
    const readers={one:[[]],two:[[]]}
    let step
    for (const [n,when] of phases.entries()) {
        if (!(n%2)) {
            step=program(policy,route,action,
                n===4 || n===2 && first==="K" ? start : held(k,F.OK,F.NUMBER),
                n===4 || n===2 && first==="J" ? key : held(j))
            add(when,"before",shape(step.a).length)
            add(when,"a.n",shape(step.next).length)
            add(when,"edit",undefined)
            add(when,"insert",exported(step.result))
        }
        if (n===3) readers.fresh=[[]]
        const {view}=step
        for (const [name,earlier] of Object.entries(readers)) {
            const limit=name==="one" && n<3 ? 1 : name==="two" && n>=4 ? 4 : 2
            const paths=earlier.flatMap(s=>orders(view,limit,s))
            readers[name]=paths
            const bindings=paths[0].map(view.inspect)
            add(when,name+".bound",bindings.length)
            for (const other of paths) {
                assert.equal(other.length,bindings.length)
                if (n>=4) {
                    const ranks=other.map(x=>view.inspect(x).rank)
                    assert.equal(new Set(ranks).size,ranks.length)
                    assert(ranks.every(x=>x<limit))
                }
            }
            const moving=policy!==PREFIX && first==="J" && key===2
            for (const [i,hit] of bindings.entries()) {
                const id=name+"."+i
                add(when,id,"bound")
                if (n<2 || n===5) continue
                add(when,id+".rank",hit.loop.index0)
                let value=visible(hit.value())
                if (value==="<edit>") value={kind:"PropertyValidation",source:"edit"}
                add(when,id+".value",value)
                if (n>=4) continue
                if (moving) add(when,id+".source",hit.source.index0)
                else if (!i && !key && first==="J") add(when,id+".present",hit.source.present)
            }
            if (n<2 && policy===PREFIX) add(when,name+".rank",bindings[0].loop.index0)
            if (n===3 && moving) add(when,name+".survivors",bindings.map(x=>visible(x.value())).sort())
            if (n===5) {
                const sorted=bindings.sort((a,b)=>a.rank-b.rank)
                const values=sorted.map(x=>visible(x.value()))
                add("order",name+".logical",values)
                add("order",name+".ranks",sorted.map(b=>b.loop.index0))
                if (values.includes("<edit>")) add("order","rejection","PropertyValidation")
            }
        }
    }
    add(last,"a.has",bound(step.next).has)
    add(last,"a.errors",exact(step.next))
    add(last,"a.data",exported(step.next))
    const bare=program(policy,route,action,held(),key)
    add("bare","one credit",pull(bare.view,[],1)!==WAIT)
    add("bare","two credits",pull(bare.view,[],2)!==WAIT)
}

export const moving={
    covers:id=>id==="fixed" || id.startsWith("guaranteed-moving-"),
    run({id,policy,variant,add,group}) {
        if (id==="fixed") {
            for (const command of ["set","delete"]) for (const key of [0,2]) for (const first of ["K","J"])
                test(group([command,key,first].join("/")),policy,"direct",command,key,0,first)
        } else {
            const [,,op,j,k,first]=id.split("-")
            test(add,policy,variant,op,Number(j),Number(k),first)
        }
    }
}

if (import.meta.main) console.log(JSON.stringify(await compareTrials([moving])))
