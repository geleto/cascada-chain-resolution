import path from 'node:path';import {pathToFileURL} from 'node:url';import {isDeepStrictEqual as eq} from 'node:util';
const checkout=path.resolve(process.argv[2]),from=f=>pathToFileURL(path.join(checkout,f)).href,r=await import(from('src/index.js')),{ready,OrderedThenable}=await import(from('test/ordered-thenable.js'));
if(!global.gc)throw Error('Requires --expose-gc');
const tick=()=>new Promise(setImmediate),collect=async()=>{for(let i=0;i<12;i++){await tick();global.gc()}},obs=v=>{const s={done:false};Promise.resolve(v).then(value=>Object.assign(s,{done:true,value}));return s};
function makeError(ctx){const E=r.validationError('flagged hole',ctx,r.ERROR_KIND.OperationInputFailed);void E.stack;return E}
function issue(config){
 const {mode,method,delivery,keep}=config,ctx={execution:new r.Execution(),errorContext:'fixed flagged window lifetime'},E=makeError(ctx),w=v=>new r.Chain(v,ctx,mode),call=(a,m,args)=>r.run(a,[],m,args,ctx,{}),clear=a=>r.assignPath(a,[],null,ctx);
 const leaf=function excludedSibling(){},raw=[,leaf],source=w(r.import(raw,ctx)),cause=delivery==='ordered'?new OrderedThenable():Promise.withResolvers(),input=delivery==='ready'?E:delivery==='sync'?ready(E):cause.promise??cause;
 r.poisonPath(source,[0],input,ctx);const history=keep?r.capturePath(source,[],ctx):undefined;
 let copy;
 if(method==='reverse-crop'){const full=w(call(source,'toReversed',[]));copy=w(call(full,'slice',[1,2]));clear(full)}
 else copy=w(call(source,method,method==='slice'?[0,1]:method==='toSpliced'?[1,1]:[1,undefined]));
 const boolean=obs(r.hasError(copy,[],ctx)),exact=obs(r.getErrors(copy,[],ctx));clear(source);
 return{config,ctx,E,copy,history,cause,boolean,exact,ref:new WeakRef(leaf),raw:new WeakRef(raw)};
}
const cases=[];for(const mode of[0,1,2])for(const method of['slice','toSpliced','with','reverse-crop'])for(const delivery of['ready','sync','native','ordered'])for(const keep of[false,true])cases.push(issue({mode,method,delivery,keep}));
await tick();await tick();const failures=[];const add=(x,key,pass,detail)=>{if(!pass)failures.push({config:x.config,key,detail})};
for(const x of cases){add(x,'boolean',x.boolean.done&&x.boolean.value===true,x.boolean);add(x,'exact-wait',['ready','sync'].includes(x.config.delivery)?x.exact.done&&x.exact.value===x.E:!x.exact.done,{done:x.exact.done})}
await collect();for(const x of cases){
 const backing=['slice','reverse-crop'].includes(x.config.method),kept=x.config.keep||backing;
 add(x,x.config.keep?'live-history':backing?'view-backing':'excluded-release',!!x.ref.deref()===kept,{alive:!!x.ref.deref()});
}
for(const x of cases)x.cause.resolve(x.E);await tick();await tick();
for(const x of cases){
 add(x,'exact-cause',x.exact.done&&x.exact.value===x.E,{done:x.exact.done});
 r.repairPath(x.copy,[0],x.ctx);const output=await r.export(x.copy,[],x.ctx),expected=x.config.method==='slice'?new Array(1):x.config.method==='with'?[undefined,undefined]:[undefined];
 add(x,'presence',eq(output,expected),{keys:Object.keys(output??{}),length:output?.length});
 if(x.history){add(x,'history-value',await r.lookupPath(x.history,[1],x.ctx)===x.ref.deref(),{});r.assignPath(x.history,[],null,x.ctx);x.history=undefined}
 r.assignPath(x.copy,[],null,x.ctx);x.copy=undefined;
}
await collect();for(const x of cases)add(x,'final-release',!x.ref.deref()&&!x.raw.deref(),{leaf:!!x.ref.deref(),source:!!x.raw.deref()});
const point=(area,expected,keys)=>{const bad=failures.filter(x=>keys.includes(x.key));return{area,expected,actual:JSON.stringify({programs:cases.length,failures:bad.slice(0,16),failureCount:bad.length}),pass:!bad.length}};
console.log(JSON.stringify({checkout,points:{
 'excluded-sibling-release':point('ownership','Fixed toSpliced removal and with replacement release the excluded Function while the selected hole cause remains pending',['excluded-release']),
 'intentional-view-backing':point('ownership','Slice/reverse-crop views may retain physical elements outside their logical range through their shared backing, as specified by array-view.md',['view-backing']),
 'historical-owner-opposite':point('ownership','A retained whole historical Array keeps its exact sibling Function; clearing all final holders releases Functions and source Arrays',['live-history','history-value','final-release']),
 'flag-versus-cause-progress':point('progress','Boolean status is already true; exact getErrors waits only for its owed cause and later returns that exact Error',['boolean','exact-wait','exact-cause']),
 'repaired-window-presence':point('representation and identity','Repair preserves a sparse slice hole and present undefined in the dense copies',['presence'])
}}));
