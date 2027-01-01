// Independent checks for depth, payload loss, structural roles, movement
// and controls surviving expansion. Member summaries are supplied by the
// holder, not discovered by an inspection in the engine.
import assert from "node:assert/strict"
import * as O from "../reference/array-worlds/index.mjs"
import { arr,E,F,G,empty as zero } from "../reference/array-worlds/checks/helpers.mjs"
import { STRUCTURE } from "../../src/array/observe.js"
import { finiteShape } from "../../src/array/flat.js"
import * as U from "../../src/array/facts.js"
import * as R from "../../src/array/rope.js"
import * as L from "../../src/array/lower.js"
import { array,edit,apply,copy,shape,held,e,f,g,k,bad,part,read,slot,contents,exported,names,
    node,bound,exact,ORDERED,PREFIX,COMPLETE,HOLE,WAIT,list } from "./fixture.mjs"

const policies={ordered:ORDERED,prefix:PREFIX,complete:COMPLETE}
const captured=a=>({...part(a),members:bound(a).exact})
const u=edit(array(),"resize",bad(e))
const controls=[[0,0],[1,1],[2,2],[Infinity,Infinity],[-2,-2],[bad(f),F],[bad(g),G]]
const rejected=U.expected(bad(f),U.NUMBER)
let checks=0
function compare(input,model) {
    for (const [use,d] of controls) {
        const v=copy(input,"flat",use)
        const want=O.call(model,"flat",d)
        assert.equal(shape(v).length,want.length)
        assert.deepEqual(exact(v),O.query(want) ? O.sources(O.query(want)) : [])
        for (const [name,policy] of Object.entries(policies)) {
            const view=O.view(want,name)
            const count=O.loopLength(view)
            if (O.failed(count)) {
                assert.equal(shape(v,policy).admission,false)
                assert.deepEqual(names(bound(v,{observer:STRUCTURE}).exact),O.sources(count))
            } else assert.equal(shape(v,policy).count,count)
            checks++
        }
    }
}

function skeletons() {
    const one=arr(7),ab=arr(1,2),none=arr()
    const first=array(7),pair=array(1,2),blank=array()
    const cases=[
        [array(part(array(part(pair),3)),part(blank)),arr(arr(ab,3),none),WAIT],
        [array(part(array(part(pair),part(blank))),part(blank)),arr(arr(ab,none),none),WAIT],
        [array(part(array(part(first)))),arr(arr(one)),WAIT],
        [array(part(pair),part(blank)),arr(ab,none),2],
        [array(part(first)),arr(one),1]]
    for (const [input,want,length] of cases) {
        compare(input,want)
        const live=copy(input,"flat",held())
        assert.equal(shape(live).length,length)
        assert.equal(shape(live,COMPLETE).admission,WAIT)
        const veto=copy(input,"flat",rejected)
        assert.equal(veto.root.origins,f)
        assert.equal(veto.frames.length,0)
        const open=copy(input,"flat",U.expected(held(),U.NUMBER))
        assert.equal(open.root.blockers,k)
        const selected=copy(input,"flat",bad(f))
        assert.equal(selected.frames[0].data.marked,shape(input).length)
        assert.deepEqual(list(selected,COMPLETE),["F"])
    }
    const failed=copy(array(),"concat",bad(g)),nested=array(captured(failed))
    compare(nested,arr(O.call(arr(),"concat",G)))
    const old=copy(nested,"flat",bad(f))
    assert.deepEqual(list(old,COMPLETE),["F"])
    assert.deepEqual(exact(old),["F","G"])
    assert.deepEqual(exact(edit(old,"fill",1)),[])
    assert.deepEqual(exact(old),["F","G"])
    // A held value may settle to a scalar. Even a failed depth can
    // turn out to be irrelevant, in which case admission must succeed.
    for (const d of [bad(f),rejected]) {
        const p=copy(array(held()),"flat",d)
        assert.equal(bound(p).has,WAIT)
        assert.equal(exact(p),WAIT)
        assert.equal(list(p,COMPLETE),WAIT)
        assert.deepEqual(list(copy(array(7),"flat",d),COMPLETE),[7])
    }
    compare(array(7),arr(7))
    const n=U.expected(bad(f),U.NUMBER)
    const typed=copy(array(n),"flat",rejected)
    assert.equal(slot(typed,0).use,n)
    assert.equal(shape(typed,COMPLETE).admission,true)
    const hole=U.flag(HOLE,bad(g))
    assert.deepEqual(exported(copy(array(hole,1),"flat",0)),[1])
    const x=U.choice(HOLE,U.payload(undefined),k)
    const maybe=copy(array(x),"flat",0)
    assert.equal(shape(maybe).length,WAIT)
    assert.equal(shape(maybe,COMPLETE).admission,true)
    for (const i of [0,1]) {
        const src=i ? array(captured(array(bad(e)))) : array(bad(e))
        compare(src,i ? arr(arr(E)) : arr(E))
        const first=copy(src,"flat",i),second=copy(src,"flat",i+1)
        assert.deepEqual(list(first,COMPLETE),["<E>"])
        assert.deepEqual(list(second,COMPLETE),["E"])
        assert.deepEqual(list(second,PREFIX),["<E>"])
        assert.deepEqual(list(second,ORDERED),["<E>"])
    }
}

function gaps() {
    compare(u,zero(E))
    for (const value of [held(),U.expected(held(),U.NUMBER),bad(g),rejected,0,1]) {
        const r=copy(u,"flat",value)
        assert.equal(shape(r,ORDERED).count,1)
        assert.equal(shape(r).length,0)
        assert.deepEqual(exact(r),["E"])
        const fixed=edit(r,L.repair)
        assert.deepEqual(contents(fixed),["<E>"])
        const replace=apply(fixed,"splice",[0,1,7,8])
        assert.deepEqual(contents(replace.direct),["<E>"])
        assert.deepEqual(exported(replace.next),[7,8])
        assert.deepEqual(exact(r),["E"])
    }
    const child=edit(u,"unshift","X")
    const inside=array(captured(child))
    compare(inside,arr(O.edit(zero(E),"unshift","X")))
    const tentative=copy(inside,"flat",held())
    assert.equal(bound(tentative).has,true)
    assert.equal(shape(tentative).length,1)
    assert.equal(shape(tentative,ORDERED).count,WAIT)
    assert.equal(shape(tentative,COMPLETE).admission,WAIT)
    const parent=array(captured(u),"Z")
    compare(parent,arr(zero(E),"Z"))
    const shallow=copy(parent,"flat",0)
    assert.equal(slot(shallow,0).use.array,u)
    assert.equal(shape(shallow,COMPLETE).admission,true)
    assert.deepEqual(list(copy(parent,"flat",1)),["Z","<E>"])
    const payload=copy(array(captured(edit(u,L.repair)),"Z"),"flat",1)
    assert.deepEqual(list(payload,COMPLETE),["<E>","Z"])
    const pair=part(array(1,2))
    const a=copy(u,"concat",part(array(pair,"T")))
    compare(a,O.call(zero(E),"concat",arr(arr(1,2),"T")))
    const r=copy(a,"flat",held())
    assert.equal(shape(r,COMPLETE).admission,false)
    assert.equal(exact(r),WAIT)
    assert.deepEqual(exported(copy(r,"slice",-1)),["T"])
    const failed=copy(a,"flat",bad(f))
    const changed=apply(failed,"splice",[-2,1,1,2])
    assert.deepEqual(exact(changed.direct),["F"])
    assert.deepEqual(exact(changed.next),["E"])
    const stored=edit(changed.next,L.repair)
    assert.deepEqual(list(stored),[1,2,"T","<E>"])
    const corrected=edit(edit(stored,"splice",-1,1),"unshift",7,8)
    assert.deepEqual(exported(corrected),[7,8,1,2,"T"])
    assert.deepEqual(exact(failed),["E","F"])
}

function clipped() {
    for (const d of [held(),0,1,2,bad(f)]) {
        const input=edit(array(7,8),"splice",d,0,9)
        for (const v of [copy(array(),"concat",part(input)),copy(array(part(input)),"flat",1)]) {
            const clip=i=>copy(copy(v,"slice",i),"concat",part(array("ready")))
            assert.deepEqual(list(clip(3),COMPLETE),["ready"])
            const earlier=shape(clip(2),COMPLETE)
            if (d.blockers) {
                assert.equal(earlier.admission,WAIT)
                assert.equal(earlier.blockers,k)
            } else assert.equal(earlier.admission,!d.origins)
        }
    }
    const s=copy(array(1),"concat",held(),part(array(9)))
    const out=copy(array(0,part(s),10),"flat",1)
    assert.equal(read(out,-1),10)
    assert.equal(read(out,-2),9)
}

// A late delivery can close a cycle through a result which already
// holds structural loss. Check the location after each flattening.
function feedback() {
    for (const op of ["push","unshift"]) {
        const a={},b={}
        Object.assign(a,edit(edit(u,op,7),"push",part(a)))
        Object.assign(b,edit(u,op,part(b)))
        for (const d of [0,1,2,3,11]) {
            const out=copy(a,"flat",d)
            assert.equal(shape(out).length,d+2)
            for (let i=0;i<d+2;i++) {
                const at=op==="push" ? i : i-1
                assert.deepEqual(exact(copy(out,"slice",i,i+1)),at>=0 && at<=d ? ["E"] : [])
            }
        }
        const one=copy(b,"flat",1e300)
        assert.equal(shape(one).length,1)
        assert.equal(shape(one,PREFIX).first,op==="push" ? 0 : 1)
        assert.equal(shape(one,ORDERED).count,2)
    }
    // Identical children share one indexed run, with a gap between
    // them. The emitted width gives the stride of every inner gap.
    const pair={},link=part(pair)
    Object.assign(pair,edit(edit(u,"unshift",link),"push",link))
    for (const d of [1,3,29]) {
        const out=copy(pair,"flat",d),n=2**(d+1)
        assert.deepEqual(names(finiteShape(pair.frames[0],d).surviving),["E"])
        assert.equal(shape(out).length,n)
        for (const i of [0,1,n/2-1,n/2,n-1])
            assert.deepEqual(exact(copy(out,"slice",i,i+1)),i ? ["E"] : [])
    }
}
function partial() {
    // At depth two the child is visited at the boundary and one level
    // earlier. Neither use can select its final width while K is held.
    for (const [x,key,depth,has] of [[held(),held(),held(),WAIT],[0,1,0,false],[1,2,2,true]]) {
        const a={},b={}
        Object.assign(a,array(part(a),part(copy(array(7),"slice",0,x))))
        Object.assign(b,edit(array(part(b),2),L.deletion,key))
        const open=copy(a,"flat",2),conditional=copy(b,"flat",1)
        for (const [out,base,value] of [[open,2,7],[conditional,1,2]]) {
            assert.equal(shape(out).length,x.blockers ? WAIT : base+2*x)
            assert.equal(read(out,2),x.blockers ? WAIT : x ? value : undefined)
        }
        assert.equal(shape(conditional).hi, x===0 ? 1 : 3)
        // A deeper gap survives a complete overwrite of indexed data.
        const g=array(captured(array(captured(u))))
        const after=edit(copy(g,"flat",depth),"fill",7)
        assert.equal(bound(after).has,has)
        assert.equal(shape(after,COMPLETE).admission,has===WAIT ? WAIT : !has)
    }
}
function sharing(n) {
    let visits=0
    function double(base,levels) {
        for (let i=0;i<levels;i++) {
            // Different placement objects keep both incoming references
            // visible even when the child is empty.
            const data=array(part(base),part(base)).frames[0].data
            base=node(R.transform(data,x=>{visits++;return x},true,R.uniform(data)))
        }
        return base
    }
    const flatten=(v,d)=>apply(v,"flat",[d],{cycle:e,capacity:g}).direct
    const empty=double(array(),n)
    for (const d of [n,Infinity]) assert.equal(shape(flatten(empty,d)).length,0)
    const emptyVisits=visits
    assert(emptyVisits<=8*n)
    const gap=flatten(double(u,n),Infinity)
    assert.equal(shape(gap).length,0)
    assert.deepEqual(list(gap),["<E>"])
    const full=flatten(double(array(7),30),30)
    assert.equal(shape(full).length,2**30)
    assert.equal(read(full,-1),7)
    assert.equal(read(flatten(double(array(7),32),32),0),"<G>")

    // A common child at different remaining depths has different images.
    const leaf=array(7),parent=array(part(leaf)),sub=array(part(parent))
    const result=flatten(array(part(parent),part(sub)),2)
    assert.equal(read(result,0),7)
    assert.equal(slot(result,1).cell.array,leaf)

    // Memoizing a cyclic descent would truncate the second occurrence.
    const a={},b={}
    Object.assign(a,array("A",part(b)))
    Object.assign(b,array("B",part(a)))
    const both=flatten(array(part(a),part(b)),Infinity)
    assert.deepEqual(contents(both),["A","B","<E>","B","A","<E>"])
    const open={}
    Object.assign(open,copy(array(part(open)),"concat",held()))
    const seen=flatten(open,Infinity)
    assert.equal(read(seen,0),"<E>")
    assert.equal(shape(seen).length,WAIT)
    return {levels:n,emptyVisits}
}

skeletons()
gaps()
clipped()
feedback()
partial()
console.log(JSON.stringify({checks,depths:controls.length,views:3,shared:sharing(38)}))
