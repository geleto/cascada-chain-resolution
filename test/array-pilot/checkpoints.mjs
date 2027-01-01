// Compare irrevocable facts with independent, fully decided executions.
// Held arguments in the candidate have open domains. These finite samples
// can disprove a decision but cannot, by agreement alone, prove a deadline.
import * as O from "../reference/array-worlds/index.mjs"
import * as F from "../../src/array/facts.js"
import * as L from "../../src/array/lower.js"
import {LIMIT} from "../../src/array/coordinates.js"
import {project} from "../../src/array/traversal.js"
import {array,apply,cell,held,bad,shape,bound,names,slot,visible,source,part,
    k,j,e,f,g,w,HOLE,WAIT,ORDERED,PREFIX,COMPLETE} from "./fixture.mjs"

const K="K",J="J",E="E",G="G",H="_"
const seeds=[
    [[],[]],[[1],[]],[[1,2],[]],[[1,2,3],[]],[[E,2],[]],[[H,2],[]],[[H],[]],
    [[1],[["splice",G,0,9]]],[[1,2],[["splice",G,0,9]]],
    [[],[["resize",G]]],[[1,2],[["slice",0,G]]],
    [[1],[["concat",G,9]]],[[1],[["assign",3,6]]]
]
const operations=x=>[
    ["slice",x],["slice",0,x],["slice",x,1],["slice",-1,x],["sliceCount",x,1],
    ["splice",x,0,9],["splice",x,1],["splice",0,x],["splice",1,x,9],
    ["splice",x,E],["splice",E,x],["toSpliced",x,0,9],["toSpliced",0,x,9],
    ["with",x,6],["setAt",x,7],["deleteAt",x],["assign",x,6],["delete",x],
    ["resize",x],["trimBy",x],["trimTo",x],["growTo",x],["growBy",x],
    ["fill",8,x],["fill",8,1,x],["copyWithin",0,x],["copyWithin",x,1],
    ["push",x],["concat",x],["flat",x]
]
const tails=[
    ["slice"],["slice",1],["slice",-1],["slice",0,1],["slice",1,-1],["slice",E],
    ["splice",0,1],["splice",1,0,9],["splice",E,0,9],["splice",0,E],["toSpliced",E,1],
    ["assign",0,E],["setAt",-1,7],["delete",0],["with",0,7],["deleteAt",E],
    ["resize",0],["resize",1],["resize",2],["resize",E],["trimBy",1],["trimBy",E],
    ["growTo",3],["growBy",1],["fill",4],["fill",9,1],["copyWithin",1,0],
    ["push",3],["unshift",4],["pop"],["shift"],["reverse"],["toReversed"],
    ["repair"],["concat",E],["flat",0],["flat",1],["flat",E]
]
const ops={assign:L.assignment,delete:L.deletion,repair:L.repair}
const copies=new Set(["slice","sliceCount","toSpliced","with","toReversed","concat","flat"])
const known={E:bad(e),G:bad(g),_:HOLE}
const original={E:O.bad(E),G:O.bad(G),_:O.hole}
const ports=[source(10,"x"),source(11,"y"),source(12,"z"),source(13,"t"),source(14,"u")]
const inputs=[
    {K:held(k),J:held(j,F.OK|F.SKIP,F.NUMBER)},
    {K:held(k,F.OK|F.SKIP,F.NUMBER),J:held(j)},
    {K:held(k,F.OK|F.SKIP,F.NUMBER),J:held(j,F.OK|F.SKIP,F.NUMBER)},
    {K:held(k),J:held(j)}
]
const arrays=[[],[8,9]]
function outcomes(x,steps,uses) {
    const err=x===K ? "W" : "F"
    const values=[0,1,3,O.bad(err)]
    const [op]=steps.find(command=>command.includes(x))
    if (!["resize","growTo","growBy","trimBy","trimTo","assign","delete"].includes(op))
        values.push(x===K ? -1 : -2)
    if (op==="concat" && !(F.options(uses[x])&F.SKIP)) values.push(...arrays)
    return values
}
function resolved(x,operand) {
    if (Array.isArray(x)) return O.literal(x)
    if (!O.failed(x)) return x
    return F.options(operand)&F.SKIP ? O.asUse(x,O.NUMBER,true) : x
}
function delivered(name,x,uses) {
    if (Array.isArray(x)) return part(array(...x))
    const use=O.failed(x) ? bad(name===K ? w : f) : cell(x)
    return F.options(uses[name])&F.SKIP ? F.expected(use,F.NUMBER) : use
}
const payload=(arg,uses)=>uses[arg] ?? known[arg] ?? cell(arg)
function pilot(a,steps,uses) {
    let v=array(...a.map((x,i)=>({...payload(x,uses),token:i}))),result
    for (const [i,[op,...args]] of steps.entries()) {
        const inputs=args.map((x,r)=>({...payload(x,uses),token:10*i+10+r}))
        const step=apply(v,ops[op] ?? op,inputs,{miss:ports[i],token:ports[i].source})
        v=step.next ?? step.direct
        result={v,direct:step.direct,write:step.write,item:step.item}
    }
    return result
}
function model(a,steps,uses) {
    let v=O.literal(a.map(x=>original[x] ?? x)),last
    for (const [i,[op,...args]] of steps.entries()) {
        last=O.run(v,op,args.map(x=>uses[x] ?? original[x] ?? x),{source:ports[i].source})
        v=copies.has(op) ? last.result : last.after
    }
    return {v,last}
}

const display=x=>O.failed(x) ? "<"+O.sources(x).join("+")+">" : x
const views=[ORDERED,PREFIX,COMPLETE],ends=[0,1,-1]
export function observations({v,direct,write,item},points=ends) {
    const info=bound(v),out={has:info.has,exact:names(info.exact)}
    if (write) out.changed=write.changed
    if (item) out.item=visible(item)
    const root=direct.root
    if (root && F.failure(root)) out.failed=names(root.blockers ? WAIT : root.origins)
    else if (!root) out.failed=null
    if (v.root) return {out}
    const {lo,hi,length}=shape(v)
    out.length=length
    for (const policy of views) {
        const {count,admission,first}=shape(v,policy)
        out["count"+policy]=count
        out.admission=admission
        out.first=first
    }
    const complete=project(v,COMPLETE)
    if (complete.refused) out.refusal=names(complete.evidence())
    for (const i of points) {
        const {use,cell}=slot(v,i)
        out["value"+i]=visible(use)
        out["present"+i]=cell.present ?? WAIT
    }
    return {out,lo,hi}
}

export function verify({out,lo,hi},{v,last},op,points=ends,final=false) {
    function test(key,want) {
        const got=out[key]
        if (got===WAIT && !final || Object.is(got,want) ||
            Array.isArray(got) && Array.isArray(want) && got.join()===want.join()) return
        throw Error(JSON.stringify({key,got,want}))
    }
    const reason=O.query(v)
    test("has",!!reason)
    test("exact",O.sources(reason))
    if ("changed" in out) test("changed",last.changed)
    if ("item" in out) test("item",display(last.result))
    if ("failed" in out && reportsFailure(op))
        test("failed",O.failed(last.result) ? O.sources(last.result) : null)
    if (lo===undefined) return
    if (O.failed(v) || v.status) throw Error("access")
    if (!(lo<=v.length && v.length<=hi)) throw Error(JSON.stringify({key:"bounds",lo,hi,n:v.length}))
    test("length",v.length)
    const loss=O.lossEvidence(v),count=O.loopLength(v)
    test("admission",!loss)
    test("count1",count)
    test("count2",O.loopLength(O.view(v,"prefix")))
    if (!loss) test("count3",count)
    const first=v.cells.findIndex(x=>x.loss)
    test("first",Math.min(first<0 ? Infinity : first,...v.tokens.map(t=>t.gap)))
    if ("refusal" in out) test("refusal",O.sources(loss))
    for (const i of points) {
        const x=v.cells.at(i)
        test("value"+i,display(O.visible(x)))
        test("present"+i,!!x?.present)
    }
}

// Replace a supplier, move a gap or discharge a rejection, then ask
// another edit to observe what survived. Include damage in the input.
export function* further() {
    const middle=[
        ["assign",0,E],["resize",1],["trimBy",1],["splice",1,1],
        ["resize",J],["splice",J,0,9],["setAt",J,7],["trimTo",J]
    ]
    const last=[
        ["slice",1],["slice"],["reverse"],["flat",E],["splice",0,E],
        ["repair"],["pop"],["resize",1]
    ]
    for (const [a,setup] of seeds) {
        if (!setup.length && a.length!==3 && !a.includes(H)) continue
        for (const step of operations(K)) for (const next of middle)
            for (const tail of last) yield [a,[...setup,step,next,tail],3]
    }
}

export function* histories() {
    // At width two the rear start drops gap zero. At one it overruns.
    yield [[H,2],[["splice",K,E],["splice",E,0,9],["slice",-2]],0]
    yield [[1],[["splice",G,0,9],["resize",K],["concat",E],["growTo",J]],2]
    for (const replace of [["with",J,6],["toSpliced",0,J,9]])
        yield [[E,2],[["splice",K,0,9],replace,["flat",E]],2]
    for (const [a,setup] of seeds) for (const step of operations(K)) {
        for (const t of tails) yield [a,[...setup,step,t],0]
        for (const t of operations(J)) for (const kind of [0,1,2,3]) yield [a,[...setup,step,t],kind]
    }
    // Both controls belong to a single edit. No ordering of two
    // independent edits can reproduce its relevance and veto rules.
    const joint=[["slice",K,J],["sliceCount",K,J],["splice",K,J],["splice",K,J,7],
        ["toSpliced",K,J],["toSpliced",K,J,7],["fill",4,K,J],["fillCount",5,K,J],
        ["copyWithin",K,J],["copyWithin",0,K,J],["copyWithinCount",0,K,J]]
    for (const [a,setup] of seeds) for (const both of joint) for (const t of [[],...tails])
        for (let kind=0;kind<inputs.length;kind++)
            yield [a,[...setup,both,...(t.length ? [t] : [])],kind]
    yield* further()
}

export const reportsFailure=op=>!["shift","pop","delete","assign","repair"].includes(op)

export function matrix(log,programsToCheck=histories()) {
    let programs=0,comparisons=0,refinements=0
    for (const [a,steps,kind] of programsToCheck) {
        const uses=inputs[kind]
        programs++
        let sample
        try {
            const observe=u=>observations(pilot(a,steps,u))
            const probe=observe(uses)
            // A delivery can reveal more answers. It cannot withdraw
            // a proof while the other input is still outstanding.
            function refine(name,value) {
                const next=observe({...uses,[name]:delivered(name,value,uses)})
                for (const key of Object.keys(probe.out)) {
                    if (key==="failed" && !reportsFailure(op)) continue
                    if (probe.out[key]!==WAIT && (!(key in next.out) || next.out[key]===WAIT))
                        throw Error(JSON.stringify({key,delivered:name,value:display(value),lost:probe.out[key]}))
                }
                // Every threshold settled by the old bounds stays settled.
                if (next.lo<probe.lo || Math.min(next.hi,LIMIT)>probe.hi)
                    throw Error(JSON.stringify({delivered:name,value:display(value),
                        before:[probe.lo,probe.hi],after:[next.lo,next.hi]}))
                refinements++
                return next
            }
            const op=steps.at(-1)[0],second=steps.some(t=>t.includes(J))
            const earlier=new Map()
            const deliveries=second ? outcomes(J,steps,uses) : [undefined]
            for (const x of outcomes(K,steps,uses)) {
                const first=second && refine(K,x)
                for (const y of deliveries) {
                    sample=[display(x),display(y)]
                    const answer=model(a,steps,{K:resolved(x,uses.K),J:resolved(y,uses.J)})
                    verify(probe,answer,op)
                    comparisons++
                    if (!second) continue
                    if (!earlier.has(display(y))) earlier.set(display(y),refine(J,y))
                    sample.push("K first")
                    verify(first,answer,op)
                    sample[2]="J first"
                    verify(earlier.get(display(y)),answer,op)
                    comparisons+=2
                }
            }
        } catch (error) {
            if (log) log({a,steps,kind,sample,issue:error.message,where:error.stack.split("\n")[1]})
            else throw Error(JSON.stringify({a,steps,kind,sample}),{cause:error})
        }
    }
    return {programs,comparisons,refinements}
}
// Reproducible longer follow-ups, including both positions for a
// second held edit. The smaller systematic product runs by default.
function* sampled(seed=37,count=110000) {
    function pick(xs) {
        seed=(Math.imul(1664525,seed)+1013904223)>>>0
        return xs[Math.floor(seed*xs.length/2**32)]
    }
    const after=[...tails,["slice",0,-1],["slice",-2,1],["slice",-2],["slice",-2,-1],
        ["splice",0],["splice",1,E],["splice",-1,1,9],["splice",1,0,7,8],
        ["splice",-1,0],["splice",1,1],["toSpliced",1,1,7],["trimTo",0],
        ["growBy",E],["copyWithin",0,1],["fill",E],["fill",0,0,1]]
    const first=operations(K),second=operations(J)
    for (let i=0;i<count;i++) {
        const [a,steps]=pick(seeds)
        const one=pick(first),two=pick(i%3===0 ? second : after),three=pick(after)
        yield [a,[...steps,one,...(i%4===0 ? [three,two] : [two,three])],pick([0,1,2,3])]
    }
}

if (import.meta.main) {
    const programs=process.argv.includes("--sample") ? sampled() : histories()
    console.log(JSON.stringify(matrix(undefined,programs)))
}
