// Fixed-slot writes. Work in destination order on the pre-edit tree.
// A source interval represents eligible occurrences, including a clean
// hole copied over a present slot. Self-only copies have no effect.
import * as R from "./rope.js"
import * as Edit from "./edit.js"
import { boundary, selection, counted } from "./coordinates.js"
import { HOLE, LOST, OK, ORDINARY, choice, options, failures, failure, failed, sources, sourceBlockers, marker } from "./facts.js"
import { union, block } from "./evidence.js"

const open=x=>x && (x.blockers || failure(x))
const occupied=x=>!!(x?.present || x?.ownFailure || x?.choices)

function possible(data) {
    return data.present || R.fold(data,{run:occupied,combine:(x,y)=>x||y})
}

function bounds(n,x,otherwise) {
    if (open(x)) return {lo:0,hi:n}
    const i=boundary(n,x?.value ?? otherwise)
    return {lo:i,hi:i}
}

// Clipping a count first avoids adding large input magnitudes. The
// upper source frontier advances until its end, or the count, is hit.
export function coverage(n,inputs,fill,byCount) {
    const [a,b,c]=inputs
    const s=bounds(n,b,0),t=fill ? s : bounds(n,a,0)
    const end=byCount ? n : bounds(n,c,n).hi
    const cap=byCount && !open(c) ? Math.min(n,Math.max(0,c?.value ?? 0)) : n
    const max=Math.min(cap,end-s.lo)
    if (max<=0 || t.lo===n) return
    if (!fill && s.lo===t.lo && Math.min(s.hi,end-1)===t.lo && Math.min(t.hi,n-1)===t.lo) return
    const hi=Math.min(n,t.hi+max,fill ? end : n)
    return {s,t,end,cap,lo:t.lo,hi,max}
}

function summarize(data,key) {
    return R.fold(data,{
        run:(cell=HOLE)=>({cell,active:occupied(cell),all:sources(cell),
            loss:cell.structural,pending:sourceBlockers(cell)}),
        combine:(a,b)=>({cell:choice(a.cell,b.cell,key),active:a.active||b.active,
            all:union(a.all,b.all),loss:union(a.loss,b.loss),pending:block(a.pending,b.pending)})
    })
}

function damage(old,supply,result) {
    const all=union(result.origins,union(sources(old),supply.all))
    const loss=union(old.structural,supply.loss)
    const cell=loss ? marker(all,old.role ?? LOST,loss) : failed(all)
    const pending=block(result.blockers,block(sourceBlockers(old),supply.pending))
    if (pending) cell.blockers=pending
    return cell
}

function conditional(data,area,fill,value,key,result) {
    const {s,t,end,cap,lo,hi}=area
    const out=new R.Builder()
    let changed=false, structural=false
    const supplied=fill && summarize(R.span(1,value),key)
    for (let i=lo;i<hi;) {
        const old=R.at(data,i) ?? HOLE
        let size=Math.min(hi-i,R.remaining(data,i))
        let supply=supplied
        if (!fill) {
            const first=s.lo+Math.max(0,i-t.hi)
            const last=Math.min(end-1,s.hi+Math.min(i-t.lo,cap-1))
            // Jump to a destination edge, either moving source frontier,
            // or the single possible self-copy. Saturated frontiers do
            // not introduce another event.
            size=Math.min(size,Math.max(0,t.hi-i)+R.remaining(data,first))
            const endOfRun=last+R.remaining(data,last)
            if (endOfRun<Math.min(end,s.hi+cap)) size=Math.min(size,endOfRun-last)
            if (first===last && t.hi!==t.lo && first>=i) size=Math.min(size,first-i || 1)
            if (first!==i || last!==i) supply=summarize(R.restrict(data,first,last+1),key)
        }
        let cell=old
        if (supply && (fill || occupied(old) || supply.active)) {
            changed=true
            if (failure(result)) cell=damage(old,supply,result)
            else {
                cell=choice(old,supply.cell,key)
                if (options(result)&ORDINARY) cell=choice(cell,damage(old,supply,result),key)
                structural ||= !!(old.structural || supply.loss) && !cell.structural
            }
        }
        out.append(R.span(size,cell))
        i+=size
    }
    if (changed) return {tree:Edit.replace(data,lo,hi,out.finish()),lo,hi,structural}
}

// D17 precedes veto. Only a genuinely effective destination can make
// a selector necessary, including under sparse and own-status transfer.
export function overwrite(data,inputs,fill,byCount) {
    const n=data.length
    const area=coverage(n,inputs,fill,byCount)
    if (!area) return
    const [a,b,c]=inputs
    const controls=fill ? inputs.slice(1) : inputs
    if (!controls.some(open)) {
        const cut=(byCount ? counted : selection)(n,b?.value ?? 0,c?.value ?? (byCount ? 0 : n))
        const {lo,hi}=area
        if (fill) return {tree:Edit.replace(data,lo,hi,R.span(hi-lo,a)),lo,hi}
        const pieces=Edit.overwrite(n,a?.value ?? 0,cut)
        if (!possible(R.restrict(data,lo,hi)) &&
            !possible(R.restrict(data,pieces[1].from,pieces[1].end))) return
        return {tree:Edit.remap(data,pieces),lo,hi}
    }
    const {vetoed,result}=failures(controls)
    const key=controls.reduce((refs,input)=>block(refs,input.blockers),undefined)
    const mapped=conditional(data,area,fill,a,key,result)
    if (!mapped) return
    if (vetoed) return {veto:result}
    if (key) {
        mapped.pending=key
        mapped.erased=area.max
        // With t < s, any original j >= s reached by the write must
        // already have been copied to t+(j-s). Count the source once.
        if (!fill && !open(a) && !open(b) && area.t.lo<area.s.lo) {
            const end=Math.min(area.hi,n)
            if (area.s.lo<end) mapped.survivor={
                data:R.restrict(data,area.s.lo,end),payload:!(options(result)&ORDINARY),
                lo:area.t.lo,hi:area.s.lo
            }
        }
    }
    if (options(result)!==OK) mapped.direct=result
    return mapped
}
