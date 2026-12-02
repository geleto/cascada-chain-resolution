import assert from 'node:assert/strict'
import {instrumentRuntime} from '../runtime-transform.js'
let visits=0;globalThis.flatGraphVisit=()=>{if(process.env.CASCADA_FLAT_PREFIX_NOOP_COUNTER!=="1")visits++}
const check=instrumentRuntime([['array-flat.js',[
 ['function visit(node) {','$& globalThis.flatGraphVisit();'],
 ['const record = node.parts[index]','$&; globalThis.flatGraphVisit();'],
 ['const word = substitute(','globalThis.flatGraphVisit(); $&']
]]],process.env.CASCADA_WORK_NOOP_LOADER!=='1')
const r=await import('../../src/index.js');check('partial finite work requires its runtime counter loader')
const rows=[]
for(const shape of ['scalar','empty','nested','cycle','shared-cycle'])for(const n of [12,24,48]){
 const gates=Array.from({length:n},()=>Promise.withResolvers()),tail=Promise.withResolvers(),a=['A'];a.push(a,...gates.map(g=>g.promise),tail.promise)
 const ctx={execution:new r.Execution(),errorContext:'partial finite work'},wrap=x=>new r.Chain(x,ctx,2),common=[];common.push(common)
 visits=0;const out=wrap(r.run(wrap([a]),[],'flat',[4],ctx,{})),issue=visits
 for(const gate of gates){let value=shape==='scalar'?1:shape==='empty'?[]:shape==='nested'?[[1]]:shape==='shared-cycle'?common:[];if(shape==='cycle')value.push(value);gate.resolve(value);await new Promise(setImmediate)}
 const partial=visits;assert.equal(await r.lookupPath(out,[1],ctx),'A');tail.resolve([]);await new Promise(setImmediate)
 const result=await r.export(out,[],ctx);assert(Array.isArray(result));rows.push({shape,n,issue,partial,total:visits,length:result.length})
}
const failed=[];for(const shape of [...new Set(rows.map(x=>x.shape))]){const group=rows.filter(x=>x.shape===shape);for(let i=1;i<group.length;i++)if(group[i].partial>group[i-1].partial*2.7+64)failed.push({shape,counts:group.map(x=>x.partial)})}
assert(visits>0, 'Partial finite work must count executed graph work')
assert.deepEqual(failed, [])
console.log(JSON.stringify({cases:rows.length,rows}))
