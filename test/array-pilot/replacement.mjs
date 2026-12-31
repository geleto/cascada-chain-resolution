// Test the issued edit on the immediate input, including a previous
// flexible contribution. The finite reference partitions explicit tokens.
import assert from "node:assert/strict"
import * as O from "../reference/array-worlds/index.mjs"
import { arr,empty,E as A,F as B,G as C,display,sequence } from "../reference/array-worlds/checks/helpers.mjs"
import * as D from "../../src/array/describe.js"
import * as E from "../../src/array/evaluate.js"
import * as L from "../../src/array/lower.js"
import * as R from "../../src/array/rope.js"
import * as S from "../../src/array/scatter.js"
import { array,node,k,p,j,f,g,e,held,cell,part,bad,edit,copy,shape,names,read,slot,bound,apply,
    contents,exact,list,policies,ORDERED,COMPLETE,WAIT } from "./fixture.mjs"
import { survivors } from "./gc.mjs"

const u=node(R.span(0),S.loss(undefined,0,e)),v=empty(A)
const issue=(op,src,...items)=>E.issue(L.lower(op,items.length),src,items.map(cell))
const snapshot=a=>E.snapshot(a,ORDERED)
const basis=snapshot(array())
const choices=new Map([[B,bad(f)],[C,bad(g)]])
function compare(result,target) {
    assert.equal(!!result.root,O.failed(target))
    assert.deepEqual(exact(result),O.sources(O.query(target)))
    if (O.failed(target)) return
    const n=target.length
    assert.equal(shape(result).length,n)
    for (let i=0;i<n;i++) {
        assert.equal(slot(result,i).cell.present,target.cells[i].present)
        assert.equal(read(result,i),display(O.read(target,i)))
        assert.equal(read(result,i-n),read(result,i))
    }
    const at=result.frames[0].gaps
    for (let gap=0;gap<=n;gap++) {
        const refs=target.tokens.filter(t=>t.gap===gap).flatMap(t=>t.causes.flatMap(O.sources))
        assert.deepEqual(names(S.summarize(at,gap,gap,true)),[...new Set(refs)].sort())
    }
    for (const [name,policy] of Object.entries(policies)) {
        const projection=O.view(target,name)
        const errors=O.traversal(projection).refused
        assert.deepEqual(list(result,policy),errors ? O.sources(errors) : sequence(projection))
    }
}

function thresholds() {
    let cases=0
    const input=held(p),start=held(k)
    const source=issue("concat",basis,input).result
    for (const op of ["splice","toSpliced"]) for (const items of [[],["X"]]) {
        const step=issue(op,source,start,2,...items)
        for (const [width,count] of [0,1,1,3,4].entries()) for (const gap of [false,true]) {
            const xs=Array.from({length:width},(_,i)=>i)
            const delivered=gap ? copy(u,"concat",part(array(...xs))) : array(...xs)
            const model=gap ? O.call(v,"concat",arr(...xs)) : arr(...xs)
            const target=O.run(O.call(arr(),"concat",model),op,[B,2,...items])
            const expected=op==="splice" ? target.after : target.result
            for (const first of [input,start]) {
                const state=new Map()
                const provider={...E.scan,use:x=>state.get(x) ?? x}
                for (const chosen of [first,first===input?start:input]) {
                    assert.equal(E.evaluate(step.output,{kind:D.SHAPE},provider).length,
                        state.has(input) && !width ? items.length : WAIT)
                    if (op==="splice") assert(E.read(step.result,provider).value.root?.blockers || state.has(input) && !width && !gap)
                    state.set(chosen,chosen===input ? part(delivered) : bad(f))
                }
                const {value}=E.read(step.output,provider)
                compare(value,expected)
                if (op==="splice") compare(E.read(step.result,provider).value,target.result)
                assert.equal(shape(value).length,count+Number(!width && !!items.length))
                compare(delivered,model)
                cases++
            }
        }
    }
    return cases
}

function ties() {
    let cases=0
    const values=["A","B"]
    for (const [model,before,starts] of [
        [arr(),array(),[-Infinity,-1,-0,0,1,Infinity]],
        [v,u,[-Infinity,-1,-0,0,1,Infinity]],
        ...[0,1,2].map(i=>[O.call(arr(...values.slice(0,i)),"concat",v,arr(...values.slice(i))),
            copy(array(...values.slice(0,i)),"concat",part(u),part(array(...values.slice(i)))),
            [-Infinity,-3,-2,0,2,3,Infinity]])
    ]) for (const op of ["splice","toSpliced"]) {
        for (const start of [...starts,B]) for (const args of [
            [],[start],[start,0],[start,0,"X"],[start,1,"X"],[start,C],[start,C,"X","Y"]
        ]) {
            const target=O.run(model,op,args)
            const step=issue(op,snapshot(before),...args.map(x=>choices.get(x) ?? x))
            compare(E.read(step.result).value,target.result)
            if (op==="splice") compare(E.read(step.output).value,target.after)
            compare(before,model)
            cases++
        }
    }
    return cases
}

function originalSide() {
    let cases=0
    for (const op of ["splice","toSpliced"]) for (const leading of [false,true]) {
        const before=leading ? copy(u,"concat",part(array("A","B"))) : copy(array("A"),"concat",part(u),"B")
        const model=leading ? O.call(v,"concat",arr("A","B")) : O.call(arr("A"),"concat",v,"B")
        for (const start of [-2,0]) {
            const count=held(k)
            const step=issue(op,snapshot(before),start,count,"M")
            const head=issue("slice",step.output,0,1).result
            const front=E.read(head).value
            const early=leading && start===-2
            assert.deepEqual(exact(front),early ? ["E"] : [])
            assert.equal(shape(front,COMPLETE).admission,!early)
            assert.equal(read(front,0),"M")
            for (const n of [0,1,2,3,Infinity,B]) {
                const provider={...E.scan,use:x=>x===count ? cell(choices.get(n) ?? n) : x}
                const target=O.run(model,op,[start,n,"M"])
                const expected=op==="splice" ? target.after : target.result
                const out=E.read(step.output,provider).value
                compare(out,expected)
                compare(E.read(step.result,provider).value,target.result)
                compare(E.read(head,provider).value,O.call(expected,"slice",0,1))
                compare(copy(out,"slice",-2,-1),O.call(expected,"slice",-2,-1))
                compare(edit(out,L.repair),O.edit(expected,"repair"))
                compare(before,model)
                cases++
            }
        }
    }
    return cases
}

function pending() {
    let cases=0
    for (const op of ["splice","toSpliced"]) for (const count of [0,1,bad(g),held(j)]) {
        const start=held(k)
        const step=issue(op,snapshot(u),start,count,"X")
        const {value}=E.read(step.output)
        assert.equal(shape(value).length,1)
        assert.equal(read(value,0),"X")
        if (!count) {
            assert.equal(shape(value,ORDERED).count,2)
            assert.equal(shape(value,COMPLETE).admission,false)
            assert.equal(exact(copy(value,"slice",0,1)),WAIT)
            assert.equal(exact(copy(value,"slice",-1)),WAIT)
        }
        for (const order of [[start,count],[count,start]]) for (const n of [0,1,B]) {
            const state=new Map()
            const provider={...E.scan,use:x=>state.get(x) ?? x}
            for (const key of order) {
                state.set(key,key===start ? cell(choices.get(n) ?? n) : count.blockers ? bad(g) : cell(count))
                const body=E.read(step.output,provider).value
                assert.deepEqual(contents(body),["X"])
            }
            const target=O.run(v,op,[n,typeof count==="number" ? count : C,"X"])
            const expected=op==="splice" ? target.after : target.result
            compare(E.read(step.output,provider).value,expected)
            compare(E.read(step.result,provider).value,target.result)
            cases++
        }
    }
    return cases
}

function protectedEnds() {
    let checks=0
    for (const input of [held(p),part(copy(array(7,8),"slice",0,held(k)))]) {
        for (const [origin,controls] of [[array(1),[-3,1]],[array(),[1,0]]]) {
            const a=apply(origin,"concat",[input,part(array(9))],{producer:p}).direct
            const next=edit(a,"splice",...controls)
            assert.equal(read(next,-1),9)
            assert.equal(next.producer,a.producer)
            assert.deepEqual(contents(copy(next,"slice",-1)),[9])
            checks++
        }
    }
    // One end can already owe a tie. Its opposite end stays readable
    // independently of both that tie and the held contribution.
    for (const front of [true,false]) {
        const a=array(1,2),b=array(8,9)
        const head=front ? copy(u,"concat",part(a)) : a
        const tail=front ? b : copy(b,"concat",part(u))
        for (const input of [held(p),part(array()),part(u),part(array(7))]) {
            const next=edit(copy(head,"concat",input,part(tail)),"splice",1,1)
            const left=copy(next,"slice",0,1),right=copy(next,"slice",-1)
            const clean=front ? right : left,owed=exact(front ? left : right)
            assert.deepEqual(contents(clean),[front ? 9 : 1])
            assert.deepEqual(exact(clean),[])
            if (owed!==WAIT || !input.blockers) assert.deepEqual(owed,names(e))
            checks++
        }
    }
    for (const n of [1,2,3,4,5]) {
        const a=array(...Array(n).fill(1))
        const unknown=edit(a,"splice",bad(f),held(k),"X")
        assert.equal(bound(unknown).has,true)
        assert.equal(exact(unknown),WAIT)
        assert.equal(shape(unknown,COMPLETE).admission,false)
        const range=shape(unknown)
        assert.deepEqual([range.lo,range.hi],[1,n])
        for (const count of [0,1,n,Infinity,C]) {
            const b=edit(a,"splice",bad(f),choices.get(count) ?? count,"X")
            compare(b,O.edit(arr(...Array(n).fill(1)),"splice",B,count,"X"))
            checks++
        }
    }
    return checks
}

function watch() {
    const control=cell(2),prefix=held(p)
    const origin=issue("concat",basis,prefix,part(u)).result
    const step=issue("splice",origin,control,0,"X")
    const weak=new WeakRef(control)
    const before=E.read(step.output).value
    assert.equal(shape(before).length,WAIT)
    const saved=E.read(step.output,{...E.scan,use:x=>x===prefix ? part(array(1,2)) : x}).value
    assert.deepEqual(list(saved),[1,2,"X","<E>"])
    return {weak,saved,step}
}
const sample=watch()
const before=await survivors({control:sample.weak})
assert.equal(before.control,1)
const {value}=E.read(sample.step.output,{...E.scan,use:x=>x.blockers===p ? part(array(1)) : x})
assert.deepEqual(list(value),[1,"X","<E>"])
sample.step=undefined
const after=await survivors({control:sample.weak})
assert.equal(after.control,0)
assert.deepEqual(list(sample.saved),[1,2,"X","<E>"])
console.log(JSON.stringify({thresholds:thresholds(),ties:ties(),originalSide:originalSide(),
    pending:pending(),protectedEnds:protectedEnds(),before,after}))
