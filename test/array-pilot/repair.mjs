// Compare D3 placement and Edit decisions with L0, the kernel's real
// identity bridge and the incumbent's status-only work (separate outputs).
import assert from "node:assert/strict"
import { setImmediate as turn } from "node:timers/promises"
import { instrumentRuntime } from "../runtime-transform.js"
import { OrderedThenable } from "../ordered-thenable.js"
import * as O from "../reference/array-worlds/index.mjs"
import { arr,cells,E as cause } from "../reference/array-worlds/checks/helpers.mjs"

let work
const reset=()=>work={visits:0,projections:0,identities:0,versions:0,owned:0,maximum:0,settle:0,edits:0}
reset()
globalThis.repairWork=()=>work
const tick=(s,k)=>[s,s+"\n    globalThis.repairWork()."+k+"++"]
const hooks=instrumentRuntime([
    ["array/evaluate.js",[tick("function repairPlacement(captured,description) {","visits"),
        ["return {placement:{...use,repair:description},changed:cleared || WAIT}",
            "{globalThis.repairWork().projections++; $&}"]]],
    ["array/recovery.js",[tick("function repaired(frame,limit=LIMIT,gaps=S.unplaced(frame),token) {","edits")]],
    ["captured-identity.js",[tick("reserve(meta) {","identities")]],
    ["property-versions.js",[tick("function createVersionFromPlacement(placement) {","versions"),
        ["function continueCapturedPromiseVersion(promise, promiseVersion, operationContext, onValue, operation, project) {",
            "$&\n    const measured=globalThis.repairWork(); measured.maximum=Math.max(measured.maximum,++measured.owned); let openCapture=true;"],
        ["const complete = () => {\n        unregister?.()",
            "const complete = () => {\n        if (openCapture) {openCapture=false; measured.owned--; measured.settle++}\n        unregister?.()"]]]
])
const r=await import("../../src/index.js")
const I=await import("../../src/captured-identity.js")
const {OperationOwner}=await import("../../src/operation-lifecycle.js")
const E=await import("../../src/array/evaluate.js")
const F=await import("../../src/array/facts.js")
const L=await import("../../src/array/lower.js")
const {project}=await import("../../src/array/traversal.js")
const {array,copy,edit,bad,e,f,p,part,apply,held,cell,pull,visible,shape,contents,exact,
    ORDERED,PREFIX,COMPLETE,WAIT,HOLE}=await import("./fixture.mjs")
hooks("Repair decisions, publication and status")
const context=()=>({execution:new r.Execution(),errorContext:"repair"})

function fixtures() {
    const gap=edit(array(),L.lengthWrite,bad(e))
    const damaged=copy(array(1),"concat",part(gap),part(array(9)))
    const token=O.edit(arr(),"length",cause)
    const model=O.call(arr(1),"concat",token,arr(9))
    return [
        [part(array(1,9)),arr(1,9)],
        [cell(1),1],
        [cell({}),{}],
        [cell({a:damaged}),{a:model}],
        [bad(e),cause],
        ...[[ORDERED,"ordered"],[PREFIX,"prefix"],[COMPLETE,"complete"]].map(([view,name])=>
            [{...part(damaged),view},O.view(model,name)])
    ]
}

// The holder can receive a replacement before the captured input
// settles. Never consult it to decide the old placement's identity.
async function published(n,initial,model,status,replaced) {
    const c=context(),owner=new OperationOwner(c)
    const chain=new r.Chain({a:0,other:7},c)
    const parent=r.lookupPath(chain,[],c)
    const before=I.captureIdentity(parent,c)
    const input=held(p),previous=status ? F.flag(input,bad(f)) : input
    const signal=Promise.withResolvers()
    const measured=reset()
    let use=previous
    const pending=[]
    for (let j=0;j<n;j++) {
        const {placement,changed}=E.repairPlacement(use,L.repair)
        if (changed!==false) {
            const publication=new I.IdentityPublication(c)
            publication.capture(parent)
            if (changed===WAIT) {
                publication.addPending(signal.promise)
                pending.push(publication)
            }
            publication.finish(changed===true)
        } else assert.equal(placement,use)
        use=placement
    }
    assert.equal(use.repair,L.repair)
    assert.equal(measured.visits,n)
    assert.equal(measured.projections,1)
    assert.equal(measured.identities,status ? 0 : 1)
    assert.equal(pending.length,status ? 0 : 1)
    assert.equal(r.lookupPath(chain,["other"],c),7)
    const after=I.captureIdentity(parent,c)
    const identity=I.compareIdentities(before,after,owner)
    if (status) assert.equal(identity,false)
    else assert(r.isPending(identity,c))
    if (replaced) r.assignPath(chain,[],{a:111},c)
    const original=status ? new O.Masked(model,O.bad("F")) : model
    const expected=O.command({a:original,other:7},["a"],"repair")
    const settled=E.repairPlacement(initial,use.repair)
    signal.resolve(settled.changed)
    assert.equal(await identity,!expected.changed)
    if (initial.array) {
        assert.deepEqual(contents(settled.placement.array),cells(expected.after.a))
        assert.equal(settled.placement.view,initial.view)
        assert.equal(initial.array===settled.placement.array,!settled.changed)
        assert.equal(shape(initial.array).length,2)
        assert.equal(shape(settled.placement.array,COMPLETE).admission,true)
    } else assert.equal(settled.placement,initial)
    if (replaced) assert.equal(r.lookupPath(chain,["a"],c),111)
    assert.equal(measured.edits,initial.array ? 1 : 0)
    assert(!owner.releases)
    if (!status) assert.equal(pending[0].outcome(),settled.changed)
    owner.close()
    assert(!c.execution.fatalError)
    return {n,status,replaced,changed:expected.changed,...measured}
}

async function incumbent(n,native) {
    const c=context(),x=native ? Promise.withResolvers() : new OrderedThenable()
    const measured=reset()
    const a=new r.Chain({a:x.promise ?? x,other:7},c)
    for (let i=0;i<n;i++) assert.equal(r.repairPath(a,["a"],c),undefined)
    assert.equal(r.lookupPath(a,["other"],c),7)
    const issue={...measured}
    assert(issue.owned<=3)
    if (!native) assert(x.subscriptions<=2)
    x.resolve([1,9])
    await turn()
    assert.equal(await r.lookupPath(a,["a",1],c),9)
    assert.equal(measured.owned,0)
    return {n,native,subscriptions:x.subscriptions,issue,settled:{...measured}}
}

function edits() {
    const cases=[held(),0,1,2,bad(e)]
    const seven={...cell(7),token:70},eight={...cell(8),token:80}
    for (const start of cases) for (const k of [1,2]) {
        const values=[9,10].slice(0,k)
        const step=apply(array(seven,eight),"splice",[start,0,...values])
        const old=step.next
        const x=apply(old,L.repair)
        const again=apply(x.next,L.repair)
        assert.equal(again.next,x.next)
        assert.equal(again.write.changed,false)
        assert.equal(shape(x.next,COMPLETE).admission,true)
        if (start.blockers) {
            assert.equal(x.write.changed,WAIT)
            assert.equal(shape(x.next).length,k===1 ? 3 : WAIT)
            assert.equal(shape(old,COMPLETE).admission,WAIT)
            if (k===1) {
                const item=pull(project(x.next,COMPLETE),[],2)
                assert.equal(visible(item.value()),7)
                assert.equal(item.loop.index0,WAIT)
            }
        } else {
            const model=O.run(arr(7,8),"splice",[start.origins ? cause : start,0,...values])
            const expected=O.run(model.after,"repair")
            assert.equal(x.write.changed,expected.changed)
            assert.deepEqual(contents(x.next),cells(expected.after))
            assert.deepEqual(contents(old),cells(model.after))
            if (start.origins) assert.deepEqual(exact(step.direct),["E"])
        }
    }
    const a=edit(array(2,1),"splice",bad(e),0,7)
    const failure=apply(a,"sort",[bad(f)])
    assert.deepEqual(exact(failure.next),["F"])
    const recovered=apply(failure.next,L.repair)
    assert.deepEqual(contents(recovered.next),[2,1,"<E>"])
    assert.equal(recovered.write.changed,true)
    const call=edit(recovered.next,"push",3)
    assert.deepEqual(contents(call),[2,1,"<E>",3])
    assert.equal(E.repairPlacement(F.flag(HOLE,bad(e)),L.repair).placement.present,false)
    const typed=held(p,F.OK|F.SKIP,F.NUMBER)
    assert.equal(E.repairPlacement(typed,L.repair).changed,false)
    const other=F.flag(part(edit(array(7),L.assignment,99,9)),bad(f))
    const fixed=E.repairPlacement(other,L.repair)
    assert.equal(fixed.changed,true)
    assert.deepEqual(contents(fixed.placement.array),[7])
    return cases.length*2
}

const results=[],live=[]
for (const n of [5000,10000]) {
    for (const native of [false,true]) live.push(await incumbent(n,native))
    for (const pair of fixtures()) for (const status of [false,true])
        for (const replaced of [false,true]) results.push(await published(n,...pair,status,replaced))
}
console.log(JSON.stringify({edits:edits(),target:results,incumbent:live}))
