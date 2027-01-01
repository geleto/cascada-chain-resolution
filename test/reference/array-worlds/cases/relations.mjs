// Compare the named public routes against an independently spelled-out
// result. Equality includes exact local evidence at each selected gap.
import assert from 'node:assert/strict'
import { worlds, run, call, view, views, query, repair, edit, sources, loopLength, traversal } from '../index.mjs'
import { E, F, G, W, arr, cells, specimen } from '../checks/helpers.mjs'
import { Trial } from './book.mjs'

const shape=a => [cells(a),a.tokens.map(t => [t.gap,sources(query(arr(...t.causes))).join('+')]),
    a.cells.map(c => Boolean(c.flag)),a.policy]
const want=(policy,data,support) => [data,support,data.map(() => false),policy]
export function* relations(policy) {
    const source=specimen()
    const u=view(source.u,policy), x=view(source.x,policy)
    const a=(...xs) => view(arr(...xs),policy)
    const test=(key,i) => new Trial('rel-gaps-'+key+'-'+i,policy)
    const ef=[[0,'E'],[1,'F']]
    for (const i of [0,1]) {
        {
            const t=test('rearMiss',i)
            const search=v => i===0 ? call(x,'includes',v,-1) : call(call(x,'slice',-1),'includes',v)
            t.check('issue','miss',search('Z').error,F.error,'member')
            t.opposite('issue','hit',search('X'),true)
            yield t
        }
        {
            const t=test('frontMiss',i)
            const search=v => i===0 ? call(x,'lastIndexOf',v,0) : call(call(x,'slice',0,1),'lastIndexOf',v)
            t.check('issue','miss',search('Z').error,E.error,'member')
            t.opposite('issue','all',sources(call(x,'lastIndexOf','Z')),['E','F'])
            yield t
        }
        {
            const t=test('safeReplace',i)
            const src=call(u,'concat',a('A','X'))
            const out=i===0 ? call(src,'with',1,'V') : call(src,'toSpliced',1,1,'V')
            t.check('issue','shape',shape(out),want(policy,['A','V'],[[0,'E']]),'bounds')
            t.opposite('issue','front',query(call(src,'toSpliced',0,1,'V')),null)
            yield t
        }
        {
            const t=test('denseGaps',i)
            const once=call(x,'toReversed')
            t.check('issue','shape',shape(i===0 ? call(x,'toSpliced',0,0) : call(once,'toReversed')),
                want(policy,['X'],ef),'bounds')
            t.opposite('issue','once',shape(once),want(policy,['X'],[[0,'F'],[1,'E']]))
            yield t
        }
        {
            const t=test('suffixGap',i)
            const rows=worlds({K:[a(),a('A'),a('A','B')]},({K}) => i===0 ?
                call(call(K,'concat',x),'slice',K.length) : call(x,'slice',0))
            t.live('length','shape',rows,shape,'bounds',want(policy,['X'],ef))
            const interruption=call(a('A'),'concat',view(source.w,policy))
            t.opposite('length','interruption',sources(query(call(call(interruption,'concat',x),'slice',1))),
                ['E','F','G'])
            yield t
        }
        for (const [j,part] of [x,u].entries()) {
            const t=test('retain'+j,i)
            const out=i===0 ? call(a(),'concat',part) : call(a(part),'flat',1)
            const later=edit(part,'push','T')
            t.check('settled','retained',shape(out),want(policy,j ? [] : ['X'],j ? [[0,'E']] : ef))
            t.check('settled','current',later.length,part.length+1)
            t.opposite('settled','depth zero',call(a(part),'flat',0).tokens.length,0)
            yield t
        }
    }
    for (const [start,count,selected,data,kept] of [
        [0,0,[],[],['E','F']],[0,1,[[0,'E']],['X'],['F']],[0,2,ef,['X'],[]],
        [1,1,[[0,'F']],[],['E']],[-1,1,[[1,'F']],['X'],['E']],
        [-2,1,[[0,'E']],['X'],['F']],[-1,2,[[1,'F']],['X'],['E']]
    ]) {
        for (let i=0; i<(start<0 ? 2 : 3); i++) {
            const t=test('remove'+start+'_'+count,i)
            const batch=run(x,'splice',[start,count])
            const result=[batch.result,call(x,'sliceCount',start,count),call(x,'slice',start,start+count)][i]
            t.check('issue','selected',shape(result),want(policy,data,selected),'bounds')
            t.opposite('issue','other owner',sources(query(batch.after)),kept)
            assert(batch.changed)
            yield t
        }
    }
    for (const start of [0,1,-1]) {
        for (let i=0; i<(start<0 ? 2 : 3); i++) {
            const t=test('zero'+start,i)
            const result=[call(u,'splice',start,1),call(u,'sliceCount',start,1),call(u,'slice',start,start+1)][i]
            t.check('issue','empty',shape(result),want(policy,[],start===1 ? [] : [[0,'E']]),'bounds')
            t.opposite('issue','no count',query(call(u,'sliceCount',start,0)),null)
            yield t
        }
    }
    const t=new Trial('rel-with-exclusion',policy)
    const leading=call(u,'concat',a('X'))
    const trailing=call(a('X'),'concat',u)
    for (const [method,args] of [['with',[0,'V']],['toSpliced',[0,1,'V']]]) {
        const updated=call(leading,method,...args)
        t.check('issue',method,cells(updated),['V'])
        t.check('issue',method+'.keeps',Boolean(query(updated)),method==='with')
        t.check('issue',method+'.refuses',Boolean(traversal(view(updated,'complete')).refused),method==='with')
        t.opposite('issue',method+'.tail',query(call(trailing,method,...args)).error,E.error)
    }
    yield t
}

export function* evidencePrograms(policy) {
    const a=(...xs) => view(arr(...xs),policy)
    const {u}=specimen()
    {
        const t=new Trial('local-causes',policy)
        for (const shared of [false,true]) {
            const sample=t.part(shared?'shared':'distinct')
            const f=shared ? F : W
            let out=a()
            for (const [i,e,c] of [[1,E,F],[2,G,f]]) {
                out=edit(out,'unshift','X')
                out=edit(out,'splice',e,0,'lost')
                out=edit(out,'splice',i,c)
            }
            const list=traversal(view(out,'ordered'))
            const marks=list.items.filter(i => !i.cell)
            sample.check('issue','terminal',sources(marks[0].value),shared ? ['E','F','G'] : ['E','F','G','W'])
            sample.check('issue','reports',marks.length,1)
            sample.check('clip','local',sources(query(call(out,'slice',0,2))),['E','G'])
            sample.opposite('whole','full',sources(query(call(out,'slice'))),shared ? ['E','F','G'] : ['E','F','G','W'])
        }
        t.integration(2,'Build 1024 and 2048 remote local counts with shared and distinct causes.',
            'Separate counting, indexed delivery, terminal delivery and forcing the full diagnostic. Check excluded-evidence release again in phase 5.',
            'Retain the earlier capture through clipping and then release it.')
        yield t
    }
    {
        const t=new Trial('patterned',policy)
        const one=call(u,'concat',arr('X')), zero=arr('X')
        for (const [other,count] of [[[0,1,3],5],[[0,2,3],5],[[],4]]) {
            const sample=t.part('columns',other.join(',')||'none')
            let out=a('X','X','X','X')
            for (const bits of [other.length ? [0,1,3] : [],other]) {
                const mask=arr(...[0,1,2,3].map(i => bits.includes(i) ? one : zero))
                out=call(out,'concat',mask)
                out=edit(out,'copyWithin',0,4,8)
                out=call(call(out,'slice',0,4),'flat',1)
            }
            const ordered=view(out,'ordered')
            sample.check('issue','count',loopLength(ordered),count,'count')
            sample.check('repair','stored',repair(out).length,count)
            const full=repair(out,4)
            sample.opposite('capacity','retained',loopLength(view(full,'ordered')),count)
            sample.opposite('capacity','identity',full===out,true)
            sample.opposite('trim','uncharged',query(edit(full,'resize',0)),null)
            sample.check('one free','all stored',repair(out,5).tokens.length,0)
        }
        t.integration(2,'Build bit columns and paired masks at d=26, irregular overlaps at d=14,18,22,26,30 with seed 23.',
            'Measure counts, supports and repair separately before choosing storage. Repeat with incremental providers in phase 5.',
            'Run the same columns twice and compare one changed column at a time.')
        yield t
    }
}
if (import.meta.main) for (const p of views) console.log(p,[...relations(p),...evidencePrograms(p)].length)
