// Compare the grant at the time a fact becomes known, at widening and
// on a new reader. Reassemble effects by the ranks of delivered bindings.
import { Cursor, edit, view, run, read, query, filter, nativeExport, worlds, traversal, effects,
    call, sources, views, loopLength } from '../index.mjs'
import { Trial } from './book.mjs'
import { arr, E, F, G, W, display, specimen } from '../checks/helpers.mjs'

const drain=(reader,delivered) => {
    while (!reader.exhausted && !reader.refused) {
        const step=reader.request()
        if (!step) break
        delivered.push(step)
    }
}
const logical=(items,id) => items.map(b => b.byWorld.get(id)).sort((a,b) => a.loop.index0-b.loop.index0)
const grant=(rows,n) => new Cursor(rows.map(r => r.result)).grant(0,n)

function runReaders(t,name,J,K,first,route) {
    const {policy}=t
    const assign=name==='set'
    const op=assign ? 'assign' : 'delete'
    const firstValue=first==='K' ? K : J
    const second=first==='K' ? 'J' : 'K'
    const prefix=policy==='prefix'
    const labels=['issue','drained',first,first+'.drained',second,second+'.drained']
    const rows=worlds({K:[0,1,E],J:[0,1,2,F]},({K,J}) => {
        const old=view(arr('A'),policy)
        const ins=run(old,'splice',[filter('int',K,0),0,'X'])
        const saved=route==='move' ? read(arr(ins.after),0) : route==='select' ? view(ins.after,policy) : ins.after
        const write=run(saved,op,[J,1],{source:'edit'})
        return {insert:ins.result,old:saved,current:write.after,ack:write.result}
    })
    const live=rows.filter(r => r.controls[first]===firstValue)
    const settled=live.find(r => r.controls.J===J && r.controls.K===K)
    const worldsAfter=rows.map(r => ({...r,result:r.result.current}))
    const one=grant(worldsAfter,1),two=grant(worldsAfter,2)
    const saved=[[],[],[]]
    // Once either key arrives, two credits suffice. J=0 fixes the
    // edited slot and leaves one binding. J=2 leaves both values moving.
    const miss=!prefix && first==='J' && J===2
    let fresh
    for (const [phase,when] of labels.entries()) {
        // Check the issued receipts again on each refinement, including
        // the earlier capture and the result of the insertion itself.
        if (phase%2===0) {
            const active=phase===0 ? rows : phase===2 ? live : [settled]
            t.live(when,'before',active,r => r.old.length,'bounds',2)
            t.live(when,'a.n',active,r => r.current.length,'bounds',2)
            t.live(when,'edit',active,r => r.ack,'assignment',undefined)
            t.live(when,'insert',active,r => nativeExport(r.insert),'bounds',[])
        }
        if (phase===2) for (const r of [one,two]) r.refine(i => rows[i].controls[first]===firstValue)
        if (phase===3) {
            one.grant(0,2)
            fresh=grant(worldsAfter,2)
            fresh.refine(i => rows[i].controls[first]===firstValue)
        }
        if (phase===4) {
            for (const r of [one,two,fresh]) r.refine(i => i===settled.id)
            two.grant(0,4)
        }
        const lengths=phase<2 ? prefix ? [1,2] : [0,0] :
            phase===2 ? [miss ? 0 : 1,2] :
            phase===3 ? [2,2,2] : [2,2+Number(assign && J===2),2]
        for (const [i,n] of lengths.entries()) {
            const reader=[one,two,fresh][i], bindings=saved[i]
            const tag=['one','two','fresh'][i]
            drain(reader,bindings)
            t.check(when,tag+'.bound',bindings.length,n,'credit')
            for (let b=0;b<n;b++) {
                t.check(when,tag+'.'+b,bindings[b].byWorld.size ? 'bound' : 'empty','bound','credit')
                if (phase===4) {
                    const item=bindings[b].byWorld.get(settled.id)
                    t.check(when,tag+'.'+b+'.rank',item.loop.index0,item.source.index0 ?? 2,'field')
                    t.check(when,tag+'.'+b+'.value',item.value,read(settled.result.current,item.source.index0) ??
                        (item.cell ? undefined : settled.result.current.rejects[0]))
                }
            }
            if (phase<2 && prefix) t.check(when,tag+'.rank',bindings[0].byWorld.get(0).loop.index0,0,'field')
            if (phase===2 || phase===3) for (const [b,step] of bindings.entries()) {
                const get=(_,r) => step.byWorld.get(r.id)
                const id=tag+'.'+b
                if (miss) {
                    const chosen=get(null,live[0]).value
                    t.live(when,id+'.value',live,(s,r) => get(s,r).value,'credit',chosen)
                    t.waits(when,id+'.rank',live,(s,r) => get(s,r).loop.index0)
                    t.waits(when,id+'.source',live,(s,r) => get(s,r).source.index0)
                } else {
                    const index=get(null,live[0]).source.index0
                    t.live(when,id+'.rank',live,(s,r) => get(s,r).loop.index0,'field',index)
                    if (index===0 && J===0 && first==='J') {
                        t.live(when,id+'.value',live,(s,r) => get(s,r).value,'copy',assign ? 1 : undefined)
                        t.live(when,id+'.present',live,(s,r) => get(s,r).source.present,'field',assign)
                    } else t.waits(when,id+'.value',live,(s,r) => get(s,r).value)
                }
            }
        }
        if (phase===3 && miss) for (const [i,bindings] of saved.entries()) {
            t.check(when,['one','two','fresh'][i]+'.survivors',bindings.map(b => b.byWorld.get(settled.id).value).sort(),['A','X'],'credit')
        }
    }
    const expected=K===0 ? ['X','A'] : ['A','X']
    if (J===0) expected[0]=assign ? 1 : undefined
    const rejected=assign && J===2
    for (const [i,bindings] of saved.entries()) {
        const all=logical(bindings,settled.id)
        const list=i===1 && rejected ? [...expected,'<edit>'] : expected
        t.check('order',['one','two','fresh'][i]+'.logical',all.map(item => display(item.value)),list)
        t.check('order',['one','two','fresh'][i]+'.ranks',all.map(item => item.loop.index0),list.map((_,j) => j))
        if (i===1 && rejected) t.check('order','rejection',all[2].value.error.kind,'PropertyValidation')
    }
    const out=settled.result.current
    t.check(second,'a.has',Boolean(query(out)),rejected)
    t.check(second,'a.errors',sources(query(out)),rejected ? ['edit'] : [])
    const indexed=expected.slice()
    if (J===0 && !assign) delete indexed[0]
    t.check(second,'a.data',display(nativeExport(out)),rejected ? '<edit>' : indexed)
    const bare=worlds({K:[0,1,E]},({K}) => edit(edit(view(arr('A'),policy),'splice',K,0,'X'),op,J,1))
    t.opposite('bare','one credit',Boolean(grant(bare,1).request()),policy==='ordered' && J===0,'credit')
    t.opposite('bare','two credits',Boolean(grant(bare,2).request()),policy==='ordered','credit')
}

export function* moving(policy) {
    for (const action of ['set','delete']) for (const j of [0,2]) for (const k of [0,1]) {
        for (const first of ['J','K']) for (const route of ['direct','move','select']) {
            const t=new Trial(['guaranteed-moving',action,j,k,first].join('-'),policy,route)
            runReaders(t,action,j,k,first,route)
            t.integration(3,"Splice X into ['A'] at K | int(0). Receive each way and "+(action==='set' ? 'set 1' : 'delete')+' at J. Open with one and two credits.',
                'Deliver '+first+' first with J = '+j+' and K = '+k+'. Widen the parked reader, open a fresh one and compare bindings, fields and ordered copies after each input.',
                'Remove the default. Check whether each grant still has a guaranteed survivor.')
            yield t
        }
    }
    const t=new Trial('fixed',policy)
    t.integration(3,"Insert X into ['A'] at K | int(0). Assign 1 or delete at J = 0 or 2. Open readers with one and two credits.",
        'Check the parked pull in each delivery order. Widen it beside a fresh reader. Verify the surviving values, final ranks and any rejection at rank 2.',
        'Omit the filter and compare each grant on the bare start.')
    for (const command of ['set','delete']) for (const j of [0,2]) for (const first of ['K','J']) {
        runReaders(t.part(command,j,first),command,j,0,first,'direct')
    }
    yield t
}
const firstReport=offers => offers.find(row => !row[0].cell)
export function* pacing(policy) {
    const {u,v,w}=specimen()
    {
        const t=new Trial('ordinal',policy)
        t.integration(3,"Start with [0].slice(0,K). Add A, B and C with gaps E, F and G before them. Fill slice(1,3) with X. Prepend [p].slice(0,J), pull ordered in [0,2), widen to [0,4) and close.",
            "Check the sole terminal before and after widening. Settle the prefix and inner selector separately, checking saved positions and causes.",
            "Resolve the prefix first and give a fresh reader three credits.")
        const rows=worlds({J:[0,1,G],K:[0,1,W]},({J,K}) => {
            const base=call(call(view(arr(0),policy),'slice',0,K),'concat',u,arr('A'),v,arr('B'),w,arr('C'))
            const clipped=edit(call(base,'slice',1,3),'fill','X')
            return view(call(call(arr('p'),'slice',0,J),'concat',clipped),'ordered')
        })
        const c=grant(rows,2)
        t.check('issue','terminal',c.offers().some(row => !row[0].cell),false,'credit')
        t.check('issue','indexed',c.offers().some(row => !!row[0].cell),true,'credit')
        const tail=c.grant(0,4).request(firstReport)
        t.check('widen','terminal',Boolean(tail),true,'credit')
        t.check('widen','duplicate',c.offers().some(row => !row[0].cell),false,'credit')
        c.close()
        const position=(_,r) => tail.byWorld.get(r.id).source.errorPosition
        t.waits('close','retained position',rows,position)
        t.live('close','last',rows,(_,r) => tail.byWorld.get(r.id).loop.last,'field',true)
        t.waits('close','rank',rows,(_,r) => tail.byWorld.get(r.id).loop.index0)
        for (const j of [0,1,G]) {
            const sample=t.part('J',j===G?'G':j)
            const live=rows.filter(r => r.controls.J===j)
            sample.live('J','position',live,position,'field',j===0 ? 0 : 1)
            sample.waits('J','value',live,(_,r) => sources(tail.byWorld.get(r.id).value))
            sample.opposite('J first','three credits',grant(live,3).offers().some(row => !row[0].cell),j===0,'credit')
        }
        t.check('K','causes',rows.slice(0,3).map(r => display(tail.byWorld.get(r.id).value)),
            ['<F+G>','<E+F>','<E+F>'])
        yield t
    }
    {
        const t=new Trial('effect',policy)
        t.integration(3,"Select ordered on ['A'].slice(0,K).concat(['T']). Request one credit, then widen to two. Use the independent T action to release K.",
            "Check the start before rank, then publish by rank with a break at 0. Compare K = 0 and K = 1.",
            "Repeat with a fixed first cell containing K under one credit.")
        // The source is selected explicitly to ordered after construction.
        const rows=worlds({K:[0,1,E]},({K}) => view(call(call(view(arr('A'),policy),'slice',0,K),'concat',arr('T')),'ordered'))
        const one=grant(rows,1)
        t.parked('issue','one credit',one.request(),'tail can be outside the grant')
        const tail=one.grant(0,2).request()
        t.live('widen','start',rows,(_,r) => tail.byWorld.get(r.id).value,'credit','T')
        t.waits('widen','rank',rows,(_,r) => tail.byWorld.get(r.id).loop.index0)
        t.waits('widen','first effect',rows,x => display(effects(traversal(x),{breakAt:0}).bodies[0]))
        t.check('K=1','exit',effects(traversal(rows[1].result),{breakAt:0}).bodies,['A'])
        t.opposite('K=0','exit',effects(traversal(rows[0].result),{breakAt:0}).bodies,['T'])
        const fixed=worlds({K:[0,1,E]},({K}) => view(arr(K,'T'),'ordered'))
        t.opposite('fixed','one credit',Boolean(grant(fixed,1).request()),true,'credit')
        yield t
    }
    {
        const t=new Trial('loop-pacing',policy)
        const original=arr('A','B','C')
        for (const [i,value] of [view(original,policy),read(arr(view(original,policy)),0)].entries()) {
            const sample=t.part(i?'lookup':'direct')
            for (const width of [1,2,Infinity]) {
                const branch=sample.part('width',width)
                const reader=new Cursor([value]).grant(0,width)
                const deliveries=[]
                drain(reader,deliveries)
                branch.check('issue','starts '+width,deliveries.length,Math.min(width,3),'credit')
                reader.grant(0,3)
                drain(reader,deliveries)
                reader.close()
                const finished=deliveries.toReversed()
                const ordered=logical(finished,0)
                branch.check('finish','copy',ordered.map(i => i.value),['A','B','C'])
                branch.check('close','fields',ordered.map(i => [i.loop.first,i.loop.last,i.loop.revindex0]),
                    [[true,false,2],[false,false,1],[false,true,0]],'field')
            }
            sample.check('break','exit',effects(traversal(value),{breakAt:0}).bodies,['A'])
            sample.check('return','exit',effects(traversal(value),{returnAt:1}).bodies,['A','B'])
            sample.check('return','unaffected',loopLength(value),3,'count')
            sample.opposite('normal','all',effects(traversal(value)).bodies,['A','B','C'])
        }
        t.integration(6,'Run bounded two-way for, unbounded for, each and of 1 over the saved view and inline filter. Reverse body completions.',
            'Count starts before the first release, writes by rank, retained metadata, exit and copies.',
            'A held conflicting write gates publication. Compare the sibling generator’s fields.')
        yield t
    }
}
if (import.meta.main) for (const p of views) console.log(p,[...moving(p),...pacing(p)].length)
