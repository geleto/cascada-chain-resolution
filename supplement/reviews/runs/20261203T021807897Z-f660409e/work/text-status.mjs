import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2]),load=f=>import(pathToFileURL(path.join(checkout,f)))
const r=await load('src/index.js'),{ready,OrderedThenable}=await load('test/ordered-thenable.js')
const tick=()=>new Promise(setImmediate)
function deferred(kind){if(kind==='ordered'){const q=new OrderedThenable();return {promise:q,send:x=>q.resolve(x)}}const q=Promise.withResolvers();return {promise:q.promise,send:q.resolve}}
function observe(v){let done=false,value;Promise.resolve(v).then(v=>{done=true;value=v});return ()=>({done,value})}
function setup(mode,receive,shape,delivery,status,query,answer,when){
 const ctx={execution:new r.Execution(),errorContext:'known text conversion'},wrap=(v,m=mode)=>new r.Chain(v,ctx,m)
 const err1=r.validationError('first',ctx,r.ERROR_KIND.OperationInputFailed),err2=r.validationError('last',ctx,r.ERROR_KIND.OperationInputFailed)
 const first=deferred(delivery),held=deferred(delivery),allReady=delivery==='ready'||delivery==='sync'
 const fixed=status==='bad'?err1:'a',last=answer==='bad'?err2:'b'
 const value=(gate,v)=>delivery==='ready'?v:delivery==='sync'?ready(v):gate.promise
 const a=value(first,fixed),b=value(held,last)
 let arr,method='join',args=[],separator=','
 switch(shape){
 case 'join':arr=[a,b];break
 case 'intrinsic':arr=[a,b];method='toString';break
 case 'nested':arr=['X',[a,b]];break
 case 'separator':arr=['x','y'];args=[[a,b]];break
 case 'logical':arr=r.run(wrap([a]),[],'concat',[[b]],ctx,{});break
 }
 const source=wrap(arr),saved=r.capturePath(source,[],ctx)
 const raw=r.run(source,[],method,args,ctx,{}),out=r.capturePath(wrap(raw),[],ctx,receive)
 const events=[];let actor,whenRan,exact=observe(r.getErrors(out,[],ctx)),complete=observe(raw),bool,eff
 const host=new r.ContextChain({port:r.externalState({send(v){events.push(v);if(v&&!actor){actor='host';whenRan={exact:exact().done,complete:complete().done};held.send(last)}return v}})},ctx,{port:{}})
 const start=()=>{
   const signal=query==='deep'?r.hasError(out,[],ctx):r.isPoisoned(out,[],ctx)
   bool=observe(signal);eff=observe(r.run(host,['port'],'send',[signal],ctx,{mutationScopeDepth:1}))
 }
 if(when==='early')start()
 r.assignPath(source,[],['later'],ctx)
 return {mode,receive,shape,delivery,status,query,answer,when,allReady,first:()=>first.send(fixed),start,save(){this.idle={actor:actor??null,ran:whenRan,bool:bool().done,events:events.length}},rescue(){if(!actor)actor='control';held.send(last)},async finish(){
 const result=await raw,err=await r.getErrors(out,[],ctx),leaves=result?.errors??[result],wanted=[...(status==='bad'?[err1]:[]),...(answer==='bad'?[err2]:[])]
 const text=shape==='separator'?'xa,by':shape==='nested'?'X,a,b':'a,b'
 const exactOK=wanted.length?err===result&&leaves.length===wanted.length&&wanted.every(e=>leaves.includes(e)):err===null&&result===text
 return exactOK&&bool().value===!!wanted.length&&eff().value===!!wanted.length&&events.length===1&&events[0]===!!wanted.length&&await r.lookupPath(source,[0],ctx)==='later'&&await r.lookupPath(saved,[0],ctx)===(shape==='separator'?'x':shape==='nested'?'X':fixed)
 }}
}
const rows=[]
for(const mode of Object.values(r.CHAIN_MODE))for(const receive of Object.values(r.CHAIN_MODE))for(const shape of ['join','intrinsic','nested','separator','logical'])
for(const delivery of ['ready','sync','native','ordered'])for(const status of ['bad','healthy'])for(const query of ['deep','shallow'])
for(const answer of ['bad','healthy'])for(const when of ['early','fresh'])rows.push(setup(mode,receive,shape,delivery,status,query,answer,when))
await tick()
for(const row of rows)row.first()
await tick()
for(const row of rows)if(row.when==='fresh')row.start()
await new Promise(resolve=>process.once('beforeExit',resolve))
for(const row of rows){row.save();row.rescue()}
await tick()
for(const row of rows)row.final=await row.finish()
function check(area,expected,subset,pass){const xs=rows.filter(subset),bad=xs.filter(x=>!pass(x)),groups={};for(const x of xs){const g=groups[x.shape]??=[0,0];g[0]++;if(x.idle.actor==='host')g[1]++}return {area,expected,actual:JSON.stringify({cases:xs.length,failed:bad.length,groups,examples:bad.slice(0,2).map(({shape,mode,receive,delivery,query,status,answer,when,idle,final})=>({shape,mode,receive,delivery,query,status,answer,when,idle,final}))}),pass:!bad.length}}
console.log(JSON.stringify({checkout,points:{
 'known-text-failure':check('progress','Any already consumed Error in a required string conversion proves root failure. The Boolean-dependent host can supply the last input while both the complete value and exact diagnostics are still pending.',x=>!x.allReady&&x.status==='bad',x=>x.idle.actor==='host'&&!x.idle.ran.exact&&!x.idle.ran.complete),
 'conditional-text-failure':check('progress','A healthy first conversion leaves the final input free to give a string or an Error. Its Boolean-dependent host must wait.',x=>!x.allReady&&x.status==='healthy',x=>!x.idle.actor&&!x.idle.bool&&!x.idle.events),
 'ordered-text-and-exact-causes':check('ordering and repair','Every ready, synchronous, native and ordered program preserves the saved source, exact leaf identities, string and one authorized host effect.',x=>true,x=>x.final)
}}))
