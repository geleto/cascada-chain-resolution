// A data projection is never a substitute for the existence decision.
// Vary the key independently of the width and repeat after replacing the
// materialized graph by a snapshot. No knowledge of later values at issue.
import assert from "node:assert/strict"
import * as O from "../reference/array-worlds/index.mjs"
import { arr,E as A,F as B,display } from "../reference/array-worlds/checks/helpers.mjs"
import * as D from "../../src/array/describe.js"
import * as E from "../../src/array/evaluate.js"
import * as F from "../../src/array/facts.js"
import * as L from "../../src/array/lower.js"
import { array,tree,held,bad,cell,source,apply,slot,read,copy,shape,exact,bound,refs,ORDERED,
    PREFIX,COMPLETE,WAIT,HOLE,k,j,p,e,f } from "./fixture.mjs"

function compare(v,model) {
    const failed=O.failed(model)
    assert.equal(!!v.root,failed)
    assert.deepEqual(exact(v),O.sources(O.query(model)))
    if (!failed) {
        assert.equal(shape(v).length,model.length)
        for (let i=0;i<model.length;i++) {
            assert.equal(slot(v,i).cell.present,model.cells[i].present)
            assert.equal(read(v,i),display(O.read(model,i)))
        }
    }
}
function positions() {
    let checked=0
    for (const xs of [[],[1],[1,2],[HOLE],[HOLE,1],[bad(f),1]]) {
        const input=arr(...xs.map(x=>x===HOLE?O.hole:x.origins?B:x))
        for (const op of ["with","setAt","deleteAt"]) for (const [key,i] of [
            [-3,-3],[-1,-1],[-0,-0],[0,0],[1,1],[3,3],[bad(e),A],
            [F.expected(bad(e),F.NUMBER),O.filter("int",A)]
        ]) {
            const stored=op==="deleteAt" ? [] : [9]
            const before=array(...xs)
            const step=apply(before,op,[key,...stored],{miss:source(34,op)})
            const model=O.run(input,op,[i,...stored])
            compare(step.direct,model.result)
            compare(step.next ?? before,model.after)
            if (step.next) assert.equal(step.write.changed,model.changed)
            checked++
        }
    }
    return checked
}

function decision(value,control,veto) {
    const miss=source(31,"with")
    const inlet=apply(value,"with",[control,9],{miss}).direct
    const saved=E.snapshot(inlet)
    const empty=E.issue(L.lower("slice",2),saved,[cell(0),cell(0)]).result
    const result=E.read(empty).value
    if (veto) {
        assert.equal(shape(inlet).pending,j)
        assert.equal(slot(inlet,9).pending,j)
        assert.equal(shape(result).pending,j)
        assert.equal(bound(result).has,WAIT)
    } else {
        assert(!inlet.root)
        assert.equal(shape(result).length,0)
        assert.equal(read(inlet,9),undefined)
    }
    if (shape(value).length===0) assert.equal(bound(inlet).has,true)
    const mut=apply(value,"setAt",[control,9],{miss})
    assert(!mut.next.root)
    assert(mut.direct.root)
    assert.equal(mut.direct.root.blockers,j)
    assert.equal(read(mut.next,9),undefined)
    if (shape(value).length===0) assert.equal(F.failure(mut.direct.root),true)
}
function suspended() {
    let checks=0
    const open=copy(array(1),"slice",0,held(k))
    for (const value of [array(),open,array(1)]) for (const key of [
        held(j),F.expected(held(j),F.NUMBER),held(j,F.OK|F.SKIP|F.ORDINARY)
    ]) {
        decision(value,key,!!(F.options(key)&F.SKIP))
        checks++
    }
    for (const view of [ORDERED,PREFIX,COMPLETE]) for (const depthFirst of [false,true]) {
        const length=held(k),key=F.expected(held(j),F.NUMBER)
        const head=E.issue(L.lower("slice",2),E.literal(tree([1]),view),[cell(0),length]).result
        const out=E.issue(L.lower("with",2),head,[key,held(p)],{miss:f}).output
        const empty=E.issue(L.lower("slice",2),out,[cell(0),cell(0)]).result
        const answer=(a,b)=>{
            const provider={...E.scan,use:x=>x===length?a:x===key?b:x}
            return E.evaluate(empty,{kind:D.SHAPE},provider)
        }
        assert.equal(answer(length,key).pending,j)
        if (depthFirst) assert.equal(answer(cell(0),key).pending,j)
        else assert.equal(answer(length,cell(0)).length,0)
        const veto=F.expected(bad(e),F.NUMBER)
        for (const n of [0,1]) {
            assert.deepEqual(refs(answer(cell(n),veto).invalid),["E"])
            assert.equal(answer(cell(n),cell(0)).length,0)
        }
        checks++
    }
    return checks
}
console.log(JSON.stringify({positions:positions(),suspended:suspended()}))
