import path from 'node:path';import {pathToFileURL} from 'node:url';import {isDeepStrictEqual as eq} from 'node:util';
const checkout=path.resolve(process.argv[2]),from=f=>pathToFileURL(path.join(checkout,f)).href;
const r=await import(from('src/index.js')),{OrderedThenable,ready}=await import(from('test/ordered-thenable.js'));
const tick=()=>new Promise(setImmediate),obs=v=>{const s={done:false};Promise.resolve(v).then(value=>Object.assign(s,{done:true,value}),error=>Object.assign(s,{done:true,error}));return s};
async function trace(config,delivery){
 const {mode,receiver,depth,keep,indexed}=config,ctx={execution:new r.Execution(),errorContext:'flat discovery ownership'};
 const w=(v,m=mode)=>new r.Chain(v,ctx,m),clear=a=>r.assignPath(a,[],null,ctx),gate=delivery==='ordered'?new OrderedThenable():Promise.withResolvers();
 const d=delivery==='ready'?depth:delivery==='sync'?ready(depth):gate.promise??gate;
 const alias=w({tag:'old'}),source=w([[r.lookupPath(alias,[],ctx)],['A','B']]);
 if(indexed)r.hasError(source,[],ctx);
 const history=keep?r.capturePath(source,[],ctx):undefined;
 const output=w(r.run(source,[],'flat',[d],ctx,{}),receiver);
 clear(source);
 r.assignPath(alias,['tag'],'later',ctx);
 const final=obs(r.export(output,[],ctx));
 await tick();const pending=!final.done;
 gate.resolve(depth);await tick();await tick();
 const expected=depth===0?[[{tag:'old'}],['A','B']]:[{tag:'old'},'A','B'];
 const answer={value:final.done?final.value:'pending',alias:await r.export(alias,[],ctx)};
 const held=history?await r.export(history,[],ctx):undefined;
 clear(output);clear(alias);if(history)clear(history);
 return{answer,expected:{value:expected,alias:{tag:'later'}},pending,held};
}
const rows=[],bad=[],schedule=[],holds=[];
for(const mode of[0,1,2])for(const receiver of[0,1,2])for(const depth of[0,1,2])for(const keep of[false,true])for(const indexed of[false,true]){
 const config={mode,receiver,depth,keep,indexed},reference=await trace(config,'ready');
 if(!eq(reference.answer,reference.expected))bad.push({config,delivery:'ready',...reference});
 for(const delivery of['sync','native','ordered']){
  const actual=await trace(config,delivery);rows.push({config,delivery});
  if(!eq(actual.answer,actual.expected))bad.push({config,delivery,...actual});
  if(!eq(actual.answer,reference.answer))schedule.push({config,delivery,expected:reference.answer,actual:actual.answer});
  if(delivery!=='sync')holds.push(actual.pending);
  if(keep&&!eq(actual.held,[[{tag:'old'}],['A','B']]))bad.push({config,delivery,history:actual.held});
 }
}
const p=(area,expected,list)=>({area,expected,actual:JSON.stringify({comparisons:rows.length,failureCount:list.length,failures:list.slice(0,12)}),pass:!list.length});
console.log(JSON.stringify({checkout,points:{
 'pending-depth-preserves-captured-child':p('representation and identity','Every flat depth preserves the old child after source retirement and alias mutation, with and without optional indexing',bad.filter(x=>!x.config.keep)),
 'historical-owner-opposite':p('ownership','An independent full historical holder preserves original nested values through the same mutation and handoff',bad.filter(x=>x.config.keep)),
 'delivery-equivalence':p('ordering and repair','All 324 synchronous/native/ordered runs agree with 108 ready programs at flat depth 0/1/2',schedule),
 'required-depth-wait':{area:'progress',expected:'All deferred depth outputs wait while depth can still choose nested versus expanded values',actual:JSON.stringify({holds:holds.length,passed:holds.filter(Boolean).length}),pass:holds.length===216&&holds.every(Boolean)},
 'flat-discovery-surface':{area:'method and cursor surface',expected:'Flat depth 0/1/2 crosses all producer/receiver modes, source retention, optional index and four delivery forms',actual:`${rows.length} comparisons and 108 ready references`,pass:rows.length===324}
}}));
