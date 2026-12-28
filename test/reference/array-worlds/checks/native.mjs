// Native coincidence domain. Every random input has a real hole and an alias
// at two *different* indexed positions. Never compare via JSON serialization.
import assert from 'node:assert/strict'
import { Sequence, literal, run, mutators, methods, view, views, visible,
    ascending, nativeExport, bad } from '../index.mjs'

export function generator(seed) {
    let state = seed >>> 0
    return n => {
        state ^= state << 13
        state ^= state >>> 17
        state ^= state << 5
        return (state >>> 0) % n
    }
}

export function nativeCheck(trials = 1000000, seed = 0x51ec710) {
    assert(Number.isSafeInteger(trials) && trials > 0, 'Expected a positive integer trial count')
    const rand = generator(seed), byMethod = Object.create(null)
    const slots = ['x', 'y', undefined, null, NaN, 0, -0, 7, false]
    const names = [...methods, 'assign', 'delete', 'length']
    let changed = 0
    for (let trial = 0; trial < trials; trial++) {
        const name = names[rand(names.length)], policy = views[rand(3)]
        const n = 3 + rand(8)
        const alias = { id: rand(8) }, original = Array(n)
        const value = () => rand(4) ? slots[rand(slots.length)] : alias
        const point = () => [rand(2 * n + 4) - n - 2, Infinity, -Infinity, -0,
            undefined, 0.9, NaN, -1.5, 1, n, rand(n)][rand(11)]
        for (let i = 0; i < n; i++) if (rand(3)) original[i] = value()
        const h = rand(n)
        delete original[h]
        original[(h + 1) % n] = alias
        original[(h + 2) % n] = alias
        if (name === 'flat' && n > 3) original[(h + 3) % n] = [alias, , value()]
        const native = original.slice()
        const a = view(literal(original), policy)
        let wrote = false
        const p = new Proxy(native, {
            set(target, k, v) { wrote = true; target[k] = v; return true },
            deleteProperty(target, k) { wrote ||= Object.hasOwn(target, k); return delete target[k] }
        })
        let args = []
        const v = value(), length = rand(12), i = point(), j = point(), k = point()
        const unsigned = rand(n), signed = rand(2) ? unsigned : unsigned - n
        const clipped = d => d < 0 ? Math.max(0, n + Math.trunc(d)) : Math.min(Math.trunc(d) || 0, n)
        const count = d => Math.max(0, Math.trunc(d) || 0)
        let expected
        switch (name) {
        case 'length': args = [length]; p.length = length; break
        case 'assign': args = [unsigned, v]; p[unsigned] = v; break
        case 'delete': args = [unsigned]; delete p[unsigned]; break
        case 'push': case 'unshift': args = [v, alias].slice(0, rand(3)); break
        case 'splice': case 'toSpliced': args = [i, j, v, alias].slice(0, rand(5)); break
        case 'slice': args = [i, j].slice(0, rand(3)); break
        case 'copyWithin': args = [i, j, k].slice(0, rand(4)); break
        case 'fill': args = [v, i, j].slice(0, rand(4)); break
        case 'with': args = [signed, v]; break
        case 'at': args = [i]; break
        case 'flat': args = [1]; break
        case 'concat': args = [[alias, , v], v]; break
        case 'includes': case 'indexOf': case 'lastIndexOf': args = [v, i].slice(0, rand(3)); break
        case 'join': args = [rand(2) ? '|' : undefined]; break
        case 'loopLength': expected = n; break
        case 'setAt': args = [signed, v]; p[unsigned] = v; expected = p; break
        case 'deleteAt': args = [signed]; delete p[unsigned]; expected = p; break
        case 'hasOwnAt': args = [signed]; expected = Object.hasOwn(native, unsigned); break
        case 'lengthAtLeast': args = [i]; expected = n >= Number(i); break
        case 'lastOffsetOf': {
            args = [v]
            const at = p.lastIndexOf(v)
            expected = at === -1 ? -1 : n - 1 - at
            break
        }
        case 'growBy': case 'trimBy': case 'growTo': case 'trimTo': {
            args = [length]
            const size = name === 'growBy' ? n + length : name === 'trimBy' ? Math.max(0, n - length)
                : name === 'growTo' ? Math.max(n, length) : Math.min(n, length)
            if (size !== n) p.length = size
            expected = p
            break
        }
        case 'sliceCount':
            args = [i, j]
            expected = p.slice().splice(i, j)
            break
        case 'fillCount':
            args = [v, i, j]
            expected = p.fill(v, clipped(i), clipped(i) + count(j))
            break
        case 'copyWithinCount':
            args = [i, j, k]
            expected = p.copyWithin(i, clipped(j), clipped(j) + count(k))
            break
        default: break
        }
        if (expected === undefined && !['assign', 'delete', 'length'].includes(name)) expected = p[name](...args)
        if ((name === 'copyWithin' || name === 'copyWithinCount') &&
            clipped(args[0]) === clipped(args[1])) wrote = false
        const actual = run(a, name, args.map((x, z) => literal(x, 'arg' + z)))
        const ok = (out, want, expectedView = policy) => {
            if (!(out instanceof Sequence)) return Object.is(out, want)
            if (!Array.isArray(want) || out.length !== want.length || out.policy !== expectedView) return false
            for (let z = 0; z < want.length; z++) {
                const c = out.cells[z]
                if (Object.hasOwn(want, z) !== c.present || !ok(visible(c), want[z], 'ordered')) return false
            }
            return !out.status && !out.rejects.length && !out.tokens.length
        }
        const compare = ok(actual.result, expected) && ok(actual.after, native) &&
            ok(a, original) && actual.changed === wrote
        if (!compare) {
            assert.fail('native mismatch, seed ' + seed + ', trial ' + trial + ', ' + name +
                ' with ' + args.map(String) + ', n=' + n + ', writes ' + wrote + '/' + actual.changed +
                ', direct=' + ok(actual.result, expected) + ', after=' + ok(actual.after, native))
        }
        if (mutators.has(name) && expected === p) assert.equal(actual.result, actual.after)
        byMethod[name] = (byMethod[name] || 0) + 1
        changed += Number(wrote)
    }
    return { trials, seed, changed, byMethod, controls:controls() }
}

// Keep small and exceptional inputs outside the sample's guaranteed
// hole and alias distribution. Observe actual native destinations as well
// as the final values, including deletes of present properties.
function controls() {
    let sharedCases = 0, contractual = 0
    const shared = [1,,[2]]
    for (const policy of views) {
        for (const input of [[], Array(1), [undefined], [1], [1,,1], [3,,1,undefined,3,2], [shared,,shared]]) {
            for (const [name,...args] of [
                ['reverse'], ['fill'], ['fill',2,-2], ['fill',3,1,1],
                ['copyWithin'], ['copyWithin',1,0], ['copyWithin',0,1,3],
                ['sort',ascending], ['toSorted',ascending], ['flat'], ['flat',0], ['flat',2],
                ['splice'], ['splice',0], ['splice',0,undefined], ['toSpliced',0,undefined]
            ]) {
                const keys = [], comparisons = [], native = input.slice()
                const p = new Proxy(native, {
                    set(target, k, v) { keys.push(k); target[k] = v; return true },
                    deleteProperty(target, k) {
                        if (Object.hasOwn(target,k)) keys.push(k)
                        return delete target[k]
                    }
                })
                const expected = p[name](...args.map(arg => arg !== ascending ? arg :
                    (x,y) => { comparisons.push([x,y]); return x - y }))
                const a = view(literal(input),policy)
                const r = run(a,name,args)
                assert.deepEqual(nativeExport(r.result),expected)
                assert.deepEqual(nativeExport(r.after),native)
                assert.deepEqual(nativeExport(a),input)
                assert.deepEqual(r.actions.map(action => action.args),comparisons)
                if (expected === p) assert.equal(r.result,r.after)
                // Structural writes have their own prescribed labels. The
                // self-copy intentionally suppresses all native assignments.
                if (['reverse','fill','copyWithin','sort'].includes(name)) {
                    // Native engines can elide the singleton sort. D23
                    // prescribes a write at every present sorted position.
                    const written = name === 'copyWithin' && !args.length ? []
                        : name === 'sort' && input.length === 1 ? Object.keys(input) : keys
                    assert.deepEqual(r.writes,written.map(k => 'slot:' + k).sort(),name)
                    assert.equal(r.after === a,!written.length)
                }
                if (input[0] === shared && name === 'flat' && args[0] === 0) {
                    const copy = nativeExport(r.result)
                    assert.equal(copy[0],copy[1])
                    assert.equal(r.result.cells[0].data,a.cells[2].data)
                }
                sharedCases++
            }
        }
        // D30 miss vs growth, and D31 failed target or count vs a
        // successful no-op. Irrelevance is a distinct control for each.
        const tiny = [,1], a = view(literal(tiny),policy)
        const miss = run(a,'with',[2,8]).result
        assert.throws(() => tiny.with(2,8),RangeError)
        assert.deepEqual(miss.cells.map(c => [c.present,c.data]),[[true,undefined],[true,1]])
        assert.equal(miss.rejects[0].error.kind,'PropertyValidation')
        const rejected = run(a,'assign',[2,8]).after
        tiny[2] = 8
        assert.equal(tiny.length,3)
        assert.equal(rejected.length,2)
        assert.equal(rejected.rejects[0].error.kind,'PropertyValidation')
        const grown = run(a,'length',[3]).after
        assert.deepEqual(nativeExport(run(grown,'assign',[2,8]).after),tiny)
        contractual += 2
        const E = bad('failed argument')
        for (const args of [[E,1,1],[0,1,E]]) {
            const r = run(a,'copyWithinCount',args)
            assert.equal(r.result.error,E.error)
            assert.equal(visible(r.after.cells[0]).error,E.error)
            assert.deepEqual(r.writes,['slot:0'])
            assert.equal(r.after.cells[1].data,1)
            contractual++
        }
        for (const args of [[E,1,0],[0,0,E],[0,1],[0,1,undefined]]) {
            const r = run(a,'copyWithinCount',args)
            assert.equal(r.result,a)
            assert.equal(r.after,a)
            assert.deepEqual(r.writes,[])
            contractual++
        }
    }
    return { sharedCases, contractual }
}

if (import.meta.main) console.log(JSON.stringify(nativeCheck(Number(process.argv[2] ?? 1000000))))
