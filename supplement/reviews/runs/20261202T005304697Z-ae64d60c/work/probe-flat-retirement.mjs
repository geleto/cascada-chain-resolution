import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual as eq} from 'node:util';
const checkout=path.resolve(process.argv[2]),from=f=>pathToFileURL(path.join(checkout,f)).href;
const r=await import(from('src/index.js')),{OrderedThenable,ready}=await import(from('test/ordered-thenable.js'));
async function discardedCapture(){
if(!global.gc)throw Error('Requires --expose-gc');
const tick=()=>new Promise(setImmediate);
async function collect(){for(let i=0;i<14;i++){await tick();global.gc()}}
const obs=value=>{const s={done:false};Promise.resolve(value).then(value=>Object.assign(s,{done:true,value}),error=>Object.assign(s,{done:true,error}));return s};
function issue(config){
 const {mode,receiver,kind,keep,delivery}=config;
 const ctx={execution:new r.Execution(),errorContext:'flat consumed source lifetime'};
 const wrap=(v,m=mode)=>new r.Chain(v,ctx,m),clear=a=>r.assignPath(a,[],null,ctx);
 const call=(a,m,args=[])=>r.run(a,[],m,args,ctx,{});
 const control=delivery==='ordered'?new OrderedThenable():Promise.withResolvers();
 const input=delivery==='ready'?1:delivery==='sync'?ready(1):control.promise??control;
 const leaf=function consumedChild(){};
 const child={tag:'old',leaf},alias=wrap(child);
 const innerBase=wrap(['A','B']);
 const inner=wrap(kind==='copy' ? call(innerBase,'copyWithin',[0,1,input]) : call(innerBase,'toSpliced',[1,input]));
 const source=wrap([r.lookupPath(alias,[],ctx),r.lookupPath(inner,[],ctx)]);
 const result=wrap(call(source,'flat',[1]),receiver);
 const history=keep?r.capturePath(result,[0],ctx,receiver):undefined;
 const front=obs(r.lookupPath(result,[0,'tag'],ctx));
 clear(source);clear(inner);clear(innerBase);
 // Retire output data, leaving only a known nested numeric selection unfinished.
 clear(result);
 r.assignPath(alias,['tag'],'later',ctx);r.deletePath(alias,['leaf'],ctx);clear(alias);
 return {config,ctx,control,history,front,leaf:new WeakRef(leaf),child:new WeakRef(child)};
}
const cases=[];
for(const mode of[1,2])for(const receiver of[0,1,2])for(const kind of['copy','splice'])
 for(const keep of[false,true])for(const delivery of['ready','sync','native','ordered'])
  cases.push(issue({mode,receiver,kind,keep,delivery}));
await tick();await tick();
const failures=[];function check(x,key,pass,actual){if(!pass)failures.push({config:x.config,key,actual})}
for(const x of cases)check(x,'front-progress',x.front.done&&x.front.value==='old',{done:x.front.done,value:x.front.value});
await collect();
const held=[];
for(const x of cases){
 const alive=!!x.leaf.deref();held.push({...x.config,alive});
 check(x,x.config.keep?'history-retained':'excluded-released',alive===x.config.keep,{alive});
 if(x.history){
  check(x,'history-value',r.lookupPath(x.history,['tag'],x.ctx)==='old',r.lookupPath(x.history,['tag'],x.ctx));
  // Do not retain an exported/raw Function in the probe.
  check(x,'history-leaf',r.lookupPath(x.history,['leaf'],x.ctx)===x.leaf.deref(),true);
  r.assignPath(x.history,[],null,x.ctx);x.history=undefined;
 }
}
await collect();
for(const x of cases)check(x,'last-history-release',!x.leaf.deref(),{alive:!!x.leaf.deref()});
for(const x of cases)x.control.resolve(1);
await tick();await tick();await collect();
for(const x of cases)check(x,'settled-release',!x.leaf.deref()&&!x.child.deref(),{leaf:!!x.leaf.deref(),child:!!x.child.deref()});
const point=(area,expected,keys)=>{const bad=failures.filter(x=>keys.includes(x.key));return{area,expected,actual:JSON.stringify({cases:cases.length,failures:bad.slice(0,20),failureCount:bad.length}),pass:!bad.length}};
return ({checkout,points:{
 'discarded-flat-releases-source':point('ownership','After the flat output is discarded, an already consumed child is collected while only numeric nested selectors remain held',['excluded-released']),
 'historical-holder-opposite':point('ownership','A live captured child survives source/output retirement and independent alias mutation with its old tag and Function identity',['history-retained','history-value','history-leaf']),
 'last-holder-release':point('ownership','Clearing the final historical holder releases that child without requiring the unrelated nested selector',['last-history-release']),
 'settled-release-control':point('ownership','After selector settlement all dropped child and source objects are collectible',['settled-release']),
 'front-ready-control':point('progress','The determined front point is old before the numeric selector is delivered',['front-progress'])
},details:{held}} );
}
async function maskedCapture(){
const tick=()=>new Promise(setImmediate),obs=v=>{const s={done:false};Promise.resolve(v).then(value=>Object.assign(s,{done:true,value}),error=>Object.assign(s,{done:true,error}));return s};
async function gc(){for(let i=0;i<14;i++){await tick();global.gc()}}
function issue(config){
 const {mode,receiver,kind,holder,delivery,indexed}=config,ctx={execution:new r.Execution(),errorContext:'masked flat prefix'};
 const w=(v,m=mode)=>new r.Chain(v,ctx,m),clear=a=>r.assignPath(a,[],null,ctx),call=(a,m,args=[])=>r.run(a,[],m,args,ctx,{});
 const gate=delivery==='ordered'?new OrderedThenable():Promise.withResolvers(),p=gate.promise??gate;
 const leaf=function excludedFlatPrefix(){},child={tag:'old',leaf};
 if(indexed)child.error=r.validationError('index completes immediately',ctx,r.ERROR_KIND.OperationInputFailed);
 const alias=w(child);
 const base=w(['A','B']),inner=w(kind==='copy'?call(base,'copyWithin',[0,1,p]):call(base,'toSpliced',[1,p]));
 const source=w([r.lookupPath(alias,[],ctx),r.lookupPath(inner,[],ctx)]);
 const output=w(call(source,'flat',[1]),receiver);
 const query=indexed?obs(r.hasError(output,[],ctx)):undefined;
 let history,step;
 if(holder==='point')history=r.capturePath(output,[0],ctx,receiver);
 if(holder==='whole')history=r.capturePath(output,[],ctx,receiver);
 if(holder==='cursor'){
  const cursor=r.iterate(output,[],ctx,{bindingMode:receiver});step=obs(cursor.next());cursor.return();
 }
 r.assignPath(output,[0],'MASK',ctx);
 for(const c of[source,base,inner])clear(c);
 r.assignPath(alias,['tag'],'later',ctx);r.deletePath(alias,['leaf'],ctx);clear(alias);
 return{config,ctx,output,history,step,query,gate,ref:new WeakRef(leaf)};
}
const cases=[];for(const mode of[1,2])for(const receiver of[0,1,2])for(const kind of['copy','splice'])
for(const holder of['none','point','whole','cursor'])for(const delivery of['native','ordered'])for(const indexed of[false,true])for(const keepOutput of[false,true])
 cases.push(issue({mode,receiver,kind,holder,delivery,indexed,keepOutput}));
await tick();await tick();const bad=[];
const check=(x,key,pass,actual)=>{if(!pass)bad.push({config:x.config,key,actual})};
for(const x of cases){
 if(x.query)check(x,'query-completed',x.query.done&&x.query.value===true,{done:x.query.done,value:x.query.value});
 if(x.step){check(x,'issued-front',x.step.done&&!x.step.error&&!x.step.value.done,{done:x.step.done});x.history=x.step.value?.value}
 check(x,'masked-point-progress',r.lookupPath(x.output,[0],x.ctx)==='MASK',String(r.lookupPath(x.output,[0],x.ctx)));
}
await gc();
for(const x of cases){
 if(x.config.holder!=='none')check(x,'live-holder',!!x.ref.deref(),{alive:!!x.ref.deref()});
 if(x.history){const prefix=x.config.holder==='whole'?[0]:[];
  check(x,'historical-cow',r.lookupPath(x.history,[...prefix,'tag'],x.ctx)==='old',String(r.lookupPath(x.history,[...prefix,'tag'],x.ctx)));
  check(x,'historical-leaf',r.lookupPath(x.history,[...prefix,'leaf'],x.ctx)===x.ref.deref(),true);
  r.assignPath(x.history,[],null,x.ctx);x.history=undefined;
 }
}
for(const x of cases)if(!x.config.keepOutput)r.assignPath(x.output,[],null,x.ctx);
await gc();for(const x of cases)if(!x.config.keepOutput)check(x,'last-use-release',!x.ref.deref(),{alive:!!x.ref.deref()});
for(const x of cases)x.gate.resolve(1);
await tick();await tick();
for(const x of cases){const data=await r.export(x.output,[],x.ctx);check(x,'final-value',eq(data,!x.config.keepOutput?null:x.config.kind==='copy'?['MASK','A','B']:['MASK','A']),data);r.assignPath(x.output,[],null,x.ctx)}
await gc();for(const x of cases)check(x,'final-release',!x.ref.deref(),{alive:!!x.ref.deref()});
const p=(area,expected,keys)=>{const failures=bad.filter(x=>keys.includes(x.key));return{area,expected,actual:JSON.stringify({programs:cases.length,failureCount:failures.length,failures:failures.slice(0,16)}),pass:!failures.length}};
return ({checkout,points:{
 'masked-flat-releases-source':p('ownership','After the last masked output and historical holder close, the consumed original child releases before the unrelated numeric selector',['last-use-release']),
 'live-history-and-issued-item-opposite':p('ownership','Point, whole and issued cursor histories preserve the original child and Function across alias writes',['live-holder','historical-cow','historical-leaf']),
 'masked-front-progress':p('progress','Definite front replacement, already answered Boolean query and previously requested cursor item finish before unrelated nested numeric geometry',['issued-front','masked-point-progress','query-completed']),
 'masked-final-values':p('ordering and repair','Later front replacement survives nested copy/splice settlement in both orders of reader retirement',['final-value']),
 'masked-final-release':p('ownership','Final numeric settlement and owner clearing release every marker Function',['final-release']),
 'masked-item-modes':p('method and cursor surface','384 public programs cross two producer and three binding modes, optional indexing, four holder kinds and live/discarded backing',['issued-front','final-value'])
}} );
}

const dropped=await discardedCapture(), masked=await maskedCapture();
const release=[dropped.points['discarded-flat-releases-source'],dropped.points['last-holder-release'],masked.points['masked-flat-releases-source']];
const points={
 'spent-flat-source-release':{area:'ownership',expected:'480 discarded/masked flat programs release every already consumed child after its last live holder ends, independently of a nested numeric selector',actual:JSON.stringify(release.map(p=>JSON.parse(p.actual))),pass:release.every(p=>p.pass)}
};
for(const [name,p]of Object.entries(dropped.points))if(!['discarded-flat-releases-source','last-holder-release'].includes(name))points['discarded-'+name]=p;
for(const [name,p]of Object.entries(masked.points))if(name!=='masked-flat-releases-source')points[name]=p;
console.log(JSON.stringify({checkout,points}));
