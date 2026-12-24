import { registerHooks } from 'node:module'
import assert from 'node:assert/strict'

const [revision, shape, payload, size = '450'] = process.argv.slice(2)
const counts = {}
let issuing = false
globalThis.followupCount = name => { if (issuing) counts[name] = (counts[name] ?? 0) + 1 }
registerHooks({ load(url, ctx, next) {
    const loaded = next(url, ctx)
    let source = String(loaded.source).replaceAll('\r\n', '\n')
    function replace(anchor, value) {
        assert.equal(source.split(anchor).length, 2, anchor)
        source = source.replace(anchor,value)
    }
    function count(anchor, name) { replace(anchor,anchor+"\n        globalThis.followupCount('"+name+"')") }
    if (url.endsWith('/src/array-sequence.js')) {
        count('function concatSequence(left, right, ctx, trackPrefix) {','concatCalls')
        const anchor='if (left.parts?.[1].node && right.node)'
        replace(anchor,"if (left.parts?.[1].node && right.node) globalThis.followupCount('tailFolds')\n    "+anchor)
        count('class ConcatWidths {\n    constructor(left, right, ctx) {','widthBlocks')
    } else if (url.endsWith('/src/array-region.js')) {
        count('static open(sequence, head, ctx, borrowed) {','regionsOpened')
    } else if (url.endsWith('/src/operation-result.js')) {
        count('function returnPendingResult(operationContext, result, onFulfilled) {','pendingPublicResults')
    } else return loaded
    return { ...loaded, source }
} })

const r = await import(new URL('../'+revision+'/src/index.js',import.meta.url))
const n=Number(size), ctx={execution:new r.Execution(),errorContext:'tail instrumentation'},mut={mutationScopeDepth:0}
const width=Promise.withResolvers(),signals=[]
const target=new r.Chain(shape==='open'?['A','B','C']:['A','C'],ctx)
if(shape==='open')r.run(target,[],'splice',[1,width.promise],ctx,mut)
issuing=true
for(let i=0;i<n;i++){
    let item=i
    if(payload==='pending'){const d=Promise.withResolvers();signals.push(d);item=d.promise}
    r.run(target,[],'push',[item],ctx,mut)
}
issuing=false
for (let i=signals.length-1;i>=0;i--)signals[i].resolve(i)
width.resolve(1)
assert.deepEqual(await r.export(target,[],ctx),['A','C',...Array.from({length:n},(_,i)=>i)])
console.log(JSON.stringify({revision,shape,payload,n,counts}))
