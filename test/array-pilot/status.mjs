// E5. Compare the real placement representation and the target observer
// separately. A pre-cutover collection may hide a covered structural role.
import assert from "node:assert/strict"
import * as r from "../../src/index.js"
import { capturePlacement,STRUCTURAL_ERROR,PendingFailure } from "../../src/property-versions.js"
import { getParentPlacements } from "../../src/parent-placements.js"
import * as O from "../reference/array-worlds/index.mjs"
import { E,F } from "../reference/array-worlds/checks/helpers.mjs"
import * as U from "../../src/array/facts.js"
import { bad,e,f,array,copy,slot,HOLE,exact,list,COMPLETE } from "./fixture.mjs"

const modes=Object.values(r.CHAIN_MODE)
function setup(mode) {
    const ctx={execution:new r.Execution(),errorContext:"E5"}
    const make=v=>new r.Chain(v,ctx,mode)
    const take=v=>r.capturePath(v,[],ctx,mode)
    const read=(v,...path)=>r.lookupPath(v,path,ctx)
    const at=(v,i=0)=>capturePlacement(read(v),String(i),ctx)
    const failure=key=>r.validationError(key,ctx,r.ERROR_KIND.OperationInputFailed)
    const call=(v,name,...args)=>make(r.run(v,[],name,args,ctx,{}))
    return {ctx,make,take,read,at,call,failure}
}

async function hole(mode,path,held,replace) {
    const {ctx,make,take,read,at,call,failure}=setup(mode)
    const input=[,7],a=make(r.import(input,ctx))
    const p=Promise.withResolvers()
    let poison=failure("F")
    if (path) {
        // Probe29's in-range successor. The historical broken-prefix
        // acknowledgement and the old growth rule are incumbent-only.
        r.assignPath(a,[0,"n"],2,ctx)
        poison=read(a,0)
        assert.equal(poison.kind,r.ERROR_KIND.NullLookup)
    } else r.poisonPath(a,[0],held ? p.promise : poison,ctx)
    const flag=at(a)
    assert.equal(flag.present,false)
    assert.equal(flag.value,undefined)
    assert.equal(!!flag.transition,false)
    if (held) assert(flag.ownFailure instanceof PendingFailure)
    else assert.equal(flag.ownFailure,poison)
    const before=take(a),visible=read(before,0)
    assert.equal(r.hasError(before,[],ctx),true)
    assert.equal(visible instanceof Promise,held)
    const dense=call(a,"toReversed"),sparse=call(a,"flat",0)
    assert.equal(at(dense,1).present,true)
    assert.equal(at(dense,1).ownFailure,flag.ownFailure)
    assert.deepEqual(r.export(sparse,[],ctx),[7])
    assert.equal(r.repairPath(a,[0],ctx),undefined)
    assert.equal(at(a).present,false)
    assert.equal(at(a).ownFailure,undefined)
    assert.deepEqual(r.export(a,[],ctx),[,7])
    if (replace) r.assignPath(a,[0],9,ctx)
    assert.equal(r.hasError(a,[],ctx),false)
    if (held) p.resolve(poison)
    assert.equal(await visible,poison)
    assert.equal(await r.getErrors(before,[],ctx),poison)
    assert.equal(await r.getErrors(dense,[],ctx),poison)
    assert.equal(await read(a,0),replace ? 9 : undefined)
    assert(!Object.hasOwn(input,0))
    assert.equal(input.length,2)
}

function parent(mode) {
    const {ctx,make,read,at,failure}=setup(mode)
    const child={n:1},a=make([child])
    const parents=()=>getParentPlacements(child,ctx)
    const check=()=>assert.deepEqual(parents(),[{parent:read(a),key:"0"}])
    check()
    r.poisonPath(a,[0],failure("F"),ctx)
    assert.equal(at(a).value,child)
    check()
    r.repairPath(a,[0],ctx)
    check()
    r.deletePath(a,[0],ctx)
    assert.deepEqual(parents(),[])
    r.assignPath(a,[0,"n"],child,ctx)
    assert.equal(at(a).present,false)
    assert.deepEqual(parents(),[])
    r.repairPath(a,[0],ctx)
    assert.deepEqual(parents(),[])
}

async function marker(mode,held) {
    const {ctx,make,take,read,at,failure}=setup(mode)
    const a=make([]),lost=failure("E"),cover=failure("F")
    r.appendMissingOutput(a,lost,ctx)
    if (mode===r.CHAIN_MODE.Complete) {
        assert.equal(read(a),lost)
        return {mode,held,blocked:true}
    }
    const original=take(a),p=Promise.withResolvers()
    r.poisonPath(a,[0],held ? p.promise : cover,ctx)
    const flag=at(a)
    assert.equal(flag.role,STRUCTURAL_ERROR)
    assert.equal(flag.value,lost)
    assert.equal(flag.present,true)
    assert(flag.ownFailure)
    const before=take(a)
    assert.equal(r.hasError(before,[],ctx),true)
    const diagnostic=r.getErrors(before,[],ctx)
    assert.equal(r.repairPath(a,[0],ctx),undefined)
    assert.equal(at(a).ownFailure,undefined)
    assert.equal(at(a).role,STRUCTURAL_ERROR)
    assert.equal(read(a,0),lost)
    r.assignPath(a,[0],7,ctx)
    assert.equal(at(a).role,undefined)
    if (held) p.resolve(cover)
    assert.equal(read(original,0),lost)
    assert.equal(read(a,0),7)
    assert.equal(await read(before,0),cover)
    assert.equal(await diagnostic,cover)
    return {mode,held,visible:"F",oldWhole:"F",afterRepair:"E",afterWrite:7}
}

function target() {
    let checked=0
    for (const marked of [true,false]) for (const policy of O.views) {
        const m=marked ? O.marker(E,"original") : O.cell(O.hole,"absent")
        const expected=O.view(new O.Sequence([{...m,flag:F}]),policy)
        const baseline=marked ? U.marker(e,U.MISSING) : HOLE
        const x=U.flag(baseline,bad(f)),old=array(x)
        assert.equal(slot(old,0).cell.present,marked)
        assert.deepEqual(exact(old),O.sources(O.query(expected)))
        assert.equal(slot(copy(old,"toReversed"),0).cell.present,true)
        assert.equal(copy(old,"flat",0).frames[0].lo,O.call(expected,"flat",0).length)
        assert.deepEqual(list(old,COMPLETE),marked ? ["E"] : ["<F>"])
        assert.deepEqual(exact(array(U.clear(x))),marked ? ["E"] : [])
        assert.equal(U.clear(x).present,marked)
        checked++
    }
    return checked
}

const markers=[]
let holes=0
for (const mode of modes) {
    parent(mode)
    for (const held of [false,true]) {
        markers.push(await marker(mode,held))
        for (const replace of [true,false]) for (const path of held ? [false] : [true,false]) {
            await hole(mode,path,held,replace)
            holes++
        }
    }
}
console.log(JSON.stringify({markers,holes,parents:modes.length,target:target()}))
