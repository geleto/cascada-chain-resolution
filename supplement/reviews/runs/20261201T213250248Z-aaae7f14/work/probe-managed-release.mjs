import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual as eq} from 'node:util';
const checkout=path.resolve(process.argv[2]),from=p=>pathToFileURL(path.join(checkout,p)).href;
const r=await import(from('src/index.js'));
const {OrderedThenable}=await import(from('test/ordered-thenable.js'));
const turn=()=>new Promise(setImmediate),flush=async()=>{for(let i=0;i<3;i++)await turn()},collect=async()=>{for(let i=0;i<16;i++){await turn();global.gc()}};
const deferred=k=>{if(k==='ordered'){const p=new OrderedThenable();return {promise:p,resolve:v=>p.resolve(v)}}return Promise.withResolvers()};
const watch=v=>{const o={state:'pending'};Promise.resolve(v).then(value=>Object.assign(o,{state:'done',value}));return o};
function inspect(arg,last){return [this.pair[0]===this.pair[1],this.pair[0][2].tag,this.pair[1][2].tag,arg[2].tag,typeof this.pair[0][2].token,last]}
async function historyValue(s){const value=await r.export(s.saved,['pair',0],s.ctx);return {tag:value[2].tag,token:typeof value[2].token}}
async function prepare(config){
 const {mode,mutation,history,failed,endValue,delivery}=config,ctx={execution:new r.Execution(),errorContext:'managed capture lifetime'},w=v=>new r.Chain(v,ctx,mode);
 const token=function token(){},child={tag:'old',token},raw=[,,child],refs={raw:new WeakRef(raw),child:new WeakRef(child),token:new WeakRef(token)};
 const a=w(r.import(raw,ctx)),alias=w(child),old=r.capturePath(a,[],ctx),end=deferred(delivery),first=deferred(delivery),late=deferred(delivery);
 const e1=r.validationError('first required failure',ctx,r.ERROR_KIND.OperationInputFailed),e2=r.validationError('last required failure',ctx,r.ERROR_KIND.OperationInputFailed);
 const direct=w(r.run(a,[],'copyWithin',[0,1,end.promise],ctx,{mutationScopeDepth:0}));r.assignPath(direct,[],null,ctx);
 r.deletePath(a,[0],ctx);r.deletePath(a,[1],ctx);
 const current=r.capturePath(a,[],ctx),box=w({pair:[r.lookupPath(old,[],ctx),r.lookupPath(current,[],ctx)],gate:failed==='receiver'?first.promise:7,inspect});
 const saved=history?r.capturePath(box,[],ctx):null;
 const received=w(r.run(box,[],'inspect',[r.lookupPath(current,[],ctx),late.promise,...(failed==='receiver'?[]:[first.promise])],ctx,mutation?{mutationScopeDepth:0}:{}));
 const result=watch(r.export(received,[],ctx));r.assignPath(received,[],null,ctx);
 r.assignPath(alias,['tag'],'later',ctx);
 end.resolve(endValue);await flush();first.resolve(failed==='none'?7:e1);await flush();
 for(const h of [a,alias,old,current,box])r.assignPath(h,[],null,ctx);
 return {ctx,refs,result,late,saved,e1,e2};
}
const rows=[],bad=[];
for(const mode of [0,1,2])for(const mutation of [false,true])for(const history of [false,true])for(const failed of ['none','receiver','argument'])for(const endValue of [2,3])for(const delivery of ['native','ordered']){
 const config={mode,mutation,history,failed,endValue,delivery},s=await prepare(config);
 await collect();
 const add=(key,pass,actual)=>{if(!pass)bad.push({config,key,actual})};
 const live={raw:!!s.refs.raw.deref(),child:!!s.refs.child.deref(),token:!!s.refs.token.deref()};
 add('source-lifetime',mutation||history?live.child:!live.raw&&!live.child,live);
 add(failed!=='none'&&!mutation&&!history?'discarded-leaf':'required-leaf-opposite',live.token===(failed==='none'||mutation||history),live);
 add('last-input-waits',s.result.state==='pending',{state:s.result.state});
 if(history){const v=await historyValue(s);add('history',v.tag==='old'&&v.token==='function',v)}
 s.late.resolve(failed==='none'?8:s.e2);await flush();
 if(failed==='none'){
  const v=s.result.value;
  add('final',s.result.state==='done'&&eq(v,[endValue===2,'old','old','old','function',8]),{state:s.result.state,value:v});
 }else{const leaves=s.result.value?.errors??[s.result.value];add('final',s.result.state==='done'&&leaves.length===2&&leaves.includes(s.e1)&&leaves.includes(s.e2),{state:s.result.state,leaves:leaves.map(e=>e?.message)})}
 if(s.saved)r.assignPath(s.saved,[],null,s.ctx);
 s.result.value=undefined;
 await collect();add('last-release',!s.refs.raw.deref()&&!s.refs.child.deref()&&!s.refs.token.deref(),{raw:!!s.refs.raw.deref(),child:!!s.refs.child.deref(),token:!!s.refs.token.deref()});
 rows.push({config,live});
}
const p=(area,expected,keys)=>{const failures=bad.filter(x=>keys.includes(x.key));return {area,expected,actual:JSON.stringify({cases:rows.length,failureCount:failures.length,failures:failures.slice(0,20)}),pass:!failures.length}};
console.log(JSON.stringify({checkout,points:{
 'managed-discarded-output':p('ownership','A failed observation discards exact Function output leaves while required Error collection remains pending',['discarded-leaf']),
 'managed-baseline-history-opposite':p('ownership','Healthy output, unfinished mutation baselines and saved history retain exact required leaves; historical tags survive alias writes',['required-leaf-opposite','history']),
 'managed-source-release':p('ownership','Observation source containers collect after capture; required mutation baselines and historical holders stay live',['source-lifetime']),
 'managed-last-release':p('ownership','After call completion and history release all source and exact Function leaves collect',['last-release']),
 'managed-complete-error-frontier':p('progress','The last required input stays pending after another failure is known',['last-input-waits']),
 'managed-release-final-values':p('ordering and repair','Exact independent failures and successful old/new aliases match ready values',['final']),
}}));
