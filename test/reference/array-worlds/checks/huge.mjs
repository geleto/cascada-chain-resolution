// Invoke in a separate process. Large finite depths ask only for a count,
// upper-limit proof or the exact retained value of a unary cycle.
import assert from 'node:assert/strict'
import { M, literal, view, views, call, edit, read, run, flatWidth, worlds, replay, REQUIRED } from '../index.mjs'
import { F, arr } from './helpers.mjs'

const depths = [0,1,2,53,92680,92681,100000,1000000,2147483646,2147483647,1e300]
const expected = [2,4,7,1486,4294930222,4295022904,5000150002,500001500002]
export function hugeChecks() {
    let count = 0, phases = 0, sparse = 0
    for (const p of views) {
        const a = []
        a.push(a)
        const old = literal(a)
        for (const d of depths) {
            assert.equal(flatWidth(view(old,p),d),1)
            assert.equal(read(call(view(old,p),'flat',d),0),old)
        }
        // Compute the answer on native references before asking for a
        // flattened copy. Never add one to a large floating-point depth.
        const rings = [Array(1),Array(2),Array(3)]
        for (const [i,r] of rings.entries()) r[i] = rings[(i+1)%3]
        const captured = literal(rings)
        const ring = i => read(captured,i)
        const start = view(ring(0),p)
        for (const d of [33,4096,2**54,1e300]) {
            for (const input of [start,call(start,'slice'),edit(start,'push',7)]) {
                const out = call(input,'flat',d)
                assert.equal(out.length,input.length)
                assert.equal(read(out,0),ring((d%3+1)%3))
                if (input.length===2) assert.equal(read(out,1),7)
                sparse++
            }
            const siblings = call(view(captured,p),'flat',d)
            for (let i=0;i<3;i++) assert.equal(read(siblings,i),ring((i+d%3)%3))
            sparse++
        }
        const b = []
        b.push(b,b)
        const double = view(literal(b),p)
        for (const [depth,limit] of [[14,2],[31,M],[1e300,M]]) {
            assert.equal(run(double,'flat',[depth],{limit}).result.error.kind,'ArrayCapacityExceeded')
        }
        for (const leaf of [arr(1),old,arr()]) {
            let dag = leaf
            for (let i=0;i<32;i++) dag = arr(dag,dag)
            for (const depth of [32,Infinity]) {
                const out = call(view(dag,p),'flat',depth)
                if (leaf.length) assert.equal(out.error.kind,'ArrayCapacityExceeded')
                else assert.equal(out.length,0)
            }
        }
        let gaps = edit(arr(),'resize',F)
        for (let i=0;i<14;i++) {
            if (i===4) {
                const result = call(view(gaps,p),'flat',Infinity)
                assert.equal(result.length,0)
                assert.equal(new Set(result.tokens.map(t => t.id)).size,16)
            }
            gaps = arr(gaps,gaps)
        }
        assert.throws(() => call(view(gaps,p),'flat',Infinity),/outside the explicit flat grammar/)
        assert.throws(() => call(double,'flat',14),/outside the explicit flat grammar/)
        // A new outer view enters the original ring on each edge. With
        // the original view those same edges already close a cycle.
        const width=p==='ordered' ? 2 : 4
        assert.equal(call(double,'flat',Infinity).length,width)
        assert.equal(run(double,'flat',[Infinity],{limit:width-1}).result.error.kind,'ArrayCapacityExceeded')
        const raw = []
        raw.push(raw,[])
        const withEmpty = literal(raw)
        for (const d of [33,1e300]) {
            const out = call(view(withEmpty,p),'flat',d)
            assert.equal(out.length,2)
            assert.equal(read(out,0),withEmpty)
            assert.equal(read(out,1),read(withEmpty,1))
        }
        for (const [i,d] of depths.entries()) {
            const rows = worlds({P:[1,F]},({P}) => {
                const A = [], B = []
                A.push(A,B)
                B.push(B,P)
                const x = view(literal(A),p)
                const result = flatWidth(x,d)
                const wanted = expected[i] ?? Number.MAX_SAFE_INTEGER
                if (i < expected.length) assert.equal(result,wanted)
                else assert(result>M)
                const exactWidth = Math.min(M+1,wanted)
                assert.equal(flatWidth(x,d,M+1),exactWidth)
                if (d <= 53) assert.equal(call(x,'flat',d).length,result)
                if (result > M) assert.equal(call(x,'flat',d).error.kind,'ArrayCapacityExceeded')
                count++
                return result
            })
            for (const {answers} of replay(rows,{width:[n => Math.min(M+1,n),'capacity']})) {
                assert.equal(answers.width.timing,REQUIRED)
                phases++
            }
        }
        const r = []
        r.push(1,r)
        assert.equal(flatWidth(view(literal(r),p),1e300,M+1),M+1)
        const made = view(arr(),p)
        const own = call(edit(made,'push',made),'flat',1e300)
        assert.equal(own.length,0)
    }
    return { depths:depths.length, count, phases, sparse }
}

if (import.meta.main) console.log(hugeChecks())
