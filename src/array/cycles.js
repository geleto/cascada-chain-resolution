// Count projection of a finite substitution word. One symbol per
// captured Array, one terminal per classified use. A rule expands a
// child. The boundary retains that same position without classifying
// it. Positive-depth terminals are absorbing. No Array storage imports.
//
// Capping multiplicities is exact for bounded additive observations:
// min(c, a*b) = min(c, min(c,a)*min(c,b)), even when b is zero. A
// transient excess of symbols therefore cannot prove output overflow.
function add(row,key,count,cap) {
    row.set(key,Math.min(cap,(row.get(key) ?? 0)+count))
}

export function counts(root,depth,cap,work) {
    function step(word,rules) {
        const result=new Map()
        for (const [source,n] of word) {
            const row=rules.get(source)
            if (row) {
                for (const [target,k] of row) {
                    if (work) work.products++
                    add(result,target,n*k,cap)
                }
            } else add(result,source,n,cap)
        }
        return result
    }
    let powers=new Map(),word=new Map([[root,1]])
    if (depth) {
        const seen=new Set([root])
        for (const node of seen) {
            const row=new Map()
            for (const {target,count} of node.rule) {
                add(row,target,count,cap)
                if (target.rule) seen.add(target)
            }
            powers.set(node,row)
        }
    }
    for (let d=depth;d>=1;d=Math.floor(d/2)) {
        if (work) work.bits++
        if (d%2) word=step(word,powers)
        if (d<2) break
        const next=new Map()
        for (const [source,row] of powers) next.set(source,step(row,powers))
        powers=next
    }
    const output=new Map()
    for (const [symbol,n] of word) {
        if (symbol.boundary)
            for (const {target,count} of symbol.boundary) add(output,target,n*count,cap)
        else add(output,symbol,n,cap)
    }
    return output
}
