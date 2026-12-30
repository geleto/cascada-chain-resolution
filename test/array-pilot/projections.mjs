import assert from "node:assert/strict"
import * as L from "../../src/array/lower.js"
import * as S from "../../src/array/scatter.js"
import * as F from "../../src/array/facts.js"
import * as R from "../../src/array/rope.js"
import { project,REPORT } from "../../src/array/traversal.js"
import { version,LENGTH } from "../../src/array/transfer.js"
import { compareTrials } from "./decisions.mjs"
import { bad,array,apply,copy,edit,part,list,names,pull,refs,visible,exported,read,slot,node,tree,
    exact,shape,bound,contents,held,e,f,g,w,k,j,p,q,source,WAIT,PREFIX,COMPLETE,ORDERED } from "./fixture.mjs"

export const gap=ref=>node(R.span(0),S.loss(undefined,0,ref))
const repair=a=>edit(a,L.repair)
const refusal=x=>names(project(x,COMPLETE).evidence())
const diagnostics=step=>step===WAIT ? WAIT : step?.refused ? step.causes : step ? refs(step.value()) : []

function collapsed({policy,add,group}) {
    const u=gap(e)
    const selected=x=>copy(u,"slice",0,x)
    const input=selected(held())
    add("issue","length",shape(input).length)
    add("issue","hasError",bound(input).has)
    add("issue","count",shape(input,policy).count)
    const pending=[]
    add("issue","parked",pull(project(input,policy),pending))
    for (const [label,key] of [[0,0],[1,1],["F",bad(f)]]) {
        const write=group("K/"+label)
        const captured=selected(key)
        const after=version(captured.frames.slice(),captured.selector,captured.root,captured.producer)
        write("K","parked",diagnostics(pull(project(after,policy),pending.slice())))
        write("K","fresh",diagnostics(pull(project(captured,policy))))
    }
    const first=apply(u,"splice",[0])
    const second=apply(first.next,"splice",[0])
    add("issue","writes",first.write.flags===LENGTH ? ["length"] : first.write)
    for (const order of ["forward","reverse"]) {
        const a=[u,first.direct,first.next,second.direct,second.next]
        if (order==="reverse") a.reverse()
        group(order)("drain","lengths",a.map(x=>shape(x).length))
        group(order)("drain","queries",a.map(exact))
    }
    add("issue","flat ignores depth",exact(copy(u,"flat",held())))
}

function zeroField({policy,add}) {
    const u=gap(e)
    const rejected=x=>edit(x,L.assignment,bad(e),9)
    const selected=x=>rejected(copy(u,"slice",0,x))
    const a=selected(held()),reader=project(a,policy)
    const initial=pull(reader)
    const delivered=[0,1,bad(f),bad(e)].map(selected)
    if (policy===COMPLETE) {
        add("issue","initial pull",initial)
        add("issue","admission",shape(a,policy).admission)
        add("K=1","refusal",project(delivered[1],policy).evidence()===e)
    } else {
        add("issue","logical",shape(a,policy).count)
        add("issue","rank",initial.loop.index0)
        add("closed","leaves",diagnostics(initial))
        add("closed","position",initial.source.errorPosition)
        const saved=delivered.map(x=>project(x,policy).inspect(initial.binding))
        add("settled","distinct",diagnostics(saved[2]))
        add("settled","saved fields",saved.map(s=>s.source.errorPosition))
        const same=selected({...held(),possible:e})
        add("same E","leaves",diagnostics(pull(project(same,policy))))
    }
    add("settled","stored lengths",delivered.map(x=>shape(repair(x)).length))
    add("replacement","unaffected",read(array("replacement"),0))
    add("rejection only","position",pull(project(rejected(array()),policy)).source.errorPosition)
    add("indexed","remains",slot(repair(rejected(array(0))),0).use.origins===e)
}

function keyRelease({group}) {
    const old=array("A",held(q))
    for (const [name,key] of [[1,1],[2,2],["E",bad(e)]]) {
        const prefix="K/"+name, add=group(prefix)
        function run(B,P) {
            const current=apply(array("A",B),L.assignment,[key,P],{miss:source(23,"assign")}).next
            return edit(current,L.assignment,0,"new")
        }
        const a=run(held(q),held(p))
        add("K="+name,"overwritten",read(a,0))
        add("K","old capture still needs B",read(old,1))
        if (key===1) {
            add("hit","selected payload",read(a,1))
            for (const [tag,v] of [["payload","payload"],["G",bad(g)]]) {
                const value=read(run(held(q),v),1)
                group(prefix+"/P/"+tag)("hit+P","no earlier B",value==="<G>" ? {error:"G"} : value)
            }
        } else {
            add("miss or failure","hasError",bound(a).has)
            add("miss or failure","collection",exact(a))
            for (const [tag,v] of [["B","B"],["F",bad(f)]])
                group(prefix+"/B/"+tag)("K+B","no payload",exact(run(v,held(p))))
        }
    }
}

function roles({add}) {
    const base=copy(array("A"),"concat",bad(e),part(array(bad(e))))
    const flagged=F.flag(slot(base,1).cell,bad(f))
    const a=node(tree(["A",flagged,bad(e)]))
    add("issue","read",slot(a,1).use.origins===f)
    add("prefix","omitted",list(a,PREFIX))
    add("complete","structural",refusal(a))
    add("whole repair","same",repair(a).frames[0]===a.frames[0])
    add("slot repair","underlying",F.clear(flagged).origins===e)
    const all=edit(copy(base,"concat",part(gap(e))),L.assignment,bad(e),0)
    add("combined","one distinct",bound(all).exact===e)
    add("remove role","admit",shape(edit(a,L.assignment,1,0),COMPLETE).count)
}

function markerProof({add}) {
    const result=copy(array("H"),"concat",bad(e),part(array("T")))
    add("issue","same indexed",contents(result))
    add("issue","prefix",list(result,PREFIX))
    add("issue","refused",refusal(repair(result)))
    const split=apply(result,"splice",[1,1])
    add("splice","batch",refusal(split.direct))
    add("splice","receiver",exported(split.next))
    add("payload","prefix",list(array("H",bad(e),"T"),PREFIX))
    add("overwrite","count",shape(edit(result,L.assignment,1,"X"),COMPLETE).count)
}

function countOnly({add}) {
    const capture=x=>copy(array(),"concat",bad(e),x)
    const first=capture(held())
    const before=first.frames[0],events=[],targets=[],bodies=[]
    const count=shape(first,COMPLETE)
    const view=project(first,COMPLETE)
    add("issue","failure",count.admission===false)
    add("issue","count causes",names(view.evidence()))
    add("count","no effects",[targets.slice(),events.slice(),first.frames[0]===before,
        count.admission===false && view.refused])
    const receipt=pull(view)
    if (receipt.refused) targets.push(receipt)
    else if (receipt) bodies.push(receipt)
    add("loop","bodies, else, appends",[bodies.length,receipt===null,targets.length])
    add("K","diagnostic",refusal(capture(bad(f))))
    add("empty","else",pull(project(array(),COMPLETE))===null)
    add("admitted","count despite break",shape(array(bad(e),bad(f)),COMPLETE).count)
}

function reportDemand({add}) {
    // Inspection is an owning-client action. Only its result enters the
    // pure projection. A second demand uses the retained diagnostic.
    let reads=0
    const fault={kind:"QueryReflectionFailed"}
    const external=new Proxy({data:bad(f)},{
        ownKeys(t) { reads++; return Reflect.ownKeys(t) }
    })
    const inspect=()=>{throw fault}
    const base=copy(array("H"),"concat",bad(e),part(array(held(q),held(k),bad(f))))
    const view=project(base,PREFIX),sent=[]
    const first=pull(view,sent,2), terminal=pull(view,sent,2)
    assert.equal(terminal.loop.last,true)
    add("break","first",visible(first.value()))
    add("close","reads",reads)
    let retained
    function demand() {
        if (retained) return retained
        let failure
        try { inspect() } catch (err) {
            assert.equal(err,fault)
            failure=bad(source(31,"prefix"))
        }
        const member=Object.values(external)[0]
        const settled=node(tree(["H",slot(base,1).cell,failure,member,bad(f)]))
        return retained=project(settled,PREFIX).inspect(terminal.binding).value()
    }
    const value=demand()
    add("demand","all",refs(value))
    add("demand","once",reads)
    add("second demand","same",value===demand())
    add("second demand","no reinspection",reads)
    try { inspect() } catch (err) { add("query","own failure",err.kind) }
}

function effect({add}) {
    const captured=x=>copy(copy(array("A"),"slice",0,x),"concat",part(array("T")))
    const v=project(captured(held()),ORDERED)
    add("issue","one credit",pull(v,[],1))
    const tail=pull(v,[],2)
    add("widen","start",visible(tail.value()))
    add("widen","rank",tail.loop.index0)
    add("widen","first effect",tail.loop.index0===0 ? visible(tail.value()) : WAIT)
    for (const n of [1,0]) add("K="+n,"exit",list(captured(n),ORDERED,1))
    add("fixed","one credit",pull(project(array(held(),"T"),ORDERED),[],1)!==WAIT)
}

function ordinal({policy,add,group}) {
    const extras=[gap(e),array("A"),gap(f),array("B"),gap(g),array("C")].map(part)
    function issued(J,K) {
        const base=copy(copy(array(0),"slice",0,K),"concat",...extras)
        const clipped=edit(copy(base,"slice",1,3),"fill","X")
        return project(copy(copy(array("p"),"slice",0,J),"concat",part(clipped)),ORDERED)
    }
    function offer(view,sent,end) {
        let report
        view.offer(0,end,sent,x=>{
            if (x.binding.kind===REPORT) { report=x;return false }
        })
        if (report) sent.push(report.binding)
        return report
    }
    const early=issued(held(j),held(k)),sent=[]
    const one=offer(early,sent,2)
    add("issue","first",!!one)
    add("issue","second eligible",!!offer(early,sent.slice(),2))
    const two=offer(early,sent,4)
    add("widen","second",!!two)
    add("widen","exhausted ordinals",!!offer(early,sent.slice(),4))
    add("close","retained position",two.source.errorPosition)
    const pairs=[]
    for (const J of [0,1,bad(g)]) {
        const check=group("J/"+(J===0 || J===1 ? J : "G"))
        const view=issued(J,held(k)),hit=view.inspect(two.binding)
        check("J","position",hit.source.errorPosition)
        check("J","value",diagnostics(hit))
        const fresh=[]
        offer(view,fresh,3)
        check("J first","two in three credits",!!offer(view,fresh,3))
        for (const K of [0,1,bad(w)]) {
            const result=issued(J,K)
            const output=sent.map(binding=>visible(result.inspect(binding).value()))
            if (J===0) pairs.push(output)
            else assert.deepEqual(output,pairs[K===0 ? 0 : K===1 ? 1 : 2])
        }
    }
    add("K","pairs",pairs)
}

const cases={ordinal,"gap-collapse":collapsed,"zero-field":zeroField,"key-release":keyRelease,roles,
    "marker-proof":markerProof,"count-only":countOnly,"report-demand":reportDemand,effect}
export const projections={covers:id=>Object.hasOwn(cases,id),run:x=>cases[x.id](x)}

if (import.meta.main) console.log(JSON.stringify(await compareTrials([projections],{only:process.argv[2]})))
