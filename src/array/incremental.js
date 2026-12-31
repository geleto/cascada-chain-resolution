// Standalone live supplier for the pilot. The adapter supplies the updated
// facts and owns the order in which changes reach this index. No host work,
// promises, semantic decisions or per-position continuations here.
import { ROPE, RESULT, BOTH } from "./describe.js"
import { cutSource } from "./transfer.js"
import { scan } from "./evaluate.js"
import { current,receiver } from "./capacity.js"
import { visitEvidence } from "./evidence.js"

const link=live=>({live})

// The owner must certify final inputs, placements and context for a
// dynamic supplier. Settled geometry alone cannot certify later access.
// The issuer can still consume the action, write, plan and returned item.
export function live(facts=scan) {
    function project(value,before) {
        if (before?.recovery && !value.local && !value.inputs) value=receiver(value,before)
        return current(value,true)
    }
    function resolve(target) {
        const node=target.live
        if (node.kind!==ROPE) return node
        const data=node.projection ?? node
        if (!data.value.producer) return node
        const value=project(data.value)
        if (data.value!==value) target.live=node.projection ?
            {kind:ROPE,projection:{...data,value}} : {...node,value}
        return target.live
    }
    function adopt(target,source,bindings,context,result) {
        const node=target.live, prior=node.predecessor.live
        if (prior.kind!==ROPE || result.value.local || result.value.inputs) return
        if (result.value===source.value && !result.write && !result.action && !prior.projection) {
            target.live=prior
            return
        }
        // Once an edit proves it did nothing, an unused argument can
        // stay pending forever. Keep its write receipt, not its inputs.
        const unchanged=result.value===source.value && !source.value.root &&
            result.write?.changed===false && !result.action && !result.item && !result.plan &&
            (prior.projection || !facts.slot || facts.slot===scan.slot)
        if (!unchanged && facts!==scan && !facts.settled?.(node,bindings,context)) {
            if (node.port===RESULT && node.description.port===BOTH && bindings[0]) {
                const before=prior.projection ?? prior
                const value=cutSource(before.value,bindings[0])
                if (value) target.live={...node,predecessor:link({kind:ROPE,value,view:before.view})}
            }
            return
        }
        if (bindings.some(x=>x?.link && x.link.live.kind!==ROPE)) return
        target.live={kind:ROPE,projection:result}
    }
    return {...scan,...facts,link,project,resolve,adopt}
}

// A demand owns only its outstanding intervals or one undecided field.
// The same id can occur in two intervals or in more than one reader.
export function subscriptions() {
    const users=new Map()
    let changes
    function remove(part) {
        part.owner.parts.delete(part)
        for (const id of part.keys) {
            const bucket=users.get(id)
            bucket.delete(part)
            if (!bucket.size) users.delete(id)
        }
    }
    function close(owner) {
        for (const part of owner.parts) remove(part)
        owner.ask=owner.reader=undefined
    }
    function retain(owner,q,blockers) {
        const part={owner,q,keys:new Set()}
        visitEvidence(blockers,(_,id)=>{
            if (part.keys.has(id)) return
            part.keys.add(id)
            if (!users.has(id)) users.set(id,new Set())
            users.get(id).add(part)
        })
        owner.parts.add(part)
    }
    function evaluate(owner,q) {
        const {reader,ask}=owner
        const {ready,take,done}=reader
        const answer=ask(q,take && ((i,span)=>take(i,span,owner)!==false && !!owner.reader))
        const wait=ready ? !ready(answer) : answer.pending
        if (!owner.reader) return
        if (wait) {
            if (ask.retain) owner.ask=ask.retain(q)
            return retain(owner,q,answer.pending ?? answer.blockers ?? answer.refs?.blockers ?? answer.invalid?.blockers)
        }
        if (answer.stopped || answer.invalid) close(owner)
        else if (answer.residual) {
            for (const part of answer.residual) retain(owner,part,part.blockers)
            return
        } else if (owner.parts.size) return
        else close(owner)
        done?.(answer)
    }
    // A visitor can settle an input or close a sibling in this transition.
    // Finish recording its coverage before consuming any such change. A
    // repeated narrowing can install a new use under the very same id.
    function drain() {
        for (const id of changes) {
            changes.delete(id)
            const bucket=users.get(id)
            if (bucket) for (const part of [...bucket]) {
                if (!bucket.has(part)) continue
                remove(part)
                evaluate(part.owner,part.q)
            }
        }
        changes=undefined
    }
    function watch(ask,q,reader) {
        const owner={ask,reader,parts:new Set()}
        const outer=!changes
        changes ??= new Set()
        evaluate(owner,q)
        if (outer) drain()
        return owner
    }
    function wake({id}) {
        if (changes) changes.add(id)
        else {
            changes=new Set([id])
            drain()
        }
    }
    return {watch,wake,close}
}
