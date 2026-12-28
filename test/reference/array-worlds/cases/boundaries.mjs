// Kernel and lifetime programs have two parts. Run their pure decisions
// here. Each integration row specifies a separate, still-open experiment.
import { M, REQUIRED, Proofs, captureGrowth, outer, Cursor, failed, run, call, edit, view, views, read, sources,
    capture, nativeExport, loopLength, query, worlds } from '../index.mjs'
import { Trial } from './book.mjs'
import { E, F, arr, specimen, display } from '../checks/helpers.mjs'

export function* boundaries(policy) {
    const a=(...xs) => view(arr(...xs),policy)
    {
        const t=new Trial('gap-collapse',policy)
        const u=view(specimen().u,policy)
        const rows=worlds({K:[0,1,F]},({K}) => call(u,'slice',0,K))
        const held=new Cursor(rows.map(r => r.result))
        t.live('issue','length',rows,x => x.length,'bounds',0)
        t.waits('issue','hasError',rows,x => Boolean(query(x)))
        t.waits('issue','count',rows,x => display(loopLength(x)))
        t.parked('issue','parked',held.request(),'admission or first occurrence depends on K')
        for (const [i,row] of rows.entries()) {
            const sample=t.part('K',[0,1,'F'][i])
            const fresh=new Cursor([row.result])
            const parked=new Cursor(rows.map(r => r.result))
            parked.request()
            parked.refine(id => id===i)
            const readout=(cursor,id) => {
                const b=cursor.request()
                return b.done ? [] : sources(b.failures?.[0] || b.byWorld.get(id).value)
            }
            const expected=[[],['E'],['E','F']][i]
            sample.check('K','parked',readout(parked,i),expected,'credit')
            sample.check('K','fresh',readout(fresh,0),expected,'credit')
        }
        const drain=run(u,'splice',[0])
        const second=run(drain.after,'splice',[0])
        t.check('issue','writes',drain.writes,['length'],'identity')
        for (const reverse of [true,false]) {
            const sample=t.part(reverse?'reverse':'forward')
            const observations=[u,drain.result,drain.after,second.result,second.after]
            const expected=[['E'],['E'],[],[],[]]
            if (reverse) { observations.reverse(); expected.reverse() }
            sample.check('drain','lengths',observations.map(x => x.length),[0,0,0,0,0])
            sample.check('drain','queries',observations.map(x => sources(query(x))),expected)
        }
        t.live('issue','flat ignores depth',rows,(_,r) => sources(query(call(u,'flat',r.controls.K))),'relevance',['E'],true)
        t.integration(3,'Publish the zero-cell slice and through-end drain via an entered Chain.',
            'Read both ways around collapse. Verify the parked and new readers agree synchronously.',
            'Run the same u through flat with held depth and observe E now.')
        yield t
    }
    {
        const t=new Trial('two-engines',policy)
        const rows=worlds({K:[arr(),arr('other'),E]},({K}) => {
            const known=call(a(1),'concat',K,arr('footer'))
            const one=new Cursor([known]),two=new Cursor([known])
            one.close()
            const other=edit(known,'push','later')
            return {saved:capture({known},['known']),two,other}
        })
        t.live('issue','direct',rows,x => [read(x.saved,0),call(x.saved,'at',-1),x.saved.policy],
            'held',[1,'footer',policy])
        t.live('mutate','new tail',rows,x => call(x.other,'at',-1),'bounds','later')
        t.waits('issue','full data',rows,x => nativeExport(x.saved))
        const wrapper=worlds({V:[a(1),a(2),F]},({V}) => read(V,0))
        t.waits('wrapper','ordinary availability',wrapper,x => x,true)
        t.opposite('delivered','identity',rows[0].result.two.request().byWorld.get(0).value,1)
        t.integration(3,'Pass an exact pending kernel result to the candidate and pass an already returned Array with an unresolved shape.',
            'The first cell releases the producer. Keep one reader alive across sibling mutation, first close and seal.',
            'A fresh forwarding Promise can hide this until delivery. Check both directions at phase 6, including GC.')
        yield t
    }
    {
        const t=new Trial('retired-capacity',policy)
        for (const before of [true,false]) for (const size of [M,M-1]) {
            const sample=t.part(before?'before':'after',size)
            const p=new Proofs({K:[M-1,M]})
            const output=p.produce('concat',({K}) => K+1)
            const footer=p.produce('slice',() => 1,[output])
            const child=() => footer.error || a('footer')
            const saved=p.observe('issued',() => read(child(),0),'capacity')
            sample.check('issue','footer',saved.value,'footer','capacity')
            sample.check('issue','parent hasError',Boolean(query({child:child()})),false,'capacity')
            if (before) sample.check('reenter first','child',read(child(),0),'footer','capacity')
            p.refine('K',{K:size})
            const out=nativeExport({child:child()})
            if (size===M) {
                sample.check('K','original',output.error===footer.error && output.error.error===out.error,true,'capacity')
                sample.check('K','producer',[out.error.source,out.error.kind],['concat','ArrayCapacityExceeded'])
            } else sample.opposite('K','fitting',out,{child:['footer']})
            sample.check('K','earlier read',saved.value,'footer')
        }
        t.integration(3,'Import a Record with the one-slot footer slice, build counters, drop the holder and verify actual retirement. Settle K=M either before or after re-entry.',
            'On re-entry or settlement update active parents before callbacks. Check the original producer Error on export and subscription count one.',
            'At M-1 require false and footer. Retain the already delivered footer in both runs.')
        yield t
    }
    {
        const t=new Trial('late-call',policy)
        for (const broad of [true,false]) for (const size of [M-1,M]) {
            const sample=t.part(broad?'broad':'narrow',size)
            const plan=new Proofs({K:[M-1,M]})
            const node=plan.produce('issued growth',({K}) => K+1)
            const prior=a(1)
            const child=captureGrowth(node,prior,a(1,2))
            const root=outer(node,child,'before',broad)
            const access=() => node.error || read(child(),0)
            const started=plan.observe('started',access,'capacity')
            sample.check('issue','started',[started.timing,started.value,started.at],[REQUIRED,1,'issue'],'capacity')
            const committed=root.commit('after')
            const before=child(true)
            plan.refine('K',{K:size})
            sample.check('K','committed',committed.other,'after')
            sample.check('K','started',plan.observe('started',access,'capacity')===started,true,'capacity')
            const queued=plan.observe('queued',access,'capacity')
            sample.check('K','queued delivery',[queued.timing,queued.at],[REQUIRED,'K'],'capacity')
            sample.check('K','earlier repair',read(before,1),2)
            if (size===M) {
                sample.check('K','queued',queued.value.error.kind,'ArrayCapacityExceeded','capacity')
                sample.check('K','fresh repair',child(true)===prior,true)
                sample.check('K','sibling masked',failed(committed.lookup()),broad)
                sample.opposite('K','synchronous',new Proofs({K:[M]}).produce('issued growth',({K}) => K+1).proof,'issue')
            } else sample.opposite('K','queued',queued.value,1,'capacity')
        }
        t.integration(3,'Queue a call behind a held argument, start an independent one, commit a sibling, then repair and prove overflow.',
            'Require one started action, zero queued actions, preserved committed sibling and the earlier producer’s baseline on fresh repair.',
            'Compare synchronous proof, fitting width and narrow versus broad authority. Repeat with full scope routes at phase 6.')
        yield t
    }
    {
        const t=new Trial('shared-gc',policy)
        const big={name:'retained only through insertion'}
        const rows=worlds({K:[0,1,2,3,E]},({K}) => {
            const r=run(a(1,2,3),'splice',[0,K,big])
            const saved=r.after
            const newer=edit(saved,'assign',0,0)
            const first=new Cursor([saved]),second=new Cursor([saved])
            first.close()
            return {saved,second,newer,removed:r.result}
        })
        const contains=value => !failed(value) && value.cells.some(c => c.data===big)
        t.live('overwrite','old argument unreachable',rows,x => [contains(x.removed),contains(x.newer)],
            'copy',[false,false])
        t.live('replacement','removed alone',rows,x => contains(x.removed),'copy',false)
        t.live('capture','still needed',rows,x => contains(x.saved),'held',true,true)
        t.waits('issue','removed result',rows,x => display(nativeExport(x.removed)))
        t.check('K=1','batch',nativeExport(rows[1].result.removed),[1])
        t.check('rejection','direct',rows.at(-1).result.removed.error===E.error,true)
        t.check('rejection','current',read(rows.at(-1).result.newer,0),0)
        t.check('K=1','second reader',rows[1].result.second.request().byWorld.get(0).value===big,true)
        t.integration(3,'Keep r=a.splice!(0,K,big) through replacement or overwrite of index 0. Drop the caller reference and force GC while K is held.',
            'Require release of the insertion argument in both variants. Release one reader independently and measure masked backing separately.',
            'An explicit post-edit capture must retain big until released. Recheck lifetime at phase 5.')
        yield t
    }
}
if (import.meta.main) for (const p of views) console.log(p,[...boundaries(p)].length)
