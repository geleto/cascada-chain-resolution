// Small counterexamples where following an edit can invalidate a proof
// about the previous capture. Check the two ports and the reader separately.
import assert from "node:assert/strict"
import * as C from "../../src/array/capacity.js"
import * as E from "../../src/array/evaluate.js"
import * as F from "../../src/array/facts.js"
import * as L from "../../src/array/lower.js"
import * as S from "../../src/array/scatter.js"
import * as R from "../../src/array/rope.js"
import {project} from "../../src/array/traversal.js"
import {observe} from "../../src/array/readers.js"
import {CONDITIONAL} from "../../src/array/sort.js"
import {LIMIT} from "../../src/array/coordinates.js"
import {version} from "../../src/array/transfer.js"
import {array,node,edit,apply,copy,part,cell,held,bad,HOLE,WAIT,ORDERED,COMPLETE,PREFIX,pull,
    e,f,g,k,j,shape,slot,read,contents,exact,bound,names,visible} from "./fixture.mjs"

function overwrite() {
    for (const start of [held(),held(k,F.OK),0,1,bad(e)]) {
        const a=edit(array(7),"splice",start,0,7)
        const b=edit(a,"fill",5)
        assert.equal(read(b,0),5)
        assert.equal(read(b,-1),5)
        assert.equal(read(a,0),7)
    }
    for (const name of ["copyWithin","copyWithinCount"]) {
        for (const a of [array(7,7),edit(array(0,0),"fill",7)])
            assert.deepEqual(contents(edit(a,name,0,bad(f),2)),["<F>",7])
    }
    for (const name of ["growTo","growBy"]) {
        for (const width of [held(),0,10,11]) {
            const b=edit(edit(array(),name,width),"setAt",9,6)
            assert.equal(read(b,-1),width===10 ? 6 : typeof width==="number" ? undefined : WAIT)
        }
    }
}

function moving() {
    const open=copy(array("X"),"concat",held())
    for (const a of [edit(open,"splice",0,0,"Y"),
        edit(edit(array(bad(e)),"splice",held(k,F.OK),0,9),"splice",held(j,F.OK),0,8)]) {
        assert.equal(read(edit(a,L.assignment,0,"Q"),0),"Q")
        assert.equal(read(edit(a,"fill","Q",0,1),0),"Q")
        assert.equal(read(edit(a,"fill","Q",0,2),1),"Q")
        assert.equal(slot(edit(a,"deleteAt",0),0).cell.present,false)
    }
    const a=edit(copy(array(bad(e)),"concat",held()),"splice",0,0,"Y")
    assert.equal(bound(edit(a,"fill",5)).has,WAIT)
    for (const c of [held(),held(k,F.OK),0,1]) {
        const base=edit(edit(array(bad(e)),"splice",c,0,9),"splice",c===0 ? 1 :
            typeof c==="number" ? 0 : held(j,F.options(c)),0,8)
        const b=edit(base,"fill",5)
        assert.equal(read(b,0),5)
        assert.equal(bound(b).has,F.options(cell(c))===F.OK ? false : WAIT)
    }
    const end=copy(open,"concat",part(array(HOLE)))
    for (const i of [0,Infinity]) assert.equal(slot(copy(end,"with",i,7),-1).cell.present,true)
    assert.equal(slot(edit(end,"setAt",0,7),-1).cell.present,false)
}

function sparse() {
    // A hole appended to an open interval can start inside its upper
    // bound. Fixing the final length must not repeat the first occupant.
    for (const key of [F.expected(held(),F.NUMBER),0,2]) {
        const source=edit(array(bad(e),2),"splice",key,1)
        const grown=edit(edit(source,"growBy",1),"growTo",3)
        assert.equal(slot(grown,0).cell.present,true)
        assert.equal(slot(grown,1).cell.present,key===0 ? false : key===2 ? true : undefined)
        assert.equal(slot(grown,2).cell.present,false)
    }
    for (const start of [held(k),0,1]) {
        const first=item=>copy(edit(edit(array(item),"splice",start,held(j)),"push",7),"slice",0,1)
        assert.equal(slot(first(1),0).cell.present,true)
        assert.equal(slot(first(HOLE),0).cell.present,start===1 ? false : undefined)
    }
    for (const key of [held(k,F.OK),0,1]) {
        const a=edit(array(7,HOLE),L.deletion,key)
        const active=key===0 ? false : key===1 ? true : WAIT
        for (const name of ["copyWithin","copyWithinCount"]) {
            const actual=apply(a,name,[1,0,1])
            assert.equal(actual.write.changed,active)
            assert.equal(read(actual.next,1),key===0 ? undefined : key===1 ? 7 : WAIT)
            for (const control of [bad(e),F.expected(bad(e),F.NUMBER)]) {
                const {write,direct,next}=apply(a,name,[1,control,1])
                assert.equal(write.changed,active)
                assert.equal(bound(next).has,active)
                if (active===WAIT) assert.equal(F.options(direct.root),F.OK|F.options(control))
                // An unresolved key can still name a read-only property.
                const expected=active===WAIT ? WAIT : 2+Number(active && F.veto(control))
                assert.equal(shape(next,ORDERED).count,expected)
            }
        }
        const b=edit(copy(array(),"concat",bad(e)),"deleteAt",key)
        const changed=edit(b,"fill",5,bad(f))
        assert.equal(shape(changed,COMPLETE).admission,key===0 ? true : key===1 ? false : WAIT)
        assert.equal(bound(changed).has,true)
        const t=edit(b,"splice",held(j,F.OK),0,9)
        for (const v of [copy(t,"slice",0,1),edit(t,"pop"),edit(t,L.assignment,1,7)]) {
            const access=shape(v,COMPLETE)
            assert.equal(access.admission,key===0 ? true : WAIT)
            if (key.blockers) assert.deepEqual(names(access.blockers),["J","K"])
        }
    }
}

function structural() {
    const loss=node(R.span(0),S.loss(undefined,0,e))
    const both=copy(loss,"concat",part(array("x","y")),part(loss))
    assert.deepEqual(contents(edit(both,L.repair)),["x","y","<E>"])
    assert.deepEqual(contents(edit(copy(both,"slice",-2,2),L.repair)),["x","y"])
    for (const width of [held(k,F.OK),0,1]) {
        const a=copy(copy(array(0),"slice",0,width),"concat",part(loss))
        const b=copy(a,"slice",1)
        const changed=width===0 ? false : width===1 ? true : WAIT
        assert.equal(apply(b,L.repair).write.changed,changed)
        const after=edit(edit(b,"growTo",1),"fill","X")
        assert.equal(shape(after,ORDERED).count,changed===WAIT ? WAIT : 1+Number(changed))
        const occupied=edit(edit(a,"growTo",1),L.assignment,0,"X")
        for (const sorted of [edit(occupied,"sort"),copy(occupied,"toSorted")]) {
            assert.equal(shape(sorted,ORDERED).count,2)
            assert.equal(shape(sorted,COMPLETE).admission,false)
            assert.deepEqual(exact(sorted),["E"])
            for (const i of [0,1]) assert.deepEqual(names(S.evidenceAt(sorted.frames[0],i,i).certain),["E"])
        }
    }
    const open=copy(array(1),"concat",held(k),part(array(9)))
    const repaired=edit(edit(open,"sort"),L.repair)
    assert.equal(shape(repaired,ORDERED).pending,k)
    assert.equal(read(repaired,0),WAIT)
    const mixed=F.choice(F.expected(bad(e),F.NUMBER),bad(e),k)
    const {write,next,direct}=apply(array(2,1),"sort",[mixed])
    assert.equal(write.changed,true)
    assert.equal(write.flags,WAIT)
    assert.equal(shape(next,ORDERED).pending,k)
    assert.deepEqual(exact(direct),["E"])
    const reset=apply(next,L.repair)
    assert.equal(reset.write.changed,true)
    assert.deepEqual(contents(reset.next),[2,1])
    assert.equal(read(edit(array(2),"sort",mixed),0),2)
}

function positions() {
    // Inserting before an optional hit must not turn it into a sure hit.
    for (const width of [held(),0,1,2]) {
        const a=copy(array(1,2),"slice",0,width)
        const b=edit(edit(a,L.assignment,0,7),"push",8)
        const expected=width===0 ? 8 : typeof width==="number" ? 7 : WAIT
        for (const result of [edit(b,"splice",0,0,9),edit(b,"unshift",9),copy(b,"toSpliced",0,0,9)])
            assert.equal(read(result,1),expected)

        const clipped=edit(array(1,HOLE),"trimTo",width)
        const reversed=edit(edit(edit(clipped,"push",6),"reverse"),"push",7)
        assert.equal(slot(reversed,1).cell.present,typeof width==="number" ? width!==2 : undefined)
    }
    const empty=part(array())
    const optional=copy(copy(array(1,2),"slice",0,held()),"with",0,0)
    const shrunk=edit(optional,"pop")
    const ask=(q,take)=>E.ask(shrunk,q,E.scan,undefined,take)
    assert.equal(visible(observe(ask,ORDERED,L.lower("includes",1),[cell(1)])),false)
    const suffix=copy(array(1),"slice",0,held(j))
    const joined=copy(optional,"concat",part(suffix))
    assert.equal(read(copy(joined,"toSpliced",0,0,9),1),WAIT)
    for (const key of [held(),0,3]) {
        const marked=edit(array(1),"resize",bad(e))
        const before=edit(edit(marked,"growTo",key),"splice",-2,0,9)
        const failed=edit(array(1,2),"splice",bad(e),key,9)
        for (const project of [a=>a,a=>copy(a,"concat",empty)]) {
            const first=copy(project(before),"slice",0,1)
            assert.equal(shape(first,COMPLETE).admission,key===0 ? true : key===3 ? false : WAIT)
            const tail=copy(project(failed),"slice",-2)
            assert.equal(shape(tail,PREFIX).count,key===0 ? 2 : key===3 ? 1 : WAIT)
        }
        const loss=copy(array(1),"slice",0,bad(e))
        const tail=copy(edit(edit(loss,"growTo",key),"reverse"),"slice",1)
        assert.equal(shape(tail,COMPLETE).admission,key===3 ? false : key===0 ? true : WAIT)
    }
    const open=copy(array(1),"concat",held())
    const grown=edit(edit(open,"splice",bad(e),1,8),"growTo",3)
    const result=edit(edit(grown,"push",9),"reverse")
    assert.equal(shape(result,PREFIX).count,WAIT)
    // The repair append shifts both rear ranks and exclusion limits.
    const damaged=edit(array(1,2),"splice",bad(e),0,7)
    for (const [key,expected] of [[held(),WAIT],[0,"<E>"],[2,true]]) {
        const inserted=copy(damaged,"toSpliced",key,0,0)
        const repaired=edit(edit(inserted,"deleteAt",1),L.repair)
        const ask=(q,take)=>E.ask(repaired,q,E.scan,undefined,take)
        assert.equal(visible(observe(ask,ORDERED,L.lower("includes",1),[cell(1)])),expected)
    }

    const trimmed=edit(copy(array(2,1),"concat",held()),"trimTo",2)
    const sorted=apply(trimmed,"toSorted",[],{host:{order:[1,0]}}).direct
    assert.equal(bound(copy(sorted,"slice",0,1)).has,WAIT)
}

function expanded() {
    // A repeated choice of present leaves survives compaction at every
    // depth. Preserve its width even while the leaf values are undecided.
    const use=F.choice(cell(8),cell(7),j)
    const data=R.join(R.join(R.span(1,bad(e)),R.span(3,use)),R.span(1))
    const compact=copy(node(data),"flat",held(k))
    assert.equal(shape(compact).length,4)
    assert.equal(read(compact,1),WAIT)
    const child=part(array(1,2))
    const a=array(child)
    for (const key of [held(k,F.OK),0,1]) {
        const deleted=copy(edit(a,L.deletion,key),"flat",1)
        assert.equal(read(deleted,1),key===0 ? undefined : key===1 ? 2 : WAIT)
        const assigned=edit(a,L.assignment,key,part(array(3,4)))
        assert.equal(shape(copy(assigned,"flat",1)).length,2)
        const inserted=edit(a,"splice",key,0,part(array(3,4)))
        assert.equal(shape(copy(inserted,"flat",1)).length,4)
        const marker=edit(copy(array(),"concat",bad(e)),"deleteAt",key)
        const admission=key===0 ? true : key===1 ? false : WAIT
        assert.equal(shape(copy(marker,"flat",0),COMPLETE).admission,admission)
        assert.equal(shape(copy(marker,"flat",1),COMPLETE).admission,admission)
    }
    const producer=C.producer()
    const withTicket=items=>part(version(array(...items).frames,undefined,undefined,producer))
    const selected=F.choice(withTicket([1,2]),withTicket([3,4]),k)
    const optional=F.choice(withTicket([1,2]),child,k)
    const required=copy(array(selected),"flat",1)
    const conditional=copy(array(optional),"flat",1)
    assert.equal(required.producer,producer)
    assert.equal(conditional.producer,undefined)
    const joined=copy(array(),"concat",selected)
    const choice=copy(array(),"concat",optional)
    assert.equal(joined.producer,producer)
    assert.equal(choice.producer,undefined)
    C.prove(producer,bad(f))
    assert.deepEqual(exact(C.current(joined)),["F"])
    assert.deepEqual(exact(C.current(required)),["F"])
    assert.equal(shape(C.current(conditional)).length,2)
}

function selectedEnds() {
    const original=array(1,2),loss=edit(array(3),"splice",bad(e),0,8)
    const result=(x,y)=>{
        const b=copy(original,"concat",x,part(original))
        const t=edit(b,"trimTo",y)
        return copy(copy(t,"concat",0,part(b)),"slice",-2)
    }
    const reader=project(result(held(),held(j)),PREFIX),sent=[]
    const first=pull(reader,sent,2),second=pull(reader,sent,2)
    assert.deepEqual([first.value().value,second.value().value],[1,2])
    for (const width of [held(j),0,1,5,bad(f)]) {
        const last=result(part(loss),width)
        assert.deepEqual(contents(last),[1,2])
        assert.equal(shape(last,PREFIX).count,2)
        const cursor=project(last,PREFIX)
        assert.deepEqual(sent.map(b=>cursor.inspect(b).value().value),[1,2])
        assert.equal(pull(cursor,sent,2),null)
    }
    // A moving loss can still reach a wider selection.
    const waiting=copy(edit(loss,"trimTo",held()),"concat",part(loss),1,2)
    assert.notEqual(shape(copy(waiting,"slice",-3),COMPLETE).admission,true)
}

function repeated() {
    const filled=apply(array(0,0,0,0),"fill",[7],{token:1}).next
    const middle=copy(edit(filled,"reverse"),"slice",1,3)
    const twice=copy(middle,"concat",part(middle))
    const view=key=>project(edit(twice,"splice",key,0,{...cell(9),token:2}),ORDERED)
    const sent=[]
    view(held()).offer(0,5,[],hit=>sent.push(hit.binding))
    assert.equal(sent.length,4)
    for (const key of [0,1,3,4,bad(e)]) {
        const ready=view(key)
        const ranks=sent.map(receipt=>ready.inspect(receipt).rank)
        assert.deepEqual(ranks,[0,1,2,3].map(i=>i+Number(typeof key==="number" && i>=key)))
    }
    const large=apply(node(R.span(1e9,HOLE)),"fill",[7],{token:1}).next
    const end=copy(copy(large,"toReversed"),"slice",2,4)
    assert.equal(slot(end,0).cell.coordinate,1e9-3)
    assert.equal(slot(end,1).cell.coordinate,1e9-4)
}

function choices() {
    const v=copy(edit(array(),"resize",bad(e)),"slice",0,held())
    assert.equal(v.frames.length,2)
    for (const base of [v,version(v.frames.toReversed(),v.selector)]) {
        const a=edit(base,"push",9)
        const both=copy(a,"concat",part(a))
        assert.equal(shape(both).length,2)
        assert.equal(read(both,1),9)
        assert.equal(shape(both,COMPLETE).admission,WAIT)
        const {direct,next}=apply(base,"splice",[0,bad(g)])
        assert.equal(F.options(direct.root),F.OK|F.ORDINARY)
        assert.equal(read(direct,0),WAIT)
        assert.equal(shape(next).length,0)
    }
    const deleted=edit(copy(array(),"concat",bad(e)),"deleteAt",held())
    assert.equal(shape(deleted,COMPLETE).admission,WAIT)
    assert.deepEqual(names(shape(deleted,COMPLETE).blockers),["K"])
    assert.equal(project(deleted,COMPLETE),WAIT)
    const first=key=>edit(array(F.flag(HOLE,bad(f))),L.deletion,key)
    const flagged=first(held(k,F.OK))
    assert.equal(slot(flagged,0).cell.present,false)
    const remove=apply(flagged,L.deletion,[0])
    assert.equal(remove.write.changed,WAIT)
    // A point delete clears the flag. Only a read-only name could
    // have left a rejection, which no later point delete repairs.
    assert.equal(bound(remove.next).has,WAIT)
    assert.equal(shape(remove.next,COMPLETE).admission,true)
    for (const key of [held(k,F.OK,F.NUMBER),0,"length","push"])
        assert.equal(bound(edit(first(key),L.deletion,0)).has,typeof key==="string")
    for (const failed of [bad(e),F.expected(bad(e),F.NUMBER)]) {
        const step=apply(flagged,"deleteAt",[failed])
        assert.equal(step.write.changed,WAIT)
        assert.equal(bound(step.next).has,WAIT)
        assert.equal(F.options(step.direct.root),F.OK|F.options(failed))
    }
    const once=edit(array(7),L.deletion,held())
    const twice=apply(once,L.deletion,[0])
    assert.equal(twice.write.changed,WAIT)
    assert.equal(slot(twice.next,0).cell.present,false)
    const sorted=apply(edit(array(HOLE,7),L.deletion,held()),"sort")
    assert.equal(sorted.write.changed,WAIT)
    assert.equal(read(sorted.next,0),WAIT)
    const marked=copy(array(1,2),"slice",0,bad(e))
    const one=edit(marked,L.assignment,held(),9)
    assert.equal(shape(one,COMPLETE).admission,false)
    assert(project(one,COMPLETE).refused)
}

function openWidth() {
    const optional=copy(array(3),"slice",0,held(k,F.OK))
    for (const control of [bad(e),F.expected(bad(e),F.NUMBER),held(j),1]) {
        for (const [name,...args] of [["fill",9,1,control],["fillCount",9,control,0],
            ["copyWithin",control,1],["copyWithinCount",0,control,1]]) {
            const step=apply(optional,name,args)
            assert.equal(step.next,optional,name)
            assert.equal(step.direct,optional,name)
            assert.equal(step.write.changed,false,name)
        }
    }
    // Both endpoints can miss. At width 1 the fill touches index 0,
    // at width 2 the copy moves the second item to the first.
    const input=copy(array(1,2,3),"slice",0,held(k,F.OK))
    for (const [op,...args] of [["fill",9,-1,1],["copyWithin",-2,1]]) {
        assert.equal(apply(input,op,args).write.changed,WAIT)
        const effects=[0,1,2,3].map(n=>apply(copy(array(1,2,3),"slice",0,n),op,args).write.changed)
        assert.deepEqual(effects,[false,op==="fill",op!=="fill",false])
    }
    // A structural marker in a known head cannot disappear just because
    // an uncertain overwrite hides the membership proof for that head.
    const a=edit(array(F.marker(e,F.LOST)),"growBy",held(k,F.OK))
    for (const [op,...args] of [["fill",9,held(j)],["copyWithin",1,0],[L.assignment,held(j),9]]) {
        const updated=edit(a,op,...args)
        assert.notEqual(shape(updated,COMPLETE).admission,true)
        assert.notEqual(bound(updated).has,false)
    }
    assert.equal(shape(edit(a,"fill",9),COMPLETE).admission,true)
}

function controls() {
    const a=array(1)
    assert.equal(bound(edit(a,"fill",7,bad(f),held())).has,WAIT)
    assert.equal(bound(edit(a,"fill",7,bad(f),0)).has,false)
    assert.equal(bound(edit(a,"fill",7,bad(f),1)).has,true)
    const typed=held(k,F.OK|F.SKIP,F.NUMBER)
    const filled=edit(a,"fill",7,typed)
    assert.equal(shape(filled,ORDERED).count,WAIT)
    assert.equal(bound(filled).has,WAIT)
    assert.equal(read(copy(a,"slice",bad(f),typed),5),WAIT)
    const mixed=F.choice(F.expected(bad(e),F.NUMBER),bad(e),k)
    assert.equal(mixed.blockers,undefined)
    for (const [op,...args] of [["fill",7,mixed],["setAt",mixed,9],["deleteAt",mixed],["trimTo",mixed]]) {
        const {next,direct,write}=apply(a,op,args)
        assert.equal(read(next,0),WAIT,op)
        assert.equal(write.changed,true,op)
        assert.deepEqual(exact(next),["E"],op)
        assert.deepEqual(exact(direct),["E"],op)
    }
    for (const [op,...args] of [["slice",0,1],["copyWithin",0,0,1],["fill",7,0,1],["flat",0],
        ["reverse"],["toReversed"],["trimBy",0],["deleteAt",1],["with",0,9]]) {
        const expected=apply(a,op,args)
        const more=apply(a,op,[...args,F.expected(bad(e),F.NUMBER)])
        assert.deepEqual(contents(more.direct),contents(expected.direct),op)
        assert.deepEqual(more.write,expected.write,op)
        const {output}=E.issue(L.lower(op,args.length+1),E.snapshot(a),[...args.map(cell),held()])
        assert.equal(output.issued.inputs.length,args.length)
    }
}

function signedCuts() {
    const anchors=[-Infinity,-10,-6,-4,-3,-2,-1,-0,0,1,2,3,4,6,10,Infinity]
    const base=n=>array(...Array(n).fill(3))
    let checks=0
    for (let lo=0;lo<=6;lo++) for (let hi=lo;hi<=8;hi++) {
        const suffix=copy(base(hi-lo),"slice",0,held(k,F.OK))
        const input=copy(base(lo),"concat",part(suffix))
        for (const op of ["slice","sliceCount"]) for (const a of anchors) for (const b of anchors) {
            const lengths=Array.from({length:hi-lo+1},(_,i)=>{
                const data=Array(lo+i)
                return op==="slice" ? data.slice(a,b).length :
                    data.slice(a).slice(0,Math.max(b,0)).length
            })
            const actual=shape(copy(input,op,a,b))
            assert.equal(actual.lo,Math.min(...lengths))
            assert.equal(actual.hi,Math.max(...lengths))
            checks++
        }
    }
    return checks
}

function dependencies() {
    const a=array(1),start=held(k),typed=held(j,F.OK|F.SKIP,F.NUMBER)
    const prefix=copy(a,"slice",0,start)
    const veto=F.expected(bad(f),F.NUMBER)
    assert.equal(bound(copy(prefix,"slice",veto)).has,WAIT)
    assert.equal(shape(copy(copy(a,"slice",0,0),"slice",veto)).length,0)
    assert.equal(bound(edit(copy(a,"with",typed,bad(e)),"resize",0)).has,WAIT)
    const removed=apply(a,"splice",[typed,1]).direct
    assert.equal(apply(removed,"push",[9]).write.changed,WAIT)
    for (const failure of [bad(f),veto]) {
        assert.equal(bound(apply(prefix,"trimBy",[failure]).direct).has,WAIT)
        assert.equal(bound(copy(array(start),"flat",failure)).has,WAIT)
    }
    let resized=prefix
    for (let i=0;i<2;i++) {
        resized=edit(resized,"resize",1)
        assert.equal(shape(resized).length,1)
        assert.equal(shape(resized,COMPLETE).admission,WAIT)
        assert.equal(pull(project(resized,PREFIX)),WAIT)
    }
    const inserted=edit(prefix,"splice",held(j),0,9)
    assert.equal(shape(inserted,ORDERED).count,WAIT)
    assert.equal(shape(edit(inserted,L.repair)).length,WAIT)
    assert.equal(shape(copy(edit(a,"splice",start,bad(f)),"slice",1,-1)).length,0)
    const maybe=edit(array(1,2),"splice",0,start)
    assert.equal(bound(edit(maybe,L.assignment,0,bad(e))).has,true)
    assert.equal(shape(copy(edit(array(1,2),L.assignment,start,6),"flat",1)).length,2)
    assert.equal(apply(copy(array(1,2),"slice",0,start),"sort").write.changed,WAIT)

    const gap=edit(a,"splice",bad(e),0,8)
    const short=edit(edit(gap,"splice",start,1),"pop")
    assert.deepEqual(exact(short),["E"])
    assert.equal(shape(short,ORDERED).count,1)
    const reverse=edit(edit(gap,"growTo",start),"reverse")
    assert.equal(bound(edit(reverse,"resize",1)).has,WAIT)
    const empty=edit(array(),"resize",bad(e))
    assert.equal(bound(copy(edit(empty,"splice",start,0,9),"slice",1)).has,WAIT)
    const deleted=edit(copy(array(),"concat",bad(e)),L.deletion,start)
    assert.equal(project(copy(deleted,"slice",bad(f)),COMPLETE).evidence(),WAIT)
    const reading=pull(project(edit(copy(a,"concat",bad(e),9),L.deletion,start),PREFIX))
    assert.equal(reading.loop.revindex0,WAIT)
    assert.equal(reading.source.revindex0,2)
}

function growth() {
    const base=node(R.span(2,cell(1)),S.loss(undefined,2,e))
    for (const method of ["growTo","growBy","concat"]) {
        const grown=(width)=>{
            const extra=width-2
            const input=width===WAIT ? held() : method==="concat" ? part(node(R.span(extra,HOLE))) :
                method==="growBy" ? extra : width
            const result=apply(base,method,[input])
            return edit(method==="concat" ? result.direct : result.next,L.repair)
        }
        const open=project(grown(WAIT),ORDERED)
        const sent=[]
        open.offer(0,Infinity,[],item=>sent.push(item.binding))
        assert.equal(sent.length,2)
        for (const width of [LIMIT-1,LIMIT]) {
            const decided=grown(width),reader=project(decided,ORDERED)
            assert.equal(reader.count,width===LIMIT ? LIMIT+1 : LIMIT)
            for (const binding of sent) assert.equal(reader.inspect(binding).value().value,1)
            assert.equal(read(decided,-1),width===LIMIT ? undefined : "<E>")
            assert.equal(shape(decided,COMPLETE).admission,width!==LIMIT)
        }
    }
}

function guarded() {
    const base=array(2,1)
    const sorted=edit(base,"sort",held())
    for (const v of [sorted,copy(base,"toSorted",held()),edit(sorted,L.repair)]) {
        assert.equal(shape(v).pending,k)
        assert.equal(read(v,0),WAIT)
        assert.equal(bound(v).has,WAIT)
        for (const after of [edit(v,"pop"),edit(v,"shift"),edit(v,"resize",1),edit(v,"fill",0,1),
            edit(v,L.assignment,1,0),edit(v,"splice",0,1)]) {
            const ask=(q,take)=>E.ask(after,q,E.scan,undefined,take)
            for (const needle of [1,2])
                assert.equal(visible(observe(ask,ORDERED,L.lower("includes",1),[cell(needle)])),WAIT)
        }
    }
    const b=copy(array(HOLE,2,1),"toSorted",held())
    assert.equal(apply(b,L.deletion,[0]).write.changed,WAIT)
    assert.equal(bound(edit(edit(b,"sort",bad(e)),L.repair)).has,WAIT)
    // An unsettled order has one outstanding decision, irrespective of
    // how many later sort/repair pairs have already been issued.
    let chain=base
    for (let i=0;i<10000;i++) {
        chain=edit(edit(chain,"sort",held()),L.repair)
        assert(chain.frames.length<=1)
        assert.equal(shape(chain).pending,k)
    }
    const changed=apply(sorted,"push",[3])
    assert.equal(changed.write.changed,WAIT)
    assert.equal(apply(sorted,"pop").item.blockers,k)
    assert.equal(apply(sorted,"sort").action.kind,CONDITIONAL)
    assert.equal(edit(changed.direct,L.repair).root,changed.direct.root)
    const recovered=edit(changed.next,L.repair)
    assert.equal(read(recovered,2),WAIT)
    assert.equal(shape(recovered).pending,k)
    assert.deepEqual(contents(edit(edit(edit(base,"sort",bad(e)),"push",3),L.repair)),[2,1])
    const success=apply(base,"sort",[],{host:{order:[1,0]}}).next
    assert.deepEqual(contents(edit(edit(success,"push",3),L.repair)),[1,2,3])
    for (const [result,x] of [[success,1],[edit(base,"sort",bad(e)),2],
        [apply(base,"sort",[],{host:{order:[0,1]}}).next,2]]) {
        const repaired=edit(result,L.repair)
        assert.deepEqual(contents(edit(repaired,"pop")),[x])
        assert.deepEqual(contents(edit(repaired,"shift")),[3-x])
    }

    // The local decision and the operand producer are selected only
    // when the earlier access succeeds. The parent cannot grant repair
    // authority on a failed copying result.
    const child=C.producer(),operand=part({...array(4),producer:child})
    const open=copy(base,"slice",0,held(k,F.OK|F.SKIP,F.NUMBER))
    const joined=copy(open,"concat",operand,held(j))
    assert(joined.local)
    assert.deepEqual(joined.inputs,[child])
    assert.equal(C.adopt(joined),joined)
    C.prove(child,bad(g))
    assert.equal(C.current(joined,true).root,open.root)

    const reverse=edit(edit(array(bad(e),HOLE),L.deletion,held()),"reverse")
    assert.equal(read(reverse,0),undefined)
    assert.equal(bound(copy(reverse,"slice",0,1)).has,false)
    const tail=copy(array(3),"slice",0,held())
    const head=copy(copy(base,"concat",part(tail)),"slice",bad(e),1)
    assert.equal(bound(head).has,true)
    assert.equal(shape(head,COMPLETE).admission,false)
    const gap=edit(tail,"growTo",bad(f))
    const veto=F.expected(bad(e),F.NUMBER)
    assert.deepEqual(exact(copy(gap,"slice",0,veto)),["E"])
    assert.equal(read(copy(tail,"slice",0,veto),0),WAIT)
}

function capacity() {
    // The only element can expand to more than one full Array. With
    // depth 1 it can only contribute the positions of a single Array.
    const one=array(held())
    for (const depth of [held(j),1,2]) {
        const single=copy(one,"flat",depth)
        assert.equal(!!single.local,depth!==1)
        const pair=copy(array(1,held()),"flat",depth)
        assert(pair.local)
        assert.equal(shape(pair,undefined,LIMIT+1).enough,false)
        assert.equal(shape(pair,undefined,LIMIT).enough,WAIT)
    }
    const large=part(node(R.span(LIMIT,cell(1))))
    const nested=array(part(array(large,2)))
    assert.equal(shape(copy(nested,"flat",1)).length,2)
    assert.deepEqual(exact(apply(nested,"flat",[2],{capacity:e}).direct),["E"])
    const guard=C.producer()
    const growing=apply(array(1,2,3),"growBy",[held()],{producer:guard,capacity:e}).next
    for (const arg of [held(j),bad(f)]) {
        // A failed control can still preserve the incoming width. A
        // subsequent removal cannot discharge the earlier producer.
        const resized=edit(growing,"resize",arg)
        assert.equal(shape(resized).hi,shape(growing).hi)
        const after=edit(resized,"pop")
        assert.equal(shape(after).hi,LIMIT-1)
        assert.equal(after.producer,guard)
        assert.equal(shape(copy(growing,"slice",0,arg)).hi,shape(growing).hi)
    }
    // Every successful predecessor at the native ceiling is exactly M.
    // A later contraction cannot lose the original capacity dependency.
    const candidateFull=apply(node(R.span(LIMIT,HOLE)),"concat",[held()],{producer:guard,capacity:e}).direct
    for (const [name,args,removed] of [["pop",[],1],["shift",[],1],["trimBy",[2],2],["slice",[0,-2],2]]) {
        const change=apply(candidateFull,name,args)
        const result=change.next ?? change.direct
        assert.equal(shape(result).length,LIMIT-removed,name)
        assert.equal(result.producer,guard,name)
    }
    // Repeated direct operands and nested expansion share the same
    // success dependency. One input can be forwarded without a new ticket.
    for (const count of [1,2,3]) {
        const tickets=Array.from({length:count},()=>C.producer())
        const parts=tickets.flatMap(producer=>Array(2).fill(part({...array(1),producer})))
        for (const v of [copy(array(),"concat",...parts),copy(array(...parts),"flat",1)]) {
            assert.equal(v.producer,count===1 ? tickets[0] : undefined)
            assert.deepEqual(v.inputs,count===1 ? undefined : tickets)
        }
    }
    const full=node(R.span(LIMIT,HOLE))
    for (const first of [true,false]) for (const options of [F.OK,F.OK|F.ORDINARY]) {
        const capture=E.issue(L.lower("splice",3),E.snapshot(full),
            [cell(LIMIT-1),held(k,options),cell(9)],{capacity:e})
        const take=port=>C.adopt(E.read(port).value)
        const [x,y]=first ? [take(capture.output),take(capture.result)] :
            [take(capture.result),take(capture.output)]
        const batch=first ? y : x
        assert(x.producer)
        assert.equal(x.producer,y.producer)
        const saved=copy(batch,"slice",0,0)
        if (options===F.OK) assert.equal(shape(saved).length,0)
        else assert.equal(read(saved,0),WAIT)
        C.prove(x.producer,bad(e))
        assert.deepEqual(exact(C.current(saved)),["E"])
    }
    const forced=apply(full,"splice",[LIMIT-1,held(),9,10],{capacity:e})
    assert.equal(bound(forced.next).has,true)
    assert.equal(exact(forced.next),WAIT)
    assert.deepEqual(names(forced.next.root.blockers),["K"])
    const candidate=copy(full,"concat",part(copy(array(1),"slice",0,held(k,F.OK))))
    for (const [result,count] of [[candidate,LIMIT],[edit(candidate,L.assignment,"push",1),LIMIT+1]]) {
        const facts=shape(result,ORDERED)
        assert.equal(facts.length,LIMIT)
        assert.equal(facts.hi,LIMIT+1)
        assert.equal(facts.count,count)
        let first
        project(result,ORDERED).offer(0,1,[],x=>{first=x})
        assert.equal(first.loop.length,count)
        assert.equal(first.source.length,LIMIT)
        assert.equal(first.source.revindex,LIMIT)
    }
    const dependency=C.producer()
    const pending=version(array(8).frames,j,held(j),dependency)
    const child=C.adopt(copy(array(),"concat",part(pending)))
    C.prove(dependency,bad(g))
    assert.deepEqual(exact(C.current(child)),["G"])
}

overwrite()
moving()
sparse()
structural()
positions()
expanded()
selectedEnds()
repeated()
choices()
controls()
openWidth()
dependencies()
growth()
guarded()
capacity()
console.log(JSON.stringify({signedCuts:signedCuts(),tested:["overwrite","moving","sparse","structural",
    "positions","expanded","selectedEnds","repeated","choices","controls","openWidth","dependencies","growth","guarded","capacity"]}))
