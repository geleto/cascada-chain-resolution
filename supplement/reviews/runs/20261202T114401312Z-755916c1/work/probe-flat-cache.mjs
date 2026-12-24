import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual as eq} from 'node:util';
const checkout=path.resolve(process.argv[2]), plain=process.argv[3]==='plain';
const url=f=>pathToFileURL(path.join(checkout,f));
const counts={};globalThis.flatCacheHit=k=>counts[k]=(counts[k]??0)+1;
const {instrumentRuntime}=await import(url('test/runtime-transform.js'));
const anchors=[['function invalidate(first) {','invalidate'],['function firstChange(changes) {','firstChange'],['function project(record, budget, spent, ancestry) {','project'],['function build(record, budget, spent, ancestry, key) {','build'],['function captureFlatInput(array, ctx, inspect) {','capture'],['function finiteCycle(array, budget, spent) {','finiteCycle']];
const calibrated=plain?undefined:instrumentRuntime([['array-flat-stream.js',[
 ...anchors.map(([s,k])=>[s,s+`globalThis.flatCacheHit('${k}');`]),
 ['const change = {}',"const change = {};globalThis.flatCacheHit('multiChange');"],
 ['if (change.done) continue',"if (change.done) continue;globalThis.flatCacheHit('effectiveInvalidation');"],
 ['if (exact) {',"if (exact) {globalThis.flatCacheHit('exactHit');"],
 ['requireDepth(ancestry, deep.height + 1, deep.change)',"globalThis.flatCacheHit('deepHit');requireDepth(ancestry, deep.height + 1, deep.change)"],
]]],true,url('src/'));
const r=await import(url('src/index.js'));
const {ready,OrderedThenable}=await import(url('test/ordered-thenable.js'));
const tick=()=>new Promise(setImmediate),flush=async()=>{await tick();await tick()};
const observe=v=>{const s={state:'pending'};Promise.resolve(v).then(value=>Object.assign(s,{state:'value',value}),error=>Object.assign(s,{state:'error',error}));return s};
const errors=v=>v instanceof r.CompoundPoisonError?v.errors.flatMap(errors):[v];
function encode(v,seen=new Map()){
 if(r.isPoisonError(v))return {error:[...new Set(errors(v).map(e=>e.kind))].sort()};
 if(v===undefined)return {undefined:true};
 if(!v||typeof v!=='object')return v;
 if(seen.has(v))return {ref:seen.get(v)};
 const id=seen.size;seen.set(v,id);
 if(Array.isArray(v))return {id,array:Array.from({length:v.length},(_,i)=>Object.hasOwn(v,i)?encode(v[i],seen):{hole:true})};
 return {id,object:Object.fromEntries(Object.keys(v).sort().map(k=>[k,encode(v[k],seen)]))};
}
const bad=[],rows=[];const check=(c,key,pass,actual)=>{if(!pass)bad.push({c,key,actual})};
function graph(c,inputs){
 const shared=['S',inputs?.[0],inputs?.[1]],ancestor=['A',shared],other=['B',[shared]];
 if(!inputs){shared[1]=c.cycle?ancestor:['H'];shared[2]=[['Q',{tag:'leaf'}]]}
 return {shared,ancestor,other,root:c.reverse?[other,ancestor]:[ancestor,other]};
}
function logical(c){return graph(c).root.flat(c.depth)}
function infinityModel(c){
 const root=graph(c).root,out=[];
 function visit(a,ancestry){for(const v of a){if(Array.isArray(v)){if(ancestry.has(v))out.push('#cycle');else visit(v,new Set([...ancestry,v]))}else out.push(v)}}
 visit(root,new Set([root]));return out;
}
async function execute(c){
 const ctx={execution:new r.Execution(),errorContext:'two-root shared flat'},wrap=v=>new r.Chain(v,ctx,c.mode),clear=a=>r.assignPath(a,[],null,ctx);
 const gates=[0,1].map(()=>c.delivery==='ordered'?new OrderedThenable():Promise.withResolvers());
 const deferred=['native','ordered'].includes(c.delivery);
 const g=graph(c,deferred?gates.map(g=>g.promise??g):undefined);
 if(c.delivery==='sync'){g.shared[1]=ready(g.shared[1]);g.shared[2]=ready(g.shared[2])}
 const base=wrap(g.root),out=wrap(r.run(base,[],'flat',[c.depth],ctx,{}));
 const wantedFirst=c.reverse?'B':'A',early=c.observer!=='fresh'?observe(r.lookupPath(out,[0],ctx)):undefined;
 let cursor,step,closed;
 if(c.observer==='both'){
  cursor=r.iterate(out,[],ctx,{windowEnd:1,metadata:['index0'],onSkip(_a,end){cursor.setWindow(end,end+1)}});
  step=observe(cursor.next());closed=observe(cursor.return());
 }
 const state=observe(r.export(out,[],ctx)),exact=observe(r.getErrors(out,[],ctx));
 await flush();
 if(deferred){
  check(c,'initial-progress',c.mode===0&&c.depth>2?early?.state!=='value':!early||early.state==='value'&&early.value===wantedFirst,early);
  check(c,'required-whole-wait',state.state==='pending',state.state);
  gates[c.order].resolve(c.order===0?(c.cycle?g.ancestor:['H']):[['Q',{tag:'leaf'}]]);
  await flush();
  const fresh=c.observer!=='early'?observe(r.lookupPath(out,[0],ctx)):undefined;await flush();
  check(c,'refined-prefix',c.mode===0&&c.depth>2?(!early||early.state==='pending')&&(!fresh||fresh.state==='pending'):(!early||early.value===wantedFirst)&&(!fresh||fresh.value===wantedFirst),{early,fresh});
  check(c,'remaining-discovery',state.state==='pending',state.state);
  gates[1-c.order].resolve(c.order===1?(c.cycle?g.ancestor:['H']):[['Q',{tag:'leaf'}]]);
 }
 await flush();
 const cycle=c.cycle&&c.depth===Infinity;
 if(!cycle){check(c,'finite-and-healthy-values',state.state==='value'&&eq(encode(state.value),encode(logical(c))),{state:state.state,value:encode(state.value),expected:encode(logical(c))});check(c,'healthy-exact',exact.state==='value'&&exact.value===null,{state:exact.state,value:encode(exact.value)})}
 else {
  check(c,'cycle-exact',exact.state==='value'&&errors(exact.value).every(e=>e.kind===r.ERROR_KIND.InvalidArrayOperation),{state:exact.state,value:encode(exact.value)});
  if(c.mode!==0){
   const model=infinityModel(c),length=observe(r.lookupPath(out,['length'],ctx));await flush();
   check(c,'cycle-width',length.state==='value'&&length.value===model.length,{length,model});
   const actual=[];
   for(let i=0;i<model.length;i++){
    if(c.mode===1)await r.repairPath(out,[i],ctx);
    const value=await r.lookupPath(out,[i],ctx);actual.push(r.isPoisonError(value)?'#cycle':typeof value==='object'?await r.export(wrap(value),[],ctx):value);
   }
   check(c,'cycle-survivors-after-repair',eq(actual,model),{actual,model});
  }else check(c,'complete-cycle-root',state.state==='value'&&r.isPoisonError(state.value),state.state);
 }
 if(step){check(c,'issued-step-close',closed.state==='value'&&step.state===(cycle&&c.mode===0?'error':'value')&&(cycle&&c.mode===0||!step.value.done&&r.lookupPath(step.value.value,[],ctx)===wantedFirst),{closed,step:step.state});if(step.value?.value)clear(step.value.value);check(c,'post-close', (await cursor.next()).done===true,'closed next')}
 clear(out);clear(base);rows.push(c);
}
for(const mode of[0,1,2])for(const depth of[2,3,5,Infinity])for(const reverse of[false,true])for(const cycle of[false,true])for(const delivery of['ready','sync','native','ordered'])for(const order of[0,1])for(const observer of['early','fresh','both'])await execute({mode,depth,reverse,cycle,delivery,order,observer});
calibrated?.('shared cache anchors');
const point=(area,expected,keys)=>{const failures=bad.filter(x=>keys.includes(x.key));return{area,expected,actual:JSON.stringify({programs:rows.length,failures:failures.length,samples:failures.slice(0,8)}),pass:!failures.length}};
console.log(JSON.stringify({checkout,points:{
 'shared-cache-prefix':point('progress','Streaming prefix readers progress independently; Complete prefix retains required whole-result gate',['initial-progress','refined-prefix']),
 'shared-cache-held-opposite':point('progress','Whole export waits while a required root remains unclassified',['required-whole-wait','remaining-discovery']),
 'shared-cache-ready-equivalence':point('representation and identity','Finite and healthy unlimited flattening match native output including repeated aliases and retained cycles',['finite-and-healthy-values','healthy-exact']),
 'shared-cache-cycle-ancestry':point('ordering and repair','Unlimited recursion cuts each active edge, retains exact failure kind and preserves each survivor after repair',['cycle-exact','cycle-width','cycle-survivors-after-repair','complete-cycle-root']),
 'shared-cache-issued-cursor':point('method and cursor surface','Issued one-credit pull survives early close and post-close next ends',['issued-step-close','post-close']),
 'shared-cache-branch-counts':{area:'work',expected:plain?'Uninstrumented semantic control':'Multiple first-change roots, shared reuse, invalidation and finite cycle paths all execute',actual:JSON.stringify(counts),pass:plain||['multiChange','effectiveInvalidation','deepHit','finiteCycle'].every(k=>counts[k]>0)}
}}));

