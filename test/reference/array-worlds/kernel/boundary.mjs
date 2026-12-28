// Public inputs that require real JavaScript or kernel observations at
// integration. Test the pure decision separately from the required probe.
import assert from 'node:assert/strict'
import { Trial } from '../cases/book.mjs'
import { command, lookup, filter, bad, call, literal, view, run, read, capture, query, Inspection,
    failed, worlds, nativeExport, edit, Cursor, report, specified, REQUIRED, sameGraph } from '../index.mjs'
import { policies, receipt } from './evidence.mjs'

function handoff(route) {
    const t=new Trial('handoff-'+route,'ordered')
    const a=literal([1,3])
    const rows=worlds({K:[0,1,2,bad('K')]},({K}) => run(a,'fill',[1,K]))
    t.waits('issue','result',rows,r => nativeExport(r.result))
    const {after,result}=rows[0].result
    const saved=capture(result)
    const current=edit(after,'assign',0,2)
    const immediate=route!=='forward'
    t.check('K','same as owner',saved===after,true,'identity')
    if (immediate) t.check('write','snapshot',nativeExport(saved),[1,1],'held')
    t.check('write','current',nativeExport(current),[2,1],'held')
    t.opposite('write','fresh lookup',read(current,0),2,'held')
    t.opposite('write','captured earlier',read(saved,0),1,'held')
    t.integration(3,'Run [1,3].fill!(1,K). Use '+route+' reception. Queue the competing write of 2 at index 0 from the result reaction. Resolve K to zero.',
        'Observe the native pending Promise before any wrapper. Compare owner with held export after the writer. '+
        (immediate ? 'Immediate reception must keep the original version.' : 'Record the sensitivity fault. The extra forwarding turn supplies no handoff guarantee.'),
        'Use both direct .then and immediate await. Compare Promise.resolve on that Promise to a fresh wrapper. Repeat both engine directions and through compiled receipt.')
    return t
}

function descriptor(mode,kind) {
    const t=new Trial('descriptor-'+mode+'-'+kind,policies[mode])
    const early=kind==='early'
    const fault=bad('reflection.'+kind,'InvocationFailed')
    const data=view(literal(['a',fault]),policies[mode])
    // Measure whether L0 reaches this payload. Descriptor trap counts
    // and access to a real Proxy belong to the separate integration run.
    let reached=false
    Object.defineProperty(data.cells[1],'data',{get(){ reached=true; return fault }})
    const needle=early ? 'a' : 'absent'
    const answer=call(data,'includes',needle)
    t.check('issue','answer',receipt(answer),early ? true : {kind:'InvocationFailed',at:'reflection.required'},'member')
    t.check('issue','reached second payload',reached,!early,'host')
    t.opposite('issue','healthy second',call(literal(['a','b']),'includes',needle),early,'member')
    t.integration(3,'Import a Proxy over ["a","b"]. Arm index 1 to count and throw. Search for '+needle+'.',
        'Count reached descriptors at issue. A required failure belongs to reflection.required and is recoverable. Preserve the actual cause.',
        'Swap early hit and required miss on a fresh Proxy. Replay the same recorded action in the shadow check. Repeat at integration.')
    return t
}

function cursor(bounded) {
    const t=new Trial('cursor-'+bounded,'ordered')
    const fault=bad('cursor.slot','LookupReflectionFailed')
    const a=literal(['a',fault])
    const live=[literal([]),literal(['z']),bad('K')].map(x => call(a,'concat',x))
    const pull=new Cursor(live).grant(0,bounded ? 1 : Infinity)
    const eligible=pull.offers()
    const first=pull.request(options => options.find(x => x[0].source.index0===0))
    assert([...first.byWorld.values()].every(i => i.value==='a'))
    t.check('pull','first',first.byWorld.get(0).value,'a','credit')
    t.check('pull','throwing slot in credit',eligible.some(o => o[0].source.index0===1),!bounded,'credit')
    const next=pull.request()
    if (bounded) {
        assert.equal(next,null)
        t.check('parked','before',pull.offers().length,0,'credit')
        pull.grant(0,2)
    }
    const second=bounded ? pull.request() : next
    assert([...second.byWorld.values()].every(i => i.source.index0===1))
    t.check('reached','rejection',receipt(second.byWorld.get(0).value),{kind:'LookupReflectionFailed',at:'cursor.slot'},'host')
    pull.close()
    t.opposite('pull','first-only grant',new Cursor(live).grant(0,1).offers().length,1,'credit')
    t.opposite('pull','wider grant',new Cursor(live).grant(0,2).offers().length,2,'credit')
    t.integration(6,'Concatenate a held tail to a prepared two-slot Proxy. Arm slot 1 to throw. Pull one binding, then pull again. '+
        (bounded ? 'Widen [0,1) to [0,2).' : 'Allow an earlier probe with open credit.'),
        'Use an eligible first slot. Never inspect beyond the grant. At the failing demand check one attributed lookup failure and reader closure.',
        'Widen only the parked reader. Compare the unbounded choice, a separate query and the ordinary payload Error control.')
    return t
}

function reflection(kind,delayed) {
    const t=new Trial(kind+'-'+delayed,'ordered')
    const source='query.'+kind
    const broken=new Inspection({message:'query'})
    const observe=x => kind==='hasError' ? Boolean(query(x,source)) : receipt(query(x,source))
    const rows=worlds({P:[broken,{}]},({P}) => observe(P))
    if (delayed) t.waits('issue','answer',rows,x => x)
    const issue=specified(delayed ? rows : rows.slice(0,1),x => x,'error',sameGraph)
    t.check('issue','immediate',issue.timing===REQUIRED,!delayed,'held')
    t.check(delayed ? 'P' : 'issue','answer',observe(broken),kind==='hasError' ? true : {kind:'QueryReflectionFailed',at:source},'error')
    t.opposite('retry','healthy',observe({}),kind==='hasError' ? false : null,'error')
    t.integration(6,'Import a Record Proxy. Arm ownKeys to throw. Issue '+kind+(delayed ? ' over a held result. Supply the Record.' : ' over the ready Record.'),
        'Count only the reached scan. A standalone failure belongs to '+source+'. Disarm and retry hasError. The source remains clean.',
        'Compare immediate and delayed reception and inspection of an already owed omitted member beside independent Errors.')
    return t
}

function snapshot(held) {
    const t=new Trial('snapshot-'+held,'ordered')
    const rows=worlds({P:held ? [7,8,bad('P')] : [7]},({P}) => literal([P]))
    const available=rows.every(r => read(r.result,0)===read(rows[0].result,0))
    const selected=available ? nativeExport(rows[0].result) : bad('snapshot','InvalidExternalSnapshot')
    t.check('issue','output',receipt(selected),held ? {kind:'InvalidExternalSnapshot',at:'snapshot'} : [7],'held')
    t.opposite('issue','ready sibling',nativeExport(literal([7])),[7],'copy')
    t.integration(6,'Expose the managed Array ['+(held ? 'held thenable' : '7')+'] on declared external api. Count subscriptions before and after the external lookup.',
        'Look up api.a at issue. Require zero additional subscriptions and the immediate snapshot or its contextual failure.',
        'Swap held and ready on a fresh binding. A managed reader of the held placement can wait for P.')
    return t
}

function preparation(reverse) {
    const t=new Trial('preparer-'+reverse,'ordered')
    const names=reverse ? ['B','A'] : ['A','B']
    t.setup={names}
    const host=new Error('member')
    const received={message:bad(names[0],'OperationInputFailed',host)}
    const left=query(capture(received)),right=query(capture(received))
    t.check('P','shared',left.error===right.error,true,'use')
    const first={kind:'OperationInputFailed',at:reverse ? 'B' : 'A'}
    t.check('P','first',receipt(left),first,'error')
    t.check('P','second',receipt(right),first,'error')
    const distinct=bad(names[1],'OperationInputFailed',host)
    t.opposite('P','other context',report([left,distinct]).error.errors.length,2,'error')
    t.integration(3,'Import one Record containing P under '+names.join(' then ')+'. Ask getErrors on both holders before rejecting P.',
        'Check reference identity of the two received failures and exact attribution to '+names[0]+'.',
        'Reverse the preparation order. Keep different contextualized failures with the same host cause distinct on ordinary reporting.')
    return t
}

function authority(broad) {
    const t=new Trial('authority-'+broad,'ordered')
    const root={group:{api:{},ok:{}}}
    const conflict=bad('scope','PropertyValidation')
    const choose=(K,whole) => command(root,['group',K],'host',[],
        {scope:whole ? 1 : 2,preflight:whole ? conflict : null,returned:7})
    const rows=worlds({K:['ok','missing',bad('K')]},({K}) => choose(K,broad))
    const answer=x => receipt(x.result)
    if (broad) t.live('before','value',rows,answer,'host',{kind:'PropertyValidation',at:'scope'})
    else t.waits('before','value',rows,answer)
    t.check('before','calls',Math.min(...rows.map(r => r.result.actions.length)),0,'host')
    t.check('K','answer',answer(rows[0].result),broad ? {kind:'PropertyValidation',at:'scope'} : 7,'host')
    t.check('K','calls',rows[0].result.actions.length,broad ? 0 : 1,'host')
    t.opposite('K','toggle authority',choose('ok',!broad).actions.length,Number(broad),'host')
    t.integration(3,'Register group.api externally and call group[K].save! on a healthy sibling with scope depth '+(broad ? 1 : 2)+'. Hold K.',
        'Before release require zero calls. A broader forbidden scope fails at scope before K. After K = ok only the narrow call can run, exactly once.',
        'Repeat the other scope on fresh data and compare an inert unregistered alias. Recheck all paths in phase 6.')
    return t
}

function host(kind,nested) {
    const t=new Trial('host-'+kind+'-'+(nested ? 'nested' : 'leaf'),'ordered')
    const E=bad('E'), arg=nested ? literal([E]) : E
    const service={value:0}
    const save=(root,x) => command(root,[],'host',[x],{external:kind==='external'})
    const ignored=save(service,arg)
    const captured=query(ignored.after)
    const retry=save(ignored.after,7)
    const restored=command(retry.after,[],'repair')
    const final=save(restored.after,7)
    const error={kind:'OperationInputFailed',at:'E'}
    t.check('issue','direct',receipt(ignored.result),error,'host')
    t.check('retry','first',receipt(retry.result),error,'host')
    t.check('retry','blocked',failed(lookup(retry.after)),true,'host')
    t.check('repair','calls',[...ignored.actions,...retry.actions,...final.actions].map(a => a.args[0]),[7],'host')
    t.check('repair','captured',receipt(captured),error,'error')
    t.opposite('issue','defaulted',save(service,filter('int',E,0)).actions.map(a => a.args),[[0]],'type')
    t.integration(3,'Select the '+kind+' service. Ignore save!('+(nested ? '[E]' : 'E')+'). Capture getErrors. Retry save!(7), repair, then call again.',
        'Observe a blocked retry with no native action, then a single argument 7. The earlier query still reports E. Preserve source, cause and scope.',
        'Use the opposite nesting, a default, an unrelated sibling, and both kinds of service. Recheck real authority and publication in phase 6.')
    return t
}

function aliases(when) {
    const t=new Trial('alias-'+when,'ordered')
    const E=bad('E')
    const rows=worlds({K:[literal([0]),literal([]),bad('K')],P:[E,9]},({K,P}) => {
        const child={nested:P}
        const b=call(literal([]),'concat',K,literal([child]))
        const selected=call(b,'at',-1)
        const stored={value:child}
        const changed=command(stored,['value'],'assign',['sibling',7]).after
        assert.equal(changed.value.sibling,7)
        return {original:child===selected,isolated:selected.sibling===undefined,query:query(child)}
    })
    t.live('issue','original',rows,r => r.original,'identity',true)
    t.live('K','isolated',rows,r => r.isolated,'held',true)
    t.check('issue','pendingChild',rows.some(r => !r.result.original),false,'held')
    t.waits('issue','earlier query',rows,r => Boolean(r.query))
    if (when==='during') t.check('reentry','onReturn',Boolean(rows[0].result.query),true,'error')
    else t.waits('reentry','onReturn',rows,r => Boolean(r.query))
    t.check('P','settled',Boolean(rows[0].result.query),true)
    t.check('P','exact',receipt(rows[0].result.query),{kind:'OperationInputFailed',at:'E'})
    t.opposite('P','healthy',rows[1].result.query,null)
    t.integration(3,'Spread held K then [child] where child.nested is P. Take at(-1), ask hasError, deliver [0], write through the old alias and drop holders.',
        'Verify the rear capture before K. Observe actual retirement and settled parent key. Reimport the same identity '+(when==='during' ? 'after' : 'before')+
        ' P delivers E. Check exact query, counter rebuild and original observation.',
        'Swap retirement timing on fresh data, retain a reader and repeat through live publication in phase 6.')
    return t
}

export function* boundaryCases() {
    for (const route of ['direct','await','resolve','forward']) yield handoff(route)
    for (const mode in policies) for (const kind of ['early','required']) yield descriptor(mode,kind)
    for (const yes of [true,false]) {
        yield cursor(yes)
        yield reflection('hasError',yes)
        yield reflection('getErrors',yes)
        yield snapshot(yes)
        yield authority(yes)
        yield preparation(yes)
        for (const kind of ['managed','external']) yield host(kind,yes)
    }
    yield aliases('during')
    yield aliases('after')
}
