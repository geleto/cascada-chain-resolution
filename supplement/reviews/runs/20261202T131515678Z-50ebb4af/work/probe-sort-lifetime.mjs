import path from 'node:path';import{pathToFileURL}from'node:url';
const checkout=path.resolve(process.argv[2]),r=await import(pathToFileURL(path.join(checkout,'src/index.js'))),{OrderedThenable}=await import(pathToFileURL(path.join(checkout,'test/ordered-thenable.js'))),tick=()=>new Promise(setImmediate),rows=[],bad=[];
if(!global.gc)throw Error('Use evidence runner with --expose-gc');
async function collect(){for(let i=0;i<10;i++){await tick();global.gc();await tick();}}
async function setup(s){
 const {mode,delivery,saved,invalid,variant}=s,ctx={execution:new r.Execution(),errorContext:'sort last use'},make=()=>delivery==='ordered'?new OrderedThenable():Promise.withResolvers(),data=make(),cmp=make(),token=function oldToken(){},weak=new WeakRef(token),child={key:1,token},alias=new r.Chain(child,ctx,mode),source=new r.Chain(r.import([child,{key:2,nested:data.promise??data},undefined,,],ctx),ctx,mode),history=saved?r.capturePath(source,[],ctx):null,E=r.validationError('comparator failed',ctx,r.ERROR_KIND.OperationInputFailed);
 const out=new r.Chain(r.run(source,[],variant==='dense'?'toSorted':'sort',[cmp.promise??cmp],ctx,variant==='mutate'?{mutationScopeDepth:0}:{}),ctx,mode),answer={value:'pending'};
 const p=r.lookupPath(out,[0,'key'],ctx);if(p?.then)p.then(v=>answer.value=v);else answer.value=p;
 cmp.resolve(invalid?E:(a,b)=>a.key-b.key);await tick();await tick();
 const historyValue=!saved||await r.lookupPath(history,[0,'token'],ctx)===token;
 r.assignPath(alias,['token'],null,ctx);for(const h of[alias,source])r.assignPath(h,[],null,ctx);
 return {ctx,weak,history,out,data,answer,E,historyValue};
}
for(const mode of[0,1,2])for(const delivery of['native','ordered'])for(const saved of[false,true])for(const invalid of[false,true])for(const variant of['observe','mutate','dense']){
 const s={mode,delivery,saved,invalid,variant},b=await setup(s);await collect();const before=b.weak.deref()!==undefined,expectedBefore=saved||!invalid;
 if(before!==expectedBefore)bad.push({stage:'pending',...s,expected:expectedBefore,actual:before});
 if(b.answer.value!==(invalid?b.E:'pending')||!b.historyValue)bad.push({stage:'needed',...s,answer:invalid?b.answer.value===b.E:b.answer.value});
 b.data.resolve(7);await tick();await tick();let value=await r.lookupPath(b.out,[0,'key'],b.ctx);if(value!==(invalid?b.E:1))bad.push({stage:'values',...s});value=null;
 r.assignPath(b.out,[],null,b.ctx);b.out=b.data=null;await collect();const afterOutput=b.weak.deref()!==undefined;
 if(afterOutput!==saved)bad.push({stage:'postoutput',...s,expected:saved,actual:afterOutput});
 if(b.history)r.assignPath(b.history,[],null,b.ctx);b.history=null;await collect();const final=b.weak.deref()!==undefined;if(final)bad.push({stage:'release',...s});
 rows.push({...s,before,afterOutput,final});
}
const points={};for(const[name,stages,expected]of[
 ['sort-unused-input-release',['pending','postoutput','release'],'Failed comparator releases successful Function data while nested data remains held; output/history last-use release follows their actual lifetime'],
 ['sort-needed-history-opposite',['needed','values'],'Healthy comparator waits with the old Function retained; live history retains its exact old Function; output remains correct after the unrelated data arrives']]){const failures=bad.filter(x=>stages.includes(x.stage));points[name]={area:'ownership',expected,actual:JSON.stringify({programs:rows.length,failures,rows}),pass:!failures.length};}
console.log(JSON.stringify({checkout,points}));
