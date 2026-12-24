import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual as eq} from 'node:util';
const checkout=path.resolve(process.argv[2]),from=p=>pathToFileURL(path.join(checkout,p)).href;
const r=await import(from('src/index.js'));
const {OrderedThenable}=await import(from('test/ordered-thenable.js'));
const turn=()=>new Promise(setImmediate);
const collect=async()=>{for(let i=0;i<16;i++){await turn();global.gc()}};
function deferred(kind){if(kind==='ordered'){const p=new OrderedThenable();return {promise:p,resolve:v=>p.resolve(v)}}return Promise.withResolvers()}
function watch(v){const o={state:'pending'};Promise.resolve(v).then(value=>Object.assign(o,{state:'done',value}));return o}
async function inspectHistory(work){const value=await r.export(work.saved,[],work.ctx);return {tag:value[2].tag,token:typeof value[2].token}}
async function prepare(config){
 const {mode,history,failed,endValue,delivery}=config,ctx={execution:new r.Execution(),errorContext:'discarded native Array captures'},w=v=>new r.Chain(v,ctx,mode);
 const token=function token(){},child={tag:'old',token},raw=[,,child],refs={raw:new WeakRef(raw),child:new WeakRef(child),token:new WeakRef(token)};
 const alias=w(child),a=w(r.import(raw,ctx)),old=r.capturePath(a,[],ctx),end=deferred(delivery),first=deferred(delivery),late=deferred(delivery);
 const known=r.validationError('known failure',ctx,r.ERROR_KIND.OperationInputFailed),last=r.validationError('late failure',ctx,r.ERROR_KIND.OperationInputFailed);
 const direct=w(r.run(a,[],'copyWithin',[0,1,end.promise],ctx,{mutationScopeDepth:0}));r.assignPath(direct,[],null,ctx);
 r.deletePath(a,[0],ctx);r.deletePath(a,[1],ctx);
 const current=r.capturePath(a,[],ctx),saved=history?r.capturePath(old,[],ctx):null;
 let calls=0,seen;
 const target=w(r.externalState({record(x,y,p,q){calls++;seen={same:x===y,child:x[2]===y[2],tags:[x[2].tag,y[2].tag],token:typeof x[2].token};return 99}}));
 const result=watch(r.run(target,[],'record',[r.lookupPath(old,[],ctx),r.lookupPath(current,[],ctx),first.promise,late.promise],ctx,{}));
 r.assignPath(alias,['tag'],'later',ctx);
 end.resolve(endValue);await turn();await turn();
 first.resolve(failed?known:7);await turn();await turn();
 for(const h of [a,old,current,alias,target])r.assignPath(h,[],null,ctx);
 return {ctx,refs,late,known,last,result,saved,calls:()=>calls,seen:()=>seen};
}
const rows=[],bad=[];
for(const mode of [0,1,2])for(const history of [false,true])for(const failed of [false,true])for(const endValue of [2,3])for(const delivery of ['native','ordered']){
 const config={mode,history,failed,endValue,delivery};
 const work=await prepare(config);
 await collect();
 const add=(key,pass,actual)=>{if(!pass)bad.push({config,key,actual})};
 const retained={raw:!!work.refs.raw.deref(),child:!!work.refs.child.deref(),token:!!work.refs.token.deref()};
 add('source-release',history?retained.child:!retained.child&&!retained.raw,retained);
 add(failed&&!history?'discarded-success-leaf':'success-or-history-opposite',retained.token===(!failed||history),retained);
 add('pending-complete-collection',work.result.state==='pending'&&work.calls()===0,{state:work.result.state,calls:work.calls()});
 if(history){
  const value=await inspectHistory(work);
  add('saved-history',value.tag==='old'&&value.token==='function',value);
 }
 work.late.resolve(failed?work.last:8);await turn();await turn();
 if(failed){const leaves=work.result.value?.errors??[work.result.value];add('final',work.result.state==='done'&&leaves.length===2&&leaves.includes(work.known)&&leaves.includes(work.last)&&work.calls()===0,{state:work.result.state,leaves:leaves.map(e=>e?.message),calls:work.calls()})}
 else add('final',work.result.state==='done'&&work.result.value===99&&work.calls()===1&&eq(work.seen(),{same:endValue===2,child:true,tags:['old','old'],token:'function'}),{state:work.result.state,seen:work.seen(),calls:work.calls()});
 if(work.saved)r.assignPath(work.saved,[],null,work.ctx);
 await collect();
 add('last-release',!work.refs.raw.deref()&&!work.refs.child.deref()&&!work.refs.token.deref(),{raw:!!work.refs.raw.deref(),child:!!work.refs.child.deref(),token:!!work.refs.token.deref()});
 rows.push({config,retained});
}
const point=(area,expected,keys)=>{const failures=bad.filter(x=>keys.includes(x.key));return {area,expected,actual:JSON.stringify({cases:rows.length,failureCount:failures.length,failures}),pass:failures.length===0}};
console.log(JSON.stringify({checkout,points:{
 'discarded-native-success-leaf':point('ownership','Failed native argument capture drops exact Function leaves while an independent required Error remains pending',['discarded-success-leaf']),
 'native-history-and-success-opposite':point('ownership','Healthy output and saved history retain required leaves; historical child keeps its old tag across alias writes',['success-or-history-opposite','saved-history']),
 'captured-native-source-retirement':point('ownership','Absent a historical holder, completed capture releases source Arrays and child containers; live history preserves its child',['source-release']),
 'native-last-release':point('ownership','All source and exact Function leaves collect after the last result and historical use',['last-release']),
 'native-required-error-wait':point('progress','A second Error-bearing argument remains required even after output has failed',['pending-complete-collection']),
 'native-final-errors-and-aliases':point('ordering and repair','Failed calls collect both exact Error leaves and suppress native code; healthy calls preserve the same sparse alias partition',['final']),
}}));
