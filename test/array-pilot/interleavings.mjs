// Issue all observations before any input delivers.
// Neither system learns the delivery order when creating a receipt.
import assert from "node:assert/strict"
import {check,stats} from "./compare.mjs"
import {allFields} from "./readers.mjs"
import {program,ordersOfThree} from "./cursor-refinement.mjs"

const K={control:"K"},J={control:"J"},P={control:"P"},B={error:"B"}
const earlier=[
    ["splice!",K,0,9],["slice",0,K],["fill!",4,K],["copyWithin!",0,K],
    ["setAt!",K,7],["push!",K],["toSpliced",K,0,8]
]
const later=[
    ["push!",J],["fill!",J],["splice!",J,0,5],["toSpliced",J,0,6],
    ["copyWithin!",0,J],["slice",J],["with",J,0]
]
function build(a,b,c,schedule,k,j) {
    const commands=[]
    let name="a"
    function issue(id,[op,...args]) {
        if (!op) return
        commands.push([id,op,name,...args])
        if (!op.endsWith("!") && op!=="set" && op!=="repair") name=id
    }
    issue("x",a)
    issue("y",b)
    issue("z",c)
    commands.push(["n","read",name,"length"],["h","has",name],["e","errors",name],
        ["out","export",name],["front","at",name,0],["back","at",name,-1],
        ["match","includes",name,1],["o","open",name,{fields:allFields}],["pull","pull","o",8])
    return {id:[a[0],b[0],c[0],schedule.join(""),k.error??k,j.error??j].join("."),initial:{a:[1,2]},
        commands,checks:[],controls:{K:{delivery:"held",value:k},J:{delivery:"held",value:j}},schedule}
}

const result=stats()
function run(a,b,c) {
    for (const order of [["K","J"],["J","K"]]) for (const [k,j] of [[0,1],[B,0],[1,B]]) {
        const input=build(a,b,c,order,k,j)
        result.ids++
        check(input,"Scatter","direct",result)
    }
}
for (const a of earlier) for (const b of later) run(a,b,[])
// Follow each pair with a width change, orientation change, status
// transition or depth-zero expansion, including both orders of delivery.
const tails=[["pop!"],["shift!"],["reverse!"],["repair"],["flat",0],["resize!",1],["toReversed"]]
for (const a of earlier) for (const b of later) for (const c of tails) run(a,b,c)
assert.equal(result.variants,294+2058)
// Issue before either delivery, then cross-check every order of
// accepted bindings, including a terminal followed by a later read.
const overlapping=[
    [[1],[["splice!",K,J,6],["push!",7]],0,0],
    [[1,2,3],[["splice!",K,J,6],["fill!",B],["splice!",1,0,8]],1,-2],
    [[1,2],[["toSpliced",K,J,6],["pop!"]],-1,1],
    [[1],[["concat",K],["splice!",J,0,6]],-1,B],
    [[1],[["concat",K],["growTo!",J]],0,2],
    [[1,2,3],[["toSpliced",K,J,7],["unshift!",8],["slice",0,1]],B,-2],
    [[B,2],[["toSpliced",K,0,9],["toSpliced",J,0,9],["flat",B]],2,3],
    [[1],[["splice!",K,J],["with",0,B],["splice!",1,0,8]],B,0],
    [[1],[["splice!",K,J],["shift!"],["unshift!",8]],2,B],
    [[{$:"hole"},1],[["concat",K],["splice!",B,0,9],["growTo!",J]],-1,3],
    [[1,2],[["splice!",K,J],["unshift!",7]],-2,1]
]
function compare(p) {
    result.ids++
    for (const mode of ["Scatter","Stream","Complete"]) check(p,mode,"direct",result)
}
for (const [a,steps,k,j] of overlapping) for (const order of ["KJ","JK"])
    compare(program(a,steps,[k,j],order))
// A fixed width does not pin a moving occurrence. Cropping may exclude
// it, while growth must keep the guaranteed survivors available.
for (const last of [["trimTo!",2],["resize!",2],["resize!",3],["resize!",4],["growTo!",4]])
    compare(program([1,2],[["splice!",K,0,9],last],[1],"K"))
compare(program([],[["concat",K,[1]],["resize!",2]],[1],"K"))
for (const last of [["resize!",3],["slice",0,3]])
    compare(program([1],[["concat",K,[2,3]],last],[1],"K"))
for (const order of ordersOfThree)
    compare(program([1,2],[["splice!",K,0,9],["trimTo!",J],["toSpliced",P,0,9]],[B,2,B],order))
assert.equal(result.variants,2352+66+24+18)
// A held property name can still select a read-only Array member. Grade
// the Error queries and iteration separately from append and rear access.
for (const op of ["delete","set"]) for (const a of [[],[{$:"hole"}],[1,2]])
    for (const key of ["length","push","resize","toString",0,"unused",B]) {
        const commands=[["edit",op,"a",K,...(op==="set" ? [9] : [])],["held","has","a"],
            ["tail","push!","a",7],["last","at","a",-1],["n","read","a","length"],
            ["out","errors","a"],["o","open","a",{fields:allFields}],["pull","pull","o",8]]
        compare({id:JSON.stringify([a,op,key]),initial:{a},commands,checks:[],
            controls:{K:{delivery:"held",value:key}},schedule:["K"]})
    }
assert.equal(result.variants,2352+108+126)
// Check arity separately from delivery. A missing payload still stores
// undefined, and a failed directional control has its own write footprint.
const observations=["at","hasOwnAt","lengthAtLeast","indexOf","lastIndexOf","lastOffsetOf","includes"]
for (const op of ["slice","sliceCount","splice!","toSpliced","fill!","fillCount!","copyWithin!",
    "copyWithinCount!","setAt!","with","deleteAt!","resize!","growTo!","trimTo!","trimBy!","growBy!","flat",...observations]) {
    for (const args of [[],[0],[undefined],[1,undefined],[1,0,undefined],[B]]) {
        const name=op.endsWith("!") ? "a" : "r"
        const commands=[["r",op,"a",...args]]
        if (!observations.includes(op))
            commands.push(["out","export",name],["h","has",name],["n","read",name,"length"])
        const id=JSON.stringify([op,...args])
        result.ids++
        check({id,initial:{a:[1,2]},commands,checks:[],controls:{},schedule:[]},"Scatter","direct",result)
    }
}
console.log(JSON.stringify(result))
