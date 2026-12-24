import path from 'node:path';
import { pathToFileURL } from 'node:url';
const checkout = process.argv[2];
const r = await import(pathToFileURL(path.join(checkout, 'src/index.js')));
const { ready, OrderedThenable } = await import(pathToFileURL(path.join(checkout, 'test/ordered-thenable.js')));
const tick = () => new Promise(resolve => setImmediate(resolve));
const unknown = Symbol('unknown');
const points = {}, failures = [], stats = { cases: 0, progress: 0, waits: 0, final: 0, snapshots: 0 };
const equal = (a,b) => Object.is(a,b);
function model(a, method, needle, from) {
  const n = a.length, back = method === 'lastIndexOf';
  let start = from === undefined ? back ? n-1 : 0 : from < 0 ? Math.max(back ? -1 : 0,n+from) : from;
  if (back) start = Math.min(start,n-1);
  let pending = false;
  for (let i = start; back ? i >= 0 : i < n; i += back ? -1 : 1) {
    if (method !== 'includes' && !(i in a)) continue;
    if (a[i] === unknown) { if (method !== 'includes') return 'pending'; pending = true; continue; }
    const match = method === 'includes' ? equal(a[i],needle) || a[i] === needle : a[i] === needle;
    if (match) return method === 'includes' ? true : i;
  }
  return pending ? 'pending' : method === 'includes' ? false : -1;
}
function watch(value) {
  const state = { result: 'pending', sync: !(value && typeof value.then === 'function') };
  if (state.sync) state.result = value;
  else value.then(v => state.result=v, e => {state.result={reject:String(e)};});
  return state;
}
function fail(stage, spec, expected, actual) { failures.push({stage, ...spec, expected, actual}); }
for (const mode of [r.CHAIN_MODE.Complete,r.CHAIN_MODE.Sequential,r.CHAIN_MODE.Unordered])
for (const representation of ['direct','slice','reverse-twice'])
for (const side of ['front','rear'])
for (const delivery of ['ready','sync','native','ordered'])
for (const needle of [undefined,'M','Z'])
for (const method of ['includes','indexOf','lastIndexOf'])
for (const from of [undefined,0,2,-2,5]) {
  const spec = {mode,representation,side,delivery,needle:needle===undefined?'undefined':needle,method,from:from??'default'};
  const ctx = {execution:new r.Execution(),errorContext:{}}, gate = delivery === 'ordered' ? new OrderedThenable() : Promise.withResolvers();
  const finalValue = 'M', pending = delivery === 'native' || delivery === 'ordered';
  const input = delivery === 'ready' ? finalValue : delivery === 'sync' ? ready(finalValue) : delivery === 'ordered' ? gate : gate.promise;
  const values = side === 'front' ? [input,,undefined,'M'] : ['M',,undefined,input];
  const expectedArray = side === 'front' ? [pending?unknown:finalValue,,undefined,'M'] : ['M',,undefined,pending?unknown:finalValue];
  let owner = new r.Chain(r.import(values,ctx),ctx,mode);
  if (representation === 'slice') {
    const next = new r.Chain(r.run(owner,[],'slice',[],ctx,{}),ctx,mode); r.assignPath(owner,[],null,ctx); owner=next;
  } else if (representation === 'reverse-twice') {
    const next = new r.Chain(r.run(owner,[],'reverse',[],ctx,{}),ctx,mode); r.assignPath(owner,[],null,ctx);
    owner = new r.Chain(r.run(next,[],'reverse',[],ctx,{}),ctx,mode); r.assignPath(next,[],null,ctx);
  }
  const saved = r.capturePath(owner,[],ctx,mode);
  const args = from === undefined ? [needle] : [needle,from];
  const before = watch(r.run(owner,[],method,args.slice(),ctx,{}));
  // Write after capturing the search, while its candidate can still be pending.
  const changedAt = side === 'front' ? 0 : 3;
  r.assignPath(owner,[changedAt],'NEW',ctx);
  const afterArray = expectedArray.slice(); afterArray[changedAt]='NEW';
  const after = watch(r.run(owner,[],method,args.slice(),ctx,{}));
  const historical = watch(r.run(saved,[],method,args.slice(),ctx,{}));
  await tick();
  const want = model(expectedArray,method,needle,from), wantAfter = model(afterArray,method,needle,from);
  stats.cases++;
  if (want === 'pending') stats.waits++; else stats.progress++;
  if (!equal(before.result,want)) fail('held',spec,want,before.result);
  if (!equal(historical.result,want)) fail('historical-held',spec,want,historical.result);
  if (!equal(after.result,wantAfter)) fail('live-write',spec,wantAfter,after.result);
  if (!pending && !before.sync) fail('sync-first',spec,want,'Promise');
  if (pending) gate.resolve(finalValue);
  await tick();
  const settled = expectedArray.map(v=>v===unknown?finalValue:v);
  const finalExpected = model(settled,method,needle,from);
  if (!equal(before.result,finalExpected)) fail('final',spec,finalExpected,before.result); else stats.final++;
  if (!equal(historical.result,finalExpected)) fail('historical-final',spec,finalExpected,historical.result); else stats.snapshots++;
  r.assignPath(owner,[],null,ctx); r.assignPath(saved,[],null,ctx);
}
const selected = stages => failures.filter(f=>stages.includes(f.stage));
for (const [key,area,stages,expected] of [
  ['sparse-required-progress','progress',['held','historical-held','sync-first'],'All eligible matches and directional decisions complete; possible earlier candidates wait'],
  ['captured-search-before-write','ordering and repair',['live-write','final','historical-final'],'Earlier searches preserve captured candidates; later owner search observes the write'],
  ['hole-versus-undefined','representation and identity',['final','historical-final'],'Sparse holes and present undefined follow each search method across native/copy layouts']]) {
  const bad=selected(stages); points[key]={area,expected,actual:JSON.stringify({...stats,failures:bad.slice(0,30),failureCount:bad.length}),pass:!bad.length};
}
console.log(JSON.stringify({checkout,points}));
