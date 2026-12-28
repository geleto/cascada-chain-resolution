// §5.4. The control evaluator operates on native lists of distinct tickets,
// even for a hole. Mapping a point back by comparing values would miss aliases.
import assert from 'node:assert/strict'
import { call, failed, literal, run, sources, view, views, visible, specified, UNSAFE, REQUIRED,
    OPTIONAL, isDeepStrictEqual, legal, rules } from '../index.mjs'
import { E, F, W } from './helpers.mjs'
import { oracle } from '../program/index.mjs'

const alphabet = [
    ['slice',-3], ['slice',0,2], ['slice',-1], ['sliceCount',-3,2],
    ['splice',-3,1], ['toSpliced',1,1,'X'], ['reverse'], ['toReversed'],
    ['pop'], ['shift'], ['push','T'], ['unshift','H'], ['concat',['u','v']],
    ['copyWithin',1,0,2], ['fill',0,-2], ['delete',0]
]
const show = x => failed(x) ? sources(x) : x
const ticket = (label, data, present = true, loss = []) => [label, show(data), present, loss]
function compare(tickets, a, policy) {
    assert.equal(a.policy, policy)
    assert.equal(a.length, tickets.length)
    assert.deepEqual(a.cells.map(c => ticket(c.source, visible(c), c.present, sources(c.loss))), tickets)
    assert.equal(a.status, null)
    assert.equal(a.tokens.length + a.rejects.length, 0)
}
function initial(native, policy, K) {
    const a = run(view(literal(native),policy),'slice',[0,K],{ordinal:1}).result
    const all = Array.from(native, (x,i) => ticket('a.'+i,x,Object.hasOwn(native,i)))
    const tickets = failed(K) ? all.map(([,x],i) =>
        ticket('slice#1:slice-loss.'+i, [...sources(native[i]),'W'].sort(),true,['W'])) : all.slice(0,K)
    compare(tickets,a,policy)
    return { controls:{K}, result:{ tickets,a } }
}
function advance({controls,result:{tickets:before,a}}, op, ordinal) {
    const [name, ...args] = op
    const tickets = before.slice()
    const n = tickets.length
    const tag = role => name + '#' + ordinal + ':' + role + '.'
    const writes = []
    const dense = ([label,x,,loss]) => ticket(label,x,true,loss)
    let out = tickets, returned
    switch (name) {
    case 'slice': out = tickets.slice(...args); break
    case 'sliceCount': out = tickets.slice(args[0]).slice(0,args[1]); break
    case 'toSpliced': out = tickets.toSpliced(1,1,ticket(tag('insert')+0,'X')).map(dense); break
    case 'splice': {
        const offsets = Array.from(tickets.keys()).splice(...args)
        returned = tickets.splice(...args)
        writes.push('length',...offsets.map(i => 'remove:'+i))
        break
    }
    case 'reverse':
        for (let i=0; i<n; i++) {
            const j=n-1-i
            if (i!==j && (tickets[i][2] || tickets[j][2])) writes.push('slot:'+i)
        }
        if (writes.length) tickets.reverse()
        break
    case 'toReversed': out=tickets.toReversed().map(dense); break
    case 'pop': case 'shift':
        returned=tickets[name]()?.[1]
        writes.push('length')
        if (n) writes.push('remove:'+(name==='shift' ? 0 : n-1))
        break
    case 'push': case 'unshift':
        returned=tickets[name](ticket(tag('append')+0,args[0]))
        writes.push('length',tag('append')+0)
        break
    case 'concat': out=tickets.concat(args[0].map((x,i) => ticket('batch.'+i,x))); break
    case 'copyWithin':
        tickets.copyWithin(...args)
        for (let i=1; i<Math.min(n,3); i++) {
            if (before[i][2] || tickets[i][2]) writes.push('slot:'+i)
            else tickets[i]=before[i] // hole to hole prescribes no write
        }
        break
    case 'fill':
        for (const i of [...tickets.keys()].slice(-2)) {
            tickets[i]=ticket(tag('fill')+i,0)
            writes.push('slot:'+i)
        }
        break
    case 'delete':
        if (tickets[0]?.[2]) {
            tickets[0]=ticket(tag('delete')+0,undefined,false)
            writes.push('slot:0')
        }
        break
    default: throw Error(name)
    }
    const r=run(a,name,name==='concat' ? [literal(args[0],'batch')] : args,{ordinal})
    const dest=out!==tickets ? r.result : r.after
    compare(out,dest,a.policy)
    compare(before,a,a.policy)
    if (name==='splice') compare(returned,r.result,a.policy)
    else if (['push','unshift','pop','shift','delete'].includes(name)) assert.deepEqual(show(r.result),returned)
    else if (out===tickets) assert.equal(r.result,r.after)
    assert.deepEqual(r.writes,writes)
    assert.equal(r.after===a,!writes.length)
    return {controls,result:{tickets:out,a:dest,writes:r.writes,expected:writes}}
}

// Choose the progress rule separately from the native reference and the
// evaluator. A changed source may keep a value. Even two holes have labels.
let count=0, programs=0, records=0, checks=0
const totals={ [REQUIRED]:0,[OPTIONAL]:0,[UNSAFE]:0 }
function ask(rows, reference, read, proof) {
    const answers=rows.map(({result}) => reference(result))
    const unanimous=answers.every(x => isDeepStrictEqual(x,answers[0]))
    const v=specified(rows,read,proof,isDeepStrictEqual)
    assert.equal(v.timing,unanimous ? REQUIRED : UNSAFE)
    assert.equal(legal(v,true,answers[0],isDeepStrictEqual),unanimous)
    totals[v.timing]++
    checks++
}
function visit(rows, depth) {
    if (!depth) { programs++; return }
    for (const op of alphabet) {
        const next=rows.map(r => advance(r,op,5-depth))
        // Check a public projection separately from the hidden source label.
        for (const i of [0,-1]) {
            const point=r => r.tickets.at(i)
            const sameTicket=next.every(row => point(row.result)?.[0]===point(next[0].result)?.[0])
            ask(next,r => point(r)?.[1],r => show(call(r.a,'at',i)),
                sameTicket ? 'bounds' : 'use')
            ask(next,r => Boolean(point(r)?.[2]),r => call(r.a,'hasOwnAt',i),'relevance')
            ask(next,r => point(r)?.[3],r => r.a.cells.at(i) && sources(r.a.cells.at(i).loss),'role')
        }
        ask(next,r => r.tickets.length,r => r.a.length,'bounds')
        ask(next,r => r.expected,r => r.writes,'identity')
        records+=next.reduce((n,r) => n+r.result.tickets.length,0)
        count+=next.length
        visit(next,depth-1)
    }
}
// Independent §5.4 controls for lost Boolean proofs. Each vector gives
// the exact source addresses from shortest to longest before any widening.
// Vary just the payload at one *unreachable* address in the interval.
function clamped(policy) {
    const scenarios = [
        {cuts:[[-3,3],[-2]], point:0, exact:[0,0,1,1], extra:2, any:true},
        {cuts:[[-4,4],[-3,3]], point:1, exact:[1,1,2,2], extra:3},
        {cuts:[[-3,3],[0,2]], point:-1, exact:[1,1,2,2], extra:0, any:true},
        {cuts:[[-3],[0,2],[-1]], point:0, exact:[0,1,1,2], extra:3, precise:true, any:true}
    ]
    for (const {cuts,point,exact,extra,precise,any} of scenarios) {
        const first=exact[0]+1, n=first+exact.length-1
        const sizes=exact.map((_,i) => i+first)
        const labels=Array.from({length:n},(_,i) => i)
        assert.deepEqual(sizes.map(m => cuts.reduce((a,b) => a.slice(...b),labels.slice(0,m)).at(point)),exact)
        assert(!exact.includes(extra))
        for (const healthy of [true,false]) {
            const a=labels.map(i => i===extra && healthy ? i : {error:'E'})
            const timing=healthy && !precise ? OPTIONAL : REQUIRED
            const controls={K:{delivery:'held',value:first,choices:[...sizes,{error:'K'}]}}
            const commands=[['s0','slice','a',0,{control:'K'}]]
            for (const [i,args] of cuts.entries()) commands.push(['s'+(i+1),'slice','s'+i,...args])
            const source='s'+cuts.length
            commands.push(['v','at',source,point],['bad','has','v'],['all','has',source])
            if (point>=0) commands.push(['direct','has',source,point])
            const {timeline}=oracle({initial:{a},commands,controls,schedule:['K']},policy)
            for (const key of ['bad',...any ? ['all'] : [],...point>=0 ? ['direct'] : []]) {
                const v=timeline[0].values[key]
                assert.equal(v.timing,timing,JSON.stringify({cuts,point,healthy,key}))
                if (timing===OPTIONAL) assert.equal(v.clause,rules.optionalClamps)
                assert(legal(v,true,true))
                assert.equal(legal(v,false),timing===OPTIONAL)
                assert.equal(timeline.at(-1).values[key].timing,REQUIRED)
                totals[v.timing]++
                checks++
            }
        }
    }
}
for (const policy of views) clamped(policy)
assert(totals[OPTIONAL]>0)
const shared={x:1}
for (const policy of views) for (const data of [[E,,undefined,F],[shared,shared,,]]) {
    visit([0,1,2,3,4,W].map(k => initial(data,policy,k)),3)
}
assert.equal(programs,6*alphabet.length**3)
console.log({programs,transitions:count,records,checks,totals})
