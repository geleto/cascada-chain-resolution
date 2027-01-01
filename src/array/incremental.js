// Standalone live supplier for the pilot. The adapter supplies the updated
// facts and owns the order in which changes reach this index. No host work,
// promises, semantic decisions or per-position continuations here.
import { ROPE, RESULT, BOTH, SHAPE, ERROR_BOUND } from "./describe.js"
import { cutSource } from "./transfer.js"
import { scan } from "./evaluate.js"
import { current,receiver,retain as hold } from "./capacity.js"
import { visitEvidence } from "./evidence.js"
import { widths } from "./width-index.js"
import { WAIT } from "./facts.js"

const link=live=>({live})

// Bounds and arbitrary predicates can finish strictly before equality.
// Only this completion contract permits the shared exact-length index.
export const exactWidth=answer=>!!answer.invalid || answer.length!==undefined && answer.length!==WAIT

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
        // A final control does not certify a lazy slot substitution.
        // The placement owner can separately certify that every retained
        // supplier is final. Otherwise cut the original raw predecessor.
        const stable=!facts.slot || facts.slot===scan.slot || facts.placementsSettled?.(node,source.value)
        // Once an edit proves it did nothing, an unused argument can
        // stay pending forever. Keep its write receipt, not its inputs.
        const unchanged=result.value===source.value && !source.value.root &&
            result.write?.changed===false && !result.action && !result.item && !result.plan
        if (!stable || !unchanged && facts!==scan && !facts.settled?.(node,bindings,context)) {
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
    const index=widths(listen)
    let changes,batch
    function remove(part) {
        part.owner?.parts.delete(part)
        for (const id of part.keys) {
            const bucket=users.get(id)
            bucket.delete(part)
            if (!bucket.size) users.delete(id)
        }
    }
    function close(owner) {
        batch=undefined
        for (const part of owner.parts) remove(part)
        owner.drop?.()
        owner.drop=undefined
        owner.reader=undefined
    }
    function register(part,blockers) {
        visitEvidence(blockers,(_,id)=>{
            if (part.keys.has(id)) return
            part.keys.add(id)
            if (!users.has(id)) users.set(id,new Set())
            users.get(id).add(part)
        })
    }
    function listen(blockers,advance,ticket) {
        const part={advance,keys:new Set()}
        if (!ticket) {
            register(part,blockers)
            return ()=>remove(part)
        }
        const key={}
        const drop=hold(ticket,key)
        part.keys.add(key)
        users.set(key,new Set([part]))
        return ()=>{remove(part);drop()}
    }
    function retain(owner,ask,q,blockers) {
        const part={owner,ask:ask.retain ? ask.retain(q) : ask,q,keys:new Set()}
        register(part,blockers)
        owner.parts.add(part)
    }
    function width(owner,projection) {
        const {ready,done}=owner.reader
        function finish(answer) {
            close(owner)
            done?.(answer)
        }
        owner.drop=projection.subscribe?.(finish)
        if (ready(projection.result)) finish(projection.result)
    }
    function evaluate(owner,ask,q) {
        const {reader}=owner
        const {ready,take,done}=reader
        const answer=ask(q,take && ((i,span)=>take(i,span,owner)!==false && !!owner.reader),batch)
        const wait=ready ? !ready(answer) : answer.pending
        if (!owner.reader) return
        if (wait) {
            return retain(owner,ask,q,answer.pending ?? answer.blockers ?? answer.refs?.blockers ?? answer.invalid?.blockers)
        }
        if (answer.stopped || answer.invalid) close(owner)
        else if (answer.residual) {
            for (const part of answer.residual) retain(owner,ask,part,part.blockers)
            return
        } else if (owner.parts.size) return
        else close(owner)
        done?.(answer)
    }
    // A visitor can settle an input or close a sibling in this transition.
    // Finish recording its coverage before consuming any such change. A
    // repeated narrowing can install a new use under the very same id.
    function drain() {
        let failure
        function send(callback,answer) {
            try {callback(answer)}
            catch (error) {failure ??= {error}}
        }
        for (const id of changes) {
            changes.delete(id)
            const bucket=users.get(id)
            if (bucket) for (const part of [...bucket]) {
                if (part.advance || !bucket.has(part)) continue
                remove(part)
                // Preserve callback order and never project ahead of a
                // reader. A nested delivery or closure ends this batch.
                const {q,owner}=part
                if (owner.reader.take || q.kind!==ERROR_BOUND && !(q.kind===SHAPE && !q.cursor)) batch=undefined
                else if (bucket.size) batch ??= {}
                try {evaluate(owner,part.ask,q)}
                catch (error) {
                    close(part.owner)
                    failure ??= {error}
                }
            }
            batch=undefined
            index.flush(send)
        }
        if (failure) throw failure.error
    }
    function watch(ask,q,reader) {
        batch=undefined
        const owner={reader,parts:new Set()}
        const outer=!changes
        changes ??= new Set()
        let failure
        try {
            const projection=reader.ready===exactWidth && !reader.take && ask.project?.(q,index.capture)
            if (projection) width(owner,projection)
            else evaluate(owner,ask,q)
        } catch (error) {
            close(owner)
            failure={error}
        }
        // Even a synchronous answer can deliver another reader's input
        // before its callback fails. Finish that delivery in this turn.
        if (outer) {
            try { drain() }
            catch (error) {
                close(owner)
                failure ??= {error}
            } finally { changes=undefined }
        }
        if (failure) throw failure.error
        return owner
    }
    function advance(id) {
        changes.add(id)
        const bucket=users.get(id)
        if (bucket) for (const part of [...bucket])
            if (part.advance && bucket.has(part)) part.advance()
    }
    function wake(event) {
        batch=undefined
        if (!event) return
        // Refresh shared facts before any consumer can register against
        // this prefix, even when wake is called inside another visitor.
        // Leave ordinary readers queued until their coverage is recorded.
        const outer=!changes
        changes ??= new Set()
        try {
            if (event.signals) for (const key of event.signals) advance(key)
            else advance(event.id)
            if (outer) drain()
        } finally { if (outer) changes=undefined }
    }
    return {watch,wake,close}
}
