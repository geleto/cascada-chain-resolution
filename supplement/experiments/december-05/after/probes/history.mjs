import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
let visits = 0, projections = 0
globalThis.visitArrayHistory = () => { visits++ }
globalThis.deriveArrayLayout = () => { projections++ }
const dir = path.resolve(process.argv[2])
registerHooks({ load(url, context, next) {
    const res = next(url, context)
    const edits = url.endsWith('/src/array-sequence.js') ? ['if (count >= part.maximum) {', 'globalThis.visitArrayHistory(); '] :
        url.endsWith('/src/array-sequence-layout.js') ? ['function deriveSequenceLayout(output, left, right, project, ctx, prerequisite) {', ''] : null
    if (!edits) return res
    const source = Buffer.from(res.source).toString(), [needle, prefix] = edits
    assert.equal(source.split(needle).length, 2, needle)
    return { ...res, source: source.replace(needle, prefix ? prefix + needle : needle + ' globalThis.deriveArrayLayout();') }
} })
const r = await import(pathToFileURL(path.join(dir, 'src/index.js')))
const tick = () => new Promise(setImmediate), mutate = { mutationScopeDepth: 0 }
const sizes = (process.argv[3] || '50,100,200').split(',').map(Number)
const snapshot = () => [visits, projections]
const diff = (counts, start) => counts.map((v, i) => v - start[i])
async function run(route, n, mode) {
    const ctx = { execution: new r.Execution(), errorContext: route }
    const wrap = x => new r.Chain(x, ctx, mode)
    const call = (c, m, args, mut) => r.run(c, [], m, args, ctx, mut ? mutate : {})
    const gate = Promise.withResolvers()
    const expected = ['A', 'B', 'C']
    const a = route === 'reverse' ? wrap(call(wrap(expected.slice()), 'concat', [gate.promise])) : wrap(expected.slice())
    if (route !== 'reverse') { call(a, 'splice', [1, gate.promise], true); expected.splice(1, 1) }
    let start = snapshot()
    for (let i = 0; i < n; i++) {
        if (route === 'reverse') call(a, 'reverse', [], true)
        else {
            call(a, 'push', [i], true); expected.push(i)
            if (route === 'copyWithin') { call(a, 'copyWithin', [0, 1], true); expected.copyWithin(0, 1) }
            else { call(a, 'fill', [i, -1], true); expected.fill(i, -1) }
        }
    }
    const issue = diff(snapshot(), start); start = snapshot()
    gate.resolve(route === 'reverse' ? ['D'] : 1)
    if (route === 'reverse') { expected.push('D'); if (n % 2) expected.reverse() }
    await tick()
    const delivery = diff(snapshot(), start); start = snapshot()
    assert.deepEqual(await r.export(a, [], ctx), expected)
    r.assignPath(a, [], [], ctx)
    await tick()
    const readRelease = diff(snapshot(), start)
    console.log(JSON.stringify({ route, n, mode, issue, delivery, readRelease }))
}
for (const n of sizes) for (const route of ['reverse','copyWithin','fill']) await run(route, n, r.CHAIN_MODE.Unordered)
console.log('counts per phase [clipped-edge loop visits, derived layouts]')
