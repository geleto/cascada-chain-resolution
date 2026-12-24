import assert from 'node:assert/strict'
import {K,world,watch,tick} from './public.mjs'
const take=()=>{const c=globalThis.workCounts;globalThis.workCounts=Object.create(null);return c??{}}
const measuring=globalThis.workCounts!==undefined
for(const shape of ['literal','copy','open'])
for(const mode of [K.CHAIN_MODE.Sequential,K.CHAIN_MODE.Unordered])
for(const n of [4,16,64]) {
 const w=world(mode),data=Promise.withResolvers(),tail=Promise.withResolvers(),dep=Promise.withResolvers()
 const independent=watch(w.read(w.chain(dep.promise)))
 const base=w.chain(['A',data.promise]);let source=base
 if(shape==='copy')source=w.chain(w.call(base,'slice',[]))
 if(shape==='open')source=w.chain(w.call(base,'concat',[tail.promise]))
 take();const cursors=Array.from({length:n},()=>K.iterate(source,[],w.op('cursor'),{windowEnd:1,metadata:['index0']}))
 const issue=take()
 const first=await Promise.all(cursors.map(c=>c.next()))
 assert.deepEqual(first.map(s=>w.read(s.value)),new Array(n).fill('A'))
 const delivered=take()
 await Promise.all(cursors.slice(0,n/2).map(c=>c.return()))
 const closed=take(), active=cursors.slice(n/2)
 for(const c of active)c.setWindow(1,3)
 const seconds=await Promise.all(active.map(c=>c.next()))
 const pending=seconds.map(s=>watch(w.read(s.value)))
 assert(pending.every(p=>p.status==='waiting'))
 const pull2=take()
 data.resolve('B');tail.resolve(['C']);await tick()
 assert.deepEqual(await Promise.all(pending.map(r=>r.done)),new Array(n/2).fill('B'))
 const settlement=take()
 let count=0
 for(const c of active){
   for(;;){const s=await c.next();if(s.done)break;assert.equal(w.read(s.value),'C');count++}
   await c.return()
 }
 assert.equal(count,shape==='open'?n/2:0)
 assert.equal(independent.status,'waiting')
 const drain=take()
 if(measuring){
   assert.equal(delivered.itemHolderAlloc,n)
   assert.equal(closed.cursorReleased,n/2)
   assert.equal(pull2.itemHolderAlloc,n/2)
   assert.equal(drain.itemHolderAlloc??0,count)
   if(shape==='open'&&mode===2)assert(delivered.joinedNext>0)
   if(mode===1)assert(delivered.bind>0)
 }
 console.log(JSON.stringify({shape,mode,n,output:n+n/2+count,issue,delivered,closed,pull2,settlement,drain}))
 dep.resolve('done');await independent.done
}