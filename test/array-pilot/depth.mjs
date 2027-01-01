// The incumbent depth fixture runs independently. This program exercises
// the issued graph itself and the four read projections at the same cut.
import assert from "node:assert/strict"
import { instrumentRuntime } from "../runtime-transform.js"
import { survivors } from "./gc.mjs"

let work
const reset=()=>work={links:0,steps:0,choices:0,decisions:0,unions:0,watches:0,edges:0,signals:0,placements:0}
reset()
globalThis.depthTick=key=>work[key]++
const tick=(site,key)=>[site,site+"\n    globalThis.depthTick('"+key+"')"]
const receipt=instrumentRuntime([
    ["array/evidence.js",[tick("function union(a, b, cache) {","unions"),
        tick("function block(a,b) {","watches"),tick("const next = todo.pop()","edges")]],
    ["array/facts.js",[tick("function choice(a,b,selector) {","choices"),
        tick("const node=stack.at(-1)","decisions")]],
    ["array/rope.js",[tick("function at(node, index, rear = false) {","placements")]],
    ["array/describe.js",[tick("function link(issued) {","links")]],
    ["array/transfer.js",[tick("function transfer(source,desc,inputs,ctx={},summary,shared) {","steps")]]
])
const E=await import("../../src/array/evaluate.js")
const R=await import("../../src/array/rope.js")
const D=await import("../../src/array/describe.js")
const L=await import("../../src/array/lower.js")
const {visitEvidence}=await import("../../src/array/evidence.js")
const {cell,source,held,array,tree,shape,read,slot,bound,contents,edit,WAIT,ORDERED,PREFIX,
    COMPLETE,apply,names,visible}=await import("./fixture.mjs")
receipt("Depth, selector DAG and collapse")

function order(n,mode) {
    const indices=Array.from({length:n},(_,i)=>i)
    if (mode==="reverse") return indices.reverse()
    if (mode==="interleaved") return [...indices.filter(i=>i%2),...indices.filter(i=>!(i%2)).reverse()]
    if (mode==="shuffled") {
        let state=4149
        for (let i=n-1;i>0;i--) {
            state=(Math.imul(state,1664525)+1013904223)>>>0
            const j=state%(i+1)
            ;[indices[i],indices[j]]=[indices[j],indices[i]]
        }
    }
    return indices
}

function inputs(group) {
    const all=new Set()
    visitEvidence(group,(_,id)=>{
        assert(!all.has(id))
        work.signals++
        all.add(id)
    })
    return [...all].sort((a,b)=>a-b)
}

function selector(n,op,irregular) {
    const expected=[]
    let x=array(1,2,3)
    reset()
    for (let i=0;i<n;i++) {
        const id=100+(irregular ? (i*2953)%n*2**36+(i%11) : i)
        const a=held(source(id,i))
        x=op==="fill" ? edit(x,"fill",i,1,a) : edit(x,"copyWithin",1,0,a)
        expected.push(id)
    }
    const building=work
    reset()
    const result=bound(x)
    const query=work
    reset()
    assert.equal(result.has,WAIT)
    assert.equal(result.exact,WAIT)
    assert.deepEqual(inputs(result.refs.blockers),expected.sort((a,b)=>a-b))
    const attachment=work
    assert.equal(attachment.signals,n)
    assert(attachment.edges<50*n)
    assert(building.watches+building.unions<50*n)
    assert(query.watches+query.unions<60*n)
    reset()
    assert.equal(shape(x,PREFIX).length,3)
    assert.equal(read(x,1),WAIT)
    const clipped=R.restrict(x.frames[0].data,1,3)
    let visited=0
    R.visitRuns(clipped,(_,k)=>{visited+=k})
    assert.equal(visited,2)
    return {n,op,irregular,building,query,attachment}
}

function sample(v) {
    const effects=[]
    for (const policy of [ORDERED,PREFIX,COMPLETE]) {
        const {lo,hi,length,count,admission,first,safe,blockers}=shape(v,policy)
        effects.push({lo,hi,length,count,admission,first,safe,open:inputs(blockers)})
    }
    for (const index of [0,1,2,-1,-2,99999999]) {
        const {cell,use,blockers}=slot(v,index)
        effects.push([visible(use),cell.present,cell.outside,inputs(blockers)])
    }
    E.ask(v,{kind:D.MEMBERS},E.scan,undefined,(_,b)=>{
        effects.push([b.front,b.lastFront,b.rear,b.lastRear,b.span.length])
    })
    const {has,lo,hi,refs,exact}=bound(v)
    effects.push([has,lo,hi,inputs(refs?.blockers),names(exact)])
    return effects
}

function history(n,op,mode) {
    reset()
    const bindings=[],result=new Map(),settled=new Map()
    const fixed=["A","B","C"],expected=fixed.slice()
    let link=E.literal(tree(fixed)),old
    function bind(value) {
        const x=held(source(bindings.length+10,bindings.length))
        bindings.push(x)
        result.set(x,cell(value))
        return x
    }
    function issue(op,...args) {
        link=E.issue(L.lower(op,args.length),link,args.map(cell)).output
        expected[op](...args.map(x=>result.has(x) ? result.get(x).value : x))
    }
    for (let i=0;i<n;i++) {
        if (op==="rear") {
            issue("reverse")
            issue("splice",-1,bind(i===0 || i===n-1 ? 1 : 0))
        } else if (op==="fill") issue(op,bind(i),1,bind(i%5))
        else if (op==="copyWithin") {
            issue("fill",bind(i),2)
            issue(op,1,0,bind(i%4))
        } else if (op==="trim") {
            issue("push",bind(i))
            issue("copyWithin",0,1)
            issue("pop")
        } else if (op==="prefix") {
            issue("unshift",bind(i))
            issue("shift")
        }
        if (i+1===n/2) old={link,expected:expected.slice()}
    }
    const issued={...work}
    const provider={...E.scan,use:x=>settled.get(x) ?? x}
    const turns=order(bindings.length,mode)
    let i=0
    const samples=[]
    for (const count of [0,turns.length/2,turns.length-1,turns.length]) {
        while (i<count) {
            const x=bindings[turns[i++]]
            settled.set(x,result.get(x))
        }
        reset()
        const meter=E.counters()
        const current=E.read(link,provider,meter).value
        const steps=work.steps
        assert.equal(steps,meter.nodes[D.EDIT])
        assert(steps<=3*n)
        const state=sample(current)
        const before=work
        const warm=E.snapshot(current,ORDERED)
        reset()
        assert.deepEqual(sample(E.read(warm,provider).value),state)
        assert.equal(work.steps,0)
        const {lo,hi}=shape(current)
        assert(lo<=expected.length && expected.length<=hi)
        if (op==="fill" || op==="copyWithin") assert.equal(read(current,0),"A")
        if (op==="trim") assert.equal(read(current,0),settled.has(bindings[n-3]) ? n-3 : WAIT)
        if (op==="prefix") assert.deepEqual(contents(current),fixed)
        if (i===turns.length) {
            assert.deepEqual(contents(current),expected)
            assert.deepEqual(contents(E.read(old.link,provider).value),old.expected)
            assert.equal(bound(current).has,false)
        }
        samples.push({count,lo,hi,unfolded:before,collapsed:work})
    }
    return {op,mode,n,issued,samples}
}

// A pending use can be handed out and retained after its owner is empty.
// The output owner has no reason to keep the other N-1 signals alive.
function consume(n,op) {
    const refs=[],kept=[]
    let x=array(),last
    for (let i=0;i<n;i++) {
        const payload={i}
        if (!(i%50)) refs.push(new WeakRef(payload))
        x=edit(x,"push",held(source(i,payload)))
    }
    const initial=x
    for (let i=0;i<n;i++) {
        const step=apply(x,op)
        last=step.item
        assert.equal(last.blockers.source.i,op==="shift"?i:n-1-i)
        if (last.blockers.source.i===0) kept.push(last)
        x=step.next
    }
    assert.equal(read(initial,-1),WAIT)
    assert.deepEqual(contents(x),[])
    return {refs,kept,x}
}

function cleared(n,op) {
    let x=array(1,2,3)
    const refs=[]
    for (let i=0;i<n;i++) {
        const value={i}
        if (!(i%50)) refs.push(new WeakRef(value))
        const a=held(source(i+100,value))
        x=op==="fill" ? edit(x,op,i,1,a) : edit(x,op,1,0,a)
    }
    const prior=slot(x,1).cell
    assert(prior.choices)
    return {refs,x:edit(x,"fill",7)}
}

async function release(n) {
    const a=consume(n,"shift"),b=consume(n,"pop")
    const c=cleared(n,"fill"),d=cleared(n,"copyWithin")
    const live=await survivors({shift:a.refs,pop:b.refs,fill:c.refs,copy:d.refs})
    assert.deepEqual(live,{shift:1,pop:1,fill:0,copy:0})
    for (const x of [a,b]) {
        assert.equal(x.kept[0].blockers.source.i,0)
        assert.equal(shape(x.x).length,0)
        x.kept.length=0
    }
    for (const x of [c,d]) assert.deepEqual(contents(x.x),[7,7,7])
    const spent=await survivors({shift:a.refs,pop:b.refs})
    assert.deepEqual(spent,{shift:0,pop:0})
    return {sampled:n/50,live,spent}
}

// An append between maps must not turn balanced storage into nested
// deferred calls. The oldest slot sees every map, the newest just one.
function mappedHistory(n) {
    const added=R.span(1,cell(0)),increment=x=>cell(x.value+1)
    let data=added
    for (let i=0;i<n;i++) data=R.transform(R.join(data,added),increment,true)
    const cut=R.join(R.restrict(data,1,3),R.restrict(data,n,n+1))
    const seen=[]
    R.visitRuns(cut,(x,k)=>seen.push(...Array(k).fill(x.value)))
    assert.deepEqual(seen,[n,n-1,1])
    assert.equal(R.fold(cut,{run:(x,k)=>x.value*k,combine:(a,b)=>a+b}),2*n)
    return n
}

const n=Number(process.argv[2] ?? 5000)
const selectors=[]
for (const method of ["fill","copyWithin"]) for (const irregular of [false,true]) {
    const a=selector(n,method,irregular),b=selector(2*n,method,irregular)
    for (const key of ["building","query","attachment"]) {
        const total=x=>Object.values(x[key]).reduce((a,b)=>a+b)
        assert(total(b)<2.5*total(a))
    }
    selectors.push(a,b)
}
const histories=[]
for (const op of ["fill","copyWithin","rear","prefix","trim"])
    for (const mode of ["forward","reverse","shuffled","interleaved"]) histories.push(history(n,op,mode))
console.log(JSON.stringify({n,selectors,histories,maps:mappedHistory(2*n),release:await release(n)}))
