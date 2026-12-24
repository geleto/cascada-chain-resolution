import path from 'node:path';import{pathToFileURL}from'node:url';import{isDeepStrictEqual as eq}from'node:util';
const checkout=path.resolve(process.argv[2]),from=f=>pathToFileURL(path.join(checkout,f)).href,r=await import(from('src/index.js')),{ready,OrderedThenable}=await import(from('test/ordered-thenable.js'));
const tick=()=>new Promise(setImmediate),observe=value=>{const s={done:false};Promise.resolve(value).then(value=>Object.assign(s,{done:true,value}),error=>Object.assign(s,{done:true,error}));return s},rows=[];
for(const mode of [1,2])for(const method of ['splice','toSpliced'])for(const pad of [false,true])for(const timing of ['early','fresh','both'])for(const delivery of ['ready','sync','native','ordered'])for(const start of [2,0])for(const query of ['includes','indexOf','hasError','cursor','absent','healthy'])for(const terminal of ['close','exhaust']){
 const ctx={execution:new r.Execution(),errorContext:'partial splice in open issuer'},wrap=(v,m=mode)=>new r.Chain(v,ctx,m),call=(a,m,args=[],mutate=false)=>r.run(a,[],m,args,ctx,mutate?{mutationScopeDepth:0}:{}),E=r.createPoisonError('retained E',ctx);
 const make=(value)=>{const d=delivery==='ordered'?new OrderedThenable():Promise.withResolvers();return {value:delivery==='ready'?value:delivery==='sync'?ready(value):d.promise??d,resolve:()=>d.resolve(value)}};
 const a=make(start),b=make(1),close=Promise.withResolvers(),input=['A',query==='hasError'?E:'B','C'],modelInput=input.slice(),source=wrap(input),old=r.capturePath(source,[],ctx),edited=wrap(call(source,method,[a.value,b.value]));
 if(pad)r.assignPath(edited,[2],'T',ctx);
 let inner;const entry=r.enter(edited,[],ctx,{mayPoisonScope:false,maximumCount:1},e=>{inner=e;return close.promise});const cap=r.capturePath(edited,[],ctx);call(edited,'push',['L'],true);
 const read=()=>{
  if(query==='hasError'||query==='healthy')return observe(r.hasError(cap,[],ctx));
  if(query==='cursor'){const crop=wrap(call(cap,'slice',[0,1])),c=r.iterate(crop,[],ctx,{windowEnd:1,onSkip(){}});const s=observe(c.next());c.return();return s}
  return observe(call(cap,query==='absent'?'includes':query,[query==='absent'?'Z':'A']));
 };
 const early=timing!=='fresh'?read():undefined;await tick();
 const initial=!early||['ready','sync'].includes(delivery)||!early.done;
 a.resolve();await tick();const fresh=timing!=='early'?read():undefined;await tick();const states=[early,fresh].filter(Boolean);
 const val=s=>query==='cursor'&&s.done&&!s.error?r.lookupPath(s.value.value,[],ctx):s.value;
 const match=v=>states.every(s=>s.done&&!s.error&&eq(val(s),v)),waiting=()=>states.every(s=>!s.done);
 const positive=!['absent','healthy'].includes(query),expected=query==='indexOf'?0:query==='cursor'?'A':true;
 const deferred=['native','ordered'].includes(delivery),refined=positive?(start===2?match(expected):deferred?waiting():true):waiting();
 b.resolve();await tick();
 const finalExpected=query==='indexOf'?(start===2?0:-1):query==='cursor'?(start===2?'A':'B'):query==='hasError'?true:query==='includes'?start===2:false;
 const afterCount=positive&&!(start===0&&['includes','indexOf'].includes(query))?match(finalExpected):waiting();
 if(terminal==='exhaust')call(inner,'push',['P'],true);else close.resolve();
 await tick();const endProgress=match(finalExpected);
 close.resolve();const entryState=observe(entry);await tick();
 const model=modelInput.toSpliced(start,1);if(pad)model[2]='T';if(terminal==='exhaust')model.push('P');
 const expectedExport=model.includes(E)?E:model;
 const exports=[cap,edited,old].map(c=>observe(r.export(c,[],ctx)));await tick();
 const [captured,current,oldValue]=exports.map(s=>s.done?s.value:'pending');
 const values=entryState.done&&exports.every(s=>s.done&&!s.error)&&eq(captured,expectedExport)&&eq(current,model.includes(E)?E:[...model,'L'])&&eq(oldValue,modelInput.includes(E)?E:modelInput);
 rows.push({mode,method,pad,timing,delivery,start,query,terminal,initial,refined,afterCount,endProgress,values,final:match(finalExpected),...(!values?{captured,current,oldValue,model}: {})});
}
const point=(area,list,predicate,description)=>({area,expected:description,actual:JSON.stringify({passed:list.filter(predicate).length,total:list.length,failures:list.filter(x=>!predicate(x)).slice(0,24)}),pass:list.every(predicate)});
console.log(JSON.stringify({checkout,points:{
 'prefix-refinement':point('progress',rows.filter(x=>x.start===2&&!['absent','healthy'].includes(x.query)),x=>x.refined,'Every selected retained-prefix query completes while count and issuer remain open'),
 'genuine-alternative':point('progress',rows.filter(x=>x.start===0&&['native','ordered'].includes(x.delivery)&&!['absent','healthy'].includes(x.query)),x=>x.refined,'Each ambiguous prefix waits for its still-required count'),
 'future-contribution':point('progress',rows.filter(x=>['absent','healthy'].includes(x.query)),x=>x.refined&&x.afterCount,'Negative queries wait while a future append may supply a match or Error'),
 'terminal-notification':point('method and cursor surface',rows,x=>x.endProgress,'Closing or exhausting the bounded issuer completes captured queries before any remaining body wait'),
 'capture-order':point('ordering and repair',rows,x=>x.initial&&x.afterCount&&x.final&&x.values,'All final values match all-ready/native issuance; early snapshots exclude the later parent append')
}}));
