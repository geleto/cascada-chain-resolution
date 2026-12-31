// Exercise compact constructions through issued operations, including
// the maps that turn sparse input offsets into emitted prefix lengths.
import assert from "node:assert/strict"
import * as R from "../../src/array/rope.js"
import * as S from "../../src/array/scatter.js"
import * as E from "../../src/array/evaluate.js"
import * as D from "../../src/array/describe.js"
import * as L from "../../src/array/lower.js"
import {array,node,part,cell,e,f,g,held,bad,WAIT,read,shape,exact,slot,names,ORDERED,PREFIX,COMPLETE,HOLE} from "./fixture.mjs"

const apply=(link,method,...values)=>E.issue(typeof method==="string" ? L.lower(method,values.length) : method,
    link,values.map(cell),{capacity:g,cycle:f}).output
const expand=(input,d=1)=>apply(input,"flat",d)
const version=link=>E.read(link).value
const at=(result,i)=>names(S.summarize(result.frames[0].gaps,i,i,true))

function strides(n) {
    const value=part(array(7,8))
    const data=R.span(n,value)
    for (const [first,last] of [[3,3],[2,n-1],[0,n]]) {
        const input=E.literal(data,ORDERED,S.loss(undefined,n,e,first,last))
        const flat=expand(input)
        assert.equal(E.evaluate(flat,{kind:D.SHAPE,policy:ORDERED}).count,2*n+1)
        const out=version(flat)
        assert.equal(shape(out,PREFIX).count,2*first+1)
        assert.equal(read(out,-1),8)
        for (const i of [0,2,3,4,n/2,n-1,n]) {
            assert.deepEqual(at(out,2*i),i>=first && i<=last ? ["E"] : [])
            if (i<n) assert.deepEqual(at(out,2*i+1),[])
        }
        const rev=version(apply(flat,"toReversed"))
        assert.equal(shape(rev,PREFIX).count,2*(n-last)+1)
        assert.deepEqual(at(rev,2*(n-last)),["E"])
        assert.deepEqual(at(rev,2*(n-last)+1),[])
        const miss=version(apply(flat,"slice",2*first+1,2*first+2))
        assert.deepEqual(exact(miss),[])
        const fixed=version(apply(flat,L.repair))
        assert.equal(shape(fixed,COMPLETE).count,2*n+1)
        assert.equal(read(fixed,-1),"<E>")
    }
    // A skipped interval meets a widening one, including tied singleton
    // and many-position supports. The latter must keep its later images.
    const input=R.join(R.span(3,HOLE),data)
    for (const [first,last] of [[1,1],[1,n+3]]) {
        const loss=S.loss(S.loss(undefined,n+3,e,first,last),n+3,f,4,4)
        const out=version(expand(E.literal(input,ORDERED,loss)))
        assert.deepEqual(at(out,0),["E"])
        assert.deepEqual(at(out,1),[])
        assert.deepEqual(at(out,2),last===1 ? ["F"] : ["E","F"])
        assert.deepEqual(at(out,4),last===1 ? [] : ["E"])
    }
    // The second map sees a reversed, already sparse history. A real
    // gap survives at every fourth cut, including the final one.
    const same=part(array(1,1))
    const pair=part(node(R.span(2,same)))
    const source=E.literal(R.span(n,pair),ORDERED,S.loss(undefined,n,e))
    const twice=version(expand(apply(expand(source),"toReversed")))
    assert.equal(shape(twice).length,4*n)
    for (const i of [0,1,2,3,4,4*n-1,4*n]) assert.deepEqual(at(twice,i),i%4 ? [] : ["E"])
    return n
}
function patterns(n) {
    // All singleton starts coalesce into an offset history after an
    // unknown left cut. Preserve those offsets when stretching it.
    const all=S.expand(Array(2).fill({length:1,set:S.loss(undefined,1,e,0,0)}),2)
    let set=all, length=2
    for (let i=0;i<n;i++) {
        set=S.expand([{length,set},{length,set}],length*2)
        length*=2
    }
    const input=R.span(length,part(array(4,5)))
    const prefix=S.spreadLeft(set,length,length)
    const flat=version(expand(E.literal(input,ORDERED,S.reflect(prefix,length))))
    for (const i of [1,2,3,length-1,length]) {
        assert.deepEqual(at(flat,2*i),["E"])
        assert.deepEqual(at(flat,2*i-1),[])
    }
    const added=S.loss(flat.frames[0].gaps,2*length,f)
    assert.deepEqual(names(S.summarize(added,1,1,true)),["F"])
    assert.deepEqual(names(S.summarize(added,2,2,true)),["E","F"])
    return length
}

// The full source width can exceed the number of remaining output
// gaps. No insertion or contraction may enumerate the repeated pattern.
function translated() {
    let n=1,set=S.loss(undefined,1,e,0,0)
    for (let i=0;i<29;i++) {
        set=S.expand([{length:n,set},{length:n,set}],n*2)
        n*=2
    }
    const body=node(R.span(n,cell("X")),S.loss(set,n,e,n,n))
    const head=apply(E.snapshot(array(0,1)),"slice",0,held())
    const joined=apply(head,"concat",part(body))
    const filled=apply(apply(joined,"growTo",n+2),"fill","X")
    const inserted=apply(filled,"splice",n/2,0,"A","B")
    const smaller=apply(apply(apply(inserted,"pop"),"shift"),"trimTo",n/2)
    const reversed=apply(smaller,"reverse")
    for (const [result,width] of [[filled,n+2],[inserted,n+4],[smaller,n/2],[reversed,n/2]]) {
        const current=version(result)
        assert.equal(shape(current,ORDERED).count,width+1)
        assert.deepEqual(exact(current),["E"])
        assert.equal(shape(version(apply(result,L.repair))).length,width+1)
    }
    assert.deepEqual(exact(version(apply(inserted,"slice",n/2,n/2+2))),[])
    return n
}

function pending() {
    const input=E.literal(R.span(1,cell(1)))
    const middle=apply(input,"concat",held(),part(array(9)))
    for (const d of [0,1,2]) {
        const out=version(expand(middle,d))
        assert.equal(shape(out).lo,2)
        assert.equal(read(out,0),1)
        assert.equal(read(out,-1),9)
        assert.equal(shape(out,COMPLETE).admission,WAIT)
    }
    for (const start of [held(),bad(e),0]) {
        const v=version(apply(E.literal(array(7,8).frames[0].data),"splice",start,0,9))
        const wrapper=R.span(1,part(array(part(v))))
        const result=version(expand(E.literal(wrapper),2))
        assert.equal(shape(result,ORDERED).count,3)
        assert.equal(shape(result).length,start.blockers ? WAIT : start.origins ? 2 : 3)
        assert.equal(shape(result,COMPLETE).admission,start.blockers ? WAIT : !start.origins)
    }
    const child=array(7,8)
    const v=version(expand(E.literal(R.span(1,part(child)),ORDERED,S.loss(undefined,1,e))))
    assert.deepEqual(exact(v),["E"])
    assert.deepEqual(exact(child),[])
}

function finite() {
    let count=0
    for (const k of [1,2,3,31]) {
        const ring=Array.from({length:k},()=>({}))
        for (let i=0;i<k;i++) Object.assign(ring[i],array(part(ring[(i+1)%k])))
        for (const d of [0,1,k-1,k,k+1,10000,2**54,1e300]) {
            const out=version(expand(E.snapshot(ring[0],ORDERED),d))
            assert.equal(shape(out).length,1)
            assert.equal(slot(out,0).cell.array,ring[(d%k+1)%k])
            count++
        }
    }
    const a={},b={},doubled={},exit={}
    Object.assign(a,array(part(a),part(b)))
    Object.assign(b,array(part(b),bad(e)))
    Object.assign(doubled,array(part(doubled),part(doubled)))
    Object.assign(exit,array(part(exit),part(array())))
    for (const d of [2,3,1024,92680,92681,1e300]) {
        const out=version(expand(E.snapshot(a,ORDERED),d))
        if (d>=92681) assert.equal(out.root.origins,g)
        else {
            assert.equal(shape(out).length,1+(d+1)*(d+2)/2)
            assert.equal(out.frames[0].data.marked,d*(d-1)/2)
            assert.equal(slot(out,0).cell.array,a)
            assert.equal(slot(out,1).cell.array,b)
            assert.equal(slot(out,-1).cell.structural,e)
            assert.equal(slot(out,2).cell.structural,undefined)
        }
        count++
    }
    assert.equal(version(expand(E.snapshot(doubled,ORDERED),1e300)).root.origins,g)
    assert.equal(shape(version(expand(E.snapshot(exit,ORDERED),1e300))).length,2)
    return count+2
}

pending()
console.log(JSON.stringify({strides:[12,10**9].map(strides),patterns:[3,28].map(patterns),translated:translated(),finite:finite()}))
