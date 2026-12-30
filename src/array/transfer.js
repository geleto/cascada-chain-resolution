// One transfer per issued operation. A version contains settled pieces
// and, where necessary, the distinct success / recovery projections of
// a selector. Resolve variably placed cells by bounds, never by enumerating
// successful control values. Direct validity is independent of the owner.
import * as D from "./describe.js"
import * as Edit from "./edit.js"
import * as R from "./rope.js"
import * as S from "./scatter.js"
import * as Recovery from "./recovery.js"
import { spread, expansion, flatten } from "./flat.js"
import { sort } from "./sort.js"
import { LIMIT, counted, selection } from "./coordinates.js"
import { overwrite } from "./overwrite.js"
import { project, resize } from "./width.js"
import { fixed, backwards, compose, variable, members, fixedFront, insertBand, crop, cellAt } from "./layout.js"
import { failure, veto, failures, OK, SKIP, ORDINARY, options, held, failed, marker,
    MISSING, HOLE, WAIT, OTHER, payload, reduceUses, choice } from "./facts.js"
import { union, block } from "./evidence.js"

export const LENGTH=1, INSERT=2, EXTEND=4, GAP=8, REJECTION=16, REPAIR=32, STATUS=64,
    MISSING_WRITE=128, REVERSE=256

export function version(frames,selector,root,producer) {
    return {frames,selector,root,producer}
}

// A settled physical capture is a sink of the same interval mapping.
// Its caller has the normalized cut (and target on an overlapping copy).
// A copying replacement has no consumer of the removed range.
export function destinations(desc,n,cut,k,target) {
    const reverse=desc.operation===D.REFLECT
    const plan=reverse ? {kept:Edit.reflect(n)} :
        desc.operation===D.COPY ? {kept:Edit.overwrite(n,target,cut)} : Edit.splice(n,cut,k)
    const batch=desc.port===D.BOTH
    const mapped=Edit.capturePlan(plan.kept,batch ? plan.removed : undefined)
    return {...mapped,batch,reverse,dense:desc.dense,index:Edit.destinationIndex}
}

const empty=()=>fixed(R.span(0))
const inaccessible=root=>version([],undefined,root)
const unchanged={changed:false,flags:0}
const writes=(flags,from=0,end=0,count=0)=>({changed:!!flags || end>from,flags,from,end,count})
const pending=changed=>({changed,flags:WAIT})

function buffer(inputs,start=0) {
    const builder=new R.Builder()
    for (let i=start;i<inputs.length;i++) builder.append(R.span(1,inputs[i]))
    return builder.finish()
}

// Meet each output *after* applying its own transfer. For example clean
// zero-width selections can agree even though the source widths differ.
function meet(values) {
    const first=values[0]
    return values.every(x=>x===first) ? first : WAIT
}

function effect(rows) {
    const list=rows.map(r=>r.write)
    if (list.length===1) return list[0]
    const a=list[0]
    if (list.every(b=>a.changed===b.changed && a.flags===b.flags && a.from===b.from &&
        a.end===b.end && a.count===b.count)) return a
    return pending(meet(list.map(w=>w.changed)))
}

function reject(frame,cause) {
    const result={...frame,rejection:union(frame.rejection,cause.origins)}
    if (cause.blockers) result.mayReject=block(frame.mayReject,cause.blockers)
    if (!result.rejection) result.certainRejection=true
    return result
}

function directional(frame,grow,relative,control) {
    const {lo:n,hi,data,gaps,rejection}=frame
    if (grow ? n===LIMIT && !relative : !hi) return {frames:[frame],write:unchanged}
    if (veto(control)) return skipped(frame,control,false)
    if (failure(control)) {
        const next=grow ? {...frame,gaps:S.loss(gaps,n,control.origins,n,n)} :
            {...frame,data:Edit.lose(data,control.origins)}
        return {frames:[next],write:grow ? writes(GAP) : writes(0,0,n),direct:control}
    }
    const unknown=control.blockers,rule=resize(grow,relative,control.value)
    const low=unknown ? grow ? n : 0 : project(rule,n)
    const high=unknown ? grow ? relative ? hi+LIMIT : LIMIT : hi : project(rule,hi)
    if (low===n && high===hi) return {frames:[frame],write:unchanged}
    let output
    if (data && !unknown) {
        const set=grow ? S.expand([{length:n,set:gaps}],low) : S.contract(gaps,n,low,n)
        output=S.relocate(frame,fixed(Edit.resize(data,low),set,rejection))
    } else if (grow && (unknown || relative)) {
        const suffix=unknown ? variable(unknown,0,high-hi) : fixed(R.span(low-n,HOLE))
        output=compose([frame,suffix])
        output.rejection=rejection
    } else {
        const input=block(frame.blockers,unknown)
        output=variable(input,low,high)
        S.relocate(frame,output)
        if (!unknown && relative) output=crop(frame,0,control.value) ?? output
        output.rejection=rejection
    }
    const certain=relative && !unknown || (grow ? low>hi : high<n)
    return {frames:[output],write:certain?writes(LENGTH):pending(WAIT),direct:unknown ? control : undefined}
}

function skipped(frame,control,copy) {
    if (copy) return {frames:[],root:{...control,domain:OTHER}}
    return {frames:[reject(frame,control)],write:writes(REJECTION),direct:control}
}

function positional(frame,desc,inputs,ctx) {
    const [key,value]=inputs
    const copy=desc.dense, remove=desc.operation===D.REMOVE
    const n=frame.lo
    const source=copy ? {...frame,rejection:undefined,mayReject:undefined,certainRejection:undefined} : frame
    if (remove && (!frame.hi || frame.data && !frame.data.present &&
        !R.fold(frame.data,{run:x=>!!x?.ownFailure,combine:(x,y)=>x||y})))
        return {frames:[frame],write:unchanged}
    if (veto(key)) return skipped(frame,key,copy)
    // The copy can be absent only on veto. A signed method can fail
    // directly even when the receiver stays accessible. Decide this on
    // the original key, before asking for a settled extent.
    const root=copy && options(key)&SKIP ? held(key.blockers,OTHER,OK|SKIP) : undefined
    const result=key.blockers && desc.signed && !copy && (!remove || options(key)!==OK) ?
        held(key.blockers,OTHER,(frame.hi ? OK : 0) | (remove ? options(key) : ORDINARY | (options(key)&SKIP))) :
        undefined
    if (!frame.data) {
        if (!key.blockers && !failure(key)) {
            const {certain,possible,rear,index,piece}=Edit.locateWrite(frame,key.value,desc.signed)
            if (!possible) {
                if (remove) return {frames:[frame],write:unchanged}
                const direct=failed(ctx.miss)
                if (copy) return {frames:[reject(source,direct)]}
                return {frames:[reject(frame,direct)],write:writes(REJECTION),direct}
            }
            if (!certain && frame.hi===1 && !remove) {
                const next={...source,uniform:value,mayReject:block(source.mayReject,frame.blockers)}
                if (frame.noGaps) {
                    next.mayLose=false
                    next.count=1
                }
                return {frames:[next],write:pending(true),direct:copy ? undefined : held(frame.blockers)}
            }
            if (piece) {
                const change=positional(piece,desc,inputs,ctx)
                return {...change,frames:[{...frame,uniform:undefined,terms:frame.terms.with(index,change.frames[0])}]}
            }
            if (certain && !rear) {
                const i=key.value
                return {frames:[fixedFront(frame,i,i+1,remove ? HOLE : value)],
                    write:remove ? pending(WAIT) : writes(0,i,i+1)}
            }
            if (!certain && !remove) {
                const next={...frame,mayReject:block(frame.mayReject,frame.blockers)}
                if (!rear && key.value===n && frame.hi===n+1) {
                    const front=frame.terms?.[0]
                    if (front?.data && front.lo===n && !front.gaps && !front.data.marked) {
                        next.mayLose=false
                        next.count=frame.hi
                        next.terms=[front,{...variable(frame.blockers,0,1,false),uniform:value}]
                    }
                }
                return {frames:[next],write:pending(true),direct:held(frame.blockers)}
            }
        }
        if (remove && !key.blockers && !failure(key) && key.value===0 && frame.hi<=1)
            return {frames:[{...frame,mayLose:false,clean:true}],write:pending(WAIT)}
        // No fixed supplier can be reused across a still-possible hit.
        const uncertain=variable(block(frame.blockers,key.blockers),n,frame.hi,frame.mayLose)
        uncertain.rejection=source.rejection
        uncertain.frontier=source.frontier
        uncertain.gapChoice=source.gapChoice
        uncertain.surviving=source.surviving
        if (!remove || options(key)&SKIP) uncertain.mayReject=uncertain.blockers
        if (!remove && (!frame.hi || failure(key))) uncertain.certainRejection=true
        return {frames:[uncertain],write:pending(remove?WAIT:true),root,direct:failure(key)?key:result}
    }
    const change=Edit.assign(frame.data,key,value,remove,desc.signed)
    const next={...source,data:copy ? Edit.densify(change.tree) : change.tree}
    if (change.i!==undefined || change.all || change.conditional) {
        delete next.movement
        delete next.selector
    }
    if (change.conditional) {
        next.erasure={data:frame.data,amount:1}
        // Movement might cease if this is a hit. Neither a survivor
        // nor a fixed destination is established by that possibility.
        if (frame.movement) next.movingControl=key.blockers
        if ((!remove && (n<LIMIT || desc.signed)) || options(key)&SKIP)
            next.mayReject=block(source.mayReject,key.blockers)
        if (!n && !remove) next.certainRejection=true
        return {frames:[next],write:pending(remove?WAIT:true),root,direct:result}
    }
    let direct
    if (change.miss && !remove) direct=failed(ctx.miss)
    else if (failure(key)) direct=key
    const rejection=!remove && (change.miss || change.all && (desc.signed || n<LIMIT))
    const selected=rejection ? reject(next,direct) : next
    const from=change.i ?? 0
    const end=change.all ? n : change.i===undefined ? 0 : from+1
    return {frames:[selected],write:writes(rejection ? REJECTION : 0,from,end),direct:copy?undefined:direct}
}

function replacement(frame,desc,inputs,split,summary) {
    const items=buffer(inputs,2), k=items.length
    const controls=Recovery.spliceControls(frame,inputs,k)
    const required=[controls.start,controls.count]
    const failuresHere=failures(required)
    const {conditional}=controls
    const result=conditional ? held(block(conditional,failuresHere.result.blockers),OTHER,
        OK|options(failuresHere.result)) : failuresHere.result
    const start=controls.start
    if (start.blockers && !failure(start) && !(start.maximum<frame.lo) && veto(controls.count)) {
        // An exact count failure can be irrelevant at a successful end
        // anchor. Its arrival alone says nothing about that choice.
        const key=start.blockers
        const possible=held(key,OTHER,options(result)|OK)
        const end=Recovery.replace(frame,{start:payload(Infinity),count:payload(0)},items).kept
        if (desc.dense) return {frames:[end],root:possible,selector:key}
        return {frames:[end,reject(frame,result)],removed:empty(),direct:possible,
            selector:key,write:pending(true)}
    }
    if (failuresHere.vetoed && !conditional) return skipped(frame,result,desc.dense)
    if (frame.lo && k && !desc.dense && !controls.count.blockers && controls.count.value===0 &&
        !(options(start)&SKIP) && (!frame.data && frame.movement || start.blockers && (split || frame.movement))) {
        const omit=!!(options(start)&ORDINARY)
        const output=insertBand(frame,failure(start) ? 0 : k,start.blockers,omit)
        if (failure(start)) output.surviving=union(output.surviving,start.origins)
        return {frames:[output],selector:start.blockers,removed:empty(),write:pending(true),
            direct:omit ? result : undefined}
    }
    const projected=Recovery.replace(frame,controls,items,summary)
    const frames=projected.cases ?? [projected.kept]
    const vetoPossible=required.some(x=>options(x)&SKIP)
    const decision=block(conditional,projected.pending ?? result.disposition ?? result.blockers)
    if (desc.dense) {
        for (const part of frames) {
            if (part.data) part.data=Edit.densify(part.data)
            else if (part.terms) part.terms=part.terms.map(t=>t.data ? {...t,data:Edit.densify(t.data)} : t)
            part.rejection=undefined
        }
        return {frames,root:vetoPossible ? held(decision) : undefined,selector:decision,owed:projected.refs}
    }
    if (vetoPossible) frames.push(failure(result) ? reject(frame,result) :
        {...frame,mayReject:decision,certainRejection:true})
    const removed=projected.removed ?? empty()
    const write=decision && required.some(x=>options(x)&(SKIP|ORDINARY)) ?
        pending(true) : writes(LENGTH | (projected.omitted ? GAP : k ? INSERT : 0),0,0,k)
    return {frames,removed,selector:decision,plan:projected.plan,write,owed:projected.refs,
        direct:failure(result) || (decision && options(result)!==OK) ? result : undefined}
}

// A reversal moves both halves around a stationary middle cell. A flag
// can move without an occupant. Once a present slot proves the write,
// do not visit any other slot to decide identity.
function movesPlacement(data) {
    const n=data.length,half=Math.floor(n/2)
    if (!half) return false
    if (data.present && (!(n%2) || data.present>1 || !R.at(data,half)?.present)) return true
    const status={
        empty:false,
        run:cell=>!cell ? false : reduceUses(cell,x=>
            x.ownFailure ? true : x.present ?? WAIT,(a,b)=>a===b ? a : WAIT),
        combine:(a,b)=>a===true || b===true ? true : a || b
    }
    const a=R.fold(R.restrict(data,0,half),status)
    if (a===true) return true
    return status.combine(a,R.fold(R.restrict(data,n-half,n),status))
}

function movesMember(frame) {
    if (frame.hi<2) return false
    // At most one occurrence can be stationary, even if an earlier
    // variable part still hides the exact length.
    let present=0
    const complete=members(frame,({data,lo,hi,rear,far})=>{
        present+=data.present
        if (present>1) return false
        if (data.present) {
            const i=R.presentAt(data,0).offset
            const j=data.length-1-i
            if (lo+i>far+j || hi+i<rear+j) return false
        }
    })
    return complete===false ? true : WAIT
}

function update(frame,desc,inputs,ctx,split,summary) {
    const {data,gaps,rejection,lo:n}=frame
    const [a,b,c]=inputs
    const op=desc.operation
    switch (op) {
    case D.ASSIGN:
    case D.REMOVE:
        return positional(frame,desc,inputs,ctx)
    case D.SELECT: {
        const part=Recovery.slice(frame,inputs,desc.counted)
        const frames=part.cases ?? [part]
        const selector=part.cases && part.selector
        const relevant=part.hi || part.gaps || part.gapChoice || part.frontier || part.cases
        if (relevant) {
            const {vetoed,result}=failures(inputs)
            if (vetoed) return skipped(frame,result,true)
            if (options(result)&SKIP) return {frames,selector,root:held(result.blockers)}
        }
        return {frames,selector}
    }
    case D.REPLACE:
        return replacement(frame,desc,inputs,split,summary)
    case D.REFLECT: {
        const next=backwards(frame)
        if (desc.dense) {
            if (next.data) next.data=Edit.densify(next.data)
            next.rejection=next.mayReject=next.certainRejection=undefined
            return {frames:[next]}
        }
        const moves=gaps && (S.summarize(gaps,0,Math.ceil(n/2)-1) ||
            S.summarize(gaps,Math.floor(n/2)+1,n))
        const slots=data && !frame.movement ? movesPlacement(data) : movesMember(frame)
        const unresolved=slots===WAIT || frame.hi && (frame.gapChoice || frame.frontier ||
            frame.surviving || !data && frame.mayLose)
        const write=unresolved ? pending(slots===true || moves ? true : WAIT) :
            writes((moves ? GAP : 0) | (slots ? REVERSE : 0),0,slots ? n : 0)
        return {frames:[next],write}
    }

    case D.APPEND:
    case D.PREPEND:
    case D.MISSING_PART: {
        const missing=op===D.MISSING_PART
        const items=missing ? R.span(1,marker(a.origins,MISSING)) : buffer(inputs)
        const first=op===D.PREPEND
        const result=compose(first ? [fixed(items),frame] : [frame,fixed(items)])
        result.rejection=rejection
        result.mayReject=frame.mayReject
        if (gaps && first) result.gaps=S.move(gaps,n,0,items.length)
        return {frames:[result],write:writes(LENGTH | (missing?MISSING_WRITE:EXTEND),0,0,items.length)}
    }
    case D.TAKE_FIRST:
    case D.TAKE_LAST: {
        if (!frame.hi) return {frames:[frame],write:writes(LENGTH),item:HOLE}
        const i=op===D.TAKE_FIRST ? 0 : n-1
        if (!data || frame.movement && frame.surviving) {
            const blockers=frame.blockers ?? frame.selector
            const next=variable(blockers,Math.max(0,n-1),frame.hi-1,!!frame.mayLose)
            if (n && frame.omission) next.omission=true
            next.rejection=frame.rejection
            S.relocate(frame,next,0,frame.hi,op===D.TAKE_FIRST ? g=>Math.max(0,g-1) : undefined)
            const item=cellAt(frame,0,op===D.TAKE_LAST)
            return {frames:[next],item,write:writes(LENGTH)}
        }
        const body=Edit.replace(data,i,i+1,R.span(0))
        const next=fixed(body,S.contract(gaps,n,i,i+1),rejection)
        S.relocate(frame,next,0,n,g=>g>i ? g-1 : g)
        return {frames:[next],item:R.at(data,i),write:writes(LENGTH)}
    }
    case D.REPAIR: {
        const loss=S.unplaced(frame)
        const next=Recovery.repaired(frame,LIMIT,loss)
        if (frame.mayReject || loss.possible && frame.lo<LIMIT &&
            (!loss.certain || frame.hi>=LIMIT)) {
            const changed=frame.certainRejection || frame.rejection || loss.certain && frame.hi<LIMIT
            return {frames:[next],write:pending(changed ? true : WAIT)}
        }
        return {frames:[next],write:next===frame ? unchanged : writes(REPAIR)}
    }
    case D.LENGTH: {
        if (veto(a)) return skipped(frame,a,false)
        if (failure(a)) {
            const next=n ? {...frame,data:Edit.lose(data,a.origins)} :
                {...frame,gaps:S.loss(gaps,0,a.origins)}
            return {frames:[next],write:n ? writes(0,0,n) : writes(GAP)}
        }
        if (a.blockers) return {frames:[variable(a.blockers)],write:pending(true)}
        if (!a.value) return {frames:[empty()],write:writes(LENGTH)}
        const next=fixed(Edit.resize(data,a.value),S.resize(gaps,n,a.value),rejection)
        S.relocate(frame,next,0,Math.min(n,a.value-1))
        return {frames:[next],write:writes(LENGTH)}
    }
    case D.GROW:
    case D.TRIM:
        return directional(frame,op===D.GROW,desc.counted,a)
    case D.FILL:
    case D.COPY: {
        const fill=op===D.FILL
        if (!data && fill) {
            const project=desc.counted ? counted : selection
            const args=[b?.value ?? 0,c?.value ?? (desc.counted ? 0 : Infinity)]
            const low=project(n,...args),high=project(frame.hi,...args)
            const known=!b?.blockers && !c?.blockers && (!b || !failure(b)) && (!c || !failure(c))
            if (known && low.i===0 && high.i===0 && high.j===frame.hi) {
                if (n===frame.hi) return {frames:[fixedFront(frame,0,n,a)],write:writes(0,0,n)}
                const rest={...variable(frame.blockers,0,frame.hi-n,false),uniform:a}
                const terms=[fixed(R.span(n,a)),rest]
                return {frames:[{...frame,terms,uniform:a,mayLose:false}],
                    write:n ? writes(0,0,n) : pending(WAIT)}
            }
            const uncertain=variable(block(frame.blockers,block(b?.blockers,c?.blockers)),n,frame.hi,frame.mayLose)
            if (!known) return {frames:[uncertain],write:pending(WAIT)}
            let next=frame
            if (low.i!==high.i || low.j!==high.j) {
                // Only the prefix before the earliest candidate and
                // the covered region can escape without the width.
                const head=frame.terms?.[0]
                if (low.i && head?.data && head.lo>=low.i) {
                    uncertain.terms=[fixed(R.restrict(head.data,0,low.i)),
                        variable(frame.blockers,n-low.i,frame.hi-low.i)]
                }
                next=uncertain
            }
            if (high.i<low.j) next=fixedFront(next,high.i,low.j,a)
            return {frames:[next],write:pending(high.i<low.j ? true : WAIT)}
        }
        const mapped=overwrite(data,inputs,fill,desc.counted)
        if (!mapped) return {frames:[frame],write:unchanged}
        if (mapped.veto) return skipped(frame,mapped.veto,false)
        const next={...frame,data:mapped.tree}
        if (mapped.structural) {
            next.mayLose=true
            next.blockers=block(next.blockers,mapped.pending)
        }
        if (mapped.survivor) next.survivor=mapped.survivor
        if (mapped.erased) next.erasure={data,amount:mapped.erased}
        return {frames:[next],write:mapped.pending ? pending(WAIT) : writes(0,mapped.lo,mapped.hi),
            direct:mapped.direct}
    }
    case D.EXPAND:
        return flatten(frame,a,ctx.cycle)
    case D.PERMUTE: {
        const step=sort(frame,a,ctx.host,desc.dense)
        if (step.veto) return skipped(frame,step.root,desc.dense)
        if (step.root) {
            const success=desc.dense ?
                {...frame,rejection:undefined,mayReject:undefined,certainRejection:undefined} : frame
            return {frames:[success],root:step.root,action:step.action,
                write:failure(step.root)?writes(STATUS):pending(true)}
        }
        return {frames:[step.result],action:step.action,write:step.writes?writes(0,0,n):unchanged}
    }
    case D.ISSUE: {
        const more=ctx.remaining ? variable(ctx.blockers,0,ctx.remaining,ctx.mayEmitMissingOutput) : empty()
        return {frames:[compose([frame,more])],root:ctx.scope,write:unchanged}
    }
    }
}

function capacity(v,ctx,additional,owed,canGrow=true) {
    if (v.root || !v.frames.length) return v
    if (v.frames.every(x=>x.lo>LIMIT))
        return inaccessible(failed(union(ctx.capacity,owed)))
    const local=canGrow && v.frames.some(x=>x.hi>LIMIT)
    if (additional || local) {
        // Just the direct inputs, never the transitive history. The
        // adapter binds the shared ticket and consumes these edges once.
        if (v.producer || additional) v.inputs=[...new Set([v.producer,...additional ?? []].filter(Boolean))]
        if (local) v.local=true
        v.producer=ctx.producer
    }
    return v
}

// A producer dependency can cross an otherwise empty copy. A direct
// result that never existed has no dependency on a hypothetical output.
export function transfer(source,desc,inputs,ctx={},summary) {
    if (source.root && !(desc.operation===D.REPAIR && source.baseline))
        return {next:source,direct:inaccessible(source.root),write:unchanged}
    const base=source.baseline ?? source
    if (desc.operation===D.JOIN) {
        let selector=source.selector, producer=source.producer, additional
        for (const input of inputs) if (input.array && !input.array.root) {
            selector=block(selector,input.array.selector)
            const other=input.array.producer
            if (!producer) producer=other
            else if (other && producer!==other) (additional ??= []).push(other)
        }
        const frames=expansion([source.frames,...inputs.map(spread)])
        const direct=capacity(version(frames.map(part=>({...part,rejection:undefined,mayReject:undefined,certainRejection:undefined})),
            selector,undefined,producer),ctx,additional)
        return {direct}
    }
    let cleanSelection=false
    const rows=base.frames.map(part=>{
        // These are single-edit proofs about the preceding destinations.
        // They cannot justify a bound after a new overwrite.
        let f=part
        if (f.erasure || f.survivor) {
            const {erasure,survivor,...current}=f
            f=current
        }
        const row=update(f,desc,inputs,ctx,base.frames.length>1,summary)
        if (base.frames.length>1 && desc.operation===D.SELECT) {
            // A cut on an occupied, zero-width interval can either keep
            // its support or exclude it. Every exclusion has the same
            // empty image. Keep that image once and pass each retained
            // support onward once, even through consecutive held cuts.
            row.frames=row.frames.filter(x=>{
                if (!x.data || x.hi || x.gaps || x.frontier || x.gapChoice) return true
                if (cleanSelection) return false
                cleanSelection=true
                return true
            })
        } else if (base.frames.length>1 && row.frames.length>1) {
            // An independent new selector refines this part only. Never
            // cross a command's local alternatives with earlier ones.
            const low=Math.min(...row.frames.map(x=>x.lo))
            const high=Math.max(...row.frames.map(x=>x.hi))
            row.frames=[variable(block(base.selector,row.selector),low,high)]
        }
        const reset=desc.operation===D.REPAIR || desc.operation===D.LENGTH && inputs[0].value===0
        if (!reset && desc.port!==D.RESULT && (f.mayReject || f.certainRejection)) {
            row.frames=row.frames.map(next=>next===f ? f : {...next,
                mayReject:block(f.mayReject,next.mayReject),
                certainRejection:f.certainRejection || next.certainRejection})
        }
        return row
    })
    const first=rows[0]
    let root=first.root
    let selector=base.selector
    for (const row of rows) {
        selector=block(selector,row.selector)
        // A veto can be relevant only on the occupied alternative.
        // Validity is a separate choice from the surviving layout.
        if (row.root!==root)
            root=choice(root ?? {domain:OTHER},row.root ?? {domain:OTHER},base.selector)
    }
    const frames=rows.flatMap(row=>row.frames)
    if (cleanSelection && frames.length===1 && !root) selector=undefined
    let producer=base.producer,additional
    if (desc.kind===D.FLAT) for (const r of rows) for (const next of r.producers ?? []) {
        if (!producer) producer=next
        else if (next!==producer) (additional ??= []).push(next)
    }
    const op=desc.operation
    const grows=op===D.APPEND || op===D.PREPEND || op===D.MISSING_PART || op===D.ISSUE ||
        op===D.EXPAND || op===D.GROW && desc.counted || op===D.REPLACE && inputs.length>2
    const output=capacity(version(frames,selector,root,producer),ctx,additional,first.owed,grows)
    if (desc.port===D.RESULT) return {direct:output,action:first.action}
    let write=effect(rows)
    if (output.root && (desc.kind===D.SORT || !root)) {
        output.baseline=source
        if (!root) write=writes(STATUS)
    }
    if (source.baseline && desc.operation===D.REPAIR) {
        write=failure(source.root) ? writes(REPAIR) : pending(WAIT)
        // The baseline and every successful permutation have the same
        // members. A point still needs the decision at the sort boundary.
        if (!failure(source.root)) {
            output.frames=output.frames.map(part=>part.lo<2 ? part :
                {...part,selector:source.root.blockers,movement:[
                    {data:part.data,lo:0,hi:part.lo-1,rear:0,far:part.lo-1,unordered:true}
                ]})
        }
    }
    let direct=output
    if (output.baseline) {
        // A missing sort result cannot grant repair authority. While sort
        // access is conditional, its successful permutation can still prove
        // a whole-result Error independently of the failed alternative.
        direct=failure(output.root) ? inaccessible(output.root) :
            version(output.frames,output.selector,output.root,output.producer)
    }
    else if (first.direct && (failure(first.direct) || desc.port===D.RECEIVER)) direct=inaccessible(first.direct)
    else if (desc.port===D.BOTH) {
        const batches=rows.map(row=>row.removed ?? empty())
        direct=capacity(version(batches,selector,first.direct,base.producer),ctx)
    }
    const next=write.changed===false && desc.kind!==D.OPEN ? source : output
    return {next,direct:direct===output ? next : direct,write,action:first.action,plan:first.plan,item:first.item}
}
