// Public sparse, cyclic and late-proof programs. No full-size materialization.
// Each family below recognizes an instruction pattern. A control's eventual
// value does not restrict its domain before the corresponding delivery.
import assert from 'node:assert/strict'
import { M, bad, failed, report, Site, Sequence, run, call, view, read, query, nativeExport, literal,
    sparse, sparseWrite, sparsePush, sparseResize, sparseRepair, peek, attachTail, flatWidth, capture,
    captureGrowth, outer, worlds, specified, REQUIRED, UNSAFE, sameEncoding } from '../index.mjs'
import { steps } from './inputs.mjs'
import { issuance } from './concrete.mjs'
import { observe, now, result, pending, callbacks } from './observations.mjs'

const ready=new Set(['ready','sync','sync-reject'])
const failure=name => bad('leaf:'+name)
const E=failure('E'), F=failure('F')
const input=x => x?.error ? failure(x.error) : x
const managed={$:'managed'}
const response=x => x instanceof Sequence ? managed : observe(x,true)
const at=(n,site,limit=M,extra) => n>limit ? report([site.failure('ArrayCapacityExceeded'),extra]) : null

export function isolated(p,policy,route,limit=M) {
    const plan=steps(p), bindings=issuance(p,plan)
    const all=plan.flatMap(s => s.commands).map(([id,op,source,...args]) => ({id,op,source,args}))
    const commands=all.slice(0,p.commands.length)
    const later=all.slice(commands.length)
    const array=(...cells) => view(literal(cells),policy)
    const timeline=[],known={},committed={},issued=new Set()
    const site=cmd => cmd.site ??= new Site(cmd.id)
    const delivered={}
    for (const [k,v] of Object.entries(p.controls)) {
        delivered[k]=input(v.value)
        if (ready.has(v.delivery)) known[k]=delivered[k]
    }
    let count=0,values,effects,when,started=false
    function emit(cmd,point) {
        if (!issued.has(cmd?.id)) return
        const {id}=cmd
        if (!committed[id] && point.timing===REQUIRED) committed[id]=point
        values[id]=committed[id] ?? point
    }
    function answer(cmd,value,proof='capacity') { emit(cmd,now(response(value),proof)) }
    function question(domain,select,rule) {
        const options=Object.fromEntries(Object.entries(domain).map(([k,a]) => [k,Object.hasOwn(known,k) ? [known[k]] : a]))
        const rows=worlds(options,select)
        count+=rows.length
        return result(specified(rows,x => x,rule,sameEncoding,rows.length===1))
    }
    function ask(cmd,domain,select,rule='capacity') {
        if (!issued.has(cmd?.id) || committed[cmd.id]) return
        emit(cmd,question(domain,c => response(select(c)),rule))
    }
    function publication(cmd,changed,prescribed,domain={}) {
        if (!issued.has(cmd?.id)) return
        const fact=(x,rule) => typeof x==='function' ? question(domain,x,rule) : now(x,rule)
        effects[cmd.id]={owner:cmd.source,identity:fact(changed,'identity'),writes:fact(prescribed,'relevance')}
    }
    function transport(v) {
        if (route==='move') return capture({current:v},['current'],false)
        if (route==='select' && v instanceof Sequence) return view(v,policy)
        if (route==='select') assert.equal(v.policy,policy)
        return v
    }

    function depth() {
        const [flat,width]=commands
        const [d]=flat.args
        const data=p.initial[flat.source].value
        const graph=P => {
            const a=[]
            a.push(a)
            if (data[1]?.label) {
                const b=[]
                b.push(b,P)
                a.push(b)
            } else if (data[1]?.alias) a.push(a)
            else if (data[1]?.control) a.push(P,1)
            return transport(arrayFromCycle(a))
        }
        const arrayFromCycle=a => view(literal(a),policy)
        function size(P) {
            const root=graph(P)
            const width=flatWidth(root,d,limit+1)
            const value=at(width,site(flat),limit) || width
            if (d<=3) {
                const explicit=run(root,'flat',[d],{limit,source:flat.id}).result
                assert.deepEqual(failed(explicit) ? explicit.error.kind : explicit.length,failed(value) ? value.error.kind : value)
            }
            return value
        }
        const domain=p.controls.P ? {P:[[],1,E,[1,2]]} : {}
        const all=Object.hasOwn(known,'P') || !p.controls.P ? [size(known.P)] : domain.P.map(size)
        answer(flat,all.every(failed) ? all[0] : array(),'expansion')
        ask(width,domain,({P}) => size(P),'expansion')
        publication(flat,false,[])
    }
    function write() {
        const [store,point,width,status]=commands
        const [,value]=store.args
        const [index]=point.args
        const n=p.initial[store.source].length
        const base=transport(sparse(Array(n),policy))
        const choices={K:[0,n-1,n,M,E]}
        const edit=({K}) => sparseWrite(base,K,value,{source:store.id})
        answer(store,undefined,'assignment')
        answer(width,n,'bounds')
        ask(point,choices,c => peek(edit(c),index),'held')
        ask(status,choices,c => {
            const out=edit(c)
            return out.rejects.length>0 || failed(peek(out,n-1))
        },'error')
        publication(store,true,({K}) => failed(K) ?
            ['all indexes',...n<M ? ['rejection'] : []] : K>=n ? ['rejection'] : ['slot:'+K],choices)
    }
    function resize() {
        const [grow,store,unchanged,,push,old,repair,last]=commands
        const n=grow.args[0]
        const [index,value]=store.args
        const base=sparseResize(transport(sparse(p.initial[grow.source],policy)),n)
        const written=sparseWrite(base,index,value,{source:store.id})
        const noOp=sparsePush(written,[],site(unchanged))
        const pushed=sparsePush(noOp.after,push.args,site(push))
        const fixed=sparseRepair(pushed.after)
        answer(grow,array(),'resize')
        answer(store,undefined,'assignment')
        answer(unchanged,noOp.result)
        answer(push,pushed.result)
        answer(repair,undefined,'assignment')
        answer(old,peek(noOp.after,old.args[0]))
        answer(last,peek(fixed,last.args[0]))
        publication(grow,true,['length'])
        publication(store,true,['slot:'+index])
        publication(unchanged,true,['length'])
        publication(push,true,pushed.after.status ? ['status'] : ['length','append'])
        publication(repair,Boolean(pushed.after.status),pushed.after.status ? ['clear status'] : [])
    }
    function splice() {
        const [last,,batch,direct,directErrors,width,prior,receiver,repair,survivor]=commands
        const [fix,restored]=later
        const [index,value]=last.args
        const [start,,item]=batch.args
        const n=p.initial[last.source].length
        const source=sparseWrite(transport(sparse(Array(n),policy)),index,value)
        const mutation=batch.op==='splice!'
        const delayed=!ready.has(p.controls.K.delivery)
        const method=mutation ? 'splice' : 'toSpliced'
        const controls={K:[0,1,2,E]}
        function edit({K}) {
            const reduced=run(array(value),method,[start-index,K,item],{source:batch.id})
            const tail=mutation ? reduced.after : reduced.result
            const out=attachTail(source,n-1,tail,site(batch),limit,!mutation,failed(K) ? [K] : [])
            const error=failed(out) ? out : out.status
            const direct=error || (mutation ? reduced.result : tail)
            const retained=mutation ? out : source
            const survive=mutation && error && !delayed ? source : retained
            return {direct,receiver:mutation ? error || query(tail) : null,
                directWidth:failed(direct) ? direct : mutation ? direct.length : out.length,
                diagnostics:query(direct),width:retained.status || retained.length,
                last:peek(survive,-1),restored:peek(retained.status ? source : retained,-1),error}
        }
        answer(last,undefined,'assignment')
        answer(prior,peek(source,-1))
        if (mutation || Object.hasOwn(known,'K')) ask(batch,controls,c => edit(c).direct)
        else answer(batch,array())
        ask(direct,controls,c => edit(c).directWidth)
        ask(directErrors,controls,c => edit(c).diagnostics,'error')
        ask(width,controls,c => edit(c).width)
        ask(receiver,controls,c => edit(c).receiver,'error')
        // Repair issued before proof never clears a later capacity status.
        answer(repair,undefined,'assignment')
        ask(survivor,controls,c => edit(c).last,'held')
        answer(fix,undefined,'assignment')
        ask(restored,controls,c => edit(c).restored,'held')
        publication(last,true,['slot:'+index])
        publication(batch,mutation,!mutation ? [] : c => edit(c).error ? ['status'] : ['length','slot:'+index,
            failed(c.K) ? 'marker' : c.K===0 ? 'move '+value : 'remove '+value],controls)
        const cleared=Boolean(mutation && Object.hasOwn(known,'K') && edit(known).error)
        publication(repair,cleared && !delayed,cleared && !delayed ? ['clear status'] : [])
        publication(fix,cleared && delayed,cleared && delayed ? ['clear status'] : [])
    }
    function deferred() {
        const [resize,push,edge,,visible,edit,immediate]=commands
        const [v,clear,restored,fix,old,project,data]=later
        const [key,payload]=edit.args
        const [tail]=push.args
        const reset=edit.op==='resize!'
        const point=edit.op==='set' && key===0
        const base=transport(sparse(p.initial[resize.source],policy))
        const domain={K:[0,1,2,M-1,M,-1,E]}
        const build=({K}) => {
            const prior=sparseResize(base,K)
            const grown=sparsePush(prior,[tail],site(push))
            const error=grown.after.status
            const current=reset ? sparse([],policy) : error ? prior :
                point ? sparseWrite(grown.after,key,payload) : grown.after
            return {prior,grown,current,error}
        }
        ask(resize,domain,({K}) => failed(K) ? K : K<0 ? site(resize).failure('InvalidArrayLength') : array(),'resize')
        if (reset) answer(edit,array(),'resize')
        else answer(edit,undefined,'assignment')
        ask(push,domain,c => build(c).grown.result)
        answer(edge,tail,'bounds')
        answer(visible,array(),'held')
        if (reset || point) answer(immediate,point ? payload : undefined,'copy')
        else ask(immediate,domain,c => {
            const {error,current}=build(c)
            return error || peek(current,0)
        })
        if (Object.hasOwn(known,'K')) {
            const {grown,current,error,prior}=build(known)
            answer(v,!reset && error || current.length)
            answer(clear,undefined,'assignment')
            answer(restored,peek(current,0))
            answer(fix,undefined,'assignment')
            answer(old,peek(error ? prior : grown.after,0))
            answer(project,undefined,'assignment')
            answer(data,error || peek(grown.after,0))
            publication(clear,!reset && !!error,!reset && error ? ['clear status'] : [])
            publication(fix,!!error,error ? ['clear status'] : [])
            publication(project,false,[])
        }
        publication(resize,true,['length'])
        publication(push,true,({K}) => K===M ? ['status'] : ['length','append'],domain)
        publication(edit,edit.op!=='repair',reset ? ['length'] : point ? ['slot:0'] : [])
    }

    function scope() {
        const [x,place,,write,,sibling,commit,earlyRepair,old,post]=commands
        const [blocked,repairOuter,other,inner,child,length,earlier,previous,oldN]=later
        const [field]=sibling.args
        const initial=p.initial[place.source][field]
        const broad=write.args[0]===0
        const arrived=Object.hasOwn(known,'K')
        const early=ready.has(p.controls.K.delivery)
        const n=arrived ? known.K.length : 0
        const prior=transport(sparse(Array(n),policy))
        const capacity=at(n+1,site(write))
        const proof={error:early ? capacity : null}
        const growth=captureGrowth(proof,prior,{length:n+1})
        const holder=outer(proof,growth,initial,broad)
        const before=holder.lookup()
        const committed=holder.commit(commit.args[1])
        const current=committed ?? holder
        const fixed=current.repair()
        answer(x,array())
        answer(place,undefined,'assignment')
        const possible={K:[{length:0},{length:1},{length:M-1},{length:M}]}
        ask(write,possible,({K}) =>
            at(K.length+1,site(write)) || K.length+1)
        answer(sibling,before,'held')
        answer(commit,undefined,'assignment')
        answer(earlyRepair,undefined,'assignment')
        answer(old,initial,'held')
        answer(post,fixed.other,'held')
        proof.error=capacity
        if (arrived) {
            answer(blocked,Boolean(current.status()))
            answer(repairOuter,undefined,'assignment')
            answer(other,current.repair().other)
            answer(inner,Boolean(current.child().status))
            answer(child,undefined,'assignment')
            answer(length,current.child(true).length)
            answer(earlier,undefined,'assignment')
            answer(previous,holder.repair().other)
            answer(oldN,prior.length)
            const outerFailed=broad && !!capacity
            publication(repairOuter,outerFailed,outerFailed ? ['clear outer status'] : [])
            publication(child,!!capacity,capacity ? ['clear child status'] : [])
            publication(earlier,outerFailed,outerFailed ? ['clear outer status'] : [])
        }
        publication(place,true,[place.args[0]])
        publication(write,true,({K}) => K.length===M ? broad ? ['child status','outer status'] :
            ['child status'] : ['length','append'],possible)
        publication(commit,Boolean(committed),committed ? [field] : [])
        publication(earlyRepair,!committed,!committed ? ['clear outer status'] : [])
    }

    function selected() {
        const [joined]=commands
        const [,part]=joined.args
        const fixed=commands[1].op==='at'
        const cut=commands[fixed ? 2 : 1]
        const held=p.controls.K.delivery==='held'
        const size=known.K?.length
        const status=size===M ? at(M+1,site(joined)) : null
        answer(joined,status || array())
        answer(cut,status || array())
        if (fixed) {
            const [,early,,n,parent,deep,,change]=commands
            const [late,lateDeep,child,current]=later
            answer(early,status || part[0],'bounds')
            ask(n,{K:[{length:0},{length:1},{length:M-1},{length:M}]},
                ({K}) => at(K.length+1,site(joined)) || K.length+1)
            answer(parent,undefined,'assignment')
            answer(deep,Boolean(status),'error')
            answer(change,undefined,'assignment')
            answer(late,status || part[0])
            answer(lateDeep,Boolean(status))
            answer(child,status || part[0])
            answer(current,change.args[1])
            publication(parent,true,[parent.args[0]])
            publication(change,true,['root'])
        } else {
            const [,,store,cutExport,both]=commands
            const [field]=store.args
            const [initial]=Object.keys(p.initial[store.source])
            assert(held)
            answer(store,undefined,'assignment')
            function selectedUse({P}) { return status || P }
            const domain={P:[5,9,F]}
            ask(cutExport,domain,c => {
                const child=selectedUse(c)
                return failed(child) ? child : [child]
            })
            ask(both,domain,c => {
                const child=selectedUse(c)
                return report([child,c.P]) || {[initial]:c.P,[field]:[child]}
            })
            publication(store,true,[field])
        }
    }

    function feedback() {
        const [x,slice,cell,width,copy,count]=commands
        const [fresh,late,whole]=later
        // K receives t itself, never a new spread of x. Closing this local
        // fit cannot discharge the independent P edge.
        const hasP=Boolean(p.controls.P)
        const tail=hasP ? known.P?.length : 0
        const a=transport(array(...p.initial[x.source]))
        const t=call(a,'slice',...slice.args)
        const leaf=at(tail+a.length+t.length,site(x))
        answer(x,array())
        answer(slice,t)
        answer(cell,read(t,cell.args[0]),'held')
        answer(width,t.length,'bounds')
        answer(copy,nativeExport(t),'copy')
        const choices={K:[[],['b'],[1,2]]}
        if (hasP) choices.P=[{length:0},{length:1},{length:M-1}]
        ask(count,choices,({K,P}) => {
            const n=a.length+(K.from ? t.length : K.length)+(P?.length ?? 0)
            return at(n,site(x)) || n
        })
        answer(fresh,leaf || nativeExport(t))
        answer(late,leaf || read(t,late.args[0]-a.length))
        answer(whole,leaf || nativeExport(call(a,'concat',t)))
    }

    function service() {
        const [r,t,one,two,before]=commands
        const full=known.K?.length===M
        const completed=Object.hasOwn(known,'P')
        // Commit on release of the first call unless proof has already
        // blocked this input. A later overflow cannot undo the second start.
        // A failed previous mutation masks its receiver before a retry
        // can consume any arguments, including an overflowing selection.
        const rejected=failed(known.P)
        if (completed && !rejected && !full) started=true
        const blocked=!started && (rejected || full)
        const argument=transport(array(...r.args.find(Array.isArray)))
        const payload=nativeExport(argument)
        answer(r,array())
        answer(t,argument)
        answer(before,call(argument,'at',before.args[0]),'bounds')
        ask(one,{P:[1,9,F]},({P}) => P)
        values['host.count']=now(started ? 2 : 1,'host')
        values['host.1']=now(payload,'host')
        if (!completed) emit(two,{...pending('earlier conflicting mutation still owns the service'),clause:'§5.9, ordered host mutation'})
        else {
            if (started) values['host.2']=now(payload,'host')
            answer(two,rejected ? known.P : blocked ? at(M+1,site(r)) : 2)
        }
        effects[one.id]={action:now('started','host')}
        effects[two.id]={action:now(started ? 'started' : blocked ? 'suppressed' : 'queued','host')}
    }

    // The isolated grammar comprises finite instruction patterns. Bind
    // roles by opcode and position, including commands after delivery.
    // Unknown programs must never fall through to a different experiment.
    const signature=commands.map(c => c.op).join(' ')
    const apply={
        'flat read':depth,
        'set read read has':write,
        'resize! set push! capture push! read repair at':resize,
        'set capture splice! read errors read at errors repair at':splice,
        'set capture toSpliced read errors read at errors repair at':splice,
        'resize! push! at capture move repair read':deferred,
        'resize! push! at capture move resize! read':deferred,
        'resize! push! at capture move set read':deferred,
        'concat set capture scoped capture read set repair read read':scope,
        'concat at slice read set has capture set':selected,
        'concat slice set export export':selected,
        'concat slice at read export read':feedback,
        'concat slice save! save! at':service
    }[signature]
    assert(apply,'Outside isolated grammar: '+signature)
    for (const [phase,step] of plan.entries()) {
        when=step.when
        values={...committed}
        effects={}
        if (step.settle) known[step.settle]=delivered[step.settle]
        for (const [id,op] of step.commands) if (op!=='capture') issued.add(id)
        if (route==='move') for (const name of Object.keys(p.initial)) values['move.'+name]=now(observe(undefined),'assignment')
        apply()
        for (const id of issued) {
            assert(values[id],when+' missing '+id+' in '+apply.name)
            if (Object.keys(known).length===Object.keys(p.controls).length) {
                assert(values[id].timing!==UNSAFE,when+' missing final answer '+id)
            }
        }
        timeline.push(...callbacks(bindings,phase,values,effects))
        timeline.push({when,values,effects})
    }
    return {policy,route,worlds:count,timeline,readers:{},pattern:apply.name}
}
