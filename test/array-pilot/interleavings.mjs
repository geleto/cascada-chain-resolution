// Two independent inputs. Issue all observations before either delivery.
// Neither system learns the delivery order when creating a receipt.
import assert from "node:assert/strict"
import {check,stats} from "./compare.mjs"

const K={control:"K"},J={control:"J"},B={error:"B"}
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
        ["match","includes",name,1],["o","open",name],["pull","pull","o",8])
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
const tails=[["pop!"],["shift!"],["reverse!"],["repair"],["flat",0],["set","length",1],["toReversed"]]
for (const a of earlier) for (const b of later) for (const c of tails) run(a,b,c)
assert.equal(result.variants,294+2058)
console.log(JSON.stringify(result))
