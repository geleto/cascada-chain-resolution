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
            tree = G.prefixes(tree,hi-1,40)
            for (let j=data.length-1, cap=40;j>=0;j--)
                data[j]=cap=Math.min(data[j],cap)
            data.length=hi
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
        for (const [part,t] of [[data,tree],[data.toReversed(),G.reflect(tree)]]) {
            const first=part.findIndex(x=>x<limit)
            assert.equal(t.low<limit,first!==-1)
            if (first!==-1) assert.equal(G.first(t,limit),first)
            checks+=first!==-1 ? 2 : 1
        }
        assert.equal(G.minimum(tree,0,gap),Math.min(...data.slice(0,gap)))
        assert.equal(G.minimum(tree,gap,tree.length),Math.min(...data.slice(gap)))
        checks+=2
    }
    return { seed:97231, checks }
}
if (import.meta.main) console.log(JSON.stringify(runTrial()))
