// The motivating cases are written here without consulting a recorded
// trace or the proposed timetable. They also check the public adapter.
import assert from 'node:assert/strict'
import { edit, run, read, query, view, views, loopLength, nativeExport, worlds, repair, REQUIRED, UNSAFE, forRuntime
} from '../index.mjs'
import { E, F, arr, cells, expectErrors, atOnce, uncertain } from './helpers.mjs'
import { oracle } from '../program/index.mjs'

export function publicChecks() {
    for (const policy of views) {
        const a=view(arr(1,2),policy)
        const rows=worlds({K:[0,1,2,3,E],P:[0,1,E,F]},({K,P}) => {
            const first=run(a,'splice',[0,K])
            const next=run(first.after,'splice',[99,P])
            return {first,next}
        })
        atOnce(rows,r => nativeExport(r.next.result),'relevance',[])
        atOnce(rows,r => r.next.writes,'identity',['length'])
        atOnce(rows,r => r.next.changed,'identity',true)
        atOnce(rows,r => read(r.next.after,2),'bounds',undefined)
        uncertain(rows,r => r.next.after.length)
        for (const [k,length] of [[0,2],[1,1],[2,0],[3,0],[E,1]]) {
            const live=rows.filter(r => r.controls.K===k)
            atOnce(live,r => r.next.after.length,'bounds',length)
            if (k===E) {
                atOnce(live,r => cells(r.next.after),'copy',['<E>'])
                for (const {result:{first,next}} of live) {
                    expectErrors(first.result,E)
                    expectErrors(query(next.after),E)
                    expectErrors(query(first.after),E)
                    assert.equal(repair(next.after),next.after)
                }
            }
        }
        // A failed *start* with fixed count one cannot remove both.
        const ordinary=edit(a,'splice',E,1)
        assert.deepEqual(cells(ordinary),['<E>','<E>'])
        assert.equal(loopLength(view(ordinary,'ordered')),2)
        assert.equal(loopLength(view(rows.at(-1).result.next.after,'ordered')),1)
        assert.deepEqual(nativeExport(a),[1,2])
    }
    for (const [delivery,value] of [['sync',1],['sync-reject',{error:'E'}]]) {
        const trace=oracle({initial:{a:['A']},controls:{K:{delivery,value}},schedule:[],
            commands:[['old','read','a',0],['edit','set','a',0,{control:'K'}],['current','read','a',0]]},
            'ordered','move')
        const [inside,issue]=trace.timeline
        assert.equal(inside.when,'callback.K.1')
        assert(!Object.hasOwn(inside.values,'sync.K'))
        assert.deepEqual(inside.values['move.a'].value,{$:'undefined'})
        assert.equal(inside.values.old.value,'A')
        assert(!inside.values.edit && !inside.values.current)
        assert.equal(issue.when,'issue')
        assert.equal(issue.effects.edit.identity.value,true)
        assert.equal(issue.values.current.timing,REQUIRED)
        assert.equal(issue.values.current.value.error ?? issue.values.current.value,value.error ?? value)
    }
    for (const policy of views) {
        const trace=oracle({initial:{a:[{n:1}]},controls:{},schedule:[],commands:[
            ['old','capture','a'],['read','foo','a'],['clean','poisoned','a',0],
            ['attempt','scoped','a',1,[0],'absent'],['flag','poisoned','a',0],
            ['fix','repair','a',0],['restored','read','a',0,'n'],
            ['same','same','a',{from:'old',path:[]}],['oldStatus','poisoned','old',0]
        ]},policy,'direct')
        const {values,effects}=trace.timeline[0]
        for (const source of ['read','attempt']) assert.deepEqual(values[source].value,{kind:'MissingFunction',source})
        assert.equal(values.clean.value,false)
        assert.equal(values.flag.value,true)
        assert.equal(values.restored.value,1)
        assert.equal(values.oldStatus.value,false)
        assert.equal(values.same.value,false)
        assert.equal(effects.attempt.identity.value,true)
        assert.equal(effects.fix.identity.value,true)
    }
    const empty={controls:{K:{delivery:'held',value:1}},schedule:['K']}
    const keys=oracle({...empty,initial:{a:[7]},commands:[
        ['b','slice','a',0,{control:'K'}],['j','concat','b',[{error:'E'}]],
        ['last','at','j',-1],['computed','lengthKey','j'],['bad','has','computed']
    ]})
    assert.equal(keys.timeline[0].values.last.value.error,'E')
    assert(keys.timeline[0].values.bad.pair)
    assert.equal(keys.timeline.at(-1).values.bad.value,true)
    const group=oracle({...empty,initial:{a:[{$:'hole'},[1,{$:'hole'},2],3]},commands:[
        ['f','flat','a',{control:'K'}],['r','open','f'],['pull','pull','r',4]
    ]})
    // Both the fixed first slot and the moving 3 can bind, in either
    // order. They wait for different fields until depth 1 is selected.
    const orders=new Set()
    for (const list of group.readers.r) {
        const stages=new Map(list), drained=stages.get('drained')
        const fixed=drained['r.0.index'].value===0 ? 'r.0' : 'r.1'
        const moving=fixed==='r.0' ? 'r.1' : 'r.0'
        orders.add(fixed)
        for (const key of [fixed,moving]) assert.equal(forRuntime(drained[key]).value,'bound')
        assert.equal(forRuntime(drained[fixed+'.index']).value,0)
        assert(drained[fixed+'.value'].pair)
        assert.equal(forRuntime(drained[moving+'.value']).value,3)
        assert(drained[moving+'.index'].pair)
        assert.equal(drained['r.2'].timing,UNSAFE)
        assert.equal(stages.get('K')[moving+'.index'].value,2)
        assert.deepEqual(stages.get('order')['r.logical'].value,[1,2,3])
    }
    assert.deepEqual(orders,new Set(['r.0','r.1']))
    for (const policy of views) for (const value of [[],['K'],{error:'E'}]) {
        const trace=oracle({initial:{a:['A']},controls:{K:{delivery:'held',value}},schedule:['K'],
            commands:[['b','concat','a',{control:'K'}],['old','capture','b'],
                ['r','reverse!','b'],['rr','reverse!','b'],['first','at','rr',0],
                ['same','same','b',{from:'old',path:[]}],['early','includes','b','A']]},policy)
        const {values,effects}=trace.timeline[0]
        for (const key of ['r','rr']) {
            assert.equal(values[key].timing,REQUIRED,'the published receiver is available')
            assert.equal(values[key].value.$,'managed')
            assert.equal(effects[key].identity.timing,UNSAFE)
            assert.equal(effects[key].writes.timing,UNSAFE)
            assert.equal(effects[key].owner.timing,UNSAFE)
        }
        assert.equal(values.first.value,'A')
        assert.equal(values.early.value,true)
        assert.equal(values.same.timing,UNSAFE)
        const last=trace.timeline.at(-1)
        assert.equal(last.values.same.value,value.length===0)
        assert.equal(last.effects.rr.identity.value,value.length!==0)
    }
    for (const [budget,value] of [[2,0],[2,1],[1,0]]) {
        const trace=oracle({initial:{a:['H']},controls:{K:{delivery:'held',value}},schedule:['K'],
            commands:[['begin','entry','a',budget,'reserved',{control:'K'}],['old','capture','a'],
                ['r','open','old'],['two','pull','r',3],['tail','push!','a','later'],
                ['n','read','old','length'],['deep','has','old'],['final','export','old']]},'complete')
        const {values}=trace.timeline[0]
        assert.equal(values.begin.timing,UNSAFE)
        assert.equal(values.deep.timing,budget===2 ? UNSAFE : REQUIRED)
        assert.equal(values.n.timing,budget===2 ? UNSAFE : REQUIRED)
        for (const history of trace.readers.r) {
            const delivered=history.find(([when]) => when==='drained')[1]
            assert.equal(delivered['r.0'].value,'bound')
            assert.equal(delivered['r.1'].value,'bound')
            assert.equal(delivered['r.2'].timing,budget===2 ? UNSAFE : REQUIRED)
        }
        assert.deepEqual(trace.timeline.at(-1).values.final.value,value ? ['H','reserved','second'] : ['H','reserved'])
    }
    return {views:views.length,counts:60,computed:true,scalar:true,receiver:9,open:3,callbacks:2,scoped:3}
}
if (import.meta.main) console.log(publicChecks())
