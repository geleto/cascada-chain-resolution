import assert from 'node:assert/strict'
import { worlds, filter, failed, run, call, view, read, query, nativeExport, repair, edit, sources, command,
    capture, lookup, traversal } from '../index.mjs'
import { E, F, arr, display, cells } from '../checks/helpers.mjs'
import { typed, value } from './schedules.mjs'
import { Trial } from './book.mjs'

const admitted=a => !traversal(view(a,'complete')).refused
const skipped=filter('int',E)
const number=filter('number',E)
function* common(policy,delivery) {
    const test=name => new Trial('typed-'+name,policy,delivery)
    const a=(...xs) => view(arr(...xs),policy)
    const splice=(start,count=0) => run(a('A','B'),'splice',[start,count,'X'])
    const copyInput=L => {
        const input=a(number,E)
        const b=edit(input,'copyWithin',0,1,filter('number',L,0))
        const x=read(b,0)
        const q=call(a(7),'indexOf',x)
        return {b,x,q,old:input,apply:splice(x),applied:splice(q),
            record:{typed:skipped,ordinary:E,r:splice(skipped,x).result}}
    }
    const copy=worlds({L:[0,1,2,E]},({L}) => copyInput(L))
    {
        const t=test('copy')
        t.integration(3,"Copy slot 1 of [E | number, E] onto 0 with end L | number(0). Splice X into ['A','B'] at the selected slot.",
            "Compare singleton identity, admission, slice and veto before L. Check repair after 0, 1, 2 and rejection.",
            "Repeat the splice from the earlier capture of slot 0.")
        t.live('issue','E',copy,r => r.x.error,'error',E.error)
        t.live('issue','A',copy,r => read(r.apply.after,0),'bounds','A')
        t.waits('issue','veto',copy,r => r.apply.veto)
        t.waits('issue','admit',copy,r => admitted(r.apply.after))
        t.waits('issue','slice',copy,r => sources(query(call(r.apply.after,'slice'))))
        for (const {controls:{L},result:{b,x,apply,old}} of copy) {
            assert.equal(x.error,E.error)
            assert.equal(query(b).error,E.error)
            const when=L===E ? 'reject' : 'L='+L
            t.check(when,'repair',cells(repair(apply.after)),L===2 ? ['<E>','A','B'] : ['A','B'])
            t.check(when,'veto',apply.veto,L!==2)
            t.opposite(when,'old',splice(read(old,0)).veto,true)
        }
        yield typed(t,2,K => {
            const {x,apply}=copyInput(K)
            return {leaf:sources(x),permission:x.skip,admit:admitted(apply.after),
                copied:sources(query(call(apply.after,'slice'))),repair:cells(repair(apply.after))}
        })
    }
    {
        const t=test('permission')
        t.integration(3,"Copy within [E | number, E] at (0,1,L | number(0)). Use q = [7].indexOf(slot0) as a splice start.",
            "With L held, compare q against text, expand it and collect the exact Error. Inspect the downstream splice after L.",
            "Use slot 0 directly as the needle, then compare the unplaced contribution at L = 2.")
        t.live('issue','text',copy,r => call(a('text'),'includes',r.q),'type',false)
        t.live('issue','width',copy,r => call(a(),'concat',r.q).length,'type',1)
        t.live('issue','exact',copy,r => r.q.error,'error',E.error)
        t.waits('issue','permission',copy,r => r.applied.veto)
        t.waits('issue','without q',copy,r => call(a('text'),'includes',r.x),true)
        t.check('L=2','unplaced',copy[2].result.applied.after.tokens.length,3)
        yield typed(t,2,K => {
            const {x,q,applied}=copyInput(K)
            return {miss:value(call(a('text'),'includes',q)),scalar:call(a(),'concat',q).length,
                exact:sources(q),skip:applied.veto,plain:value(call(a('text'),'includes',x))}
        })
    }
    {
        const t=test('retirement')
        t.live('issue','record',copy,r => query(r.record).error,'error',E.error)
        for (const field of ['typed','ordinary','r']) {
            const readField=r => capture(r.record,[field],false)
            t.live('issue',field,copy,r => readField(r).error,'error',E.error)
            const end=r => cells(repair(edit(a('B'),'splice',readField(r),0,'Y')))
            if (field==='r') t.waits('issue','reuse',copy,end)
            else t.live('issue','reuse '+field,copy,end,'type',field==='typed' ? ['B'] : ['<E>','B'])
            t.opposite('ready','plain '+field,cells(repair(edit(a('B'),'splice',E,0,'Y'))),['<E>','B'])
        }
        t.check('L=0','reuse',copy[0].result.record.r.skip,true)
        t.check('L=2','reuse',copy[2].result.record.r.skip,false)
        t.integration(3,'Admit typed E, bare E and r together on first preparation. Drop the last holder by root replacement.',
            'Confirm retirement. Re-enter the same input before and after L without new preparation, inspection or subscription. Read both orders.',
            'Import three ordinary E fields. All three splice starts recover by omission.')
        yield typed(t,2,K => {
            const {record}=copyInput(K)
            return {exact:sources(query(record)),decisions:Object.values(record).map(x => splice(x).veto)}
        })
    }
    {
        const t=test('selection')
        t.integration(3,"Insert E | string at K | int(0) into [E | number]. Save position 0, compare it with true both ways, search for it in ['text'] and expand it.",
            "Before K check the singleton, admission, length and Boolean comparisons. Resolve K to each position and repeat the text search.",
            "Substitute a vetoed with result and check admission again.")
        const select=(v,K) => {
            const b=edit(a(number),'splice',filter('int',K,0),0,v)
            const x=read(b,0)
            return {x,expanded:call(a(),'concat',x)}
        }
        const selected=v => worlds({K:[0,1,E]},({K}) => select(v,K))
        const rows=selected(filter('string',E))
        t.live('issue','exact',rows,r => r.x.error,'error',E.error)
        t.live('issue','Boolean mismatch',rows,r => call(a(true),'includes',r.x),'type',false)
        t.live('issue','other direction',rows,r => call(a(r.x),'includes',true),'type',false)
        t.live('issue','admit',rows,r => admitted(r.expanded),'type',true)
        t.live('issue','length',rows,r => r.expanded.length,'type',1)
        t.waits('issue','text',rows,r => display(call(a('text'),'includes',r.x)))
        t.check('K=0','text',call(a('text'),'includes',rows[0].result.x).error,E.error)
        t.check('K=1','text',call(a('text'),'includes',rows[1].result.x),false)
        t.waits('issue','absent copy',selected(call(a(1),'with',skipped,0)),r => admitted(r.expanded),true)
        yield typed(t,1,K => {
            const {x,expanded}=select(filter('string',E),K)
            return {exact:sources(x),admit:admitted(expanded),Boolean:value(call(a(true),'includes',x)),
                String:value(call(a('text'),'includes',x))}
        })
    }
    {
        const t=test('converted')
        t.integration(3,"On ['A','B'] pass E | int and a bare failed count separately to splice. Then use their Array or its join as the sole start.",
            "At issue compare veto, permission, exact membership and repair under shared and distinct failures.",
            "Try two filtered inputs, a Symbol conversion and a healthy sibling.")
        const convert=y => ({separate:splice(skipped,y),nested:splice(a(skipped,y)),
            joined:splice(call(a(skipped,y),'join'))})
        for (const y of [E,F]) {
            const sample=t.part(y===E?'same':'distinct')
            const {separate,nested,joined}=convert(y)
            sample.check('issue','two controls',separate.veto,true)
            for (const one of [nested,joined]) {
                const branch=sample.part(one===nested?'nested':'joined')
                branch.check('issue','one control',one.veto,false)
                branch.check('issue','direct',one.result.skip,false)
                branch.check('issue','repair',repair(one.after).length,3)
                branch.check('issue','causes',sources(query(call(one.after,'slice'))),y===E ? ['E'] : ['E','F'])
            }
            sample.opposite('issue','both typed',splice(a(skipped,filter('int',y))).veto,true)
        }
        t.opposite('issue','new intrinsic failure',splice(a(skipped,Symbol())).veto,false)
        t.opposite('issue','healthy sibling',splice(a(skipped,1)).veto,true)
        yield typed(t,F,K => {
            const {separate,nested,joined}=convert(K)
            return {veto:separate.veto,one:nested.veto,joined:joined.veto,permission:separate.result.skip,
                exact:sources(nested.result)}
        })
    }
    {
        const t=test('nested')
        const x={a:a(1,2),b:0}
        const nested=K => {
            const op=command(x,['a'],'splice',[filter('int',K),0,'X'])
            return {op,now:command(op.after,[],'assign',['b',9]).after}
        }
        const rows=worlds({K:[0,1,E]},({K}) => nested(K))
        t.live('issue','sibling',rows,r => r.now.b,'relevance',9)
        t.live('issue','new parent',rows,r => r.op.after!==x,'identity',true)
        t.live('issue','new owner',rows,r => r.now.a!==x.a,'identity',true)
        const kept=rows.at(-1).result.op.after
        t.check('reject','intact',cells(kept.a),[1,2])
        t.check('reject','report',query(kept.a).error,E.error)
        t.check('reject','repaired',query(repair(kept.a)),null)
        t.check('reject','captured',query(kept.a).error,E.error)
        t.opposite('issue','noop',command(x,['a'],'fill',[0,0,0]).changed,false)
        t.opposite('K=0','insert',read(rows[0].result.now.a,0),'X')
        t.opposite('reject','broad usable',failed(lookup(command(x,['a'],'splice',[skipped,0,'X'],{scope:0}).after)),false)
        t.integration(3,'Capture both sides of the nested edit. Publish the sibling while a typed start is held.',
            'On skip check direct E, both changed identities and the rejection. Release one reader before repairing.',
            'Compare an unchanged empty fill and a blocking managed call.')
        yield typed(t,2,K => {
            const {op,now}=nested(K)
            return {identity:op.after!==x,child:op.after.a!==x.a,sibling:now.b,
                report:sources(query(op.after)),fixed:cells(repair(op.after.a))}
        })
    }
    {
        const t=test('authority')
        const invoke=(external,K) => {
            const service=external ? [] : {saved:0}
            const op=command(service,[],'host',[filter('int',K)],{external})
            const old=query(op.after)
            const retry=command(op.after,[],'host',[7],{external})
            const fixed=command(retry.after,[],'host',[7],{external,repairFirst:true})
            return {service,op,old,retry,fixed}
        }
        for (const external of [false,true]) {
            const sample=t.part(external?'external':'managed')
            const {service,op,old,retry,fixed}=invoke(external,E)
            sample.check('issue','call',op.actions.length,0)
            sample.check('retry','blocked',retry.actions.length,0)
            sample.check('repair','invoke',fixed.actions.length,1)
            sample.check('repair','prior',old.error,E.error)
            sample.opposite('issue','default',command(service,[],'host',[filter('int',E,0)],{external}).actions.length,1)
        }
        t.opposite('issue','logical push',call(a(),'push',skipped),1)
        t.integration(3,'Ignore the failed direct call on a managed method or an authorized external Array push.',
            'No body through retry. Preserve a captured query across repair and one successful call.',
            'A logical Array stores the payload. A defaulted host argument can run.')
        yield typed(t,2,K => {
            const counts=external => {
                const {op,retry,fixed}=invoke(external,K)
                return [op.actions.length,retry.actions.length,fixed.actions.length]
            }
            return {managed:counts(false),external:counts(true)}
        })
    }
    {
        const t=test('handoff')
        const change=K => {
            const result=run(a(1,3),'fill',[1,K])
            return {taken:capture(result.result),after:edit(result.after,'assign',0,2)}
        }
        const {taken,after}=change(0)
        t.check('delivery','received',nativeExport(taken),[1,1])
        t.check('write','source',nativeExport(after),[2,1])
        t.check('write','captured',nativeExport(taken),[1,1])
        t.opposite('write','late lookup',read(after,0),2)
        t.integration(3,'Subscribe once to the native fill result using direct then, immediate await or Promise.resolve. Queue the competing write after release.',
            'Each successful route retains [1,1] and owner [2,1], with one outward fatal obligation and last-use release.',
            'Substitute a forwarding thenable for both consumers. Await and Promise.resolve can miss the handoff.')
        yield typed(t,0,K => {
            const {taken,after}=change(K)
            return {captured:value(nativeExport(taken)),current:value(nativeExport(after))}
        })
    }
}
export {common}
