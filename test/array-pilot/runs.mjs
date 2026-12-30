import assert from "node:assert/strict"
import * as G from "../../src/array/gap-runs.js"

export function runTrial() {
    let seed = 97231
    const draw = n => (seed = (Math.imul(seed,1664525) + 1013904223) >>> 0) % n
    let tree = G.run(1,0), data = [0], checks = 0
    for (let i=0; i<10000; i++) {
        const lo = draw(data.length), hi = lo + 1 + draw(data.length-lo)
        const value = draw(40)
        switch (data.length > 300 ? 0 : draw(7)) {
        case 0:
            tree = G.portion(tree,lo,hi)
            data = data.slice(lo,hi)
            break
        case 1:
            tree = G.reflect(tree)
            data.reverse()
            break
        case 2:
            tree = G.residual(tree,value)
            data = data.map(d => Math.min(d,value))
            break
        default: {
            const n = 1+draw(20)
            tree = G.concat(G.portion(tree,0,lo),G.concat(G.run(n,value),G.portion(tree,lo,data.length)))
            data.splice(lo,0,...Array(n).fill(value))
        }
        }
        assert.equal(tree.length,data.length)
        const gap = draw(tree.length+1)
        const limit = draw(45)
        const decreases = (values,m) => {
            const groups = []
            for (const [j,x] of values.entries()) if (x < m) {
                groups.push({gap:j,low:x,high:m})
                m = x
            }
            return groups
        }
        const expected = decreases(data,limit)
        assert.equal(G.drops(tree,limit),expected.length)
        assert.equal(G.drops(tree,limit,true),decreases(data.toReversed(),limit).length)
        assert.equal(G.before(tree,limit,gap),expected.filter(g => g.gap < gap).length)
        assert.equal(G.minimum(tree,0,gap),Math.min(...data.slice(0,gap)))
        assert.equal(G.minimum(tree,gap,tree.length),Math.min(...data.slice(gap)))
        for (let j=0;j<expected.length;j++) assert.deepEqual(G.groupAt(tree,limit,j),expected[j])
        checks += 5 + expected.length
    }
    return { seed:97231, checks }
}
if (import.meta.main) console.log(JSON.stringify(runTrial()))
