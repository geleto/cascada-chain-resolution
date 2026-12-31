// Pure consumers of the four questions. Access, selection and the
// comparison's own failure permission are independent decisions.
import * as D from "./describe.js"
import * as F from "./facts.js"
import { selection } from "./coordinates.js"
import { GAPS, STRUCTURE } from "./observe.js"

const {WAIT,HOLE,payload}=F
const result=x=>x===WAIT ? WAIT : payload(x)
const loss=(ask,from=0,to=Infinity)=>ask({kind:D.ERROR_BOUND,observer:GAPS,from,to,whole:false})

function converted(uses,domain) {
    return F.failures(uses,domain).result
}

function compare(candidate,needle,directional) {
    const test=F.compare(candidate,needle,directional)
    if (typeof test==="boolean" || test===WAIT) return test
    const use=converted([F.visible(candidate),needle],directional ? F.NUMBER : F.BOOLEAN)
    use.origins=test
    return use
}

// An actual occurrence must be eligible in every layout. Its final
// coordinate can remain unknown. A choice of unrelated possible matches
// is never promoted to an unconditional hit.
function witness(ask,needle,start) {
    const hits=new Set()
    const {stopped}=ask({kind:D.MEMBERS,survival:true},(index,b)=>{
        if (hits.has(index)) return
        b.span.visitRuns((x,k,i)=>{
            const eligible=start<0 ? b.lastRear+b.span.length-i-k < -start : b.front+i+k-1>=start
            if (eligible && F.compare(x ?? HOLE,needle)===true) {
                hits.add(index)
                return false
            }
        })
        if (hits.size===b.alternatives) return false
    })
    return stopped
}

function visit(ask,from,to,rear,take) {
    return ask({kind:D.RANGE,from,to,rear,placements:true},(i,span)=>
        span.visitRuns((x,k,j)=>take(x ?? HOLE,i+j,k)))
}

function search(ask,size,op,needle,start) {
    const bool=op===D.INCLUDES,rear=op===D.LAST || op===D.LAST_OFFSET
    const domain=bool ? F.BOOLEAN : F.NUMBER
    const miss=payload(bool ? false : -1)
    const n=size.length
    if (start && (start.blockers || F.failure(start))) {
        const gaps=loss(ask)
        if (gaps.has===true) return F.failure(start) ? converted([start],domain) : WAIT
        if (gaps.has===WAIT || n===WAIT) return WAIT
        let needed=false
        visit(ask,0,n,false,x=>{
            const test=F.compare(x,needle,!bool)
            if (test!==false) {
                if (test!==WAIT || !needed) needed=test===WAIT ? WAIT : true
                return needed!==true
            }
        })
        if (!needed) return miss
        if (needed===WAIT || start.blockers || needle.blockers) return WAIT
        return converted([start,needle],domain)
    }
    const anchor=start ? Math.trunc(start.value) || 0 : rear ? Infinity : 0
    if (bool && witness(ask,needle,anchor)) return payload(true)
    if (n===WAIT && (rear ? start : anchor<0)) return WAIT
    const width=n===WAIT ? size.lo : n
    const {i,first}=selection(width,anchor)
    const end=anchor<0 ? width+anchor+1 : Math.min(width,anchor+1)
    const from=rear ? Math.max(0,width-end) : i
    let answer,pending=false
    const failures=[]
    visit(ask,from,width,rear,(x,j)=>{
        const test=compare(x,needle,!bool)
        if (test===false) return
        if (test===true) answer=bool ? payload(true) : op===D.LAST ?
            n===WAIT ? WAIT : payload(n-1-j) : payload(j)
        else if (!bool) answer=test
        else if (test===WAIT) pending=true
        else failures.push(test)
        if (answer) return false
    })
    if (answer) return answer
    if (pending) return WAIT
    if (n===WAIT) {
        // A variable tail cannot change a miss if every possible
        // comparison misses. Repeating an already owed failed use also
        // preserves a Boolean obstruction, including its permission.
        visit(ask,Math.max(width,from,rear ? 0 : anchor),size.hi,rear,x=>{
            const stable=F.reduceUses(x,cell=>{
                if (cell.outside) return true
                const test=compare(cell,needle,!bool)
                return test===false || bool && test!==true && test!==WAIT && failures.some(y=>F.agrees(test,y))
            },(a,b)=>a&&b)
            if (!stable) {pending=true;return false}
        })
        if (pending) return WAIT
    }
    // Gaps participate in a miss only. A container rejection, a deep
    // member's cause or a type-excluded failure has no comparison here.
    const last=anchor<0 ? n+anchor+1 : Math.min(n,anchor)
    const gaps=n===WAIT ? loss(ask,rear ? 0 : anchor) : rear ? last>=0 && loss(ask,0,last) : loss(ask,first)
    if (gaps.exact===WAIT) return WAIT
    if (gaps.exact) failures.push(F.failed(gaps.exact))
    return failures.length ? converted(failures,domain) : miss
}

// Conversion and string-size enforcement belong to the adapter. A
// converted separator can fail before any element conversion is needed.
function text(ask,size,separator,sink) {
    if (size.lo>=2 && separator && F.failure(separator)) return converted([separator],F.STRING)
    if (size.length===WAIT) return WAIT
    const n=size.length
    if (n<2 || !separator || separator.value===undefined && !separator.blockers) separator=payload(",")
    if (separator.blockers) return WAIT
    const errors=[],runs=[]
    let pending=false
    visit(ask,0,n,false,(x,i,k)=>{
        const use=F.selected(x)
        const value=use===WAIT || use.blockers ? WAIT : F.failure(use) ? use : sink.convert(use)
        if (value===WAIT || value.blockers) pending=true
        else if (F.failure(value)) errors.push(value)
        else if (!pending && !errors.length) runs.push({text:value.value,count:k})
        if (pending || errors.length) runs.length=0
    })
    const gaps=loss(ask)
    if (pending || gaps.exact===WAIT) return WAIT
    if (gaps.exact) errors.push(F.failed(gaps.exact))
    return errors.length ? converted(errors,F.STRING) : sink.assemble(separator.value,runs)
}

export function observe(ask,policy,description,inputs,sink) {
    const {operation:op,roles}=description
    const [arg,start]=inputs.slice(0,roles.length)
    const size=ask({kind:D.SHAPE,policy:op===D.LOOP_LENGTH ? policy : undefined,
        threshold:op===D.AT_LEAST ? arg?.value : undefined})
    if (size.invalid || size.pending) return size.invalid ?? WAIT
    switch (op) {
    case D.INCLUDES: case D.FIRST: case D.LAST: case D.LAST_OFFSET:
        return search(ask,size,op,arg ?? payload(undefined),start)
    case D.TEXT:
        return text(ask,size,arg,sink)
    case D.LOOP_LENGTH:
        if (policy===F.COMPLETE && size.admission===false) {
            const {exact}=ask({kind:D.ERROR_BOUND,observer:STRUCTURE})
            return exact===WAIT ? WAIT : F.failed(exact,F.NUMBER)
        }
        return result(size.count)
    case D.AT_LEAST:
        if (arg?.blockers) return WAIT
        if (arg && F.failure(arg)) return converted([arg],F.BOOLEAN)
        return result(arg?.value===undefined ? false : size.enough)
    case D.AT: case D.OWN: {
        const own=op===D.OWN
        if (arg && (arg.blockers || F.failure(arg))) {
            let needed=false
            const empty=payload(undefined)
            visit(ask,0,size.hi,false,x=>{
                const test=own ? x.present===undefined ? WAIT : !x.present : F.compare(x,empty)
                if (test===true) return
                needed=test===WAIT ? WAIT : true
                return needed!==true
            })
            if (!needed) return payload(own ? false : undefined)
            if (arg.blockers || needed===WAIT) return WAIT
            return converted([arg],own ? F.BOOLEAN : F.ANY)
        }
        const index=Math.trunc(arg?.value) || 0,rear=index<0
        const hit=ask({kind:D.RANGE,from:rear ? -1-index : index,rear})
        return own ? result(hit.cell.present ?? WAIT) : hit.use
    }
    }
}
