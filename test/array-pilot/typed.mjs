import * as F from "../../src/array/facts.js"
import * as L from "../../src/array/lower.js"
import * as D from "../../src/array/describe.js"
import * as E from "../../src/array/evaluate.js"
import * as R from "../../src/array/rope.js"
import { LIMIT as M } from "../../src/array/coordinates.js"
import { union } from "../../src/array/evidence.js"
import { compareTrials } from "./decisions.mjs"
import { converted,end,rejected,repair } from "./twice.mjs"
import { array,apply,cell,edit,copy,slot,read,visible,shape,exact,contents,exported,bad,held,
    node,source,names,refs,e,f,k,part,WAIT,HOLE,PREFIX,ORDERED,COMPLETE } from "./fixture.mjs"

const scalar=x=>F.expected(x,F.NUMBER)
const string=x=>F.expected(x,F.STRING)
const typed=scalar(bad(e))
const capacity=source(22,"concat")
const intrinsic=source(23,"symbol")
const full=n=>node(R.span(n,HOLE))
const splice=(start,count=0)=>apply(array("A","B"),"splice",[start,count,"X"])
const width=x=>shape(copy(array(),"concat",x)).length
const admission=a=>shape(a,COMPLETE).admission
const count=a=>shape(a,ORDERED).count
const kind=origin=>origin==="concat" ? "ArrayCapacityExceeded" : "OperationInputFailed"

function error(origins) {
    if (origins===WAIT) return WAIT
    const [source]=origins
    return source ? {source,kind:kind(source)} : null
}
function code(x) {
    if (x===WAIT || x.blockers) return WAIT
    if (!F.failure(x)) return x.value
    const ids=refs(x)
    return {error:ids,kind:kind(ids[0]),skip:F.permission(x)}
}
function diagnostic(x) {
    if (x===WAIT || x.blockers) return WAIT
    return F.failure(x) ? error(refs(x)) : x.value
}

// Use the search's own comparison and select the producer's failure
// permission only if the comparison actually consumes it.
function compare(candidate,needle,directional) {
    const test=F.compare(candidate,needle,directional)
    if (typeof test==="boolean" || test===WAIT) return test
    const result=converted([F.visible(candidate),needle],directional ? F.NUMBER : F.BOOLEAN)
    result.origins=test
    return result
}

export function find(a,value,directional=false,reverse=false) {
    if (a.root) return a.root
    const needle=cell(value)
    if (!directional) {
        const hits=new Set()
        E.ask(a,{kind:D.MEMBERS,survival:true},E.scan,undefined,(index,b)=>{
            b.span.visitRuns(x=>{
                if (F.compare(x ?? HOLE,needle)===true) {
                    hits.add(index)
                    return false
                }
            })
        })
        if (hits.size===a.frames.length) return cell(true)
    }
    const n=shape(a).length
    if (n===WAIT) return WAIT
    let causes=[],pending=false
    for (let j=0;j<n;j++) {
        const i=reverse ? n-j-1 : j
        const result=compare(slot(a,i).cell,needle,directional)
        if (result===true) return cell(directional ? i : true)
        if (result===WAIT) {
            if (directional) return WAIT
            pending=true
        } else if (result!==false) {
            if (directional) return result
            causes.push(result)
        }
    }
    if (pending) return WAIT
    return causes.length ? converted(causes,F.BOOLEAN) : cell(directional ? -1 : false)
}

function schedules(delivered,ask) {
    const runs=new Map()
    for (const delivery of ["ready","synchronous","held","reverse","reject","never"]) {
        const value=delivery==="reject" ? bad(e) : cell(delivered)
        const events=delivery==="synchronous" ? ["callback.K"] : []
        events.push("issue","drained")
        if (delivery==="reverse") events.push("P","P.drained")
        if (["held","reject","reverse"].includes(delivery)) events.push("K","K.drained")
        const steps=new Map()
        let ready=delivery==="ready" || delivery==="synchronous",sibling=false
        for (const when of events) {
            ready ||= when==="K"
            sibling ||= when==="P"
            const row=ask(ready ? value : held())
            if (delivery==="reverse") row.siblingP=sibling ? code(bad(f)) : WAIT
            steps.set(when,row)
        }
        runs.set(delivery,steps)
    }
    return runs
}

function shared(input) {
    const old=array(typed,bad(e))
    const b=edit(old,"copyWithin",0,1,end(input))
    const x=slot(b,0).cell
    const q=find(array(7),x,true)
    return {old,x,q,after:splice(x).next,second:splice(q).next,
        record:{typed,ordinary:bad(e),r:splice(typed,x).direct.root}}
}

function copySlot({add}) {
    const {x,after}=shared(held())
    add("issue","E",diagnostic(x))
    add("issue","A",read(after,0))
    add("issue","veto",rejected(after))
    add("issue","admit",admission(after))
    add("issue","slice",exact(copy(after,"slice")))
    for (const value of [0,1,2,bad(f)]) {
        const {old,after}=shared(cell(value))
        const when=typeof value==="number" ? "L="+value : "reject"
        add(when,"repair",contents(repair(after)))
        add(when,"veto",rejected(after))
        add(when,"old",F.permission(slot(old,0).cell))
    }
    return schedules(2,L=>{
        const {x,after}=shared(L)
        return {leaf:refs(x),permission:F.permission(x),admit:admission(after),
            copied:exact(copy(after,"slice")),repair:contents(repair(after))}
    })
}

function permission({add}) {
    const {x,q}=shared(held())
    add("issue","text",visible(find(array("text"),q)))
    add("issue","width",width(q))
    add("issue","exact",error(refs(q)))
    add("issue","permission",F.permission(q))
    add("L=2","unplaced",shape(repair(shared(cell(2)).second)).length)
    add("issue","without q",visible(find(array("text"),x)))
    return schedules(2,L=>{
        const {x,q,second}=shared(L)
        return {miss:code(find(array("text"),q)),scalar:width(q),exact:refs(q),skip:rejected(second),
            plain:code(find(array("text"),x))}
    })
}

function record({add}) {
    const values=shared(held()).record
    const combined=record=>Object.values(record).reduce((s,x)=>union(s,x.origins),undefined)
    const consume=x=>contents(repair(edit(array("B"),"splice",x,0,"Y")))
    add("issue","record",error(names(combined(values))))
    for (const [name,x] of Object.entries(values)) {
        add("issue",name,diagnostic(x))
        add("issue",name==="r" ? "reuse" : "reuse "+name,consume(x))
        add("ready","plain "+name,consume(bad(e)))
    }
    for (const l of [0,2]) add("L="+l,"reuse",rejected(splice(shared(cell(l)).record.r).next))
    return schedules(2,L=>{
        const {record}=shared(L)
        const decisions=Object.values(record).map(x=>rejected(splice(x).next))
        return {exact:names(combined(record)),decisions:decisions.includes(WAIT) ? WAIT : decisions}
    })
}

function selection({add}) {
    function pick(K,inserted=string(bad(e))) {
        const next=edit(array(typed),"splice",end(K),0,inserted)
        const x=slot(next,0).cell
        return {x,a:copy(array(),"concat",x)}
    }
    const {x,a}=pick(held())
    add("issue","exact",diagnostic(x))
    add("issue","Boolean mismatch",visible(find(array(true),x)))
    add("issue","other direction",visible(find(array(x),true)))
    add("issue","admit",admission(a))
    add("issue","length",shape(a).length)
    add("issue","text",visible(find(array("text"),x)))
    for (const i of [0,1]) add("K="+i,"text",diagnostic(find(array("text"),pick(cell(i)).x)))
    const absent=copy(array(1),"with",typed,0)
    add("issue","absent copy",admission(pick(held(),absent.root).a))
    return schedules(1,K=>{
        const {x,a}=pick(K)
        return {exact:refs(x),admit:admission(a),Boolean:code(find(array(true),x)),
            String:code(find(array("text"),x))}
    })
}

function conversion({add,group}) {
    const convert=(y,domain)=>{
        const sibling=typeof y.value==="symbol" ? bad(intrinsic) : y
        return splice(converted([typed,sibling],domain))
    }
    for (const [label,y] of [["same",bad(e)],["distinct",bad(f)]]) {
        group(label)("issue","two controls",rejected(splice(typed,y).next))
        for (const [how,domain] of [["nested",F.NUMBER],["joined",F.STRING]]) {
            const put=group(label+"/"+how)
            const step=convert(y,domain)
            put("issue","one control",rejected(step.next))
            put("issue","direct",F.permission(step.direct.root))
            put("issue","repair",shape(repair(step.next)).length)
            put("issue","causes",exact(copy(step.next,"slice")))
        }
        group(label)("issue","both typed",rejected(convert(scalar(y)).next))
    }
    add("issue","new intrinsic failure",rejected(convert(cell(Symbol())).next))
    add("issue","healthy sibling",rejected(convert(cell(1)).next))
    return schedules(bad(f),K=>{
        const step=splice(typed,K),nested=convert(K,F.NUMBER)
        return {veto:rejected(step.next),one:rejected(nested.next),joined:rejected(convert(K,F.STRING).next),
            permission:F.permission(step.direct.root),exact:exact(nested.direct)}
    })
}

function nested({add}) {
    const parent={a:array(1,2),b:0}
    function capture(x) {
        const step=apply(parent.a,"splice",[scalar(x),0,"X"])
        const kept=step.write.changed ? {...parent,a:step.next} : parent
        const current={...kept,b:9}
        return {kept,current}
    }
    const {kept,current}=capture(held())
    add("issue","sibling",current.b)
    add("issue","new parent",kept!==parent)
    add("issue","new owner",kept.a!==parent.a)
    const {a}=capture(bad(e)).kept
    add("reject","intact",contents(a))
    add("reject","report",error(exact(a)))
    add("reject","repaired",error(exact(repair(a))))
    add("reject","captured",error(exact(a)))
    add("issue","noop",apply(parent.a,"fill",[0,0,0]).write.changed)
    add("K=0","insert",read(capture(cell(0)).current.a,0))
    add("reject","broad usable",!!a.root)
    return schedules(2,K=>{
        const {kept,current}=capture(K)
        return {identity:kept!==parent,child:kept.a!==parent.a,sibling:current.b,
            report:exact(kept.a),fixed:contents(repair(kept.a))}
    })
}

function authority({add,group}) {
    // Pure host demand. The kernel probes check actual authorization,
    // failure publication and the single invocation on the selected path.
    function issue(argument) {
        if (argument.blockers) return {calls:WAIT}
        let status
        function dispatch(x) {
            if (status) return 0
            if (F.failure(x)) { status=x;return 0 }
            return 1
        }
        const initial=dispatch(argument),old=status,again=dispatch(cell(7))
        status=undefined
        return {calls:[initial,again,dispatch(cell(7))],old}
    }
    for (const route of ["managed","external"]) {
        const {calls,old}=issue(typed),put=group(route)
        put("issue","call",calls[0])
        put("retry","blocked",calls[1])
        put("repair","invoke",calls[2])
        put("repair","prior",diagnostic(old))
        put("issue","default",issue(end(typed)).calls[0])
    }
    add("issue","logical push",shape(edit(array(),"push",typed)).length)
    return schedules(2,K=>({managed:issue(scalar(K)).calls,external:issue(scalar(K)).calls}))
}

function handoff({add}) {
    const fill=K=>apply(array(1,3),"fill",[1,K])
    const write=x=>edit(x,L.assignment,0,2)
    const first=fill(cell(0))
    add("delivery","received",exported(first.direct))
    const next=write(first.next)
    add("write","source",exported(next))
    add("write","captured",exported(first.direct))
    add("write","late lookup",read(next,0))
    function result(a) {
        const causes=exact(a)
        return causes===WAIT ? WAIT : causes.length ? {error:causes,kind:kind(causes[0]),skip:false} : exported(a)
    }
    return schedules(0,K=>{
        const {next,direct}=fill(K)
        return {captured:result(direct),current:result(write(next))}
    })
}

function length({add,group}) {
    const initial=()=>apply(array(),"concat",[held(),part(array("footer"))],{capacity,producer:k}).direct
    const resolve=n=>apply(array(),"concat",[part(full(n)),part(array("footer"))],{capacity,producer:k}).direct
    function extract(v) {
        if (v.root) return F.failed(v.root.origins,F.NUMBER)
        const n=shape(v).length
        return n===WAIT ? held(v.producer,F.OK|F.ORDINARY,F.NUMBER) : cell(n)
    }
    for (const n of [1,M-1,M]) {
        const put=group("length/"+n)
        const use=extract(initial())
        const early=find(array("text"),use)
        put("issue","mismatch",visible(early))
        put("issue","compatible",visible(find(array(2),use)))
        const a=resolve(n)
        put("P","actual overflow",!!a.root)
        put("P","default",visible(end(extract(a))))
        put("P","miss stands",visible(early))
        put("P","fresh",diagnostic(a.root ?? find(array("text"),extract(a))))
    }
    const marked=copy(array(),"concat",bad(e),part(array("footer")))
    add("reject","match",visible(find(array(2),extract(marked))))
    add("reject","admit",admission(marked))
    add("reject","prefix",shape(marked,PREFIX).count)
    add("issue","bare part",visible(find(array("text"),held())))
    return schedules(1,K=>{
        const x=extract(K.blockers ? initial() : resolve(F.failure(K) ? 1 : K.value))
        return {text:code(find(array("text"),x)),compatible:code(find(array(2),x)),
            extracted:code(x),scalar:width(x),fallback:visible(end(x))}
    })
}

function insertion({add}) {
    const options={bare:x=>x,int:scalar,default:end}
    for (const [name,filter] of Object.entries(options)) {
        const {next,direct,write}=splice(filter(held()))
        add("issue","count."+name,count(next))
        add("issue","published."+name,write.changed)
        add("issue","rank."+name,visible(find(next,"X",true)))
        const suffix=name==="default" ? "" : "."+name
        add("issue","length"+suffix,shape(next).length)
        add("issue","hit"+suffix,visible(find(next,"X")))
        add("issue","removed"+suffix,exported(direct))
        const failed=splice(filter(bad(e))).next
        add("reject",name+".indexed",contents(failed))
        add("reject",name+".rejection",rejected(failed))
    }
    add("issue","ignored count",contents(edit(array(1),"splice",1,typed,"X")))
    return schedules(2,K=>{
        const normal=splice(scalar(K)),total=splice(end(K))
        return {hit:code(find(normal.next,"X")),length:shape(normal.next).length,logical:count(normal.next),
            defaultHit:visible(find(total.next,"X")),defaultLength:shape(total.next).length,
            removed:exported(total.direct),index:visible(find(total.next,"X",true))}
    })
}

function deletion({add}) {
    const miss=source(32,"miss")
    const command=(op,K)=>apply(array("A"),op,[scalar(K),9],{miss})
    for (const [name,op] of [["assign",L.assignment],["delete",L.deletion]]) {
        const {next,write}=command(op,held())
        add("issue","length."+name,shape(next).length)
        add("issue","tail."+name,read(edit(next,"push","T"),-1))
        add("issue","write."+name,write.changed)
        add("reject","veto."+name,rejected(command(op,bad(e)).next))
    }
    add("issue","holes",apply(array(HOLE),L.deletion,[typed]).write.changed)
    add("issue","defaulted reset",shape(edit(array("A"),L.lengthWrite,end(bad(e)))).length)
    return schedules(2,K=>{
        const r=command(L.assignment,K),d=command(L.deletion,K)
        return {written:r.write.changed,deleted:d.write.changed,tail:read(edit(d.next,"push","T"),-1),
            n:shape(r.next).length,veto:K.blockers ? r.next.frames[0].mayReject ? WAIT : false :
                !!(r.write.flags&16 && F.veto(scalar(K)))}
    })
}

function copyRoot({add,group}) {
    function result(K) {
        const b=apply(array("A"),"with",[K,"X"],{miss:source(24,"miss")}).direct
        const empty=copy(b,"slice",0,0)
        const c=copy(array("A"),"slice",0,K)
        return {length:b.root ? code(b.root) : shape(b).length,empty:empty.root ?
            code({...empty.root,outcomes:F.failure(empty.root)?F.ORDINARY:F.OK|F.ORDINARY}) : error(exact(empty)),
            outside:c.root ? code(c.root) : read(c,1),root:b.root}
    }
    const current=result(scalar(held()))
    for (const q of ["length","empty","outside"]) add("issue",q,current[q])
    add("reject","root",diagnostic(result(typed).root))
    for (const [name,x] of [["error",bad(e)],["default",end(bad(e))]]) {
        const out=result(x)
        group(name)("issue","exists",out.length)
        group(name)("issue","outside",out.outside)
    }
    return schedules(2,K=>result(scalar(K)))
}

function search({add}) {
    function run(K) {
        const x=string(K),a=array(x,"X")
        return {forward:find(a,"X",true),back:find(a,"X",true,true),any:find(a,"X"),
            other:find(array(x,7),7,true)}
    }
    const values=run(held())
    for (const [q,z] of [["index","other"],["includes","any"],["rear","back"],["front","forward"]])
        add("issue",q,visible(values[z]))
    add("reject","causes",diagnostic(run(bad(e)).forward))
    add("reject","disjoint needle",visible(find(array(7),string(bad(e)))))
    return schedules("X",K=>Object.fromEntries(Object.entries(run(K)).map(([q,v])=>[q,code(v)])))
}

const drivers={copy:copySlot,permission,retirement:record,selection,converted:conversion,nested,authority,
    handoff,length,shape:insertion,delete:deletion,"copy-root":copyRoot,search}
export const typedPrograms={
    covers:id=>id.startsWith("typed-") && Object.hasOwn(drivers,id.slice(6)),
    run:x=>drivers[x.id.slice(6)](x)
}
if (import.meta.main) console.log(JSON.stringify(await compareTrials([typedPrograms],{only:process.argv[2]})))
