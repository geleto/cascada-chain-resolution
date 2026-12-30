// The L1 entry uses only the uncollapsed graph and inputs at this
// checkpoint. A live provider may substitute a proved equivalent link.
// Hosts, ownership decisions and continuation registration stay outside.
import * as D from "./describe.js"
import * as R from "./rope.js"
import { cellAt, extent, fixed, members } from "./layout.js"
import { transfer, version } from "./transfer.js"
import { DEEP, errorBound, shape } from "./observe.js"
import { WAIT, ORDERED, choice, selected, placementBlockers, failure, clear, scalar, HOLE } from "./facts.js"
import { block } from "./evidence.js"

export const scan={
    resolve:link=>link.issued,
    use:input=>input,
    slot:input=>input,
    context:operation=>operation,
    summary:(data,measure)=>R.fold(data,measure)
}

export function literal(data,view=ORDERED,gaps,rejection,producer) {
    return snapshot(version([fixed(data,gaps,rejection)],undefined,undefined,producer),view)
}

export function snapshot(value,view) {
    return D.link(Object.freeze({kind:D.ROPE,value,view}))
}

// The status write applies to the reached placement. The ordinary
// structural edit applies to the captured occupant, even on a later
// delivery. An unchanged pending placement already projecting this edit
// needs neither another selection nor a second identity decision.
export function repairPlacement(captured,description) {
    const use=clear(captured)
    const cleared=use!==captured
    if (use.array) {
        const {next,write}=transfer(use.array,description,[])
        return {placement:next===use.array ? use : {...use,array:next},
            changed:cleared || write.changed}
    }
    if (!use.repair && use.blockers && !scalar(use) && !failure(use))
        return {placement:{...use,repair:description},changed:cleared || WAIT}
    return {placement:use,changed:cleared}
}

export function issue(description,predecessor,uses,context) {
    // Descriptions are shared. Captures that cease to be needed together
    // need no second table. The removed port cannot reach the item list.
    const inputs=uses.slice()
    function bind(port,bindings) {
        return D.link(D.bind(description,predecessor,bindings,port,context))
    }
    const output=bind(description.port===D.RESULT ? D.RESULT : D.RECEIVER,inputs)
    const result=description.port===D.BOTH ?
        bind(D.RESULT,inputs.map((x,i)=>description.roles[i]===D.ITEM ? undefined : x)) :
        description.port===D.RESULT ? output : bind(D.RESULT,inputs)
    return {output,result}
}

export function counters() {
    return {questions:[0,0,0,0,0],nodes:[0,0,0,0,0,0],parts:0,slots:0,inputs:0}
}

// Postorder without recursive ascent through issuance history. A source
// already consumed by both ports can retire as soon as the step returns.
export function read(link,provider=scan,work) {
    const stack=[]
    let node=provider.resolve(link)
    while (node.kind!==D.ROPE) {
        stack.push(node)
        node=provider.resolve(node.predecessor)
    }
    if (work) work.nodes[D.ROPE]++
    let value=node.value, action, write, plan, item
    const view=node.view
    while (stack.length) {
        const current=stack.pop()
        const {description,inputs,context,port}=current
        if (work) {
            work.nodes[description.kind]++
            work.inputs+=inputs.length
        }
        const bindings=inputs.map((x,i)=>provider.use(x,description.roles[i]))
        const step=transfer(value,description,bindings,provider.context(context),provider.summary)
        value=port===D.RESULT ? step.direct : step.next
        action=step.action
        write=step.write
        plan=step.plan
        item=step.item
    }
    return {value,view,write,action,plan,item}
}

function at(v,i,rear,provider,work) {
    let answer
    for (const frame of v.frames) {
        if (work) work.slots++
        const x=provider.slot(cellAt(frame,i,rear))
        answer=answer ? choice(answer,x,v.selector) : x
    }
    return answer
}

function range(v,q,provider,work,take) {
    const {from=0,to=from+1,rear=false,ordered=false}=q
    if (to===from+1 && !take) {
        const cell=at(v,from,rear,provider,work),use=selected(cell)
        return {cell,use,blockers:use===WAIT ? placementBlockers(cell) : use.blockers}
    }
    const hi=Math.max(...v.frames.map(x=>x.hi))
    let blockers,stopped=false
    function emit(i,data) {
        if (!data.length) return
        if (work) work.parts++
        if (take(i,R.opaque(data))===false) stopped=true
    }
    const single=v.frames.length===1 && v.frames[0]
    if (single?.data && !single.movement) {
        const input=rear ? R.reverse(single.data) : single.data
        const part=R.restrict(input,from,Math.min(to,hi))
        // A decided pending payload can be published as its captured
        // version. A pending destination or presence needs a residual.
        R.visitRuns(part,(leaf,k,i)=>{
            const x=provider.slot(leaf ?? HOLE)
            if (x.choices || x.present===undefined) {
                blockers=block(blockers,placementBlockers(x))
                if (ordered) return false
            } else emit(from+i,R.span(k,x))
            return !stopped
        },0,false,(span,i)=>{
            emit(from+i,span)
            return !stopped
        })
    } else {
        const end=Math.min(to,hi)
        for (let i=from;i<end && !stopped;) {
            const cell=at(v,i,rear,provider,work)
            let step=end-i
            for (const f of v.frames) step=Math.min(step,extent(f,i,rear))
            if (cell.choices || cell.present===undefined) {
                blockers=block(blockers,placementBlockers(cell))
                if (ordered) break
            } else if (!cell.outside) emit(i,R.span(step,cell))
            i+=step
        }
    }
    return {blockers:stopped?undefined:blockers,stopped}
}

// No question authorizes publication or dispatch. A root failure,
// traversal refusal and a failed indexed use have different consumers.
export function ask(v,q,provider=scan,work,take) {
    if (work) work.questions[q.kind]++
    if (v.root) {
        const invalid=failure(v.root)
        const access=invalid ? {invalid:v.root} : {pending:v.root.blockers}
        if (q.kind===D.ERROR_BOUND && (q.observer ?? DEEP)===DEEP && q.whole!==false &&
            !q.from && q.to===undefined) {
            // A conditional root can choose between an invalid result and
            // an existing version that is itself certain to contain Error.
            const certain=invalid || v.frames.length && errorBound(v,q).has===true
            access.has=certain ? true : WAIT
            access.exact=invalid && !v.root.blockers ? v.root.origins : WAIT
        }
        return access
    }
    switch (q.kind) {
    case D.SHAPE:
        return shape(v,q.policy,q.threshold)
    case D.RANGE:
        return range(v,q,provider,work,take)
    case D.MEMBERS: {
        let blockers=v.selector
        for (const [index,part] of v.frames.entries()) {
            blockers=block(blockers,part.blockers)
            const kept=part.survivor
            if (q.survival && kept?.payload && take(index,{span:R.opaque(kept.data),
                front:kept.lo,lastFront:kept.hi,rear:part.lo-kept.hi-kept.data.length,
                lastRear:part.lo-kept.lo-kept.data.length,survival:true})===false) return {stopped:true}
            const open=members(part,b=>{
                if (work) work.parts++
                return take(index,{span:R.opaque(b.data),front:b.lo,lastFront:b.hi,rear:b.rear,lastRear:b.far})
            })
            if (open===false) return {stopped:true}
        }
        return {blockers}
    }
    case D.ERROR_BOUND:
        return errorBound(v,q)
    }
}

export function evaluate(link,q,provider=scan,work,take) {
    const {value}=read(link,provider,work)
    return ask(value,q,provider,work,take)
}
