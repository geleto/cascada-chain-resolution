// Temporal and cross-call faults: verify a proposed answer, missing effect
// or premature binding at its actual checkpoint, with an opposing trace.
import assert from 'node:assert/strict'
import { ANY, NUMBER, UNSAFE, REQUIRED, Cursor, Proofs, asUse, call, edit, effects, failed, filter,
    isDeepStrictEqual, legal, literal, loopLength, operator, query, read, repair, run, sources, traversal,
    specified, view, worlds } from '../index.mjs'
import { E, F, arr, cells, display, specimen } from './helpers.mjs'

const killed=[]
function deadline(label,rows,observation,proof,expected,bad) {
    const v=specified(rows,observation,proof,isDeepStrictEqual)
    const delay=bad===undefined
    assert.equal(v.timing,expected===wait ? UNSAFE : REQUIRED,label)
    assert.equal(legal(v,!delay,bad,isDeepStrictEqual),false,label)
    assert(legal(v,expected!==wait,expected,isDeepStrictEqual),label)
    if (expected===wait) assert(v.pair)
    killed.push(label)
}
const wait=Symbol('wait')
const settled=value => [{controls:{},result:value}]
const {u,v,x,marked,rejected,split}=specimen()
const typed=filter('int',E)
const ordinary=asUse(E,NUMBER,false)
const either=worlds({K:[typed,ordinary]},({K}) => K)
const both=worlds({K:[typed,filter('string',E)]},({K}) => K)
const mixed=worlds({K:[typed,F]},({K}) => run(arr(1,2),'splice',[typed,K,'X']))
deadline('permission by Error',either,a => a.skip,'type',wait,true)
deadline('wait permission for exact',either,a => a.error,'error',E.error)
deadline('wait permission for exclusion',either,a => call(arr('s'),'includes',a),'type',false)
deadline('wait for exact type',both,a => call(arr(),'concat',a).length,'type',1)
deadline('assume permission grants scalar',settled(asUse(typed,ANY)),a =>
    Boolean(traversal(view(call(arr(),'concat',a),'complete')).refused),'expansion',true,false)
deadline('ignore compatible comparison',both,a => display(call(arr('s'),'includes',a)),'type',wait,false)
deadline('wait for all causes',mixed,a => a.veto,'type',true)
deadline('rejection proves future permission',mixed,a => a.result.skip,'type',wait,true)
deadline('partial veto writes length',mixed,a => a.writes,'identity',['rejection'],['length','rejection'])
deadline('retract exact after permission',mixed,a => sources(a.result),'error',wait,['E'])
deadline('lose use at settlement',settled(typed),a => read(call(arr(a),'slice'),0).skip,'use',true,false)
deadline('skip hides later validation',settled(0),a => failed(operator('script','+',Infinity,-Infinity)),'type',true,false)
const discarded=worlds({P:[0,E]},({P}) => edit(arr('A'),'assign',1,P))
deadline('gate an issued bounded write',discarded,a => call(edit(a,'push','T'),'at',-1),'bounds','T')
const hole=worlds({K:[0,1,E]},({K}) => {
    const g=edit(call(arr(1),'slice',0,K),'fill',undefined)
    return call(call(g,'concat',literal([,])),'slice',0,1)
})
deadline('wait for mixed presence',hole,a => display(read(a,0)),'use',undefined)
deadline('publish mixed presence',hole,a => call(a,'hasOwnAt',0),'field',wait,false)
deadline('assign validates view',settled(view(marked,'complete')),a => failed(read(arr(a),0)),'role',false,true)
deadline('prefix terminal as repair',settled(view(marked,'prefix')),a => cells(repair(a)),
    'role',['A','<E>','B'],['A','<E>'])
deadline('run operand traversal',settled(view(marked,'prefix')),a => cells(call(arr(),'concat',a)),
    'expansion',['A','<E>','B'],['A','<E>'])
deadline('refuse for a member',settled(view(arr(E),'complete')),a => effects(traversal(a)).bodies.map(display),
    'role',['<E>'],[])
deadline('drop equal-count loss',settled(marked),a => Boolean(traversal(view(a,'complete')).refused),'role',true,false)
deadline('arithmetic on metadata poison',settled(view(marked,'complete')),a => display(loopLength(a)),'count','<E>',0)
deadline('premature clipping',settled(x),a => loopLength(a),'count',3,1)
deadline('fill split',settled(edit(split,'splice',1,0,'X')),a => Boolean(query(call(a,'slice',1,2))),'role',false,true)
const local=edit(split,'splice',2,F)
deadline('leak to untouched fragment',settled(local),a => sources(query(call(a,'slice',0,1))),'error',['E'],['E','F'])
deadline('leak to older owner',settled(split),a => sources(query(a)),'error',['E'],['E','F'])
deadline('later overlap grouping',settled(edit(edit(split,'unshift','H'),'splice',F,0,9)),a => loopLength(a),'count',5,4)
deadline('implicit cut',settled(edit(x,'pop')),a => sources(query(a)),'role',['E','F'],['E'])
deadline('diagnostic chooses binding',settled(x),a => display(new Cursor([a]).offers()[0][0].value),'credit','<E>','<F>')
deadline('terminal proves structural role',settled(rejected),a => traversal(a).items.at(-1).source.errorPosition,
    'field',undefined,1)
const refuses=worlds({K:[F,E]},({K}) => view(call(arr(1),'concat',K),'complete'))
deadline('defer certain refusal effects',refuses,a => effects(traversal(a)).targets.length,'role',1)
deadline('run else on refusal',refuses,a => effects(traversal(a)).otherwise,'role',false,true)
deadline('settle refusal too soon',refuses,a => sources(traversal(a).refused),'error',wait,['F'])
const bindings=worlds({I:[0,1]},({I}) => edit(arr('A'),'splice',I,0,'X'))
for (const name of ['assign','delete']) {
    const owners=bindings.map(r => edit(r.result,name,2,1))
    const cursor=new Cursor(owners)
    cursor.grant(0,2)
    const offers=cursor.offers()
    const first=offers.find(o => o[0].value==='A')
    assert(first && offers.some(o => o[0].value==='X'))
    assert.throws(() => cursor.request(() => []),/illegal order or credit/)
    cursor.request(options => options.find(o => o[0].value==='A'))
    const second=cursor.request()
    assert([...second.byWorld.values()].every(item => item.value==='X'))
    assert(!cursor.offers().length)
    killed.push('strand survivor '+name,'double binding '+name)
    const edited=bindings.map(r => edit(r.result,name,0,1))
    const changed=new Cursor(edited).grant(0,1).request()
    const delivered=[...changed.byWorld.values()]
    assert(delivered.every(i => i.value===(name==='assign' ? 1 : undefined)))
    killed.push('expose replaced occupant '+name)
}
const before=arr('A','B','C')
const saved=traversal(before).items[1]
const current=edit(edit(before,'shift'),'assign',saved.source.index0,'X')
deadline('follow a moved element',settled(current),cells,'held',['B','X'],['X','C'])
const pending=new Proofs({K:[0,1]},1)
const producer=pending.produce('part',({K}) => K+1)
const answer=pending.observe('footer',() => 'T','capacity')
assert(!legal(answer,false))
pending.refine('proof',{K:1})
assert(producer.error)
assert.equal(pending.observe('footer',() => producer.error,'capacity'),answer)
killed.push('possible capacity blocks earlier answer','retract committed footer')
console.log({wrongProposals:killed.length})
