import path from 'node:path';import{pathToFileURL}from'node:url';
const checkout=path.resolve(process.argv[2]),from=p=>pathToFileURL(path.join(checkout,p)).href;
const r=await import(from('src/index.js'));
if(!global.gc)throw new Error('Requires --expose-gc');
const tick=()=>new Promise(setImmediate),collect=async()=>{for(let i=0;i<14;i++){await tick();global.gc()}};
const watch=v=>{const o={state:'pending'};Promise.resolve(v).then(value=>Object.assign(o,{state:'done',value}));return o};
function inspect(){return {same:this.pair[0]===this.pair[1],sentinel:this.sentinel}}
function setup(config){
 const {mode,route,failed,history,writes}=config,ctx={execution:new r.Execution(),errorContext:'snapshot lifetime'},w=v=>new r.Chain(v,ctx,mode);
 const a=new r.Chain(r.import([,,7],ctx),ctx,1),old=r.capturePath(a,[],ctx,1),end=Promise.withResolvers(),arg=Promise.withResolvers();
 const entry=r.enter(a,[0],ctx,true,inside=>end.promise.then(()=>{if(writes)r.assignPath(inside,[],8,ctx)}));
 const direct=w(r.run(a,[],'copyWithin',[0,1,2],ctx,{mutationScopeDepth:0}));r.assignPath(direct,[],null,ctx);
 const sentinel=function exactLeaf(){return 7},raw={pair:[r.lookupPath(old,[],ctx),r.lookupPath(a,[],ctx)],sentinel,inspect};
 const host=new r.ContextChain({api:r.externalState({record:raw})},ctx,{api:{}});
 const saved=history?w(r.lookupPath(host,['api','record'],ctx)):undefined;
 const receiver=route==='lookup'?w(r.lookupPath(host,['api','record'],ctx)):undefined;
 const one=r.validationError('first',ctx,r.ERROR_KIND.OperationInputFailed),two=r.validationError('second',ctx,r.ERROR_KIND.OperationInputFailed);
 const result=w(r.run(receiver??host,receiver?[]:['api','record'],'inspect',[failed?one:0,arg.promise],ctx,{}));
 const output=watch(r.export(result,[],ctx));
 r.assignPath(host,['api','record'],null,ctx);r.assignPath(host,[],null,ctx);
 if(receiver)r.assignPath(receiver,[],null,ctx);
 r.assignPath(a,[],null,ctx);r.assignPath(old,[],null,ctx);
 return{ctx,w,result,saved,end,arg,entry,output,one,two,refs:{source:new WeakRef(raw),leaf:new WeakRef(sentinel)}};
}
const bad=[],rows=[];
for(const mode of [0,1,2])for(const route of ['direct','lookup'])for(const failed of [false,true])for(const history of [false,true])for(const writes of [false,true]){
 const config={mode,route,failed,history,writes};let work=setup(config);await collect();
 const add=(key,pass,actual)=>{if(!pass)bad.push({config,key,actual})};
 add('source-release',work.refs.source.deref()===undefined,{alive:!!work.refs.source.deref()});
 const retain=!failed||history;
 add(retain?'leaf-retained':'leaf-release',(work.refs.leaf.deref()!==undefined)===retain,{alive:!!work.refs.leaf.deref()});
 add('required-error-wait',work.output.state==='pending',{state:work.output.state});
 work.arg.resolve(failed?work.two:0);await tick();await tick();
 add(failed?'failed-identity-independent':'healthy-identity-wait',work.output.state===(failed?'done':'pending'),{state:work.output.state});
 work.end.resolve();await work.entry;await tick();await tick();
 if(failed){const leaves=work.output.value?.errors??[work.output.value];add('exact-errors',leaves.length===2&&leaves.includes(work.one)&&leaves.includes(work.two),{messages:leaves.map(e=>e?.message)})}
 else add('values',work.output.value?.same===!writes&&work.output.value?.sentinel===work.refs.leaf.deref(),{same:work.output.value?.same});
 if(work.saved){let v=await r.export(work.saved,[],work.ctx);add('history',v.sentinel===work.refs.leaf.deref()&&(v.pair[0]===v.pair[1])===!writes,{same:v.pair[0]===v.pair[1]});v=undefined;r.assignPath(work.saved,[],null,work.ctx)}
 r.assignPath(work.result,[],null,work.ctx);
 const refs=work.refs;work=undefined;await collect();
 add('last-use',refs.source.deref()===undefined&&refs.leaf.deref()===undefined,{sourceAlive:!!refs.source.deref(),leafAlive:!!refs.leaf.deref()});
 rows.push(config);
}
const point=(area,expected,keys)=>{const failures=bad.filter(x=>keys.includes(x.key));return{area,expected,actual:JSON.stringify({programs:rows.length,failureCount:failures.length,failures}),pass:!failures.length}};
console.log(JSON.stringify({checkout,points:{
 'snapshot-source-release':point('ownership','External source records collect while native arguments and identity remain pending',['source-release']),
 'snapshot-failed-output-release':point('ownership','Failed capture drops success-only exact leaves while collecting required Errors',['leaf-release']),
 'snapshot-live-history-opposite':point('ownership','Healthy output and separately retained history preserve exact leaves until last use',['leaf-retained','history','last-use']),
 'snapshot-error-frontier':point('progress','All required Errors complete before failure, without an identity-only wait; healthy output still waits',['required-error-wait','failed-identity-independent','healthy-identity-wait']),
 'snapshot-lifetime-values':point('representation and identity','Final alias outcomes and exact Error identities survive source retirement',['values','exact-errors'])
}}));
