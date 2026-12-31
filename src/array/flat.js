import * as S from "./scatter.js"
import * as R from "./rope.js"
import { compose, copied, fixed, variable, alternatives, members, segments, packed } from "./layout.js"
import { LIMIT } from "./coordinates.js"
import { counts, substitute } from "./cycles.js"
import { MISSING, scalar, failure, marker, sources, sourceBlockers, LOST, veto, payload, choice, reduceUses,
    options, SKIP, ORDINARY, held, placementBlockers } from "./facts.js"
import { union, block, common, unresolved } from "./evidence.js"

// Until classification, the part may expand a captured Array with
// unplaced loss, even at zero width. Typed scalars never take this path.
function unclassified(blockers) {
    return {...variable(blockers),gapChoice:blockers}
}

function leaf(cell) {
    if (cell.ownFailure && !cell.structural) {
        const {origins,blockers}=cell.ownFailure
        const loss=marker(origins,MISSING,unresolved(origins,blockers))
        if (blockers) loss.blockers=blockers
        return fixed(R.span(1,loss))
    }
    if (!scalar(cell) && !cell.structural) {
        if (cell.blockers) return unclassified(cell.blockers)
        if (failure(cell)) cell=marker(sources(cell),MISSING)
    }
    return fixed(R.span(1,cell))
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
        const parts=root ? [failure(root) ? leaf(root) : unclassified(root.blockers)] : frames.map(copied)
        return {frames:parts,selector,producers:producer && new Set([producer])}
    }
    return {frames:[leaf(cell)]}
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

export function concatenate(source,inputs) {
    const out=expansion(source.selector)
    out.add({frames:source.frames.map(copied)})
    for (const input of inputs) out.add(spread(input))
    return out.finish()
}

function layouts(parts,selector,project) {
    const varying=parts.findIndex(options=>options.length>1)
    if (varying<0) return [project(parts.map(x=>x[0]))]
    // Preserve one correlated edit until it has supplied its projected
    // totals. Independent unresolved widths contribute bounds as pieces.
    const choice=parts[varying]
    const same=options=>options.length===choice.length && options.every((x,i)=>x===choice[i])
    const fixedParts=parts.map(options=>same(options) ? undefined : alternatives(options,selector))
    return choice.map(part=>project(fixedParts.map(piece=>piece ?? part)))
}

function sensitive(x) {
    if (x?.choices) return reduceUses(x,sensitive,(a,b)=>a||b)
    return x && x.present!==false && !x.structural &&
        (x.ownFailure || !scalar(x) && (x.array || x.blockers || failure(x)))
}

// Captured pre-import graph, with fixed membership. Keep classification
// separate from the boundary cell: a failed P at the boundary remains
// payload and a positive remaining depth makes the same P a marker.
function alphabet(input,depth,skipped) {
    const symbols=new Map()
    function intern(part,level) {
        if (!symbols.has(part)) symbols.set(part,{level,boundary:[],rule:[]})
        return symbols.get(part)
    }
    const start=intern(input,skipped)
    // Insertion order visits the shortest path to a shared node first.
    for (const [part,node] of symbols) {
        R.visitRuns(part.data,(cell,count)=>{
            if (!cell?.present) return
            const use={cell}
            node.boundary.push({target:use,count})
            if (node.level>=depth) return
            let target=use
            if (sensitive(cell)) {
                if (cell.array && !cell.ownFailure && !cell.array.root) target=intern(cell.array.frames[0],node.level+1)
                else {
                    const outcome=leaf(cell.ownFailure ? cell : cell.array?.root ?? cell)
                    target=outcome.data ? {cell:R.at(outcome.data,0)} : {pending:outcome.blockers}
                }
            }
            node.rule.push({target,count})
        })
    }
    return start
}

function countShape(start,depth,limit,work,skipped) {
    const cap=limit+1
    const emitted=counts(start,depth,cap,work,skipped)
    let lo=0,hi=0,marked=0,blockers,structural
    for (const [{cell,pending},n] of emitted) {
        if (pending) {
            blockers=block(blockers,pending)
            hi=cap
        } else {
            lo=Math.min(cap,lo+n)
            hi=Math.min(cap,hi+n)
            if (cell.structural) {
                marked=Math.min(cap,marked+n)
                structural=union(structural,cell.structural)
            }
        }
    }
    return {lo,hi,marked,structural,blockers,overflow:lo>limit,emitted}
}

export function finiteShape(input,depth,limit=LIMIT,work) {
    return countShape(alphabet(input,depth,0),depth,limit,work,0)
}

// Only imported graphs can have back edges. Their indexed membership
// is fixed. Ordinary edits refer to older versions, never to themselves.
// Determine capacity before building ordered powers. A transient symbol
// can vanish at the boundary, so cap repetitions separately per symbol.
function finiteCycle(input,depth,skipped) {
    const root=alphabet(input,depth,skipped)
    const shape=countShape(root,depth,LIMIT,undefined,skipped)
    if (shape.overflow) return variable(undefined,shape.lo,shape.hi)
    if (shape.blockers) return {...variable(shape.blockers,shape.lo,shape.hi),gapChoice:shape.blockers}
    function build(entries) {
        const out=new R.Builder()
        for (const {target,count} of entries) out.append(R.span(count,target))
        return out.finish()
    }
    function step(word,rules) {
        return R.fold(word,{
            empty:R.span(0), combine:R.join,
            run(symbol,k) {
                const unit=rules?.get(symbol) ?? (rules ? R.span(1,symbol) :
                    symbol.boundary ? build(symbol.boundary) : R.span(1,symbol))
                return R.repeat(unit,Math.min(LIMIT+1,k))
            }
        })
    }
    const word=substitute(root,depth,skipped,build,step)
    return fixed(R.fold(step(word),{
        empty:R.span(0),combine:R.join,run:(use,k)=>R.span(k,use.cell)
    }))
}

// A failed scalar can change role at depth one but can never
// expand. Preserve its indexed occurrence and the failure at every
// depth, including when the depth control itself can fail.
function leafDepth(input,control) {
    const data=R.fold(input.data,{
        empty:R.span(0),combine:R.join,
        run(x,k) {
            if (!sensitive(x)) return R.span(k,x)
            const refs=sources(x),key=control.blockers
            let use=choice(x,marker(refs,MISSING),key)
            if (options(control)&ORDINARY) {
                const loss=marker(refs,LOST,unresolved(undefined,key))
                loss.blockers=key
                use=choice(use,loss,key)
            }
            return R.span(k,use)
        }
    })
    return {...copied(input),data}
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

function open(input,control,cycle,ancestry,skipped) {
    const out=expansion(input.selector)
    let root
    const positive=control.value>skipped || control.blockers && !failure(control)
    for (const piece of segments(input)) {
        if (piece.data) {
            // Gap membership belongs to the enclosing layout. A term can
            // predate a repair, contraction or independent gap projection.
            const {gaps,frontier,surviving,gapChoice,...indexed}=piece
            const nested=flatten(indexed,control,cycle,ancestry,skipped)
            if (nested.root && failure(nested.root)) return nested
            root ??= nested.root
            out.add(nested)
        } else {
            const key=block(piece.blockers ?? input.blockers,control.blockers)
            if (piece.hi && options(control)&SKIP) root ??= held(key)
            const hi=piece.hi && positive ? piece.hi===1 ? LIMIT : LIMIT+1 : piece.hi
            const unknown=variable(key,0,hi,!!(positive || failure(control) || piece.mayLose))
            if (positive && hi) unknown.gapChoice=key
            out.add({frames:[unknown]})
        }
    }
    return {...out.finish(group=>keepLoss(input,combine(group))),root}
}

const classification={empty:false,run:sensitive,combine:(a,b)=>a||b}

export function flatten(input,control=payload(1),cycle,ancestry,skipped=0) {
    const {data,gaps}=input
    if (!data) {
        if (control.value<=skipped && packed(input) || input.uniform?.present && !sensitive(input.uniform))
            return {frames:[copied(input)]}
        return open(input,control,cycle,ancestry,skipped)
    }
    // An insertion can hide the exact order behind one undecided span.
    // Test the possible members, including the original payloads.
    if (input.movement && members(input,b=>b.data.present===b.data.length &&
        !R.fold(b.data,classification),true)) return {frames:[copied(input)]}
    let needed=false
    if (control.value>skipped || control.blockers || failure(control))
        needed=R.fold(data,classification)
    if (!needed && data.present===data.length)
        return {frames:[copied(input)]}
    if (needed && veto(control)) {
        let pending
        const required=R.visitRuns(data,x=>{
            if (!sensitive(x)) return
            if (x.choices ? reduceUses(x,sensitive,(a,b)=>a&&b) : x.present) return false
            pending=block(pending,placementBlockers(x))
        })===false
        if (required) return {root:control,frames:[]}
        return {root:held(pending),frames:[copied(input)]}
    }
    if (needed && control.blockers) {
        const skeleton=data.present
        const root=options(control)&SKIP ? held(control.blockers) : undefined
        if (skeleton===data.length && !input.movement &&
            R.visitRuns(data,x=>sensitive(x) && (x.array || x.blockers || x.choices) ? false : true)!==false)
            return {frames:[leafDepth(input,control)],root}
        const positive=flatten(input,payload(1)).frames
        let lo=skeleton,hi=skeleton
        for (const frame of positive) {
            if (!frame.data) return {frames:[keepLoss(input,unclassified(block(control.blockers,frame.blockers)))],root}
            let min=0,max=0
            R.visitRuns(frame.data,(cell,k)=>{
                if (sensitive(cell)) max+=LIMIT
                else {min+=k;max+=k}
            })
            lo=Math.min(lo,min)
            hi=Math.max(hi,max)
        }
        // Only the skeleton and the one-level boundary are inspected.
        // A child loss is a member at zero, a gap on expansion and a
        // member of the failed skeleton marker. It needn't refuse a loop.
        const output=variable(control.blockers,lo,hi)
        if (gaps) output.surviving=S.summarize(gaps,0,data.length,true)
        if (gaps || positive.some(p=>p.gaps || p.gapChoice)) output.gapChoice=control.blockers
        let left=data.length,right=0
        R.visitRuns(data,(x,k,i)=>{
            if (!x?.present || sensitive(x)) {
                left=Math.min(i,left)
                right=i+k
            }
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
        return {frames:[output],root}
    }
    const depth=needed && !failure(control) ? Math.max(0,control.value) : 0
    if (depth) {
        ancestry ??= new Set()
        ancestry.add(input)
    }
    const result=expansion(),widths=[]
    function project(x,k) {
        if (x && x.present===undefined) {
            const key=placementBlockers(x)
            const expand=depth && !scalar(x)
            const piece=variable(key,0,expand ? k===1 ? LIMIT : LIMIT+1 : k,
                !!(expand || x.structural || x.mayMark))
            if (expand) piece.gapChoice=key
            return {frames:[piece],selector:key}
        }
        if (!x?.present) return {frames:[fixed(R.span(0))]}
        if (needed && failure(control) && sensitive(x)) {
            const refs=union(control.origins,sources(x))
            const loss=marker(refs,LOST,control.origins)
            const pending=sourceBlockers(x)
            if (pending) loss.blockers=pending
            return {frames:[fixed(R.span(k,loss))]}
        }
        if (!depth || !sensitive(x)) return {frames:[fixed(R.span(k,x))]}
        const expanded=!x.ownFailure && x.array
        const repeat=part=>R.repeat(part,k,(a,b)=>compose([a,b]))
        if (!expanded || expanded.root) {
            const piece=spread(x)
            piece.frames=piece.frames.map(repeat)
            return piece
        }
        const nested=expanded.frames.map(captured=>{
            if (!ancestry.has(captured)) return flatten(captured,control,cycle,ancestry,skipped+1)
            const part=depth===Infinity ? fixed(R.span(1,marker(cycle,MISSING))) :
                finiteCycle(captured,depth,skipped+1)
            return {frames:[part]}
        })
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
    R.visitRuns(data,(x,k)=>{
        const piece=x?.choices ? reduceUses(x,use=>project(use,k),branch) : project(x,k)
        result.add(piece)
        widths.push(k)
    })
    if (depth) ancestry.delete(input)
    return result.finish(group=>{
        const out=combine(group)
        if (!gaps && !S.moving(input) || out.lo>LIMIT) return out
        if (!out.data || S.moving(input)) return keepLoss(input,out)
        const mapped=group.map((piece,i)=>({length:piece.lo,width:widths[i],set:piece.gaps}))
        return {...out,gaps:S.flatten(gaps,mapped,out.lo)}
    })
}
