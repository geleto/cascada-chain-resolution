import assert from 'node:assert/strict'
import {K,world,tick,watch} from './public.mjs'
if(!global.gc)throw Error('Use --expose-gc')
async function collect(){for(let i=0;i<10;i++){await tick();global.gc();await tick()}}
function prepare(mode,lag,shape){
 const w=world(mode),gate=Promise.withResolvers()
 const independent=watch(w.read(w.chain(gate.promise)))
 let victim={tag:'old'}
 const weak=new WeakRef(victim)
 let a=w.chain([victim,gate.promise])
 if(shape==='copy')a=w.chain(w.call(a,'slice',[]))
 const cursor=K.iterate(a,[],w.op('cursor'),{windowEnd:1})
 if(!lag)cursor.return()
 K.assignPath(a,[0],{tag:'new'},w.op('write'))
 K.assignPath(a,[],['new root',gate.promise],w.op('retire'))
 victim=undefined;a=undefined
 return {w,gate,independent,weak,cursor}
}
async function readOld(o){
 const s=await o.cursor.next()
 const value=o.w.read(s.value)
 assert.equal(value.tag,'old');assert.equal(value,o.weak.deref())
 await o.cursor.return()
}
for(const mode of [1,2])for(const shape of ['physical','copy'])for(const lag of [false,true]){
 const o=prepare(mode,lag,shape)
 await collect()
 const before=Boolean(o.weak.deref())
 if(lag)await readOld(o)
 await collect()
 const after=Boolean(o.weak.deref())
 assert.equal(o.independent.status,'waiting')
 console.log(JSON.stringify({mode,shape,lag,aliveBeforeRead:before,aliveAfterClose:after,unrelated:o.independent.status}))
 assert.equal(before,lag);assert.equal(after,false)
 o.gate.resolve('done');await o.independent.done
}