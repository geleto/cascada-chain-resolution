const r = await import(process.env.AUDIT_RUNTIME ?? '../repo/src/index.js');
import { ready, rejected } from '../repo/test/ordered-thenable.js';
import assert from 'node:assert/strict';
export { r, ready, rejected, assert };
export const modes = Object.entries(r.CHAIN_MODE);
export const tick = () => new Promise(setImmediate);
export const mutation = {mutationScopeDepth:0};
export function context(label='audit') {return {execution:new r.Execution(),errorContext:label};}
export function observe(value) {
  const o={state:'pending'};
  if (value && typeof value.then==='function') value.then(v=>{o.state='fulfilled';o.value=v},e=>{o.state='rejected';o.value=e});
  else {o.state='fulfilled';o.value=value;}
  return o;
}
export function normalize(v, seen=new Map()) {
  if (r.isPoisonError(v)) return {poison:v.kind,source:v.errorContext,cause:v.cause?.message,errors:v.errors?.map(x=>normalize(x)).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)))};
  if (typeof v==='number' && !Number.isFinite(v)) return String(v);
  if (v===undefined) return {undefined:true};
  if (typeof v==='symbol') return {symbol:v.description};
  if (v===null || typeof v!=='object') return v;
  if(seen.has(v)) return {ref:seen.get(v)};
  seen.set(v,seen.size);
  if(Array.isArray(v))return {array:v.length,slots:Array.from({length:v.length},(_,i)=>Object.hasOwn(v,i)?normalize(v[i],seen):{hole:true})};
  return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,normalize(x,seen)]));
}
export function status(o) {return o.state==='pending'?{state:o.state}:{state:o.state,value:normalize(o.value)};}
export async function flush() {await tick(); await tick();}
export function checkSettled(o,label) {assert.notEqual(o.state,'pending',label); assert.equal(o.state,'fulfilled',label); return o.value;}
