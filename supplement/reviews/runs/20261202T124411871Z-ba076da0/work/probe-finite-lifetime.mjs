import path from'node:path';import{pathToFileURL}from'node:url';
const checkout=path.resolve(process.argv[2]),r=await import(pathToFileURL(path.join(checkout,'src/index.js'))),{OrderedThenable}=await import(pathToFileURL(path.join(checkout,'test/ordered-thenable.js'))),tick=()=>new Promise(setImmediate);
const bad=[],rows=[];async function collect(){for(let i=0;i<8;i++){await tick();global.gc();await tick();}}
async function setup({mode,delivery,saved,failed}){
 const ctx={execution:new r.Execution(),errorContext:'finite lifetime'},gate=delivery==='ordered'?new OrderedThenable():Promise.withResolvers(),token=function oldLeaf(){},weak=new WeakRef(token),child={token},a=['A'];a.push(a,gate.promise??gate);
 const source=new r.Chain(r.import([a],ctx),ctx,mode),history=saved?r.capturePath(source,[],ctx):null,out=new r.Chain(r.run(source,[],'flat',[4],ctx,{}),ctx,mode),alias=new r.Chain(child,ctx,mode);
 const E=r.validationError('leaf failure',ctx,r.ERROR_KIND.OperationInputFailed);
 const cursor=r.iterate(out,[],ctx,{...(mode===2?{windowEnd:1,onSkip(_a,b){cursor.setWindow(b,b+1)}}:{})}),step=cursor.next().then(s=>s.done?'done':r.lookupPath(s.value,[],ctx),e=>e);await cursor.return();
 // Importing a later Function-bearing root supplies an independent retained leaf.
 gate.resolve(failed?E:child);await tick();await tick();const delivered=await step;
 const outputErrors=await r.getErrors(out,[],ctx),hostHistory=saved?await r.lookupPath(history,[0,2],ctx):null;
 r.assignPath(alias,['token'],null,ctx);for(const h of[source,out,alias])r.assignPath(h,[],null,ctx);
 return {ctx,weak,history,expectedLive:saved&&!failed,values:delivered===(mode===0&&failed?E:'A')&&outputErrors===(failed?E:null)&&(!saved||failed?true:hostHistory.token===token)};
}
for(const mode of[0,1,2])for(const delivery of['native','ordered'])for(const saved of[false,true])for(const failed of[false,true]){
 const spec={mode,delivery,saved,failed},bundle=await setup(spec);await collect();const live=bundle.weak.deref()!==undefined;
 if(live!==bundle.expectedLive)bad.push({stage:'lifetime',...spec,expected:bundle.expectedLive,actual:live});
 if(!bundle.values)bad.push({stage:'values',...spec});
 if(bundle.history)r.assignPath(bundle.history,[],null,bundle.ctx);bundle.history=null;await collect();const finalLive=bundle.weak.deref()!==undefined;if(finalLive)bad.push({stage:'release',...spec});
 rows.push({...spec,live,finalLive});
}
const points={};for(const[name,stages,expected]of[
 ['finite-output-last-use',['lifetime','release'],'Disposed finite flat and cursor state release its Function after discovery; a live history owns healthy output until explicitly cleared'],
 ['finite-live-history-opposite',['values'],'Historical source retains its exact old Function and issued cursors retain their specified success or Complete failure']]){const failures=bad.filter(x=>stages.includes(x.stage));points[name]={area:'ownership',expected,actual:JSON.stringify({programs:rows.length,failures,rows}),pass:!failures.length};}
console.log(JSON.stringify({checkout,points}));
