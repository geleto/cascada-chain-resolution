// Public D30 programs. In particular a failed canonical key and a
// successful out-of-bounds key have different indexed consequences.
import { M, sparse, sparseWrite, sparseCount, peek, run, read, edit, call, view, views, loopLength,
    repair, worlds, sources, nativeExport, traversal, query, Cursor, failed } from '../index.mjs'
import { Trial } from './book.mjs'
import { E, F, G, arr, specimen, cells } from '../checks/helpers.mjs'

export function* points(policy) {
    const a=(...xs) => view(arr(...xs),policy)
    {
        const t=new Trial('old-end',policy)
        const old=a('A','B')
        const end=run(old,'assign',[2,'X'])
        const cur=edit(end.after,'push','T')
        t.check('issue','acknowledgment',end.result,undefined,'assignment')
        t.check('append','indexed',cells(cur),['A','B','T'])
        t.check('append','rejection',cur.rejects.map(e => e.error.kind),['PropertyValidation'])
        t.check('append','logical',loopLength(cur),4,'count')
        t.check('repair','export',nativeExport(repair(cur)),['A','B','T'])
        t.check('repair','alias',nativeExport(old),['A','B'])
        t.opposite('delete','unchanged',edit(old,'delete',2)===old,true)
        const invalid=edit(old,'assign','length',2)
        t.opposite('invalid key','rejection',invalid.rejects.map(e => e.error.kind),['PropertyValidation'])
        t.opposite('invalid key','unchanged cells',cells(invalid),['A','B'])
        t.opposite('explicit growth','export',nativeExport(edit(edit(old,'resize',3),'assign',2,'X')),['A','B','X'])
        yield t
    }
    {
        const t=new Trial('full-key',policy)
        for (const [name,args,delta] of [['bracket',{},0],['setAt',{signed:true},1],['with',{dense:true},1]]) {
            const out=sparseWrite(sparse(Array(M),policy),E,'X',args)
            t.check('issue',name+' rejects',out.rejects.length,delta,'assignment')
            t.check('issue',name+' edges',[0,M-1].map(i => peek(out,i).error===E.error),[true,true])
            t.check('issue',name+' count',sparseCount(out),M+delta,'count')
            t.opposite('miss',name+' shorter',sparseWrite(sparse(Array(M-1),policy),M-1,'X',args).rejects.length,1)
        }
        yield t
    }
    {
        const t=new Trial('key-release',policy)
        t.integration(3,"Hold B and P in ['A',B]. Save the input, set a[K] = P, then set a[0] = 'new'.",
            "Resolve K to 1, 2 or E. Check the overwrite. On a hit release P alone. On a miss or rejection release B alone and collect causes.",
            "Keep B held in the earlier capture even after the new version ceases to need it.")
        const rows=worlds({K:[0,1,2,E],B:['B',F],P:['payload',G]},({K,B,P}) => {
            const old=a('A',B)
            return { old, now:edit(edit(old,'assign',K,P),'assign',0,'new') }
        })
        for (const key of [1,2,E]) {
            const sample=t.part('K',key===E?'E':key)
            const r=rows.filter(x => x.controls.K===key)
            sample.live('K='+String(key===E?'E':key),'overwritten',r,s => read(s.now,0),'copy','new')
            if (key===1) {
                sample.waits('hit','selected payload',r,s => read(s.now,1))
                for (const p of ['payload',G]) {
                    const branch=sample.part('P',p===G?'G':'payload')
                    branch.live('hit+P','no earlier B',r.filter(x => x.controls.P===p),s => read(s.now,1),'held',p)
                }
            } else {
                sample.live('miss or failure','hasError',r,s => Boolean(query(s.now)),'error',true)
                sample.waits('miss or failure','collection',r,s => sources(query(s.now)))
                for (const b of ['B',F]) {
                    const branch=sample.part('B',b===F?'F':'B')
                    const expected=key===E ? ['E'] : ['assign']
                    if (b===F) expected.push('F')
                    branch.live('K+B','no payload',r.filter(x => x.controls.B===b),s => sources(query(s.now)),'copy',expected.sort())
                }
            }
            sample.waits('K','old capture still needs B',r,s => read(s.old,1),true)
        }
        t.integration(5,'Hold B and P, assign a[K]=P, replace 0. Settle K before B or P. Reverse both settlements.',
            'After a hit on 1, release B. After a miss or rejection, release P while K’s unused sibling stays held.',
            'Keep then release an earlier capture of B independently.')
        yield t
    }
    {
        const t=new Trial('empty-rejection',policy)
        t.integration(6,"Set a[K] = 9 on an empty Array with K held. Ask for the indexed and loop counts and request a binding.",
            "Check the report source before resolution. Deliver 0, 2 or E and compare the selected cause and singleton identity.",
            "Delete index 0 from an empty Array, then set it on a fresh singleton.")
        const rows=worlds({K:[0,2,E]},({K}) => edit(a(),'assign',K,9))
        t.live('issue','length',rows,x => x.length,'bounds',0)
        t.live('issue','logical',rows,loopLength,'count',1)
        t.live('issue','binding',rows,x => traversal(x).items.map(i => i.source.index0),'credit',[undefined])
        t.waits('issue','diagnostic',rows,x => sources(query(x)))
        t.check('E','same Error',query(rows.at(-1).result).error===E.error,true)
        t.opposite('delete','count',loopLength(edit(a(),'delete',0)),0)
        t.opposite('singleton','own cell',nativeExport(edit(a(0),'assign',0,9)),[9])
        yield t
    }
    {
        const t=new Trial('zero-field',policy)
        t.integration(3,"Slice a zero-cell gap E at (0,K), reject an assignment with E, request one binding and close. Replace the owner.",
            "Compare admission, rank, retained errorPosition and exact causes before and after K = 0, 1, F or E. Repair the saved input.",
            "Use rejection alone, a nonempty input and a fresh replacement.")
        const rows=worlds({K:[0,1,F,E]},({K}) => edit(call(view(specimen().u,policy),'slice',0,K),'assign',E,9))
        const reader=new Cursor(rows.map(r => r.result))
        const binding=reader.request()
        reader.close()
        const replacement=a('replacement')
        const saved=(_,row) => binding.byWorld.get(row.id).source.errorPosition
        if (policy==='complete') {
            t.parked('issue','initial pull',binding,'a retained gap can refuse Complete')
            t.waits('issue','admission',rows,x => failed(loopLength(x)))
            reader.refine(i => i===1)
            t.check('K=1','refusal',reader.request().failures[0].error===E.error,true)
        } else {
            t.live('issue','logical',rows,loopLength,'count',1)
            const leaves=(_,r) => sources(binding.byWorld.get(r.id).value)
            t.live('issue','rank',rows,(_,r) => binding.byWorld.get(r.id).loop.index0,'field',0)
            t.waits('closed','leaves',rows,leaves)
            t.live('same E','leaves',rows.filter(r => r.controls.K!==F),leaves,'error',['E'],true)
            t.check('settled','distinct',leaves(null,rows[2]),['E','F'])
            t.check('settled','saved fields',rows.map(r => saved(null,r)),policy==='ordered' ?
                [undefined,0,0,0] : Array(4).fill(undefined),'field')
            if (policy==='ordered') t.waits('closed','position',rows,saved)
            else t.live('closed','position',rows,saved,'field',undefined)
        }
        t.check('settled','stored lengths',rows.map(r => repair(r.result).length),[0,1,1,1])
        t.opposite('replacement','unaffected',read(replacement,0),'replacement')
        t.opposite('rejection only','position',traversal(edit(a(),'assign',E,9)).items[0].source.errorPosition,undefined)
        t.opposite('indexed','remains',read(repair(edit(a(0),'assign',E,9)),0).error===E.error,true)
        yield t
    }
}
if (import.meta.main) for (const p of views) console.log(p,[...points(p)].length)
