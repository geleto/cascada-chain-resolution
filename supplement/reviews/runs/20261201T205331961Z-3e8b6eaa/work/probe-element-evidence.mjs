import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual as eq} from 'node:util';
const checkout=path.resolve(process.argv[2]),from=p=>pathToFileURL(path.join(checkout,p)).href;
const r=await import(from('src/index.js'));
const {ready,OrderedThenable}=await import(from('test/ordered-thenable.js'));
const turn=async()=>{for(let i=0;i<3;i++)await new Promise(setImmediate)};
function deferred(kind){if(kind==='ordered'){const p=new OrderedThenable();return {promise:p,resolve:v=>p.resolve(v)}}return Promise.withResolvers()}
function observed(v){let out={state:'pending'};Promise.resolve(v).then(value=>out={state:'fulfilled',value},error=>out={state:'rejected',error});return()=>out}
const rows=[],failures=[];
for(const mode of [0,1,2])for(const receiving of [0,1,2])for(const method of ['at','at-negative','pop','shift'])for(const status of ['flag','payload'])for(const storage of ['imported','slice'])for(const delivery of ['ready','sync','native','ordered']){
 const config={mode,receiving,method,status,storage,delivery};
 const ctx={execution:new r.Execution(),errorContext:'element result evidence'},wrap=(v,m=mode)=>new r.Chain(v,ctx,m),control=deferred(delivery);
 const error=r.validationError('held selected cause',ctx,r.ERROR_KIND.OperationInputFailed),child={tag:'old'},alias=wrap(child);
 const value=status==='flag'?error:'healthy';
 const input=delivery==='ready'?value:delivery==='sync'?ready(value):control.promise;
 const source=wrap(r.import([status==='flag'?child:input],ctx));
 if(status==='flag')r.poisonPath(source,[0],input,ctx);
 const a=storage==='slice'?wrap(r.run(source,[],'slice',[],ctx,{})):r.capturePath(source,[],ctx);
 const old=r.capturePath(a,[],ctx),comparison=wrap(r.lookupPath(a,[0],ctx),receiving);
 const output=wrap(r.run(a,[],method.startsWith('at')?'at':method,method.startsWith('at')?[method==='at'?0:-1]:[],ctx,method.startsWith('at')?{}:{mutationScopeDepth:0}),receiving);
 const has=observed(r.hasError(output,[],ctx)),shallow=observed(r.isPoisoned(output,[],ctx)),exact=observed(r.getErrors(output,[],ctx));
 const lookupHas=observed(r.hasError(comparison,[],ctx));
 const effects=[];
 const host=new r.ContextChain({log:r.externalState({record(v){effects.push(v)}})},ctx,{log:{}});
 const effect=observed(r.run(host,['log'],'record',[r.hasError(output,[],ctx)],ctx,{mutationScopeDepth:1}));
 r.assignPath(alias,['tag'],'later',ctx);
 await turn();
 const initial={has:has().state,hasValue:has().value,shallow:shallow().state,shallowValue:shallow().value,exact:exact().state,effects:[...effects],lookupHas:lookupHas().value};
 const add=(key,pass,actual)=>{if(!pass)failures.push({config,key,actual})};
 if(delivery==='native'||delivery==='ordered'){
  if(status==='flag'){
   add('known-element-error',has().value===true&&shallow().value===true&&effect().state==='fulfilled'&&eq(effects,[true]),initial);
   add('lookup-known-opposite',lookupHas().value===true,initial);
  }else add('healthy-alternative-waits',has().state==='pending'&&shallow().state==='pending'&&effect().state==='pending'&&effects.length===0,initial);
  add('exact-cause-waits',exact().state==='pending',initial);
  control.resolve(value);await turn();
 }
 const final=await r.lookupPath(output,[],ctx);
 add('selected-result',final===(status==='flag'?error:'healthy')&&has().value===(status==='flag')&&shallow().value===(status==='flag')&&exact().value===(status==='flag'?error:null)&&eq(effects,[status==='flag']),{has:has(),shallow:shallow(),effects,exact:exact().value?.message,final:final?.message??final});
 r.repairPath(output,[],ctx);
 add('raw-result-stays-data',await r.lookupPath(output,[],ctx)===final,'raw result after exact repair');
 if(status==='flag')r.repairPath(old,[0],ctx);
 const before=await r.export(old,[],ctx),now=await r.export(a,[],ctx);
 add('history-and-removal',eq(before,status==='flag'?[{tag:'old'}]:['healthy'])&&(method.startsWith('at')?(status==='flag'?now===error:eq(now,['healthy'])):eq(now,[]))&&r.lookupPath(alias,['tag'],ctx)==='later',{before,now:now?.message??now});
 for(const h of [source,a,old,comparison,output,alias,host])r.assignPath(h,[],null,ctx);
 rows.push({config,initial});
}
for(const mode of [1,2])for(const receiving of [0,1,2])for(const allBlocked of [true,false])for(const holes of [false,true])for(const route of ['lookup','capture','at'])for(const delivery of ['ready','sync','native','ordered'])for(const startValue of [0,1]){
 const config={mode,receiving,allBlocked,holes,route,delivery,startValue};
 const ctx={execution:new r.Execution(),errorContext:'point obstruction propagation'},wrap=(v,m=mode)=>new r.Chain(v,ctx,m);
 const start=deferred(delivery),first=deferred(delivery),second=deferred(delivery),error=r.validationError('first',ctx,r.ERROR_KIND.OperationInputFailed),other=r.validationError('second',ctx,r.ERROR_KIND.OperationInputFailed);
 const input=(v,p)=>delivery==='ready'?v:delivery==='sync'?ready(v):p.promise;
 const childA={tag:'A'},childB={tag:'B'},aliasA=wrap(childA),aliasB=wrap(childB),source=wrap(r.import(holes?[,,'C']:[childA,childB,'C'],ctx));
 r.poisonPath(source,[0],input(error,first),ctx);
 if(allBlocked)r.poisonPath(source,[1],input(other,second),ctx);
 const copy=wrap(r.run(source,[],'copyWithin',[0,input(startValue,start),2],ctx,{}));
 const capture=route==='capture'?r.capturePath(copy,[0],ctx,receiving):wrap(route==='lookup'?r.lookupPath(copy,[0],ctx):r.run(copy,[],'at',[0],ctx,{}),receiving);
 const has=observed(r.hasError(capture,[],ctx)),exact=observed(r.getErrors(capture,[],ctx));
 const repair=route==='capture'?observed(r.repairPath(capture,[],ctx)):undefined;
 r.assignPath(aliasA,['tag'],'later-A',ctx);r.assignPath(aliasB,['tag'],'later-B',ctx);
 await turn();
 const add=(key,pass,actual)=>{if(!pass)failures.push({config,key,actual})};
 const before={has:has().state,value:has().value,exact:exact().state,repair:repair?.().state};
 if(delivery==='native'||delivery==='ordered'){
  add(allBlocked?'known-element-error':'healthy-alternative-waits',allBlocked?has().value===true:has().state==='pending',before);
  add('exact-cause-waits',exact().state==='pending',before);
  start.resolve(startValue);await turn();
  if(route==='capture'){
   const value=await r.export(capture,[],ctx);
   add('history-and-removal',repair().state==='fulfilled'&&(holes?value===undefined:value.tag===(startValue===0?'A':'B')),{repair:repair(),value});
  }
  first.resolve(error);second.resolve(other);await turn();
 }
 const selectedError=startValue===0?error:allBlocked?other:null;
 add('selected-result',exact().state==='fulfilled'&&exact().value===selectedError,{state:exact().state,value:exact().value?.message,expected:selectedError?.message});
 add('selected-result',has().value===Boolean(selectedError),{state:has().state,value:has().value,expected:Boolean(selectedError)});
 const healthyBefore=await r.export(r.capturePath(source,[2],ctx),[],ctx);
 add('history-and-removal',healthyBefore==='C',healthyBefore);
 for(const h of [source,copy,capture,aliasA,aliasB])r.assignPath(h,[],null,ctx);
 rows.push({config,before});
}

const p=(area,expected,keys)=>{const bad=failures.filter(f=>keys.includes(f.key));return {area,expected,actual:JSON.stringify({cases:rows.length,failureCount:bad.length,failures:bad.slice(0,12)}),pass:bad.length===0}};
console.log(JSON.stringify({checkout,points:{
 'known-element-error':p('progress','All selected flagged element results expose true to Boolean queries and their dependent native effect while the diagnostic cause remains pending',['known-element-error']),
 'healthy-alternative-opposite':p('progress','A plain unresolved payload cannot establish Error certainty; direct lookup of a flagged point already does',['healthy-alternative-waits','lookup-known-opposite']),
 'exact-cause-opposite':p('progress','Exact Error collection keeps the required diagnostic cause dependency',['exact-cause-waits']),
 'element-final-and-repair':p('ordering and repair','Every ready/synchronous/deferred result and native effect agrees, raw Error results stay data on repair, pop and shift commit removal',['selected-result','raw-result-stays-data','history-and-removal']),
 'element-historical-child':p('ownership','Historical source preserves old child after alias writes while endpoint removal changes only current Array',['history-and-removal'])
}}));
