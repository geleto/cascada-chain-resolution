// One transfer per issued operation. A version contains settled pieces
// and, where necessary, the distinct success / recovery projections of
// a selector. Resolve variably placed cells by bounds, never by enumerating
// successful control values. Direct validity is independent of the owner.
import * as D from "./describe.js"
import * as Edit from "./edit.js"
import * as R from "./rope.js"
import * as S from "./scatter.js"
import * as Recovery from "./recovery.js"
import { concatenate, flatten, required, contributionWidth } from "./flat.js"
import { sort, CONDITIONAL, IGNORE } from "./sort.js"
import { LIMIT, counted, selection } from "./coordinates.js"
import { mayCover, copyIntersection, overwrite, writtenSlots, occupiedSlots } from "./overwrite.js"
import { project, resize, projection } from "./width.js"
import { fixed, copied, onReceiver, report, replaceCells, replaceEnd, hiddenCells, mayMark, filled, alternatives, backwards, includeStationaryHoles, denseCopy, compose, variable, members, fixedFront, insertBand, crop, trimTerms, cellAt, selectionBands, resized, keepEnds, prefixOf, packed } from "./layout.js"
import { agree, failure, veto, failures, OK, SKIP, ORDINARY, options, held, failed, marker, placementBlockers, unresolvedSlot,
    MISSING, LOST, HOLE, WAIT, OTHER, STRING, keyOf, payload, choice, reduceUses } from "./facts.js"
import { union, block, alternative, evidence, unresolved } from "./evidence.js"

export const LENGTH=1, INSERT=2, EXTEND=4, GAP=8, REJECTION=16, REPAIR=32, STATUS=64,
    MISSING_WRITE=128, LOSS=256

// A width request can cross a tail of edits whose receiver remains
// accessible at exactly the input width. A direct result has its own
// validity (for example a failed fill), as does a copy that can veto.
// Cursor, admission, count and publication still require the edit.
export function inheritsWidth({description,port}) {
    const op=description.operation
    if (op===D.REFLECT) return true
    if (port!==D.RECEIVER) return false
    return op===D.ASSIGN || op===D.REMOVE || op===D.FILL || op===D.COPY
}

// A cut on a settled span consumes only its extent and gap coordinates
// for a plain width request. Neither classification nor value evidence
// enters this projection. Use the same transfer on the retained shape.
export const widthCut=({description})=>description.operation===D.SELECT || description.operation===D.REPLACE

// Scalar projections consume converted controls and classified operands,
// just like the full edit. A held veto on a copy still needs its layout.
const zeroWidth=projection(0,0,0),fullWidth=projection(0,LIMIT,LIMIT),atLeastFull=resize(true,false,LIMIT)
const identity=projection(0)
function between(low,high=low,blockers,producer) {
    return {low,high,blockers,producer}
}

export function widthStep({operation:op,counted,amount},use) {
    if (op===D.JOIN) {
        const {low,high,blockers,producer}=contributionWidth(use)
        const min=projection(low)
        return between(min,low===high ? min : projection(high),blockers,producer)
    }
    if (amount!==undefined) return between(amount<0 ? resize(false,true,-amount) : projection(amount))
    if (op===D.SELECT) {
        const high=Recovery.prefixWidth(use,counted)
        return use.blockers ? between(zeroWidth,high,use.blockers) : between(high)
    }
    if (failure(use)) return between(identity)
    // A failed resize preserves the incoming produced width, including
    // any excess still awaiting proof at an earlier producer.
    if (op===D.RESIZE) return use.blockers ? between(zeroWidth,options(use)===OK ? fullWidth : atLeastFull,use.blockers) :
        between(projection(0,use.value,use.value))
    return directionalWidth(op===D.GROW,counted,use)
}

function directionalWidth(grow,relative,use) {
    if (!use.blockers) return between(resize(grow,relative,use.value))
    // A floor at M cannot shrink an unresolved prefix whose upper bound
    // still includes excess. The earlier producer owns that decision.
    return grow ? between(identity,resize(true,relative,LIMIT),use.blockers) :
        between(zeroWidth,identity,use.blockers)
}

export function cutSource(v,start) {
    const [part]=v.frames
    if (v.root || v.frames.length!==1 || !part.data || S.moving(part) || part.mayLose ||
        v.local || v.inputs) return
    const {lo:n,data}=part
    let kept
    if (start) {
        if (start.blockers || failure(start) || part.movement) return
        const i=counted(n,start.value,0).i
        // Preserve the coordinate system and detach the excluded prefix.
        const prefix=R.restrict(data,0,i)
        if (!prefix.deferred && !prefix.left && !prefix.placement) return
        kept=R.join(R.span(i),R.restrict(data,i,n))
    } else kept=R.span(n)
    return version([fixed(kept,part.gaps)],undefined,undefined,v.producer)
}

// A cut or replacement may remove the last use of an earlier selector.
// Compare references only. An equal visible payload never proves identity.
function sameLayout(a,b) {
    if (a===b) return true
    if (!a.data || !b.data || a.data!==b.data && (a.hi || b.hi)) return false
    for (const key in a) if (key!=="data" && a[key]!==b[key]) return false
    for (const key in b) if (key!=="data" && b[key]!==a[key]) return false
    return true
}

export function version(frames,selector,root,producer) {
    if (frames.length>1 && frames.every(x=>sameLayout(frames[0],x))) {
        frames=[frames[0]]
        selector=undefined
    }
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

// An absent root means that alternative grants access. Treat it as
// success when a sibling fails. Never let the order of rows select a
// scalar, an action or a diagnostic.
const accessible={present:true,domain:OTHER}
const resultChoice=(a,b,key)=>choice(a ?? accessible,b ?? accessible,key)
function resultOf(rows,key,selector,meet=resultChoice) {
    let value=rows[0][key]
    for (let i=1;i<rows.length;i++) {
        const next=rows[i][key]
        if (value!==next) value=meet(value,next,selector)
    }
    return value
}

function actionOf(rows,selector) {
    const first=rows[0].action
    if (rows.every(r=>r.action===first)) return first
    if (first && rows.every(r=>r.action?.kind===first.kind && r.action.obstruction===first.obstruction &&
        r.action.blockers===first.blockers)) return first
    return {kind:CONDITIONAL,blockers:selector}
}

// A physical plan also describes the retained suffix. The publication
// may already agree on every removed index while that suffix still varies.
function commonPlan(rows) {
    const plan=rows[0].plan
    if (!plan || rows.length===1) return plan
    const {cut,kept}=plan
    for (const row of rows) {
        const next=row.plan
        if (!next || next.cut.i!==cut.i || next.cut.j!==cut.j ||
            next.cut.first!==cut.first || next.cut.last!==cut.last ||
            next.kept.at(-1).end!==kept.at(-1).end) return
    }
    return plan
}

function effect(rows) {
    const list=rows.map(r=>r.write)
    if (list.length===1) return list[0]
    const a=list[0]
    if (list.every(b=>a.changed===b.changed && a.flags===b.flags && a.from===b.from &&
        a.end===b.end && a.count===b.count && a.spans===b.spans &&
        a.remove?.i===b.remove?.i && a.remove?.j===b.remove?.j)) {
        const selected=rows.map(r=>r.plan?.cut).filter(c=>c && c.i<c.j)
        if (!selected.length) return a
        const [cut]=selected
        if (selected.length===rows.length && selected.every(x=>x.i===cut.i && x.j===cut.j))
            return {...a,remove:cut}
    }
    return pending(agree(list.map(w=>w.changed)))
}

function reject(frame,cause) {
    return {...frame,rejection:report(cause.origins,cause.blockers)}
}

// Recovered length writes consume every potentially lost indexed
// position. An empty predecessor instead owes the failed static write at 0.
function lostWidth(frame,control,exact) {
    const {lo,hi,data,gaps,blockers}=frame
    const refs=unresolved(control.origins,control.blockers)
    if (!hi) return {...frame,gaps:S.loss(gaps,0,refs)}
    if (data) return replaceCells(frame,Edit.lose(data,refs))
    const next=variable(blockers,lo,hi)
    next.gaps=gaps
    S.relocate(frame,next)
    if (lo) {
        const failedCell=marker(refs,LOST,mayMark(frame) ? unresolved(refs,blockers) : refs)
        failedCell.blockers=block(blockers,control.blockers)
        next.terms=[fixed(R.span(lo,failedCell)),variable(blockers,0,hi-lo)]
    } else if (exact) next.gapChoice=blockers
    return next
}

function failedGrowth(frame,control) {
    const {lo,hi,gaps,blockers}=frame
    const refs=unresolved(control.origins,control.blockers)
    if (lo===hi) return {...frame,gaps:S.loss(gaps,lo,refs,lo,lo)}
    const point={lo,hi,rear:0,far:0,refs,blockers}
    return {...frame,omission:undefined,frontier:[...frame.frontier ?? [],point]}
}

function directional(frame,grow,relative,control) {
    const {lo:n,hi,data,gaps}=frame
    if (grow ? n===LIMIT && !relative : !hi) return {frames:[frame],write:unchanged}
    const optional=grow ? !relative && hi>=LIMIT : !n
    const direct=optional && options(control)!==OK ?
        held(block(frame.blockers,control.blockers),OTHER,OK|options(control)) : control
    if (veto(control)) {
        if (!optional) return skipped(frame,control,false)
        return {frames:[{...frame,rejection:report(control.origins,direct.blockers,false)}],
            direct,write:pending(WAIT)}
    }
    if (failure(control)) {
        const next=grow ? failedGrowth(frame,control) : lostWidth(frame,control,false)
        if (optional && grow) return {frames:[frame,next],selector:frame.blockers,direct,write:pending(WAIT)}
        return {frames:[next],write:grow ? data ? writes(GAP,n,n) : pending(true) :
            data ? writes(LOSS,0,n) : pending(n ? true : WAIT),direct}
    }
    const unknown=control.blockers,maps=directionalWidth(grow,relative,control)
    const low=project(maps.low,n),high=project(maps.high,hi)
    // A held control can keep both outer bounds while still changing
    // any individual width between them.
    if (!unknown && low===n && high===hi) return {frames:[frame],write:unchanged}
    let output
    if (!unknown && low===high) {
        const set=grow ? S.expand([{length:n,set:gaps}],low) : S.contract(gaps,n,low,n)
        output=resized(frame,low,set)
    } else if (grow && (relative || unknown && n===hi)) {
        const suffix=unknown ? {...variable(unknown,0,high-hi,false),uniform:HOLE,clean:true} :
            fixed(R.span(low-n,HOLE))
        output=compose([frame,suffix])
    } else {
        // A floor on a variable length can add holes even when the
        // maximum does not increase. The old rear is no longer fixed.
        const input=block(frame.blockers,unknown)
        output=variable(input,low,high,mayMark(frame))
        if (!grow && !low) output.prefix=prefixOf(frame)
        keepEnds(frame,output,Math.min(low,n),0,!grow && relative && !unknown ? control.value : 0)
        if (grow && low>n && !frame.movement && frame.terms?.length===2) {
            const [head,tail]=frame.terms
            if (head.data && !head.movement && head.lo===n && tail.uniform?.present===undefined && tail.uniform)
                output=fixedFront(output,n,low,tail.uniform)
        }
        S.relocate(frame,output)
        if (gaps) {
            if (grow) output.gaps=gaps
            else {
                output.surviving=union(output.surviving,S.summarize(gaps,0,n,true))
                output.gaps=S.select(gaps,{i:0,j:low,first:0,last:low})
            }
        }
        if (!unknown && relative) output=crop(frame,0,control.value) ?? output
        if (!grow && !output.data && packed(frame)) output.packed=true
    }
    const certain=relative && !unknown && (grow || n>0) || (grow ? low>hi : high<n)
    const frames=[output]
    if (unknown && options(control)&ORDINARY)
        frames.push(grow ? failedGrowth(frame,control) : lostWidth(frame,control,false))
    if (unknown && options(control)&SKIP) frames.push(reject(frame,control))
    return {frames,selector:unknown,write:certain?writes(LENGTH):pending(WAIT),
        direct:unknown && options(control)!==OK ? direct : undefined}
}

function skipped(frame,control,copy) {
    if (copy) return {frames:[],root:{...control,domain:OTHER}}
    return {frames:[reject(frame,control)],write:writes(REJECTION),direct:control}
}

function positional(frame,desc,inputs,ctx,split) {
    let [key,value]=inputs
    const copy=desc.dense, remove=desc.operation===D.REMOVE
    const n=frame.lo
    const path=desc.roles[0]===D.KEY
    if (path && !key.blockers && !failure(key)) {
        // Only a canonical index can reach a cell. A disclosed name
        // cannot mark candidates, even if every placement is still open.
        const raw=key.value
        if (typeof raw!=="string" && typeof raw!=="number") key=failed(ctx.segment)
        else {
            const i=Number(raw)
            if (!Number.isInteger(i) || i<0 || i>=LIMIT || String(i)!==String(raw)) {
                if (remove && !desc.readOnly(raw)) return {frames:[frame],write:unchanged}
                const direct=failed(ctx.miss)
                return {frames:[reject(frame,direct)],write:writes(REJECTION),direct}
            }
            if (typeof raw==="string") key=payload(i)
        }
    }
    // A name can select a read-only property even without an occupied
    // slot. Keep that duty on failure, independently of cell recovery.
    const canName=path && (keyOf(key)&STRING)
    let optionalFailure
    if (remove && (key.blockers || failure(key))) {
        const active=frame.hi && (frame.data ? !failure(key) && frame.data.conditional || occupiedSlots(frame.data) :
            frame.lo && frame.packed ? true : frame.blockers)
        if (!active) {
            if (!canName) return {frames:[frame],write:unchanged}
            if (failure(key)) return skipped(frame,key,false)
            return {frames:[{...frame,rejection:report(undefined,key.blockers,false)}],write:pending(WAIT)}
        }
        if (!canName && active!==true && failure(key)) {
            optionalFailure=held(active,OTHER,OK|options(key))
            if (veto(key)) return {frames:[{...frame,rejection:report(undefined,active,false)}],
                direct:optionalFailure,write:pending(WAIT)}
        }
    }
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
                if (copy) return {frames:[reject(frame,direct)]}
                return {frames:[reject(frame,direct)],write:writes(REJECTION),direct}
            }
            if (piece) {
                const change=positional(piece,desc,inputs,ctx)
                if (piece.lo===frame.hi && change.frames[0].data)
                    return {...change,frames:[replaceCells(frame,change.frames[0].data)]}
                const next=replaceEnd(frame,index,change.frames[0])
                if (remove) next.packed=false
                return {...change,frames:[next]}
            }
            if (certain && (!rear || n===frame.hi)) {
                const i=rear ? n+key.value : key.value
                return {frames:[fixedFront(frame,i,i+1,remove ? HOLE : value)],
                    write:remove ? pending(WAIT) : writes(0,i,i+1)}
            }
            if (!certain && !remove) {
                // A possible hit invalidates the old supplier at both
                // orientations. Only the protected opposite end survives.
                const edge=rear ? frame.terms?.at(-1) : frame.terms?.[0]
                const direct=copy ? undefined : held(frame.blockers)
                // A possible final cell and a rejection on the shorter
                // input are mutually exclusive. Project the two layouts
                // separately so their common count expires with the duty.
                if (!split && frame.hi===n+1 && (!n || !rear && key.value===n && edge?.data && edge.lo===n) &&
                    !S.unplaced(frame).possible) {
                    const prefix=n ? edge.data : R.span(0)
                    const miss=reject(fixed(prefix),failed(ctx.miss))
                    const hit=fixed(R.join(prefix,R.span(1,value)))
                    return {frames:[miss,hit],selector:frame.blockers,write:pending(true),direct}
                }
                const next=hiddenCells(frame)
                next.rejection=report(undefined,frame.blockers,false)
                if (failure(value)) next.rejection.orStored=true
                if (edge?.data && edge.lo<=n) {
                    const rest=variable(frame.blockers,n-edge.lo,frame.hi-edge.lo,next.mayLose)
                    next.terms=rear ? [rest,edge] : [edge,rest]
                }
                // The selected cell is a known supplier whenever that
                // position exists. Its opposite rank can still cross the
                // endpoint, so it is not a guaranteed moving member.
                if (!next.terms) {
                    const at=rear ? -key.value-1 : key.value
                    const lo=n-1-at,hi=frame.hi-1-at
                    next.movement=[{data:R.span(1,value),left:0,right:0,
                        lo:rear ? lo : at,hi:rear ? hi : at,rear:rear ? at : lo,far:rear ? at : hi}]
                }
                return {frames:[next],write:pending(true),direct}
            }
        }
        if (remove && !key.blockers && !failure(key) && key.value===0 && frame.hi<=1)
            return {frames:[filled(frame,HOLE)],write:pending(WAIT)}
        // No fixed supplier can be reused across a still-possible hit.
        const uncertain=hiddenCells(frame,key.blockers)
        if (failure(key)) {
            if (remove ? canName : desc.signed || frame.hi<LIMIT)
                uncertain.rejection=report(key.origins,key.blockers)
            else if (!remove && n<LIMIT) {
                // A failed canonical key hits every possible slot at
                // full capacity. A covering fill then clears its cause.
                uncertain.rejection=report(undefined,uncertain.blockers,false)
                uncertain.rejection.orStored=true
            } else if (!remove) uncertain.deep=key.origins
        } else if (!remove || canName || options(key)&SKIP)
            uncertain.rejection=report(undefined,uncertain.blockers,!remove && !frame.hi)
        const changed=!remove || failure(key) && canName ? true : WAIT
        return {frames:[uncertain],write:pending(changed),root,direct:optionalFailure ?? (failure(key)?key:result)}
    }
    const change=Edit.assign(frame.data,key,value,remove,desc.signed)
    if (remove && change.miss) return {frames:[frame],write:unchanged}
    const tree=change.tree
    const next=change.i!==undefined || change.all || change.conditional ?
        replaceCells(frame,tree,change.i,change.i===undefined ? undefined : change.i+1) : {...frame,data:tree}
    if (change.possible || optionalFailure) return {frames:[next],direct:optionalFailure,write:pending(WAIT)}
    if (change.conditional) {
        next.erasure={data:frame.data,amount:1}
        // Movement might cease if this is a hit. Neither a survivor
        // nor a fixed destination is established by that possibility.
        if (frame.movement) next.movingControl=key.blockers
        // Even at M, a pending key can disclose a non-index name.
        if (!remove || canName || options(key)&SKIP)
            next.rejection=report(undefined,key.blockers,!n && !remove)
        if (next.rejection && !remove && failure(value)) next.rejection.orStored=true
        if (!n && !remove) {
            return {frames:[next],write:writes(REJECTION),root,direct:result}
        }
        return {frames:[next],write:pending(remove?WAIT:true),root,direct:result}
    }
    let direct
    if (change.miss) direct=failed(ctx.miss)
    else if (failure(key)) direct=key
    const rejection=remove ? change.all && canName : change.miss || change.all && (desc.signed || n<LIMIT)
    const selected=rejection ? reject(next,direct) : next
    const from=change.i ?? 0
    const end=change.all ? n : change.i===undefined ? 0 : from+1
    let write=writes(rejection ? REJECTION : 0,from,end)
    if (remove && change.all) {
        if (frame.data.conditional) write=pending(true)
        else write.spans=writtenSlots(frame.data)
    }
    return {frames:[selected],write,direct:copy?undefined:direct}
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
    // A vetoed start with insertions is irrelevant only at an empty,
    // gap-free receiver. Without insertions success leaves it untouched.
    if (failuresHere.vetoed && conditional && (!k || veto(start))) {
        const success=k ? fixed(items) : frame
        if (desc.dense) return {frames:[denseCopy(success)],root:result,selector:conditional}
        return {frames:[success,reject(frame,result)],removed:empty(),direct:result,
            selector:conditional,write:pending(true)}
    }
    if (start.blockers && !failure(start) && !(start.maximum<frame.lo) && veto(controls.count)) {
        // An exact count failure can be irrelevant at a successful end
        // anchor. Its arrival alone says nothing about that choice.
        const key=start.blockers
        const possible=held(key,OTHER,options(result)|OK)
        const end=Recovery.replace(frame,{start:payload(Infinity),count:payload(0)},items).kept
        if (desc.dense) return {frames:[denseCopy(end)],root:possible,selector:key}
        return {frames:[end,reject(frame,result)],removed:empty(),direct:possible,
            selector:key,write:pending(true)}
    }
    if (failuresHere.vetoed && !conditional) return skipped(frame,result,desc.dense)
    if (k && !controls.count.blockers && controls.count.value===0 &&
        (!frame.data && !failure(start) || frame.lo && start.blockers && (split || frame.movement))) {
        const vetoPossible=!!(options(start)&SKIP)
        const omit=!!(options(start)&ORDINARY)
        const selector=block(start.blockers,frame.blockers)
        const output=insertBand(frame,items,selector,omit,
            start.blockers ? undefined : start.value,vetoPossible && !desc.dense)
        if (desc.dense) return {frames:[denseCopy(output)],selector,
            root:vetoPossible ? held(selector) : undefined}
        if (vetoPossible) output.rejection=report(undefined,selector,false)
        const write=omit || vetoPossible ? pending(true) : writes(LENGTH|INSERT,0,0,k)
        return {frames:[output],selector,removed:empty(),write,
            direct:omit || vetoPossible ? result : undefined}
    }
    const projected=Recovery.replace(frame,controls,items,summary)
    const frames=projected.cases ?? [projected.kept]
    // Removal, compression and omission cannot introduce a hole.
    if (!projected.kept.data && items.present===k && packed(frame)) projected.kept.packed=true
    // A failed payload is either inserted or replaced by the failure
    // of its anchor. A veto on a mutator instead owes a rejection.
    if (k && frame.hi && projected.pending && inputs.slice(2).some(x=>x && failure(x)))
        for (const part of frames) if (!part.data) part.deep=unresolved(undefined,projected.pending)
    const vetoPossible=required.some(x=>options(x)&SKIP)
    const owed=options(result)&ORDINARY ? evidence(conditional ? undefined : result.origins,
        result.possible ?? result.origins,block(conditional,result.blockers)) : undefined
    const decision=block(conditional,projected.pending ?? result.disposition ?? result.blockers)
    if (desc.dense) {
        return {frames:frames.map(denseCopy),root:vetoPossible ? held(decision) : undefined,selector:decision,owed}
    }
    if (vetoPossible) frames.push(failure(result) ? reject(frame,result) :
        {...frame,rejection:report(undefined,decision)})
    const removed=projected.removed ?? empty()
    const {loss,omitted}=projected
    const flags=LENGTH | (k && !omitted ? INSERT : 0) | (loss ? LOSS : 0) |
        (omitted || projected.refs && projected.kept.gaps ? GAP : 0)
    const write=decision && required.some(x=>options(x)&(SKIP|ORDINARY)) ?
        pending(true) : writes(flags,loss?.i,loss?.end,k)
    return {frames,removed,selector:decision,plan:projected.plan,write,owed,
        direct:failure(result) || (decision && options(result)!==OK) ? result : undefined}
}

// A reversal moves both halves around a stationary middle cell. A flag
// can move without an occupant. Once a present slot proves the write,
// do not visit any other slot to decide identity.
function movesPlacement(data) {
    const n=data.length,half=Math.floor(n/2)
    if (!half) return false
    if (data.present && (!(n%2) || data.present>1 || !R.at(data,half)?.present)) return true
    const a=occupiedSlots(R.restrict(data,0,half))
    if (a===true) return true
    const b=occupiedSlots(R.restrict(data,n-half,n))
    return b===true ? true : a || b ? WAIT : false
}

function movesMember(frame) {
    if (frame.hi<2) return false
    if (frame.lo>=2 && frame.packed) return true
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
    return complete===false ? true : frame.data ? movesPlacement(frame.data) : WAIT
}

// On a no-write reversal only the stationary center can be occupied.
// Keep original hole identities without offering a displaced occupant
// at its old position on this branch.
function stationary(frame) {
    const {data,lo:n}=frame
    const absent=x=>x.present===false && !x.ownFailure ? x : undefined
    const meet=(a,b,key)=>a && b ? choice(a,b,key) : a ?? b
    let holes=R.transform(data,(x=HOLE)=>reduceUses(x,absent,meet) ?? HOLE,
        false,{stable:true,unmarked:true})
    const i=Math.floor(n/2)
    if (n%2) holes=Edit.replace(holes,i,i+1,R.restrict(data,i,i+1))
    return replaceCells(frame,holes)
}

function update(frame,desc,inputs,ctx,split,summary) {
    const {data,gaps,rejection,lo:n}=frame
    const [a,b,c]=inputs
    const op=desc.operation
    // A known diagnostic can still select ordinary recovery or a
    // skippable failure. The receiver and the direct use need different
    // facts from that choice.
    if (a && options(a)===(ORDINARY|SKIP) &&
        (op===D.ASSIGN || op===D.REMOVE || op===D.GROW || op===D.TRIM || op===D.RESIZE)) {
        const key=a.disposition ?? a.blockers
        const ordinary=update(frame,desc,[{...a,outcomes:ORDINARY},...inputs.slice(1)],ctx,split,summary)
        if (ordinary.write?.changed===false) return ordinary
        if (desc.port===D.RESULT) return {...ordinary,root:held(key),selector:key}
        return {frames:[...ordinary.frames,reject(frame,a)],selector:key,direct:a,write:pending(true)}
    }
    switch (op) {
    case D.ASSIGN:
    case D.REMOVE: {
        const row=positional(frame,desc,inputs,ctx,split)
        if (desc.dense) row.frames=row.frames.map(denseCopy)
        return row
    }
    case D.SELECT: {
        const part=Recovery.slice(frame,inputs,desc.counted)
        const frames=part.cases ?? [part]
        const selector=part.cases && part.selector
        if (part.hi || S.unplaced(part).possible || part.cases) {
            const {vetoed,vetoBlockers,result}=failures(inputs)
            if (vetoed || vetoBlockers) {
                const relevance=Recovery.sliceRelevance(frame,inputs,desc.counted)
                if (vetoed && !relevance) return skipped(frame,result,true)
                // A veto that can cease to apply leaves only the empty
                // selection on success. Retain every way to establish it.
                return {frames:vetoed ? [empty()] : frames,selector,
                    root:held(block(relevance,vetoBlockers),OTHER,OK|SKIP)}
            }
        }
        return {frames,selector}
    }
    case D.REPLACE:
        return replacement(frame,desc,inputs,split,summary)
    case D.REFLECT: {
        const next=backwards(frame,split)
        if (desc.dense) return {frames:[denseCopy(next)]}
        const moves=gaps && (S.summarize(gaps,0,Math.ceil(n/2)-1) ||
            S.summarize(gaps,Math.floor(n/2)+1,n))
        const slots=data && !frame.movement ? movesPlacement(data) : movesMember(frame)
        const unresolved=slots===WAIT || slots && (!data || data.conditional) ||
            frame.hi && (frame.gapChoice || frame.frontier ||
            frame.surviving)
        const write=unresolved ? pending(slots===true || moves ? true : WAIT) :
            writes(moves ? GAP : 0,0,slots ? n : 0)
        if (slots===WAIT && !moves && data && !frame.movement) {
            // When the last movable occupant can disappear, reversal
            // may publish no write. A retained hole then keeps its old
            // occurrence instead of acquiring its reflected rank.
            const selector=R.fold(data,{run:x=>x && placementBlockers(x),combine:block})
            if (selector) return {frames:[next,stationary(frame)],selector,write}
        }
        if (slots===WAIT && !moves && !data && !frame.packed) includeStationaryHoles(next)
        if (slots && !unresolved) write.spans=writtenSlots(data,next.data,n%2 ? (n-1)/2 : -1)
        return {frames:[next],write}
    }

    case D.APPEND:
    case D.PREPEND:
    case D.MISSING_PART: {
        const missing=op===D.MISSING_PART
        const items=missing ? R.span(1,marker(a.origins,MISSING)) : buffer(inputs)
        const first=op===D.PREPEND
        const result=compose(first ? [fixed(items),frame] : [frame,fixed(items)])
        return {frames:[result],write:writes(LENGTH | (missing?MISSING_WRITE:EXTEND),0,0,items.length)}
    }
    case D.TAKE_FIRST:
    case D.TAKE_LAST: {
        if (!frame.hi) return {frames:[frame],write:writes(LENGTH),item:HOLE}
        const rear=op===D.TAKE_LAST,i=rear ? n-1 : 0
        const write=!n || rear && n!==frame.hi ? pending(true) :
            {...writes(LENGTH),remove:{i,j:i+1}}
        const item=cellAt(frame,0,rear)
        if (!data) {
            const kept=n && crop(frame,+!rear,+rear)
            if (kept) return {frames:[kept],item,write}
            const next=frame.hi===1 ? empty() : variable(frame.blockers,Math.max(0,n-1),
                project(resize(false,true,1),frame.hi),mayMark(frame))
            if (!next.data && n>1) {
                next.terms=trimTerms(frame,+!rear,+rear)
                if (!next.terms) keepEnds(frame,next,rear ? n-1 : 0,rear ? 0 : n-1,+rear)
            }
            if (!next.data && frame.movement) selectionBands(next,frame,+!rear,n-(+rear))
            if (!next.data && frame.packed) next.packed=true
            if (n && frame.omission) next.omission=true
            if (frame.uniform) next.uniform=frame.uniform
            const before=S.relativeSupport(frame)
            if (before.gaps) next.gaps=S.contract(before.gaps,n,i,i+1)
            S.relocate(before,next,0,frame.hi,rear ? undefined : g=>Math.max(0,g-1))
            return {frames:[next],item,write}
        }
        const body=Edit.replace(data,i,i+1,R.span(0))
        const next=fixed(body,S.contract(gaps,n,i,i+1))
        if (frame.movement) selectionBands(next,frame,+!rear,n-(+rear))
        if (frame.movingControl && n>1) next.movingControl=frame.movingControl
        S.relocate(frame,next,0,n,g=>g>i ? g-1 : g,i)
        return {frames:[next],item,write}
    }
    case D.REPAIR: {
        const loss=S.unplaced(frame)
        const next=Recovery.repaired(frame,LIMIT,loss,ctx.token)
        if (frame.deep && !next.deep) next.deep=frame.deep
        if (frame.erasure && !next.erasure && !next.data) next.erasure=frame.erasure
        if (rejection?.required || loss.certain && frame.hi<LIMIT)
            return {frames:[next],write:writes(REPAIR)}
        if (rejection || loss.possible && frame.lo<LIMIT &&
            (!loss.certain || frame.hi>=LIMIT)) {
            return {frames:[next],write:pending(WAIT)}
        }
        return {frames:[next],write:next===frame ? unchanged : writes(REPAIR)}
    }
    case D.RESIZE: {
        if (veto(a)) return skipped(frame,a,false)
        if (failure(a)) {
            const next=lostWidth(frame,a,true)
            return {frames:[next],direct:a,write:!frame.hi ? writes(GAP) : data ? writes(LOSS,0,n) : pending(true)}
        }
        if (a.blockers) {
            const direct=options(a)===OK ? undefined : a
            const next=variable(block(a.blockers,frame.blockers),0,project(widthStep(desc,a).high,frame.hi))
            if (S.unplaced(frame).possible || !n && options(a)&ORDINARY) next.gapChoice=next.blockers
            if (rejection || options(a)&SKIP) next.rejection=report(undefined,next.blockers,false)
            // A positive length retains a leading gap. A zero length
            // clears it. Keep the alternatives separate so a later
            // bounded write can establish an obligatory final report.
            const leading=S.summarize(gaps,0,0,true)
            if (leading && n && !(options(a)&SKIP)) {
                next.lo=1
                next.gaps=S.loss(undefined,1,leading,0,0)
                return {frames:[empty(),next],selector:a.blockers,direct,write:pending(true)}
            }
            return {frames:[next],direct,write:pending(true)}
        }
        if (!a.value) return {frames:[empty()],write:writes(LENGTH)}
        const next=resized(frame,a.value,S.resize(gaps,n,a.value),Math.min(frame.hi,a.value-1))
        return {frames:[next],write:writes(LENGTH)}
    }
    case D.GROW:
    case D.TRIM:
        return directional(frame,op===D.GROW,desc.counted,a)
    case D.FILL:
    case D.COPY: {
        const fill=op===D.FILL
        if (!data) {
            if (!mayCover(n,frame.hi,inputs,fill,desc.counted)) return {frames:[frame],write:unchanged}
            const controls=fill ? inputs.slice(1) : inputs
            const {vetoed,vetoBlockers,result}=failures(controls)
            if (!fill || vetoed || vetoBlockers || controls.some(x=>failure(x) || x.blockers)) {
                let next=hiddenCells(frame,controls.reduce((p,x)=>block(p,x.blockers),vetoBlockers))
                const key=next.blockers
                if (vetoed || vetoBlockers) next.rejection=report(undefined,key,false)
                const range=!fill && copyIntersection(n,frame.hi,inputs,desc.counted)
                const required=range && packed(frame)
                if (required) {
                    next.packed=true
                    if (range.lo<range.hi)
                        next=fixedFront(next,range.lo,range.hi,unresolvedSlot(key,true,next.mayLose),ctx.token)
                }
                return {frames:[next],direct:options(result)===OK ? undefined : held(key),
                    write:pending(required ? true : WAIT)}
            }
            const project=desc.counted ? counted : selection
            const args=[b?.value ?? 0,c?.value ?? (desc.counted ? 0 : Infinity)]
            const low=project(n,...args),high=project(frame.hi,...args)
            if (low.i===0 && high.i===0 && high.j===frame.hi) {
                return {frames:[filled(frame,a,ctx.token)],write:n ? n===frame.hi ? writes(0,0,n) : pending(true) : pending(WAIT)}
            }
            let next=frame
            if (low.i!==high.i || low.j!==high.j) {
                next=hiddenCells(frame)
                // Only the prefix before the earliest candidate and
                // the covered region can escape without the width.
                const head=frame.terms?.[0]
                if (low.i && head?.data && head.lo>=low.i) {
                    next.terms=[fixed(R.restrict(head.data,0,low.i)),
                        variable(frame.blockers,n-low.i,frame.hi-low.i,next.mayLose)]
                }
            }
            if (high.i<low.j) next=fixedFront(next,high.i,low.j,a,ctx.token)
            return {frames:[next],write:pending(high.i<low.j ? true : WAIT)}
        }
        const mapped=overwrite(data,inputs,fill,desc.counted,ctx.token)
        if (!mapped) return {frames:[frame],write:unchanged}
        if (mapped.veto) return skipped(frame,mapped.veto,false)
        const next=mapped.pending ? replaceCells(frame,mapped.tree) :
            replaceCells(frame,mapped.tree,mapped.lo,mapped.hi)
        if (mapped.alternate) return {frames:[next,reject(frame,mapped.direct)],
            selector:mapped.alternate,direct:mapped.direct,write:pending(true)}
        if (mapped.rejection) next.rejection=report(undefined,mapped.rejection,false)
        if (mapped.pending) {
            next.blockers=block(next.blockers,mapped.pending)
            if (frame.movement) next.movingControl=mapped.pending
        }
        if (mapped.survivor) next.survivor=mapped.survivor
        if (mapped.erased) next.erasure={data,amount:mapped.erased}
        const write=mapped.pending ? pending(mapped.required || WAIT) : writes(0,mapped.lo,mapped.hi)
        if (!mapped.pending && mapped.spans) write.spans=mapped.spans
        return {frames:[next],write,direct:mapped.direct}
    }
    case D.EXPAND:
        return flatten(frame,a,ctx.cycle)
    case D.PERMUTE: {
        const step=sort(frame,a,ctx.host,desc.dense)
        if (step.veto) return skipped(frame,step.root,desc.dense)
        if (!desc.dense && step.root && options(step.root)===(ORDINARY|SKIP)) {
            const key=step.root.disposition ?? step.root.blockers
            // A required failure can still select accessible rejection
            // or blocked status. The failed direct result is common.
            return {frames:[reject(frame,step.root)],selector:key,root:held(key,OTHER,OK|ORDINARY),
                direct:step.root,action:step.action,write:pending(true)}
        }
        if (step.root) {
            const success=desc.dense ? copied(frame) : frame
            return {frames:[success],root:step.root,action:step.action,
                write:failure(step.root)?writes(STATUS):pending(data?.present || n && frame.packed ? true : WAIT)}
        }
        const write=step.writes===WAIT ? pending(WAIT) : step.writes ? writes(0,0,n) : unchanged
        if (!desc.dense && data && step.writes===true) write.spans=writtenSlots(data,step.result.data,-1,x=>x?.present)
        return {frames:[step.result],action:step.action,write}
    }
    case D.ISSUE: {
        const more=ctx.remaining ? variable(ctx.blockers,0,ctx.remaining,ctx.mayEmitMissingOutput) : empty()
        return {frames:[compose([frame,more])],root:ctx.scope,write:unchanged}
    }
    }
}

export function capacityFailure(capacity,owed) {
    const root=failed(union(capacity,owed?.certain))
    if (owed?.blockers) root.blockers=owed.blockers
    return root
}

function capacity(v,ctx,producers,owed,canGrow=true,shared) {
    if (v.root || !v.frames.length) return v
    const local=canGrow && v.frames.some(x=>x.hi>LIMIT)
    if (v.frames.some(x=>x.lo>LIMIT)) {
        // Keep the producer decision above. An impossible success
        // layout cannot supply a slot or become valid after a contraction.
        v.frames=v.frames.filter(x=>x.lo<=LIMIT)
        if (!v.frames.length) return inaccessible(capacityFailure(ctx.capacity,owed))
    }
    // One incoming producer is its own receipt. A local decision or
    // multiple different inputs need a ticket bound by the issuer.
    if (producers) for (const input of producers) {
        if (!v.producer) v.producer=input
        else if (v.producer!==input) (v.inputs ??= [v.producer]).push(input)
    }
    if (v.inputs || local) {
        if (!v.inputs && v.producer) v.inputs=[v.producer]
        if (local) v.local=shared ?? true
        v.producer=ctx.producer
    }
    return v
}

// Once a sort is undecided, later operations have no selected input
// order. Forward the dependency without projecting success or recovery.
// The issued predecessor supplies the real input when it settles.
function deferred(source,desc) {
    const {selector,root,producer}=source
    const key=block(root.blockers,selector)
    const direct=version([],selector,root,producer)
    const action=desc.kind===D.SORT ? {kind:CONDITIONAL,blockers:key} : undefined
    if (desc.port===D.RESULT) return {direct,action}
    const take=desc.operation===D.TAKE_FIRST || desc.operation===D.TAKE_LAST
    return {next:direct,direct,action,item:take ? held(key) : undefined,write:pending(WAIT)}
}
// A producer dependency can cross an otherwise empty copy. A direct
// result that never existed has no dependency on a hypothetical output.
export function transfer(source,desc,inputs,ctx={},summary,shared) {
    if (source.root && !(desc.operation===D.REPAIR && source.baseline)) {
        const {root,frames,selector,producer}=source
        if (failure(root)) return {next:source,direct:version([],selector,root,producer),write:unchanged}
        if (!frames.length || source.sorting || desc.kind===D.SORT) return deferred(source,desc)
        // The failure path does no work. On success it is the *new*
        // projection that can agree with failure on a positive Error
        // query. Never publish its actions or writes before access.
        const success=version(frames,selector,undefined,producer)
        const step=transfer(success,desc,inputs,ctx,summary,shared)
        const key=block(root.blockers,selector)
        function guarded(v) {
            const access=v.root ? choice({...root,outcomes:options(root)&~OK},v.root,key) : root
            const result={...v,selector:block(selector,v.selector),root:access}
            // A sole new producer is conditional too. Like a joint
            // ticket it cannot be selected until access is established.
            if (v.producer && v.producer!==producer && !v.inputs && !v.local)
                result.inputs=[v.producer]
            if (result.inputs || result.local) {
                result.access=key
                result.producer=producer
            }
            return result
        }
        const direct=guarded(step.direct)
        const action=step.action && step.action.kind!==IGNORE ?
            {kind:CONDITIONAL,blockers:block(key,step.action.blockers)} : step.action
        if (!step.next) return {direct,action}
        const next=step.next===success ? source : guarded(step.next)
        if (next!==source) delete next.baseline
        return {next,direct,action,item:step.item && held(key),
            write:step.write.changed===false ? unchanged : pending(WAIT)}
    }
    if (inputs.length>desc.roles.length) inputs=inputs.slice(0,desc.roles.length)
    // An unrestricted copy can forward the captured suppliers themselves,
    // including unresolved placements. Never forward a receiver rejection
    // or its authority to repair a failed producer.
    if (desc.operation===D.SELECT && !inputs.length && !desc.counted && !source.local &&
        !source.inputs && !source.recovery && !source.frames.some(part=>part.rejection)) return {direct:source}
    // Only an established failure owns a baseline. Even a pending
    // cause can be repaired once no successful permutation is possible.
    const repair=source.baseline
    const base=repair ?? source
    if (desc.operation===D.JOIN) {
        const {frames,selector,producers}=concatenate(source,inputs,ctx.token)
        return {direct:capacity(version(frames,selector,undefined,source.producer),ctx,producers)}
    }
    const op=desc.operation
    const reset=op===D.REPAIR || op===D.RESIZE && (inputs[0].value===0 || inputs[0].blockers && !failure(inputs[0]))
    const carry=desc.port!==D.RESULT && !reset
    const preserves=op===D.REPAIR || op===D.EXPAND || op===D.SELECT && !inputs.length && !desc.counted
    let cleanSelection=false
    const rows=base.frames.map(part=>{
        // These are single-edit proofs about the preceding destinations.
        // They cannot justify a bound after a new overwrite.
        let f=reset ? part : copied(part)
        if (!preserves && (f.erasure || f.survivor || f.deep)) {
            const {erasure,survivor,deep,...current}=f
            f=op===D.REFLECT ? {...current,erasure,deep} : current
        }
        const row=update(f,desc,inputs,ctx,base.frames.length>1,summary)
        if (repair) row.write=writes(REPAIR)
        if (f.prefix && !preserves) row.frames=row.frames.map(next=>{
            if (next===f || next.prefix!==f.prefix) return next
            const {prefix,...current}=next
            return current
        })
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
            row.frames=[alternatives(row.frames,block(base.selector,row.selector))]
        }
        if (carry && part.rejection) row.frames=row.frames.map(next=>onReceiver(part,next))
        return row
    })
    let selector=base.selector
    for (const row of rows) selector=block(selector,row.selector)
    const root=resultOf(rows,"root",selector)
    const returned=resultOf(rows,"direct",selector)
    const action=actionOf(rows,selector)
    const frames=rows.flatMap(row=>row.frames)
    if (cleanSelection && frames.length===1 && !root) selector=undefined
    const producers=desc.kind===D.FLAT && required(rows)
    const grows=op===D.APPEND || op===D.PREPEND || op===D.MISSING_PART || op===D.ISSUE ||
        op===D.EXPAND || op===D.GROW && desc.counted || op===D.REPLACE && inputs.length>2
    const joint=desc.port===D.BOTH && grows ? shared ?? {} : undefined
    const output=capacity(version(frames,selector,root,base.producer),ctx,producers,resultOf(rows,"owed",selector,alternative),grows,joint)
    if (desc.kind===D.SORT && root && !failure(root)) output.sorting=true
    if (desc.port===D.RESULT) return {direct:output,action}
    let write=effect(rows)
    let direct=output
    if (output.root && (desc.kind===D.SORT || !root)) {
        const failedRoot=failure(output.root) ? output.root : returned && failure(returned) && returned
        if (failedRoot) {
            output.baseline=source
            direct=inaccessible(failedRoot)
        }
        if (!root) write=writes(STATUS)
    }
    else if (returned && (failure(returned) || desc.port===D.RECEIVER)) direct=inaccessible(returned)
    else if (desc.port===D.BOTH) {
        const batches=rows.map(row=>row.removed ?? empty())
        direct=version(batches,selector,returned,output.producer)
        if (output.local) {
            direct.local=output.local
            direct.inputs=output.inputs
        }
    }
    const next=write.changed===false && desc.kind!==D.OPEN ? source : output
    const item=resultOf(rows,"item",selector)
    if (direct===output) direct=next.recovery ? version(next.frames,next.selector,next.root,next.producer) : next
    return {next,direct,write,action,plan:commonPlan(rows),item}
}
