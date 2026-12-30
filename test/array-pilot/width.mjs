// E7/E1. Exercise resolved runs against the real reverse-delivery history.
// Keep historical widths separate from payload, map and delivery work.
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import { instrumentRuntime } from "../runtime-transform.js"
import { median } from "./budgets.mjs"

const measured = process.argv.includes("--counts")
let work
globalThis.pilotVisit = field => { work[field]++ }
const count = (where, field, n = 1) => [where, where + "\n    globalThis.pilotVisit('" + field + "')", n]
const ropeCounts = [
    count("function span(length, placement) {", "spans"),
    count("function branch(left, right) {", "branches"),
    count("function join(", "joins"),
    count("function restrict(", "cuts")
]
function probes(original) {
    return ropeCounts.map(([s, t, n]) => {
        if (!original && s==="function restrict(") return count("const width=node.length","cuts")
        const suffix = s.endsWith("(") ? (s.includes("join") ? original ? "left, right) {" : "a, b) {" :
            original ? "node, first, end) {" : "node, start, end) {") : ""
        return [s + suffix, t.replace(s, s + suffix), n]
    })
}
const receipt = measured && instrumentRuntime([
    ["array/width.js", [
        count("function project(map, n) {", "bounds"),
        count("function compose(a, b) {", "combinations"),
        count("function remainder(source, start, end) {", "rejoins"),
        count("prepend(map, question) {", "inserts"),
        count("while (this.front.length || this.rear.length) {", "probes"),
        count("const item = this.front.pop()", "moved"),
    ]],
    ["array-layout.js", probes(true)],
    ["array/rope.js", [...probes(false), count("while (node.left) {", "seeks",3)]]
])
const counters = () => ({ bounds: 0, combinations: 0, rejoins: 0, inserts: 0, probes: 0, moved: 0,
    joins: 0, spans: 0, branches: 0, cuts: 0, seeks: 0, notifications: 0, dispatches: 0, visits: 0 })
work = counters()
const { WidthRun, project, projection, compose, plus, remainder } = await import("../../src/array/width.js")
const R = await import("../../src/array/rope.js")
const E = await import("../../src/array/evaluate.js")
const D = await import("../../src/array/describe.js")
const F = await import("../../src/array/facts.js")
const { contribution } = await import("../../src/array/evidence.js")
const { fixed,variable } = await import("../../src/array/layout.js")
const old = await import("../../src/array-layout.js")
const r = await import("../../src/index.js")
const {array,edit,held,read,shape,contents,p,WAIT}=await import("./fixture.mjs")
if (receipt) receipt("E1/E7 standalone receipts")

function pairedTrees() {
    const rows = []
    for (const repeat of [false,true]) for (const n of repeat ? [1e3,1e6,1e9] : [1e4,3e4,1e5]) {
        const totals = []
        for (const impl of [old,R]) {
            const builder = new (impl.Builder ?? impl.LayoutBuilder)()
            work = counters()
            for (let i = 0; i < n; i += repeat ? n : 1)
                builder.append(impl.span(repeat ? n : 1, {present:true,value:i}))
            const t = builder.finish()
            const result = impl.join(impl.restrict(t,n/2,n),impl.restrict(t,0,n/2))
            assert.equal(result.length,n)
            const { joins, spans, branches, cuts } = work
            totals.push({joins,spans,branches,cuts})
        }
        assert(totals.every(t => t.joins > 0 && t.spans > 0 && t.cuts > 0))
        for (const key in totals[0]) assert(totals[1][key] <= totals[0][key])
        rows.push({n,repeat,totals})
    }
    return rows
}

function arithmetic() {
    let seed = 7831
    const rand = max => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) % max
    for (let i = 0; i < 20000; i++) {
        const values = Array.from({length:3}, () => {
            const lo = rand(20)
            return projection(rand(32)-16,lo,lo+rand(30))
        })
        const n = rand(100)
        const result = values.reduce((x,m) => Math.min(m.high, Math.max(m.low, x+m.offset)),n)
        assert.equal(project(values.reduce(compose),n),result)
        assert.equal(project(compose(values[0],compose(...values.slice(1))),n),result)
        const a = rand(200), b = rand(200)
        assert.equal(project(compose(projection(a),projection(b)),n), n+a+b)
        assert.equal(plus({low:a,high:a},{low:b,high:b}).high,a+b)
        const width = {low:n,high:n}
        const cut = {low:0,high:n}
        assert.equal(remainder(width,cut,cut),width)
    }
    const a = {low:4, high:4}
    const first = remainder(a,{low:1,high:1},{low:1,high:4})
    assert.equal(project(projection(-1), first.high),3)
    return { seed:7831, trials:20000 }
}

function finish(phase) {
    phase.visits = phase.bounds + phase.combinations + phase.rejoins + phase.inserts + phase.probes +
        phase.moved + phase.watched + phase.closed
    return phase
}
const phase = () => work = { ...counters(), watched: 0, closed: 0 }
const occupied = value => ({ present: true, value })
const piece = x => R.span(1, occupied(x))
function point(frame,from,stats) {
    return E.ask({frames:[frame]},{kind:D.RANGE,from},E.scan,stats)
}

// In these histories all edits protect the first slot. The prefix and the
// suffix partition a common cut. On a pending deletion the retained suffix
// may be empty. Saturation to the protected prefix releases a point or
// historical length before all older commands have delivered.
function history(n, { count, trim, lengths, points }) {
    const issued = phase()
    const reads = [], answers = [], wants = [], native = ["A","B","C"]
    const ranges=E.counters()
    let high = 3, live = 0, peak = 0
    const start = performance.now()

    // Each observed width can have two scalar clients. The same row
    // tracks the payload and possible point until the ready collapse.
    function keep(want) {
        peak = Math.max(peak, ++live)
        work.watched++
        return wants.push(want)-1
    }
    function send(key, value) {
        assert(!Object.hasOwn(answers,key))
        answers[key]=value
        live--
        work.notifications++
        work.closed++
    }

    for (let i=0; i<n; i++) {
        const x = 3*i
        native.push(x,x+1)
        const pushed = keep(native.length)
        if (i) reads[i-1].pushed=pushed
        else send(pushed,5)
        const input = { low: i ? 1 : 3, high }
        const grown = plus(input,{low:2,high:2})
        const cut = {low:1,high:grown.high}
        const united = remainder(grown,cut,cut)
        const bounds = remainder(united,{low:1,high:1},cut)
        assert.equal(bounds.low,1)
        high = bounds.high
        native.splice(1,count)
        if (trim) { native.unshift(x+2); native.pop() }
        const row={input,length:lengths ? keep(native.length) : undefined,
            pushed:undefined,point:undefined,value:occupied(x)}
        reads.push(row)
        if (points) {
            const j = 1 + i%15
            const query = keep(native[j])
            const input=variable(contribution(i,i),1,high)
            const result=point(input,j,ranges)
            if (result.cell.outside) send(query,undefined)
            else {
                // Even the previously protected first value can fall off
                // the end after a prepend followed by a trim.
                assert(result.blockers || result.use===F.WAIT)
                row.point={key:query,j}
            }
        }
    }
    const issueMs = performance.now() - start
    finish(issued)
    const settled = phase()
    const run = new WidthRun()
    // Output is independent from the index. One entry shadows a run of
    // exact questions at this version, even if all callers have gone.
    const queue = []
    let exact = n-1
    const settle = performance.now()
    for (let i=n-1; i>=0; i--) {
        const {input}=reads[i]
        run.prepend(projection(2-count,1),i)
        run.resolve(input.low,input.high,(index, length) => {
            assert.equal(index,exact--)
            queue.push({index,length})
        })
        if (queue.length) settled.dispatches++
        while (queue.length) {
            const { index,length } = queue.pop()
            const record=reads[index]
            if (record.length!==undefined) send(record.length,length)
            if (record.pushed!==undefined) send(record.pushed,length+2)
            record.length=record.pushed=undefined
            const q=record.point
            if (q && length<=q.j) {
                const state=variable(undefined,length,length)
                const answer=point(state,q.j,ranges)
                assert(answer.cell.outside)
                send(q.key,answer.use.value)
                record.point=undefined
            }
        }
        reads[i].input=undefined
    }
    assert.equal(exact,-1)
    assert.equal(run.front.length + run.rear.length,0)
    // Collapse one contiguous determined region. No replay per historical
    // reader. Querying a version uses the rope's one-slot Range path.
    let root = R.join(piece("A"), R.join(piece("B"),piece("C")))
    for (let i=0; i<n; i++) {
        const {value,point:record}=reads[i]
        root = R.join(root,R.join(R.span(1,value),piece(3*i+1)))
        reads[i]=undefined
        const near = R.restrict(root,0,1)
        root = R.join(near,R.restrict(root,Math.min(root.length,1+count),root.length))
        if (trim) root = R.join(piece(3*i+2),R.restrict(root,0,root.length-1))
        if (record) {
            const answer=point(fixed(root),record.j,ranges)
            assert(!answer.blockers)
            send(record.key,answer.use.value)
        }
    }
    const settleMs = performance.now()-settle
    finish(settled)
    const exported = phase(), output = []
    R.visitRuns(root,(p,k) => { exported.watched++; for (let i=0;i<k;i++) output.push(p.value) })
    finish(exported)
    assert.deepEqual(output,native)
    assert.deepEqual(answers,wants)
    assert.equal(ranges.questions[D.RANGE],ranges.slots)
    assert.equal(ranges.parts,0)
    if (points) assert(ranges.slots>=n && ranges.slots<=2*n)
    assert.equal(live,0)
    assert(peak<=16*n && settled.notifications + settled.dispatches < 12*n)
    return {n,count,trim,lengths,points,ranges,issued,settled,exported,peak,live,issueMs,settleMs}
}

export function historyTrial(sizes=[120,240,480]) {
    const rows = []
    for (const count of [1,3]) for (const trim of [false,true]) for (const lengths of [false,true]) {
        if (count === 3 && (trim || !lengths)) continue
        let previous
        for (const n of sizes) {
            const [base,current] = [false,true].map(points => history(n,{count,trim,lengths,points}))
            const visits = base.settled.visits + base.exported.visits
            const structural=[current.issued,current.settled,current.exported].reduce((cost,row)=>
                cost+row.joins+row.cuts+row.seeks+row.spans+row.branches+row.closed,0)
            const allWidth=current.issued.visits+current.settled.visits+current.exported.visits
            if (measured) {
                assert(current.settled.seeks > 0 || count === 3)
                assert(visits < n * (300 + 8*Math.ceil(Math.log2(n))))
                if (previous) {
                    assert(visits < 2.6*previous.visits)
                    assert(allWidth < 2.6*previous.allWidth)
                    assert(structural < 2.6*previous.structural)
                    assert(current.settled.seeks < 2.6*previous.seeks + 8)
                }
            }
            previous = {visits,allWidth,structural,seeks:current.settled.seeks}
            rows.push(base,current)
        }
    }
    return rows
}

// Retained lookups and the five shrinking versions have deadlines, in
// addition to the receipt and final-value checks in the scaled history.
function deadlines() {
    const cut=(v,a,b,count)=>edit(edit(v,"push",a,b),"splice",1,count)
    const input=array("A","B","C")
    for (const [first,last,x,y] of [[held(),held(p),WAIT,WAIT],[held(),6,WAIT,"Z"],[1,6,"C","Z"]]) {
        const older=cut(input,"U","V",first)
        const middle=cut(older,"W","X",last)
        const later=cut(middle,"Y","Z",1)
        assert.equal(read(older,1),x)
        assert.equal(read(later,1),y)
        for (const v of [older,middle,later]) assert.equal(read(v,0),"A")
        if (last===6) {
            assert.equal(read(middle,-1),"A")
            assert.deepEqual(contents(later),["A","Z"])
        }
    }
    for (const start of [held(),0]) {
        let current=input
        const lengths=[]
        for (let i=0;i<5;i++) {
            current=cut(current,i,i,i ? 3 : start)
            lengths.push(shape(current).length)
        }
        assert.deepEqual(lengths,start ? [WAIT,WAIT,WAIT,WAIT,1] : [5,4,3,2,1])
        assert.deepEqual(contents(current),["A"])
    }
    return {lookups:3,lengths:10}
}

export async function incumbent(n) {
    const ctx = {execution:new r.Execution(),errorContext:"E7"}
    const src = new r.Chain(["A","B","C"],ctx,r.CHAIN_MODE.Stream)
    const controls = [], reads = [], expected=[]
    const start = performance.now()
    for (let i=0;i<n;i++) {
        const c = Promise.withResolvers()
        controls.push(c)
        reads.push(r.run(src,[],"push",[3*i,3*i+1],ctx,{mutationScopeDepth:0}))
        r.run(src,[],"splice",[1,c.promise],ctx,{mutationScopeDepth:0})
        reads.push(r.lookupPath(src,["length"],ctx))
        expected.push(Math.max(1,3-i)+2,Math.max(1,2-i))
    }
    const issueMs = performance.now()-start
    const ready = performance.now()
    // Match the incumbent's --check-bound observation turns.
    for (const c of controls.reverse()) {
        c.resolve(3)
        await new Promise(setImmediate)
    }
    const values = await Promise.all(reads)
    const settleMs = performance.now()-ready
    assert.deepEqual(await r.export(src,[],ctx),["A"])
    assert.deepEqual(values,expected)
    await r.assignPath(src,[],undefined,ctx)
    await new Promise(setImmediate)
    return {issueMs,settleMs}
}

// The lifetime of the public heap affects sub-millisecond timing even
// after the graph has been released. Run both public timings in the
// separate width-kernel trial. Alternate sizes in each process. Include
// allocation and collection in batch means as well as per-call medians.
function times() {
    const rows=[120,240,480].map(n=>({n,batch:256,samples:[]}))
    const mean=xs=>xs.reduce((a,b)=>a+b)/xs.length
    for (let i=-3;i<12;i++) {
        for (const {n,batch,samples} of i%2 ? rows : rows.toReversed()) {
            const issue=[],settle=[]
            for (let j=0;j<batch;j++) {
                const {issueMs,settleMs}=history(n,{count:3,lengths:true})
                issue.push(issueMs)
                settle.push(settleMs)
            }
            if (i>=0) samples.push({issue:median(issue),settle:median(settle),
                meanIssue:mean(issue),meanSettle:mean(settle)})
        }
    }
    for (const row of rows)
        for (const key of Object.keys(row.samples[0])) row[key]=median(row.samples.map(r=>r[key]))
    return rows
}

if (import.meta.main) {
    if (measured) {
        const baseline = execFileSync(process.execPath,[fileURLToPath(new URL("../experiments/array-shrinking-history.mjs",import.meta.url)),
            "--check-bound"],{encoding:"utf8",windowsHide:true}).trim().split(/\r?\n/).map(x => JSON.parse(x))
        const histories = historyTrial(),stress=historyTrial([5000])
        console.log(JSON.stringify({generated:arithmetic(),deadlines:deadlines(),trees:pairedTrees(),baseline,histories,stress}))
    } else console.log(JSON.stringify(times()))
}
