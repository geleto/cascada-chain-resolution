// Use one pending input again in another command. Both uses settle in
// the same delivery, even when one is a control and one is a payload.
import {campaign,programs} from "./long-histories.mjs"

function alternatives(op,x,value) {
    if (op==="sort" || op==="toSorted") return [[op,x],["sort",x],["toSorted",x]]
    if (["@","gap","empty"].includes(value)) return [["concat",x],["concat",x,x],["concat",x,"^"]]
    if (["length","01","push"].includes(value)) return [["assign",x,8],["delete",x]]
    const commands=[
        ["slice",x],["slice",0,x],["splice",x,1,8],["with",x,2],["concat",x],
        ["copyWithin",0,x,3],["copyWithin",x,1,3],["fill",1,0,x],["setAt",x,1],["deleteAt",x],
        ["toSpliced",x,1,2],["toSpliced",x,0,1],["push",x],["unshift",x],
        ["fill",x],["assign",0,x],["flat",x],["splice",x,0,x]
    ]
    if (value<0) return commands
    return commands.concat([["delete",x],["assign",x,2],["resize",x],["growBy",x],["growTo",x],["trimBy",x]])
}

function* reused(inputs) {
    let state=811903
    const index=n=>{
        state=(Math.imul(state,1664525)+1013904223)>>>0
        return (state>>>8)%n
    }
    const pick=list=>list[index(list.length)]
    const bases=[["_","_",2],["E",1,1],["_","E","_"],[2,1,2],[7,"_",7,1],[1,"E",2],[1,2,"_","_"]]
    for (const sample of inputs) {
        const x=pick(sample.order)
        const [op]=sample.steps.find(step=>step.includes(x))
        const extra=pick(alternatives(op,x,sample.inputs[x]))
        const steps=sample.steps.toSpliced(index(sample.steps.length+1),0,extra)
        const a=index(3) ? pick(bases) : sample.a
        yield {...sample,a,steps}
    }
}

console.log(JSON.stringify(campaign(reused(programs(24000,39201)))))
