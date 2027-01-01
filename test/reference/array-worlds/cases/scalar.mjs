import assert from 'node:assert/strict'
import { worlds, filter, checkDefault, failed, run, call, view, views, read, query, nativeExport, edit,
    NUMBER, operator, loopLength, traversal, Proofs, literal, asUse, M, REQUIRED } from '../index.mjs'
import { E, arr, display, cells } from '../checks/helpers.mjs'
import { typed, value } from './schedules.mjs'
import { Trial } from './book.mjs'

const k=[0,1,2,E]
const domain={K:k}
const skip=filter('int',E)
const admitted=a => !traversal(view(a,'complete')).refused

export function* scalarPrograms(policy) {
    const test=name => new Trial('typed-'+name,policy)
    const a=(...xs) => view(arr(...xs),policy)
    {
        const t=test('length')
        t.integration(3,"Hold P in n = [].concat(P, ['footer']).length. Search ['text'] and [2] for n, then apply the Number default.",
            "Observe the first miss before P. Supply widths 1, M-1 and M. Compare the saved use with a fresh query at overflow.",
            "Reject P, then compare the retained marker with a bare disjoint needle.")
        const input=() => {
            const trace=new Proofs({n:[0,1,M-1,M]})
            const node=trace.produce('concat',({n}) => n+1)
            const selected=n => node.error ? asUse(node.error,NUMBER) : n+1
            return {trace,node,selected}
        }
        for (const n of [1,M-1,M]) {
            const sample=t.part('length',n)
            const {trace,node,selected}=input()
            const compare=({n}) => call(a('text'),'includes',node.error || n+1)
            const answer=trace.observe('miss',compare,'type')
            sample.check('issue','mismatch',answer.value,false,'type')
            assert.equal(answer.timing,REQUIRED)
            const widths=worlds({p:[0,1,M-1,M]},({p}) => call(a(2),'includes',p+1))
            sample.waits('issue','compatible',widths,x => x)
            trace.refine('P',{n})
            sample.check('P','actual overflow',Boolean(node.error),n===M)
            sample.check('P','default',filter('number',selected(n),0),n===M ? 0 : n+1)
            sample.check('P','miss stands',trace.observe('miss',compare,'type').value,false)
            const fresh=trace.observe('fresh',compare,'type').value
            sample.check('P','fresh',n===M ? fresh.error : fresh,n===M ? node.error.error : false)
        }
        const marked=call(a(),'concat',E,a('footer'))
        t.check('reject','match',call(a(2),'includes',marked.length),true)
        t.check('reject','admit',admitted(marked),false)
        t.check('reject','prefix',loopLength(view(marked,'prefix')),1)
        t.waits('issue','bare part',worlds({K:['text',1]},({K}) => K),x => call(a('text'),'includes',x),true)
        yield typed(t,1,K => {
            // A selected Number keeps its exclusion. A fresh demand
            // on a failed root was checked separately above.
            const {trace,selected}=input()
            const n=typeof K==='number' ? K : 1
            trace.refine('P',{n})
            const use=selected(n)
            return {text:value(call(a('text'),'includes',use)),compatible:value(call(a(2),'includes',use)),
                extracted:value(use),scalar:call(a(),'concat',use).length,fallback:filter('number',use,0)}
        },[0,1,M-1,M])
    }
    {
        const t=test('shape')
        t.integration(3,"Splice X into ['A','B'] at the same held start, bare, filtered as int and defaulted to 0. Keep the removed batches.",
            "Before resolution check length, ordered count, identity, hit and rank separately. After rejection inspect the indexed cells and veto.",
            "Use an irrelevant failed count at the end of a one-cell input.")
        const insert=(K,type) => {
            const start=type==='bare' ? K : type==='int' ? filter('int',K) : filter('int',K,0)
            return run(a('A','B'),'splice',[start,0,'X'])
        }
        for (const type of ['bare','int','default']) {
            const rows=worlds(domain,({K}) => insert(K,type))
            t.live('issue','count.'+type,rows,r => loopLength(view(r.after,'ordered')),'count',3)
            t.live('issue','published.'+type,rows,r => r.changed,'identity',true)
            t.waits('issue','rank.'+type,rows,r => display(call(r.after,'indexOf','X')))
            if (type==='default') {
                t.live('issue','length',rows,r => r.after.length,'type',3)
                t.live('issue','hit',rows,r => call(r.after,'includes','X'),'member',true)
                t.live('issue','removed',rows,r => nativeExport(r.result),'type',[])
            } else {
                t.waits('issue','length.'+type,rows,r => r.after.length)
                t.waits('issue','hit.'+type,rows,r => call(r.after,'includes','X'))
                t.waits('issue','removed.'+type,rows,r => nativeExport(r.result))
            }
            const result=rows.at(-1).result
            t.check('reject',type+'.indexed',cells(result.after),type==='default' ? ['X','A','B'] : ['A','B'])
            t.check('reject',type+'.rejection',result.veto,type==='int')
        }
        t.opposite('issue','ignored count',cells(edit(a(1),'splice',1,skip,'X')),[1,'X'])
        yield typed(t,2,K => {
            const got=insert(K,'int'),other=insert(K,'default')
            return {hit:value(call(got.after,'includes','X')),length:got.after.length,
                logical:value(loopLength(view(got.after,'ordered'))),defaultHit:call(other.after,'includes','X'),
                defaultLength:other.after.length,removed:value(nativeExport(other.result)),index:call(other.after,'indexOf','X')}
        })
    }
    {
        const t=test('delete')
        t.integration(3,"On separate ['A'] owners assign 9 or delete at K | int. Save both old versions and append T after each edit.",
            "Compare publication and length at issue. Check the tail before releasing K, then inspect each rejected key.",
            "Delete an existing hole and compare a failed length with a default of zero.")
        const apply=(name,K) => run(a('A'),name,[filter('int',K),9])
        for (const name of ['assign','delete']) {
            const rows=worlds(domain,({K}) => apply(name,K))
            t.live('issue','length.'+name,rows,r => r.after.length,'bounds',1)
            t.live('issue','tail.'+name,rows,r => call(edit(r.after,'push','T'),'at',-1),'bounds','T')
            if (name==='assign') t.live('issue','write.'+name,rows,r => r.changed,'identity',true)
            else t.waits('issue','write.'+name,rows,r => r.changed)
            t.check('reject','veto.'+name,rows.at(-1).result.veto,true)
        }
        t.opposite('issue','holes',run(view(literal([,]),policy),'delete',[skip]).changed,false)
        t.opposite('issue','defaulted reset',edit(a('A'),'resize',filter('int',E,0)).length,0)
        yield typed(t,2,K => {
            const r=apply('assign',K),d=apply('delete',K)
            return {written:r.changed,deleted:d.changed,tail:call(edit(d.after,'push','T'),'at',-1),
                n:r.after.length,veto:r.veto}
        })
    }
    {
        const t=test('moving')
        const input=a('A','X','B')
        const move=K => edit(input,'copyWithin',0,1,filter('number',K))
        const rows=worlds(domain,({K}) => move(K))
        t.live('issue','hit',rows,r => call(r,'includes','X'),'member',true)
        t.waits('issue','index',rows,r => call(r,'indexOf','X'))
        t.check('reject','skip',rows.at(-1).result.rejects.length,1)
        t.opposite('reject','bare',failed(call(edit(input,'copyWithin',0,1,E),'includes','X')),true)
        yield typed(t,2,K => {
            const x=move(K)
            return {hit:call(x,'includes','X'),index:call(x,'indexOf','X'),skipped:x.rejects.length}
        })
    }
    {
        const t=test('boolean')
        const hit=(P,filtered) => call(a(42),'includes',filtered ? filter('int',P) : P)
        for (const filtered of [false,true]) {
            const rows=worlds({P:[0,42,E]},({P}) => hit(P,filtered))
            t.live('issue','one '+filtered,rows,r => call(a(),'concat',r).length,'type',1)
            t.check('reject','permission '+filtered,rows.at(-1).result.skip,filtered)
        }
        t.waits('issue','bare spread',worlds({P:[1,arr()]},({P}) => call(a(),'concat',P)),r => r.length,true)
        yield typed(t,42,K => {
            const x=hit(K,true)
            const reuse=key => run(a('A','B'),'splice',[key,0,'X']).veto
            return {width:call(a(),'concat',x).length,hit:value(x),reuse:reuse(x),plain:reuse(hit(K,false))}
        })
    }
    {
        const t=test('control')
        const splice=n => run(a('A','B'),'splice',[1,n,'X'])
        const rows=worlds(domain,({K}) => splice(filter('int',K)))
        t.live('issue','first',rows,r => read(r.after,0),'bounds','A')
        t.waits('issue','second',rows,r => read(r.after,1))
        t.waits('issue','direct',rows,r => nativeExport(r.result))
        t.check('reject','intact',cells(rows.at(-1).result.after),['A','B'])
        t.opposite('reject','bare',read(edit(a('A','B'),'splice',1,E,'X'),1),'X')
        t.opposite('reject','default',read(edit(a('A','B'),'splice',1,filter('int',E,0),'X'),1),'X')
        yield typed(t,2,K => {
            const r=splice(filter('int',K))
            return {first:read(r.after,0),second:read(r.after,1),direct:value(nativeExport(r.result)),
                ordinary:read(splice(K).after,1),fallback:read(splice(filter('int',K,0)).after,1)}
        })
    }
    {
        const t=test('copy-root')
        t.integration(3,"On ['A'] use K | int as the key of with and the upper cut of slice. Read the copy length, an empty slice and index 1.",
            "Hold K across all three observations. On rejection compare the root with the original Error.",
            "Repeat with the bare failure and with the int default of zero.")
        const source=a('A')
        const copies=K => {
            const control=filter('int',K)
            return {b:call(source,'with',control,'X'),c:call(source,'slice',0,control)}
        }
        const rows=worlds(domain,({K}) => copies(K))
        t.waits('issue','length',rows,r => failed(r.b) ? r.b : r.b.length)
        t.waits('issue','empty',rows,r => Boolean(query(call(r.b,'slice',0,0))))
        t.waits('issue','outside',rows,r => read(r.c,1))
        t.check('reject','root',rows.at(-1).result.b.error,E.error)
        for (const key of [E,filter('int',E,0)]) {
            const sample=t.part(key===E?'error':'default')
            sample.opposite('issue','exists',call(source,'with',key,'X').length,1)
            sample.opposite('issue','outside',read(call(source,'slice',0,key),1),undefined)
        }
        yield typed(t,2,K => {
            const {b,c}=copies(K)
            return {length:failed(b) ? value(b) : b.length,empty:value(query(call(b,'slice',0,0))),
                outside:value(read(c,1))}
        })
    }
    {
        const t=test('operator')
        const sum=(language,P) => operator(language,'+',filter('number',E),P)
        for (const language of ['script','template']) {
            const sample=t.part(language)
            const rows=worlds({P:[2,'str']},({P}) => sum(language,P))
            const has=x => display(call(a('text'),'includes',x))
            sample.waits('issue',language,rows,has)
            sample.waits('issue',language+' saved',rows,r => has(read(a(r),0)))
            sample.check('Number','mismatch',has(rows[0].result),false)
            sample.check('String','mismatch',has(rows[1].result),'<E>')
            const mixed=operator(language,'+',1,'b')
            sample.opposite('issue','success',failed(mixed) ? mixed.error.kind : mixed,
                language==='script' ? 'IncompatibleOperands' : '1b')
            sample.check('issue','text',operator(language,'~',1,'b'),'1b')
            sample.check('issue','invalid',operator(language,'+',Infinity,-Infinity).error.kind,'NaNResult')
        }
        yield typed(t,'text',K => Object.fromEntries(['script','template'].map(l =>
            [l,value(call(a('text'),'includes',read(a(sum(l,K)),0)))])))
    }
    {
        const t=test('search')
        t.integration(3,"Compare indexOf(7) on [K | string, 7] with indexOf, lastIndexOf and includes of X on [K | string, 'X'].",
            "Check disjoint, rear and existential answers before K. Release X, another string or E and check the front result.",
            "Use the failed string as a needle against [7].")
        const needle=K => filter('string',K)
        const rows=worlds({K:['Z','X',E]},({K}) => needle(K))
        t.live('issue','index',rows,r => call(a(r,7),'indexOf',7),'type',1)
        t.live('issue','includes',rows,r => call(a(r,'X'),'includes','X'),'member',true)
        t.live('issue','rear',rows,r => call(a(r,'X'),'lastIndexOf','X'),'member',1)
        t.waits('issue','front',rows,r => display(call(a(r,'X'),'indexOf','X')))
        t.check('reject','causes',call(a(rows[2].result,'X'),'indexOf','X').error,E.error)
        t.opposite('reject','disjoint needle',call(a(7),'includes',rows[2].result),false)
        yield typed(t,'X',K => {
            const x=needle(K)
            return {forward:value(call(a(x,'X'),'indexOf','X')),back:call(a(x,'X'),'lastIndexOf','X'),
                any:call(a(x,'X'),'includes','X'),other:call(a(x,7),'indexOf',7)}
        })
    }
    {
        const t=test('compile')
        for (const language of ['script','template']) for (const [name,val,bad] of [
            ['int',1,2.5],['number',-0,'0'],['string','',1]
        ]) {
            const literal={literal:true,value:val}
            const example=t.part(language,name)
            t.check('before issue',language+'.'+name,checkDefault(name,[literal]),true)
            example.opposite('before issue','dynamic',checkDefault(name,[{...literal,literal:false}]),false)
            example.opposite('before issue','invalid',checkDefault(name,[{...literal,value:bad}]),false)
            example.opposite('before issue','extra',checkDefault(name,[literal,literal]),false)
        }
        t.integration(6,'Compile both languages with each standard filter and default syntax.',
            'Reject invalid defaults before evaluating the input. No dynamic default subscription.',
            'Overridden filters are ordinary calls and do not supply a trusted contract.')
        yield typed(t,2,K => ({invalid:checkDefault('int',[{literal:false,value:K}]),
            valid:checkDefault('int',[{literal:true,value:1}]),fallback:filter('int',K,1)}))
    }
}
if (import.meta.main) for (const p of views) console.log(p,[...scalarPrograms(p)].length)
