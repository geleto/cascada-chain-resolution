import path from 'node:path';import{pathToFileURL}from'node:url';import{isDeepStrictEqual as eq}from'node:util';
const checkout=path.resolve(process.argv[2]),from=f=>pathToFileURL(path.join(checkout,f)).href,r=await import(from('src/index.js')),{OrderedThenable,ready}=await import(from('test/ordered-thenable.js'));
const tick=()=>new Promise(setImmediate),pending='<pending>',rows=[],see=value=>{let state=pending;Promise.resolve(value).then(v=>state=v,e=>state={error:String(e)});return()=>state};
for(const mode of [r.CHAIN_MODE.Sequential,r.CHAIN_MODE.Unordered])for(const delivery of ['ready','sync','native','ordered'])for(const history of ['concat','crop','copy','reverse-twice'])for(const reader of ['at','includes','crop','cursor'])for(const ending of [0,2,4,'error']){
 const ctx={execution:new r.Execution(),errorContext:'zero-depth finite contribution'},wrap=v=>new r.Chain(v,ctx,mode),call=(a,m,args=[])=>r.run(a,[],m,args,ctx,{}),p=delivery==='ordered'?new OrderedThenable():Promise.withResolvers(),value=ending==='error'?r.validationError('slice bound',ctx,r.ERROR_KIND.OperationInputFailed):ending;
 const input=delivery==='ready'?value:delivery==='sync'?ready(value):p.promise??p;
 let source=wrap(call(wrap(['A']),'concat',[call(wrap(['B',,'D','E']),'slice',[0,input]),['Z']]));
 if(history==='crop')source=wrap(call(source,'slice',[-2]));if(history==='copy')source=wrap(call(source,'copyWithin',[0,2,5]));if(history==='reverse-twice')source=wrap(call(wrap(call(source,'toReversed')),'toReversed'));
 const old=r.capturePath(source,[],ctx),flat=wrap(call(source,'flat',[0]));let cursor;
 const read=reader==='at'?call(flat,'at',[-1]):reader==='includes'?call(flat,'includes',['Z']):reader==='crop'?r.export(wrap(call(flat,'slice',[-1])),[],ctx):(cursor=r.iterate(wrap(call(flat,'slice',[-1])),[],ctx,{windowEnd:1}),cursor.next().then(item=>item.done?'done':r.lookupPath(item.value,[],ctx)));
 const state=see(read),expected=reader==='includes'?true:reader==='crop'?['Z']:'Z';await tick();await tick();const during=state();
 p.resolve(value);await tick();await tick();const after=state(),oldTail=await call(old,'at',[-1]);if(cursor)await cursor.return();
 rows.push({mode,delivery,history,reader,ending,expected,during,pass:eq(during,expected),finalPass:eq(after,expected)&&oldTail==='Z'});
}
const controls=[];
for(const mode of [r.CHAIN_MODE.Sequential,r.CHAIN_MODE.Unordered])for(const delivery of ['native','ordered'])for(const kind of ['can-expand','optional-tail','numeric-index']){
 const ctx={execution:new r.Execution()},wrap=v=>new r.Chain(v,ctx,mode),call=(a,m,args=[])=>r.run(a,[],m,args,ctx,{}),p=delivery==='ordered'?new OrderedThenable():Promise.withResolvers(),input=p.promise??p;
 let source,flat,read;
 if(kind==='can-expand'){source=wrap([input,'Z']);flat=wrap(call(source,'flat',[1]));read=call(flat,'at',[-1])}
 else if(kind==='optional-tail'){source=wrap(call(wrap(['A']),'concat',[call(wrap(['Z']),'slice',[0,input])]));flat=wrap(call(source,'flat',[0]));read=call(flat,'at',[-1])}
 else{source=wrap(call(wrap(['A']),'concat',[call(wrap(['B','C']),'slice',[0,input]),['Z']]));flat=wrap(call(source,'flat',[0]));read=call(flat,'lastIndexOf',['Z'])}
 const state=see(read);await tick();await tick();const during=state();p.resolve(kind==='can-expand'?[]:kind==='optional-tail'?0:2);await tick();await tick();const expected=kind==='can-expand'?'Z':kind==='optional-tail'?'A':3;
 controls.push({mode,delivery,kind,during,after:state(),pass:during===pending&&state()===expected});
}
const references=rows.filter(x=>['ready','sync'].includes(x.delivery));
console.log(JSON.stringify({checkout,points:{
 'bounded-zero-depth-suffix':{area:'progress',expected:`all ${rows.length} known suffix/membership observations deliver before the slice bound`,actual:rows.every(x=>x.pass)?`all ${rows.length} known suffix/membership observations deliver before the slice bound`:JSON.stringify({failed:rows.filter(x=>!x.pass).length,byMode:Object.fromEntries([1,2].map(mode=>[mode,rows.filter(x=>x.mode===mode&&!x.pass).length])),examples:rows.filter(x=>!x.pass).slice(0,8)}),pass:rows.every(x=>x.pass)},
 'expansion-membership-index-opposites':{area:'progress',expected:'all 12 opposite controls wait, then deliver their selected result',actual:controls.every(x=>x.pass)?'all 12 opposite controls wait, then deliver their selected result':JSON.stringify(controls),pass:controls.length===12&&controls.every(x=>x.pass)},
 'ready-synchronous-controls':{area:'ordering and repair',expected:`${references.length}/${references.length} reference observations`,actual:`${references.filter(x=>x.pass).length}/${references.length} reference observations`,pass:references.every(x=>x.pass)},
 'final-suffix-and-old-capture':{area:'representation and identity',expected:`${rows.length}/${rows.length} final suffixes and captures, including failed controls`,actual:`${rows.filter(x=>x.finalPass).length}/${rows.length} final suffixes and captures, including failed controls`,pass:rows.every(x=>x.finalPass)}
}}));
