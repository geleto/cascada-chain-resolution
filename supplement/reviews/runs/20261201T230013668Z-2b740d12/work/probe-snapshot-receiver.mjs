import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual as eq} from 'node:util';
const checkout=path.resolve(process.argv[2]),from=p=>pathToFileURL(path.join(checkout,p)).href;
const r=await import(from('src/index.js'));
const {ready,OrderedThenable}=await import(from('test/ordered-thenable.js'));
const tick=async()=>{for(let i=0;i<3;i++)await new Promise(setImmediate)};
const defer=d=>{if(d==='ordered'){const p=new OrderedThenable();return {promise:p,resolve:v=>p.resolve(v)}}return Promise.withResolvers()};
const watch=v=>{const x={state:'pending'};Promise.resolve(v).then(value=>Object.assign(x,{state:'done',value}),error=>Object.assign(x,{state:'rejected',error:String(error)}));return x};
const bad=[],rows=[];
function inspect(arg){return {self:this,same:this.pair[0]===this.pair[1],cross:this.pair[1]===arg,child:this.pair[0][2]===this.pair[1][2],tag:this.pair[0][2].tag,captured:this.captured}}
function change(arg){const result=inspect.call(this,arg);this.pair[0][2].tag='changed';return result}
for(const mode of [0,1,2])for(const route of ['direct','lookup','mutation'])for(const pair of ['mixed','old','new'])for(const endValue of [1,3])for(const failure of ['none','missing','argument'])for(const delivery of ['ready','sync','native','ordered'])for(const order of ['argument-first','end-first']){
 const config={mode,route,pair,endValue,failure,delivery,order};
 const ctx={execution:new r.Execution(),errorContext:'snapshot receiver'},w=v=>new r.Chain(v,ctx,mode);
 const a=new r.Chain(r.import([,,{tag:'old'}],ctx),ctx,1),old=r.capturePath(a,[],ctx,1),end=defer(delivery),arg=defer(delivery);
 const input=(v,p)=>delivery==='ready'?v:delivery==='sync'?ready(v):p.promise;
 const finish=(inside,value)=>{if(value===3)r.assignPath(inside,[],8,ctx)};
 const entry=r.enter(a,[0],ctx,true,inside=>delivery==='ready'?finish(inside,endValue):input(endValue,end).then(value=>finish(inside,value)));
 const discard=w(r.run(a,[],'copyWithin',[0,1,2],ctx,{mutationScopeDepth:0}));r.assignPath(discard,[],null,ctx);
 const current=r.capturePath(a,[],ctx,1),p0=r.lookupPath(pair==='new'?current:old,[],ctx),p1=r.lookupPath(pair==='old'?old:current,[],ctx);
 let reads=0;
 const raw=new Proxy({pair:[p0,p1],captured:9,inspect,change},{getOwnPropertyDescriptor(t,k){if(k==='captured')reads++;return Reflect.getOwnPropertyDescriptor(t,k)}});
 const api=r.externalState({record:raw,marker:0}),host=new r.ContextChain({api},ctx,{api:{}});
 const held=route==='direct'?undefined:w(r.lookupPath(host,['api','record'],ctx));
 const error=r.validationError('argument failed',ctx,r.ERROR_KIND.OperationInputFailed),argument=failure==='argument'?error:r.lookupPath(current,[],ctx);
 const method=failure==='missing'?'missing':route==='mutation'?'change':'inspect';
 const callRaw=r.run(held??host,held?[]:['api','record'],method,[input(argument,arg)],ctx,route==='mutation'?{mutationScopeDepth:0}:{});
 const result=w(callRaw),out=watch(r.export(result,[],ctx)),call=watch(callRaw),sync=!r.isPending(callRaw,ctx);
 const writeRaw=r.assignPath(host,['api','record'],null,ctx),write=watch(writeRaw);
 const markerRaw=r.assignPath(host,['api','marker'],2,ctx),marker=watch(markerRaw);
 const repair=held?watch(r.repairPath(held,[],ctx)):undefined;
 if(held)r.assignPath(held,['later'],7,ctx);
 const effects=[],log=new r.ContextChain({api:r.externalState({record(v){effects.push(v);return v}})},ctx,{api:{}});
 const effect=watch(r.run(log,['api'],'record',[r.hasError(result,[],ctx)],ctx,{mutationScopeDepth:1}));
 const add=(key,pass,actual)=>{if(!pass)bad.push({config,key,actual})};
 const state=()=>({call:call.state,out:out.state,write:write.state,marker:marker.state,reads,effects,kind:call.value?.kind});
 await tick();
 add('reservation',write.state==='done'&&marker.state==='done'&&api.record===null&&api.marker===2&&reads===1,state());
 if(delivery==='native'||delivery==='ordered'){
  add('data-wait',call.state==='pending',state());
  if(order==='end-first'){end.resolve(endValue);await tick();add('data-wait',call.state==='pending',state())}
  arg.resolve(argument);await tick();
  if(order==='argument-first'){
   const done=failure!=='none'||pair!=='mixed';
   add(done?'identity-independent':'identity-opposite',call.state===(done?'done':'pending'),state());
   end.resolve(endValue);
  }
 }else add('sync',sync,{sync});
 await tick();
 add('final',call.state==='done'&&out.state==='done'&&effect.state==='done'&&eq(effects,[failure!=='none'])&&ctx.execution.fatalError===null&&(!repair||repair.state==='done'),state());
 if(failure==='none'){
  const got=out.value;
  if(!got?.self){console.error(JSON.stringify({config,state:state(),value:got,message:got?.message,bad}));throw new Error('Healthy output missing self')}
  add('values',got?.same===(pair!=='mixed'||endValue===1)&&got?.cross===false&&got?.child===true&&got?.tag==='old'&&got?.captured===9&&got?.self?.later===undefined,{got});
  add('sparse',eq(Object.keys(got.self.pair[0]),['2'])&&got.self.pair[0].length===3&&got.self.pair[0][2].tag===(route==='mutation'?'changed':'old'),{keys:Object.keys(got.self.pair[0]),tag:got.self.pair[0][2].tag});
  const originals=w([r.lookupPath(old,[],ctx),r.lookupPath(current,[],ctx),r.lookupPath(result,['self','pair',0],ctx),r.lookupPath(result,['self','pair',1],ctx)]);
  const assembled=await r.export(originals,[],ctx);
  add('renewed-domain',assembled[2]!==assembled[0]&&assembled[2]!==assembled[1]&&assembled[3]!==assembled[0]&&assembled[3]!==assembled[1],{sourceSame:assembled[0]===assembled[1],snapshotSourceSame:assembled[0]===assembled[2]});
  r.assignPath(originals,[],null,ctx);
 }else add('exact-failure',failure==='argument'?call.value===error:call.value?.kind===r.ERROR_KIND.MissingFunction,{kind:call.value?.kind,exact:call.value===error});
 add('capture-and-host',reads===1&&eq(await r.export(old,[],ctx),[,,{tag:'old'}])&&eq(await r.export(current,[],ctx),[,,{tag:'old'}])&&raw.captured===9,{reads});
 for(const h of [a,old,current,held,result,host,log].filter(Boolean))r.assignPath(h,[],null,ctx);
 rows.push(config);
}
// Snapshot readiness and direct mutation authority are independent of alias uncertainty.
for(const mode of [0,1,2])for(const route of ['direct','lookup','mutation'])for(const pendingKind of ['native','synchronous']){
 const ctx={execution:new r.Execution(),errorContext:'snapshot pending opposite'},w=v=>new r.Chain(v,ctx,mode);let subscriptions=0;
 const thenable={then(resolve){subscriptions++;if(pendingKind==='synchronous')resolve(3)}};
 const api=r.externalState({record:{pair:[,,7],pending:thenable,inspect}}),host=new r.ContextChain({api},ctx,{api:{}});
 const value=route==='lookup'?r.lookupPath(host,['api','record'],ctx):r.run(host,['api','record'],'inspect',[],ctx,route==='mutation'?{mutationScopeDepth:1}:{});
 const expected=route==='mutation'?r.ERROR_KIND.InvocationFailed:r.ERROR_KIND.InvalidExternalSnapshot;
 if(r.isPending(value,ctx)||value?.kind!==expected||subscriptions!==0)bad.push({config:{mode,route,pendingKind},key:'snapshot-data-opposite',actual:{kind:value?.kind,expected,subscriptions}});
 r.assignPath(host,['api','record'],null,ctx);r.assignPath(host,[],null,ctx);
}
const point=(area,expected,keys)=>{const failures=bad.filter(x=>keys.includes(x.key));return {area,expected,actual:JSON.stringify({programs:rows.length,failures:failures.slice(0,20),failureCount:failures.length}),pass:!failures.length}};
console.log(JSON.stringify({checkout,points:{
 'snapshot-independent-progress':point('progress','Determined failures and fixed per-assembly identity partitions finish without selector; all host reservations end after capture',['identity-independent','reservation']),
 'snapshot-required-waits':point('progress','Mixed receiver aliases and required argument data remain pending',['identity-opposite','data-wait']),
 'snapshot-ready-only-opposite':point('progress','Nested pending data rejects without subscribing; direct native mutation cannot cross managed snapshot data',['snapshot-data-opposite']),
 'snapshot-order-and-repair':point('ordering and repair','Final failure identity, repair and dependent native effects follow program order',['final','exact-failure']),
 'snapshot-canonical-identity':point('representation and identity','Sparse old/new aliases canonicalize in renewed domains without sharing source identity',['values','sparse','renewed-domain']),
 'snapshot-source-isolation':point('ownership','Later external writes and native managed mutation preserve captured source data without rereading it',['capture-and-host','reservation']),
 'snapshot-native-surface':point('method and cursor surface','All modes and snapshot receiver routes preserve ready/synchronous completion',['sync'])
}}));

