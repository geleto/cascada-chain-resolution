import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
const counts={}
globalThis.studyScalar=(p,v)=>{
    const bucket=JSON.stringify({has:Boolean(v),present:v?.present,promiseBacked:v?.promiseBacked,transition:Boolean(v?.transition),pendingPresence:Boolean(v?.pendingPresence),ownFailure:Boolean(v?.ownFailure),role:v?.role,discoveryBlocked:Boolean(v?.discoveryBlocked),capturePresent:p.present,captureRole:p.role,captureOwn:Boolean(p.ownFailure),captureDis:Boolean(p.discoveryBlocked),captureType:typeof p.value,valueType:typeof v?.value,valuePromise:v?.value instanceof Promise,copied:Boolean(v?.copiedDelivery),publication:Boolean(v?.publication)})
    counts[bucket]=(counts[bucket]??0)+1
}
registerHooks({load(url,context,next){
    const mod=next(url,context)
    if(!url.endsWith('/src/array-layout.js'))return mod
    const s=String(mod.source),mark='const p = node.placement, v = p.sourceVersion'
    assert.equal(s.split(mark).length,2)
    return {...mod,source:s.replace(mark,mark+'\n        globalThis.studyScalar(p,v)')}
}})
await import('./lifecycle.mjs')
console.log(JSON.stringify(counts))
