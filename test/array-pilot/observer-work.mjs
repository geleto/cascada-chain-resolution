// Each prefix has one live scalar reader. Count edit evaluations,
// observation work and subscription edges separately. A batch may share
// a projected input. The consumer still decides its own readiness.
import assert from "node:assert/strict"
import {instrumentRuntime} from "../runtime-transform.js"
import {survivors} from "./gc.mjs"

let work
globalThis.arrayReaderWork=step=>{
    if (!work) return
    if (!step) {work.bands++;return}
    work.active+=step
    if (step>0) work.attachments++
    work.peak=Math.max(work.peak,work.active)
}
const count=(s,n)=>[s,s+"\n            globalThis.arrayReaderWork("+n+")"]
const receipt=instrumentRuntime([
    ["array/incremental.js",[count("users.get(id).add(part)",1),count("bucket.delete(part)",-1)]],
    ["array/observe.js",[count("const slice=R.restrict(b.data,offset,end)",0)]]
])
const E=await import("../../src/array/evaluate.js")
const D=await import("../../src/array/describe.js")
const {lower}=await import("../../src/array/lower.js")
const {live,subscriptions}=await import("../../src/array/incremental.js")
const {handle}=await import("../../src/array/adapter.js")
const {source,held,cell,tree,bad,k,j,e,ORDERED,WAIT}=await import("./fixture.mjs")
receipt("installed scalar readers")

const has={kind:D.ERROR_BOUND,cap:1},length={kind:D.SHAPE,policy:ORDERED}
const splice=lower("splice",3)
const extend=(link,key,facts,i)=>E.issue(splice,link,[key,cell(0),cell(7)],{token:i},facts.link).output

function series(n,q,reverse,late) {
    work={active:0,attachments:0,peak:0,bands:0}
    const index=subscriptions(),values=new Map(),heads=[],inputs=[]
    const facts=live({use:x=>values.get(x) ?? x,settled:(_,args)=>args.every(x=>!x.blockers)})
    const field=q===has ? "has" : "count"
    const tally=E.counters(),completed=new Set()
    const watch=i=>index.watch(handle(heads[i],ORDERED,facts,tally).ask,q,{
        ready:a=>a[field]!==WAIT,
        done(answer) {
            assert.equal(answer[field],q===has ? false : i+2)
            assert(!completed.has(i))
            completed.add(i)
        }
    })
    let link=E.literal(tree([1]))
    for (let i=0;i<n;i++) {
        const x=held(source(10+i,"K"+i))
        inputs.push(x)
        link=extend(link,x,facts,i)
        heads.push(link)
        if (!late) watch(i)
    }
    if (late) for (let i=n-1;i>=0;i--) watch(i)
    const issue=tally.nodes[D.EDIT],initial=work.attachments
    assert.equal(completed.size,q===has ? 0 : 1)
    if (reverse) inputs.reverse()
    for (const x of inputs) {
        values.set(x,cell(0))
        index.wake(x.blockers)
    }
    const edits=tally.nodes[D.EDIT]-issue
    assert.equal(tally.inputs,3*(issue+edits))
    assert.equal(completed.size,n)
    assert.equal(work.active,0)
    // Successive readers can use their neighbour. A reverse installation
    // is a separate control, including the cost of an unfavourable order.
    if (!late) assert(edits<=2*n*n)
    return {n,field,reverse,late,issue,initial,edits,questions:tally.questions[q.kind],...work}
}

// A narrowing inside the readiness predicate changes the version seen
// by the next reader in this very delivery. It cannot wait for a retry.
function nested(close) {
    const index=subscriptions(),values=new Map(),a=held(k),b=held(j)
    const facts=live({use:x=>values.get(x) ?? x})
    const head=extend(extend(E.literal(tree([1])),a,facts,1),b,facts,2)
    const tail=E.issue(lower("push",1),head,[cell(4)],{},facts.link).output
    const answers=[],tests=[]
    let other,armed=false
    const first=index.watch(handle(head,ORDERED,facts).ask,has,{
        ready(answer) {
            if (armed) {
                armed=false
                if (close) index.close(other)
                values.set(b,bad(e))
                index.wake(j)
            }
            return answer.has!==WAIT
        },
        done:answer=>answers.push(answer.has)
    })
    other=index.watch(handle(tail,ORDERED,facts).ask,has,{
        ready:answer=>{tests.push(answer.has);return answer.has!==WAIT},
        done:answer=>answers.push(answer.has)
    })
    armed=true
    values.set(a,cell(0))
    index.wake(k)
    assert.deepEqual(tests,close ? [WAIT] : [WAIT,true])
    assert.deepEqual(answers,close ? [true] : [true,true])
    assert(!first.reader && !other.reader)
}

function capture() {
    const index=subscriptions(),x=held(k),y=held(j),keep={},drop={}
    let first=x
    const facts=live({use:value=>value===x ? first : value})
    const watch=value=>{
        const head=extend(extend(E.literal(tree([value])),x,facts,1),y,facts,2)
        return index.watch(handle(head,ORDERED,facts).ask,has,{ready:r=>r.has!==WAIT})
    }
    const retained=watch(keep),closed=watch(drop)
    first=cell(0)
    index.wake(k)
    assert(retained.reader && closed.reader)
    index.close(closed)
    return {index,retained,refs:{keep:new WeakRef(keep),drop:new WeakRef(drop)}}
}

nested(true)
nested(false)
const {index,retained,refs}=capture()
assert.deepEqual(await survivors(refs),{keep:1,drop:0})
index.close(retained)
assert.deepEqual(await survivors(refs),{keep:0,drop:0})
const rows=[]
for (const n of process.argv.includes("--sample") ? [128,200] : [16,32,64]) for (const q of [has,length]) for (const reverse of [false,true])
    for (const late of [false,true]) rows.push(series(n,q,reverse,late))
console.log(JSON.stringify({rows}))
