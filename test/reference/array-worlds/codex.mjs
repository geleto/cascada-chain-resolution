// Public questions in the three Codex experiments. Construct all answers
// before the adapter opens the receipts. No frozen labels are oracle inputs.
import assert from 'node:assert/strict'
import { Sequence, call, edit, view, read, bad, literal, run, query, sources, failed, worlds, restrict,
    specified, REQUIRED, UNSAFE, isDeepStrictEqual, nativeExport, cell, hole, marker, visible, methods,
    mutators, axis, loopLength } from './index.mjs'

const modes=['complete','prefix','ordered']
const member=bad('member'), operand=bad('operand'), other=bad('other'), start=bad('start')
const ordinary = (...args) => literal(args)
const none=ordinary()
const exact=a => {
    const e=query(a)
    return e ? sources(e).join('+') : null
}
const obstructed=a => Boolean(query(a))
function answer(rows,f,proof) {
    const v=specified(rows,f,proof,isDeepStrictEqual)
    return v.timing===UNSAFE ? 'pending' : v.value
}
const expect = (controls,name) => controls[name]
const fitting=[none,ordinary(91,92),operand,ordinary(member),ordinary(undefined),literal(Array(3))]

// The routes are relative to the selected edge, including both the direct
// result of a command and the independently retained receiver.
function routes(back) {
    const at=i => back ? -1-i : i
    const cut=(i,j) => back ? [-j,i ? -i : undefined] : [i,j]
    const point=i => ['at',[at(i)]]
    const edge=point(0)
    const opposite=['at',[back ? 0 : -1]]
    const list=[
        ['direct point',0,edge],['one-slot slice',0,['slice',cut(0,1)]],
        ['slice then point',0,['slice',cut(0,2)],edge],
        ['slice then indexed path',0,['slice',cut(0,2)],['path',[back ? 1 : 0]]],
        ['reverse then reflected point',0,['reverse',[]],opposite],
        ['toReversed then reflected point',0,['toReversed',[]],opposite],
        ['two reversals',0,['toReversed',[]],['toReversed',[]],edge]
    ]
    const fill=[17,...cut(1,2)], copy=[at(0),...cut(1,2)]
    for (const route of ['result','scope']) list.push(
        ['reverse! '+route,0,['reverse',[],route],opposite],
        ['fill! '+route,0,['fill',fill,route],edge],
        ['copyWithin! '+route,1,['copyWithin',copy,route],edge])
    list.push(['with on neighbor',0,['with',[at(1),17]],edge],
        ['with replaces point',null,['with',[at(0),17]],edge],
        ['fill on neighbor',0,['fill',fill],edge],['copyWithin to point',1,['copyWithin',copy],edge],
        ['concat no operands',0,['concat',[]],edge],
        ['concat fixed operand',0,['concat',[ordinary(17)]],point(back ? 1 : 0)])
    for (const near of [true,false]) {
        const name=near ? 'near growth' : 'far growth'
        const op=(near===back) ? 'push' : 'unshift'
        for (const target of [undefined,'scope']) {
            list.push([name+(target ? ' ! scope' : ''),0,[op,[17],target],point(near ? 1 : 0)])
        }
    }
    for (const near of [true,false]) {
        const name=near ? 'near removal' : 'far removal'
        const op=(near===back) ? 'pop' : 'shift'
        for (const target of [undefined,'scope']) {
            list.push([name+(target ? ' ! scope' : ''),near ? 1 : 0,[op,[],target],edge])
        }
    }
    list.push(['near removal ! result',0,[back ? 'pop' : 'shift',[],'result']])
    for (const [method,suffix,side] of [['splice',' retains neighbor'],['toSpliced',' retains neighbor'],
        ['splice','! scope retains neighbor','scope'],['splice','! removed result','result']]) {
        list.push([method+suffix,side==='result' ? 0 : 1,[method,[at(0),1,17],side],
            ...side==='result' ? [] : [point(1)]])
    }
    return list
}

function evaluate(source,ops) {
    const effects=[]
    let wrongMode=null
    for (const [name,args,side] of ops) {
        if (name==='path') {source=read(source,args[0]); continue}
        const mutation=mutators.has(name)
        if (!side && mutation) {
            const literal=run(source,name,args,{bang:false})
            assert.equal(literal.after,source)
            assert.equal(literal.actions.length,0)
            wrongMode=literal.result.error.kind
            assert.equal(wrongMode,'MutationCalledAsObservation')
        }
        // The valid retained port mutates a new owner of the captured value.
        const r=run(source,name,args)
        if (mutation) effects.push({method:name,holder:side ? 'issued' : 'copy',writes:r.writes,
            changed:r.changed,actions:r.actions})
        source=side==='scope' || mutation && !side ? r.after : r.result
    }
    return {selected:source,effects,wrongMode}
}
const conclusion = (rows,chosen) => {
    const has=answer(rows,x => obstructed(x.selected),'bounds')
    const cause=answer(rows,x => exact(x.selected),'bounds')
    assert.notEqual(has,'pending')
    assert.notEqual(cause,'pending')
    const {effects,wrongMode}=rows[chosen].result
    return {hold:[has,cause],final:[has,cause],effects,wrongMode}
}
function* edges() {
    for (const [mode,policy] of modes.entries()) for (const back of [false,true]) {
        for (let rank=-1; rank<=3; rank++) for (const nested of rank===-1 ? [false] : [false,true]) {
            const array=[0,1,2,3]
            if (rank!==-1) array[back ? 3-rank : rank]=nested ? {child:member} : member
            const fixed=literal(array,'block')
            const bases=worlds({p:fitting},({p}) =>
                view(call(none,'concat',...back ? [p,fixed] : [fixed,p]),policy))
            const control=answer(bases,obstructed,'member')
            assert.equal(control,rank===-1 ? 'pending' : true)
            for (const [name,selected,...ops] of routes(back)) {
                const rows=bases.map(r => ({...r,result:evaluate(r.result,ops)}))
                for (const [index,d] of ['empty','nonempty','rootError'].entries()) {
                    const target=conclusion(rows,index)
                    assert.deepEqual(target.hold,[rank===selected,rank===selected ? 'member' : null])
                    yield {key:['edge',mode,back,rank,nested,d,name],target:{...target,control}}
                }
            }
        }
    }
}

function terminal(role) {
    switch (role) {
    case 'hole': return literal([,])
    case 'undefined': return ordinary(undefined)
    case 'flaggedHole': return new Sequence([cell(hole,'end','end',member)])
    case 'flaggedValue': return new Sequence([cell(7,'end','end',member)])
    case 'flagged undefined': return new Sequence([cell(undefined,'end','end',member)])
    case 'payload': return ordinary(member)
    case 'record': return ordinary({bad:member})
    case 'symbol': return ordinary(Symbol('bad text'))
    case 'marker': return new Sequence([marker(member,'end')])
    default: throw Error(role)
    }
}
function* consumers(sparse) {
    const roles=sparse ? ['hole','flaggedHole','flagged undefined']
        : ['hole','undefined','flaggedHole','flaggedValue','payload','record','symbol','marker']
    const methods=sparse ? ['flat','indexOf','includes','at','whole']
        : ['whole','at','flat(0)','flat(1)','flat(Infinity)','sort','toSorted','join','toString',
            'includes','indexOf','lastIndexOf']
    for (const [mode,policy] of modes.entries()) for (const role of roles) {
        const input=terminal(role)
        for (const reverse of sparse ? ['reverse','toReversed'] : [null]) {
            for (const client of methods) {
                const [name,depth]=client.split('(')
                const args=name==='at' || name==='flat' ? [depth ? Number(depth.slice(0,-1)) : 0]
                    : name==='sort' || name==='toSorted' ? [42] : [undefined]
                const ops=[...reverse ? [[reverse,[]]] : [],...client==='whole' ? [] : [[name,args]]]
                const rows=worlds({p:fitting},({p}) => {
                    const base=call(none,'concat',p,input)
                    return evaluate(view(call(base,'slice',-1),policy),ops)
                })
                const ready=evaluate(view(input,policy),ops)
                const readyAnswer=[obstructed(ready.selected),exact(ready.selected)]
                for (const [i,end] of ['empty','nonempty','failure'].entries()) {
                    if (!sparse && !i) continue
                    const target=conclusion(rows,i)
                    assert.deepEqual(target.hold,readyAnswer)
                    const label=role==='hole' ? 'clean hole' : role==='flaggedHole' ? 'flagged hole' : role
                    const key=sparse ? ['sparse',[mode,reverse,client,label,end].join(' / ')]
                        : ['consumer',mode,role,i===2,client]
                    yield {key,target:{...target,ready:readyAnswer}}
                }
            }
        }
    }
}

function* replaced() {
    const child={bad:member}
    for (const [mode,policy] of modes.entries()) for (const gated of [false,true]) {
        for (const [shape,initial] of Object.entries({
            'two slots':[member,member], 'aliased child':[child,child],
            'one slot, two causes':[{a:member,b:other},1], healthy:[0,1]
        })) {
            const a=view(literal(initial),policy)
            const rows=worlds({P:gated ? fitting : [none], I:[...axis(5),start]},({P,I}) =>
                call(gated ? call(view(none,policy),'concat',a,P) : a,'with',I,11))
            const ask=rows => [answer(rows,obstructed,'copy'),answer(rows,exact,'error')]
            const hold=ask(rows)
            assert.equal(hold[0],['two slots','aliased child'].includes(shape) ? true : 'pending')
            for (const first of [false,true]) for (const at of [0,1]) {
                const next=ask(restrict(rows,first ? {I:at} : {P:none}))
                const final=ask(restrict(rows,{I:at,P:none}))
                assert.notEqual(final[0],'pending')
                assert.notEqual(final[1],'pending')
                yield { key:['with',mode,gated,shape,first,at],
                    target:{hold,next,final,effects:[],wrongMode:null} }
            }
        }
    }
}

function* splices() {
    for (const [p,policy] of modes.entries()) {
        const old=view(ordinary(7,8),policy)
        const rows=worlds({K:[0,2,start,1]},({K}) => {
            const action=run(old,'splice',[K,0,9])
            const {before,after,result}=action
            return {action,versions:[before,after,result,after]}
        })
        const hold=[0,1,2,3].map(i => answer(rows,a => obstructed(a.versions[i]),'error'))
        hold.push(...[1,3].map(i => answer(rows,a => a.versions[i].length,'bounds')))
        assert.deepEqual(hold,[false,'pending','pending','pending','pending','pending'])
        for (const [i,d] of ['front','rear','reject'].entries()) {
            const {action,versions}=rows[i].result
            assert.deepEqual(nativeExport(old),[7,8])
            assert.equal(action.changed,true)
            const exports=versions.map(v => obstructed(v) ? exact(v) : nativeExport(v))
            const after=action.after
            const final=[versions.map(obstructed),[after.length,after.length],exports]
            const indexed=after.cells.map(visible)
            assert.deepEqual(indexed,i===2 ? [7,8] : i===1 ? [7,8,9] : [9,7,8])
            assert.deepEqual(exports[2],i===2 ? 'start' : [])
            // The old route selected a receiving mode. Ordinary target
            // handoff preserves the policy of the supplied Array instead.
            const successor=versions[3]
            assert.equal(successor.policy,policy)
            const length=loopLength(successor)
            const count=failed(length) ? sources(length) : length
            assert.deepEqual(count,i!==2 ? 3 : policy==='complete' ? ['start'] : policy==='prefix' ? 1 : 3)
            const target={hold,final,indexed,handoff:{policy,count},
                effects:action.writes,wrongMode:null,gaps:after.tokens.map(t => t.gap)}
            for (const [r] of modes.entries()) yield {key:['splice',p,r,d],target}
        }
    }
}

const payload='known payload'
function slot(a,back,rank) {
    const i=back ? a.length-1-rank : rank
    if (i<0 || i>=a.length) return 'outside'
    const c=a.cells[i]
    if (!c.present) return 'hole'
    if (c.data===undefined) return 'undefined'
    return failed(c.data) ? 'marker' : c.data
}

function* coordinates() {
    // All six published samples plus a failure and distinct witnesses at
    // widths 0..8. No cut in these words can inspect farther than rank 6.
    const extra=ordinary(payload,hole,undefined)
    const samples=[[],[3],Array(2),[undefined,3,4],[3,,4,5],[3,4,5,6,7]]
    const axes=[...samples.map(v => literal(v,'p')),operand,
        ...Array.from({length:9},(_,i) => literal(Array(i).fill('other'),'p'))]
    let history=0
    function* visit(rows,path) {
        history++
        for (const back of [false,true]) for (let rank=0; rank<=6; rank++) {
            const answers=rows.map(({result:a}) => slot(a,back,rank))
            const v=specified(rows,a => slot(a,back,rank),'bounds')
            const oldSamples=answers.slice(0,samples.length)
            const hold=v.timing===REQUIRED ? v.value : 'pending'
            const pair=v.pair?.map(p => [axes.indexOf(p.controls.p),p.answer])
            yield {key:[history,back,rank],target:{hold,samples:oldSamples,path,pair,effects:[]}}
        }
        if (path.length===5) return
        const edits=[a => edit(a,'reverse'),a => call(a,'toReversed'),a => call(a,'slice',0,2),
            a => call(a,'slice',-2),a => call(a,'concat',extra),a => call(extra,'concat',a)]
        for (const [index,f] of edits.entries()) {
            yield* visit(rows.map(r => ({...r,result:f(r.result)})),[...path,index])
        }
    }
    const blocks=[[payload,,undefined],[undefined,payload,,],[,undefined,payload]]
    for (const [i,raw] of blocks.entries()) for (const back of [false,true]) {
        const block=literal(raw)
        const rows=worlds({p:axes},({p}) => back ? call(none,'concat',p,block) : call(block,'concat',p))
        yield* visit(rows,[i,back])
    }
    assert.equal(history,1554)
}

function* erasures(xs=[]) {
    if (xs.length) {
        const values=xs.map(label => label==='' ? {} : label==='E' ? {a:member} :
            label==='F' ? {b:other} : {a:member,b:other})
        const a=literal(values)
        const rows=worlds({I:[...values.keys(),a.length,start]},({I}) => call(a,'with',I,0))
        const hold=answer(rows,obstructed,'copy')
        assert.equal(hold,xs.filter(Boolean).length>1 ? true : 'pending')
        yield {key:['erase',xs.join('/')],target:{hold,final:rows.map(r => obstructed(r.result)),effects:[]}}
    }
    if (xs.length<6) for (const code of ['','E','F','EF']) yield* erasures([...xs,code])
}
export function codexTargets() {
    return [[...edges(),...consumers(false),...replaced(),...splices()],[...consumers(true)],
        [...coordinates(),...erasures()]]
}
if (import.meta.main) console.log(codexTargets().map(a => a.length))
