// Cost comparisons load the actual candidate with counter-only insertions.
// Do not load this module in a shared test realm.
import assert from "node:assert/strict"
import { instrumentRuntime } from "../runtime-transform.js"
import { survivors } from "./gc.mjs"
import { combineErrors, createPoisonError, ERROR_KIND } from "../../src/error.js"
import * as O from "../reference/array-worlds/index.mjs"

let work
const counters=() => work={trie:0,links:0,contains:0,cached:0,visited:0,reads:0,
    cuts:0,nodes:0,leaves:0,spans:0}
counters()
globalThis.touchEvidence=key => work[key]++
const tick=(site,key) => [site,site+"\n    globalThis.touchEvidence('"+key+"')"]
const receipt=instrumentRuntime([["array/evidence.js",[
    tick("function union(a, b, cache) {","trie"),
    tick("function branch(bit, left, right) {","links"),
    tick("function covers(cache, a, b) {","contains"),
    tick("group.add(input)","cached"),
    tick("const next = todo.pop()","visited")
]],["array/rope.js",[
    tick("function restrict(node, start, end) {","cuts"),
    tick("function read(part, rear, offset) {","nodes"),
    tick("function span(length, placement) {","spans"),
    ["else result = measure.run(part.placement, part.length,offset)",
        "else {globalThis.touchEvidence('leaves'); result = measure.run(part.placement, part.length,offset)}"]
]]])
const {contribution,union,common,visitEvidence,alternative,evidence,combine} = await import("../../src/array/evidence.js")
const E=await import("../../src/array/evaluate.js")
const R=await import("../../src/array/rope.js")
const L=await import("../../src/array/lower.js")
const {tree,bad,slot,shape,cell,bound,array}=await import("./fixture.mjs")
receipt("D10 sets")
const ids = n => Array.from({length:n},(_,i) => i)
function list(a,seen) {
    const result=[]
    visitEvidence(a,x => { work.reads++; result.push(x) },seen)
    return result
}
const group = xs => xs.reduce((a,b) => union(a,b))
function live(values) {
    const seen=new Set()
    for (const root of values) visitEvidence(root,()=>{},seen)
    return seen.size
}
function source(i) {
    return createPoisonError(new Error(String(i)),{errorContext:i},ERROR_KIND.OperationInputFailed)
}

// A fixed number of causes must not grow with the number of joins.
// Include a different subset on every round before convergence.
function rounds(m,n,cache) {
    const samples = new Map()
    let sets=ids(m).map(i => contribution(i,i))
    const index=cache ? new WeakMap() : undefined
    const count=counters()
    for (let i=1;i<=n;i++) {
        sets=sets.map((a,j) => union(a,sets[(j+1)%m],index))
        if (i===1 || i===2 || i===m || i===Math.floor(n/2)) samples.set(i,sets)
    }
    const before={...count}
    for (const [round,batch] of samples) for (let j=0;j<m;j++) {
        const expected=ids(Math.min(round+1,m)).map(i => (i+j)%m).sort((a,b) => a-b)
        assert.deepEqual(list(batch[j]),expected)
    }
    for (const set of sets) {
        assert.deepEqual(list(set),ids(m))
        assert.equal(live([set]),2*m-1)
    }
    const withSamples=live([...samples.values()].flat())
    samples.clear()
    assert(live(sets)<=2*m*m)
    return {m,n,cache,work:before,withSamples,live:live(sets)}
}

function interleave(n,cache) {
    const a=ids(n*2).map(i => contribution(i,i))
    const even=group(a.filter(x => !(x.id%2))), odd=group(a.filter(x => x.id%2))
    const memo=cache ? new WeakMap() : undefined
    const cold=counters()
    let both=union(even,odd,memo)
    const warm=counters()
    for (let i=0;i<100;i++) {
        const same=i%2 ? union(odd,both,memo) : union(both,odd,memo)
        assert.equal(same,both)
    }
    const fresh=counters()
    for (let i=0;i<100;i++) {
        const id=2*n+i
        const extended=union(both,contribution(id,id),memo)
        assert.equal(union(odd,extended,memo),extended)
        both=extended
    }
    counters()
    const kept=live([both])
    assert.equal(kept,2*(2*n+100)-1)
    assert.equal(common(both,even).size,n)
    if (cache) {
        assert.equal(warm.trie,100)
        assert(fresh.trie<5000)
    }
    return {n,cache,cold,warm,fresh,kept}
}

function overlaps(reuse) {
    const rows=ids(128).map(i => contribution(i,source(i)))
    const control=contribution(128,source(128))
    const original=O.literal(ids(128).map(i=>O.bad(String(i))))
    const cause=O.bad("128")
    const measured=counters()
    const root=E.literal(tree(rows.map(bad)))
    const caches=new Map()
    const provider=!reuse ? E.scan : {...E.scan,summary(data,measure) {
        if (!caches.has(measure)) caches.set(measure,[new WeakMap(),new WeakMap()])
        return R.fold(data,measure,...caches.get(measure))
    }}
    const capture=counters()
    const windows=ids(64).map(i => E.snapshot(E.read(E.issue(L.lower("slice",2),root,
        [cell(i),cell(i+65)]).output).value))
    const combineWork=counters()
    const cells=windows.map(s=>{
        const v=E.read(E.issue(L.lower("splice",2),s,[cell(0),bad(control)]).output,provider).value
        assert.equal(shape(v).length,1)
        return slot(v,0).cell
    })
    assert.equal(combineWork.leaves,reuse ? 128 : 64*65)
    assert.equal(combineWork.reads,0)
    const markers=cells.map(c=>c.origins)
    counters()
    const liveNodes=live(markers)
    if (reuse) assert(liveNodes<64*66)
    const read=counters()
    function force(m,i) {
        const result=combineErrors(list(m))
        assert(Object.isFrozen(result.errors))
        assert.equal(result.errors.length,66)
        assert.equal(result.errors.at(-1),control.source)
        assert.deepEqual(result.errors.slice(0,-1),rows.slice(i,i+65).map(x => x.source))
        const reference=O.edit(O.call(original,"slice",i,i+65),"splice",0,cause)
        assert.deepEqual(result.errors.map(x=>String(x.errorContext)).sort(),O.sources(O.query(reference)))
    }
    force(markers[9],9)
    const all=counters()
    markers.forEach(force)
    const whole=counters()
    const seen=new Set()
    assert.equal(combineErrors(markers.flatMap(m => list(m,seen))).errors.length,129)
    assert.equal(seen.size,liveNodes)
    assert.equal(whole.reads,129)
    const boundWork=counters()
    const group=bound(array(...cells)).exact
    assert.equal(group.size,129)
    assert.equal(combineErrors(list(group)).errors.length,129)
    return {reuse,index:measured,capture,combineWork,liveNodes,read,all,whole,boundWork}
}

function dag(n) {
    // The chain of result dependencies is independent of the shared trie.
    // Each settlement dirties at most the next waiter. Drain each newly
    // decidable prefix without recursion, even when all but input 0 are ready.
    const nodes=ids(n).map(i => ({i}))
    const count=counters()
    let at=0,reads=0,wakes=0
    for (let i=n-1;i>=0;i--) {
        nodes[i].ready=contribution(i,source(i))
        wakes++
        while (at<n && nodes[at].ready) {
            const cell=nodes[at]
            cell.group=union(nodes[at-1]?.group,cell.ready)
            cell.ready=undefined
            at++
        }
    }
    assert.equal(at,n)
    // A cursor that never demands the Error only binds its reference.
    for (const cell of nodes) assert(cell.group)
    assert.equal(count.visited,0)
    function collect() {
        const seen=new Set(), results=[]
        for (const cell of nodes) for (const x of list(cell.group,seen)) results.push(x)
        const a=combineErrors(results)
        assert.equal(a.errors.length,n)
        assert(Object.isFrozen(a.errors))
        a.errors.forEach((x,i) => assert.equal(x.errorContext,i))
        assert.equal(seen.size,liveNodes)
        reads+=results.length
        return a
    }
    counters()
    const liveNodes=live(nodes.map(c => c.group))
    const whole=counters()
    const query=collect(), failure=collect()
    assert.deepEqual(failure.errors,query.errors)
    assert.equal(reads,2*n)
    assert.equal(whole.reads,reads)
    const explicit=counters()
    for (let i=0;i<n;i++) {
        const error=combineErrors(list(nodes[i].group))
        if (!i) assert.equal(error,query.errors[0])
        else {
            assert.equal(error.errors.length,i+1)
            assert(Object.isFrozen(error.errors))
            assert.equal(error.errors[i],query.errors[i])
        }
        nodes[i]=undefined
    }
    assert.equal(explicit.reads,n*(n+1)/2)
    return {n,wakes,liveNodes,construction:count,whole,explicit}
}

function witnesses() {
    counters()
    const a=source(1), b=source(2)
    const E=contribution(1,a), F=contribution(2,b), G=contribution(3,source(3))
    const K=contribution(4,{}),J=contribution(5,{})
    const ef=union(E,F)
    assert.equal(union(ef,union(F,G)).size,3)
    assert.equal(union(ef,E),ef)
    assert.equal(common(ef,union(E,G)),E)
    // Reaching the same leaf through different controls does not merge
    // the controls or their origin-sensitive dispositions.
    const second=contribution(6,createPoisonError(a.cause,{errorContext:a.errorContext},a.kind))
    assert.equal(union(E,second).size,2)
    assert.equal(combineErrors(list(union(E,second))),a)
    const conflict=contribution(7,createPoisonError(a.cause,{errorContext:2},a.kind))
    assert.equal(combineErrors(list(union(E,conflict))).errors.length,2)

    // One copy of the binding survives both close and receiver overwrite.
    function check(first,confirmed,possible,remaining) {
        assert.deepEqual(list(first.certain),confirmed)
        assert.deepEqual(list(first.possible),possible)
        assert.equal(list(first.blockers).length,remaining)
    }
    for (const outcome of [undefined,E,F]) {
        const marker=evidence(E)
        let indexed=marker, refusal=marker, prefix=combine(marker,evidence(undefined,F,K))
        const retained=prefix
        check(indexed,[a],[a],0)
        check(refusal,[a],[a],0)
        check(prefix,[a],[a,b],1)
        indexed=refusal=prefix=undefined
        const completed=combine(evidence(retained.certain),evidence(outcome))
        const final=combineErrors(list(completed.certain))
        if (outcome===F) assert.deepEqual(final.errors,[a,b])
        else assert.equal(final,a)
    }
    for (const [left,right] of [[J,K],[K,J]]) {
        const together=evidence(ef), front=evidence(E), tail=evidence(F)
        const noFirst=alternative(alternative(together,front,right),alternative(front,tail,right),left)
        const some=alternative(together,front,left)
        check(some,[a],[a,b],1)
        check(noFirst,[],[a,b],2)
        check(alternative(together,front,right),[a],[a,b],1)
        check(alternative(front,tail,right),[],[a,b],1)
        check(together,[a,b],[a,b],0)
        for (const result of [together,front,tail]) assert.equal(result.blockers,undefined)
    }
}

function holders(cache) {
    const a=contribution(1,source(1)),b=contribution(2,source(2)),c=contribution(3,source(3))
    const index=cache ? new WeakMap() : undefined
    const first=union(a,b,index), second=union(b,c,index)
    const expanded=union(first,second,index)
    const refs={a:new WeakRef(a),b:new WeakRef(b),c:new WeakRef(c),old:new WeakRef(expanded)}
    return {first,second,refs,index}
}

async function release(cache) {
    const saved=holders(cache)
    saved.first=undefined
    const before=await survivors(saved.refs)
    assert.deepEqual(before,{a:0,b:1,c:1,old:0})
    assert.equal(saved.second.size,2)
    saved.second=undefined
    const after=await survivors(saved.refs)
    assert.deepEqual(after,{a:0,b:0,c:0,old:0})
    assert.equal(!!saved.index,cache)
    return {cache,before,after}
}

function windows(rows,control) {
    const root=E.literal(tree(rows.map(bad)))
    const memo=[new WeakMap(),new WeakMap()]
    const provider={...E.scan,summary:(node,measure)=>R.fold(node,measure,...memo)}
    const cells=ids(64).map(i=>{
        const pick=E.issue(L.lower("slice",2),root,[cell(i),cell(i+65)]).output
        const receiver=E.issue(L.lower("splice",2),pick,[cell(0),control]).output
        return slot(E.read(receiver,provider).value,0).cell
    })
    const refs={one:new WeakRef(rows[0]),shared:new WeakRef(rows[64]),last:new WeakRef(rows[127]),
        marker:new WeakRef(cells[0]),layout:new WeakRef(root.issued.value.frames[0].data)}
    return {refs,kept:cells.slice(1),memo}
}

async function dropMarker() {
    // Keep the Error constructor's unformatted stack outside the closure
    // capturing the old layout. Its own caller is the original producer.
    const {refs,kept,memo}=windows(ids(128).map(i=>contribution(i,source(i))),
        bad(contribution(128,source(128))))
    const during=await survivors(refs)
    assert.deepEqual(during,{one:0,shared:1,last:1,marker:0,layout:0})
    assert(kept.every(m=>m.origins.size===66))
    kept.length=0
    const after=await survivors(refs)
    assert.deepEqual(after,{one:0,shared:0,last:0,marker:0,layout:0})
    assert.equal(memo.length,2)
    return {during,after}
}

if (import.meta.main) {
    witnesses()
    const roundsWork=[], interleaved=[], gc=[]
    for (const cache of [false,true]) {
        for (const m of [2,3,16]) for (const n of [100,1000,10000]) roundsWork.push(rounds(m,n,cache))
        for (const n of [1024,2048,4096]) interleaved.push(interleave(n,cache))
        gc.push(await release(cache))
    }
    console.log(JSON.stringify({roundsWork,interleaved,gc,overlaps:[false,true].map(overlaps),
        drop:await dropMarker(),chain:dag(10000)}))
}
