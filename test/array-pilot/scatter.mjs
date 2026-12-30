import assert from "node:assert/strict"
import * as S from "../../src/array/scatter.js"
import { contribution, visitEvidence } from "../../src/array/evidence.js"
import { counted, selection } from "../../src/array/coordinates.js"
import * as L from "../reference/array-worlds/index.mjs"

const E = contribution(1,"E"), F = contribution(2,"F"), G = contribution(3,"G")
const range = n => Array.from({length:n},(_,i) => i)
export function members(group) {
    const xs = []
    visitEvidence(group,x => xs.push(x))
    return xs.sort()
}
const unique = xs => [...new Set(xs)].sort()
const u = S.loss(undefined,0,E), v = S.loss(undefined,0,F)
const part = (length,set) => ({length,set})

function check(set,n,tokens) {
    const expected = L.firstGroups(tokens), view = S.order(set,n)
    assert.equal(view.count(),expected.length)
    for (let g=0;g<=n;g++) {
        assert.equal(view.count(g),expected.filter(x => x.gap<g).length)
        assert.deepEqual(members(S.summarize(set,g,g,true)),unique(tokens.filter(t => t.gap===g).flatMap(t => t.causes)))
    }
    let j=0
    for (let r=0;r<n+expected.length;r++) {
        assert.equal(view.ordinal(r),j)
        const read = view.item(r,Infinity,true)
        if (expected[j]?.gap===r-j) {
            assert.equal(read.ordinal,j)
            assert.equal(read.report.gap,r-j)
            assert.deepEqual(members(read.report.refs),unique(expected[j].causes))
            j++
        } else {
            assert.equal(read.index,r-j)
            assert.equal(read.end,expected[j]?.gap ?? n)
        }
    }
}

function anchored(n,mask) {
    const kept = range(n+1).filter(j => mask & 2**j)
    if (!kept.length) return
    let width = kept.length-1, set = S.loss(undefined,width,E)
    for (let gap=0;gap<=n;gap++) if (!kept.includes(gap)) set=S.move(set,width++,gap,1)
    return set
}

export function geometry(maximum=5) {
    let success=0, compression=0, repairs=0
    for (let n=0;n<=maximum;n++) {
        const cells=range(n)
        for (let mask=0;mask<2**(n+1);mask++) {
            const before=anchored(n,mask)
            const tokens=L.occurrence(0,"E",...range(n+1).filter(g => mask & 2**g))
            check(before,n,tokens)
            const starts = [-Infinity,...range(2*n+3).map(i => i-n-1),-0,Infinity]
            for (const start of starts) for (const count of [0,...range(n+2).slice(1),Infinity]) {
                const cut=counted(n,start,count)
                for (const k of [0,1,2]) {
                    const {outside,inside,keep,moved}=L.partition(cells,tokens,L.cuts(n,"splice",[start,count]),range(k))
                    const after=S.replace(before,n,cut,k)
                    check(after,keep.length,outside)
                    check(S.select(before,cut),moved.length,inside)
                    success++
                }
                if (cut.j>cut.i) for (const k of [0,1]) {
                    const result = S.compress(before,n,cut,k)
                    const previous = L.partition(cells,tokens,L.cuts(n,"splice",[start,0]),range(k))
                    const expected = L.contract(previous.keep,previous.outside,cut.i+k,cut.j+k,"marker")
                    check(result,expected.keep.length,expected.outside)
                    compression++
                }
            }
            for (const start of starts) for (const end of starts) {
                const {inside,moved} = L.partition(cells,tokens,L.cuts(n,"slice",[start,end]))
                check(S.select(before,selection(n,start,end)),moved.length,inside)
                success++
            }
            // A new full addition never inherits an older remote cause.
            const newer=S.loss(S.annotate(before,n,F),n,G)
            const members=tokens.map(t => t.gap===n ? {...t,causes:["E","F"]} : t)
                .concat(L.occurrence(1,"G",...range(n+1)))
            check(newer,n,members)
            for (const room of [0,1,2]) {
                const {stored,left}=S.repair(newer,n,n+room)
                const groups=L.firstGroups(members).slice(0,room), used=groups.flatMap(g => g.ids)
                assert.equal(stored,groups.length)
                check(left,n+stored,members.filter(t => !used.includes(t.id)).map(t => ({...t,gap:t.gap+stored})))
                repairs++
            }
        }
    }
    return {success,compression,repairs}
}

export function witnesses() {
    const group = (x,n,i) => members(S.order(x,n).group(i,true)?.refs)
    const at = (x,g) => members(S.summarize(x,g,g,true))
    const split = S.emptySplice(u,2,false,0,F,G)
    assert.deepEqual(at(split,0),["E","F"])
    assert.deepEqual(at(split,1),[])
    assert.deepEqual(at(split,2),["E","F","G"])
    assert.deepEqual(group(split,2,0),["E","F","G"])
    assert.equal(S.order(split,2).count(),1)
    assert.equal(S.select(split,selection(2,1,-1)),undefined)
    const terminal = S.loss(undefined,1,F,1,1)
    const whole = S.loss(terminal,1,E)
    assert.deepEqual(group(whole,1,0),["E"])
    assert.deepEqual(group(whole,1,1),["F"])
    const a = S.loss(undefined,1,E)
    const b = S.expand([part(1,a),part(1,a)],2)
    const c = S.loss(S.expand([part(1),part(0,u),part(1)],2),2,E)
    const clip=counted(2,1,1)
    assert.equal(S.order(S.replace(b,2,clip,0),1).count(),2)
    assert.equal(S.order(S.replace(c,2,clip,0),1).count(),1)
    const x = S.expand([part(0,u),part(1),part(0,v)],1)
    const y = S.loss(x,1,G)
    assert.deepEqual(group(y,1,0),["E","G"])
    assert.deepEqual(group(y,1,1),["F"])
    assert.deepEqual(at(S.select(y,selection(1,-1)),1),["F","G"])
    assert.deepEqual(at(S.replace(y,1,counted(1,0,1),0),0),["F","G"])
    assert.deepEqual(at(S.contract(y,1,0,1),0),["E","F","G"])
    const local=S.annotate(S.loss(S.move(S.move(a,1,0,1),2,3,1),3,G),3,F)
    const placed=S.contract(local,3,2,3)
    assert.deepEqual(group(placed,2,0),["F","G"])
    assert.deepEqual(group(placed,2,1),["E"])
    const triple=S.expand([part(0,u),part(1),part(0,v),part(1),part(0,S.loss(undefined,0,G))],2)
    const first=S.repair(triple,2,3)
    const cut=S.replace(first.left,3,counted(3,0,1),0)
    for (const flip of [false,true]) {
        const {left,projection}=S.repair(flip?S.reflect(cut,2):cut,2,3)
        assert.deepEqual(members(projection.group(0,true).refs),[flip?"G":"F"])
        assert.deepEqual(at(left,flip?2:3),[flip?"F":"G"])
        assert.deepEqual(group(S.select(left,selection(3,flip?2:-1,flip?3:Infinity)),1,0),[flip?"F":"G"])
        assert.equal(S.select(left,selection(3,flip?-1:2,flip?Infinity:3)),undefined)
    }
    for (const middle of [1,2]) {
        const base=S.expand([part(0,u),part(middle),part(0,v),part(3-middle),part(0,u)],3)
        const shifted=S.contract(base,3,0,1)
        assert.equal(S.order(shifted,2).count()+2,3+middle)
    }
    const out = S.flatten(S.expand([part(0,u),part(2),part(0,v)],2),[part(1,S.loss(undefined,1,G,0,0)),part(1)],2)
    assert.deepEqual(group(out,2,0),["E","G"])
    assert.equal(S.select(out,selection(2,1,2)),undefined)
    for (const w of [0,1,2,3,4]) {
        const actual = S.deletion(w,0,2,true,false)
        assert.equal(actual.markers,[0,1,1,3,4][w])
        assert.equal(actual.markers + Number(!w),[1,1,1,3,4][w])
    }
    const r = S.order(u,0,F)
    assert.deepEqual(members(r.group(0,true).refs),["E","F"])
    assert.equal(r.count(),1)
    assert.equal(r.group(1),undefined)
    assert.deepEqual(members(S.repair(u,0,1).projection.group(0,true).refs),["E"])
}

if (import.meta.main) {
    witnesses()
    console.log(JSON.stringify(geometry()))
}
