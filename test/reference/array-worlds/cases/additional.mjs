import assert from 'node:assert/strict'
import { worlds, failed, run, call, view, views, read, query, nativeExport, repair, edit, sources,
    loopLength, literal, sparse, sparseResize, M, mutators } from '../index.mjs'
import { E, F, G, arr, cells, specimen, gaps } from '../checks/helpers.mjs'
import { directional, value } from './schedules.mjs'
import { Trial } from './book.mjs'

const examples={
    growTo:[[3],['A','B',,]], trimTo:[[1],['A']], growBy:[[2],['A','B',,,]],trimBy:[[3],[]],
    setAt:[[-2,'X'],['X','B']], deleteAt:[[-1],['A',,]], hasOwnAt:[[0],true],
    lengthAtLeast:[[2.5],false], lastOffsetOf:[['A'],1], sliceCount:[[-3,1],['A']],
    fillCount:[['X',1,10],['A','X']], copyWithinCount:[[1,0,2],['A','A']]
}
const plain=a => Boolean(query(a))
const shape=x => ({length:x.length,evidence:sources(query(x)),loop:value(loopLength(x))})
const record=r => ({direct:value(nativeExport(r.result)),after:value(r.after),n:r.after.length,
    evidence:sources(query(r.after)),identity:r.changed,writes:r.writes,veto:r.veto})
export function* additional(policy) {
    const {u}=specimen()
    const a=(...xs) => view(arr(...xs),policy)
    const b=a('A','B')
    const test=name => new Trial('additional-'+name,policy)
    const live=f => worlds({K:[0,1,2,3,4,Symbol(),E]},({K}) => f(K))
    const part=k => call(a('A'),'concat',call(a('X','Y','Z'),'slice',0,k),a('B','C','D'))
    const append=(k,...tail) => call(b,'concat',call(a(...tail),'slice',0,k))
    // These twelve examples correspond to the frozen target catalogue.
    for (const name of Object.keys(examples)) {
        const bang=mutators.has(name)
        const t=new Trial('new-'+name+(bang ? '!' : ''),policy)
        const [args,expected]=examples[name]
        const slot=name==='fillCount' || name==='copyWithinCount' ? 2 : 0
        const invoke=(k,...rest) => run(b,name,[...args.with(slot,k),...rest])
        const fresh=invoke(args[slot],E)
        t.check('issue','direct',nativeExport(fresh.result),expected,'relevance')
        t.check('issue','receiver',nativeExport(fresh.after),bang ? expected : ['A','B'],'relevance')
        t.check('issue','before',nativeExport(b),['A','B'])
        t.check('issue','receiver result',fresh.after===fresh.result,bang)
        const opposite=run(b,name,args,{bang:!bang})
        t.opposite('issue','mode',opposite.result.error.kind,
            bang ? 'MutationCalledAsObservation' : 'ObservationCalledAsMutation','authority')
        t.opposite('issue','publication',opposite.changed,!bang,'authority')
        yield directional(t,args[slot],k => {
            const direct=record(invoke(k))
            assert.deepEqual(record(invoke(k,F)),direct)
            assert.deepEqual(nativeExport(b),['A','B'])
            return direct
        },'relevance')
    }
    {
        const t=test('growth')
        for (const name of ['growTo','growBy']) {
            const rows=live(k => run(b,name,[k]))
            t.live('issue',name,rows,r => read(r.after,0),'resize','A')
            t.waits('issue',name+'.direct',rows,r => failed(r.result))
        }
        t.waits('issue','trim',live(k => edit(b,'trimTo',k)),r => read(r,0),true)
        yield directional(t,1,k => {
            const x=run(b,'growTo',[k])
            return {first:read(x.after,0),direct:value(x.result),other:value(call(b,'growBy',k))}
        })
    }
    {
        const t=test('merge')
        const merge=k => {
            const older=edit(edit(b,'growBy',k),'assign',2,9)
            return {older,end:edit(older,'trimTo',0)}
        }
        const {older,end}=merge(G)
        t.check('issue','groups',loopLength(view(end,'ordered')),1)
        t.check('issue','causes',sources(query(end)),['G','assign'])
        t.check('repair','only G',cells(repair(end)),['<G>'])
        t.check('repair','old gap',gaps(older),[2])
        t.opposite('reset','static',query(edit(older,'resize',0)),null)
        yield directional(t,1,k => {
            const {older,end}=merge(k)
            return {...shape(end),repair:cells(repair(end)),reset:shape(edit(older,'resize',0))}
        })
    }
    {
        const t=test('noop')
        // Only the static write at this same length clears the terminal gap.
        const src=call(a('A'),'concat',u)
        for (const name of ['trimTo','growTo']) t.check('issue',name,edit(src,name,1)===src,true,'identity')
        const same=edit(src,'resize',1)
        t.opposite('issue','static write',same!==src,true)
        t.opposite('issue','static evidence',query(same),null)
        t.opposite('issue','shrink',gaps(edit(call(b,'concat',u),'trimTo',1)),[1])
        yield directional(t,1,k => ({trim:edit(src,'trimTo',k)===src,grow:edit(src,'growTo',k)===src,
            static:edit(src,'resize',k)===src,evidence:sources(query(edit(src,'resize',k)))}))
    }
    {
        const t=test('clamp')
        const clamp=k => edit(edit(edit(a('A','B','C','D'),'splice',1,k),'growTo',3),'assign',2,'X')
        const rows=live(clamp)
        t.live('issue','point',rows,a => read(a,2),'resize','X')
        t.check('K=0','tail',read(rows[0].result,3),'D')
        t.live('issue','trim',rows,a => read(edit(a,'trimTo',3),3),'resize',undefined,true)
        yield directional(t,1,k => {
            const x=clamp(k)
            return {point:read(x,2),tail:value(read(x,3)),clipped:value(read(edit(x,'trimTo',3),3))}
        })
    }
    const parts=live(part)
    {
        const t=test('threshold')
        for (const n of [4,8]) t.live('issue','at least '+n,parts,x => call(x,'lengthAtLeast',n),'resize',n===4)
        t.waits('issue','5',parts,x => call(x,'lengthAtLeast',5))
        t.live('issue','rear',parts,x => call(x,'lastOffsetOf','C'),'member',1)
        t.waits('issue','front',parts,x => call(x,'lastIndexOf','C'),true)
        yield directional(t,1,k => {
            const x=part(k)
            return {bounds:[4,5,8].map(n => call(x,'lengthAtLeast',n)),rear:call(x,'lastOffsetOf','C'),
                front:value(call(x,'lastIndexOf','C'))}
        })
    }
    {
        const t=test('rear')
        const edits=[['growBy',[2],-3,'D'],['trimBy',[2],-1,'B'],
            ['setAt',[-2,'W'],-2,'W'],['deleteAt',[-2],-2,undefined]]
        for (const [name,args,point,want] of edits) {
            t.live('issue',name,parts,x => call(edit(x,name,...args),'at',point),'resize',want)
        }
        t.live('issue','old',parts,x => call(x,'at',-2),'resize','C',true)
        yield directional(t,1,k => {
            const x=part(k)
            return {positions:edits.map(([name,args,i]) => value(call(edit(x,name,...args),'at',i))),length:x.length}
        })
    }
    {
        const t=test('presence')
        const receiver=k => view(literal([k,,undefined]),policy)
        const own=r => [0,1,2,-4].map(i => call(r,'hasOwnAt',i))
        const rows=live(receiver)
        t.live('issue','own',rows,own,
            'field',[true,false,true,false])
        t.opposite('repair','failed write',call(repair(edit(rows[0].result,'assign',F,9)),'hasOwnAt',1),true)
        yield directional(t,1,k => ({own:own(receiver(k)),payload:value(read(receiver(k),0))}))
    }
    {
        const t=test('miss')
        const miss=k => run(a('A'),'setAt',[-2,k])
        const rows=live(k => miss(k).after)
        t.live('issue','miss',rows,r => r.rejects.length,'assignment',1)
        t.live('issue','append',rows,r => cells(edit(r,'push','T')),'bounds',['A','T'])
        t.opposite('issue','delete',run(a('A'),'deleteAt',[-2]).changed,false)
        yield directional(t,1,k => {
            const x=miss(k)
            return {direct:value(x.result),tail:call(edit(x.after,'push','T'),'at',-1),ignored:read(x.after,0)}
        })
    }
    const input=live(k => append(k,'C'))
    {
        const t=test('conditional')
        t.live('issue','first',input,r => read(edit(r,'setAt',2,'Z'),0),'bounds','A')
        t.waits('issue','direct',input,r => failed(call(r,'setAt',2,'Z')))
        t.waits('issue','mirror',input,r => failed(call(r,'setAt',-3,'Z')),true)
        t.waits('issue','deletion writes',input,r => run(r,'deleteAt',[2]).changed,true)
        yield directional(t,1,k => {
            const x=append(k,'C'),r=run(x,'setAt',[2,'Z'])
            return {direct:value(r.result),point:read(r.after,0),remove:run(x,'deleteAt',[2]).changed,
                mirror:value(call(x,'setAt',-3,'Z'))}
        })
    }
    {
        const t=test('clip')
        t.live('issue','fixed',input,r => read(edit(r,'fillCount','X',1,2),1),'resize','X')
        t.live('issue','copy',input,r => run(r,'copyWithinCount',[5,0,2]).changed,'resize',false,true)
        yield directional(t,1,k => {
            const x=append(k,'C')
            return {point:read(edit(x,'fillCount','X',1,2),1),ignored:run(x,'copyWithinCount',[5,0,2]).changed,
                length:x.length}
        })
    }
    {
        const t=test('negative')
        const alternatives=live(k => append(k,'C','D'))
        t.live('issue','counted',alternatives,r => read(edit(r,'fillCount','X',-3,2),1),'resize','X')
        t.waits('issue','ordinary',alternatives,r => read(edit(r,'fill','X',-3,-1),1),true)
        yield directional(t,1,k => {
            const x=append(k,'C','D')
            return {point:read(edit(x,'fillCount','X',-3,2),1),ordinary:read(edit(x,'fill','X',-3,-1),1)}
        })
    }
    {
        const t=test('overlap')
        const src=a('A','B','C','D')
        const copy=k => edit(src,'copyWithinCount',0,k,1)
        const rows=live(copy)
        t.live('issue','unchanged',rows,r => cells(r).slice(1),'bounds',['B','C','D'])
        t.waits('issue','first',rows,r => read(r,0))
        t.check('reject','first',read(rows.at(-1).result,0).error,E.error)
        for (const [i,j] of [[0,0],[0,1],[1,0]]) {
            const out=edit(src,'copyWithinCount',i,j,3)
            t.opposite('ready',i+'/'+j,nativeExport(out),['A','B','C','D'].copyWithin(i,j,j+3))
        }
        yield directional(t,1,k => ({first:value(read(copy(k),0)),rest:cells(copy(k)).slice(1)}))
    }
    {
        const t=test('loss')
        const slice=k => call(a('A','B','C'),'sliceCount',k,1)
        const rows=live(slice)
        t.live('issue','outside',rows,r => read(r,1),'resize',undefined)
        t.check('reject','marker',rows.at(-1).result.cells[0].loss.error,E.error)
        t.opposite('ready','zero',nativeExport(call(a(1),'sliceCount',E,0)),[])
        t.opposite('ready','gap',query(call(u,'sliceCount',0,1)).error,E.error)
        yield directional(t,1,k => {
            const x=slice(k)
            return {outside:value(read(x,1)),first:value(read(x,0)),...shape(x)}
        })
    }
    {
        const t=test('extension')
        const grow=k => edit(edit(a(1),'growTo',k),'fill',undefined,1)
        t.check('reject','absent',call(grow(E),'hasOwnAt',1),false)
        t.check('repair','stored',read(repair(grow(E)),1).error,E.error)
        t.opposite('K=2','present',call(grow(2),'hasOwnAt',1),true)
        yield directional(t,2,k => ({own:call(grow(k),'hasOwnAt',1),restored:value(read(repair(grow(k)),1))}))
    }
    {
        const t=test('empty')
        const cut=(k,n) => call(view(u,policy),'sliceCount',k,n)
        const rows=live(k => cut(k,1))
        t.live('issue','length',rows,r => r.length,'resize',0)
        t.waits('issue','selection',rows,plain)
        t.check('K=0','gap',query(rows[0].result).error,E.error)
        t.check('K=1','healthy',query(rows[1].result),null)
        t.check('reject','both',sources(query(call(u,'sliceCount',F,1))),['E','F'])
        t.opposite('issue','none',query(call(u,'sliceCount',F,0)),null)
        t.live('issue','offset',live(k => call(u,'lastOffsetOf',k)),r => r.error,'member',E.error,true)
        yield directional(t,1,k => ({...shape(cut(k,1)),zero:shape(cut(k,0)),search:value(call(u,'lastOffsetOf',k))}))
    }
    {
        const t=test('limit')
        const growBy=(x,k) => sparseResize(x,k,{name:'growBy'})
        for (const n of [0,M-1,M]) {
            const a=sparse(Array(n),policy)
            const grow=growBy(a,1)
            t.check('ready','grow '+n,grow.status?.error.kind ?? grow.length,n===M ? 'ArrayCapacityExceeded' : n+1)
            t.check('ready','identity '+n,growBy(a,0)===a,true)
            t.opposite('ready','trim '+n,sparseResize(a,1,{name:'trimBy'}).length,Math.max(0,n-1))
            t.opposite('ready','reset '+n,sparseResize(a,0).length,0)
        }
        for (const i of [1e30,-1e30]) t.check('ready','clip '+i,call(b,'sliceCount',i,1).length,i<0 ? 1 : 0)
        yield directional(t,1,k => {
            const x=growBy(sparse(Array(M),policy),k)
            return {status:value(x.status),n:x.length,gaps:x.tokens.length,cause:value(x.tokens[0]?.causes[0])}
        })
    }
    {
        const t=test('fraction')
        const result=k => ({threshold:value(call(b,'lengthAtLeast',k)),amount:value(call(b,'trimBy',k)),
            count:value(call(b,'sliceCount',0,k))})
        const fraction=result(2.5)
        t.check('ready','threshold',fraction.threshold,false)
        t.check('ready','amount',fraction.amount.kind,'InvalidArrayLength')
        t.check('ready','count',fraction.count.length,2)
        for (const args of [[0],[0,undefined],[0,-0],[0,-1],[0,Infinity]]) {
            t.part(args.length===1 ? 'omitted' : String(args[1])).opposite('ready','count',call(b,'sliceCount',...args).length,args[1]===Infinity ? 2 : 0)
        }
        yield directional(t,2.5,result)
    }
}
if (import.meta.main) for (const p of views) console.log(p,[...additional(p)].length)
