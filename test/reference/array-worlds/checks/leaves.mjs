// §5.3. Each labelled occupant has independent questions. Enumerate every
// reachable nonempty subset of size <=3 in the leaf-selection subgrammar.
import assert from 'node:assert/strict'
import { Sequence, call, failed, query, read, run, sources, traversal, views, NUMBER, specified, UNSAFE,
    REQUIRED, isDeepStrictEqual } from '../index.mjs'
import { leavesAtZero } from '../grammar.mjs'
import { display } from './helpers.mjs'

const checks = {
    direct:['use',a => display(read(a,0))],
    selected:['use',a => display(call(a,'at',-1))],
    own:['field',a => call(a,'hasOwnAt',0)],
    index:['member',a => display(call(a,'indexOf',undefined))],
    rear:['member',a => display(call(a,'lastIndexOf',undefined))],
    includes:['member',a => display(call(a,'includes',undefined))],
    flat:['expansion',a => display(query(call(a,'flat',0)))],
    flatLength:['expansion',a => call(a,'flat',0).length],
    deep:['error',a => sources(query(a))],
    sparse:['field',a => call(a,'slice').cells[0].present],
    dense:['field',a => call(a,'toReversed').cells[0].present],
    flag:['role',a => display(call(a,'toReversed').cells[0].flag)],
    deleted:['identity',a => run(a,'delete',[0]).changed],
    text:['use',a => display(call(a,'toString'))],
    joined:['use',a => display(call(a,'join'))],
    refused:['role',a => Boolean(traversal(a).refused)],
    refusedBy:['role',a => sources(traversal(a).refused)],
    binding:['field',a => traversal(a).items[0]?.source.present],
    payload:['use',a => display(traversal(a).items[0]?.value)]
}
function reference(c,policy) {
    const {flag,data,present,loss}=c
    const value=flag || data
    const error=failed(value) ? value : null
    const typed=!flag && !loss && error?.domain===NUMBER
    const compare=error ? typed ? false : display(error) : value===undefined
    const directional=!present || compare===false ? -1 : compare===true ? 0 : compare
    const text=error ? display(error) : value instanceof Sequence ? '[object Object],,1'
        : value==null ? '' : String(value)
    const refused=policy==='complete' && Boolean(loss)
    const terminal=policy==='prefix' && loss
    const causes=[...new Set([...sources(error),...sources(loss)])].sort()
    return {
        direct:display(value),selected:display(value),own:present,index:directional,rear:directional,
        includes:compare,flat:present && causes.length ? '<'+causes.join('+')+'>' : null,
        flatLength:present ? 1 : 0,deep:causes,sparse:present,dense:true,flag:display(flag),
        deleted:present || Boolean(flag),text,joined:text,refused,refusedBy:refused ? sources(loss) : [],
        binding:refused || terminal ? undefined : present,
        payload:refused ? undefined : terminal ? '<'+causes.join('+')+'>' : display(value)
    }
}
function* subsets(list,index=0,current=[]) {
    if (current.length) yield current
    if (current.length===3) return
    for (let i=index; i<list.length; i++) yield* subsets(list,i+1,[...current,list[i]])
}
let sets=0,questions=0
for (const policy of views) {
    const options=[...leavesAtZero()].map((c,K) => {
        const a=new Sequence([c],{policy})
        const actual=Object.fromEntries(Object.entries(checks).map(([k,[,f]]) => [k,f(a)]))
        const expected=reference(c,policy)
        assert.deepEqual(actual,expected)
        return {controls:{K},result:actual,expected}
    })
    for (const rows of subsets(options)) {
        sets++
        for (const [q,[clause]] of Object.entries(checks)) {
            const expected=rows.map(row => row.expected[q])
            const agreed=expected.every(x => isDeepStrictEqual(x,expected[0]))
            const v=specified(rows,o => o[q],clause,isDeepStrictEqual)
            assert.equal(v.timing,agreed ? REQUIRED : UNSAFE)
            if (agreed) assert.deepEqual(v.value,expected[0])
            questions++
        }
    }
}
console.log({sets,questions})
