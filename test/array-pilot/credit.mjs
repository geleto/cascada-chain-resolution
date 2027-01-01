// No pacing or mode switch in the pilot. A reader supplies a grant and
// the bindings it already holds. Later field requests reuse the grant's
// captured terminal or occurrence, independently of further pulls.
import assert from "node:assert/strict"
import * as O from "../reference/array-worlds/index.mjs"
import {Cursor} from "../reference/array-worlds/traversal.mjs"
import {version} from "../../src/array/transfer.js"
import { arr,E,F,sequence } from "../reference/array-worlds/checks/helpers.mjs"
import * as S from "../../src/array/scatter.js"
import * as R from "../../src/array/rope.js"
import * as L from "../../src/array/lower.js"
import * as D from "../../src/array/describe.js"
import { project,REPORT } from "../../src/array/traversal.js"
import { handle } from "../../src/array/adapter.js"
import { snapshot } from "../../src/array/evaluate.js"
import { array,edit,node,copy,part,held,cell,e,f,k,j,bad,pull,list,shape,read,visible,exact,source,
    contents,WAIT,ORDERED,PREFIX,COMPLETE } from "./fixture.mjs"

const token=value=>({...cell(value),token:value})
const label=step=>visible(step.value())
const gap=x=>node(R.span(0),S.loss(undefined,0,x))
const inserted=(start,n=1)=>edit(array(token(7),token(8)),"splice",start,0,...[9,10].slice(0,n).map(token))
const diagnosis=a=>project(a,ORDERED).inspect({kind:REPORT})
const retained=(a,mode)=>handle(snapshot(a,mode),mode)
function eligible(view,from,to,sent=[]) {
    const offers=[]
    view.offer(from,to,sent,x=>offers.push(x))
    return offers
}

function grants() {
    const a=inserted(held()),v=project(a,ORDERED)
    const fast=[],slow=[]
    assert.equal(pull(v,fast,1),WAIT)
    assert.equal(pull(v,slow,1),WAIT)
    assert.equal(pull(v,slow,1),WAIT)
    const early=pull(v,fast,2)
    assert.equal(label(early),7)
    assert.equal(early.loop.last,false)
    assert.equal(early.loop.index0,WAIT)
    assert.equal(early.source.present,true)
    assert.equal(pull(v,fast,2),WAIT)
    assert.equal(shape(a,ORDERED).count,3)
    assert.equal(shape(a,PREFIX).count,WAIT)
    assert.equal(shape(a).length,WAIT)
    const failure=inserted(bad(e)),later=project(failure,ORDERED)
    assert.equal(label(pull(later,fast,2)),8)
    assert.equal(pull(later,fast,2),WAIT)
    assert.equal(label(pull(later,fast,3,2)),"<E>")
    assert.equal(pull(later,fast,3,2),null)
    const all=eligible(later,0,1,slow)
    assert.equal(label(all[0]),7)
    const byRank=fast.map(later.inspect).sort((a,b)=>a.rank-b.rank)
    assert.deepEqual(byRank.map(label),[7,8,"<E>"])
    assert.deepEqual(byRank.map(x=>x.source.index0),[0,1,undefined])
    assert.deepEqual(byRank.map(x=>x.loop.index0),[0,1,2])
    assert.deepEqual(byRank.map(x=>x.loop.structuralError),[false,false,true])
    assert.deepEqual(byRank.map(x=>x.loop.revindex0),[2,1,0])
    const b=failure
    assert.equal(read(failure,2),undefined)
    assert.equal(read(b,2),undefined)
    const repaired=edit(b,L.repair)
    assert.deepEqual(contents(repaired),[7,8,"<E>"])
    assert.deepEqual(contents(failure),[7,8])
    assert.equal(label(pull(project(inserted(0),ORDERED),[],1)),9)
    assert.equal(label(project(inserted(0),ORDERED).inspect(early.binding)),7)
    return byRank.length
}

function structuralRoles() {
    // One cause can be stored, reported and stored again by repair.
    const rejected=edit(array(bad(e)),L.assignment,bad(e),9)
    const omitted=edit(gap(e),"push",bad(e))
    for (const mode of [ORDERED,PREFIX,COMPLETE]) {
        const v=project(rejected,mode)
        assert.equal(v.count,2)
        assert.equal(v.at(0).loop.structuralError,false)
        assert.equal(v.at(0).source.last,true)
        assert.equal(v.at(0).loop.last,false)
        const extra=v.at(1)
        assert.equal(extra.loop.structuralError,true)
        assert.equal(extra.source.errorPosition,undefined)
        assert.equal(label(extra),label(v.at(0)))
        const restored=project(edit(omitted,L.repair),mode)
        assert.deepEqual([0,1].map(i=>restored.at(i).loop.structuralError),[false,false])
        if (mode===COMPLETE) continue
        const original=project(omitted,mode)
        const report=original.at(original.count-1)
        assert.equal(report.loop.structuralError,true)
        assert.equal(label(report),label(restored.at(1)))
    }
    const pending=edit(copy(array(token(1),token(2)),"slice",held()),"resize",2)
    assert.equal(pull(project(pending,ORDERED),[],2),WAIT)
    return 3
}

function repeatedMember() {
    const x=token("A"),one=array(x)
    const inputs=[copy(one,"concat",part(one)),node(R.span(2,x)),
        copy(array(part(one),part(one)),"flat",1)]
    for (const a of inputs) for (const start of [0,1,2,bad(e)]) {
        const insert=key=>project(edit(a,"splice",key,0,token("X")),ORDERED)
        const active=insert(held()),sent=[]
        const offered=eligible(active,0,3)
        assert.deepEqual(offered.map(hit=>[hit.rank,hit.end]),[[0,1],[1,2]])
        for (let i=0;i<2;i++) assert.equal(label(pull(active,sent,3)),"A")
        assert.equal(pull(active,sent,3),WAIT)
        const final=insert(start)
        assert.deepEqual(sent.map(b=>final.inspect(b).rank),start===2 || start?.origins ? [0,1] : start===1 ? [0,2] : [1,2])
        assert.equal(label(pull(final,sent,3)),start?.origins ? "<E>" : "X")
        assert.equal(pull(final,sent,3),null)
    }
    return inputs.length*4
}

function afterAdmission() {
    function issue(control) {
        const saved=copy(array(token("A")),"slice",0,control)
        const cleared=edit(saved,L.deletion,0)
        return {saved,value:edit(cleared,"push",token("B"))}
    }
    const {saved,value}=issue(held())
    assert.equal(project(saved,COMPLETE),WAIT)
    for (const mode of [ORDERED,COMPLETE]) {
        const view=project(value,mode), sent=[]
        assert.equal(pull(view,sent,1),WAIT)
        const b=pull(view,sent,2)
        assert.equal(label(b),"B")
        for (const fields of [b.loop,b.source]) {
            assert.equal(fields.index0,WAIT)
            assert.equal(fields.length,WAIT)
            assert.equal(fields.revindex0,0)
            assert.equal(fields.revindex,1)
            assert.equal(fields.last,true)
        }
        assert.equal(b.source.present,true)
        for (const control of [0,1,bad(e)]) {
            const result=issue(control), later=project(result.value,mode)
            assert.equal(label(later.inspect(b.binding)),"B")
            const rest=eligible(later,0,2,sent)
            assert.equal(rest.length,control===0 ? 0 : 1)
            if (rest.length) {
                assert.equal(rest[0].source.present,false)
                assert.equal(rest[0].loop.index0,0)
            }
            if (control?.origins) assert.equal(project(result.saved,COMPLETE).evidence(),e)
        }
        const tail=edit(value,"push",token("C"))
        const offered=eligible(project(tail,mode),0,3)
        const middle=offered.find(x=>label(x)==="B")
        assert.equal(middle.loop.revindex0,1)
        assert.equal(middle.source.revindex0,1)
        assert.equal(middle.loop.last,false)
    }
    assert(!eligible(project(value,PREFIX),0,2).some(x=>label(x)==="B"))
    return 2
}

function footer(n) {
    const issue=start=>edit(inserted(start,n),"push",token("T"))
    const current=issue(held()),view=project(current,ORDERED)
    const search=(v,end)=>eligible(v,0,end).find(x=>label(x)==="T")
    assert.equal(search(view,3),undefined)
    const permitted=search(view,4)
    assert.equal(!!permitted,n===1)
    const saved=search(view,5)
    assert.equal(saved.source.index0,WAIT)
    assert.equal(saved.loop.index0,WAIT)
    assert.equal(saved.loop.last,WAIT)
    assert.equal(saved.source.last,true)
    assert.equal(saved.source.revindex0,0)
    const key=saved.binding
    for (const K of [0,1,2,bad(e)]) {
        const success=!K?.origins
        const rank=success ? 2+n : 2
        const changed=project(issue(K),ORDERED)
        assert.equal(!!search(changed,4),rank<4)
        const step=changed.inspect(key)
        assert.equal(label(step),"T")
        assert.equal(step.rank,rank)
        assert.equal(step.loop.index0,rank)
        assert.equal(step.source.index0,rank)
        assert.equal(step.source.last,true)
        assert.equal(step.loop.last,success)
        assert.equal(step.loop.revindex0,success ? 0 : 1)
        if (!success) {
            const report=diagnosis(issue(K))
            assert.equal(report.rank,3)
            assert.equal(report.loop.index0,3)
            assert.equal(report.source.errorPosition,0)
        }
    }
    return n
}

function counts() {
    let checks=0
    for (const a of [held(k),0,1,2,bad(e)]) for (const b of [held(j),0,1,2,3,bad(f)]) {
        const x=edit(inserted(a),"splice",b,0,token(10))
        const options=(v,error)=>v?.blockers ? [0,1,2,error] : [v?.origins ? error : v]
        const rows=O.worlds({a:options(a,E),b:options(b,F)},({a,b})=>
            O.edit(O.edit(arr(7,8),"splice",a,0,9),"splice",b,0,10))
        const exact=xs=>xs.every(x=>x===xs[0]) ? xs[0] : WAIT
        const length=exact(rows.map(o=>o.result.length))
        const expected=exact(rows.map(o=>O.loopLength(o.result)))
        assert.equal(shape(x).length,length)
        assert.equal(shape(x,ORDERED).count,expected)
        const h=retained(x,ORDERED)
        assert.equal(h.traversal().count,expected)
        if (!a?.blockers && !b?.blockers) {
            assert.deepEqual(list(x),sequence(rows[0].result))
            assert.equal(shape(edit(x,L.repair)).length,expected)
        }
        checks++
    }
    const initial=inserted(bad(e))
    assert.equal(shape(edit(initial,"splice",held(),0,10),ORDERED).count,WAIT)
    assert.equal(shape(edit(initial,"splice",0,0,10),ORDERED).count,4)
    assert.equal(shape(edit(initial,"splice",bad(f),0,10),ORDERED).count,3)
    const end=copy(array(7,8),"concat",part(gap(e)))
    assert.equal(shape(edit(end,"splice",bad(f),0,10),ORDERED).count,3)
    return checks
}

function handoff() {
    const issue=x=>edit(edit(inserted(x),"unshift",token("H")),"push",token("T"))
    const x=issue(held()),a=issue(bad(e))
    assert.equal(read(x,-1),"T")
    assert.equal(label(pull(project(x,PREFIX),[],1)),"H")
    const selected=retained(a,ORDERED)
    for (const [version,front] of [[a,"H"],[edit(a,"reverse"),"T"]]) {
        const visible=retained(version,PREFIX)
        const ordered=visible.select(ORDERED)
        const complete=ordered.select(COMPLETE)
        assert.equal(visible.select(PREFIX),visible)
        assert.equal(ordered.width().length,4)
        assert.equal(ordered.traversal().count,5)
        assert.equal(visible.traversal().count,2)
        assert.equal(complete.traversal().admission,false)
        assert.equal(complete.ask({kind:D.RANGE,from:0}).cell.value,front)
        assert.deepEqual(list(version,PREFIX),[front,"<E>"])
        assert.deepEqual(list(version,COMPLETE),["E"])
        const repaired=edit(version,L.repair)
        assert.deepEqual(contents(repaired),list(version))
        assert.equal(shape(repaired,COMPLETE).admission,true)
        assert.equal(shape(repaired,PREFIX).count,5)
        assert.equal(shape(repaired).length,5)
    }
    const b=edit(a,"splice",2,0,"M")
    assert.deepEqual(exact(copy(b,"slice",2,3)),[])
    assert.deepEqual(exact(copy(b,"slice",-3,-2)),["E"])
    assert.equal(selected.width().length,4)
    assert.equal(selected.traversal().count,5)
    return 6
}

function consecutive() {
    let questions=0
    const cases=[-Infinity,-1,0,1,2,Infinity]
    for (const op of ["push","unshift"]) {
        const program=(make,change,x,y)=>{
            const first=change(make(1),"splice",x,0,"X")
            const second=change(change(first,op,2),"splice",y,0,"Y")
            const third=change(second,"reverse")
            return [second,third,change(third,"shift")]
        }
        const choices=(a,error)=>a.blockers ? [...cases,error] : [a.origins ? error : a]
        for (const a of [held(k),...cases,bad(e)]) for (const b of [held(j),...cases,bad(f)]) {
            const rows=O.worlds({x:choices(a,E),y:choices(b,F)},({x,y})=>program(arr,O.edit,x,y))
            for (const [i,actual] of program(array,edit,a,b).entries()) {
                const totals=rows.map(r=>O.loopLength(r.result[i]))
                const count=totals.every(x=>x===totals[0]) ? totals[0] : WAIT
                assert.equal(shape(actual,ORDERED).count,count)
                if (rows.length===1) assert.deepEqual(list(actual),sequence(rows[0].result[i]))
                assert(actual.frames.length<=2)
                questions++
            }
        }
    }
    return questions
}

function stacked(n) {
    let active=array(token(7),token(8)),bands=0
    for (let i=0;i<n;i++) {
        active=edit(active,"splice",held(source(100+i,i)),0,i)
        assert.equal(active.frames.length,2)
        for (const f of active.frames) {
            bands+=f.movement?.length ?? 0
        }
    }
    assert(bands<=3*n)
    const q=shape(active,ORDERED)
    assert.equal(q.lo,2)
    assert.equal(q.hi,2+n)
    assert.equal(q.count,WAIT)
    assert.equal(read(active,2+n),undefined)
    assert.equal(read(active,-3-n),undefined)
    return {n,bands}
}

function jump() {
    const issue=control=>copy(edit(array(token("A")),"splice",control,0,token("X")),"concat",part(gap(f)))
    const report=(a,from)=>eligible(project(a,ORDERED),from,3).find(x=>x.binding.kind===REPORT)
    const early=issue(held())
    const first=report(early,0),after=report(early,2)
    assert.equal(first.value(),WAIT)
    assert.equal(first.loop.index0,WAIT)
    assert.equal(first.loop.last,true)
    assert.equal(first.loop.revindex0,0)
    assert.equal(after,undefined)
    for (const k of [0,1,bad(e)]) {
        const next=project(issue(k),ORDERED)
        const step=next.inspect(first.binding)
        assert.equal(label(step),k?.origins ? "<E+F>" : "<F>")
        assert.equal(step.loop.index0,k?.origins ? 1 : 2)
        assert.equal(step.source.errorPosition,k?.origins ? 0 : 2)
        assert.equal(!!report(issue(k),2),!k?.origins)
        assert.equal(eligible(next,2,3,[first.binding]).length,0)
    }
    return 3
}

function residuals() {
    const source=arr(..."ABCDEFG")
    const rows=[0,2].map(i=>O.call(source,"slice",i,i+5))
    const values=["ABCDE","CDEFG"].map(s=>array(...[...s].map(token)))
    const alternatives=xs=>version(xs.map(a=>a.frames[0]),k)
    let queries=0
    for (const policy of [ORDERED,COMPLETE]) {
        const live=project(alternatives(values),policy)
        const finals=values.map(v=>project(v,policy))
        function visit(first,end,sent) {
            const oracle=new Cursor(rows).grant(first,end)
            const ranks=x=>finals.map(v=>v.inspect(x.binding).rank)
            const key=items=>items.map(x=>x.loop.index0).join()
            for (const binding of sent) {
                const chosen=ranks({binding}).join()
                oracle.request(xs=>xs.find(xs=>key(xs)===chosen))
            }
            const actual=eligible(live,first,end,sent)
            const expected=oracle.offers().map(key).sort()
            assert.deepEqual(actual.map(x=>ranks(x).join()).sort(),expected)
            queries++
            for (const hit of actual) {
                assert.equal(hit.source.present,true)
                assert.equal(hit.loop.length,5)
                const [a,b]=ranks(hit)
                assert.equal(hit.loop.index0,a===b ? a : WAIT)
                assert.equal(hit.loop.revindex0,a===b ? 4-a : WAIT)
                visit(first,end,[...sent,hit.binding])
            }
        }
        for (let end=1;end<=5;end++) for (let from=0;from<end;from++) visit(from,end,[])
        const missing=alternatives(["BC","AC","AB"].map(s=>array(...[...s].map(token))))
        assert.equal(pull(project(missing,policy),[],2),WAIT)
        // A no-write reversal preserves the original hole at zero.
        const reverse=x=>project(edit(edit(array({present:false,token:"hole"},token(7)),L.deletion,x),"reverse"),policy)
        const uncertain=reverse(held())
        assert.equal(pull(uncertain,[],1),WAIT)
        const sent=[],hole=pull(uncertain,sent,2)
        assert.equal(hole.source.present,false)
        assert.equal(hole.loop.index0,WAIT)
        assert.equal(reverse(1).inspect(hole.binding).rank,0)
        assert.equal(reverse(0).inspect(hole.binding).rank,1)
    }
    return queries
}

// A caller can accept any subset of the offers returned by one scan.
// Each accepted residual uses its rank before any sibling was removed.
function batches() {
    let checks=0
    for (const policy of [ORDERED,COMPLETE]) for (const order of [[0,1],[1,0],[0,2],[2,1],[2,0,1]]) {
        const values=["ABCDEFG","DEFGHIJ"].map(s=>array(...[...s].map(token)))
        const view=project(version(values.map(a=>a.frames[0]),k),policy)
        const finals=values.map(v=>project(v,policy))
        const ranks=hit=>finals.map(v=>v.inspect(hit.binding).rank)
        const sent=eligible(view,0,7).map(x=>x.binding)
        assert.equal(sent.length,4)
        const rest=eligible(view,0,7,sent)
        assert.deepEqual(rest.map(ranks),[[0,4],[1,5],[2,6]])
        for (const i of order) sent.push(rest[i].binding)
        const left=eligible(view,0,7,sent)
        assert.deepEqual(left.map(ranks),rest.filter((_,i)=>!order.includes(i)).map(ranks))
        for (const end of finals) {
            const all=[...sent,...left.map(x=>x.binding)]
            assert.deepEqual(all.map(b=>end.inspect(b).rank).sort(),[0,1,2,3,4,5,6])
        }
        checks++
    }
    return checks
}

console.log(JSON.stringify({roles:structuralRoles(),batches:batches(),residuals:residuals(),grants:grants(),repeated:repeatedMember(),admitted:afterAdmission(),footer:[footer(1),footer(2)],counts:counts(),
    consecutive:consecutive(),stacked:[1000,5000,10000].map(stacked),
    handoff:handoff(),jumps:jump()}))
