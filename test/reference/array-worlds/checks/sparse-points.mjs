import assert from 'node:assert/strict'
import { literal, hole, view, views, filter, run, read, query, loopLength, traversal, repair,
    nativeExport, failed, sources, call, product, hostCall, command, leaves, ARRAY } from '../index.mjs'
import { E, F, G, H, W, empty, expectErrors } from './helpers.mjs'

// A second machine for D30. Slots live in an actual sparse JS Array. Strings
// inside Sets name diagnostic leaves. Rejected operations have a separate list.
// Never grow via a subscript, even when forming an input or a retry.
const poison = name => new Set([name])
const keyFailure = poison('E')
const skipped = poison('W')
const old = poison('F')
const payload = poison('G')
const max = 3
const union = (...xs) => new Set(xs.filter(x => x instanceof Set).flatMap(x => [...x]))
const names = x => x instanceof Set ? [...x].sort() : x
const model = v => v === old ? F : v === payload ? G : v === keyFailure ? E
    : v === skipped ? filter('int',W) : v
const abstract = v => failed(v) ? sources(v) : v
const originalLeaf={E,F,G,W}
function checkLeaves(value,expected,invalid=false) {
    if (!(expected instanceof Set)) return assert.equal(value,expected)
    assert(failed(value))
    const seen=leaves(value.error)
    assert.deepEqual(seen.map(e => e.source).sort(),names(expected))
    if (expected.size===1) assert.equal(value.error,seen[0])
    else assert.equal(value.error.name,'CompoundPoisonError')
    for (const leaf of seen) {
        const original=originalLeaf[leaf.source]
        if (original) assert.equal(leaf,original.error)
        else assert.equal(leaf.kind,invalid ? 'InvalidPathSegment' : 'PropertyValidation')
    }
}

function issue(input, command, key, value, source) {
    const data = input.data.slice()
    const n = data.length
    const copy = command === 'with'
    const remove = command === 'delete' || command === 'deleteAt'
    const path = command === 'assign' || command === 'delete'
    const attempts = copy ? [] : input.attempts.slice()
    const output = { data, attempts, writes:0, direct:null, veto:false }
    const selected = []
    const skip = key === skipped
    const nameFailure = command==='delete' && (key===keyFailure || !skip && typeof key==='object')
    if (remove && !nameFailure && key!=='length' && !Object.keys(data).length) return output
    if (skip) {
        output.direct = key
        output.veto = true
        if (!copy) {
            attempts.push(key)
            output.writes++
        }
        return output
    }
    const invalid = path && !(key instanceof Set) &&
        !Array.from({length:max},(_,i) => i).some(i => i === key || String(i) === key)
    const error = key instanceof Set ? key : invalid ? poison(source) : null
    if (invalid && (typeof key === 'string' || typeof key === 'number')) {
        if (!remove || key==='length') {
            attempts.push(error)
            output.writes++
        }
        return output
    }
    if (error) {
        for (let i = 0; i < n; i++) {
            if (!remove || Object.hasOwn(data,i)) selected.push(i)
        }
        if (nameFailure || !remove && (!path || n < max)) {
            attempts.push(error)
            output.writes++
        }
        output.direct = error
    } else {
        const numeric = Math.trunc(Number(key)) || 0
        const i = numeric < 0 ? n + numeric : numeric
        if (i >= 0 && i < n) {
            if (!remove || Object.hasOwn(data,i)) selected.push(i)
        } else if (!remove) {
            output.direct = poison(source)
            attempts.push(output.direct)
            output.writes++
        }
    }
    for (const i of selected) {
        if (error) data[i] = union(error, data[i])
        else if (remove) delete data[i]
        else data[i] = value
        output.writes++
    }
    if (copy) output.data = [...data]
    return output
}

function compare(a, expected, policy, whole = true, invalid = false) {
    const { data, attempts } = expected
    assert.equal(a.policy,policy)
    assert.equal(a.length,data.length)
    assert.equal(a.tokens.length,0,'a point decision added a structural gap')
    assert.equal(a.status,null)
    assert.equal(a.rejects.length,attempts.length)
    attempts.forEach((v,i) => checkLeaves(a.rejects[i],v,invalid))
    for (let i = 0; i < data.length; i++) {
        assert.equal(a.cells[i].present,Object.hasOwn(data,i),'sparse presence')
        assert.equal(a.cells[i].loss,null)
        checkLeaves(read(a,i),data[i],invalid)
        assert.equal(call(a,'hasOwnAt',i),Object.hasOwn(data,i))
    }
    assert.equal(read(a,data.length),undefined)
    if (!whole) return
    const visible = union(...attempts, ...data)
    if (visible.size) checkLeaves(query(a),visible,invalid)
    else assert.equal(query(a),null)
    assert.equal(hostCall({ a }).actions.length,Number(!visible.size),'native suppression')
    const exported = nativeExport(a)
    if (visible.size) checkLeaves(exported,visible,invalid)
    else assert.deepEqual(exported,data)
    const result = traversal(a)
    assert.equal(result.refused,null)
    const logical = [...data]
    if (attempts.length) logical.push(union(...attempts))
    assert.equal(loopLength(a),logical.length)
    assert.deepEqual(result.items.map(x => abstract(x.value)),logical.map(names))
    for (const [i,item] of result.items.entries()) {
        const present = i === data.length ? undefined : Object.hasOwn(data,i)
        assert.equal(item.source.present,present)
        assert.equal(item.source.errorPosition,undefined)
        assert.equal(item.loop.last,i === logical.length-1)
        assert.equal(item.source.last,i === data.length ? undefined : i === data.length-1)
    }
}

// A failed point can damage an indexed loss or extend the status of an
// absent slot. The pre-existing gap is neither a rejection nor a cell.
function roles() {
    let count=0
    for (const policy of views) {
        const flagged=command(view(literal([,]),policy),[0],'flag',[F]).after
        const base=call(flagged,'concat',G,empty(H))
        const token=base.tokens[0]
        for (const op of ['assign','delete','setAt','deleteAt','with']) for (const key of [0,1,2,E,filter('int',W)]) {
            const out=run(base,op,[key,'new'])
            const copy=op==='with',remove=op.startsWith('delete')
            const veto=Boolean(key.skip)
            assert.equal(out.veto,veto)
            count++
            if (veto && copy) {
                assert.equal(out.after,base)
                assert.equal(out.result.error,W.error)
                assert(out.result.skip)
                assert.equal(out.result.domain,ARRAY)
                continue
            }
            const a=copy ? out.result : out.after
            assert.equal(a.length,2)
            assert.equal(a.tokens.length,1)
            assert.equal(a.tokens[0].id,token.id)
            assert.equal(a.tokens[0].gap,2)
            assert.deepEqual(a.tokens[0].causes,[H])
            assert.equal(a.rejects.length,Number(veto || op==='delete' && key===E || !remove && (key===2 || key===E)))
            assert.equal(a.cells[0].present,copy || !remove && (key===0 || key===E))
            assert.equal(a.cells[0].loss,null)
            if (key===0) {
                assert.equal(read(a,0),remove ? undefined : 'new')
                assert.equal(a.cells[0].flag,null)
            } else if (key===E) {
                expectErrors(read(a,0),E,F)
                if (remove) expectErrors(a.cells[0].flag,E,F)
                else assert.equal(a.cells[0].flag,null)
            } else expectErrors(a.cells[0].flag,F)
            if (key===1) {
                assert.equal(read(a,1),remove ? undefined : 'new')
                assert.equal(a.cells[1].loss,null)
            } else {
                expectErrors(a.cells[1].loss,G)
                expectErrors(read(a,1),G,...key===E ? [E] : [])
            }
            expectErrors(traversal(view(a,'complete')).refused,H,...key===1 ? [] : [G])
        }
    }
    return count
}

export function sparsePoints() {
    const counts = { inputs:0, points:0, repaired:0, chains:0, roles:roles(), commands:{} }
    for (let n = 0; n <= max; n++) for (const list of product(
        Array.from({length:n}, () => [hole,undefined,'A',old])
    )) for (const policy of views) {
        const data = []
        data.length = n
        list.forEach((v,i) => { if (v !== hole) data[i] = v })
        const input = { data, attempts:[] }
        const original = view(literal(data.map(model)),policy)
        counts.inputs++
        const edges = [...new Set([0,n-1,n,max-1,max])]
        for (const command of ['assign','delete','with','setAt','deleteAt']) {
            const path = ['assign','delete'].includes(command)
            const keys = [...edges, ...edges.map(String), keyFailure, skipped]
            keys.push(...path ? ['01','length',{}, -0] : [-1,-n,-n-1,-Infinity,Infinity,NaN,0.5])
            for (const key of keys) for (const v of command.startsWith('delete') ? [payload] : [payload,'A']) {
                const expected = issue(input,command,key,v,'point')
                const out = run(original,command,[model(key),model(v)],{limit:max,source:'point'})
                const copy = command === 'with'
                const invalid=path && typeof key==='object' && !(key instanceof Set)
                assert.equal(out.veto,expected.veto)
                assert.equal(out.changed,!copy && expected.writes > 0,'point publication')
                assert.equal(out.writes.length,copy ? 0 : expected.writes)
                assert.equal(out.actions.length,0)
                if (path) assert.equal(out.result,undefined)
                else if (expected.veto || (!copy && expected.direct)) {
                    checkLeaves(out.result,expected.direct,invalid)
                    assert.equal(out.result.skip,expected.veto)
                    assert.equal(out.result.domain,ARRAY)
                } else if (!copy) assert.equal(out.result,out.after)
                else assert.notEqual(out.result,original)
                if (copy) assert.equal(out.after,original)
                counts.points++
                counts.commands[command] = (counts.commands[command] || 0) + 1
                if (copy && expected.veto) {
                    compare(original,input,policy)
                    continue
                }
                const a = copy ? out.result : out.after
                compare(a,expected,policy,true,invalid)
                const fixed = repair(a,max)
                compare(fixed,{ data:expected.data,attempts:[] },policy,false,invalid)
                assert.equal(fixed !== a,!!expected.attempts.length)
                assert.equal(repair(fixed,max),fixed)
                counts.repaired++
            }
        }
        // Repeat failures, share a leaf, then correct both ends and retry.
        let a = original, expected = input
        const snapshots = []
        for (const [key,v,source] of [[max-1,payload,'b1'],[max-1,payload,'b2'],
            [keyFailure,'A','first'],[keyFailure,payload,'repeat'],[old,'A','shared'],
            [skipped,payload,'skip'],[0,'A','zero'],[n-1,undefined,'end']]) {
            snapshots.push([a,expected])
            const out = run(a,'assign',[model(key),model(v)],{limit:max,source})
            assert(out.changed)
            a = out.after
            expected = issue(expected,'assign',key,v,source)
            compare(a,expected,policy)
        }
        for (const [saved,was] of snapshots) compare(saved,was,policy)
        counts.chains++
    }
    return counts
}

if (import.meta.main) console.log(sparsePoints())
