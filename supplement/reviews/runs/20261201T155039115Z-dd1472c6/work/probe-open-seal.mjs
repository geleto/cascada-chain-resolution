import path from'node:path';import{pathToFileURL}from'node:url';import{isDeepStrictEqual as eq}from'node:util';
const checkout=path.resolve(process.argv[2]),from=f=>pathToFileURL(path.join(checkout,f)).href;
const{instrumentRuntime}=await import(from('test/runtime-transform.js'));globalThis.sealCounts={changed:0,decide:0};
const loaded=instrumentRuntime([['array-sequence.js',[[
 '    changed() { for (const decide of this.pending ?? []) decide() }',
 '    changed() { globalThis.sealCounts.changed++; for (const decide of this.pending ?? []) { globalThis.sealCounts.decide++; decide() } }'
]]]]);
const r=await import(from('src/index.js')),{OrderedThenable,ready,rejected}=await import(from('test/ordered-thenable.js'));
const tick=()=>new Promise(setImmediate),seen=value=>{const state={done:false};Promise.resolve(value).then(v=>{state.done=true;state.value=v},e=>{state.done=true;state.error=e});return state},rows=[];
for(const mode of [1,2])for(const partial of [false,true])for(const full of [false,true])for(const order of ['source-first','close-first'])for(const outcome of [0,1,'reject'])for(const delivery of ['ready','sync','native','ordered']){
 const ctx={execution:new r.Execution(),errorContext:'open prefix selected at closure'},wrap=v=>new r.Chain(v,ctx,mode),call=(a,m,args=[])=>r.run(a,[],m,args,ctx,{}),mut=(a,m,args)=>r.run(a,[],m,args,ctx,{mutationScopeDepth:0}),base=wrap(['A','B','C']),old=r.capturePath(base,[],ctx),e=r.createPoisonError('count',ctx),control=delivery==='ordered'?new OrderedThenable():Promise.withResolvers();
 const bound=delivery==='ready'?(outcome==='reject'?e:outcome):delivery==='sync'?(outcome==='reject'?rejected(e):ready(outcome)):(control.promise??control);
 const source=partial?wrap(call(base,'toSpliced',[1,bound])):base,close=Promise.withResolvers();let inside;
 const entry=r.enter(source,[],ctx,{mayPoisonScope:false,maximumCount:2},value=>{inside=value;return close.promise});
 const snapshot=r.capturePath(source,[],ctx),match=seen(call(source,'includes',['Z'])),index=seen(call(source,'indexOf',['Z'])),error=seen(r.hasError(source,[],ctx));
 const cursor=r.iterate(source,[],ctx),step=seen(cursor.next({windowEnd:1}));cursor.return();
 mut(inside,'push',full?['Z','W']:['Z']);await tick();
 const early={match:match.done&&match.value===true,first:step.done&&!step.error&&r.lookupPath(step.value.value,[],ctx)==='A'};
 const deliver=()=>partial&&['native','ordered'].includes(delivery)&&outcome==='reject'?control.reject(e):control.resolve(outcome==='reject'?0:outcome);
 if(order==='source-first'){deliver();await tick()}else{close.resolve();await tick()}
 const middle={error:error.done?error.value:'pending',index:index.done?(index.value===e?'error':index.value):'pending'};
 if(order==='source-first')close.resolve();else deliver();await entry;await tick();
 const model=['A','B','C'];if(partial){if(outcome==='reject')model.fill(e,1);else model.splice(1,outcome)}model.push(...(full?['Z','W']:['Z']));
 const value=await r.export(snapshot,[],ctx),finalIndex=await call(snapshot,'indexOf',['Z']),expectedIndex=partial&&outcome==='reject'?e:model.indexOf('Z');
 const final=eq(value,partial&&outcome==='reject'?e:model)&&finalIndex===expectedIndex&&await r.hasError(snapshot,[],ctx)===(partial&&outcome==='reject')&&eq(await r.export(old,[],ctx),['A','B','C']);
 const readyInput=!partial||['ready','sync'].includes(delivery)||order==='source-first';
 const expectedError=partial&&outcome==='reject'&&readyInput?true:readyInput&&(full||order==='close-first')?false:'pending';
 const expectedMiddleIndex=readyInput?(partial&&outcome==='reject'?'error':partial?3-outcome:3):'pending';
 rows.push({mode,partial,full,order,outcome,delivery,early,middle,expectedError,expectedMiddleIndex,final});
}
loaded('open seal notification');const good=rows.every(x=>x.early.match&&x.early.first&&x.middle.error===x.expectedError&&x.middle.index===x.expectedMiddleIndex&&x.final);
console.log(JSON.stringify({checkout,points:{
 'prefix-selection-and-closure':{area:'progress',expected:'all192 prefix matches, first pulls, selection and closure observations follow the source facts',actual:good?'192/192':JSON.stringify(rows.filter(x=>!x.early.match||!x.early.first||x.middle.error!==x.expectedError||x.middle.index!==x.expectedMiddleIndex||!x.final)),pass:good},
 'unfinished-budget-opposite':{area:'progress',expected:'a healthy source-first issuer with remaining budget keeps hasError pending',actual:JSON.stringify(rows.filter(x=>!x.full&&x.order==='source-first'&&(!x.partial||x.outcome!=='reject')).map(x=>x.middle.error)),pass:rows.filter(x=>!x.full&&x.order==='source-first'&&(!x.partial||x.outcome!=='reject')).every(x=>x.middle.error==='pending')},
 'final-old-captures-and-causes':{area:'ordering and repair',expected:'192/192 final arrays, exact failures, index results and old captures match ready issuance',actual:`${rows.filter(x=>x.final).length}/192`,pass:rows.length===192&&rows.every(x=>x.final)},
 'closed-issued-pull':{area:'ownership',expected:'all192 already-issued first pulls retain A through cursor return',actual:`${rows.filter(x=>x.early.first).length}/192`,pass:rows.length===192&&rows.every(x=>x.early.first)},
 'notification-calibration':{area:'work',expected:'nonzero selection notifications and decisions',actual:JSON.stringify(globalThis.sealCounts),pass:globalThis.sealCounts.changed>0&&globalThis.sealCounts.decide>0}
}}));
