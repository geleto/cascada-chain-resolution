import path from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
const root = process.env.ARRAY_REVIEW_SOURCE ?? fileURLToPath(new URL('../source/',import.meta.url))
const {instrumentRuntime} = await import(pathToFileURL(path.join(root,'test/runtime-transform.js')))
const start = 'const ctx = this.operationContext, first = ArrayView.prefixLength(value, ctx)'
const cut = 'const first = this.occurrences?.firstUnread ?? this.index'
const handoff = 'const remaining = suffix.view ??= ArrayView.captureAfterPrefix(this.array, ctx)'
const loaded = instrumentRuntime(new Map([['iterate.js', [
  [start, start + '\n        globalThis.recordCursorFact("capture", first, !!requireMeta(value, ctx).arrayRange, !!ArrayView.region(value, ctx))'],
  [cut, cut + '\n        globalThis.recordCursorFact("release", prefix, first)'],
  [handoff, handoff + '\n            globalThis.recordCursorFact("handoff", prefix, first)'],
]]]))
const {r,context,chain,run,gate,receipt,assert} = await import('./lib.mjs')
await receipt('cursor-shape-trace',async(test,report)=>{
  report.rows=[]
  for(const mode of [1,2])for(const shape of ['receiver','argument'])await test('published cursor',[mode,shape].join('/'),async()=>{
    const trace=[]
    globalThis.recordCursorFact=(...event)=>trace.push(event)
    const ctx=context(shape), tail=gate('native'), slots=['old']
    const base=chain(shape==='receiver'?slots:[],ctx,mode)
    const a=chain(run(base,'concat',shape==='receiver'?[tail.val]:[slots,tail.val],ctx),ctx,mode)
    const token=r.externalState({key:'edited'})
    r.assignPath(a,[0],token,ctx)
    const cursor=r.iterate(a,[],ctx,{windowEnd:1,metadata:['index0']})
    const item=await cursor.next()
    assert.equal(await item.metadata.index0,0)
    assert.equal(await r.lookupPath(item.value,[],ctx),token)
    r.assignPath(item.value,[],null,ctx)
    r.assignPath(a,[],null,ctx)
    r.assignPath(base,[],null,ctx)
    report.rows.push({mode,shape,trace:[...trace]})
    assert.equal(trace.find(x=>x[0]==='capture')[1],shape==='receiver'?1:0)
    assert.equal(trace.some(x=>x[0]==='handoff'),shape==='receiver')
    assert((await cursor.return()).done)
    tail.resolve([])
  })
  loaded('published storage routes')
})
