import * as F from "../../src/array/facts.js"
import * as L from "../../src/array/lower.js"
import { agree } from "../../src/array/observe.js"
import { bad,array,apply,copy,edit,exported,read,exact,shape,refs,held,e,f,k,p,WAIT } from "./fixture.mjs"
import { compareTrials } from "./decisions.mjs"

const expected=x=>F.expected(x,F.NUMBER)
export const converted=(x,domain)=>F.failures(x,domain).result
export const end=x=>F.expected(x,F.NUMBER,F.payload(0))
export const rejected=a=>agree(a.frames.map(b=>!!(b.certainRejection || b.rejection)))
export const recovery=a=>agree(a.frames.map(b=>b.mayLose || b.gapChoice ? WAIT : !!b.gaps))
export const repair=a=>edit(a,L.repair)

function diagnosed(ids) {
    if (ids===WAIT) return WAIT
    const codes=ids.map(error=>({error}))
    return codes.length===1 ? codes[0] : codes
}

export function use(start,count) {
    const source=array("A","B")
    const first=apply(source,"splice",[start,count,"X"])
    const r=first.direct.root
    const b=edit(array("B"),"splice",r,0,"Y")
    const clean=copy(b,"slice")
    const has=F.failure(r) ? true : r.blockers ? WAIT : false
    return {a:first.next,r,b,clean,has,source}
}

function successive({id,variant,add}) {
    const ordinary=id.startsWith("typed-ordinary")
    const typedCount=!id.includes("-bare-")
    const result=id.endsWith("-ok") ? F.payload(1) : bad(id.endsWith("-E") ? e : f)
    const start=ordinary ? bad(e) : expected(bad(e))
    const count=value=>typedCount ? expected(value) : value
    // This L0 family declares S in {0,1,E,F}. The unrestricted control
    // (including the end) is checked separately in agreement.mjs.
    const S={...held(k),maximum:1},P=count(held(p))
    const order=variant.split(","),last=order.at(-1)
    const stage=order.length>1 ? "S" : "issue"
    const settled=use(start,count(result))
    const early=last==="P" ? use(start,P) : settled
    add(stage,"r.has",early.has)
    if (last==="P") add(stage,"r.exact",diagnosed(refs(early.r)))
    if (ordinary) {
        if (order.length>1) add("issue","a.gap",recovery(use(S,P).a))
        if (last==="S") {
            const live=use(S,count(result))
            add("P","a.rejected",rejected(live.a))
            add("P","b.gap",recovery(live.b))
            add("P","r.has",live.has)
            if (F.failure(result)) add("P","r.permission",F.permission(live.r))
            add("P","r.exact",diagnosed(refs(live.r)))
        } else {
            add(stage,"r.permission",F.permission(early.r))
            add(stage,"b.gap",recovery(early.b))
            add(stage,"a.rejected",rejected(early.a))
        }
    } else {
        add("issue","a.rejected",rejected(early.a))
        add("issue","a.edited",early.a.frames[0].data!==early.source.frames[0].data)
        add("issue","b.0",read(early.b,0))
        add("issue","r.permission",F.permission(early.r))
        add("issue","clean",exported(early.clean))
    }
    const {a,r,b,clean}=settled
    add(last,"r.exact",diagnosed(refs(r)))
    add(last,"r.permission",F.permission(r))
    add(last,"a.rejected",rejected(a))
    add(last,"a.gap",recovery(a))
    add(last,"b.rejected",rejected(b))
    add(last,"b.gap",recovery(b))
    const causes=exact(clean)
    add(last,"clean.export",causes.length ? diagnosed(causes) : exported(clean))
    add(last,"repair.b",shape(repair(b)).length)
    add(last,"repair.a",Number(rejected(repair(a))))
    add(last,"refilter",rejected(edit(array("B"),"splice",expected(r),0,"Y")))
    add(last,"default",exported(edit(array("B"),"splice",end(r),0,"Y")))
}

export const twice={covers:id=>/^(typed-twice-|typed-ordinary-start-)/.test(id),run:successive}
if (import.meta.main) console.log(JSON.stringify(await compareTrials([twice])))
