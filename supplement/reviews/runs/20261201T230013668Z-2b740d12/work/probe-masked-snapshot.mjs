import path from 'node:path';import{pathToFileURL}from'node:url';import{isDeepStrictEqual as eq}from'node:util';
const checkout=path.resolve(process.argv[2]),from=p=>pathToFileURL(path.join(checkout,p)).href;
const r=await import(from('src/index.js')),{ready,OrderedThenable}=await import(from('test/ordered-thenable.js'));
const tick=async()=>{for(let i=0;i<2;i++)await new Promise(setImmediate)};
const defer=d=>{if(d==='ordered'){const p=new OrderedThenable();return{promise:p,resolve:v=>p.resolve(v)}}return Promise.withResolvers()};
const bad=[],rows=[];let controlCount=0;
for(const mode of [1,2])for(const receivingMode of [0,1,2])for(const route of ['lookup','export','array-method','record-method'])for(const delivery of ['ready','sync','native','ordered'])for(const readers of ['snapshot-only','ordinary-first'])for(const mask of ['delete','assign','none'])for(const endValue of [1,3,'error'])for(const indexed of [false,true]){
 if(mask==='none'&&endValue==='error')continue;
 const config={mode,receivingMode,route,delivery,readers,mask,endValue,indexed},ctx={execution:new r.Execution(),errorContext:'masked snapshot'},w=(v,m=receivingMode)=>new r.Chain(v,ctx,m);
 const child={tag:'old'},alias=w(child),a=w(r.import([,,child],ctx),mode),old=r.capturePath(a,[],ctx,mode),end=defer(delivery);
 if(indexed)r.hasError(a,[],ctx);
 const selectedEnd=endValue==='error'?r.validationError('end failed',ctx,r.ERROR_KIND.OperationInputFailed):endValue;
 const input=delivery==='ready'?selectedEnd:delivery==='sync'?ready(selectedEnd):end.promise;
 const unused=w(r.run(a,[],'copyWithin',[0,1,input],ctx,{mutationScopeDepth:0}));r.assignPath(unused,[],null,ctx);
 if(mask!=='none')for(const key of [0,1])mask==='delete'?r.deletePath(a,[key],ctx):r.assignPath(a,[key],undefined,ctx);
 const deferred=delivery==='native'||delivery==='ordered',valid=!deferred||mask!=='none';
 const expected=mask==='assign'?[undefined,undefined,{tag:'old'}]:mask==='delete'||endValue===1?[,,{tag:'old'}]:[,{tag:'old'},{tag:'old'}];
 const add=(key,pass,actual)=>{if(!pass)bad.push({config,key,actual})};
 if(readers==='ordinary-first'&&mask!=='none'){
  const ordinary=r.export(a,[],ctx);
  add('ordinary-ready',!r.isPending(ordinary,ctx)&&eq(ordinary,expected),{pending:r.isPending(ordinary,ctx),ordinary});
 }
 const value=r.lookupPath(a,[],ctx),record={array:value,inspect(){return this.array}},api=r.externalState({value:route==='record-method'?record:value,marker:0}),host=new r.ContextChain({api},ctx,{api:{}});
 const raw=route==='lookup'?r.lookupPath(host,['api','value'],ctx):route==='export'?r.export(host,['api','value'],ctx):r.run(host,['api','value'],route==='array-method'?'slice':'inspect',[],ctx,{});
 const held=w(raw),initial={pending:r.isPending(raw,ctx),poison:r.isPoisonError(raw),kind:raw?.kind,message:raw?.message};
 add(valid?'admit-ready':'reject-ambiguous',valid?!initial.pending&&!initial.poison:!initial.pending&&raw?.kind===r.ERROR_KIND.InvalidExternalSnapshot,initial);
 if(!valid)controlCount++;
 const effects=[],logger=new r.ContextChain({api:r.externalState({note(v){effects.push(v);return v}})},ctx,{api:{}});
 const effect=r.run(logger,['api'],'note',[r.hasError(held,[],ctx)],ctx,{mutationScopeDepth:1});
 const written=r.assignPath(host,['api','value'],null,ctx);r.assignPath(host,['api','marker'],2,ctx);
 add('release',!r.isPending(written,ctx)&&api.value===null&&api.marker===2,{pending:r.isPending(written,ctx),marker:api.marker});
 const post=w(r.lookupPath(a,[],ctx));r.assignPath(alias,['tag'],'later',ctx);r.assignPath(a,[2],{tag:'new'},ctx);
 if(deferred)end.resolve(selectedEnd);
 await tick();
 add('effect',eq(effects,[!valid])&&!r.isPending(effect,ctx),{effects});
 if(valid&&!initial.poison){
  const output=await r.export(held,[],ctx);
  add('snapshot-values',eq(output,expected),{output,expected});
  if(output[1]&&output[2])add('snapshot-values',output[1]===output[2],{alias:output[1]===output[2]});
 }
 const final=await r.export(post,[],ctx),original=await r.export(old,[],ctx);
 add('source-values',eq(final,expected)&&eq(original,[,,{tag:'old'}])&&r.lookupPath(alias,['tag'],ctx)==='later',{final,original});
 add('repair-local',r.getErrors(host,['api'],ctx)===null&&ctx.execution.fatalError===null,{hostError:r.getErrors(host,['api'],ctx)?.kind,fatal:ctx.execution.fatalError?.message});
 for(const h of [alias,a,old,host,held,post,logger])r.assignPath(h,[],null,ctx);
 rows.push(config);
}
const point=(area,expected,keys)=>{const failures=bad.filter(x=>keys.includes(x.key));return{area,expected,actual:JSON.stringify({programs:rows.length,ambiguousControls:controlCount,failedPrograms:new Set(failures.map(x=>JSON.stringify(x.config))).size,failureCount:failures.length,failures:failures.slice(0,24)}),pass:!failures.length}};
console.log(JSON.stringify({checkout,points:{
 'masked-snapshot-admission':point('progress','A snapshot of ready logical Array data succeeds before a fully masked copy selector settles and its dependent native Boolean effect observes that healthy value',['admit-ready','effect']),
 'ambiguous-snapshot-opposite':point('progress','A snapshot with genuinely undecided placement data rejects synchronously',['reject-ambiguous']),
 'ordinary-ready-range':point('progress','Whole ordinary export of the same masked Array is synchronously ready',['ordinary-ready']),
 'snapshot-local-repair':point('ordering and repair','Snapshot validation never poisons the external phase and later writes proceed',['release','repair-local']),
 'masked-snapshot-values':point('representation and identity','Successful copies preserve sparse presence, child aliases and captured generations across later writes',['snapshot-values','source-values'])
}}));
