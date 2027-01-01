// The only dependency on a kernel here is a public import from a separately
// supplied checkout. Compute the reference trace before issuing the program.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { original, mutators, literal, view, run, nativeExport, ascending, sameGraph } from '../reference/array-worlds/index.mjs'
import { generator } from '../reference/array-worlds/checks/native.mjs'

const seed = 0x72656164
const nestedSeed = 0x6e657374
const names = [...original, 'assign', 'delete', 'length']
const modes = [['Scatter', 'ordered'], ['Stream', 'prefix'], ['Complete', 'complete']]

// Separate from the seeded stream so adding a control leaves every historical
// program unchanged. Only operations shared with the pinned kernel belong here.
function examples() {
    const shared = [1, , [2]]
    return [
        { initial:[shared, , shared], steps:[['flat',0],['flat',1],['flat',2]] },
        { initial:[shared, , shared], steps:[['slice'],['reverse'],['toReversed']] },
        { initial:[3, , undefined, 3, 1, 2], steps:[['toSorted',ascending],['sort',ascending],['pop']] },
        { initial:[], steps:[['splice'],['push',undefined],['splice',0,undefined]] }
    ]
}

// Keep a real hole and two references to one child in every input. Exercise
// edits on both sides of that hole and expansion at different depths.
function nestedExample(rand) {
    const n = 3 + rand(5), gap = rand(n), initial = Array(n)
    const child = [rand(5), , [rand(5), undefined]]
    for (let i = 0; i < n; i++) if (i !== gap) initial[i] = rand(2) ? child : rand(5)
    initial[(gap + 1) % n] = initial[(gap + 2) % n] = child
    const point = () => rand(2 * n + 3) - n - 1
    const edits = [['reverse'], ['copyWithin',point(),point()], ['splice',point(),rand(n),rand(5)],
        ['fill',rand(5),point(),point()], ['delete',rand(n)], ['assign',rand(n),rand(5)]]
    return { imported:true, initial, steps: [edits[rand(edits.length)], ['flat',rand(3)],
        rand(2) ? ['slice',point(),point()] : ['toReversed']] }
}

function issue(i, rand, example, kind = 'ready') {
    const initial = example?.initial ?? Array(rand(7))
    if (!example) for (let j = 0; j < initial.length; j++) if (rand(3)) initial[j] = rand(6) || undefined
    const [mode, policy] = modes[i % 3]
    let a = view(literal(initial), policy)
    const commands = []
    if (example) {
        for (const [name,...args] of example.steps) commands.push(step(name,args))
    } else for (let d = 0; d < 3; d++) {
        const name = names[rand(names.length)], v = rand(7)
        const p = () => rand(a.length * 2 + 5) - a.length - 2
        let args = []
        switch (name) {
        case 'length': args = [v]; break
        case 'assign': case 'with':
            if (!a.length) {
                commands.push(step('push', [v]))
                continue
            }
            args = [rand(a.length), v]
            break
        case 'delete': args = [rand(a.length + 2)]; break
        case 'at': args = [p()]; break
        case 'slice': args = [p(), p()].slice(0, rand(3)); break
        case 'copyWithin': args = [p(), p(), p()].slice(0, rand(4)); break
        case 'fill': args = [v, p(), p()].slice(0, rand(4)); break
        case 'splice': case 'toSpliced': args = [p(), p(), v].slice(0, rand(4)); break
        case 'push': case 'unshift': args = [v, 3].slice(0, rand(3)); break
        case 'concat': args = [[v, , 0], v]; break
        case 'join': args = ['-']; break
        case 'flat': args = [rand(3)]; break
        case 'sort': case 'toSorted': args = rand(2) ? [ascending] : []; break
        case 'includes': case 'indexOf': case 'lastIndexOf': args = [v, p()].slice(0, rand(3)); break
        }
        commands.push(step(name, args))
    }
    function step(name, args) {
        // The incumbent assigns length. Compare the same edit with the
        // target method, keeping the command's separate acknowledgment.
        const r = run(a, name === 'length' ? 'resize' : name, args.map(v => literal(v)))
        if (name === 'length') assert.equal(r.result, r.after)
        const expected = { direct: name === 'length' ? undefined : nativeExport(r.result), current: nativeExport(r.after),
            captured: nativeExport(a), same: !r.changed, comparisons: r.actions.map(action => action.args) }
        a = r.after
        return { name, args, expected }
    }
    return { id: kind + '-' + i, initial, imported:example?.imported, mode, commands }
}

export async function replay(root, programs = 10000) {
    assert(Number.isSafeInteger(programs) && programs > 0, 'Expected a positive integer program count')
    const rand = generator(seed)
    const r = await import(pathToFileURL(resolve(root, 'src/index.js')))
    const differences = []
    const counters = () => ({ programs:0, byMethod:Object.create(null), checkpoints:0, calls:0 })
    const sampled = counters(), controls = counters(), nested = counters()
    for (let i = 0; i < programs; i++) await check(issue(i,rand),sampled)
    for (const [i,example] of examples().entries()) await everyMode(i,example,controls,'example')
    const next = generator(nestedSeed)
    for (let i = 0; i < 256; i++) await everyMode(i,nestedExample(next),nested,'nested')
    return { seed, ...sampled, controls, nested:{seed:nestedSeed,...nested}, differences }

    async function everyMode(i, example, stats, kind) {
        for (const m of modes.keys()) await check(issue(i*modes.length + m,rand,example,kind),stats)
    }

    async function check({ id, initial, imported, mode, commands }, stats) {
        const { byMethod } = stats
        stats.programs++
        const execution = new r.Execution()
        const ctx = { execution, errorContext: id }
        const holder = value => new r.Chain(value, ctx, r.CHAIN_MODE[mode])
        // Fresh literals belong to the runtime. Only imported data remains
        // host-owned. Both routes need an independent graph for each run.
        const input = structuredClone(initial)
        const a = holder(imported ? r.import(input,ctx) : input)
        for (const [j, { name, args, expected }] of commands.entries()) {
            byMethod[name] = (byMethod[name] || 0) + 1
            const before = r.capturePath(a, [], ctx, r.CHAIN_MODE[mode])
            const bag = holder([r.lookupPath(before, [], ctx)])
            const comparisons = []
            let raw
            if (name === 'assign' || name === 'length') {
                const [key, value] = name === 'assign' ? args : ['length', args[0]]
                raw = r.assignPath(a, [key], value, ctx, 1, 1)
            } else if (name === 'delete') raw = r.deletePath(a, args, ctx, 1, 1)
            else raw = r.run(a, [], name,
                args.map(v => v === ascending ? (x, y) => { comparisons.push([x,y]); return x - y } : v),
                ctx, mutators.has(name) ? { mutationScopeDepth: 0 } : {})
            const direct = holder(raw)
            const actual = { direct: r.export(direct, [], ctx), current: r.export(a, [], ctx),
                captured: r.export(before, [], ctx),
                same: r.run(bag, [], 'includes', [r.lookupPath(a, [], ctx)], ctx, {}), comparisons }
            stats.calls += comparisons.length
            for (const [field, observed] of Object.entries(actual)) {
                stats.checkpoints++
                const late = observed instanceof Promise || field === 'direct' && raw instanceof Promise
                const value = late ? await observed : observed
                if (late || !sameGraph(value, expected[field])) {
                    differences.push({ id, mode, j, initial, program: commands.map(c => [c.name, ...c.args]),
                        field, old: value, target: expected[field], oldTiming: late ? 'deferred' : 'issue',
                        targetTiming: 'required at issue' })
                }
            }
            assert.equal(execution.fatalError,null,id + ' step ' + j)
            if (imported) assert(sameGraph(input,initial), id + ' ' + mode + ' step ' + j + ' mutated the input')
        }
        if (differences.length > 50) throw Error(JSON.stringify(differences.slice(0, 3)))
    }
}

if (import.meta.main) {
    const results = await replay(process.argv[2], Number(process.argv[3] ?? 10000))
    console.log(JSON.stringify(results))
    assert.deepEqual(results.differences, [])
}
