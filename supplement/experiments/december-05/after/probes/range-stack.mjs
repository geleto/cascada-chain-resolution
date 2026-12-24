import { registerHooks } from 'node:module'
registerHooks({load(url, context, next) {
    const result=next(url,context)
    if (!url.endsWith('/test/fixtures/array-history-depth.mjs')) return result
    const source=String(result.source)
    return {...result, source:source.replace('function history(method, mode) {', 'function history(method, mode) { Error.stackTraceLimit = 85;').replace('rangeDepth += delta;', "rangeDepth += delta; if (rangeDepth === 8 && !globalThis.traced) { globalThis.traced=true; console.log(new Error('range depth').stack); }")}
}})
