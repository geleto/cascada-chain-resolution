// Outside the frozen Gate A selection. Generate inputs before asking
// either interpreter anything. check() compares the direct answer, writes,
// identity, point reads, deep questions and every reader history at each step.
import assert from "node:assert/strict"
import { check, stats } from "./compare.mjs"
import { allFields } from "./readers.mjs"

const error={error:"B"}
const loss={error:"G"}
const K={control:"K"},P={control:"P"}
const inputs={
    anchor:[-1,0,1,3,error],
    count:[0,1,3,error],
    key:[0,1,3,error],
    item:[6,error],
    part:[[],[8,9],error]
}
const methods={
    concat:"part",slice:"anchor anchor?","splice!":"anchor anchor? item?",
    toSpliced:"anchor anchor item?",with:"anchor item","setAt!":"anchor item",
    "deleteAt!":"anchor",set:"key item",delete:"key",length:"count",
    "push!":"item","unshift!":"item","growBy!":"count","growTo!":"count",
    "trimBy!":"count","trimTo!":"count","fill!":"item anchor? anchor?",
    "copyWithin!":"anchor anchor anchor?",flat:"count?"
}
const copies=new Set(["slice","concat","toSpliced","with","flat"])
const initial=[
    [[],[]],[[1],[]],[[1,2],[]],[[1,2,3],[]],[[{error:"I"},2],[]],[[{$:"hole"},1],[]],
    [[1,2],[["prior","splice!","a",loss,0,8]]],[[1],[["prior","splice!","a",loss,0,8]]],
    [[1,2],[["a","slice","a",0,loss]]]
]

function* argumentsFor(roles,held,args=[]) {
    const index=args.length
    if (index===roles.length || roles[index].endsWith("?")) {
        if (held!==undefined) yield {args,held}
        if (index===roles.length) return
    }
    const role=roles[index].replace("?","")
    if (held===undefined)
        yield* argumentsFor(roles,role,[...args,role==="part" || role==="item" ? P : K])
    for (const value of inputs[role]) yield* argumentsFor(roles,held,[...args,value])
}

function observe(name,end) {
    return [
        ["n","read",name,"length"],["has","has",name],["errors","errors",name],["export","export",name],
        ["first","at",name,0],["next","at",name,1],["last","at",name,-1],
        ["reader","open",name,{end,fields:allFields}],["pull","pull","reader",8]
    ]
}

export function* programs() {
    for (const [i,[a,setup]] of initial.entries()) for (const [method,roles] of Object.entries(methods)) {
        for (const {args,held} of argumentsFor(roles.split(" "),undefined)) {
            const key=held==="part" || held==="item" ? "P" : "K"
            const value=held==="part" ? [5,6] : held==="item" ? 7 : 0
            const cmd=method==="length" ? ["op","set","a","length",...args] : ["op",method,"a",...args]
            const receiver=copies.has(method) ? "op" : "a"
            for (const [follow,...extra] of [[],["repair"],["setAt!",9,6],["slice"]]) {
                const commands=[...setup,cmd]
                if (follow) commands.push(["again",follow,receiver,...extra])
                // A sample of small widths cannot certify room for a
                // repaired payload at the native limit. Keep the grant
                // on the guaranteed prefix and then widen it. The sparse
                // trials exercise the same open inputs at full credit.
                const growing=follow==="repair" && ["concat","growBy!","growTo!"].includes(method)
                const after=growing ? {[key]:[["more","grant","reader",0,8]]} : undefined
                commands.push(...observe(follow==="slice" ? "again" : receiver,growing ? a.length : Number.MAX_SAFE_INTEGER))
                const id=JSON.stringify([i,method,args,follow])
                yield {id,initial:{a},commands,checks:[],controls:{[key]:{delivery:"held",value}},
                    schedule:[key],after,modes:follow ? ["Scatter"] : ["Scatter","Stream","Complete"]}
            }
        }
    }
}

function matrix() {
    const result=stats()
    for (const p of programs()) {
        result.ids++
        for (const mode of p.modes) check(p,mode,"direct",result)
    }
    assert.equal(result.ids,2619*4)
    assert.equal(result.variants,2619*6)
    return result
}

// Exercise additional actual deliveries independently of the catalogue
// and of the settled-completion comparisons in checkpoints.mjs.
function deliveries() {
    const result=stats()
    for (const p of programs()) {
        const [key]=Object.keys(p.controls)
        const values=key==="K" ? [1,3,{error:"Z"}] : [0,{error:"Z"}]
        for (const value of values) {
            result.ids++
            const controls={[key]:{delivery:"held",value}}
            check({...p,id:p.id+" "+JSON.stringify(value),controls},"Scatter","direct",result)
        }
    }
    assert.equal(result.variants,27900)
    return result
}

if (import.meta.main) console.log(JSON.stringify(process.argv.includes("--deliveries") ? deliveries() : matrix()))
