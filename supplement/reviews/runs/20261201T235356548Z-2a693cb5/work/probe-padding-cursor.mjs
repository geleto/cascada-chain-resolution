import path from 'node:path';import {pathToFileURL} from 'node:url';import {isDeepStrictEqual as eq} from 'node:util';
const checkout=path.resolve(process.argv[2]),from=f=>pathToFileURL(path.join(checkout,f)).href;
const r=await import(from('src/index.js')),{ready,OrderedThenable}=await import(from('test/ordered-thenable.js'));
const tick=()=>new Promise(setImmediate),observe=v=>{const s={done:false};Promise.resolve(v).then(value=>Object.assign(s,{done:true,value}),error=>Object.assign(s,{done:true,error}));return s};
async function trace(config,delivery,order){
 const {mode,receiver,scope,failed,close}=config,ctx={execution:new r.Execution(),errorContext:'padding cursor order'},effects=[],w=(v,m=mode)=>new r.Chain(v,ctx,m),call=(a,p,m,args=[],depth)=>r.run(a,p,m,args,ctx,depth===undefined?{}:{mutationScopeDepth:depth});
 const errors={start:r.validationError('start',ctx,r.ERROR_KIND.OperationInputFailed),compare:r.validationError('compare',ctx,r.ERROR_KIND.OperationInputFailed)};
 const comparator=(a,b)=>{effects.push(['compare',a,b]);return a-b};
 const make=value=>{const c=delivery==='ordered'?new OrderedThenable():Promise.withResolvers();return {input:delivery==='ready'?value:delivery==='sync'?ready(value):c.promise??c,release:()=>c.resolve(value)}};
 const start=make(failed==='start'?errors.start:3),count=make(0),compare=make(failed==='compare'?errors.compare:comparator);
 const root=w({scope:{items:[3,,1],tag:0},outside:'S'}),old=r.capturePath(root,[],ctx),host=new r.ContextChain({log:r.externalState({note(value){effects.push(['body',value])}})},ctx,{log:{}});
 const direct=observe(call(root,['scope','items'],'splice',[start.input,count.input],scope));
 r.assignPath(root,['scope','items',3],2,ctx);
 const sorted=observe(call(root,['scope','items'],'sort',[compare.input],scope));
 const cap=r.capturePath(root,['scope','items'],ctx,receiver),query=observe(r.hasError(cap,[],ctx));
 const cursor=r.iterate(cap,[],ctx,{windowEnd:1,onSkip(){}});
 const step=observe(cursor.next().then(item=>{
  if(item.done)return 'end';
  const itemValue=r.lookupPath(item.value,[],ctx);
  call(host,['log'],'note',[itemValue],1);
  return r.export(item.value,[],ctx);
 }));
 const returned=close?observe(cursor.return()):undefined;
 const parent=observe(r.assignPath(root,['scope'],{items:['P'],tag:9},ctx));
 const repaired=observe(r.repairPath(root,scope===0?[]:scope===1?['scope']:['scope','items'],ctx));
 r.assignPath(root,['scope','tag'],11,ctx);r.assignPath(root,['outside'],'T',ctx);
 const current=observe(r.export(root,[],ctx)),original=observe(r.export(old,[],ctx)),held=observe(r.export(cap,[],ctx));
 await tick();const before={step:step.done,effects:[...effects],original:original.done,returned:returned?.done};
 for(const input of order==='start-first'?[start,count,compare]:[compare,count,start]){input.release();await tick()}
 await tick();await cursor.return();
 function norm(v){if(v===errors.start)return'E:start';if(v===errors.compare)return'E:compare';if(r.isPoisonError(v))return{errors:(v.errors??[v]).map(e=>norm(e===v?e.kind:e)).sort()};if(v===undefined)return'undefined';if(Array.isArray(v))return{length:v.length,slots:Array.from({length:v.length},(_,i)=>i in v?norm(v[i]):'hole')};if(v&&typeof v==='object')return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,norm(x)]));return v}
 const read=s=>!s.done?'pending':s.error?{rejected:norm(s.error)}:norm(s.value);
 // Assignment acknowledgement may precede ordered publication. The current
 // exported value below, rather than that acknowledgement, proves its effect.
 return{before,after:{direct:read(direct),sorted:read(sorted),query:read(query),step:read(step),effects:norm(effects),repaired:read(repaired),current:read(current),original:read(original),held:read(held)}};
}
const failures=[],gates=[],references=[],count={comparisons:0};
for(const mode of[0,1,2])for(const receiver of[0,1,2])for(const scope of[0,1,2])for(const failed of['none','start','compare'])for(const close of[false,true]){
 const config={mode,receiver,scope,failed,close},expected=await trace(config,'ready','start-first');references.push({config,after:expected.after});
 for(const delivery of['sync','native','ordered'])for(const order of['start-first','compare-first']){
  const actual=await trace(config,delivery,order);count.comparisons++;
  if(delivery!=='sync')gates.push({config,delivery,order,pass:!actual.before.step&&!actual.before.effects.length&&actual.before.original&&(!close||actual.before.returned)});
  if(!eq(actual.after,expected.after))failures.push({config,delivery,order,expected:expected.after,actual:actual.after});
 }
}
// Uniform padding must not hide an independently retained ordinary Error, a
// removable Error, or a sparse/dense distinction through reversal and crops.
const memberships=[];
for(const mode of[1,2])for(const method of['splice','toSpliced'])for(const errorAt of[-1,0,2])for(const cut of[0,3])for(const reverse of[false,true]){
 const ctx={execution:new r.Execution(),errorContext:'padding membership opposite'},w=v=>new r.Chain(v,ctx,mode),call=(a,m,args)=>r.run(a,[],m,args,ctx,{}),E=r.validationError('E',ctx,r.ERROR_KIND.OperationInputFailed),p=Promise.withResolvers(),q=Promise.withResolvers();
 const input=['A',,'C'];if(errorAt>=0)input[errorAt]=E;let a=w(call(w(input),method,[p.promise,q.promise]));r.assignPath(a,[3],'D',ctx);if(reverse)a=w(call(a,'toReversed',[]));
 const answer=observe(r.hasError(a,[],ctx));await tick();const initial=answer.done; p.resolve(cut);await tick();const intermediate=answer.done?answer.value:'pending';q.resolve(cut===0?3:0);await tick();
 const native=input.toSpliced(cut,cut===0?3:0);if(method==='splice'){const sparse=input.slice();sparse.splice(cut,cut===0?3:0);native.length=0;native.length=sparse.length;for(const k of Object.keys(sparse))native[k]=sparse[k]}
 native[3]='D';const expectedArray=reverse?native.toReversed():native,expectedError=native.includes(E),actual=await r.export(a,[],ctx);
 const values=expectedError?actual===E:eq(actual,expectedArray);
 memberships.push({mode,method,errorAt,cut,reverse,initial,intermediate,final:answer.done&&answer.value===expectedError,values});
}
const failedMembership=memberships.filter(x=>!x.final||!x.values||x.initial||x.cut===0&&x.intermediate!=='pending'||x.cut===3&&x.intermediate!==(x.errorAt>=0));
console.log(JSON.stringify({checkout,points:{
 'cursor-parent-order':{area:'ordering and repair',expected:'972 delivery/order comparisons match 162 ready traces, including exact Errors, comparator/body effects, later parent replacement and repaired data',actual:JSON.stringify({comparisons:count.comparisons,failures:failures.slice(0,8),failureCount:failures.length}),pass:count.comparisons===972&&!failures.length},
 'held-sort-gate':{area:'progress',expected:'Every held sort withholds the issued step and callbacks while the predecessor snapshot and local return remain available',actual:JSON.stringify({gates:gates.length,failures:gates.filter(x=>!x.pass).slice(0,8),failureCount:gates.filter(x=>!x.pass).length}),pass:gates.length>0&&gates.every(x=>x.pass)},
 'cursor-modes-and-return':{area:'method and cursor surface',expected:'All three producer/receiver modes, three scope depths, success and both failures, issued step and early return preserve the ready result',actual:JSON.stringify({references:references.length,comparisons:count.comparisons,failures:failures.length}),pass:references.length===162&&!failures.length},
 'padding-error-opposite':{area:'progress',expected:'48 sparse/dense, forward/reverse programs preserve real Error membership and keep the removable Error pending until count settles',actual:JSON.stringify({programs:memberships.length,failures:failedMembership}),pass:memberships.length===48&&!failedMembership.length},
 'ready-reference-effects':{area:'ordering and repair',expected:'Healthy and ignored-zero-delete-start cases execute comparison/body effects; failed comparator cases suppress them',actual:JSON.stringify({healthyOrIgnored:references.filter(x=>x.config.failed!=='compare').length,failedComparator:references.filter(x=>x.config.failed==='compare').length}),pass:references.every(x=>x.config.failed!=='compare'?JSON.stringify(x.after.effects).includes('body')&&JSON.stringify(x.after.effects).includes('compare'):!JSON.stringify(x.after.effects).includes('body')&&!JSON.stringify(x.after.effects).includes('compare'))}
}}));
