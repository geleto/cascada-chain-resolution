// Cross the §5.3 grammar with three policies. L0 computes all deadlines.
// Only complete supplied leaves cross into the candidate, never a verdict.
import assert from "node:assert/strict"
import * as O from "../reference/array-worlds/index.mjs"
import { leavesAtZero } from "../reference/array-worlds/grammar.mjs"
import { display } from "../reference/array-worlds/checks/helpers.mjs"
import * as F from "../../src/array/facts.js"
import { deletion } from "../../src/array/lower.js"
import { project } from "../../src/array/traversal.js"
import { apply,array,slot,read,copy,pull,shape,policies,exact,cell,bad,held,source,visible,names,
    part,p,k,HOLE,WAIT } from "./fixture.mjs"
import { find } from "./typed.mjs"

const axes={use:"direct selected text joined payload",field:"own sparse dense binding",
    member:"index rear includes",expansion:"flat flatLength",error:"deep",identity:"deleted",
    role:"flag refused refusedBy"}
function expected(c,policy) {
    const a=new O.Sequence([c],{policy})
    const v=O.traversal(a),flat=O.call(a,"flat",0),dense=O.call(a,"toReversed")
    return {direct:display(O.read(a,0)),selected:display(O.call(a,"at",-1)),own:O.call(a,"hasOwnAt",0),
        index:display(O.call(a,"indexOf",undefined)),rear:display(O.call(a,"lastIndexOf",undefined)),
        includes:display(O.call(a,"includes",undefined)),flat:display(O.query(flat)),flatLength:flat.length,
        deep:O.sources(O.query(a)),sparse:O.call(a,"slice").cells[0].present,dense:dense.cells[0].present,
        flag:display(dense.cells[0].flag),deleted:O.run(a,"delete",[0]).changed,
        text:display(O.call(a,"toString")),joined:display(O.call(a,"join")),refused:!!v.refused,
        refusedBy:O.sources(v.refused),binding:v.items[0]?.source.present,payload:display(v.items[0]?.value)}
}

const overlay=bad(source(10,"overlay"))
function capture(c) {
    const x=c.data
    const data=!c.present ? HOLE : c.loss ? F.marker(k,F.MISSING) :
        O.failed(x) ? x.skip ? F.expected(bad(k),F.NUMBER) : bad(k) :
        x instanceof O.Sequence ? {...part(array(...x.cells.map(capture))),value:x} : cell(x)
    return c.flag ? F.flag(data,overlay) : data
}

// Primitive conversions and default record text are captured host outcomes.
function text(x) {
    if (F.failure(x)) return visible(x)
    if (x.array) return x.array.frames[0].data.length ?
        Array.from({length:shape(x.array).length},(_,i)=>text(slot(x.array,i).use)).join(",") : ""
    return x.value==null ? "" : typeof x.value==="object" ? "[object Object]" : String(x.value)
}
function observe(x,policy) {
    const a=array(x),flat=copy(a,"flat",0),dense=slot(copy(a,"toReversed"),0).cell
    const v=project(a,policy),item=v.refused ? undefined : pull(v)
    const causes=exact(flat),t=text(slot(a,0).use)
    return {direct:read(a,0),selected:read(a,-1),own:slot(a,0).cell.present,
        index:visible(find(a,undefined,true)),rear:visible(find(a,undefined,true,true)),
        includes:visible(find(a,undefined)),flat:causes.length ? "<"+causes.join("+")+">" : null,
        flatLength:shape(flat).length,deep:exact(a),sparse:slot(copy(a,"slice"),0).cell.present,
        dense:dense.present,flag:dense.ownFailure ? visible(dense.ownFailure) : null,
        deleted:apply(a,deletion,[0]).write.changed,text:t,joined:t,refused:!!v.refused,
        refusedBy:v.refused ? names(v.evidence()) : [],binding:item?.source.present,
        payload:item && visible(item.value())}
}
function* sets(values,from=0,selected=[]) {
    if (selected.length) yield selected
    if (selected.length===3) return
    for (let i=from;i<values.length;i++) yield* sets(values,i+1,[...selected,values[i]])
}

function meet(a,b) {
    const result={}
    for (const key in a) result[key]=O.isDeepStrictEqual(a[key],b[key]) ? a[key] : WAIT
    return result
}

const full=process.argv.includes("--table")
const totals={leaves:0,sets:0,required:0,wait:0}
for (const policy of O.views) {
    const rows=[...leavesAtZero()].map((c,i)=>({controls:{i},result:expected(c,policy),leaf:capture(c)}))
    totals.leaves=rows.length
    const answers=new Map(rows.map(row=>[row.leaf,observe(row.leaf,policies[policy])]))
    for (const selection of sets(rows)) {
        totals.sets++
        const choices=selection.map(r=>r.leaf).reduce((x,y)=>F.choice(x,y,p))
        const found=F.reduceUses(choices,x=>answers.get(x),meet)
        const indexes=selection.map(x=>x.controls.i)
        for (const [axis,fields] of Object.entries(axes)) for (const field of fields.split(" ")) {
            const answer=O.specified(selection,x=>x[field],axis,O.isDeepStrictEqual)
            const ready=answer.timing===O.REQUIRED
            totals[ready?"required":"wait"]++
            assert.deepEqual(found[field],ready ? answer.value : WAIT,policy+"/"+indexes+"/"+field)
        }
        if (full) console.log(JSON.stringify({policy,indexes,found},(k,v)=>
            v===undefined ? "(undefined)" : Number.isNaN(v) ? "(NaN)" : v))
    }
}
assert.equal(totals.leaves,18)
assert.equal(totals.sets*19,totals.required+totals.wait)
// Holding a selector over whole uses also preserves pending provenance.
const one=held(k),two=held(p)
assert.equal(F.selected(F.choice(one,one,p)),one)
assert.equal(F.selected(F.choice(one,two,p)),WAIT)
console.log(JSON.stringify(totals))
