// D32 conversion, use and permission programs. Inputs and expected values
// are written from the scalar rules, before the Phase 0 scenario join.
import assert from 'node:assert/strict'
import { worlds, restrict, filter, extract, failed, run, call, view, views, read, query, nativeExport,
    repair, edit, NUMBER, STRING, typeOf, Site, sources } from '../index.mjs'
import { E, F, arr } from '../checks/helpers.mjs'
import { Trial, delivered, encode } from './book.mjs'

const conversion=Symbol('conversion')
const invalid=Symbol('extraction')
let coercions=0
const hostile={ [Symbol.toPrimitive]() {coercions++; throw Error('coerced')} }
const inputs=[
    [23,23,23,'23'], ['23',conversion,23,'23'], [2.75,conversion,2.75,'2.75'],
    ['2.75',conversion,2.75,'2.75'], [false,conversion,0,'false'],[true,conversion,1,'true'],
    [23n,conversion,conversion,'23'],[-0,-0,-0,'0'],[NaN,conversion,NaN,'NaN'],
    [Infinity,conversion,Infinity,'Infinity'],[2**53,conversion,2**53,'9007199254740992'],
    ['0x10',conversion,16,'0x10'],['1e2',conversion,100,'1e2'],['NaN',conversion,conversion,'NaN'],
    ['',conversion,conversion,''],[' ',conversion,conversion,' '],['123abc',conversion,conversion,'123abc'],
    ...[{},arr(23),new Error('data'),null,undefined,Symbol(),hostile].map(x => [x,invalid,invalid,invalid]),
    [E,E,E,E],[E,E,E,E],['Infinity',conversion,Infinity,'Infinity']
]
function label(result) {
    if (!failed(result)) return encode(result)
    if (result.error===E.error) return {error:'E'}
    return {kind:result.error.kind,source:result.error.kind==='InvalidExpressionValue' ? 'extraction' : 'filter'}
}
function* conversions(policy) {
    const extracted=new Site('extraction')
    for (const [i,[raw,...want]] of inputs.entries()) {
        for (const [j,name] of ['int','number','string'].entries()) for (const def of [false,true]) {
            const id='typed-convert-'+[i,name,def ? 'default' : 'bare'].join('-')
            const fallback=[1,0,''][j]
            const apply=v => filter(name,extract(v,extracted),...def ? [fallback] : [])
            const live=worlds({K:[0,1,'two',{},E]},({K}) => apply(K))
            const deliveries=i===25 ? ['reject'] : ['ready','synchronous','held','reverse','reject','never']
            for (const delivery of deliveries) {
                const t=new Trial(id,policy,delivery)
                const ready=['ready','synchronous'].includes(delivery)
                const failure=delivery==='reject'
                const when=ready ? 'issue' : 'K'
                t.check('issue','coercions',coercions,0,'type')
                if (!ready) {
                    for (const stage of delivery==='reverse' ? ['issue','P'] : ['issue']) {
                        t.waits(stage,'value',live,label)
                        for (const [q,fn] of [['hasError',failed],['permission',v => Boolean(v?.skip)]]) {
                            if (def) t.live(stage,q,live,fn,'type',false)
                            else t.waits(stage,q,live,fn)
                        }
                    }
                }
                const actual=apply(failure ? E : raw)
                const w=failure ? E : want[j]
                const bad=[conversion,invalid,E].includes(w)
                const answer=bad && def ? fallback : w===conversion ? {kind:'ScalarConversionFailed',source:'filter'}
                    : w===invalid ? {kind:'InvalidExpressionValue',source:'extraction'} : encode(w)
                if (delivery!=='never') {
                    t.check(when,'value',label(actual),encode(answer))
                    t.check(when,'hasError',failed(actual),bad && !def)
                    t.check(when,'permission',Boolean(actual?.skip),bad && !def)
                    t.check(when,'domain',typeOf(actual),name==='string' ? STRING : NUMBER)
                    if (!ready) t.check(when,'coercions',coercions,0)
                    const holder=view(arr(actual),policy)
                    for (const route of [0,1,2,3]) {
                        const kept=delivered(holder,route,0)
                        t.check(when,'handoff.'+route,kept,actual)
                        if (failed(actual)) assert.equal(kept.error,actual.error)
                    }
                    t.check(when,'start.veto',run(view(arr('A'),policy),'splice',[actual,0,9]).veto,bad && !def)
                }
                const normal=run(view(arr(1),policy),'assign',[0,actual])
                t.opposite('ready','payload.veto',normal.veto,false)
                t.opposite('ready','payload.read',read(normal.after,0),actual)
                const plain=run(view(arr('A'),policy),'splice',[E,0,9])
                t.opposite('ready','untyped.loss',plain.after.tokens.length,2)
                yield t
            }
        }
    }
}

function* uses(policy) {
    for (const i of [0,1,2]) for (const route of [0,1,2,3]) for (const reverse of [0,1]) {
        const t=new Trial('typed-uses-'+[i,route,reverse].join('-'),policy)
        const pending=worlds({K:[0,1,2,E]},({K}) => {
            const holder=view(arr(K,filter('int',K),filter('int',K,1)),policy)
            const capture=holder
            const current=edit(holder,'fill',7)
            const saved=[]
            for (const k of reverse ? [2,1,0] : [0,1,2]) saved[k]=delivered(capture,route,k)
            const a=view(arr('A','B'),policy)
            return {hold:capture,current,op:run(a,'assign',[saved[i],'X'])}
        })
        t.live('issue','ack',pending,r => r.op.result,'assignment',undefined)
        t.live('issue','identityChanged',pending,r => r.op.changed,'identity',true)
        t.waits('issue','cells',pending,r => encode(r.op.after))
        const {hold,current,op}=pending.at(-1).result
        t.check('K','uses.errors',query(hold),E)
        assert.equal(query(hold).error,E.error)
        assert.equal(read(hold,0).error,E.error)
        t.check('K','receiver.rejection',Boolean(op.after.rejects.length),i!==2)
        const expected=i===0 ? [E,E] : ['A',i===1 ? 'B' : 'X']
        t.check('K','cells',encode(op.after),encode(expected))
        t.check('K','afterRepair',encode(repair(op.after)),encode(expected))
        t.check('K','veto',op.veto,i===1)
        t.check('K','search',encode(call(op.after,'includes','X')),encode(i===0 ? E : i===2))
        t.opposite('K','corrected.source',nativeExport(current),[7,7,7])
        t.opposite('K','unfiltered.veto',run(arr(1),'assign',[E,1]).veto,false)
        // The whole storage matrix follows the selected Group 6 transfers.
        t.integration(6,'Capture each use into a retained holder before overwriting the first owner.',
            'On K, compare lookup and reused keys in both read orders, including the exact E.',
            'A plain Error as a key marks candidates. A filtered Error suppresses the edit.')
        yield t
    }
}

function applyTwice(policy,ordinary,typedCount,S,P) {
    const first=run(view(arr('A','B'),policy),'splice',[ordinary ? S : filter('int',S),
        typedCount ? filter('int',P) : P,'X'])
    const b=run(view(arr('B'),policy),'splice',[first.result,0,'Y'])
    return {first,b,clean:nativeExport(call(b.after,'slice'))}
}
function* twice(policy) {
    for (const [code,p] of [['ok',1],['E',E],['F',F]]) {
        for (const how of ['bare','int','ordinary']) {
            const ordinary=how==='ordinary'
            const id='typed-'+(ordinary ? 'ordinary-start' : 'twice-'+how)+'-'+code
            const rows=worlds({S:ordinary ? [0,1,E,F] : [E],P:[1,E,F]},({S,P}) =>
                applyTwice(policy,ordinary,how!=='bare',S,P))
            const initial=restrict(rows,{S:E})
            const final=restrict(initial,{P:p})[0].result
            const veto=!ordinary || failed(p)
            const skip=!ordinary && (how==='int' || !failed(p))
            const expected=p===F ? ['E','F'] : ['E']
            for (const schedule of ordinary ? [['P'],['S','P'],['P','S']] : [['P']]) {
                const t=new Trial(id,policy,schedule.join(','))
                const at=schedule.length>1 ? 'S' : 'issue'
                const when=schedule.at(-1)
                const live=when==='P' ? initial : restrict(initial,{P:p})
                t.live(at,'r.has',live,r => failed(r.first.result),'error',true)
                if (when==='P') t.waits(at,'r.exact',live,r => sources(r.first.result))
                if (ordinary) {
                    if (when==='S') {
                        const early=restrict(rows,{P:p})
                        t.live('P','a.rejected',early,r => r.first.veto,'type',failed(p))
                        t.waits('P','b.gap',early,r => Boolean(r.b.after.tokens.length))
                        if (failed(p)) {
                            t.live('P','r.has',early,r => failed(r.first.result),'error',true)
                            t.waits('P','r.permission',early,r => r.first.result.skip)
                        } else t.waits('P','r.has',early,r => failed(r.first.result))
                        // A distinct failure of the still-held start adds
                        // its own leaf even when the count already vetoes.
                        t.waits('P','r.exact',early,r => sources(r.first.result))
                    } else {
                        t.live(at,'r.permission',live,r => r.first.result.skip,'type',false)
                        t.live(at,'b.gap',live,r => Boolean(r.b.after.tokens.length),'type',true)
                    }
                    if (when==='P') t.waits(at,'a.rejected',live,r => Boolean(r.first.after.rejects.length))
                    if (schedule.length>1) t.waits('issue','a.gap',rows,r => Boolean(r.first.after.tokens.length))
                } else {
                    t.live('issue','a.rejected',live,r => Boolean(r.first.after.rejects.length),'type',true)
                    t.live('issue','a.edited',live,r => r.first.after.cells!==r.first.before.cells,'type',false)
                    t.live('issue','b.0',live,r => read(r.b.after,0),'bounds','B')
                    if (how==='int') {
                        t.live('issue','r.permission',live,r => r.first.result.skip,'type',true)
                        t.live('issue','clean',live,r => r.clean,'type',['B'])
                    } else {
                        t.waits('issue','r.permission',live,r => r.first.result.skip)
                        t.waits('issue','clean',live,r => r.clean)
                    }
                }
                t.check(when,'r.exact',encode(final.first.result),p===F ? encode([E,F]) : encode(E))
                t.check(when,'r.permission',final.first.result.skip,skip)
                t.check(when,'a.rejected',Boolean(final.first.after.rejects.length),veto)
                t.check(when,'a.gap',Boolean(final.first.after.tokens.length),!veto)
                t.check(when,'b.rejected',Boolean(final.b.after.rejects.length),skip)
                t.check(when,'b.gap',Boolean(final.b.after.tokens.length),!skip)
                t.check(when,'clean.export',encode(final.clean),skip ? ['B'] : encode(p===F ? [E,F] : E))
                t.check(when,'repair.b',repair(final.b.after).length,skip ? 1 : 2)
                t.check(when,'repair.a',repair(final.first.after).rejects.length,0)
                const fixed=run(view(arr('B'),policy),'splice',[filter('int',final.first.result),0,'Y'])
                t.opposite(when,'refilter',fixed.veto,true)
                t.opposite(when,'default',nativeExport(edit(view(arr('B'),policy),'splice',
                    filter('int',final.first.result,0),0,'Y')),['Y','B'])
                const start=ordinary ? 'S' : 'E | int'
                const count=how==='bare' ? 'P' : 'P | int'
                t.integration(3,"On ['A','B'] take r = splice!("+start+", "+count+", 'X'). Use r as start for splice!(r,0,'Y') on ['B'].",
                    'Supply '+code+' for P. Compare permission, veto, gaps and exact causes at issue and after each scheduled input. Export the second slice and repair each receiver.',
                    'Filter r as int again, then repeat with a default of zero.')
                yield t
            }
        }
    }
}
export function* typedPrograms() {
    for (const policy of views) {
        yield* conversions(policy)
        yield* uses(policy)
        yield* twice(policy)
    }
}
if (import.meta.main) {
    const all=[...typedPrograms()]
    console.log({ids:new Set(all.map(t => t.id)).size,trials:all.length})
}
