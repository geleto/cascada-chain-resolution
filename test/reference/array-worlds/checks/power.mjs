// Public witnesses, independent of how each error is injected. Each entry
// contains probe(witness), expected, opposing answer, predicted wrong answer.
import assert from 'node:assert/strict'
import { call, run, read, edit, view, query, repair, Cursor, effects, traversal, version, occurrence, failed,
    literal, hostCall, command, filter, combine, asUse, NUMBER, ANY, facts, agrees, bad, checkDefault,
    operator, scalar, sources, loopLength, Proofs } from '../index.mjs'
import { E, F, G, arr, gaps, display, sequence, cells } from './helpers.mjs'

const u=version(arr(),{tokens:occurrence('u',E,0)})
const x=version(arr('X'),{tokens:[...occurrence('u',E,0),...occurrence('v',F,1)]})
const split=version(arr('A','B'),{tokens:occurrence('s',E,0,1,2)})
const mixed=version(arr('X'),{tokens:[{id:'m',gap:0,causes:[E,F]}]})
const t=filter('int',E)
const s=filter('int',F)
const blocked=asUse(E,NUMBER,false)
const label=a => sources(query(a)).join('+')
const reason=x => x?.error?.kind || 'success'
const admission=a => Boolean(traversal(view(a,'complete')).refused)
function insertion(held) {
    return (held ? [0,1] : [1]).map(K => edit(arr('A'),'splice',K,0,'X'))
}
function turn(a) {
    return effects(traversal(a)).bodies.map(display)
}
function flag(k) {
    const a=arr(1)
    return run(a,'splice',[k,0,'X'])
}
export const probes={
    'gap-tie':[bad => label(call(bad ? x : arr('X'),'slice',0,1)),'E','','F'],
    'zero-tie':[bad => gaps(edit(u,'splice',bad ? 1 : 0,0,'X')),[0],[1],[1]],
    'lost-empty':[bad => label(call(bad ? u : x,'slice')),'E','E+F',''],
    'contract-resize':[bad => label(edit(x,'resize',bad ? 1 : 2)),'E','E+F','E+F'],
    'suppress-resize':[bad => run(arr(1),'resize',[bad ? 1 : 2]).changed,true,true,false],
    'compression':[bad => cells(edit(arr('A','B'),'splice',0,F,...bad ? ['M'] : [])),['M','<F>'],['<F>'],['<F>','B']],
    'transfer-failure':[bad => label(edit(bad ? u : arr(),'splice',0,F)),'E+F','',''],
    'lost-local':[bad => label(edit(bad ? mixed : x,'sort')),'E+F','E+F','E'],
    'sort-end':[bad => gaps(edit(bad ? x : arr('A'),'sort')),[0,0,1,1],[],[0,0]],
    'filtered-gap':[bad => label(call(bad ? u : x,'slice',G)),'E+G','E+F+G',''],
    'duplicate-splice':[bad => label(edit(x,'splice',0,bad ? 1 : 0)),'F','E+F','E+F'],
    'lost-marker':[bad => admission(edit(arr('A','B'),'splice',E,bad ? 1 : 0)),true,false,false],
    'duplicate-survivor':[bad => cells(edit(arr('A','B'),'splice',bad ? E : 0,0,9)),['A','B'],[9,'A','B'],['A','B','A']],
    'stored-role':[bad => admission(repair(bad ? u : arr(E))),false,false,true],
    'repair-prepend':[bad => cells(repair(bad ? x : u)),['X','<E+F>'],['<E>'],['<E+F>','X']],
    'per-token-count':[bad => loopLength(bad ? split : u),3,1,5],
    'require-gap':[bad => traversal(bad ? edit(arr(),'assign','length',0) : arr(E)).items[0].loop.structuralError,true,false,false],
    'first-cause-only':[bad => sequence(bad ? x : u),['X','<E+F>'],['<E>'],['X','<E>']],
    'overwrite-cause':[bad => label(edit(arr(bad ? F : 0),'fill',1,E)),'E+F','E','E'],
    'lost-policy':[bad => call(view(arr(),bad ? 'prefix' : 'ordered'),'slice').policy,'prefix','ordered','ordered'],
    'gate-payload':[bad => admission(arr(bad ? E : 1)),false,false,true],
    'skip-hole':[bad => traversal(bad ? literal([,]) : arr(undefined)).items.length,1,1,0],
    'presence':[bad => traversal(bad ? arr(undefined) : literal([,])).items[0].source.present,true,false,false],
    'early-exit':[bad => effects(traversal(arr(1,2)),{breakAt:bad ? 0 : 1}).bodies,[1],[1,2],[1,2]],
    'arrival-order':[bad => turn(bad ? arr(1,2) : arr(1)),[1,2],[1],[2,1]],
    'jump':[bad => new Cursor([arr(1,2,3)]).grant(bad ? 2 : 0,3).offers()[0][0].loop.index0,2,0,0],
    'widen':[bad => {
        const c=new Cursor([arr(1,2,3)]).grant(0,1)
        if (bad) c.request()
        return c.grant(0,3).offers()[0][0].loop.index0
    },1,0,0],
    'serialize':[bad => {
        const arrays=[0,1].map(k => view(edit(arr('A'),'splice',k,0,'X'),bad ? 'complete' : 'ordered'))
        return new Cursor(arrays).offers().length
    },2,2,1],
    'first-view':[bad => {
        const a=view(arr('A','B'),'prefix')
        const rows=(bad ? [t,0] : [0,t]).map(k => call(a,'slice',k))
        const cursor=new Cursor(rows)
        cursor.request()
        cursor.refine(i => rows[i].policy==='prefix')
        return cursor.offers().length
    },1,1,2],
    'offer-rank':[bad => new Cursor(insertion(bad)).grant(0,1).offers().length,0,1,1],
    'terminal-role':[bad => {
        const input=bad ? edit(arr(),'assign',0,1) : u
        return traversal(input).items[0].source.errorPosition ?? 'absent'
    },'absent',0,0],
    'gap-rank':[bad => traversal(bad ? x : call(arr('X'),'concat',u)).items[1].source.errorPosition,0,1,1],
    'earlier-write':[bad => {
        const old = edit(arr('A','B'),'assign',0,'C')
        const rows = (bad ? [0,1] : [1]).map(k => edit(old,'assign',k,1))
        return Boolean(new Cursor(rows).grant(0,1).request())
    },true,true,false],
    'original-slots-only':[bad => {
        const a=arr(...'ABCDEFG')
        const cursor=new Cursor([0,bad ? 2 : 0].map(i => call(a,'slice',i,i+5)))
        for (const letter of 'CDE') cursor.request(offers => offers.find(xs => xs.every(x => x.value===letter)))
        return cursor.offers().length
    },2,2,0],
    'count-as-occurrence':[bad => {
        const cursor=new Cursor(insertion(bad)).grant(0,2)
        return cursor.offers().filter(xs => xs.every(x => x.value===xs[0].value)).length
    },2,2,0],
    'observation-path':[bad => command(arr(arr(1)),[2],bad ? 'at' : 'push',[0]).changed,false,true,true],
    'lost-suffix':[bad => cells(call(arr(),'concat',1,...bad ? [2] : [])),[1,2],[1],[1]],
    'invent-position':[bad => gaps(call(bad ? arr(1) : arr(),'concat',u)),[1],[0],[0]],
    'flat-veto':[bad => run(bad ? u : arr(arr(1)),'flat',[t]).veto,false,true,true],
    'flat-hole':[bad => call(bad ? literal([,]) : arr(1),'flat',0).length,0,1,1],
    'suppress-gap':[bad => label(call(arr(),'concat',bad ? u : arr(E))),'E','E',''],
    'early-host':[bad => hostCall(bad ? edit(arr(),'assign',0,1) : arr()).actions.length,0,1,1],
    'restored-slot':[bad => display(read(edit(arr(1),'assign',bad ? E : 0,7),0)),'<E>',7,1],
    'lost-rejection':[bad => edit(arr(1),'assign',bad ? 1 : 0,7).rejects.length,1,0,0],
    'poison-on-name':[bad => failed(read(edit(arr(1),'assign',bad ? 'push' : 0,7),0)),false,false,true],
    'drop-failed-name':[bad => Boolean(query(edit(arr(),'delete',bad ? E : t))),true,false,false],
    'ignore-read-only-delete':[bad => Boolean(query(edit(arr(),'delete',bad ? 'push' : 'prefix'))),true,false,false],
    'insert-on-miss':[bad => edit(arr(1),'assign',bad ? 1 : 0,7).length,1,1,2],
    'assignment-gate':[bad => Boolean(edit(arr(1),'assign',bad ? 1 : 0,7).status),false,false,true],
    'ignore-hole':[bad => call(bad ? arr(undefined) : literal([,]),'hasOwnAt',0),true,false,false],
    'ignore-veto':[bad => run(arr(1,2),'splice',[t,bad ? F : s,'M']).veto,true,true,false],
    'any-permission':[bad => combine([blocked,bad ? s : F]).skip,false,false,true],
    'first-permission':[bad => combine([t,bad ? F : s]).skip,false,true,true],
    'by-leaf':[bad => combine([t,bad ? blocked : F]).skip,false,false,true],
    'lost-use':[bad => flag(bad ? filter('int',E) : E).veto,true,false,false],
    'first-child':[bad => flag(arr(t,bad ? F : s)).veto,false,true,true],
    'tag-agreement':[bad => agrees(t,bad ? blocked : t),false,true,true],
    'healthy-only':[bad => agrees(t,bad ? filter('int',E) : blocked),true,false,false],
    'wrong-origin':[independent => {
        const cause=new Error('same')
        const left=bad('input','ChainValueFailed',cause)
        const right=independent ? bad('input','ChainValueFailed',cause) : left
        return agrees(filter('int',left),filter('int',combine([left,right])))
    },false,true,true],
    'uncertain-scalar':[bad => facts([t,bad ? filter('string',E) : s]).scalar,true,true,false],
    'all-scalar':[bad => scalar(bad ? asUse(t,ANY) : t),false,true,true],
    'drop-ordinary':[bad => admission(call(arr(),'concat',bad ? blocked : t)),false,false,true],
    'compatible':[bad => display(call(arr(blocked),'includes',bad ? 1 : 'x')),'<E>',false,false],
    'premature-default':[bad => checkDefault('int',[{literal:!bad,value:0}]),false,true,true],
    'total-operator':[bad => reason(operator('script','+',Infinity,bad ? -Infinity : 1)),'NaNResult','success','success'],
    'host-blocker':[bad => {
        const host={id:1}
        const r=command(host,[],'host',[bad ? t : 1])
        return command(r.after,[],'host',[0]).actions.length
    },0,1,1],
    'whole-veto':[bad => failed(call(flag(bad ? t : 0).after,'push',1)),false,false,true],
    'noop-write':[bad => run(arr(1),'fill',[0,0,bad ? 0 : 1]).changed,false,true,true],
    'suppress-splice':[bad => run(arr(1),'splice',[0,bad ? 0 : 1]).changed,true,true,false],
    'false-copy':[bad => failed(call(arr(1),'with',bad ? t : 0,7)),true,false,false],
    'partial-insertion':[bad => cells(edit(arr(1),'splice',0,t,...bad ? ['M'] : [])),[1],[1],['M','<E>']],
    'swapped-search':[bad => display(call(call(u,'concat',arr(1)),'includes',9,bad ? -1 : 0)),false,'<E>','<E>'],
    'discharged-needle':[bad => display(call(x,'includes',bad ? G : 'A',F)),'<F>','<F>','<F+G>'],
    'overflow-eager':[bad => facts([1,2],bad).scalar,true,true,false],
    'drop-prior-veto':[bad => {
        const a = bad ? edit(arr(3),'assign',2,9) : arr(3)
        const r = run(a,'splice',[t,1])
        return [display(r.result),label(r.after)]
    },['<E>','E+assign'],['<E>','E'],['<E>','E']],
    'resurrect-repaired':[bad => loopLength(call(bad ? repair(u) : arr(E),'slice')),1,1,2],
    'wait-for-count':[bad => {
        const trace=new Proofs({K:[0,1,E]},1)
        const root=trace.produce('splice',({K}) => (bad ? 2 : 1)+Number(K!==1),[],({K}) => K===E ? [E] : [])
        return root.proof
    },'issue',null,null]
}
if (import.meta.main) {
    for (const [id,[read,expected,opposite]] of Object.entries(probes)) {
        assert.deepEqual(read(true),expected,'baseline '+id)
        assert.deepEqual(read(false),opposite,'opposite '+id)
    }
    console.log({baseline:Object.keys(probes).length})
}
