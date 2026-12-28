import { view, views, literal, run, edit, call, read, query, filter, nativeExport, capture, command,
    version, repair, sources, traversal, effects, loopLength, sameReport, Cursor, worlds, Inspection } from '../index.mjs'
import { Trial } from './book.mjs'
import { E, F, arr, specimen, cells, sequence } from '../checks/helpers.mjs'

export function* selections(policy) {
    const a=(...xs) => view(arr(...xs),policy)
    {
        const t=new Trial('view-type',policy)
        let calls=0
        const hostile={valueOf(){ calls++ }, toString(){ calls++ }}
        const generator=(async function* () { calls++; yield 7 })()
        const inputs=['x',hostile,[1],generator]
        const rows=worlds({K:inputs.concat(arr(0),F)},({K}) => view(K,policy))
        t.waits('held','input',rows,x => x.error?.kind)
        for (const [i,value] of inputs.entries()) {
            for (const [when,selected] of [['issue',view(value,policy)],['K',rows[i].result]]) {
                t.check(when,'diagnostic '+i,[selected.error.kind,selected.error.source],
                    ['InvalidArrayOperation',policy],'type')
            }
            const unfiltered=capture({input:value},['input'],false)
            t.opposite('override','original argument '+i,unfiltered===value,true,'held')
        }
        t.check('settled','pulls or conversions',calls,0)
        t.opposite('managed','admission',read(view(literal([1]),policy),0),1)
        t.integration(6,'Select each invalid input immediately and after a wait. Resolve the same name to an override.',
            'No iterator step or conversion at filter failure. Verify operation context and override argument identity.',
            'A for loop over the generator without the trusted filter pulls 7 once.')
        yield t
    }
    {
        const t=new Trial('view-failure',policy)
        t.integration(6,"Pass E and E | int separately through each view and reuse the result as the start of a splice into ['A'].",
            "Check the exact use at issue, then the gap, veto, receiver rejection and original leaf after reuse.",
            "Select an ordinary method failure and a successfully defaulted scalar.")
        for (const original of [E,filter('int',E)]) {
            const sample=t.part(original.skip?'filtered':'ordinary')
            const selected=view(original,policy)
            const applied=run(a('A'),'splice',[selected,0,'X'])
            sample.check('issue','same use',selected===original,true,'use')
            sample.check('reuse','skip',applied.veto,original.skip,'type')
            sample.check('reuse','gap',applied.after.tokens.length,original.skip ? 0 : 2)
            sample.check('reuse','rejections',applied.after.rejects.length,Number(original.skip))
            sample.check('reuse','original leaf',applied.result.error===E.error,true)
        }
        const ordinary=run(a(),'push',[0],{bang:false}).result
        t.opposite('method failure','ordinary',view(ordinary,policy).skip,false)
        t.opposite('default','success',view(filter('int',E,0),policy).error.kind,'InvalidArrayOperation')
        yield t
    }
    {
        const t=new Trial('view-identity',policy)
        t.integration(6,"Select prefix twice from [child,P]. Compare the roots, the same view selected again and the two children with P held.",
            "Check identity before the payload arrives, then settle P with 0 or E. Edit through one child and compare the other.",
            "Switch back to ordered and compare with the original root.")
        const child=arr(1)
        const rows=worlds({P:[0,E]},({P}) => {
            const x=arr(child,P)
            const p=view(x,'prefix'),q=view(x,'prefix')
            return {x,p,q}
        })
        t.live('issue','outer includes',rows,({x,p,q}) => [call(arr(x),'includes',p),
            call(arr(p),'includes',q),call(arr(p),'includes',view(p,'prefix'))],'identity',[false,false,true])
        t.live('issue','shared child',rows,({p,q}) => read(p,0)===read(q,0),'held',true)
        t.live('issue','same selection',rows,({p}) => view(p,policy)===p,'identity',policy==='prefix')
        t.waits('issue','child payload',rows,({p}) => read(p,1))
        const {x,p,q}=rows[0].result
        const changed=command(p,[0],'push',[2]).after
        t.opposite('edit','private',read(changed,0)===read(q,0),false)
        t.opposite('reselect','new identity',view(p,'ordered')===x,false)
        yield t
    }
    {
        const t=new Trial('view-default',policy)
        const old=specimen().marked
        const p=view(old,'prefix')
        t.check('issue','import',old.policy,'ordered')
        t.check('issue','explicit',view(old,'ordered')===old,true,'identity')
        for (const [i,value] of [p,capture({p},['p']),read(arr(p),0),call(arr(p),'at',0)].entries()) {
            const sample=t.part(['direct','capture','read','at'][i])
            sample.check('handoff','same root',value===p,true)
            sample.check('handoff','prefix',sequence(value),['A','<E>'])
        }
        t.check('replace','selected',view(p,policy).policy,policy,'role')
        t.opposite('complete','refused',sources(traversal(view(p,'complete')).refused),['E'])
        t.integration(6,'Pass the saved selection through a Promise, record and compiler temporary.',
            'First access gives the exact prefix version. No eager admission.','Re-select ordered to visit A, E and B.')
        yield t
    }
    {
        const t=new Trial('view-capture',policy)
        t.integration(6,"Save prefix on ['H'].concat(K,['T']) through a record. Append U to the other owner. Hold the first binding across close.",
            "Check the saved head and suffix before K, then reject K and compare lengths, export and ordered traversal.",
            "Compare the current suffix and a successful delivery of ['M'].")
        const rows=worlds({K:[arr(),arr('M'),E]},({K}) => {
            const old=call(a('H'),'concat',K,arr('T'))
            const p=view(old,'prefix')
            const saved=capture({p},['p'])
            return {p,saved,later:edit(p,'push','U')}
        })
        const reader=new Cursor(rows.map(r => r.result.saved))
        const held=reader.request()
        reader.close()
        t.check('close','next pull',reader.request(),{done:true},'credit')
        t.live('close','first binding',rows,(_,row) => {
            const item=held.byWorld.get(row.id)
            return [item.value,item.source.index0,item.loop.index0]
        },'held',['H',0,0])
        t.live('issue','alias',rows,r => r.saved===r.p,'held',true)
        t.live('issue','suffix',rows,r => call(view(r.saved,'ordered'),'at',-1),'bounds','T')
        t.waits('issue','indexed',rows,r => r.saved.length)
        t.waits('issue','logical',rows,r => loopLength(r.saved))
        const {p,saved,later}=rows[2].result
        t.check('rejection','lengths',[saved.length,loopLength(p)],[3,2])
        t.check('rejection','export',nativeExport(saved).error===E.error,true)
        t.check('ordered','all',sequence(view(p,'ordered')),['H','<E>','T'])
        t.opposite('current','suffix',call(later,'at',-1),'U')
        t.opposite('fulfilled','all',nativeExport(rows[1].result.saved),['H','M','T'])
        yield t
    }
    {
        const t=new Trial('child-policy',policy)
        t.integration(6,"Select prefix on ['A'].concat(E,['B']). Store it by assignment, push, a literal and a record capture.",
            "Check identity before expansion. Expand the child by concat and flat(1) on each receiver view. Check the indexed items and Complete refusal.",
            "Store the individual Error as a payload and compare a fresh imported Array.")
        const child=view(specimen().marked,'prefix')
        const temporary=capture({child},['child'])
        const others=[read(edit(a(null),'assign',0,child),0),read(edit(a(),'push',child),0),
            read(a(child),0),temporary]
        t.check('issue','same child',others.map(v => v===child),[true,true,true,true],'held')
        for (const [i,out] of [call(a(),'concat',child),call(a(child),'flat',1)].entries()) {
            const sample=t.part(i?'flat':'concat')
            sample.check('expanded','policy',out.policy,policy)
            sample.check('expanded','indexed',cells(out),['A','<E>','B'])
            sample.check('expanded','structural',sources(traversal(view(out,'complete')).refused),['E'])
        }
        const payload=a(read(child,1))
        t.opposite('project','payload',loopLength(view(payload,'complete')),1)
        t.opposite('override','ordinary imported result',literal([0]).policy,'ordered')
        yield t
    }
    {
        const t=new Trial('roles',policy)
        t.integration(3,"Concatenate ['A'], a failed expansion E and [E]. Flag the marker with F. Add an unplaced E and a rejected assignment on a second copy.",
            "Check prefix omission and Complete refusal separately. Compare the slot after whole and point repair. Collect the combined causes.",
            "Replace the marker with 0 before asking for Complete count.")
        const original=call(a('A'),'concat',E,arr(E))
        const flagged=version(original,{cells:original.cells.with(1,{...original.cells[1],flag:F})})
        t.check('issue','read',read(flagged,1).error===F.error,true)
        t.check('prefix','omitted',sequence(view(flagged,'prefix')),['A','<E+F>'],'role')
        t.check('complete','structural',sources(traversal(view(flagged,'complete')).refused),['E'],'role')
        t.check('whole repair','same',repair(flagged)===flagged,true)
        t.check('slot repair','underlying',read(command(flagged,[1],'repair').after,1).error===E.error,true)
        const all=edit(call(original,'concat',specimen().u),'assign',E,0)
        t.check('combined','one distinct',query(all).error===E.error,true)
        t.opposite('remove role','admit',loopLength(view(edit(flagged,'assign',1,0),'complete')),3)
        yield t
    }
    {
        const t=new Trial('count-only',policy)
        t.integration(3,"On Complete over [].concat(E,K), hold K. Ask loopLength first and then run a loop with an append target.",
            "Check for zero effects from the query. Verify body, else and target counts before K and exact failure after K rejects with F.",
            "Compare an empty loop and a loop over two payload Errors with a break.")
        const rows=worlds({K:[arr(),F]},({K}) => view(call(a(),'concat',E,K),'complete'))
        t.live('issue','failure',rows,x => Boolean(traversal(x).refused),'role',true)
        t.waits('issue','count causes',rows,x => sources(loopLength(x)))
        t.live('count','no effects',rows,x => {
            const count=run(x,'loopLength')
            return [count.writes,count.actions,count.after===x,sameReport(count.result,loopLength(x))]
        },'role',[[],[],true,true])
        t.live('loop','bodies, else, appends',rows,x => {
            const result=effects(traversal(x))
            return [result.bodies.length,result.otherwise,result.targets.length]
        },'role',[0,false,1])
        t.check('K','diagnostic',sources(effects(traversal(rows[1].result)).targets[0]),['E','F'])
        t.opposite('empty','else',effects(traversal(a())).otherwise,true)
        t.opposite('admitted','count despite break',loopLength(a(E,F)),2)
        yield t
    }
    {
        const t=new Trial('report-demand',policy)
        let reads=0
        const bad=new Inspection('reflection')
        const independent=new Proxy({data:F},{
            ownKeys(target) { reads++; return Reflect.ownKeys(target) }
        })
        const out=view(call(a('H'),'concat',E,arr(bad,independent,F)),'prefix')
        const reader=new Cursor([out]).grant(0,2)
        const first=reader.request()
        const terminal=reader.request()
        reader.close()
        t.check('break','first',first.byWorld.get(0).value,'H','credit')
        t.check('close','reads',reads,0,'field')
        const diagnostic=terminal.byWorld.get(0).value
        t.check('demand','all',sources(diagnostic),['E','F','prefix'])
        t.check('demand','once',reads,1)
        t.check('second demand','same',terminal.byWorld.get(0).value===diagnostic,true)
        t.check('second demand','no reinspection',reads,1)
        t.opposite('query','own failure',query(out).error.kind,'QueryReflectionFailed')
        t.integration(3,'Use a branch-local reflection fault beside F. Bind two items, break at H and retain the terminal.',
            'No diagnostic work from binding or close. Force the retained report after close and verify the query source separately.',
            'A standalone failing query returns its own failure. A clean branch reports F once.')
        yield t
    }
    {
        const t=new Trial('marker-proof',policy)
        t.integration(3,"Build ['H'].concat(E,['T']), save it and splice out 1 at index 1.",
            "Compare prefix and Complete before and after repair. Check the removed batch and the new receiver separately.",
            "Use a payload E in the literal input, then try overwriting the marker before counting.")
        const marker=call(a('H'),'concat',E,arr('T'))
        const payload=a('H',E,'T')
        t.check('issue','same indexed',cells(marker),cells(payload))
        t.check('issue','prefix',sequence(view(marker,'prefix')),['H','<E>'])
        t.check('issue','refused',sources(traversal(view(repair(marker),'complete')).refused),['E'])
        const removed=run(marker,'splice',[1,1])
        t.check('splice','batch',sources(traversal(view(removed.result,'complete')).refused),['E'])
        t.check('splice','receiver',nativeExport(removed.after),['H','T'])
        t.opposite('payload','prefix',sequence(view(payload,'prefix')),['H','<E>','T'])
        t.opposite('overwrite','count',loopLength(view(edit(marker,'assign',1,'X'),'complete')),3)
        yield t
    }
}
if (import.meta.main) for (const p of views) console.log(p,[...selections(p)].length)
