import { registerHooks } from 'node:module'
import assert from 'node:assert/strict'

const trace = Object.create(null)
let active = 'setup'
globalThis.studyCount = name => {
    const counters = trace[active] ??= Object.create(null)
    counters[name] = (counters[name] ?? 0) + 1
}
globalThis.studySetStage = stage => { active = stage }
registerHooks({load(url, context, next) {
    const mod = next(url, context)
    if (!url.endsWith('.js') && !url.endsWith('/probes/lifecycle.mjs')) return mod
    let src = String(mod.source)
    function patch(anchor, revised) {
        assert.equal(src.split(anchor).length, 2, url + ' ' + anchor)
        src = src.replace(anchor, revised)
    }
    function first(anchor, name) { patch(anchor, anchor + "\n        globalThis.studyCount('" + name + "')") }
    if (url.endsWith('/probes/lifecycle.mjs')) {
        for (const name of ['issue','partial','settle','check','release'])
            patch("stage='" + name + "';", "stage='" + name + "';globalThis.studySetStage(stage);")
    } else if (url.endsWith('/src/array-region.js')) {
        const anchor = 'storedPlacements(head, (index, p) => transferPlacement(p, region.producers, String(index), ctx, undefined, undefined, false))'
        patch(anchor, "storedPlacements(head, (index, p) => { globalThis.studyCount('prefixTransfer'); transferPlacement(p, region.producers, String(index), ctx, undefined, undefined, false) })")
        first('finishLayout(node) {','finishRegion')
        first('publish(node) {','publishRegion')
        first('versionAt(index, delivered) {','pointGateLookup')
    } else if (url.endsWith('/src/array-layout.js')) {
        patch('for (let offset = 0; offset < part.length; offset++) visit(index + offset, part.placement)',
            "for (let offset = 0; offset < part.length; offset++) { globalThis.studyCount('storedSlot'); visit(index + offset, part.placement) }")
        first('function fixedPayloads(node, ctx) {','fixedPayloadVisit')
        if (src.includes('function settledScalarLayout(')) {
            const anchor = src.match(/function settledScalarLayout\([^\n]*\) \{/)[0]
            first(anchor,'scalarProjectionVisit')
        }
        first('function followFixedChildren(node, receive, offset = 0) {','followFixedVisit')
        patch('if (copies.has(part) || include && !include(part)) return',
            "globalThis.studyCount('placementCountVisit'); if (copies.has(part) || include && !include(part)) return")
    } else if (url.endsWith('/src/array-sequence.js')) {
        first('function protect(node) {','retainLayoutVisit')
        first('function drop(node) {','releaseLayoutVisit')
    } else return mod
    return {...mod,source:src}
}})
await import('./lifecycle.mjs')
console.log(JSON.stringify({bundle:process.argv[2],name:process.argv[3],n:Number(process.argv[4]),trace}))
