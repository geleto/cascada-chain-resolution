// Migration annotations for the existing catalogue. Keep these out of the
// independent expectation, historical digest and Gate A selection.
import assert from "node:assert/strict"

const access="how-decisions-depend-on-each-other"
const write="bounded-assignment-and-deletion"
const release="input-lifetimes"
const typed="typed-handoff"
const reader="cursor-and-view-selection"
const errors="boolean-and-exact-error-queries"
const actions="conversion-and-the-adapter"
const capacity="late-capacity-proof"
const policy="method-ordered"
const projection="scatter-storage-and-projection"
const parent="child-mutation-and-wider-authority"
const placement="what-a-version-preserves"
const prepare="issue-and-dispatch"
const open="where-the-rules-differ"
const methods=new Set(["at","push","unshift","pop","shift","concat","slice","with","splice",
    "toSpliced","reverse","toReversed","fill","copyWithin","includes","indexOf","lastIndexOf",
    "join","toString","sort","toSorted","flat","resize","growTo","trimTo","growBy","trimBy","setAt",
    "deleteAt","hasOwnAt","lengthAtLeast","lastOffsetOf","sliceCount","fillCount","copyWithinCount",
    "loopLength","repair"])
const command={
    read:"reading-a-version",has:errors,errors,poisoned:placement,export:"consumer-policies",
    same:"publishing-a-version",capture:placement,move:placement,set:write,delete:write,open:reader,
    pull:reader,grant:reader,close:reader,flag:placement,missing:open,entry:open,lengthKey:write,receive:typed,
    repairCall:parent,scoped:parent,foo:prepare,save:actions
}
const boundary={
    origins:placement,markers:open,release,handoff:typed,descriptor:"what-does-a-settled-call-cost",
    cursor:reader,hasError:errors,getErrors:errors,snapshot:"consumer-policies",
    authority:parent,preparer:actions,host:actions,alias:release,issuer:open
}

function driver(row) {
    if (!row.gate) return
    const {id,kind}=row
    if (kind==="ordinary") return "compare"
    if (kind==="isolated" || id==="two-engines" || id==="retired-capacity") return "capacity"
    if (kind!=="future" || id==="shared-gc") return "lifetime"
    if (id==="fixed" || id.startsWith("guaranteed-moving-")) return "movement"
    if (/^typed-(twice-|ordinary-start-)/.test(id)) return "twice"
    return id.startsWith("typed-") ? "typed" : "projections"
}

function future(r,link) {
    switch (r.clause) {
    case "D31": return link("positional-methods")
    case "D32":
        link(typed)
        if (/^typed-(uses|delete|copy|nested|authority)/.test(r.id)) link(write)
        if (/^typed-(twice|ordinary-start|shape)/.test(r.id)) link("method-splice")
        if (r.id==="typed-length") link(capacity)
        if (r.id==="typed-search") link("method-includes")
        if (r.id==="typed-authority") link(actions)
        return
    case "D30": link(write);return link("publishing-a-version")
    case "D33": link(policy);return link(reader)
    case "D28": return link("method-looplength")
    case "D11": return link(open)
    case "D26": return link(projection)
    case "D12": return link(capacity)
    case "§5.8": return link(release)
    case "§7.1": return link(prepare)
    case "§6.routes": link(projection);return link("one-cut-two-outputs")
    }
    assert.fail("Unmapped future contract "+r.id)
}

const source={ordinary:"replay",isolated:"isolated",boundary:"boundary",release:"boundary",future:"future"}
export function port(row,p) {
    const {id,kind,clause,gate,firstLive}=row
    const rules=new Set()
    const link=anchor=>{
        assert(anchor,id+" lacks a transfer")
        rules.add("array-engine-architecture.md#"+anchor)
    }
    function select(op) {
        const name=op.replace(/!$/,"")
        if (methods.has(name)) link("method-"+name.toLowerCase())
        else link(Object.hasOwn(command,name) && command[name])
    }
    for (const group of [p?.commands,p?.parked,...Object.values(p?.before ?? {}),...Object.values(p?.after ?? {})])
        for (const [,op,,key] of group ?? []) {
            select(op)
            if (op==="set" && key==="length") select("resize")
        }
    if (kind==="future") {
        future(row,link)
        if (p.method) select(p.method)
        // Equivalence expressions and setup strings also include the
        // method the alternative is being compared with.
        for (const [,op] of JSON.stringify(p.setup ?? "").matchAll(/\b([a-zA-Z]+)!?\(/g))
            if (methods.has(op)) select(op)
    }
    if (kind==="boundary" || kind==="release") link(boundary[id.split("-")[0]])
    if (clause==="D24") link("method-definitions")
    if (clause==="D12" || kind==="isolated") link(capacity)
    if (clause==="D26") link(projection)
    if (clause==="D33") link(reader)
    if (clause==="D32") link(typed)
    if (clause==="D23") link("publishing-a-version")
    if (clause==="§5.4" || clause==="§5.7") link("coordinate-arithmetic")
    if (clause==="D17") link(access)
    if (clause==="E8") link(actions)
    assert(rules.size && source[kind],id)
    const selected=driver(row)
    const due={
        4:"pure decisions, issued effects and timing against L0",
        5:"incremental parity, work and release on the same selections",
        6:"live commands, host effects, public checkpoints and controls",
    }
    if (firstLive===3) due[3]=gate ? "Gate A group "+gate : "separate kernel control"
    return {
        expectation:"node test/array-worlds/"+source[kind]+".mjs "+(kind==="future"?"":"--case ")+id,
        rules:[...rules], pilot:selected && "test/array-pilot/"+selected+".mjs",due
    }
}
