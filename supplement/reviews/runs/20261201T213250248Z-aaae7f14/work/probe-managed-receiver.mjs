import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual as eq} from 'node:util';
const checkout=path.resolve(process.argv[2]),from=p=>pathToFileURL(path.join(checkout,p)).href;
const r=await import(from('src/index.js'));
const {ready,OrderedThenable}=await import(from('test/ordered-thenable.js'));
const turn=async()=>{for(let i=0;i<3;i++)await new Promise(setImmediate)};
const smoke=process.argv[3]==='smoke';
const deferred=kind=>{if(kind==='ordered'){const p=new OrderedThenable();return {promise:p,resolve:v=>p.resolve(v)}}return Promise.withResolvers()};
const watch=v=>{const x={state:'pending'};Promise.resolve(v).then(value=>Object.assign(x,{state:'done',value}),error=>Object.assign(x,{state:'rejected',error}));return x};
function inspect(arg,extra){
 const facts={same:this.pair[0]===this.pair[1],cross:this.pair[1]===arg,child:this.pair[0][2]===this.pair[1][2],crossChild:this.pair[1][2]===arg[2],tags:[this.pair[0][2].tag,this.pair[1][2].tag,arg[2].tag],keys:this.pair.map(Object.keys),lengths:this.pair.map(a=>a.length),gate:this.gate,extra};
 arg[2].tag='arg-write';
 if(this.mutate){this.pair[1][2].tag='receiver-write';this.called=true}
 return {facts,self:this,arg};
}
const bad=[],rows=[];
for(const mode of [0,1,2])for(const mutation of [false,true])for(const pair of ['mixed','old','new'])for(const endValue of [1,2,3])for(const failures of smoke?['none']:['none','receiver','argument','both'])for(const delivery of smoke?['native']:['ready','sync','native','ordered'])for(const order of ['inputs-first','end-first']){
 const config={mode,mutation,pair,endValue,failures,delivery,order};
 const ctx={execution:new r.Execution(),errorContext:'managed receiver Array generations'},w=v=>new r.Chain(v,ctx,mode);
 const child={tag:'old'},alias=w(child),a=w(r.import([,,child],ctx)),old=r.capturePath(a,[],ctx,mode);
 const end=deferred(delivery),one=deferred(delivery),two=deferred(delivery);
 const e1=r.validationError('receiver input',ctx,r.ERROR_KIND.OperationInputFailed),e2=r.validationError('argument input',ctx,r.ERROR_KIND.OperationInputFailed);
 const input=(v,p)=>delivery==='ready'?v:delivery==='sync'?ready(v):p.promise;
 const direct=w(r.run(a,[],'copyWithin',[0,1,input(endValue,end)],ctx,{mutationScopeDepth:0}));r.assignPath(direct,[],null,ctx);
 r.deletePath(a,[0],ctx);r.deletePath(a,[1],ctx);
 const current=r.capturePath(a,[],ctx,mode);
 const first=failures==='receiver'||failures==='both'?e1:7,second=failures==='argument'||failures==='both'?e2:8;
 const box=w({pair:[r.lookupPath(pair==='new'?current:old,[],ctx),r.lookupPath(pair==='old'?old:current,[],ctx)],gate:input(first,one),mutate:mutation,inspect});
 const before=r.capturePath(box,[],ctx,mode);
 const raw=r.run(box,[],'inspect',[r.lookupPath(current,[],ctx),input(second,two)],ctx,mutation?{mutationScopeDepth:0}:{});
 const result=w(raw),call=watch(raw),out=watch(r.export(result,[],ctx)),sync=!r.isPending(raw,ctx);
 const repair=watch(r.repairPath(box,[],ctx));
 r.assignPath(box,['gate'],7,ctx);r.assignPath(box,['later'],'after',ctx);
 const later=watch(r.lookupPath(box,['later'],ctx));
 const effects=[];
 const host=new r.ContextChain({log:r.externalState({note(v){effects.push(v);return v}})},ctx,{log:{}});
 const effect=watch(r.run(host,['log'],'note',[r.hasError(result,[],ctx)],ctx,{mutationScopeDepth:1}));
 r.assignPath(alias,['tag'],'later',ctx);
 const add=(point,pass,actual)=>{if(!pass)bad.push({config,point,actual})};
 const stage=()=>({call:call.state,out:out.state,effects:[...effects],repair:repair.state,later:later.state});
 await turn();
 if(delivery==='native'||delivery==='ordered'){
  add('required-data-waits',call.state==='pending'&&effects.length===0,stage());
  if(order==='end-first'){end.resolve(endValue);await turn();add('required-data-waits',call.state==='pending',stage())}
  one.resolve(first);await turn();add('complete-errors-wait',call.state==='pending',stage());
  two.resolve(second);await turn();
  if(order==='inputs-first'){
   const shouldFinish=mode!==0&&(failures!=='none'||pair!=='mixed');
   add(shouldFinish?'independent-partitions-progress':'real-partition-opposite',shouldFinish?call.state==='done':call.state==='pending',stage());
   end.resolve(endValue);await turn();
  }
 }else add('synchronous-boundary',sync,{sync});
 await turn();
 add('final-order',call.state==='done'&&out.state==='done'&&repair.state==='done'&&later.value==='after'&&effect.state==='done'&&eq(effects,[failures!=='none'])&&ctx.execution.fatalError===null,stage());
 if(failures==='none'){
  const got=out.value;
  const want={same:pair!=='mixed'||endValue<3,cross:false,child:true,crossChild:false,tags:['old','old','old'],keys:[['2'],['2']],lengths:[3,3],gate:7,extra:8};
  add('receiver-alias-values',eq(got?.facts,want),{got:got?.facts,want});
  add('separate-argument-storage',got?.arg[2].tag==='arg-write'&&got?.self.pair[1][2].tag===(mutation?'receiver-write':'old')&&got.self.later===undefined,{selfTag:got?.self?.pair?.[1]?.[2]?.tag,argTag:got?.arg?.[2]?.tag,later:got?.self?.later});
  const joint=w([r.lookupPath(before,[],ctx),r.lookupPath(result,['self'],ctx)]),exported=await r.export(joint,[],ctx);
  add('adopted-result-identity',(exported[0]===exported[1])===!mutation&&(exported[0].pair[1]===exported[1].pair[1])===!mutation,{sameRoot:exported[0]===exported[1],sameChild:exported[0].pair[1]===exported[1].pair[1]});
  r.assignPath(joint,[],null,ctx);
 }else{
  const leaves=call.value?.errors??[call.value],wanted=[...(first===e1?[e1]:[]),...(second===e2?[e2]:[])];
  add('exact-failure-repair',leaves.length===wanted.length&&wanted.every(e=>leaves.includes(e)),{leaves:leaves.map(e=>e?.message),wanted:wanted.map(e=>e.message)});
 }
 const original=await r.export(old,[],ctx),present=await r.export(current,[],ctx),post=await r.export(box,[],ctx);
 add('historical-and-import-protection',eq(original,[,,{tag:'old'}])&&eq(present,[,,{tag:'old'}])&&r.lookupPath(alias,['tag'],ctx)==='later',{original,present,alias:r.lookupPath(alias,['tag'],ctx)});
 add('exact-failure-repair',post?.pair[1][2].tag===(mutation&&failures==='none'?'receiver-write':'old')&&post?.later==='after',{postTag:post?.pair?.[1]?.[2]?.tag,later:post?.later});
 for(const h of [a,old,current,box,before,result,alias,host])r.assignPath(h,[],null,ctx);
 rows.push(config);
}
const point=(area,expected,keys)=>{const failures=bad.filter(x=>keys.includes(x.point));return {area,expected,actual:JSON.stringify({cases:rows.length,failureCount:failures.length,failures:failures.slice(0,20)}),pass:!failures.length}};
console.log(JSON.stringify({checkout,points:{
 'independent-native-partitions':point('progress','Streaming calls with one Array generation per independent assembly, or failed data capture, finish while cross-boundary identity remains pending',['independent-partitions-progress']),
 'receiver-partition-opposite':point('progress','Mixed receiver aliases, Complete validity and required data inputs retain their necessary waits',['real-partition-opposite','required-data-waits','complete-errors-wait']),
 'receiver-aliases-and-adoption':point('representation and identity','Canonical receiver aliases match no-op/effective publication; observations inherit and mutations renew returned receiver identities',['receiver-alias-values','adopted-result-identity']),
 'argument-isolation':point('ownership','Receiver and explicit argument are independent copies; argument writes and later source writes preserve returned receiver/history',['separate-argument-storage','historical-and-import-protection']),
 'exact-errors-and-repair':point('ordering and repair','All independent Error leaves, ordered external Boolean effect, repaired baseline and later writes match the ready program',['exact-failure-repair','final-order']),
 'managed-native-delivery':point('method and cursor surface','Ready and synchronous inputs finish synchronously, with all modes and both invocation authorities exercised',['synchronous-boundary']),
}}));
