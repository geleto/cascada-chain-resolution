// Prompt 2 item 18. Outcomes are supplied after preparation. A host
// action is never invoked by the graph evaluator.
import assert from "node:assert/strict"
import * as O from "../reference/array-worlds/index.mjs"
import { arr,cells,E as A,F as B,display } from "../reference/array-worlds/checks/helpers.mjs"
import * as F from "../../src/array/facts.js"
import * as D from "../../src/array/describe.js"
import * as L from "../../src/array/lower.js"
import * as E from "../../src/array/evaluate.js"
import * as R from "../../src/array/rope.js"
import { COMPARE,IGNORE,CONDITIONAL } from "../../src/array/sort.js"
import { handle } from "../../src/array/adapter.js"
import { find } from "./typed.mjs"
import { array,copy,slot,read,edit,exact,shape,apply,HOLE,held,cell,source,bad,k,p,e,f,WAIT,
    list,part,ORDERED,COMPLETE,node,tree,visible,policies } from "./fixture.mjs"

function matches(v,expected) {
    if (O.failed(expected)) {
        assert.deepEqual(exact(v),O.sources(expected))
        assert.equal(Object.hasOwn(v,"baseline"),false)
        return
    }
    const errors=O.query(expected)
    assert.deepEqual(exact(v),errors ? O.sources(errors) : [])
    assert.equal(shape(v).length,expected.length)
    for (let i=0;i<expected.length;i++) {
        assert.equal(slot(v,i).cell.present,expected.cells[i].present)
        assert.equal(read(v,i),display(O.read(expected,i)))
    }
}

function sorts() {
    const checks={IGNORE:0,COMPARE:0,status:0,write:0,noWrite:0,copy:0}
    const alphabet=[HOLE,undefined,1,2,bad(e),F.flag(HOLE,bad(f))]
    const n=alphabet.length
    for (let length=0;length<=4;length++) for (let j=0;j<n**length;j++) {
        const a=Array.from({length},(_,i)=>alphabet[Math.floor(j/n**i)%n])
        const sourceArray=array(...a)
        const model=new O.Sequence(a.map((x,i)=>O.cell(
            x===HOLE || x?.ownFailure ? O.hole : x?.origins ? A : x,"s"+i,undefined,x?.ownFailure ? B : null)))
        const sortable=a.flatMap((x,i)=>x===HOLE || x?.ownFailure || x===undefined ? [] : [i])
        const required=sortable.length>=2
        for (const op of ["sort","toSorted"]) for (const invalid of [false,true]) {
            const ref=O.run(model,op,invalid ? [42] : [])
            const comparator=invalid ? [bad(source(32,op))] : []
            const host=required && !invalid ? sortable.some(i=>a[i]?.origins) ? {failure:bad(e)} :
                {order:sortable.toSorted((i,j)=>a[i]-a[j])} : undefined
            const r=apply(sourceArray,op,comparator,{host})
            assert.equal(r.action.kind,required ? COMPARE : IGNORE)
            checks[required ? "COMPARE" : "IGNORE"]++
            matches(r.direct,ref.result)
            if (op==="toSorted") {
                checks.copy++
                assert.equal(ref.after,model)
                assert(!r.next)
            } else {
                assert.equal(r.write.changed,ref.changed)
                const {spans,from,end}=r.write
                const written=[]
                for (const [lo,hi] of spans ?? [[from,end]])
                    for (let i=lo;i<hi;i++) written.push("slot:"+i)
                assert.deepEqual(written,ref.writes.filter(key=>key.startsWith("slot:")))
                if (r.write.changed) checks.write++
                else {assert.equal(r.next,sourceArray);checks.noWrite++}
                if (ref.after.status) {
                    assert.equal(r.next.baseline,sourceArray)
                    assert.equal(r.direct.root,r.next.root)
                    assert.equal(read(r.next,99),display(ref.after.status))
                    matches(edit(r.next,L.repair),O.repair(ref.after))
                    checks.status++
                } else matches(r.next,ref.after)
            }
        }
        matches(sourceArray,model)
    }
    return checks
}

function conditional() {
    const fault=source(61,"sort"),failure=bad(fault)
    for (const name of ["sort","toSorted"]) {
        const input=held(p)
        const start=E.issue(L.lower("push",1),E.literal(tree([1])),[input]).output
        const control=bad(source(62,name))
        const {output,result}=E.issue(L.lower(name,1),start,[control])
        const waiting=E.read(output)
        assert.equal(waiting.action.kind,CONDITIONAL)
        assert.equal(waiting.value.root.blockers,p)
        for (const value of [undefined,2]) {
            const model=O.run(arr(1,value),name,[42])
            const point={...E.scan,use:u=>u===input ? cell(value) : u}
            const state=E.read(result,point)
            assert.equal(state.action.kind,value===2 ? COMPARE : IGNORE)
            matches(state.value,model.result)
            const current=E.read(output,point)
            if (current.value.baseline) matches(edit(current.value,L.repair),model.after.baseline)
        }
        for (const value of [undefined,2,bad(e),held(),HOLE]) {
            const step=apply(array(value),name,[failure])
            assert.equal(step.action.kind,IGNORE)
            assert(!step.direct.root)
            assert.equal(read(step.direct,0),visible(cell(value)))
        }
        const vacant=node(R.span(1e9,cell(undefined)))
        assert.equal(apply(vacant,name,[failure]).action.kind,IGNORE)
        const d=E.issue(L.lower(name,1),E.literal(tree([2,1,held(p)])),[failure])
        const invalid=E.read(d.result)
        assert.equal(invalid.action.kind,COMPARE)
        assert.equal(invalid.value.root.origins,fault)
        assert(!invalid.value.baseline)
        if (name==="sort") {
            const failed=E.read(d.output).value
            assert.equal(read(edit(failed,L.repair),2),WAIT)
            assert.equal(read(failed,0),"<sort>")
        }
        assert.equal(result===output,name==="toSorted")
    }
    const a=array(bad(e),1)
    const before=apply(a,"sort",[held(k)]).next
    assert(F.failure(before.root))
    assert.equal(before.root.blockers,k)
    assert.equal(exact(before),WAIT)
    assert.deepEqual(exact(edit(before,L.repair)),["E"])
    const optional=apply(a,"sort",[held(k,F.OK|F.ORDINARY|F.SKIP)]).next
    assert(!F.failure(optional.root))
    const veto=F.expected(failure,F.NUMBER)
    const v=apply(a,"sort",[veto])
    assert(!v.next.root)
    assert.deepEqual(exact(v.next),["E","sort"])
    assert.deepEqual(exact(v.direct),["sort"])
    assert.equal(apply(a,"toSorted",[veto]).direct.root.origins,fault)
    const outer=O.command({a:arr(2,1)},["a"],"sort",[42],{scope:0})
    assert.deepEqual(O.sources(O.lookup(outer.after)),["sort"])
    const open=O.restore(outer.after)
    assert.deepEqual(O.sources(O.capture(open,["a"],false)),["sort"])
    assert.deepEqual(cells(O.restore(O.capture(open,["a"]))),[2,1])
    return {outcomes:4,ignored:12,outer:1}
}



function movement() {
    const choices=[0,1,A]
    const sample=x=>O.call(arr("p"),"slice",0,x)
    const optional=(name,x=held(k))=>copy(array(name),"slice",0,x)
    let checks=0
    for (const rightCopy of [false,true]) for (const swap of [false,true]) {
        const xs=swap ? ["X","L"] : ["L","X"]
        const worlds=[]
        for (const a of choices) for (const b of choices) {
            const right=sample(b)
            const t=O.call(sample(a),"concat",arr(...xs),rightCopy ? O.call(right,"slice",0) : right)
            const sliced=O.call(t,"slice",1)
            const values=[O.call(t,"includes","X",1),O.call(sliced,"includes","X")]
            assert.deepEqual(values[0],values[1])
            if (O.failed(values[0])) assert.equal(values[0].error,values[1].error)
            worlds.push(values[0])
            const first=optional("p",a===A ? bad(e) : a),last=optional("p",b===A ? bad(e) : b)
            const actual=copy(first,"concat",part(array(...xs)),part(rightCopy ? copy(last,"slice",0) : last))
            matches(actual,t)
            matches(copy(actual,"slice",1),sliced)
            checks+=2
        }
        const left=optional("L0"),right=optional("R",held(p))
        const v=copy(left,"concat",part(array(...xs)),part(rightCopy ? copy(right,"slice",0) : right))
        assert.equal(worlds.every(x=>x===true),!swap)
        assert.equal(find(copy(v,"slice",1),"X").value,!swap ? true : undefined)
        if (swap) assert.equal(find(copy(v,"slice",1),"X"),WAIT)
    }
    for (const value of [[],[23],A,42]) {
        const x=Array.isArray(value) ? arr(...value) : value
        assert.equal(O.call(O.call(arr("A"),"concat",x,arr("X"),x),"includes","X"),true)
    }
    const repeated=held()
    assert.equal(find(copy(array("A"),"concat",repeated,part(array("X")),repeated),"X").value,true)
    return checks
}

function handoffs() {
    let routes=0,projections=0
    const names=["original","named","temporary","property","push","argument","loop","at","pop","shift","reverse result"]
    for (const start of [0,1,2,A,"held"]) for (const key of names) {
        const value=start==="held" ? held() : start===A ? bad(e) : start
        const owner=edit(array(7,8),"splice",value,0,9)
        const result=key==="reverse result" ? apply(owner,"reverse") : undefined
        const child=part(owner)
        const holder=key==="push" ? edit(array(),"push",child) : array(child)
        const got=key==="property" ? ({x:child}).x.array :
            key==="loop" ? slot(holder,0).use.array :
            key==="at" || key==="push" ? slot(holder,-1).use.array :
            key==="pop" || key==="shift" ? apply(holder,key).item.array :
            result ? result.direct : key==="temporary" ? E.read(E.snapshot(owner)).value :
            key==="argument" ? ((...args)=>args[0].array)(child) : owner
        assert.equal(got,result ? result.next : owner)
        assert.equal(find(got,7).value,true)
        assert.equal(find(got,8).value,true)
        assert.equal(read(got,3),undefined)
        if (start==="held") {
            assert.equal(shape(got,COMPLETE).admission,WAIT)
            assert.equal(shape(got,ORDERED).count,3)
            assert.equal(read(got,-1),WAIT)
            assert.equal(exact(got),WAIT)
        } else {
            const model=O.edit(arr(7,8),"splice",start,0,9)
            const outer=O.edit(arr(),"push",model)
            const expected=key==="reverse result" ? O.call(model,"reverse") :
                key==="property" ? O.command({},[],"assign",["x",model]).after.x :
                key==="loop" ? O.traversal(outer).items[0].value :
                key==="at" || key==="push" ? O.call(outer,"at",0) :
                key==="pop" || key==="shift" ? O.call(outer,key) : model
            matches(got,expected)
            assert.equal(read(got,-1),O.call(expected,"at",-1))
            assert.equal(shape(got,ORDERED).count,O.call(expected,"loopLength"))
            for (const [name,view] of Object.entries(policies)) {
                const seen=O.traversal(O.view(expected,name))
                assert.deepEqual(list(got,view),seen.refused ? O.sources(seen.refused) :
                    seen.items.map(i=>display(i.value)))
                projections++
            }
            matches(edit(got,L.repair),O.repair(expected))
            const saved=E.snapshot(got,ORDERED)
            const changed=edit(got,"push",10)
            assert.equal(read(changed,-1),10)
            matches(E.read(saved).value,expected)
        }
        routes++
    }
    const empty=edit(array(),L.lengthWrite,bad(e))
    matches(empty,O.edit(arr(),"length",A))
    assert.deepEqual(list(empty,COMPLETE),["E"])
    const earlier=copy(array(7),"slice",0,held())
    const footer=copy(earlier,"concat",part(array(8)))
    const selected=handle(E.snapshot(footer),ORDERED)
    const same=selected.select(ORDERED)
    assert.equal(selected,same)
    for (const v of Object.values(policies)) {
        assert.equal(read(earlier,1),undefined)
        assert.equal(same.select(v).ask({kind:D.RANGE,rear:true}).cell.value,8)
        assert.equal(read(edit(footer,L.repair),-1),8)
    }
    const invalid=O.run(arr(7),"reverse",[],{bang:false})
    assert.equal(invalid.result.error.kind,"MutationCalledAsObservation")
    assert.equal(invalid.changed,false)
    return {routes,projections}
}


console.log(JSON.stringify({sorts:sorts(),conditional:conditional(),members:movement(),handoffs:handoffs()}))
