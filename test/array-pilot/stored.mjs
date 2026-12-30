import assert from "node:assert/strict"
import * as S from "../../src/array/scatter.js"
import * as R from "../../src/array/rope.js"
import { repaired } from "../../src/array/recovery.js"
import { fixed } from "../../src/array/layout.js"
import { contribution } from "../../src/array/evidence.js"
import { members } from "./scatter.mjs"
import { survivors } from "./gc.mjs"
import * as L from "../../src/array/lower.js"
import { array,part,copy,edit,bad,exact,source,shape,read,COMPLETE } from "./fixture.mjs"

function render(cell) {
    return cell.origins ? members(cell.origins) : cell.value
}

export function stored() {
    let checks=0
    for (let n=0;n<=6;n++) for (let mask=0;mask<2**(n+1);mask++) {
        let data=R.span(0),set
        for (let i=0;i<=n;i++) {
            if (mask & 1<<i) set=S.loss(set,n,contribution(i,"E"+i),i,i)
            if (i<n) data=R.join(data,R.span(1,{value:i,present:true}))
        }
        if (mask%3===0) set=S.loss(set,n,contribution(32,"H"))
        if (mask%2===0) set=S.annotate(set,n,n,contribution(33,"F"))
        const causes=[]
        for (let i=0;i<=n;i++) if (mask & 1<<i) causes.push("E"+i)
        if (mask%3===0) causes.push("H")
        if (mask%2===0 && (mask%3===0 || mask & 1<<n)) causes.push("F")
        for (const t of [0,1,2]) {
            const frame=repaired(fixed(data,set),n+t)
            const expected=Array.from({length:n},(_,i)=>i)
            if (t && causes.length) expected.push(causes.sort())
            assert.equal(frame.gaps,t ? undefined : set)
            assert.equal(frame.data.length,expected.length)
            for (const reversed of [false,true]) {
                const tree=reversed ? R.reverse(frame.data) : frame.data
                const list=reversed ? expected.toReversed() : expected
                for (let i=0;i<=list.length;i++) for (let j=i;j<=list.length;j++) {
                    const portion=R.restrict(tree,i,j)
                    const xs=[]
                    R.visitRuns(portion,(cell,k,offset)=>{
                        assert.equal(offset,xs.length)
                        xs.push(...Array(k).fill(render(cell)))
                    })
                    assert.deepEqual(xs,list.slice(i,j),JSON.stringify({n,mask,t,reversed,i,j,list}))
                    for (let s=0;s<j-i;s++) assert.deepEqual(render(R.at(portion,s)),list[i+s])
                    checks++
                }
            }
        }
    }
    return checks
}

function keepOne() {
    const left=contribution(1,"A"),right=contribution(2,"B")
    const data=R.span(1,{value:{},present:true})
    const gaps=S.loss(S.loss(undefined,1,left,0,0),1,right,1,1)
    const repairedData=repaired(fixed(data,gaps)).data
    const refs=[left,right,data.placement.value].map(x=>new WeakRef(x))
    return {refs,kept:R.restrict(repairedData,1,2)}
}

// Each repair appends one ordinary payload. Repeat with independent
// losses on both edges and verify release of all unselected cells.
function history(n,paired) {
    const cause=source(8,"E"), captured={number:7}, start=array(captured)
    const gap=edit(array(),L.lengthWrite,bad(cause))
    let owner=start
    for (let i=0;i<n;i++) {
        const failed=paired ? copy(gap,"concat",part(owner),part(gap)) :
            edit(owner,"splice",bad(cause),0,2)
        owner=edit(failed,L.repair)
    }
    const length=n+1
    const data=owner.frames[0].data
    assert.equal(data.length,length)
    assert.equal(shape(owner,COMPLETE).admission,true)
    assert.deepEqual(exact(owner),["E"])
    assert.equal(read(owner,0),captured)
    assert.equal(read(owner,-1),"<E>")
    assert.equal(read(start,0),captured)
    assert(data.height<=2*Math.ceil(Math.log2(n)))
    let visited=0
    for (const reverse of [false,true]) {
        let next=0
        R.visitRuns(data,(x,width,i)=>{
            assert.equal(i,next)
            const at=reverse ? n : 0
            if (i===at) assert.equal(x.value,captured)
            else assert.equal(x.origins,cause)
            visited++
            next+=width
        },0,reverse)
        assert.equal(next,length)
    }
    const only=copy(owner,"slice",0,1)
    assert.deepEqual(exact(only),[])
    assert.equal(read(only,0),captured)
    const keep=copy(owner,"slice",n,n+1)
    return {n,paired,visited,height:data.height,keep,
        weak:{value:new WeakRef(captured),cause:new WeakRef(cause),data:new WeakRef(data)}}
}

async function deep() {
    const rows=[]
    for (const n of [5000,10000]) for (const paired of [false,true]) {
        const sample=history(n,paired)
        const {height,visited}=sample
        const after=await survivors(sample.weak)
        assert.deepEqual(after,{value:0,cause:1,data:0})
        assert.equal(read(sample.keep,0),"<E>")
        sample.keep=undefined
        const dropped=await survivors(sample.weak)
        assert.deepEqual(dropped,{value:0,cause:0,data:0})
        rows.push({n,paired,height,visited,after,dropped})
    }
    return rows
}

if (import.meta.main) {
    console.log(JSON.stringify({ranges:stored(),deep:await deep()}))
    const sample=keepOne()
    assert.deepEqual(await survivors({left:sample.refs[0],right:sample.refs[1],value:sample.refs[2]}),
        {left:1,right:1,value:0})
    assert.deepEqual(render(R.at(sample.kept,0)),["A","B"])
}
