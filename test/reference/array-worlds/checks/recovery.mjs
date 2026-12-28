// Run the role grammar after a separate earlier failure. This does not
// couple the next method's argument to the control that damaged the input.
import assert from 'node:assert/strict'
import { Sequence, command, edit, call, repair, read, loopLength, query, nativeExport,
    sameReport, traversal, failed, report } from '../index.mjs'
import { cases, evaluate } from '../grammar.mjs'
import { F, G, H, expectErrors } from './helpers.mjs'

const histories={
    refused:a => edit(a,'assign',9,'Y'),
    badKey:a => edit(a,'assign',F,'Y'),
    hole:a => command(a,[1],'flag',[G]).after,
    omitted:a => edit(a,'splice',F,0,'X'),
    compressed:a => edit(a,'splice',1,F,'X'),
    marked:a => edit(a,'splice',F,1),
    copied:a => edit(a,'copyWithin',1,0,H),
    terminal:a => edit(a,'growBy',H),
    stored:a => repair(edit(edit(a,'pop'),'splice',F,0,'X')),
    blocked:a => edit(a,'deleteLength')
}

// Group by minimum position independently of the model's traversal and
// repair. A first occurrence owes every surviving cause with that id.
function checkOutput(a) {
    if (!(a instanceof Sequence)) return
    if (a.status) {
        expectErrors(query(a),a.status)
        assert.equal(traversal(a).refused,a.status)
        a=a.baseline
    }
    const first=new Map()
    for (const {id,gap} of a.tokens) first.set(id,Math.min(first.get(id) ?? gap,gap))
    const groups=new Map()
    for (const {id,causes} of a.tokens) {
        const g=first.get(id)
        if (!groups.has(g)) groups.set(g,[])
        groups.get(g).push(...causes)
    }
    const loss=[...a.tokens.flatMap(t => t.causes),...a.cells.map(c => c.loss).filter(Boolean)]
    const n=a.length
    const count=loopLength(a)
    if (a.policy==='complete' && loss.length) expectErrors(count,...loss)
    else if (a.policy==='prefix' && loss.length) {
        const start=Math.min(...groups.keys(),...a.cells.flatMap((c,i) => c.loss ? [i] : []))
        assert.equal(count,start+1)
    } else assert.equal(count,n+groups.size+Number(!!a.rejects.length && !groups.has(n)))

    const copy=call(a,'slice')
    const fixed=repair(a)
    assert.equal(copy.policy,a.policy)
    assert.equal(copy.length,n)
    assert.equal(copy.rejects.length,0)
    assert.equal(copy.tokens.length,a.tokens.length)
    for (const t of a.tokens) {
        const kept=copy.tokens.find(k => k.gap===t.gap && k.id===t.id)
        assert(kept)
        assert(sameReport(report(kept.causes),report(t.causes)))
    }
    assert.equal(fixed.length,n+groups.size)
    assert.equal(fixed!==a,Boolean(groups.size || a.rejects.length))
    assert.equal(fixed.tokens.length+fixed.rejects.length,0)
    assert.equal(repair(fixed),fixed)
    let j=0
    for (let i=0;i<=n;i++) {
        if (groups.has(i)) {
            expectErrors(read(fixed,j),...groups.get(i))
            assert.equal(fixed.cells[j++].loss,null)
        }
        if (i===n) break
        for (const [out,k] of [[fixed,j++],[copy,i]]) {
            assert.equal(out.cells[k].present,a.cells[i].present)
            assert.equal(out.cells[k].loss,a.cells[i].loss)
            assert.equal(read(out,k),read(a,i))
        }
    }
    // Shallow repair stores gap diagnostics and clears only rejections.
    assert(sameReport(query(fixed),query(copy)))
    const exported=nativeExport(fixed)
    if (failed(exported)) assert(sameReport(exported,query(fixed)))
    else assert.equal(exported.length,fixed.length)
}

const totals={}
for (const test of cases()) {
    if (test.n!==3) continue
    for (const [name,prior] of Object.entries(histories)) {
        const rows=evaluate(test,prior)
        totals[name]=(totals[name] ?? 0)+rows.length
        for (const {controls:{K},result:{action,owner}} of rows) {
            const {before,after,result,changed,writes,veto}=action
            assert.equal(before.length,test.n,name)
            assert.equal(changed,before!==after)
            assert.equal(changed,writes.length>0)
            const ack=['assign','delete','length'].includes(test.method)
            if (ack) assert.equal(result,undefined)
            if (before.status) {
                assert.equal(after,before)
                if (!ack) assert.equal(result,before.status)
            }
            if (veto) {
                if (!ack) assert(failed(result))
                if (changed) {
                    assert.equal(after.rejects.length,before.rejects.length+1)
                    assert(sameReport(after.rejects.at(-1),ack ? K : result))
                }
            }
            if (test.method==='length' && !after.length) assert.equal(after.rejects.length,0)
            else before.rejects.forEach((v,i) => assert.equal(after.rejects[i],v))
            checkOutput(owner)
            if (test.method==='splice') checkOutput(result)
        }
    }
}
console.log({histories:totals,worlds:Object.values(totals).reduce((a,b) => a+b,0)})
