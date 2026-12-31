// Cross-edit checks for the decisions which can disappear at a fixed
// length, an empty range, or behind the effective use of a placement.
import assert from "node:assert/strict"
import * as O from "../reference/array-worlds/index.mjs"
import { E,F,G,arr,empty,display } from "../reference/array-worlds/checks/helpers.mjs"
import * as D from "../../src/array/describe.js"
import * as R from "../../src/array/rope.js"
import * as A from "../../src/array/evaluate.js"
import * as U from "../../src/array/facts.js"
import * as L from "../../src/array/lower.js"
import * as S from "../../src/array/scatter.js"
import { finiteShape } from "../../src/array/flat.js"
import { STRUCTURE } from "../../src/array/observe.js"
import { array,node,part,cell,copy,apply,edit,read,slot,shape,exact,bound,list,held,names,
    COMPLETE,ORDERED,HOLE,WAIT,e,f,g,k,j,bad,source } from "./fixture.mjs"

let observations=0
function check(value,model) {
    const n=model.length, q=O.query(model)
    const admission=O.loopLength(O.view(model,"complete"))
    assert.equal(shape(value).length,n)
    assert.equal(shape(value,COMPLETE).admission,!O.failed(admission))
    if (O.failed(admission))
        assert.deepEqual(names(bound(value,{observer:STRUCTURE}).exact),O.sources(admission))
    assert.deepEqual(exact(value),q ? O.sources(q) : [])
    assert.equal(shape(value,ORDERED).count,O.loopLength(O.view(model,"ordered")))
    for (let i=0;i<n;i++) {
        const c=model.cells[i],v=O.visible(c)
        assert.equal(slot(value,i).cell.present,c.present)
        if (!(v instanceof O.Sequence)) {
            assert.deepEqual(read(value,i),display(v))
            assert.deepEqual(read(value,i-n),display(v))
        }
    }
    observations++
}

function indexedWrites({spans,from,end}) {
    const writes=[]
    for (const [lo,hi] of spans ?? [[from,end]])
        for (let i=lo;i<hi;i++) writes.push("slot:"+i)
    return writes
}

function reversal() {
    const alphabet=[[HOLE,O.hole],[cell(1),1],[U.flag(HOLE,bad(f)),O.hole,F],[U.flag(cell(1),bad(f)),1,F]]
    for (let n=0;n<=5;n++) for (let mask=0;mask<4**n;mask++) {
        const options=Array.from({length:n},(_,i)=>alphabet[(mask>>2*i)&3])
        const a=array(...options.map(x=>x[0]))
        const model=new O.Sequence(options.map(([,v,flag],i)=>O.cell(v,i,i,flag)))
        const first=apply(a,"reverse"), after=O.run(model,"reverse")
        assert.equal(first.write.changed,after.changed)
        assert.deepEqual(indexedWrites(first.write),after.writes)
        const remove=apply(a,"deleteAt",[bad(e)]), deleted=O.run(model,"deleteAt",[E])
        assert.equal(remove.write.changed,deleted.changed)
        assert.deepEqual(indexedWrites(remove.write),deleted.writes)
        for (const [i,c] of deleted.after.cells.entries()) {
            assert.equal(slot(remove.next,i).cell.present,c.present)
            assert.deepEqual(read(remove.next,i),display(O.visible(c)))
        }
        assert.equal(first.next!==a,after.changed)
        check(first.next,after.after)
        check(edit(first.next,"reverse"),model)
        check(copy(a,"toReversed"),O.call(model,"toReversed"))
        check(a,model)
    }
    for (let n=0;n<=5;n++) for (let i=0;i<=n;i++) {
        const a=node(R.span(n,HOLE),S.loss(undefined,n,e,i,i))
        assert.equal(apply(a,"reverse").write.changed,2*i!==n)
    }
    const a=copy(array("x"),"slice",0,held())
    const b=apply(a,L.assignment,[5,1],{miss:f}).next
    assert.equal(bound(b).has,true)
    Object.freeze(b.frames[0])
    copy(b,"toReversed")
    assert.equal(bound(b).has,true)
}

function classification() {
    const child=array(1,bad(e)),original=arr(1,E)
    child.producer={}
    for (const [v,old] of [[HOLE,O.hole],[cell(7),7],[bad(e),E],
        [{...part(child),members:e},original]]) {
        const src=array(U.flag(v,bad(f)))
        const model=new O.Sequence([O.cell(old,0,0,F)])
        for (const depth of [0,1,2,Infinity]) {
            const result=copy(src,"flat",depth)
            check(result,O.call(model,"flat",depth))
            assert.equal(result.producer,undefined)
            if (Number.isFinite(depth)) {
                const shape=finiteShape(src.frames[0],depth)
                assert.equal(shape.lo,+v.present)
                assert.equal(shape.marked,+(depth>0 && v.present))
            }
        }
        check(copy(src,"flat",bad(g)),O.call(model,"flat",G))
        const hidden=array(U.flag(v,held(k,U.ORDINARY)))
        const selected=copy(hidden,"flat",1)
        assert.equal(shape(selected).length,+v.present)
        assert.equal(shape(selected,COMPLETE).admission,!v.present)
        if (v.present) {
            assert.equal(bound(selected).has,true)
            assert.equal(exact(selected),WAIT)
        } else assert.deepEqual(exact(selected),[])
    }
}

function destruction() {
    for (const [v,value] of [[HOLE,O.hole],[bad(g),G],[cell(7),7]]) {
        const model=new O.Sequence([O.cell(value,0,0,E)])
        const pending=array(U.flag(v,held(k,U.ORDINARY))),final=array(U.flag(v,bad(e)))
        for (const [name,args,controls] of [
            ["splice",[0,bad(f)],[0,F]],["deleteAt",[bad(f)],[F]],
            ["setAt",[bad(f),9],[F,9]],["fill",[7,bad(f)],[7,F]],
            ["slice",[bad(f)],[F]],["trimTo",[bad(f)],[F]]
        ]) {
            const use=name==="slice" ? copy : edit
            const a=use(pending,name,...args)
            assert.equal(bound(a).has,true)
            assert.equal(exact(a),WAIT,name)
            assert.deepEqual(names(bound(a).refs.blockers),["K"])
            const expected=O.run(model,name,controls)
            check(use(final,name,...args),name==="slice" ? expected.result : expected.after)
        }
    }
}

function pendingSort() {
    for (const op of ["sort","toSorted"]) {
        for (const peers of [[1,2],[held()]]) {
            for (const xs of [[bad(e),...peers],[...peers,bad(e)]]) {
                const {direct,next}=apply(array(...xs),op,[held(f)])
                assert.equal(bound(direct).has,true)
                assert.equal(exact(direct),WAIT)
                assert.equal(direct.baseline,undefined)
                if (next) assert.equal(bound(next).has,true)
            }
        }
        const {direct}=apply(array(2,1),op,[held(f)])
        assert.equal(bound(direct).has,WAIT)
    }
    const rejected=apply(array(2,1),L.assignment,[4,5],{miss:f}).next
    assert.equal(bound(apply(rejected,"toSorted",[held()]).direct).has,WAIT)
    assert.equal(bound(apply(rejected,"sort",[held()]).direct).has,true)
}

function composition() {
    // At every checkpoint compare the issued graph with a version in
    // which the indexed part of the selection has already collapsed.
    const u=edit(array(),L.lengthWrite,bad(e))
    const input=A.snapshot(u,COMPLETE)
    const end=held(k)
    const selection=A.issue(L.lower("slice",2),input,[cell(0),end]).result
    for (const [key,expected] of [[end],[0,0],[1,1],[bad(f),F]]) {
        const scan={...A.scan,use:x=>x===end ? cell(key) : x}
        const before=A.read(selection,scan).value
        const base=key===end ? undefined : O.call(empty(E),"slice",0,expected)
        for (const root of [selection,A.snapshot(before,COMPLETE)]) {
            const corrected=A.issue(L.repair,root,[]).output
            const repaired=A.read(corrected,scan)
            for (const [r,after] of [[root,false],[corrected,true]]) {
                const appended=A.issue(L.lower("push",1),r,[cell(9)]).output
                const tail=A.read(appended,scan).value
                assert.equal(read(tail,-1),9)
                if (key===end) {
                    const x=repaired.value
                    assert.equal(repaired.write.changed,WAIT)
                    assert.equal(shape(x).length,WAIT)
                    assert.equal(read(x,0),WAIT)
                    assert.equal(shape(x,COMPLETE).admission,true)
                    assert.equal(shape(tail,COMPLETE).admission,after || WAIT)
                    assert.equal(shape(tail).length,after ? WAIT : 1)
                    assert.equal(exact(tail),WAIT)
                    for (const method of ["toReversed","slice","toSpliced"]) {
                        const next=copy(before,method)
                        assert.equal(shape(next).length,0)
                        assert.equal(shape(next,COMPLETE).admission,WAIT)
                        assert.equal(exact(next),WAIT)
                    }
                    assert.deepEqual(exact(copy(before,"slice",0,0)),[])
                } else {
                    const selected=after ? O.edit(base,"repair") : base
                    check(A.read(r,scan).value,selected)
                    check(tail,O.edit(selected,"push",9))
                    check(before,base)
                }
            }
        }
    }
    assert.deepEqual(list(u,COMPLETE),["E"])
}

function selectionChain() {
    const u=edit(array(),L.lengthWrite,bad(e))
    for (const [a,x] of [[held(k)],[0,0],[1,1],[bad(f),F]]) {
        const first=copy(u,"slice",0,a)
        for (const [b,y] of [[held(j)],[0,0],[1,1],[bad(g),G]]) {
            const second=copy(first,"slice",0,b)
            const repaired=edit(second,L.repair)
            const tail=edit(repaired,"push",9)
            assert.equal(shape(second).length,0)
            assert.equal(read(tail,-1),9)
            assert.equal(shape(repaired,COMPLETE).admission,true)
            if (a===0 || b===0) {
                assert.equal(read(tail,0),9)
                assert.deepEqual(exact(tail),[])
                assert.equal(A.ask(second,{kind:D.MEMBERS},A.scan,undefined,()=>{}).blockers,undefined)
            } else if (x===undefined || y===undefined) {
                assert.equal(shape(repaired).length,WAIT)
                assert.equal(read(tail,0),WAIT)
                assert.equal(exact(tail),WAIT)
                assert.deepEqual(names(bound(tail).refs.blockers),
                    x===undefined ? y===undefined ? ["J","K"] : ["K"] : ["J"])
            } else {
                const expected=O.call(O.call(empty(E),"slice",0,x),"slice",0,y)
                check(second,expected)
                check(tail,O.edit(O.edit(expected,"repair"),"push",9))
            }
        }
        // On the clean image the new control has no effect. Only
        // retaining the gap can make its veto relevant.
        const veto=copy(first,"slice",0,U.expected(bad(g),U.NUMBER))
        if (x===undefined) {
            assert.equal(bound(veto).has,WAIT)
            assert.deepEqual(names(shape(veto).pending),["K"])
        } else if (a===0) assert.equal(shape(veto).length,0)
        else assert.deepEqual(exact(veto),["G"])
    }
    let scan=u
    for (let i=0;i<5000;i++) scan=copy(scan,"slice",0,held(source(20+i,i)))
    assert.equal(scan.frames.length,2)
    assert.equal(read(edit(edit(scan,L.repair),"push",9),0),WAIT)
}

function dependencies() {
    const start=held(k,U.OK)
    for (const build of [
        item=>edit(array(7),"splice",start,0,item),
        item=>edit(array(7,8),"fill",item,start,1)
    ]) {
        for (const [item,needs] of [[held(j),["J","K"]],[cell(7),[]],[cell(8),["K"]]]) {
            const selected=build(item)
            assert.equal(read(selected,0),needs.length ? WAIT : 7)
            assert.deepEqual(names(slot(selected,0).blockers),needs)
            for (const ordered of [false,true]) {
                const emitted=[]
                const full=A.ask(selected,{kind:D.RANGE,from:0,to:2,ordered},A.scan,undefined,
                    (i,span)=>emitted.push([i,span.length]))
                assert.deepEqual(names(full.blockers),needs)
                if (!needs.length) assert.deepEqual(emitted,[[0,1],[1,1]])
                else if (ordered) assert.deepEqual(emitted,[])
            }
        }
    }
    // With equal visible uses there is still a selection to make
    // between different source roles for publication.
    const status=held(j,U.ORDINARY)
    const mixed=U.choice(U.flag(cell(8),status),U.flag(HOLE,status),k)
    const v=array(mixed)
    assert.deepEqual(names(slot(v,0).blockers),["J"])
    const range=A.ask(v,{kind:D.RANGE,from:0},A.scan,undefined,()=>assert.fail())
    assert.deepEqual(names(range.blockers),["J","K"])
}

dependencies()
selectionChain()
pendingSort()
reversal()
classification()
destruction()
composition()
console.log(JSON.stringify({observations}))
