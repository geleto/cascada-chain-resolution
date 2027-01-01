import * as S from "./scatter.js"
import * as R from "./rope.js"
import { compose, copied, fixed, variable, alternatives, members, segments, packed, mapLayout, qualified } from "./layout.js"
import { LIMIT } from "./coordinates.js"
import { counts, substitute } from "./cycles.js"
import { MISSING, scalar, failure, marker, sources, sourceBlockers, LOST, veto, payload, choice, reduceUses,
    options, SKIP, ORDINARY, held, placementBlockers, unresolvedSlot } from "./facts.js"
import { union, block, common, unresolved } from "./evidence.js"

// Until classification, the part may expand a captured Array with
// unplaced loss, even at zero width. Typed scalars never take this path.
function unclassified(blockers,hi=LIMIT) {
    return {...variable(blockers,0,hi),gapChoice:blockers}
}

// One level can contribute at most one native Array per occurrence.
// At a deeper or unresolved depth even one occurrence can overflow.
function expansionCeiling(n,deeper) {
    return n && (n===1 && !deeper ? LIMIT : LIMIT+1)
}

function classifiedLeaf(cell) {
    if (cell.ownFailure && !cell.structural) {
        const {origins,blockers}=cell.ownFailure
        const loss=marker(origins,MISSING,unresolved(origins,blockers))
        if (blockers) loss.blockers=blockers
        return loss
    }
    if (!scalar(cell) && !cell.structural) {
        if (failure(cell)) {
            const refs=sources(cell)
            cell={...marker(refs,MISSING,unresolved(cell.mayMark ? undefined : refs,cell.blockers)),blockers:cell.blockers}
        } else if (cell.blockers) return
    }
    return cell
}

function leaf(cell) {
    const slot=classifiedLeaf(cell)
    return slot ? fixed(R.span(1,slot)) : unclassified(cell.blockers)
}

function combine(parts) {
    if (parts.length===1) return parts[0]
    return compose(parts)
}

// Project a conditional *use* first. Its alternatives can contribute
// different numbers of emitted positions, even at a single outer slot.
// A common singleton still supplies all the ordinary point decisions.
function selected(a,b,key) {
    const left=a[0],right=b[0]
    if (a.length===1 && b.length===1 && left.data && right.data && left.lo===1 && right.lo===1 &&
        !left.gaps && !right.gaps && !S.moving(left) && !S.moving(right)) {
        const cell=choice(R.at(left.data,0),R.at(right.data,0),key)
        return [fixed(R.span(1,cell))]
    }
    return [alternatives([...a,...b],key)]
}

// A choice owns the conditional producer edges until the selector
// resolves. Only a producer common to every branch is unconditional.
export function required(parts) {
    const first=parts[0]?.producers
    if (!first || parts.length===1) return first
    let common
    for (const p of first) if (parts.every(x=>x.producers?.has(p))) (common ??= new Set()).add(p)
    return common
}

function branch(a,b,key) {
    const selector=block(key,block(a.selector,b.selector))
    return {frames:selected(a.frames,b.frames,selector),selector,producers:required([a,b])}
}

// Spread joins refer to the captured version. A receipt alone does not
// classify an undecided contribution. Receiver rejections never spread.
function spread(cell) {
    if (cell.choices) return reduceUses(cell,spread,branch)
    if (cell.array && !cell.ownFailure && !cell.structural) {
        const {frames,root,selector,producer}=cell.array
        const parts=root ? [failure(root) ? leaf(root) : unclassified(root.blockers)] : frames
        return {frames:parts,selector,producers:producer && new Set([producer])}
    }
    const piece=leaf(cell)
    // A single unclassified argument contributes its own positions in
    // order. A later growth can guarantee some of those addresses even
    // before we know whether they hold an occupant or a hole.
    if (!piece.data) piece.uniform=unresolvedSlot(piece.blockers,undefined,true)
    return {frames:[piece]}
}

// The scalar provider consumes precisely the same contribution as a
// full join. Keep no payload or child layout after measuring the bounds.
export function contributionWidth(cell) {
    const {frames,selector,producers}=spread(cell)
    let low=Infinity,high=0,blockers=selector
    for (const frame of frames) {
        low=Math.min(low,frame.lo)
        high=Math.max(high,frame.hi)
        blockers=block(blockers,frame.blockers)
    }
    // One spread selects at most one unconditional producer. A failed
    // operand received as data contributes a marker without that edge.
    return {low,high,blockers,producer:producers?.values().next().value}
}

// Every included contribution is required. Only alternatives within
// one contribution take the intersection of producer edges (above).
function expansion(selector) {
    const parts=[]
    let producers
    function add(piece) {
        parts.push(piece.frames)
        selector=block(selector,piece.selector)
        if (piece.producers) for (const p of piece.producers) (producers ??= new Set()).add(p)
    }
    function finish(project=combine) {
        return {frames:layouts(parts,selector,project),selector,producers}
    }
    return {add,finish}
}

// The same capture can occur before and after a held part. Name each
// copy by its issued argument, before a cut can hide an earlier use of
// the same token. Keep the span shared and derive keys only on access.
// The pilot provider supplies distinct string or numeric occurrence keys.
function placed(frame,operation,argument) {
    const prefix=":"+typeof operation+":"+String(operation).length+":"+operation+":"+argument+":"
    return qualified(frame,prefix)
}

export function concatenate(source,inputs,operation) {
    const out=expansion(source.selector)
    out.add({frames:source.frames})
    for (const input of inputs) out.add(spread(input))
    // Compare captured alternatives before removing receiver-only
    // rejections or qualifying the occurrence keys of a repeated use.
    return out.finish(group=>combine(group.map((piece,i)=>
        i && inputs[i-1].array ? placed(copied(piece),operation,i) : copied(piece))))
}

function layouts(parts,selector,project) {
    // A choice solely among empty contributions cannot move an
    // indexed supplier. Fold those duties separately when a later
    // operand still has different indexed layouts.
    let varying=parts.findIndex(options=>options.length>1 && options.some(p=>p.hi))
    if (varying<0) varying=parts.findIndex(options=>options.length>1)
    if (varying<0) return [project(parts.map(x=>x[0]))]
    // Preserve one correlated edit until it has supplied its projected
    // totals. Independent unresolved widths contribute bounds as pieces.
    const choice=parts[varying]
    const same=options=>options.length===choice.length && options.every((x,i)=>x===choice[i])
    const fixedParts=parts.map(options=>same(options) ? undefined : alternatives(options,selector))
    return choice.map(part=>project(fixedParts.map(piece=>piece ?? part)))
}

// A known failure can change its role, but it cannot expand. One
// classification measures both facts, including inside choices.
const INERT=0, CHANGE_ROLE=1, CAN_EXPAND=2
function kind(x) {
    if (x?.choices) return reduceUses(x,kind,(a,b)=>Math.max(a,b))
    if (!x || x.present===false || x.structural) return INERT
    if (x.ownFailure) return CHANGE_ROLE
    if (scalar(x)) return INERT
    if (failure(x)) return CHANGE_ROLE
    return x.array || x.blockers ? CAN_EXPAND : INERT
}
const sensitive=x=>kind(x)!==INERT
const mayExpand=x=>kind(x)===CAN_EXPAND
// A still unclassified payload may be a scalar. Its successful
// classification can eliminate depth conversion, even after failure.
const requiredDepth=x=>!!sensitive(x) && !x.mayMark && !!(x.array || x.ownFailure || failure(x)) && !!x.present

// The boundary retains a payload, a positive depth can expand or mark
// it. An undecided part is a terminal with bounds for each use. Never
// pick a particular child layout or turn possible presence into absence.
function alphabet(input,depth,skipped) {
    const symbols=new Map()
    function intern(part,level) {
        if (!symbols.has(part)) symbols.set(part,{level,boundary:[],rule:[]})
        return symbols.get(part)
    }
    const start=intern(input,skipped)
    // Insertion order visits the shortest path to a shared node first.
    for (const [part,node] of symbols) {
        if (!part.data || S.moving(part)) {
            const refs=S.evidenceAt(part)
            const pending=block(block(part.selector,part.blockers),refs?.blockers)
            const gap=refs?.certain
            const high=part.data ? 0 : part.hi
            const low=!part.data && packed(part) ? part.lo : 0
            node.boundary.push({target:{pending,gap,low,high},count:1})
            node.rule.push({target:{pending,gap,high:high && LIMIT+1},count:1})
            if (!part.data) continue
        }
        let offset=0
        function seam(i) {
            // Holes emit nothing. Their gaps meet at the same prefix.
            const gap=S.summarize(part.gaps,offset,i,true)
            if (!gap) return
            const term={target:{gap},count:1}
            node.boundary.push(term)
            if (node.level<depth) node.rule.push(term)
        }
        R.visitRuns(part.data,(cell,count,i,step)=>{
            if (!cell || cell.present===false) return
            if (part.gaps) seam(i)
            offset=i+count
            const set=count>1 && S.select(part.gaps,{i,j:offset,first:i+1,last:offset-1})
            const interior=set && {set,gap:S.summarize(set,0,count,true)}
            const use=cell.present ? {cell} : {pending:placementBlockers(cell),high:1}
            node.boundary.push({target:use,count,interior,step})
            if (node.level>=depth) return
            let target=use
            if (sensitive(cell)) {
                if (!cell.present || cell.choices) target=mayExpand(cell) ?
                    {pending:placementBlockers(cell)} : {pending:placementBlockers(cell),low:cell.present ? 1 : 0,high:1}
                else if (cell.array && !cell.ownFailure && !cell.array.root) {
                    const {frames,selector}=cell.array
                    target=frames.length===1 ? intern(frames[0],node.level+1) : {pending:selector}
                } else {
                    const outcome=leaf(cell.ownFailure ? cell : cell.array?.root ?? cell)
                    target=outcome.data ? {cell:R.at(outcome.data,0)} : {pending:outcome.blockers}
                }
            }
            node.rule.push({target,count,interior,step:target===use && step})
        })
        if (part.gaps) seam(part.data.length)
    }
    return start
}

function countShape(start,depth,limit,work,skipped) {
    const cap=limit+1
    const emitted=counts(start,depth,cap,work,skipped)
    let lo=0,hi=0,marked=0,blockers,structural,surviving
    for (const [{cell,pending,gap,low=0,high=cap},n] of emitted) {
        if (gap) surviving=union(surviving,gap)
        if (pending) {
            blockers=block(blockers,pending)
            lo=Math.min(cap,lo+n*low)
            hi=Math.min(cap,hi+n*high)
        } else if (cell) {
            lo=Math.min(cap,lo+n)
            hi=Math.min(cap,hi+n)
            if (cell.structural) {
                marked=Math.min(cap,marked+n)
                structural=union(structural,cell.structural)
            }
        }
    }
    return {lo,hi,marked,structural,surviving,blockers,overflow:lo>limit,emitted}
}

export function finiteShape(input,depth,limit=LIMIT,work) {
    return countShape(alphabet(input,depth,0),depth,limit,work,0)
}

// Feedback through a late input can revisit a version with existing gaps.
// A gap is an absorbing zero-width symbol. Within a repeated run, keep
// the support on the original ranks until its unit has an emitted width.
// Determine capacity before building ordered powers. A transient symbol
// can vanish at the boundary, so cap repetitions separately per symbol.
function finiteCycle(input,depth,skipped) {
    const root=alphabet(input,depth,skipped)
    const shape=countShape(root,depth,LIMIT,undefined,skipped)
    if (shape.overflow) return variable(undefined,shape.lo,shape.hi)
    if (shape.blockers) return {...variable(shape.blockers,shape.lo,shape.hi),
        gapChoice:shape.blockers,surviving:shape.surviving}
    function build(entries) {
        const out=new R.Builder()
        for (const {target,count,interior,step} of entries) out.append(interior || step ?
            R.span(1,{unit:R.span(1,target),width:count,interior:interior?.set,step}) : R.span(count,target))
        return out.finish()
    }
    function step(word,rules,memo=new Map()) {
        return R.fold(word,{
            empty:R.span(0), combine:R.join,
            run(symbol,k) {
                if (symbol.unit) return R.span(k,{...symbol,unit:step(symbol.unit,rules,memo)})
                const unit=rules?.get(symbol) ?? (rules ? R.span(1,symbol) :
                    symbol.boundary ? build(symbol.boundary) : R.span(1,symbol))
                return R.repeat(unit,Math.min(LIMIT+1,k))
            }
        },memo)
    }
    const word=substitute(root,depth,skipped,build,step)
    const memo=new Map()
    function emit(word) {
        return R.fold(word,{empty:fixed(R.span(0)),combine:join,run(use,k) {
            if (use.gap) return fixed(R.span(0),S.loss(undefined,0,use.gap))
            if (!use.unit) return fixed(R.span(k,use.cell))
            const {width,interior,unit}=use
            const part=use.step ? fixed(R.run(width,R.at(unit,0).cell,use.step)) : R.repeat(emit(unit),width,join)
            if (!interior) return R.repeat(part,k,join)
            const gaps=S.flatten(interior,[{width,length:part.lo,set:part.gaps}],part.lo)
            return R.repeat(fixed(part.data,gaps),k,join)
        }},memo)
    }
    function join(a,b) { return compose([a,b]) }
    return emit(step(word))
}

// A failed scalar can change role at depth one but can never
// expand. Preserve its indexed occurrence and the failure at every
// depth, including when the depth control itself can fail.
function leafDepth(input,control) {
    function classify(x) {
        if (!sensitive(x)) return x
        if (!control.blockers) return classifiedLeaf(x)
        const refs=sources(x),key=control.blockers
        let use=choice(x,classifiedLeaf(x),key)
        if (options(control)&ORDINARY) {
            const loss=marker(refs,LOST,unresolved(undefined,key))
            loss.blockers=key
            use=choice(use,loss,key)
        }
        return use
    }
    return mappedDepth(input,classify)
}

// A change of role alone can introduce structural markers. It
// preserves the occupancy of every supplier, including nested terms.
function mappedDepth(input,classify) {
    const map=x=>x?.choices ? reduceUses(x,classify,choice) : classify(x)
    const transform=data=>{
        const {packed,stable}=R.uniform(data)
        return R.transform(data,map,false,{packed,stable})
    }
    return mapLayout(copied(input),transform,map,{mayMark:true})
}

function failedDepth(x,control) {
    if (!sensitive(x)) return x
    const loss=marker(union(control.origins,sources(x)),LOST,control.origins)
    const pending=sourceBlockers(x)
    if (pending) loss.blockers=pending
    return requiredDepth(x) ? loss : choice(x,loss,placementBlockers(x))
}

// Position depends on emitted prefix lengths. Until classification,
// every outer occurrence survives, even if its own piece becomes empty.
function keepLoss(input,output) {
    const refs=S.evidenceAt(input)
    if (!refs) return output
    const next={...output}
    const pending=block(input.blockers,input.selector)
    next.blockers=block(next.blockers,pending)
    next.surviving=union(next.surviving,refs.certain ??
        (S.unplaced(input).certain && unresolved(undefined,pending) || undefined))
    next.gapChoice=block(next.gapChoice,refs.blockers)
    return next
}

function open(input,control,cycle,walk,skipped) {
    const out=expansion(input.selector)
    let root,omitted=0
    const positive=control.value>skipped || control.blockers && !failure(control)
    for (const piece of segments(input)) {
        if (piece.data) {
            // Gap membership belongs to the enclosing layout. A term can
            // predate a repair, contraction or independent gap projection.
            const {gaps,frontier,surviving,gapChoice,...indexed}=piece
            const nested=flatten(indexed,control,cycle,walk,skipped)
            if (nested.root && failure(nested.root)) return nested
            root ??= nested.root
            if (!positive) omitted+=piece.lo-Math.max(...nested.frames.map(f=>f.hi))
            out.add(nested)
        } else {
            const key=block(piece.blockers ?? input.blockers,control.blockers)
            if (piece.hi && options(control)&SKIP) root ??= held(key)
            const hi=positive ? expansionCeiling(piece.hi,control.blockers || control.value>skipped+1) : piece.hi
            const unknown=variable(key,0,hi,!!(positive || failure(control) || piece.mayLose))
            if (positive && hi) unknown.gapChoice=key
            out.add({frames:[unknown]})
        }
    }
    return {...out.finish(group=>{
        const result=combine(group)
        // A cut can constrain the whole more tightly than the sum
        // of its terms. Neither zero nor failed depth can expand it.
        const limit=input.hi-omitted
        const bounded=!positive && result.hi>limit ? {...result,hi:limit} : result
        return keepLoss(input,bounded)
    }),root}
}

const classification={empty:INERT,run:kind,combine:(a,b)=>Math.max(a,b)}

// Share the result of a descent, never the number of times it occurs.
// An expansion that encountered a back edge may depend on the exact
// active path. Keep it out of the memo, including all its callers.
function traversal() {
    return {active:new Set(),completed:new Map(),cycles:0}
}

function descend(input,control,cycle,walk,skipped) {
    const depth=control.value
    if (walk.active.has(input)) {
        walk.cycles++
        return {frames:[depth===Infinity ? fixed(R.span(1,marker(cycle,MISSING))) :
            finiteCycle(input,depth,skipped)]}
    }
    const remaining=depth-skipped
    let memo=walk.completed.get(remaining)
    if (!memo) walk.completed.set(remaining,memo=new Map())
    if (memo.has(input)) return memo.get(input)
    const cycles=walk.cycles
    const result=flatten(input,control,cycle,walk,skipped)
    if (cycles===walk.cycles) memo.set(input,result)
    return result
}

// Project a translated span through the very same presence counts as
// its output. Clipped suppliers can begin before a cut. Count their
// excluded occupants in their own coordinates, never on the result.
function compactMovement(input,out) {
    const {data,movement}=input
    if (!movement || data.conditional || movement.some(b=>b.data.conditional)) return
    out.selector=input.selector
    out.movement=[]
    for (const b of movement) {
        if (!b.data.present) continue
        const packed=new R.Builder()
        R.visitRuns(b.data,(x,k,i,step)=>{
            if (x?.present) packed.append(R.run(k,x,step))
        })
        const body=packed.finish()
        const left=b.left ?? 0,right=b.right ?? 0
        const lo=R.occupied(data,Math.max(b.lo,left))-R.occupied(b.data,left-b.lo)
        const rear=R.occupied(R.reverse(data),Math.max(b.rear,right))-R.occupied(R.reverse(b.data),right-b.rear)
        const rest=out.lo-body.length
        const next={...b,data:body,lo,rear,hi:rest-rear,far:rest-lo}
        if (b.left!==undefined) {
            next.left=R.occupied(data,left)
            next.right=R.occupied(R.reverse(data),right)
        }
        out.movement.push(next)
    }
}

export function flatten(input,control=payload(1),cycle,walk,skipped=0) {
    const {data,gaps}=input
    if (input.uniform?.present && !sensitive(input.uniform)) return {frames:[copied(input)]}
    // A fixed insertion can hide the exact order behind one undecided
    // span. Include the original payloads in the test for relevant depth.
    if (data && input.movement && members(input,b=>b.data.present===b.data.length &&
        !R.fold(b.data,classification),true)) return {frames:[copied(input)]}
    const needed=data && (control.value>skipped || control.blockers || failure(control)) &&
        R.fold(data,classification)
    if (data && !needed && data.present===data.length) return {frames:[copied(input)]}
    // A failed depth preserves a packed skeleton. Transform its
    // suppliers before projecting individual positions. A variable
    // insertion can have additional, still optional occupants.
    if (failure(control) && !veto(control) && packed(input)) {
        return {frames:[mappedDepth(input,x=>failedDepth(x,control))]}
    }
    if (!data) {
        if (control.value<=skipped && packed(input)) return {frames:[copied(input)]}
        walk ??= traversal()
        walk.active.add(input)
        const result=open(input,control,cycle,walk,skipped)
        walk.active.delete(input)
        return result
    }
    if (needed && veto(control)) {
        let pending
        const required=R.visitRuns(data,x=>{
            if (!sensitive(x)) return
            if (reduceUses(x,requiredDepth,(a,b)=>a&&b)) return false
            pending=block(pending,placementBlockers(x))
        })===false
        if (required) return {root:control,frames:[]}
        // In the accessible case no element needed depth. Flat still
        // omits every hole in that case, including a conditional one.
        return {...flatten(input,payload(0)),root:held(pending)}
    }
    if (needed===CHANGE_ROLE && !failure(control)) {
        // No depth expands a child. Preserve the same moving occurrence
        // before and after depth settles, even when its role changes.
        const root=control.blockers && options(control)&SKIP ? held(control.blockers) : undefined
        return {...flatten(leafDepth(input,control),payload(0)),root}
    }
    const expand=needed===CAN_EXPAND && !failure(control)
    if (!input.movement && !S.moving(input) &&
        (expand && (control.blockers || gaps) || gaps && data.conditional)) {
        // Isolate both expansion and sparse compaction. A gap on
        // the fixed side keeps its distance from that end.
        const pieces=[]
        R.visitRuns(data,(x,k,i)=>{
            const variable=!!x && (x.present===undefined || expand && mayExpand(x))
            if (pieces.length && pieces.at(-1).variable===variable) pieces.at(-1).end=i+k
            else pieces.push({variable,i,end:i+k})
        })
        if (pieces.length>1) {
            walk ??= traversal()
            walk.active.add(input)
            const result=expansion(control.blockers)
            let root
            for (const {i,end:j} of pieces) {
                // Emit a seam once, on the piece to its right.
                const set=S.select(gaps,{i,j,first:i,last:j-Number(j<data.length)})
                const piece=flatten(fixed(R.restrict(data,i,j),set),control,cycle,walk,skipped)
                root ??= piece.root
                result.add(piece)
            }
            walk.active.delete(input)
            return {...result.finish(),root}
        }
    }
    if (needed && control.blockers) {
        const skeleton=data.present
        const root=options(control)&SKIP ? held(control.blockers) : undefined
        const positive=flatten(input,payload(1)).frames
        let lo=skeleton,hi=data.conditional ? data.length : skeleton,deeper=false
        for (const frame of positive) {
            let min=0,max=0
            members(frame,b=>R.visitRuns(b.data,(cell,k)=>{
                if (mayExpand(cell)) {
                    deeper=true
                    max+=k*(LIMIT+1)
                } else {
                    if (cell?.present) min+=k
                    max+=k
                }
            }))
            // Unknown children can still expand. They cannot consume
            // the fixed non-expanding suppliers on either side of them.
            if (!frame.data) {
                deeper=true
                max=LIMIT+1
            }
            lo=Math.min(lo,min)
            hi=Math.max(hi,max)
        }
        // Only the skeleton and the one-level boundary are inspected.
        // A child loss is a member at zero, a gap on expansion and a
        // member of the failed skeleton marker. It needn't refuse a loop.
        const output=variable(control.blockers,lo,hi)
        let left=data.length,right=0
        R.visitRuns(data,(x,k,i)=>{
            if (!x?.present || sensitive(x)) {
                left=Math.min(i,left)
                right=i+k
            }
            if (x?.present && failure(x)) output.deep=union(output.deep,x.origins)
            if (x?.members && x.array && !x.array.root) {
                let refs=x.members
                for (const part of x.array.frames)
                    refs=common(refs,S.summarize(part.gaps,0,part.lo,true))
                output.deep=union(output.deep,refs)
            }
        })
        if (left && S.summarize(gaps,0,left)) left=0
        if (right<data.length && S.summarize(gaps,right,data.length)) right=data.length
        const paid=left+data.length-right
        if (paid) output.terms=[fixed(R.restrict(data,0,left)),
            variable(control.blockers,lo-paid,hi-paid),fixed(R.restrict(data,right,data.length))]
        // Only the middle can acquire gaps. Keep both distances so
        // either fixed end can be read without deciding the depth.
        // A deeper Array may expose an unplaced loss. Do not descend
        // into it just to decide whether depth will ever consume it.
        const possible=deeper || positive.some(p=>S.unplaced(p).possible)
        if (gaps || possible) {
            const bounds={lo:left,hi:hi-data.length+right,rear:data.length-right,far:hi-left,
                blockers:control.blockers}
            output.frontier=[]
            if (gaps) output.frontier.push({...bounds,refs:S.summarize(gaps,0,data.length,true)})
            if (possible) output.frontier.push({...S.possibleLoss(hi,control.blockers),...bounds})
        }
        if (S.moving(input)) return {frames:[keepLoss(input,output)],root}
        return {frames:[output],root}
    }
    const depth=needed && !failure(control) ? Math.max(0,control.value) : 0
    if (depth) {
        walk ??= traversal()
        walk.active.add(input)
    }
    const result=expansion(),widths=[]
    function project(x,k,step) {
        if (x && x.present===undefined) {
            const key=placementBlockers(x)
            const expand=depth && mayExpand(x)
            const piece=variable(key,0,expand ? expansionCeiling(k,depth>skipped+1) : k,
                !!(expand || x.structural || x.mayMark || failure(control) && sensitive(x)))
            if (expand) piece.gapChoice=key
            else piece.packed=true
            return {frames:[piece],selector:key}
        }
        if (!x?.present) return {frames:[fixed(R.span(0))]}
        if (needed && failure(control)) return {frames:[fixed(R.run(k,failedDepth(x,control),step))]}
        if (!depth || !sensitive(x)) return {frames:[fixed(R.run(k,x,step))]}
        const expanded=!x.ownFailure && x.array
        const repeat=part=>R.repeat(part,k,(a,b)=>compose([a,b]))
        if (!expanded || expanded.root) {
            const piece=spread(x)
            piece.frames=piece.frames.map(frame=>repeat(!frame.data && depth>skipped+1 ?
                {...frame,hi:LIMIT+1} : frame))
            return piece
        }
        const nested=expanded.frames.map(captured=>descend(captured,control,cycle,walk,skipped+1))
        const producers=required(nested)
        const result={producers,selector:expanded.selector,frames:[]}
        if (expanded.producer) result.producers=new Set([expanded.producer,...producers ?? []])
        for (const deeper of nested) {
            result.selector=block(result.selector,deeper.selector)
            const parts=nested.length===1 ? deeper.frames :
                [alternatives(deeper.frames,deeper.selector ?? expanded.selector)]
            result.frames.push(...parts.map(repeat))
        }
        return result
    }
    R.visitRuns(data,(x,k,i,step)=>{
        // At depth zero, only presence can change the number of
        // outputs. Retain a whole fixed run even if its payload varies.
        const split=x?.choices && (x.present===undefined || needed && sensitive(x))
        const piece=split ? reduceUses(x,use=>project(use,k,step),branch) : project(x,k,step)
        result.add(piece)
        widths.push(k)
    })
    if (depth) walk.active.delete(input)
    return result.finish(group=>{
        const out=combine(group)
        if (!needed && out.data) compactMovement(input,out)
        if (!gaps && !S.moving(input) || out.lo>LIMIT) return out
        // A variable payload can still have a fixed width. Map outer
        // gaps through those widths even when a group has no data rope.
        if (out.lo!==out.hi || S.moving(input)) return keepLoss(input,out)
        const mapped=group.map((piece,i)=>({length:piece.lo,width:widths[i],set:piece.gaps}))
        return {...out,gaps:S.flatten(gaps,mapped,out.lo)}
    })
}
