import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
const checkout=path.resolve(process.argv[2]);
const load=rel=>import(pathToFileURL(path.join(checkout,rel)).href);
const r=await load('src/index.js');
const {ready,OrderedThenable}=await load('test/ordered-thenable.js');
const tick=()=>new Promise(setImmediate);
const settle=async()=>{for(let i=0;i<4;i++)await tick()};
function deferred(kind){if(kind==='ordered'){const p=new OrderedThenable();return {promise:p,resolve:x=>p.resolve(x)}}return Promise.withResolvers()}
function norm(v){if(r.isPoisonError(v))return {error:v.kind??v.name};if(v===undefined)return '<undefined>';if(Array.isArray(v))return Array.from({length:v.length},(_,i)=>i in v?norm(v[i]):'<hole>');if(v&&typeof v==='object')return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,norm(x)]));return v}
function observed(v){let state={status:'pending'};Promise.resolve(v).then(value=>state={status:'fulfilled',value:norm(value)},error=>state={status:'rejected',error:norm(error)});return ()=>state}
async function run({mode,receiving,target,failed,delivery,order,close}){
 const ctx={execution:new r.Execution(),errorContext:'dynamic target selection'};
 const effects=[];
 const host=new r.ContextChain({log:r.externalState({note(v){effects.push(v)}})},ctx,{log:{}});
 const root=new r.Chain({A:[4,,2],B:[3,1],tag:0},ctx,mode);
 const old=r.capturePath(root,[],ctx),key=deferred(delivery),cmp=deferred(delivery);
 const comparison=failed?42:(a,b)=>a-b;
 const input=(v,d)=>delivery==='ready'?v:delivery==='sync'?ready(v):d.promise;
 const direct=r.run(root,[input(target,key)],'sort',[input(comparison,cmp)],ctx,{mutationScopeDepth:1,firstDynamicSegment:0});
 const directHolder=new r.Chain(direct,ctx,mode);
 const capture=r.capturePath(root,['A'],ctx,receiving);
 const cursor=r.iterate(capture,[],ctx,{windowEnd:1,onSkip(){}});
 const step=observed(cursor.next().then(item=>{
   if(item.done)return 'done';
   const value=r.lookupPath(item.value,[],ctx);
   return Promise.resolve(r.run(host,['log'],'note',[value],ctx,{mutationScopeDepth:1})).then(()=>value);
 }));
 const closed=close?observed(cursor.return()):undefined;
 r.assignPath(root,['tag'],9,ctx);
 const tag=observed(r.lookupPath(root,['tag'],ctx));
 const repair=observed(r.repairPath(root,[target],ctx));
 const append=observed(r.run(root,[target],'push',['P'],ctx,{mutationScopeDepth:1}));
 const output=observed(r.export(root,[],ctx));
 const previous=observed(r.export(old,[],ctx));
 const result=observed(r.export(directHolder,[],ctx));
 await settle();
 const initial={step:step(),tag:tag(),effects:[...effects],closed:closed?.()};
 if(delivery!=='ready'&&delivery!=='sync'){
   if(order==='key-first')key.resolve(target);else cmp.resolve(comparison);
   await settle();
 }
 const middle={step:step(),tag:tag(),effects:[...effects],repair:repair(),append:append()};
 if(delivery!=='ready'&&delivery!=='sync'){
   if(order==='key-first')cmp.resolve(comparison);else key.resolve(target);
   await settle();
 }
 const after={step:step(),tag:tag(),effects:[...effects],repair:repair(),append:append(),output:output(),old:previous(),result:result()};
 await cursor.return();
 return {initial,middle,after};
}
const failures=[],rows=[];
let total=0,unknown=0,independent=0,dependent=0,closure=0,old=0,references=0;
for(const mode of Object.values(r.CHAIN_MODE))for(const receiving of Object.values(r.CHAIN_MODE))for(const target of ['A','B'])for(const failed of [false,true])for(const close of [false,true]){
 const key={mode,receiving,target,failed,close};
 const reference=await run({...key,delivery:'ready',order:'key-first'});
 const expectedRoot={A:[4,'<hole>',2],B:[3,1],tag:9};
 if(!failed)expectedRoot[target]=target==='A'?[2,4,'<hole>']:[1,3];
 expectedRoot[target].push('P');
 const expectedEffects=target==='A'&&failed?[]:[target==='A'?2:4];
 if(!isDeepStrictEqual(reference.after.output,{status:'fulfilled',value:expectedRoot})||!isDeepStrictEqual(reference.after.effects,expectedEffects))failures.push({category:'ready-oracle',...key,reference,expectedRoot,expectedEffects});
 references++;
 for(const delivery of ['sync','native','ordered'])for(const order of (delivery==='sync'?['key-first']:['key-first','comparator-first'])){
   const actual=await run({...key,delivery,order});total++;
   const record=(category,ok)=>{if(!ok)failures.push({category,...key,delivery,order,reference,actual})};
   record('final-order',isDeepStrictEqual(actual.after,reference.after));
   const expectedOld={status:'fulfilled',value:{A:[4,'<hole>',2],B:[3,1],tag:0}};
   record('snapshot',isDeepStrictEqual(actual.after.old,expectedOld));old++;
   if(delivery!=='sync'){
     record('unknown-target',actual.initial.step.status==='pending'&&actual.initial.tag.status==='pending'&&actual.initial.effects.length===0);unknown++;
     if(order==='key-first'){
       record('selected-sibling',isDeepStrictEqual(actual.middle.tag,{status:'fulfilled',value:9}));
       if(target==='B'){
         record('disjoint-cursor',isDeepStrictEqual(actual.middle.step,{status:'fulfilled',value:4})&&isDeepStrictEqual(actual.middle.effects,[4]));independent++;
       }else{
         record('dependent-cursor',actual.middle.step.status==='pending'&&actual.middle.effects.length===0);dependent++;
       }
     }else record('unselected-comparator',actual.middle.step.status==='pending'&&actual.middle.tag.status==='pending'&&actual.middle.effects.length===0);
   }
   if(close){record('local-close',isDeepStrictEqual(actual.initial.closed,{status:'fulfilled',value:{done:true}}));closure++}
   rows.push({...key,delivery,order,initial:actual.initial,middle:actual.middle,after:actual.after});
 }
}
const point=(area,expected,categories,actual)=>({area,expected,actual:JSON.stringify({...actual,failures:failures.filter(f=>categories.includes(f.category))}),pass:failures.every(f=>!categories.includes(f.category))});
console.log(JSON.stringify({checkout,points:{
 'dynamic-target-refinement':point('progress','An unknown target holds all potentially affected work; selecting B releases cursor A and tag without the comparator',['unknown-target','selected-sibling','disjoint-cursor','unselected-comparator'],{unknown,independent}),
 'selected-array-opposite':point('progress','Selecting A keeps its cursor and body behind the required sort comparison',['dependent-cursor'],{dependent}),
 'dynamic-sort-repair-order':point('ordering and repair','Synchronous and deferred key/comparator orders preserve the ready cursor, external effect, repaired data and direct result trace; ready traces match the native sort and repair oracle',['ready-oracle','final-order'],{total,references}),
 'dynamic-sort-old-sparse-capture':point('representation and identity','Earlier capture preserves both unsorted Arrays, sparse presence and tag before later repair and writes',['snapshot'],{old}),
 'dynamic-sort-close-handoff':point('method and cursor surface','Early return closes locally while the issued step keeps its captured target gate and outcome',['local-close','final-order'],{closure})
}}));
