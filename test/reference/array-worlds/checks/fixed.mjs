// D5, D17 and §5.6. Use explicit sparse Arrays for the opposing answer.
// A held value can release K. A held request for presence cannot do so.
import assert from 'node:assert/strict'
import { Cursor, call, dataArray, edit, failed, literal, query, read, repair, replay, run,
    traversal, view, views, worlds, REQUIRED, UNSAFE, version, cell, hole } from '../index.mjs'
import { E, F, W, arr, atOnce, uncertain, expectErrors } from './helpers.mjs'

const K = [0,1,Symbol('invalid'),W]
let phases=0, sparse=0, checks=0
for (const policy of views) {
    const rows = worlds({K},({K}) => {
        const input = view(arr(1),policy)
        const cut = call(input,'slice',0,K)
        const g = edit(cut,'fill',undefined)
        const a = run(g,'concat',[literal([,],'hole')],{ordinal:3}).result
        const b = call(a,'slice',0,1)
        const present = K!==0
        const truth = present ? [undefined] : []
        const all = truth.concat([,])
        const first = all.slice(0,1)
        assert.deepEqual(dataArray(g),truth)
        assert.deepEqual(dataArray(a),all)
        assert.deepEqual(dataArray(b),first)
        assert.equal(query(b),null)
        assert.equal(b.cells[0].source,present ? 'fill#'+(cut.step+1)+':fill.0' : 'hole.0')
        assert.equal(b.cells[0].present,Object.hasOwn(first,0))
        assert.deepEqual(dataArray(call(b,'slice')),first.slice())
        assert.deepEqual(dataArray(call(b,'toReversed')),first.toReversed())
        assert.equal(repair(b),b)
        const del = run(b,'delete',[0])
        assert.equal(del.changed,present)
        assert.deepEqual(dataArray(del.after),[,])
        assert.deepEqual(dataArray(b),first)
        const removed=run(a,'splice',[0,1])
        const prefix=run(a,'splice',[1])
        const appended=edit(edit(a,'push',0),'assign',1,7)
        const copied=edit(edit(a,'unshift',7),'copyWithin',0,1,2)
        assert.deepEqual(dataArray(removed.after),all.slice(1))
        assert.deepEqual(dataArray(prefix.result),all.slice(1))
        for (const v of [removed.result,edit(a,'resize',1),prefix.after,appended,copied,
            call(arr(b),'at',0),call(b,'slice',0,1)]) {
            assert.deepEqual(dataArray(v).slice(0,1),first)
            assert.equal(run(v,'delete',[0]).changed,present)
            assert.equal(read(v,0),undefined)
            assert.equal(query(v),null)
            sparse++
        }
        if (typeof K!=='number') {
            assert.equal(g.length,1)
            assert.equal(call(g,'slice',0,1).length,1)
            expectErrors(cut,failed(K) ? W : 'slice')
            expectErrors(traversal(view(cut,'complete')).refused,failed(K) ? W : 'slice')
        }
        return { a,b,g,cut,del }
    })
    for (const phase of replay(rows,{
        raw:[r => read(r.g,0),'use'],
        value:[r => read(r.b,0),'use'],
        hit:[r => call(r.b,'includes',undefined),'member'],
        length:[r => r.b.length,'bounds'],
        count:[r => call(r.b,'loopLength'),'count'],
        dense:[r => call(call(r.b,'toReversed'),'hasOwnAt',0),'bounds'],
        present:[r => call(r.b,'hasOwnAt',0),'field'],
        source:[r => traversal(r.b).items[0].source.present,'field'],
        forward:[r => call(r.b,'indexOf',undefined),'member'],
        back:[r => call(r.b,'lastIndexOf',undefined),'member'],
        flat:[r => call(r.b,'flat',0).length,'expansion'],
        identity:[r => call(arr(r.b),'includes',r.del.after),'identity'],
        outside:[r => call(r.a,'hasOwnAt',1),'relevance'],
        admitted:[r => !traversal(view(r.b,'complete')).refused,'role']
    })) {
        phases++
        const v=phase.answers
        for (const [k,value] of Object.entries({hit:true,length:1,count:1,dense:true,outside:false,admitted:true})) {
            assert.equal(v[k].timing,REQUIRED)
            assert.equal(v[k].value,value)
        }
        for (const k of ['value','raw']) {
            assert.equal(v[k].timing,REQUIRED)
            assert.equal(v[k].value,undefined)
        }
        for (const k of ['present','source','forward','back','flat','identity']) {
            assert.equal(v[k].timing,phase.settled ? REQUIRED : UNSAFE)
        }
        const cursor = new Cursor(phase.rows.map(r => r.result.b)).grant(0,1)
        const binding=cursor.request()
        assert(binding?.byWorld)
        cursor.close()
        for (const [i,item] of binding.byWorld) {
            assert.equal(item.value,undefined)
            assert.equal(item.source.present,phase.rows[i].controls.K!==0)
        }
        // On the uncut output the hole itself is guaranteed and can
        // move out of the first credit. The two payloads still agree.
        if (!phase.settled) {
            const full = new Cursor(phase.rows.map(r => r.result.a)).grant(0,1)
            if (policy==='prefix') assert(full.request().byWorld)
            else {
                assert.equal(full.request(),null)
                const hole = full.grant(0,2).request()
                for (const [i,item] of hole.byWorld) {
                    assert.equal(item.source.present,false)
                    assert.equal(item.source.index0,Number(phase.rows[i].controls.K!==0))
                }
            }
        }
    }
    // The full result has a single indexed position. Its source may
    // change, even after a write to the other possible source.
    const filled=rows.map(({result:{g}}) => call(call(g,'concat',arr('Z')),'slice',0,1))
    const pair=view(arr('A','C'),policy)
    const flaggedPair=version(pair,{cells:[cell(hole,'flag','flag',E),pair.cells[1]]})
    const cut=a => [0,1].map(i => call(a,'slice',i,i+1))
    for (const choices of [filled,cut(pair),cut(flaggedPair),cut(edit(flaggedPair,'assign',1,'C')),
        [0,1].map(d => call(view(arr([7]),policy),'flat',d))]) {
        const c=new Cursor(choices).grant(0,0)
        assert.equal(c.request(),null)
        const binding=c.grant(0,1).request()
        assert(binding?.byWorld)
        assert.equal(c.request().done,true)
        c.close()
        for (const [i,item] of binding.byWorld) {
            assert.equal(item.source.index0,0)
            assert.equal(item.loop.last,true)
            assert.equal(item.loop.length,1)
            assert.equal(item.value,read(choices[i],0))
            assert.equal(item.source.present,choices[i].cells[0].present)
        }
    }
    const ends = worlds({K},({K}) => {
        const p=call(view(arr(1),policy),'slice',0,K)
        const a=call(p,'concat',arr(9))
        const b=call(view(arr('A'),policy),'concat',p)
        return { full:call(a,'slice',0,2),short:call(a,'slice',0,1),
            mirror:call(b,'slice',-2),cut:call(b,'slice',-1) }
    })
    atOnce(ends,r => call(r.full,'at',-1),'bounds',9)
    atOnce(ends,r => read(r.mirror,0),'bounds','A')
    uncertain(ends,r => read(r.short,0))
    uncertain(ends,r => read(r.cut,0))
    const part = worlds({K:[0,1,2,Symbol(),W]},({K}) => call(view(arr(7,8),policy),'slice',0,K))
    atOnce(part,p => read(call(edit(call(arr(1,2,3),'concat',p),'fill',0,0,-2),'with',2,'z'),0),'bounds',0)
    atOnce(part,p => call(edit(call(arr(1),'concat',p,arr(9)),'splice',-3,1),'at',-1),'bounds',9)
    atOnce(part,p => call(edit(call(p,'concat',arr(9)),'splice',1,0),'at',-1),'bounds',9)
    for (const n of [1,2,3]) for (const shift of [0,1]) for (const front of [true,false]) {
        const rows=part.map(({controls,result:p}) => {
            const base = literal(Array(n).fill('A'))
            const src=front ? call(base,'concat',p) : call(p,'concat',base)
            const args=front ? [0,-n+shift || undefined] : [n-shift,undefined]
            if (n===1 && front && shift) args[1]=Infinity
            const native=dataArray(src)
            native.fill('X',...args)
            const r=run(src,'fill',['X',...args])
            assert.deepEqual(dataArray(r.after),native)
            assert.equal(r.changed,Boolean(p.length+shift))
            assert.equal(r.writes.length,p.length+shift)
            checks++
            return {controls,result:r}
        })
        if (shift) atOnce(rows,r => r.changed,'identity',true)
        else uncertain(rows,r => r.changed)
    }
    const flagged=version(view(arr(),policy),{cells:[cell(hole,'flag','flag',E)]})
    const slots=part.map(({controls,result:p}) => ({controls,result:call(call(p,'concat',flagged),'slice',-1)}))
    atOnce(slots,a => query(call(edit(a,'reverse'),'flat',0)),'bounds',null)
    atOnce(slots,a => query(call(a,'toReversed')).error,'error',E.error)
    for (const {result:s} of slots) {
        assert.equal(call(s,'hasOwnAt',0),false)
        assert.equal(call(call(s,'toReversed'),'hasOwnAt',0),true)
        expectErrors(s,E)
    }
    const old=edit(view(arr('A','B'),policy),'splice',1,E)
    for (const [op,args] of [['fill',[0,1,F]],['copyWithin',[1,0,F]],['assign',[F,0]],['delete',[F]]]) {
        const result=edit(old,op,...args)
        expectErrors(result,E,F)
        expectErrors(traversal(view(result,'complete')).refused,E)
        const repaired=repair(result)
        assert.equal(repaired===result,op!=='assign' && op!=='delete')
        assert.deepEqual(repaired.cells,result.cells)
        expectErrors(repaired,E,F)
        const replaced=edit(repaired,'fill',W)
        expectErrors(replaced,W)
        assert.equal(traversal(view(replaced,'complete')).refused,null)
        expectErrors(old,E)
    }
}
console.log({phases,sparse,mirrored:checks})
