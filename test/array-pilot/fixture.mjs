// Small captured inputs. A token names a placement occurrence, not the
// scalar or diagnostic visible at that placement.
import * as F from "../../src/array/facts.js"
import * as R from "../../src/array/rope.js"
import * as D from "../../src/array/describe.js"
import * as E from "../../src/array/evaluate.js"
import * as L from "../../src/array/lower.js"
import { version, transfer } from "../../src/array/transfer.js"
import { fixed } from "../../src/array/layout.js"
import { contribution, visitEvidence } from "../../src/array/evidence.js"
import { project } from "../../src/array/traversal.js"

export const {WAIT,ORDERED,PREFIX,COMPLETE,HOLE}=F
export const policies={ordered:ORDERED,prefix:PREFIX,complete:COMPLETE}
export const source=(id,name)=>contribution(id,name)
export const [e,f,g,w,k,j,p,q]=["E","F","G","W","K","J","P","Q"].map((name,i)=>source(i,name))
export const bad=name=>F.failed(name)
export const cell=x=>x?.present!==undefined || x?.choices ? x : F.payload(x)
export const held=(token=k,options=F.OK|F.ORDINARY,domain=F.ANY)=>F.held(token,domain,options)
export const node=(data,gaps,rejected)=>version([fixed(data,gaps,rejected)])
export function tree(values) {
    const out=new R.Builder()
    for (const x of values) out.append(R.span(1,cell(x)))
    return out.finish()
}
export const array=(...xs)=>node(tree(xs))
export const part=array=>({present:true,array})
export function apply(v,operation,inputs=[],ctx={}) {
    const desc=typeof operation==="string" ? L.lower(operation,inputs.length) : operation
    return transfer(v,desc,inputs.map(cell),ctx)
}
export const copy=(a,op,...args)=>apply(a,op,args).direct
export const edit=(a,op,...args)=>apply(a,op,args).next
export const slot=(a,i)=>E.ask(a,{kind:D.RANGE,from:i<0 ? -i-1 : i,rear:i<0})
export const read=(a,i)=>visible(a.root ?? slot(a,i).use)
export const shape=(a,policy,threshold)=>E.ask(a,{kind:D.SHAPE,policy,threshold})
export const bound=(a,options)=>E.ask(a,{kind:D.ERROR_BOUND,...options})
export const exact=a=>a.root ? refs(a.root) : names(bound(a).exact)
export function names(group) {
    if (group===WAIT) return WAIT
    const found=new Set()
    visitEvidence(group,name=>found.add(name))
    return [...found].sort()
}
export const refs=x=>x===WAIT || x.blockers ? WAIT : names(x.origins)
export function visible(x) {
    if (x===WAIT) return WAIT
    const selected=F.selected(x)
    if (selected===WAIT || selected.blockers) return WAIT
    return F.failure(selected) ? "<"+names(selected.origins).join("+")+">" : selected.value
}
export function contents(a,sparse=false) {
    if (a.root) return visible(a.root)
    const n=shape(a).length
    if (n===WAIT) return WAIT
    const xs=Array(n)
    for (let i=0;i<n;i++) {
        const {cell,use}=slot(a,i)
        if (sparse && !cell.present) continue
        const value=visible(use)
        if (value===WAIT) return WAIT
        xs[i]=value
    }
    return xs
}
export function exported(a) {
    const failures=exact(a)
    if (failures===WAIT) return WAIT
    if (failures.length) return "<"+failures.join("+")+">"
    return contents(a,true)
}

export function pull(view,sent=[],end=Infinity,first=0) {
    if (view===WAIT) return WAIT
    if (view.refused) return {refused:true,causes:names(view.evidence())}
    let result
    view.offer(first,end,sent,x=>{ result=x; return false })
    if (result) sent.push(result.binding)
    return result ?? (view.count===sent.length ? null : WAIT)
}

export function list(a,view=ORDERED,limit=Infinity) {
    const projection=project(a,view)
    if (projection===WAIT) return WAIT
    if (projection.refused) return names(projection.evidence())
    const sent=[],items=[]
    while (items.length<limit) {
        const step=pull(projection,sent)
        if (!step) break
        if (step===WAIT || step.loop.index0===WAIT) return WAIT
        items.push(step)
    }
    return items.sort((a,b)=>a.rank-b.rank).map(i=>visible(i.value()))
}
