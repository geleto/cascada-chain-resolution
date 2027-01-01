// The L1 entry uses only the uncollapsed graph and inputs at this
// checkpoint. A live provider may substitute a proved equivalent link.
// Hosts, ownership decisions and continuation registration stay outside.
import * as D from "./describe.js"
import * as R from "./rope.js"
import { cellAt, extent, fixed, members, mapLayout } from "./layout.js"
import { transfer, version, inheritsWidth, widthCut, cutSource, widthStep } from "./transfer.js"
import { DEEP, errorBound, shape } from "./observe.js"
import { WAIT, ORDERED, choice, reduceUses, selected, needsSelection, placementBlockers, failure, clear, scalar, HOLE, projectedArray, options, SKIP } from "./facts.js"
import { project } from "./traversal.js"
import { block } from "./evidence.js"
import { LIMIT } from "./coordinates.js"
import { through } from "./width.js"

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

const controls=(description,inputs)=>inputs.map((x,i)=>description.roles[i]===D.ITEM ? undefined : x)
export const plainWidth=q=>q?.kind===D.SHAPE && !q.cursor && !q.policy

// Keep only the operand that can refine this scalar step. In particular
// push and unshift consume their arity here, never their payloads.
export function widthOperand({description,inputs,port,context},provider) {
    const {operation,counted}=description
    const [a,b]=inputs
    if (operation===D.SELECT && a && b && !a.blockers && !a.link && !a.choices &&
        !failure(a) && a.value===0 && provider.use(a,D.CONTROL).value===0 &&
        !b.link && !b.choices && !(options(b)&SKIP) && !(b.blockers && failure(b)))
        return {operation,counted,role:D.CONTROL,input:b}
    if (operation===D.JOIN && inputs.length===1 && !provider.context(context)?.producer)
        return {operation,role:D.PART,input:a,context}
    if (port!==D.RECEIVER) return
    if (operation===D.TAKE_FIRST || operation===D.TAKE_LAST) return {operation,amount:-1}
    if (operation===D.APPEND || operation===D.PREPEND)
        return {operation,amount:inputs.length,context}
    if (operation===D.GROW || operation===D.TRIM || operation===D.RESIZE)
        return {operation,counted,role:D.CONTROL,input:a,context}
}

// Resolve the delivered operand before deciding whether its effective
// input is a shared scalar projection or still needs a full classification.
export function widthInput(operand,provider,work) {
    if (!operand.input) return
    if (work) work.inputs++
    return provider.use(operand.input,operand.role)
}

export function measureWidth(operand,use,provider,work) {
    if (use?.link) use={...use,array:read(use.link,provider,work).value}
    else if (use?.array && provider.slot!==scan.slot) use=nested(use,substitutions(provider))
    const result=widthStep(operand,use)
    result.room=Math.min(LIMIT,through(result.low,LIMIT))
    if (result.room<LIMIT) result.capacity=provider.context(operand.context)?.capacity
    return result
}

// A shape query can skip a width-preserving tail. After crossing
// the first edit which needs other facts, resolve all of its suppliers.
function widthSource(link,provider,work) {
    for (;;) {
        const node=provider.resolve(link)
        if (node.kind===D.ROPE || !inheritsWidth(node)) return link
        if (work) work.nodes[node.description.kind]++
        link=node.predecessor
    }
}

// A residual owns only its remaining placements. Keep the original
// coordinate system with empty spans so subsequent restrictions compose.
function retainedRange(link,q,provider) {
    const node=provider.resolve(link)
    if (node.kind!==D.ROPE) return link
    const {value:v,view}=node.projection ?? node
    if (v.root || v.local || v.inputs || v.frames.some(f=>!f.data || f.movement)) return link
    const {from=0,to=from+1,rear}=q
    const frames=v.frames.map(({data})=>{
        const n=data.length,a=Math.min(n,from),b=Math.min(n,to)
        const lo=rear ? n-b : a,hi=rear ? n-a : b
        return fixed(R.join(R.join(R.span(lo),R.restrict(data,lo,hi)),R.span(n-hi)))
    })
    return provider.link({kind:D.ROPE,value:version(frames,v.selector,undefined,v.producer),view})
}

// A parked width reader can drop the entire width-preserving tail.
export function retained(link,q,provider) {
    if (q.kind===D.RANGE) return retainedRange(link,q,provider)
    if (!plainWidth(q)) return link
    link=widthSource(link,provider)
    const cuts=[]
    let node=provider.resolve(link)
    while (node.kind!==D.ROPE && widthCut(node)) {
        cuts.push(node)
        node=provider.resolve(node.predecessor)
    }
    if (!cuts.length || node.kind!==D.ROPE) return link
    const source=node.projection ?? node
    const value=cutSource(source.value)
    if (!value) return link
    let predecessor=provider.link({kind:D.ROPE,value,view:source.view})
    while (cuts.length) {
        const cut=cuts.pop()
        predecessor=provider.link({...cut,predecessor,inputs:controls(cut.description,cut.inputs)})
    }
    return predecessor
}

export function issue(description,predecessor,uses,context,link=D.link) {
    // Descriptions are shared. Captures that cease to be needed together
    // need no second table. The removed port cannot reach the item list.
    const inputs=uses.slice(0,description.roles.length)
    // One possible local overflow, even if the two ports are adopted
    // separately. The key owns no placements or inserted payloads.
    const shared=description.port===D.BOTH && inputs.length>2 ? {} : undefined
    function bind(port,bindings) {
        return link(D.bind(description,predecessor,bindings,port,context,shared))
    }
    const output=bind(description.port===D.RESULT ? D.RESULT : D.RECEIVER,inputs)
    const result=description.port===D.BOTH ?
        bind(D.RESULT,controls(description,inputs)) :
        description.port===D.RESULT ? output : bind(D.RESULT,inputs)
    return {output,result}
}

export function counters() {
    return {questions:[0,0,0,0,0],nodes:[0,0,0,0,0,0],parts:0,slots:0,inputs:0}
}

function nested(use,capture) {
    return use.array ? projectedArray(use,capture(use.array)) : use
}

// Placement substitution belongs below the questions and the edits.
// Map lazily, so a provider never has to resolve the rest of a literal
// just to answer a point. No settlement is retained on the issued link.
function substitutions(provider) {
    if (provider.slot===scan.slot) return value=>value
    // A provider describes one checkpoint. A repeated child, including
    // a back edge, must see the same capture. Weak keys let spent ranges
    // go even while a deferred projection still needs this substitution.
    const versions=new WeakMap(),frames=new WeakMap()
    function slot(x) {
        const use=provider.slot(x ?? HOLE)
        if (use.choices) return reduceUses(use,item=>nested(provider.slot(item),capture),choice)
        // Unresolved placement roles are distinct from an unsettled
        // payload at a known position. A later delivery may be a marker.
        if (use.present===undefined && use.blockers && use.mayMark===undefined)
            return {...nested(use,capture),mayMark:true}
        return nested(use,capture)
    }
    const map=data=>R.transform(data,slot,true)
    function capture(value) {
        if (versions.has(value)) return versions.get(value)
        const result={...value}
        versions.set(value,result)
        result.frames=value.frames.map(f=>{
            if (!frames.has(f)) frames.set(f,mapLayout(f,map,slot))
            return frames.get(f)
        })
        return result
    }
    return capture
}

// Discover a dependency before evaluating either side of a fork. A
// linked operand and the receiver may reach the same predecessor even
// if neither is itself the other's input. Share that job at this
// checkpoint only. A linear history needs no table of versions.
export function read(link,provider=scan,work,demand,batch) {
    if (plainWidth(demand)) link=widthSource(link,provider,work)
    const stack=[],order=[]
    const capture=substitutions(provider)
    let shared
    // Adjacent scalar readers often ask about successive versions.
    // Only the preceding projection is available, during this delivery.
    // Keep the ordinary supplier path for lazy slot substitutions.
    const prior=batch?.last
    function visit(target) {
        if (prior && prior.target===target && prior.provider===provider) return prior
        const found=shared?.get(target)
        if (found) return found
        const node=provider.resolve(target)
        const job={target,node}
        if (node.kind===D.ROPE) {
            if (work) work.nodes[D.ROPE]++
            job.result=node.projection ?? {value:capture(node.value),view:node.view}
        } else {
            const {description,inputs}=node
            job.bindings=inputs.map((x,i)=>{
                if (x===undefined) return
                const input=provider.use(x,description.roles[i])
                if (input.link) shared ??= new Map()
                return input
            })
            job.index=0
            stack.push(job)
        }
        shared?.set(target,job)
        return job
    }
    const root=visit(link)
    while (stack.length) {
        const job=stack.at(-1)
        if (!job.source) {
            job.source=visit(job.node.predecessor)
            continue
        }
        if (job.index<job.bindings.length) {
            const i=job.index++,input=job.bindings[i]
            if (input?.link) (job.children ??= [])[i]=visit(input.link)
            else if (input && provider.slot!==scan.slot)
                job.bindings[i]=input.choices ? reduceUses(input,x=>nested(x,capture),choice) : nested(input,capture)
            continue
        }
        order.push(stack.pop())
    }
    shared=undefined
    for (let j=0;j<order.length;j++) {
        const job=order[j]
        order[j]=undefined
        const {node,target,bindings,children}=job
        const {description,context,port}=node
        if (children) children.forEach((child,i)=>{
            bindings[i]={...bindings[i],array:child.result.value}
        })
        if (work) {
            work.nodes[description.kind]++
            work.inputs+=bindings.length
        }
        const source=job.source.result
        const {value,view}=source
        const supplied=provider.context(context)
        const step=transfer(value,description,bindings,supplied,provider.summary,node.shared)
        const out=port===D.RESULT ? step.direct : step.next
        job.result={value:provider.project?.(out,port===D.RECEIVER ? value : undefined) ?? out,view,
            action:step.action,write:step.write,plan:step.plan,item:step.item}
        provider.adopt?.(target,source,bindings,supplied,job.result)
        // Only unconsumed edges keep an intermediate result alive.
        job.source=job.children=job.bindings=undefined
    }
    if (batch) {
        const {result}=root
        const {producer,local,inputs}=result.value
        batch.last=producer || local || inputs ? undefined : {target:link,provider,result}
    }
    return root.result
}

function at(v,i,rear,work) {
    let answer
    for (const frame of v.frames) {
        if (work) work.slots++
        const x=cellAt(frame,i,rear)
        answer=answer ? choice(answer,x,v.selector) : x
    }
    return answer
}

function range(v,q,work,take) {
    const {from=0,to=from+1,rear=false,ordered=false}=q
    if (to===from+1 && !take) {
        const cell=at(v,from,rear,work),use=selected(cell)
        return {cell,use,blockers:use===WAIT ? placementBlockers(cell) : use.blockers}
    }
    const end=Math.min(to,Math.max(...v.frames.map(x=>x.hi)))
    let blockers,stopped=false,residual
    // A settled destination can publish a pending payload. Only the
    // unresolved placement itself leaves an interval for another read.
    function send(i,n,x,span) {
        if (!q.placements && needsSelection(x)) {
            const needed=placementBlockers(x),last=ordered ? to : i+n
            blockers=block(blockers,needed)
            const prior=residual?.at(-1)
            if (prior?.to===i && prior.blockers===needed) prior.to=last
            else (residual ??= []).push({kind:D.RANGE,from:i,to:last,rear,ordered,blockers:needed})
            return !ordered
        }
        if (x.outside) return true
        if (work) work.parts++
        stopped=take(i,R.opaque(span ?? R.span(n,x)))===false
        return !stopped
    }
    const single=v.frames.length===1 && v.frames[0]
    if (single?.data && !single.movement) {
        const input=rear ? R.reverse(single.data) : single.data
        const data=R.restrict(input,from,end)
        R.visitRuns(data,(x,n,i,step)=>send(from+i,n,x ?? HOLE,
            step && n>1 ? R.restrict(data,i,i+n) : undefined))
    } else for (let i=from;i<end;) {
        let n=end-i
        for (const f of v.frames) n=Math.min(n,extent(f,i,rear))
        const x=at(v,i,rear,work)
        // Extent ends at every change of supplier. Recover the direction
        // in this layout even when the fixed end is behind an open part.
        if (!send(i,n,x,R.sampled(n,x,()=>at(v,i+1,rear,work)))) break
        i+=n
    }
    return stopped ? {stopped} : {blockers,stopped,residual}
}

// No question authorizes publication or dispatch. A root failure,
// traversal refusal and a failed indexed use have different consumers.
export function ask(v,q,provider=scan,work,take) {
    if (work) work.questions[q.kind]++
    if (provider.slot!==scan.slot) v=substitutions(provider)(v)
    if (q.kind===D.SHAPE && q.cursor) return project(v,q.policy,q.lookup)
    if (v.root) {
        const invalid=failure(v.root)
        // A predecessor can make a still-held control irrelevant, or
        // settle Error presence across success and refusal.
        const access=invalid ? {invalid:v.root} : {pending:block(v.root.blockers,v.selector)}
        if (q.kind===D.ERROR_BOUND && (q.observer ?? DEEP)===DEEP && q.whole!==false &&
            !q.from && q.to===undefined) {
            // A conditional root can choose between an invalid result and
            // an existing version that is itself certain to contain Error.
            const success=!invalid && v.frames.length && errorBound(v,q)
            access.has=invalid || success.has===true ? true : WAIT
            if (access.has===WAIT) access.pending=block(access.pending,success.refs?.blockers)
            access.exact=invalid && !v.root.blockers ? v.root.origins : WAIT
        }
        return access
    }
    switch (q.kind) {
    case D.SHAPE:
        return shape(v,q.policy,q.threshold)
    case D.RANGE:
        return range(v,q,work,take)
    case D.MEMBERS: {
        let blockers=v.selector
        const alternatives=v.frames.length
        for (const [index,part] of v.frames.entries()) {
            blockers=block(blockers,part.blockers)
            const kept=part.survivor
            if (q.survival && kept?.payload && take(index,{alternatives,span:R.opaque(kept.data),
                front:kept.lo,lastFront:kept.hi,rear:part.lo-kept.hi-kept.data.length,
                lastRear:part.lo-kept.lo-kept.data.length,survival:true})===false) return {stopped:true}
            const open=members(part,b=>{
                if (work) work.parts++
                return take(index,{alternatives,span:R.opaque(b.data),front:b.lo,lastFront:b.hi,rear:b.rear,lastRear:b.far})
            })
            if (open===false) return {stopped:true}
        }
        return {blockers}
    }
    case D.ERROR_BOUND:
        return errorBound(v,q)
    }
}

export function evaluate(link,q,provider=scan,work,take,batch) {
    const {value}=read(link,provider,work,q,provider.slot===scan.slot ? batch : undefined)
    return ask(value,q,scan,work,take)
}
