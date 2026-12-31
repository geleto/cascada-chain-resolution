// Independent all-ready observations of the lowered scalar consumers.
// The pilot sees only normalized uses and the four evaluator questions.
import assert from "node:assert/strict"
import * as O from "../reference/array-worlds/index.mjs"
import {arr,E,F as X,G,empty} from "../reference/array-worlds/checks/helpers.mjs"
import * as F from "../../src/array/facts.js"
import * as R from "../../src/array/rope.js"
import * as S from "../../src/array/scatter.js"
import * as A from "../../src/array/evaluate.js"
import * as L from "../../src/array/lower.js"
import {handle} from "../../src/array/adapter.js"
import {LIMIT as M} from "../../src/array/coordinates.js"
import {array,node,edit,copy,cell,part,bad,held,e,f,g,k,refs,visible,HOLE,WAIT,ORDERED,PREFIX,COMPLETE} from "./fixture.mjs"
import {check,stats} from "./compare.mjs"

const captured=(a,mode=ORDERED)=>handle(A.snapshot(a,mode),mode)
const search=(a,op,...args)=>captured(a).observe(L.lower(op,args.length),args.map(cell))
const ops=["includes","indexOf","lastIndexOf","lastOffsetOf"]
const typed=F.expected(bad(e),F.NUMBER)
const paired=[[undefined,undefined],[1,1],["x","x"],[NaN,NaN],[bad(f),X],[typed,O.asUse(E,O.NUMBER,true)]]
const positions=[...paired,[HOLE,O.hole]]
const anchors=[-Infinity,-4,-3,-2,-1,-0,1.9,2,3,Infinity,undefined,NaN,bad(g)]
const domain={[O.ANY]:F.ANY,[O.BOOLEAN]:F.BOOLEAN,[O.NUMBER]:F.NUMBER,[O.STRING]:F.STRING}
let comparisons=0

function checkCall(a,b,name,...args) {
    const want=O.run(b,name,args.map(x=>x[1])).result
    const got=search(a,name,...args.map(x=>x[0]))
    const expected=O.failed(want) ? [O.sources(want),domain[want.domain],want.skip] : want
    const actual=F.failure(got) ? [refs(got),got.domain,F.permission(got)] : visible(got)
    assert.deepEqual(actual,expected,name+" at "+comparisons+" args "+JSON.stringify(args.map(x=>x[0])))
    comparisons++
}

function literals() {
    const bases=[[array(),arr()],[edit(array(),L.lengthWrite,bad(e)),empty(E)],
        [copy(array(),"concat",bad(e)),O.call(arr(),"concat",E)]]
    for (const [a,x] of positions) for (const [b,y] of positions) bases.push([array(a,b),arr(x,y)])
    for (const [a,b] of [...bases,bases[1].map((x,i)=>i ? O.edit(x,"push",1) : edit(x,"push",1)),
        bases[1].map((x,i)=>i ? O.edit(x,"unshift",1) : edit(x,"unshift",1))]) {
        for (const start of anchors) {
            const anchor=[start,start===anchors.at(-1) ? G : start]
            for (const op of ["at","hasOwnAt","lengthAtLeast"]) checkCall(a,b,op,anchor)
            for (const value of paired) for (const op of ops) checkCall(a,b,op,value,anchor)
        }
        for (const op of ops) checkCall(a,b,op)
        for (const [name,policy] of [["ordered",ORDERED],["prefix",PREFIX],["complete",COMPLETE]]) {
            const h=captured(a).observe(L.lower(name,0))
            assert.equal(h.view,policy)
            assert.equal(h.observe(L.lower(name,0)),h)
            const actual=h.observe(L.lower("loopLength",0)), expected=O.loopLength(O.view(b,name))
            assert.deepEqual(F.failure(actual) ? refs(actual) : visible(actual),O.failed(expected) ? O.sources(expected) : expected)
            comparisons++
        }
    }
}

function unsettled() {
    const prefix=copy(array(1),"slice",0,held())
    for (const added of [false,true]) {
        const input=added ? edit(prefix,"push",0) : prefix
        const a=edit(input,"fill",typed)
        for (const op of ops) {
            const x=search(a,op,42)
            if (added) {
                assert.deepEqual(refs(x),["E"])
                assert.equal(F.permission(x),true)
                assert.equal(x.domain,op==="includes" ? F.BOOLEAN : F.NUMBER)
            } else assert.equal(x,WAIT)
            assert.equal(visible(search(a,op,"text")),op==="includes" ? false : -1)
        }
    }
    const a=edit(edit(prefix,"push",0),"fill",42)
    assert.deepEqual(ops.map(op=>visible(search(a,op,42))),[true,0,WAIT,0])
    const z=edit(a,"fill",NaN)
    assert.deepEqual(ops.map(op=>visible(search(z,op,NaN))),[true,-1,-1,-1])
    const b=node(R.span(M,HOLE),S.loss(undefined,M,e,M,M))
    assert.deepEqual(refs(search(b,"includes",held(),M)),["E"])
    assert.equal(visible(search(b,"at",M)),undefined)
    assert.equal(visible(search(b,"lastIndexOf",held(),M-1)),-1)
    assert.deepEqual(refs(search(b,"indexOf",held(),bad(g))),["G"])
    const t=array(held(),7)
    assert.equal(visible(search(t,"includes",7)),true)
    assert.equal(search(t,"indexOf",7),WAIT)
    assert.equal(visible(search(t,"lastOffsetOf",7)),0)
    assert.equal(search(array(held()),"hasOwnAt",bad(e)).domain,F.BOOLEAN)
    assert.equal(search(array(held()),"at",bad(e)),WAIT)
    const mixed=F.choice(typed,bad(e),k)
    const answer=search(array(7),"indexOf",mixed)
    assert.deepEqual(refs(answer),["E"])
    assert.equal(F.permission(answer),WAIT)
    assert.equal(visible(search(array("x"),"includes",answer)),false)
}

function aliases() {
    // Re-projecting nested content cannot allocate a new logical identity.
    // The provider also supplies the needle, without touching extra uses.
    const child=array(5),use=part(child),pending=held(),ignored=bad(e)
    const facts={...A.scan,slot:x=>x,use:x=>{
        assert.notEqual(x,ignored)
        return x===pending ? use : x
    }}
    const box=handle(A.snapshot(array(use)),ORDERED,facts)
    assert.equal(visible(box.observe(L.lower("includes",1),[use])),true)
    assert.equal(visible(box.observe(L.lower("includes",3),[pending,cell(0),ignored])),true)
    assert.equal(visible(box.observe(L.lower("includes",1),[{...use,id:"other"}])),false)
    assert.equal(visible(box.observe(L.lower("indexOf",1),[pending])),0)
    const inserted=box.issue(L.lower("push",1),[pending]).output
    assert.equal(visible(inserted.observe(L.lower("lastIndexOf",1),[use])),1)
    const ref=from=>({from,path:[]})
    const p={id:"selected view identity",initial:{a:[7],box:[]},commands:[
        ["v","capture","a",[],"Stream"],["w","capture","a",[],"Stream"],
        ["alias","receive","v",[],"Stream"],["store","push!","box",ref("v")],
        ["same","same","v",ref("alias")],["different","same","v",ref("w")],
        ["yes","includes","box",ref("alias")],["no","includes","box",ref("w")],
        ["source","includes","box",ref("a")]
    ],checks:[],controls:{},schedule:[]}
    const result=stats()
    for (const route of ["direct","move","select"]) check(p,"Scatter",route,result)
    return result.variants
}

function join() {
    const events=[]
    const sink={
        convert(x) { events.push(x.value);return cell(String(x.value ?? "")) },
        assemble(sep,runs) {return cell(runs.flatMap(r=>Array(r.count).fill(r.text)).join(sep))}
    }
    const text=(a,name,...args)=>captured(a).observe(L.lower(name,args.length),args.map(cell),sink)
    assert.deepEqual(refs(text(array(1,bad(f)),"join",bad(e))),["E"])
    assert.deepEqual(refs(text(copy(array(1,2),"concat",held()),"join",bad(e))),["E"])
    assert.deepEqual(events,[])
    assert.equal(visible(text(array(1,2),"join",undefined)),"1,2")
    assert.equal(visible(text(array(1),"join",bad(e))),"1")
    assert.equal(visible(text(array(1,HOLE,2),"toString",bad(e))),"1,,2")
    assert.equal(visible(text(array(1,2),"join","/",bad(e))),"1/2")
    const v=edit(edit(array(),L.lengthWrite,bad(e)),"push",bad(f))
    assert.deepEqual(refs(text(v,"join",bad(g))),["E","F"])
}

literals()
unsettled()
join()
console.log(JSON.stringify({comparisons,aliases:aliases()}))
