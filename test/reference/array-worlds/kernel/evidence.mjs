// Public inputs, including the first-preparer exception. No raw Promise,
// subscription, host inspection, COW or GC result is simulated as evidence.
// Trial checks are logical projections. Integration records name the probes.
import assert from 'node:assert/strict'
import { bad, leaves, call, literal, view, run, read, capture, facts, query, filter, failed, sameOrigin,
    worlds, nativeExport, contribute, missing, edit, traversal, effects, loopCopy, loopLength } from '../index.mjs'
import { Trial } from '../cases/book.mjs'

export const policies={Complete:'complete',Stream:'prefix',Scatter:'ordered'}
export function receipt(x) {
    if (failed(x)) return {kind:x.error.kind,at:x.error.source}
    return x
}
const steps='Import A.left and delayed shared.right in A. Import the shared Record separately in B. Reject both with one host Error. Join both orders. Store point 1 of [1].slice(0,K) followed by the two results.'

function origins(mode,first,k) {
    const policy=policies[mode]
    const t=new Trial(['origins',mode,first,k].join('-'),policy)
    t.setup={mode,prepares:first,k}
    const host=new Error('member')
    const left=bad('A','OperationInputFailed',host)
    const right=bad(first==='B' ? 'B' : 'A','OperationInputFailed',host)
    const other=first==='repeat' ? left : right
    const names=new Map([[host,'host'],[left.error,'left'],[right.error,'right']])
    function name(e) {
        if (!names.has(e)) names.set(e,'result'+(names.size-2))
        return names.get(e)
    }
    const show=e => ({id:name(e),leaves:leaves(e).map(x =>
        ({id:name(x),host:name(x.cause),source:x.source,kind:x.kind})).sort((a,b) => a.id.localeCompare(b.id))})
    const pair=(a,b) => call(view(literal([a,b]),policy),'join',',')
    const x=pair(left,other), y=pair(other,left)
    assert.equal(sameOrigin(x.origins,y.origins),true)
    const id=first==='repeat' ? 'left' : 'right'
    const multi=first==='B'
    const item=(id,source) => ({id,host:'host',source,kind:'OperationInputFailed'})
    const lx=item('left','A'), ry=item(id,multi ? 'B' : 'A')
    const expected=multi ? [{id:'result1',leaves:[lx,ry]},{id:'result2',leaves:[lx,ry]}] :
        [{id:'left',leaves:[lx]},{id,leaves:[ry]}]
    t.check('prepared','uses',[[name(left.error),name(other.error)],[name(other.error),name(left.error)]],
        [['left',id],[id,'left']],'use')
    t.check('prepared','joins',[show(x.error),show(y.error)],expected,'use')
    const base=view(literal([1]),policy)
    const rows=worlds({K:[0,1,-1,2,bad('K')]},({K}) => {
        const a=call(base,'slice',0,K)
        const pushed=run(a,'push',[x,y])
        const selected=read(pushed.after,1)
        const stored=capture({copy:selected},['copy'],false)
        assert.equal(stored.error,selected.error)
        assert.equal(selected.error,[0,-1].includes(K) ? y.error : x.error)
        return {count:pushed.result,selected,stored}
    })
    t.live('issue','early',rows,r => Boolean(query(r.stored)),'error',true)
    const f=facts(rows.map(r => r.result.selected))
    t.check('issue','pending',!f.common,first!=='repeat','use')
    if (f.common) t.live('issue','exact',rows,r => name(r.stored.error),'use','left')
    else t.waits('issue','exact',rows,r => name(r.stored.error))
    t.waits('issue','count',rows,r => r.count)
    const {selected,stored,count}=rows[k].result
    t.check('K','has',Boolean(query(stored)),true)
    t.check('K','count',count,2+k)
    t.check('K','selected',show(selected.error),expected[1-k])
    t.check('K','stored',name(stored.error),expected[1-k].id)
    const a=filter('int',left), b=filter('int',pair(left,left)), c=filter('int',pair(left,right))
    t.opposite('issue','one origin twice',facts([a,b]).common,true,'use')
    t.opposite('issue','two original contributions',facts([a,c]).common,false,'use')
    t.opposite('issue','disjoint despite selection',call(literal([a,c]),'includes','S'),false,'type')
    t.integration(3,steps+' Prepare '+first+' first. Resolve K to '+k+'.',
        'At issue ask hasError and observe the raw result. After K compare exact singleton or forwarded compound references in both holders.',
        'Repeat one contextual Error. Change first preparation without changing either failure origin. Repeat through retirement in phase 6.')
    return t
}

function markers(reverse) {
    const t=new Trial('markers-'+Number(reverse),'ordered')
    const [E,F]=reverse ? [bad('F'),bad('E')] : [bad('E'),bad('F')]
    let input=contribute(contribute(literal([]),missing(E),'one'),missing(F),'two')
    for (let i=0;i<4;i++) input=call(input,'concat',input)
    input=edit(input,'push','B')
    const sequence=traversal(input)
    const complete=traversal(view(input,'complete'))
    const prefix=traversal(view(input,'prefix'))
    const bodies=effects(sequence).bodies
    const out=loopCopy(input,literal([]))
    const expected=Array.from({length:32},(_,i) => i%2 ? F : E)
    for (let i=0;i<32;i++) {
        assert.equal(bodies[i].error,expected[i].error)
        assert.equal(read(out,i).error,expected[i].error)
        assert.equal(sequence.items[i].source.index0,i)
        assert.equal(sequence.items[i].source.errorPosition,undefined)
    }
    const label=v => v.error.source
    t.check('issue','positions',[0,1,30,31].map(i => label(read(out,i))),[label(E),label(F),label(E),label(F)],'role')
    t.check('issue','ordered count',loopLength(input),33,'count')
    t.check('issue','skipped',bodies.length-loopLength(input),0,'role')
    t.check('issue','value',bodies[32],'B','role')
    t.check('issue','rank',sequence.items[32].loop.index0,32,'field')
    t.check('issue','complete',leaves(complete.refused.error).map(e => e.source).sort(),['E','F'],'role')
    t.opposite('issue','prefix deliveries',prefix.items.length,1,'role')
    t.opposite('issue','prefix diagnostic',leaves(prefix.items[0].value.error).length,2,'error')
    t.opposite('issue','payload copy admitted',loopLength(view(out,'complete')),33,'count')
    t.integration(6,'Append two missing outputs in '+(reverse ? 'FE' : 'EF')+' order. Double four times. Push B, grant 33 and copy all logical bindings.',
        'Check the indexed marker fields independently of the payload, positions 0/1/30/31 and B at 32. Complete on the source refuses with both causes.',
        'Reverse the two leaves. Store the delivered payloads in a new output and check that Complete admits it.')
    return t
}

function release(mode,source,correction,keep,reject) {
    const policy=policies[mode]
    const t=new Trial(['release',source,mode,correction,keep ? 'saved' : 'unused',reject ? 'reject' : 'ok'].join('-'),policy)
    const big={id:83}
    const E=bad('splice')
    const argument=source==='argument'
    const root=correction==='replace'
    const a=view(literal([argument ? 1 : big,2,3]),policy)
    const owns=(value) => !failed(value) && value?.cells?.some(c => c.data===big)===true
    const rows=worlds({K:[0,1,2,3,-1,E]},({K}) => {
        const {after,result}=run(a,'splice',argument ? [0,K,big] : [1,K])
        const b=root ? 0 : edit(after,'assign',0,0)
        const point=root ? b : read(b,0)
        const saved=keep ? capture(after) : undefined
        return {result,point,saved,after,owner:b,uses:[owns(b),owns(result),owns(saved)]}
    })
    t.live('issue','ready',rows,r => r.point===0,'copy',true)
    t.live('drained','committed',rows,r => r.point===0,'copy',true)
    t.live('drained','uses',rows,r => r.uses,'held',[false,false,keep])
    t.live('drained','live',rows,r => r.uses.some(Boolean),'held',keep)
    t.waits('issue','direct',rows,r => nativeExport(r.result))
    t.live('issue','old use',rows,r => owns(r.after),'held',true,true)
    t.live('issue','without saved use',rows,r => owns(r.result) || owns(r.owner),'held',false,true)
    const r=rows.find(w => w.controls.K===(reject ? E : 1)).result
    const error={kind:'OperationInputFailed',at:'splice'}
    t.check('K','direct',receipt(nativeExport(r.result)),reject ? error : [argument ? 1 : 2])
    t.check('K','current',r.point,0)
    if (keep) t.check('K','saved',receipt(nativeExport(r.saved)),reject ? error : argument ? [big,2,3] : [big,3])
    t.check('released','after',owns(r.owner) || owns(r.result),false,'held')
    t.integration(3,'Use fresh big as '+source+' and keep the removed batch of '+(argument ?
        '[1,2,3].splice!(0,K,big)' : '[big,2,3].splice!(1,K)')+'. '+(keep ? 'Save the successor. ' : '')+
        (root ? 'Replace the root.' : 'Overwrite index 0.')+' Drop caller references.',
        'Confirm the correction is visible. With K held measure last use separately from masked backing. '+(reject ?
        'Reject K.' : 'Set K to one.')+' Export both surviving outputs. Drop the saved capture and collect again while retaining the other holders.',
        'Toggle the saved capture, correction and backing forms. An uncommitted write proves no last-use bound. Recheck release in phases 5 and 6.')
    return t
}

export function* evidenceCases() {
    for (const mode in policies) for (const first of ['A','B','repeat']) for (const k of [0,1]) yield origins(mode,first,k)
    for (const reverse of [false,true]) yield markers(reverse)
    for (const mode in policies) for (const source of ['argument','backing']) for (const action of ['overwrite','replace'])
        for (const keep of [false,true]) for (const reject of [false,true]) yield release(mode,source,action,keep,reject)
}
