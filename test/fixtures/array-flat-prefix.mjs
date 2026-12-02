import assert from 'node:assert/strict'
import * as r from '../../src/index.js'
import {OrderedThenable} from '../ordered-thenable.js'
import {assertGraph} from '../graph-oracle.js'
import {createRandom} from '../native-equivalence-support.js'
const tick=()=>new Promise(setImmediate),watch=v=>{const s={pending:true};if(v?.then)v.then(value=>Object.assign(s,{pending:false,value}),error=>Object.assign(s,{pending:false,error}));else Object.assign(s,{pending:false,value:v});return s}
const failures=[],counts={programs:0,prefixes:0,finals:0},seeds=Number(process.env.CASCADA_SEQUENCE_SEEDS??64)
assert(Number.isInteger(seeds)&&seeds>0)
for(let seed=1;seed<=seeds;seed++)for(const mode of [1,2])for(const delivery of ['native','ordered'])for(const depth of [3,5,8]){
 const random=createRandom(0xf1a78000+seed),rand=n=>Math.floor(random()*n)
 const actual=Array.from({length:4},()=>[]),model=Array.from({length:4},()=>[]),gates=[],symbols=new Set()
 for(let ni=0;ni<4;ni++)for(let ki=0;ki<3;ki++){
  const choice=rand(7),value=choice<4?actual[choice]:choice===4?ni:choice===5?[]:undefined,mv=choice<4?model[choice]:choice===4?ni:choice===5?[]:undefined
  if(choice===6){actual[ni].length++;model[ni].length++;continue}
  if(rand(3)===0){const g=delivery==='native'?Promise.withResolvers():new OrderedThenable(),s=Symbol('pending');symbols.add(s);actual[ni][ki]=g.promise??g;model[ni][ki]=s;gates.push({g,value,mv,ni,ki,s})}
  else{actual[ni][ki]=value;model[ni][ki]=mv}
 }
 // Always enter finite capture before at least one independent leaf settles.
 const extra=delivery==='native'?Promise.withResolvers():new OrderedThenable(),last=Symbol('tail');symbols.add(last)
 actual[0].unshift('A',actual[0]);model[0].unshift('A',model[0]);for(const g of gates)if(g.ni===0)g.ki+=2
 actual[0].push(extra.promise??extra);model[0].push(last);gates.push({g:extra,value:[],mv:[],ni:0,ki:model[0].length-1,s:last})
 const ctx={execution:new r.Execution(),errorContext:'partial finite differential'},wrap=v=>new r.Chain(v,ctx,mode)
 const source=wrap([actual[0]]),out=wrap(r.run(source,[],'flat',[depth],ctx,{}))
 const order=[...gates.keys()];if(seed%2)order.reverse()
 for(let phase=0;phase<=order.length;phase++){
  await tick();const flat=[model[0]].flat(depth),stop=flat.findIndex(v=>symbols.has(v)),prefix=flat.slice(0,Math.min(stop<0?flat.length:stop,48)),observed=prefix.map((v,i)=>watch(r.lookupPath(out,[i],ctx)))
  await tick()
  for(let i=0;i<prefix.length;i++){
   counts.prefixes++;const expected=prefix[i],s=observed[i],ok=!s.pending&&!s.error&&(Array.isArray(expected)?typeof s.value==='object'&&!r.isPoisonError(s.value):Object.is(s.value,expected))
   if(!ok&&failures.length<16)failures.push({seed,mode,delivery,depth,phase,index:i,expected:Array.isArray(expected)?'array':expected,actual:s.pending?'pending':s.error?String(s.error):s.value})
  }
  if(phase<order.length){const g=gates[order[phase]];model[g.ni][g.ki]=g.mv;symbols.delete(g.s);g.g.resolve(g.value)}
 }
 const exported=watch(r.export(out,[],ctx));await tick();await tick();counts.finals++
 try{if(exported.pending)throw Error('final pending');if(exported.error)throw exported.error;assertGraph(exported.value,[model[0]].flat(depth))}catch(error){if(failures.length<16)failures.push({seed,mode,delivery,depth,stage:'final',error:String(error)})}
 counts.programs++;if(failures.length>=16)break
}
assert.deepEqual(failures, [])
assert.equal(counts.programs, seeds*12)
assert(counts.prefixes >= seeds*12)
console.log(JSON.stringify(counts))
