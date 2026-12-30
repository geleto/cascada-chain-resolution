// Structural work and reachability under D26. This is a standalone
// instrumented realm. Full requested output has its own counter lifetime.
import assert from "node:assert/strict"
import { instrumentRuntime } from "../runtime-transform.js"
import { growingStarts } from "../reference/array-worlds/work-inputs.mjs"
import { survivors } from "./gc.mjs"
import * as L from "../reference/array-worlds/index.mjs"

let work
const reset=()=>work={splits:0,runs:0,branches:0,visits:0,groups:0,endpoints:0,spans:0,
    links:0,tags:0,locals:0,leaves:0,intersections:0,blocks:0,bands:0}
reset()
globalThis.sampleGap = key => {work[key]++}
const tick=(s,key,n=1) => [s,s+"\n    globalThis.sampleGap('"+key+"')",n]
const receipt=instrumentRuntime([
    ["array/gap-runs.js",[
        tick("function run(length, birth) {","runs"),
        tick("function portion(t, lo, hi) {","splits"),
        tick("function branch(a, b) {","branches"),
        tick("while (tree.low < m) {","visits"),
        tick("function minimum(t,lo,hi) {","visits"),
        tick("while (gap > 0 && t.low < m) {","visits"),
        tick("function groupAt(t,m,index) {","groups")
    ]],
    ["array/rope.js",[
        tick("function span(length, placement) {","spans"),
        tick("function branch(left, right) {","spans"),
        tick("const width=node.length","visits")
    ]],
    ["array/container.js",[
        tick("function add(set, n, ref, first = 0, last = n) {","endpoints"),
        tick("function attach(previous, low, high, ref) {","tags"),
        tick("for (let p=local.uses;p && p.upper>low;p=p.next) {","locals"),
        tick("function distinct(layers, lo, hi, cap) {","intersections")
    ]],
    ["array/gap-blocks.js",[
        tick("function block(child,width,copies,at) {","blocks"),
        tick("function bands({at,width,copies},cuts,take) {","bands")
    ]],
    ["array/evidence.js",[tick("function branch(bit, left, right) {","links")]]
])
const S=await import("../../src/array/scatter.js")
const {contribution,visitEvidence}=await import("../../src/array/evidence.js")
const {counted,selection,LIMIT}=await import("../../src/array/coordinates.js")
receipt("Scatter work")
const E=contribution(0,"E"), F=contribution(1,"F"), H=contribution(2,"H")
const u=S.loss(undefined,0,E),v=S.loss(undefined,0,F)
const part=(length,set)=>({length,set})
const ids=n=>Array.from({length:n},(_,i) => i)
function leaves(value) {
    const all=[]
    visitEvidence(value,x => {all.push(x);work.leaves++})
    return all.sort()
}
function check(set,n,tokens) {
    const projection=S.order(set,n), groups=L.firstGroups(tokens)
    assert.equal(projection.count(),groups.length)
    for (let g=0;g<=n;g++) {
        const expected=groups.filter(x=>x.gap<g).length
        assert.equal(projection.count(g),expected)
        for (const cap of [0,1,2]) assert.equal(projection.count(g,cap),Math.min(cap,expected))
        const at=tokens.filter(t=>t.gap===g)
        assert.deepEqual(leaves(S.summarize(set,g,g,true)),[...new Set(at.flatMap(x=>x.causes))].sort())
    }
    let j=0
    projection.visit((index,gap,ref)=>{
        assert.equal(index,j++)
        assert.equal(gap,groups[index].gap)
        assert.deepEqual(leaves(ref),[...new Set(groups[index].causes)].sort())
        assert.deepEqual(leaves(projection.group(index,true).refs),leaves(ref))
    },true)
    assert.equal(j,groups.length)
    for (let r=0;r<n+j;r++) {
        const count=groups.filter((x,i)=>x.gap+i<r).length
        assert.equal(projection.ordinal(r),count)
        const item=projection.item(r,Infinity,true)
        if (groups[count]?.gap===r-count) {
            assert.equal(item.ordinal,count)
            assert.equal(item.report.gap,r-count)
        } else assert.equal(item.index,r-count)
    }
}

function mixedWalk(seed=30811,repeat=false) {
    let s=seed,id=10,states=0
    const draw=n => (s=Math.imul(s,1664525)+1013904223>>>0)%n
    for (let trial=0;trial<40;trial++) {
        let n=draw(5),tokens=[],set
        if (repeat) {
            n=1+draw(3)
            const g=draw(n+1)
            set=S.loss(S.annotate(S.loss(undefined,n,E),g,F),n,H,n,n)
            tokens=L.occurrence(++id,"E",...ids(n+1))
            tokens[g].causes.push("F")
            tokens.push(...L.occurrence(++id,"H",n))
        }
        for (let i=0;i<60;i++) {
            const ref=[E,F,H,contribution(++id,id)][draw(4)]
            const g=draw(n+1),start=draw(2) ? g : g-n, count=draw(4), inserted=draw(3)
            switch (repeat && !i ? 10 : n>12 ? 4 : draw(repeat ? 11 : 10)) {
            case 10: {
                if (!n || !set) continue
                const copies=n<4 ? 4 : 2
                set=S.expand(Array(copies).fill(part(n,set)),n*copies)
                tokens=ids(copies).flatMap(j=>{
                    const names=new Map()
                    return tokens.map(t=>{
                        if (!names.has(t.id)) names.set(t.id,++id)
                        return {...t,gap:t.gap+j*n,id:names.get(t.id)}
                    })
                })
                n*=copies
                break
            }
            case 0:
            case 1:
                set=S.loss(set,n,ref)
                tokens.push(...L.occurrence(++id,ref.source,...ids(n+1)))
                break
            case 2:
                set=S.annotate(set,g,ref)
                tokens=tokens.map(t=>t.gap===g ? {...t,causes:t.causes.concat(ref.source)} : t)
                break
            case 3:
                set=S.reflect(set,n)
                tokens=tokens.map(t=>({...t,gap:n-t.gap}))
                break
            case 4: {
                const end=Math.min(n,draw(6))
                set=S.select(set,selection(n,0,end))
                tokens=tokens.filter(t=>t.gap<end)
                n=end
                break
            }
            case 5: {
                const cut=counted(n,start,count)
                const {keep,outside,moved,inside}=L.partition(ids(n),tokens,L.cuts(n,"splice",[start,count]),ids(inserted))
                check(S.select(set,cut),moved.length,inside)
                set=S.replace(set,n,cut,inserted)
                n=keep.length
                tokens=outside
                break
            }
            case 6: {
                const {stored,left,slots}=S.repair(set,n,n+count)
                const taken=L.firstGroups(tokens).slice(0,count)
                assert.equal(stored,taken.length)
                if (stored) {
                    const all=taken.flatMap(x=>x.causes)
                    assert.deepEqual(leaves(slots.summary()),[...new Set(all)].sort())
                    for (const [j,t] of taken.entries()) {
                        const rank=t.gap+j
                        const refs=[...new Set(t.causes)].sort()
                        assert.deepEqual(leaves(slots.group(j,true).refs),refs)
                        const narrow=S.storedRange(slots,stored,rank,rank+1)
                        assert.deepEqual(leaves(narrow.slots.summary()),refs)
                    }
                }
                const used=new Set(taken.flatMap(x=>x.ids))
                tokens=tokens.filter(t=>!used.has(t.id)).map(t=>({...t,gap:t.gap+stored}))
                n+=stored
                set=left
                break
            }
            case 7: {
                const width=inserted
                const end=draw(width+1)
                const child=S.loss(undefined,width,ref,end,end)
                const before=!!draw(2)
                const parts=[part(n,set),part(width,child)]
                set=S.expand(before ? parts.reverse() : parts,n+width)
                if (before) tokens=tokens.map(t=>({...t,gap:t.gap+width}))
                tokens.push(...L.occurrence(++id,ref.source,(before?0:n)+end))
                n+=width
                break
            }
            case 8: {
                const cut=counted(n,start,count)
                if (cut.i===cut.j) continue
                const a=L.partition(ids(n),tokens,L.cuts(n,"splice",[start,0]),ids(inserted))
                const result=L.contract(a.keep,a.outside,cut.i+inserted,cut.j+inserted,"m")
                set=S.compress(set,n,cut,inserted)
                tokens=result.outside
                n=result.keep.length
                break
            }
            default: {
                const cut=draw(n+1)
                const stop=Math.min(cut,count)
                set=S.spreadLeft(set,stop,cut)
                tokens=L.union(tokens.filter(t=>t.gap<=cut).flatMap(t=>
                    ids(Math.min(t.gap,stop)+1).map(gap=>({...t,gap}))))
                n=stop
            }
            }
            check(set,n,tokens)
            states++
        }
    }
    return {seed,states}
}

function repeated() {
    const build=reset()
    let set=S.annotate(S.loss(undefined,1,E),0,F), point=S.loss(undefined,1,H,0,0), n=1
    for (let i=0;i<31;i++) {
        set=S.expand([part(n,set),part(n,set)],2*n)
        point=S.expand([part(n,point),part(n,point)],2*n)
        n*=2
        assert.equal(set.blocks.length,1)
        assert.equal(set.blocks[0].copies,n)
    }
    assert.equal(build.blocks,31)
    const lookup=reset(), q=S.order(set,n)
    assert.equal(q.count(),n)
    assert.equal(q.item(2*n-2).report.gap,n-1)
    assert.equal(S.summarize(set,n,n,true),E)
    const repair=reset(), result=S.repair(set,n,LIMIT)
    assert.equal(result.stored,n-1)
    assert.equal(S.order(result.left,LIMIT).count(),1)
    assert.equal(result.slots.count(),n-1)
    assert.deepEqual(leaves(S.storedRange(result.slots,n-1,4,5).slots.summary()),["E","F"])
    const spread=reset()
    for (const [source,expected] of [[set,["E","F"]],[point,["H"]]]) {
        const exposed=S.spreadLeft(source,n,n)
        assert.equal(S.order(exposed,n).count(),1)
        const flipped=S.reflect(exposed,n), order=S.order(flipped,n)
        assert.equal(order.count(),n)
        for (const j of [0,31,n/2,n-1]) assert.deepEqual(leaves(order.group(j,true).refs),expected)
        assert.deepEqual(leaves(S.summarize(exposed,n,n,true)),source===point ? [] : ["E"])
    }
    for (const demand of [build,lookup,repair,spread])
        assert(demand.visits<200000 && demand.spans<10000 && demand.blocks<128)
    return {n,build,lookup,repair,spread}
}

async function repeatedRelease() {
    const {node,cell,part,copy,exact,shape,ORDERED}=await import("./fixture.mjs")
    const {span}=await import("../../src/array/rope.js")
    function trial() {
        const remote=contribution(99,"local"),whole=contribution(100,"whole")
        const set=S.annotate(S.loss(undefined,1,whole),0,remote)
        let full=node(span(1,cell("X")),set)
        for (let i=0;i<31;i++) full=copy(full,"concat",part(full))
        assert.equal(shape(full,ORDERED).count,2**32)
        const tail=copy(full,"slice",2**31)
        assert.equal(shape(tail,ORDERED).count,1)
        return {full,tail,refs:{remote:[new WeakRef(remote)],whole:[new WeakRef(whole)]}}
    }
    const sample=trial()
    const before=await survivors(sample.refs)
    assert.deepEqual(before,{remote:1,whole:1})
    assert.deepEqual(exact(sample.full),["local","whole"])
    sample.full=undefined
    const clipped=await survivors(sample.refs)
    assert.deepEqual(clipped,{remote:0,whole:1})
    assert.deepEqual(exact(sample.tail),["whole"])
    sample.tail=undefined
    const after=await survivors(sample.refs)
    assert.deepEqual(after,{remote:0,whole:0})
    return {before,clipped,after}
}

function grow(n,cause) {
    let set
    const expected=growingStarts(n)
    for (let j=0;j<n;j++) {
        set=S.loss(S.move(set,j,0,1),j+1,cause)
        assert.equal(S.order(set,j+1).count()+j+1,expected.counts[j])
    }
    return set
}

function profile(set,n) {
    const q=S.order(set,n)
    const count=reset(), k=q.count()
    const prefixes=reset()
    const rank=Math.floor((n+k)/2)
    const j=q.ordinal(rank)
    const upper=q.count(Math.min(n+1,rank))
    assert(j<=upper)
    const lookup=reset()
    const item=q.item(rank,Infinity,true)
    if (item.report) assert.equal(item.report.gap+j,rank)
    else assert.equal(item.index+j,rank)
    const field=reset(),start=q.group(j ? j-1 : 0)?.gap
    if (j) assert(start+j-1<rank)
    const first=reset()
    let admitted=0
    q.visit(()=>{ admitted++;return false })
    assert.equal(admitted,Math.min(1,k))
    const drain=reset()
    let delivered=0
    q.visit((ordinal,gap)=>{
        assert.equal(ordinal,delivered++)
        assert(gap>=0 && gap<=n)
    })
    assert.equal(delivered,k)
    const correction=reset()
    const {stored,left}=S.repair(set,n,n+Math.floor(k/2))
    assert.equal(stored,Math.floor(k/2))
    assert.equal(S.order(left,n+stored).count(),k-stored)
    return {n,k,count,prefixes,lookup,field,first,drain,correction}
}

function growing(n) {
    const construction=reset(), a=grow(n,E)
    const costs=profile(a,n)
    const full=reset()
    const q=S.order(a,n)
    for (const [rank,j] of growingStarts(n).positions) {
        const r=q.item(rank,Infinity,true)
        assert.equal(r.ordinal,j)
        assert.equal(r.report.refs,E)
        assert.equal(r.report.gap,j)
        assert.equal(q.item(rank+1).index,j)
    }
    const reverse=reset()
    const b=S.reflect(a,n)
    assert.equal(S.order(b,n).count(),1)
    assert.equal(S.order(b,n).group(0,true).refs,E)
    assert.equal(S.order(a,n).count(),n)
    return {construction,costs,full,reverse}
}

function fragmented(n) {
    const build=reset()
    let set
    for (let i=1;i<=n;i++) {
        set=S.loss(set,n+i-1,contribution(i,i))
        set=S.move(set,n+i-1,2*i-1,1)
    }
    const probe=reset()
    assert.equal(set.head.origins.length,n)
    assert.equal(S.order(set,2*n).count(),1)
    assert.equal(S.order(S.reflect(set,2*n),2*n).count(),1)
    assert.equal(S.summarize(set,0,0,true).size,n)
    assert.equal(S.summarize(set,2*n-1,2*n-1),undefined)
    return {n,build,probe}
}

function fixed(n) {
    const counts=reset()
    let set,held
    for (let i=0;i<n;i++) {
        set=S.loss(S.expand([part(0,u),part(1,set),part(0,v)],1),1,H)
        if (i===n/2) held=set
        assert.equal(set.rest.length,0)
        assert.equal(set.points.present,2)
        assert.equal(set.head.origins.length,1)
        const q=S.order(set,1)
        assert.equal(q.count(),2)
        assert.deepEqual(leaves(q.group(0,true).refs),["E","H"])
        assert.deepEqual(leaves(q.group(1,true).refs),["F"])
        assert.deepEqual(leaves(S.summarize(set,0,0,true)),["E","H"])
        assert.deepEqual(leaves(S.summarize(set,1,1,true)),["F","H"])
    }
    assert.equal(S.summarize(held,0,1,true).size,3)
    return {n,counts}
}

function mixed(n) {
    const a=grow(n,E), b=grow(n,F)
    const build=reset()
    let c=S.expand([part(n,a),part(n,b)],2*n)
    for (let i=0;i<n;i++) {
        const len=2*n+i, at=[n,Math.floor(n/2),2*n][i%3]
        c=S.loss(S.move(c,len,at,1),len+1,contribution(i+3,i))
        assert.equal(S.order(c,len+1).count(),2*n)
    }
    const retained=c
    const costs=profile(c,3*n)
    const after=reset()
    c=S.loss(S.expand([part(3*n,c),part(3*n,c)],6*n),6*n,H)
    assert.equal(S.order(c,6*n).count(),4*n)
    c=S.select(S.reflect(c,6*n),selection(6*n,1,6*n-1))
    const cut=counted(6*n-2,n,2*n)
    const removed=S.select(c,cut), kept=S.replace(c,6*n-2,cut,1)
    const split=[profile(removed,2*n),profile(kept,4*n-1)]
    assert.equal(S.order(retained,3*n).count(),2*n)
    return {build,costs,after,split}
}

function alternating(n) {
    const build=reset()
    let c
    for (let i=0;i<n;i++) {
        const later=part(1,S.loss(undefined,1,E,1,1))
        c=S.expand([part(i,c),later],i+1)
        c=S.loss(c,i+1,H)
        if (i%2) c=S.reflect(c,i+1)
        if (i%4===3) {
            const at=Math.floor(i/2), cut=counted(i+1,at,1)
            const removed=S.select(c,cut)
            c=S.replace(c,i+1,cut,1)
            assert(S.order(removed,1).count()<=2)
        }
        if (i%64===63) {
            const {left}=S.repair(c,i+1,i+2)
            c=S.contract(left,i+2,0,1)
        }
    }
    return {build,query:profile(c,n)}
}

function coincident(n) {
    const a=grow(n,E), partWithF=part(1,S.loss(undefined,1,F,0,0))
    const build=reset()
    const c=S.flatten(a,Array(n).fill(partWithF),n)
    const cost=profile(c,n)
    assert.equal(cost.k,n)
    const report=reset()
    S.order(c,n).visit((j,g,refs)=>{
        assert.equal(j,g)
        assert.deepEqual(leaves(refs),["E","F"])
    },true)
    return {build,cost,report}
}

function local(n,shared) {
    const build=reset()
    let a,save
    const watchers=[]
    for (let i=1;i<=n;i++) {
        const b=contribution(n+i,i)
        const f=shared ? F : contribution(i,"F"+i)
        a=S.annotate(S.loss(S.move(a,i-1,0,1),i,b),i,f)
        if (i===n/2) save=a
        if (!shared) watchers.push(new WeakRef(f))
    }
    const count=reset(), q=S.order(a,n)
    assert.equal(q.count(),n)
    const one=reset()
    assert.equal(q.group(0,true).refs.size,2)
    assert.equal(one.locals,1)
    const bindings=reset()
    q.visit((j,g)=>assert.equal(g,j))
    assert.equal(bindings.locals,0)
    const all=reset()
    let total=0
    q.visit((j,g,refs)=>{
        assert.equal(g,j)
        assert.equal(refs.size,shared?2:j+2)
        visitEvidence(refs,()=>{total++;work.leaves++})
    },true)
    assert.equal(total,n+(shared ? n : n*(n+1)/2))
    assert.equal(all.locals,total-n)
    const select=reset()
    assert.equal(S.summarize(a,0,n,true).size,shared?n+1:2*n)
    const clipped=S.select(a,selection(n,0,n))
    assert.equal(S.summarize(clipped,0,n,true).size,n)
    assert.equal(S.order(clipped,n).count(),n)
    return {clipped,save,watchers,costs:{n,shared,build,count,one,bindings,all,select}}
}

async function localRelease(n) {
    const sample=local(n,false)
    const refs={local:sample.watchers}
    assert.deepEqual(await survivors(refs),{local:n/2})
    assert.equal(S.order(sample.save,n/2).count(),n/2)
    sample.save=undefined
    assert.deepEqual(await survivors(refs),{local:0})
    assert.equal(S.order(sample.clipped,n).count(),n)
    return sample.costs
}

if (import.meta.main) {
    const walk=mixedWalk(), forks=mixedWalk(57721,true), blocks=repeated()
    blocks.release=await repeatedRelease()
    const stress=Number(process.argv.find(x=>x.startsWith("--seeds="))?.slice(8))
    for (let i=1;i<=stress;i++) {
        try { mixedWalk(i,true) }
        catch (err) {
            console.error("Repeat seed",i)
            throw err
        }
    }
    const rows=[]
    const sizes=process.argv.includes("--small") ? [32] : [1024,2048,5000,10000]
    for (const n of sizes) {
        const row={n,fixed:fixed(n),fragments:fragmented(n),growth:growing(n)}
        row.mixed=mixed(n)
        row.alternating=alternating(n)
        if (n<=2048) {
            row.coincident=coincident(n)
            row.local=[await localRelease(n),local(n,true).costs]
        }
        assert.equal(row.growth.construction.endpoints,n)
        assert(row.fragments.build.branches<100*n)
        rows.push(row)
        if (process.argv.includes("--progress")) console.error(n,row.mixed.build.visits,row.alternating.build.visits)
    }
    const atLimit=S.loss(undefined,LIMIT,E,LIMIT,LIMIT)
    assert.equal(S.repair(atLimit,LIMIT,LIMIT).left,atLimit)
    assert.equal(S.order(atLimit,LIMIT).group(0).gap,LIMIT)
    console.log(JSON.stringify({walk,forks,blocks,rows}))
}
