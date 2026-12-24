import path from 'node:path';import{pathToFileURL}from'node:url';import{isDeepStrictEqual as eq}from'node:util';
const checkout=path.resolve(process.argv[2]),from=f=>pathToFileURL(path.join(checkout,f)).href,r=await import(from('src/index.js')),{OrderedThenable,ready}=await import(from('test/ordered-thenable.js'));
const tick=()=>new Promise(setImmediate),pending='<pending>',rows=[],observed=x=>{let state=pending;Promise.resolve(x).then(v=>state=v,e=>state={error:String(e)});return()=>state};
for(const mode of [r.CHAIN_MODE.Sequential,r.CHAIN_MODE.Unordered])for(const mutation of [false,true])for(const control of [0,1,2])for(const timing of ['early','fresh','both'])for(const delivery of ['ready','sync','native','ordered'])for(const route of ['whole','point','cursor'])for(const opposite of [false,true]){
 const ctx={execution:new r.Execution(),errorContext:'crop control refinement'},wrap=v=>new r.Chain(v,ctx,mode),call=(a,m,args=[],facts={})=>r.run(a,[],m,args,ctx,facts),width=delivery==='ordered'?new OrderedThenable():Promise.withResolvers(),bound=delivery==='ordered'?new OrderedThenable():Promise.withResolvers();
 const deferred=delivery==='native'||delivery==='ordered',signal=(p,v)=>delivery==='ready'?v:delivery==='sync'?ready(v):p.promise??p;
 const source=wrap(call(wrap(['A']),'concat',[call(wrap(['B','C','D','E']),'slice',[0,signal(width,2)]),['Z']])),old=r.capturePath(source,[],ctx),args=opposite?[1,0,Infinity]:[0,2,5],value=args[control];args[control]=signal(bound,value);
 const direct=call(source,'copyWithin',args,mutation?{mutationScopeDepth:0}:{}),copy=mutation?source:wrap(direct),cursors=[];
 const issue=()=>{const crop=wrap(call(copy,'slice',[-1]));if(route==='whole')return observed(r.export(crop,[],ctx));if(route==='point')return observed(r.lookupPath(crop,[0],ctx));const cursor=r.iterate(crop,[],ctx,{windowEnd:1});cursors.push(cursor);return observed(cursor.next().then(item=>item.done?'done':r.lookupPath(item.value,[],ctx)))};
 const early=timing==='fresh'?undefined:issue();await tick();bound.resolve(value);await tick();
 const fresh=timing==='early'?undefined:issue();await tick();await tick();
 const expected=opposite&&deferred?pending:route==='whole'?[opposite?'C':'Z']:opposite?'C':'Z',during=[early?.(),fresh?.()].filter(x=>x!==undefined);
 width.resolve(2);await tick();await tick();const finalExpected=route==='whole'?[opposite?'C':'Z']:opposite?'C':'Z',after=[early?.(),fresh?.()].filter(x=>x!==undefined),native=['A','B','C','Z'];native.copyWithin(opposite?1:0,opposite?0:2,opposite?Infinity:5);
 const final=await r.export(copy,[],ctx),before=await r.export(old,[],ctx);for(const cursor of cursors)await cursor.return();
 rows.push({mode,mutation,control,timing,delivery,route,opposite,expected,during,pass:during.every(x=>eq(x,expected)),finalPass:after.every(x=>eq(x,finalExpected))&&eq(final,native)&&eq(before,['A','B','C','Z'])});
}
const positive=rows.filter(x=>!x.opposite),opposite=rows.filter(x=>x.opposite),fresh=positive.filter(x=>x.timing==='fresh'),reference=positive.filter(x=>['ready','sync'].includes(x.delivery));
const point=(group,area,label)=>({area,expected:`all ${group.length} ${label}`,actual:group.every(x=>x.pass)?`all ${group.length} ${label}`:JSON.stringify({failed:group.filter(x=>!x.pass).length,byRoute:Object.fromEntries(['whole','point','cursor'].map(route=>[route,group.filter(x=>!x.pass&&x.route===route).length])),examples:group.filter(x=>!x.pass).slice(0,8)}),pass:group.every(x=>x.pass)});
console.log(JSON.stringify({checkout,points:{
 'refined-crop-delivers':point(positive,'progress','guaranteed rear readers deliver before width'),
 'ambiguous-rear-waits':point(opposite,'progress','copy-dependent rear readers wait when width is open'),
 'solo-fresh-crop':point(fresh,'progress','fresh-only rear readers deliver'),
 'ready-synchronous-reference':point(reference,'ordering and repair','ready/synchronous readers match native issuance'),
 'final-values-and-snapshots':{area:'representation and identity',expected:`${rows.length}/${rows.length} final traces`,actual:`${rows.filter(x=>x.finalPass).length}/${rows.length} final traces`,pass:rows.every(x=>x.finalPass)}
}}));
