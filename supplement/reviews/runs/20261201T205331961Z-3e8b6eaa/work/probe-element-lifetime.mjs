import path from 'node:path';
import {pathToFileURL} from 'node:url';
const checkout=path.resolve(process.argv[2]),from=p=>pathToFileURL(path.join(checkout,p)).href;
const r=await import(from('src/index.js'));
const {OrderedThenable}=await import(from('test/ordered-thenable.js'));
const turn=()=>new Promise(setImmediate);
async function collect(){for(let i=0;i<16;i++){await turn();global.gc()}}
function deferred(kind){if(kind==='ordered'){const p=new OrderedThenable();return {promise:p,resolve:v=>p.resolve(v)}}return Promise.withResolvers()}
const cause=ctx=>r.validationError('held element diagnostic',ctx,r.ERROR_KIND.OperationInputFailed);
function issue(config){
 const {mode,method,history,kind,delivery}=config;
 const ctx={execution:new r.Execution(),errorContext:'element last use'},wrap=v=>new r.Chain(v,ctx,mode),error=cause(ctx),control=deferred(delivery);
 const child={tag:'old',payload:Array(32).fill('retained child')},weak=new WeakRef(child),alias=wrap(r.import(child,ctx));
 const source=wrap(r.import(kind==='flag'?[child]:method==='pop'?[child,control.promise]:[control.promise,child],ctx));
 if(kind==='flag')r.poisonPath(source,[0],control.promise,ctx);
 const old=history?r.capturePath(source,[],ctx):undefined;
 const temporary=r.capturePath(source,[],ctx);
 const out=wrap(r.run(source,[],method,method==='at'?[0]:[],ctx,method==='at'?{}:{mutationScopeDepth:0}));
 let state='pending',result;
 Promise.resolve(r.lookupPath(out,[],ctx)).then(v=>{state='fulfilled';result=v});
 r.assignPath(temporary,[],null,ctx);
 r.assignPath(source,[],null,ctx);
 r.assignPath(alias,['tag'],'later',ctx);r.assignPath(alias,[],null,ctx);
 return {config,ctx,error,control,out,old,weak,observe:()=>({state,result})};
}
const rows=[],failures=[];
for(const mode of [0,1,2])for(const method of ['at','pop','shift'])for(const history of [false,true])for(const kind of ['flag','payload'])for(const delivery of ['native','ordered']){
 const state=issue({mode,method,history,kind,delivery});
 await collect();
 const retained=Boolean(state.weak.deref());
 if(retained!==history)failures.push({config:state.config,key:history?'historical-retained':'discarded-released',retained});
 if(state.observe().state!=='pending')failures.push({config:state.config,key:'real-result-wait',actual:state.observe().state});
 state.control.resolve(kind==='flag'?state.error:'value');await turn();await turn();
 const actual=state.observe();
 if(actual.state!=='fulfilled'||actual.result!==(kind==='flag'?state.error:'value'))failures.push({config:state.config,key:'final-result',actual:actual.state});
 if(history){
  if(kind==='flag')r.repairPath(state.old,[0],state.ctx);
  const index=kind==='flag'||method==='pop'?0:1;
  if(r.lookupPath(state.old,[index,'tag'],state.ctx)!=='old')failures.push({config:state.config,key:'historical-cow'});
  r.assignPath(state.old,[],null,state.ctx);
 }
 r.assignPath(state.out,[],null,state.ctx);
 rows.push(state);
}
await collect();
for(const s of rows)if(s.weak.deref())failures.push({config:s.config,key:'last-release'});
const controls=[];
for(const mode of [0,1,2])for(const method of ['at','pop','shift']){
 const ctx={execution:new r.Execution(),errorContext:'element external boundary'},resource=r.externalState({tag:'host'});
 const host=new r.ContextChain({resource},ctx,{resource:{}}),a=new r.Chain([resource],ctx,mode);
 const result=await r.run(a,[],method,method==='at'?[0]:[],ctx,method==='at'?{}:{mutationScopeDepth:0});
 const pass=r.isPoisonError(result)&&result.kind===r.ERROR_KIND.ExternalCapabilityEscape;
 controls.push({mode,method,pass});
 r.assignPath(a,[],null,ctx); // Context-owned authority remains in host for this isolated execution.
}
const point=(area,expected,keys)=>{const bad=failures.filter(f=>keys.includes(f.key));return {area,expected,actual:JSON.stringify({cases:rows.length,failures:bad}),pass:bad.length===0}};
console.log(JSON.stringify({checkout,points:{
 'discarded-element-source-released':point('ownership','No discarded source child remains while only its raw Error or unrelated payload result waits',['discarded-released']),
 'historical-element-opposite':point('ownership','A retained historical Array preserves the old child across an alias write and repairs its original status',['historical-retained','historical-cow']),
 'element-last-release':point('ownership','Every original child collects after the last historical holder and result clear',['last-release']),
 'pending-element-value-opposite':point('progress','Raw Error causes and ordinary payloads retain their real value wait and exact final result',['real-result-wait','final-result']),
 'element-capability-opposite':{area:'method and cursor surface',expected:'Every scalar-element method still rejects a registered mutable external identity',actual:JSON.stringify(controls),pass:controls.every(x=>x.pass)}
}}));
