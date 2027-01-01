// Comparisons and conversions are producer actions. This pass determines
// demand and applies an already supplied stable permutation.
import * as R from "./rope.js"
import * as S from "./scatter.js"
import { fixed, denseCopy, alternatives, cellAt } from "./layout.js"
import { HOLE, WAIT, placementBlockers, failure, veto, held, dense, visible, scalar, options, failed, SKIP, OTHER } from "./facts.js"
import { block } from "./evidence.js"

export const IGNORE=0, COMPARE=1, CONDITIONAL=2

export function demand(tree) {
    let low=0,high=0,blockers,obstruction
    R.visitRuns(tree,(x,k)=>{
        if (!x || x.present===false) return
        const use=visible(x)
        if (x.present===undefined || use.blockers && !failure(use) && !scalar(use)) {
            high+=k
            blockers=block(blockers,use.blockers)
        } else if (use.value!==undefined || failure(use) || use.array || use.record || scalar(use)) {
            low+=k
            high+=k
            obstruction ||= failure(use)
        }
        if (low>=2 && obstruction) return false
    })
    const kind=low>=2 ? COMPARE : high<2 ? IGNORE : CONDITIONAL
    return {kind,obstruction,blockers:kind===CONDITIONAL ? blockers : undefined}
}

export function sort(input,comparator,host,copy) {
    if (!input.data && input.lo===1 && input.hi===1)
        input={...input,data:R.span(1,cellAt(input,0))}
    const {data,gaps,lo:n}=input
    if (!data) {
        if (input.hi<2) return {result:copy ? denseCopy(input) : input,
            action:{kind:IGNORE},writes:input.hi ? WAIT : false}
        return {action:{kind:CONDITIONAL,blockers:input.blockers},root:held(input.blockers)}
    }
    const action=demand(data)
    const required=action.kind===COMPARE
    if (action.kind===CONDITIONAL) return {action,root:held(action.blockers)}
    if (n===1 && data.conditional) {
        // No permutation can fail or move the slot. Presence only
        // chooses whether a mutating sort spreads its existing gaps.
        const slot=R.at(data,0)
        if (copy) return {action,result:S.sorted(input,denseCopy(fixed(data))),writes:true}
        if (slot?.present===false) return {action,result:input,writes:false}
        const sorted=S.sorted(input,fixed(data))
        const result=S.unplaced(input).possible ?
            alternatives([input,sorted],placementBlockers(slot)) : input
        return {action,result,writes:WAIT}
    }
    if (data.conditional) {
        // A conditional deletion may leave one sortable occurrence. Its
        // presence still determines the write and the sparse partition.
        let count=0, candidate, blockers, flags=false, uncertain=false
        R.visitRuns(data,(x,k)=>{
            flags ||= !!x?.ownFailure || x?.present===false && !!x.choices
            if (!x || x.present===false) return
            uncertain ||= x.present===undefined
            count+=k
            candidate=x
            blockers=block(blockers,placementBlockers(x))
        })
        if (uncertain && count===1 && !flags && !gaps && !S.moving(input)) {
            const first=copy ? dense(candidate) : candidate
            const tail=R.span(n-1,copy ? dense(HOLE) : HOLE)
            return {action,result:fixed(R.join(R.span(1,first),tail)),
                writes:copy ? true : WAIT}
        }
        if (uncertain) return {action,root:held(blockers)}
    }
    if (required && comparator) {
        if (failure(comparator)) return {action,root:comparator,veto:veto(comparator)}
        if (comparator.blockers) {
            // Invalid selection and successful selection consuming a
            // captured Error can agree on status before its exact cause.
            if (action.obstruction && !(options(comparator)&SKIP))
                return {action,root:{...failed(undefined,OTHER),blockers:comparator.blockers}}
            return {action,root:comparator}
        }
    }
    if (required && host?.failure) return {action,root:host.failure}
    if (required && !host?.order) {
        // Resolving the comparator cannot remove an obstruction on
        // the receiver. Its remaining conversions decide only the cause.
        const blockers=host?.blockers
        return {action,root:action.obstruction && blockers ?
            {...failed(undefined,OTHER),blockers} : held(blockers)}
    }
    const sorted=new R.Builder(),trailing=new R.Builder(),holes=new R.Builder()
    if (required) for (const i of host.order) sorted.append(R.span(1,R.at(data,i)))
    let root
    R.visitRuns(data,(x=HOLE,k,i,step)=>{
        if (!x.present) holes.append(R.run(k,copy ? dense(x) : x,step))
        else if (!required && data.present===1) sorted.append(R.run(k,x,step))
        else if (x.blockers && !scalar(x)) root=held(x.blockers)
        else if (!x.ownFailure && !failure(x) && !x.array && !x.record &&
            !scalar(x) && x.value===undefined) trailing.append(R.run(k,x,step))
        else if (!required) sorted.append(R.run(k,x,step))
    })
    if (root) return {action,root}
    const result=R.join(R.join(sorted.finish(),trailing.finish()),holes.finish())
    const writes=copy ? n>0 : data.present>0
    return {action,result:writes ? S.sorted(input,fixed(result)) : input,writes}
}
