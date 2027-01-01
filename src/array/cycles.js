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

// A descent already made before finding a cycle is subtracted in
// binary. For large finite Numbers even d-1 can round back to d.
export function substitute(root,depth,skipped,build,step,work) {
    let powers=new Map(),word=build([{target:root,count:1}])
    if (depth>skipped) {
        const seen=new Set([root])
        for (const node of seen) {
            for (const {target} of node.rule) if (target.rule) seen.add(target)
            powers.set(node,build(node.rule))
        }
    }
    for (let d=depth;d>skipped;d=Math.floor(d/2)) {
        if (work) work.bits++
        if (d%2!==skipped%2) word=step(word,powers)
        skipped=Math.ceil((skipped-d%2)/2)
        if (Math.floor(d/2)<=skipped) break
        const next=new Map()
        for (const [source,row] of powers) next.set(source,step(row,powers))
        powers=next
    }
    return word
}

export function counts(root,depth,cap,work,skipped=0) {
    function build(entries,row=new Map(),copies=1) {
        for (const {target,count,interior} of entries) {
            add(row,target,count*copies,cap)
            // Interior seams survive even when their unit emits nothing.
            if (interior) add(row,interior,copies,cap)
        }
        return row
    }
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
    const word=substitute(root,depth,skipped,build,step,work)
    const output=new Map()
    for (const [symbol,n] of word) {
        if (symbol.boundary) build(symbol.boundary,output,n)
        else add(output,symbol,n,cap)
    }
    return output
}
