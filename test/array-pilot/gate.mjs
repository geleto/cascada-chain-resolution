// Phase 2 reconciliation only. No kernel command is selected here.
import assert from "node:assert/strict"
import { closeSync,openSync,readFileSync,writeSync } from "node:fs"
import { compareTrials } from "./decisions.mjs"
import { compare, pilots } from "./compare.mjs"
import { moving } from "./movement.mjs"
import { twice } from "./twice.mjs"
import { projections } from "./projections.mjs"
import { typedPrograms } from "./typed.mjs"
import { producers,sparseTrials } from "./capacity.mjs"
import { lifetimes,boundaries,gcTest } from "./lifetime.mjs"

const source=new URL("../array-worlds/phases.json",import.meta.url)
const total=(obj,prop)=>Object.values(obj).reduce((a,b)=>a+(b[prop]??0),0)
const visits=stats=>Object.values(stats).reduce((a,b)=>a+b,0)
const fields=["exact","requiredWait","sampleMatch","sampleWait","optional","conservative","unsound","late"]

export async function gate(ledger) {
    const map=pilots()
    const {gate,sections}=JSON.parse(readFileSync(source))
    const future=await compareTrials([moving,twice,projections,typedPrograms,producers,lifetimes],{ledger})
    const live=await boundaries(ledger)
    const probes={...future,...live}
    assert.equal(Object.keys(future).length,gate.byKind.future)
    assert.equal(Object.keys(live).length,gate.byKind.boundary+gate.byKind.release)
    const sparse=sparseTrials(ledger)
    const {summary:ordinary,groups}=compare({ledger})
    const byGroup=[]
    for (const g of sections.gate) {
        const items=Object.fromEntries(Object.entries(probes).filter(([id])=>map.get(id)===g.group))
        const common=groups[g.group],extra=g.group===7 ? sparse : undefined
        const ids=Object.keys(items).length+(common?.ids??0)+(extra?.ids??0)
        const modeled=total(items,"variants")+(common?.variants??0)+(extra?.variants??0)
        const effects=(common?.effects??0)+(extra?.effects??0)
        const questionVisits=total(items,"checks")+total(items,"refined")+
            visits(common?.questions??{})+(extra?.questions??0)
        const openDeadlines=common?.open??0
        const row={group:g.group,ids,modeled,questionVisits,effects,openDeadlines}
        for (const [key,n] of Object.entries(row)) assert.equal(n,g[key],key+" in group "+g.group)
        byGroup.push(row)
    }
    const verdicts=Object.fromEntries(fields.map(name=>[name,
        (ordinary.questions[name]??0)+(ordinary.effectFields[name]??0)+(sparse[name]??0)+total(probes,name)]))
    const controls=total(probes,"controls")
    const effectFields=visits(ordinary.effectFields)+2*sparse.effects
    assert.equal(visits(verdicts),gate.questionVisits+controls+effectFields)
    return {byGroup,verdicts,controls,effectFields,readerOrders:ordinary.orders,
        pendingGC:await gcTest(map)}
}

if (import.meta.main) {
    // The full campaign keeps a separate checkpoint ledger. Direct CLI
    // use can stream the same records to stdout before the final totals.
    const [, , option, file]=process.argv
    const fd=option==="--ledger" && file ? openSync(file,"w") : undefined
    try {
        const ledger=option!=="--ledger" ? undefined : fd===undefined ?
            x=>console.log(JSON.stringify(x)) : x=>writeSync(fd,JSON.stringify(x)+"\n")
        console.log(JSON.stringify(await gate(ledger)))
    } finally {
        if (fd!==undefined) closeSync(fd)
    }
}
