// Replay every legal pull order in each history. A receipt must keep
// all of its established fields as the controls refine. The paired
// model checks in interleavings.mjs independently grade delivery times.
import assert from "node:assert/strict"
import {inputOf} from "../array-worlds/ordinary.mjs"
import {simulate} from "./program.mjs"
import {allFields,histories} from "./readers.mjs"

const K={control:"K"},J={control:"J"},P={control:"P"},B={error:"B"}
export const ordersOfThree=["KJP","KPJ","JKP","JPK","PKJ","PJK"]
const joint=[["splice!",K,J,6],["splice!",K,J],["toSpliced",K,J,7],["slice",K,J],
    ["sliceCount",K,J],["fill!",7,K,J],["copyWithin!",K,J],["copyWithin!",0,K,J]]
const ops=x=>[["concat",x],["push!",x],["growTo!",x],["trimBy!",x],["slice",0,x],["slice",x],
    ["splice!",x,1],["splice!",x,0,9],["splice!",0,x,9],["toSpliced",x,0,9],["fill!",3,x],["with",x,5],["setAt!",x,5]]
const after=[["slice"],["slice",1],["slice",-1],["pop!"],["shift!"],["push!",7],["unshift!",8],
    ["growTo!",2],["trimBy!",1],["repair"],["reverse!"],["flat",0],["toReversed"]]

export function program(a,steps,values,order) {
    const commands=[]
    let name="a"
    for (const [i,[op,...inputs]] of steps.entries()) {
        const next="x"+i
        commands.push([next,op,name,...inputs])
        if (!op.endsWith("!") && !["repair","set","delete"].includes(op)) name=next
    }
    commands.push(["o","open",name,{fields:allFields}],["pull","pull","o",8])
    const controls=Object.fromEntries(values.map((value,i)=>["KJP"[i],{delivery:"held",value}]))
    return {id:JSON.stringify([a,steps,values,order]),initial:{a},commands,checks:[],controls,schedule:[...order]}
}

function* basic() {
    // Even when deletion makes the copy a no-op, its destination
    // remains distinct from the original hole across the insertion.
    for (const order of ["KJ","JK"]) for (const k of [0,1,B]) for (const j of [0,1,2,B])
        yield program([{$:"hole"},2],[["delete",K],["copyWithin!",1,0],["splice!",J,0,9]],[k,j],order)
    // An earlier occurrence of the last 2 may appear on delivery.
    // The second copy is already in scope when the first is hidden.
    const ref=from=>({from,path:[]})
    for (const k of [[],[1,2],B]) {
        yield program([1,2],[["concat",K],["slice",1],["concat",ref("x0")]],[k],"K")
        yield program([1,1],[["concat",K],["slice",1],["concat",ref("x0")]],[k],"K")
    }
    // At J=0 shift removes the inserted item. The original 2 remains
    // locatable while K and its possible structural contribution are held.
    yield program([B,2],[["concat",K],["splice!",J,0,9],["shift!"]],[1,0],"JK")
    for (const a of [[1],[1,2]]) for (const order of ["KJ","JK"])
        for (const [k,j] of [[0,0],[1,2],[B,0],[0,B],[B,B]]) {
            for (const x of joint) for (const y of after) yield program(a,[x,y],[k,j],order)
            for (const x of ops(K)) for (const y of ops(J)) yield program(a,[x,y],[k,j],order)
        }
    // An empty receiver with a loss can never become clean just because
    // an intervening concat is still waiting for its operand.
    for (const order of ordersOfThree)
        yield program([],[["resize!",K],["concat",J],["toSpliced",P,0,9]],[-1,B,B],order)
}

function sampler(seed) {
    return xs=>{
        seed=(Math.imul(seed,1664525)+1013904223)>>>0
        return xs[Math.floor(seed*xs.length/2**32)]
    }
}
const sources=[[1],[1,2],[],[B,2],[{$:"hole"},1],[1,2,3]]
const endings=[["slice",0,1],["splice!",1,1],["splice!",B,0,9],["splice!",0,B],
    ["slice",1,-1],["flat",B],["fill!",B],["splice!",1,0,8],["with",0,B]]

function* longer() {
    const actions=[...after,...endings],pick=sampler(180)
    for (let i=0;i<18000;i++) {
        const a=pick(sources)
        const x=pick(ops(K)),y=pick(ops(J)),z=pick(actions),v=pick(actions),both=pick(joint)
        const steps=pick([[x,y,z],[x,z,y],[both,v,z],[both,z,v]])
        const k=pick([-1,0,1,2,B]),j=pick([-2,0,1,3,B])
        yield program(a,steps,[k,j],pick(["KJ","JK"]))
    }
    const choose=sampler(914)
    const edit=x=>choose([...ops(x),["trimTo!",x],["resize!",x],["sliceCount",0,x],["deleteAt!",x]])
    const value=()=>choose([0,1,2,3,-1,B])
    for (let i=0;i<5000;i++) {
        const a=choose(sources)
        const steps=choose([[edit(K),edit(J),edit(P)],[choose(joint),edit(P)]])
        if (choose([0,1])) steps.push(choose([...after,["resize!",2],...endings]))
        const order=choose(ordersOfThree)
        yield program(a,steps,[value(),value(),value()],order)
    }
}

function verify(p,mode) {
    let orders=0
    const {timeline}=simulate(inputOf(p),mode,"direct")
    for (const path of histories("o",timeline)) {
        const facts=new Map()
        for (const [time,row] of path.slice(0,-1)) {
            for (const [key,value] of facts) assert.deepEqual(row[key],value,time+" "+key)
            for (const [key,value] of Object.entries(row))
                if (!value?.pending && value?.$!=="pending") facts.set(key,value)
        }
        // All controls have delivered. A missing occurrence must not
        // leave a previously accepted binding permanently unresolved.
        for (const [key,value] of Object.entries(path.at(-2)[1]))
            assert(!value?.pending && value?.$!=="pending","unresolved "+key)
        orders++
    }
    return orders
}

if (import.meta.main) {
    const inputs=process.argv.includes("--sample") ? longer() : basic()
    let variants=0,orders=0
    for (const p of inputs) for (const mode of ["Scatter","Stream","Complete"]) {
        try {orders+=verify(p,mode)}
        catch (error) {throw Error(mode+" "+p.id,{cause:error})}
        variants++
    }
    console.log(JSON.stringify({variants,orders}))
}
