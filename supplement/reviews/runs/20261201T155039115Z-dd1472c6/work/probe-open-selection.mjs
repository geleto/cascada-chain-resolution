import path from'node:path';import{pathToFileURL}from'node:url';import{isDeepStrictEqual as eq}from'node:util';
const checkout=path.resolve(process.argv[2]),from=f=>pathToFileURL(path.join(checkout,f)).href,r=await import(from('src/index.js')),{OrderedThenable,ready}=await import(from('test/ordered-thenable.js'));
const tick=()=>new Promise(setImmediate),observe=value=>{const s={done:false};Promise.resolve(value).then(value=>Object.assign(s,{done:true,value}),error=>Object.assign(s,{done:true,error}));return s},rows=[];
for(const mode of [1,2])for(const method of ['fill','copyWithin'])for(const query of ['includes','indexOf','hasError','cursor'])for(const positive of [false,true])for(const timing of ['early','fresh','both'])for(const delivery of ['ready','sync','native','ordered']){
 const ctx={execution:new r.Execution(),errorContext:'open fixed-width selection'},wrap=v=>new r.Chain(v,ctx,mode),call=(a,m,args=[])=>r.run(a,[],m,args,ctx,{}),e=r.createPoisonError('selected E',ctx),base=wrap(method==='fill'?['A','B','C']:['A',positive?e:'Q','B','C']),old=r.capturePath(base,[],ctx),control=delivery==='ordered'?new OrderedThenable():Promise.withResolvers(),close=Promise.withResolvers();
 const parameter=method==='fill'?(positive?1:2):(positive?3:2),bound=delivery==='ready'?parameter:delivery==='sync'?ready(parameter):control.promise??control;
 const edited=wrap(call(base,method,method==='fill'?[positive?e:'F',0,bound]:[bound,0,1]));
 const entry=r.enter(edited,[],ctx,{mayPoisonScope:false,maximumCount:2},()=>close.promise),captured=r.capturePath(edited,[],ctx);
 const target='B',at=method==='fill'?1:2;
 const read=()=>{
  if(query==='hasError')return observe(r.hasError(captured,[],ctx));
  if(query==='cursor'){const crop=wrap(call(captured,'slice',[at,at+1])),c=r.iterate(crop,[],ctx),answer=c.next({windowEnd:1});c.return();return observe(answer)}
  return observe(call(captured,query,[target]));
 };
 const early=timing!=='fresh'?read():undefined;await tick();const waited=!early||['ready','sync'].includes(delivery)||!early.done;
 control.resolve(parameter);await tick();const fresh=timing!=='early'?read():undefined;await tick();
 const states=[early,fresh].filter(Boolean),expected=query==='cursor'?(positive?target:method==='fill'?'F':'A'):positive?(query==='indexOf'?at:true):'pending';
 const during=states.every(s=>expected==='pending'?!s.done:s.done&&!s.error&&(query==='cursor'?r.lookupPath(s.value.value,[],ctx):s.value)===expected);
 close.resolve();await entry;await tick();
 const final=states.every(s=>s.done&&!s.error&&(query==='cursor'?r.lookupPath(s.value.value,[],ctx):s.value)===(query==='cursor'?expected:positive?(query==='indexOf'?at:true):query==='indexOf'?-1:false));
 const output=await r.export(captured,[],ctx),model=method==='fill'?(positive?e:['F','F','C']):(positive?e:['A','Q','A','C']);
 const oldOK=await r.lookupPath(old,[0],ctx)==='A'&&await r.lookupPath(old,[1],ctx)===(method==='fill'?'B':positive?e:'Q');
 rows.push({mode,method,query,positive,timing,delivery,waited,during,final,values:eq(output,model)&&oldOK});
}
const positives=rows.filter(x=>x.positive),opposites=rows.filter(x=>!x.positive&&x.query!=='cursor');
console.log(JSON.stringify({checkout,points:{
 'selection-at-fixed-width':{area:'progress',expected:'192 positive early/fresh/both queries deliver after selection while issuer budget remains open',actual:positives.every(x=>x.during)?'192/192':JSON.stringify(positives.filter(x=>!x.during)),pass:positives.length===192&&positives.every(x=>x.during)},
 'future-contribution-opposite':{area:'progress',expected:'144 excluded-match/healthy queries stay pending while the issuer can append a match or Error',actual:opposites.every(x=>x.during)?'144/144':JSON.stringify(opposites.filter(x=>!x.during)),pass:opposites.length===144&&opposites.every(x=>x.during)},
 'controls-and-final-captures':{area:'ordering and repair',expected:'384/384 original control waits, final query answers and old values match issuance',actual:`${rows.filter(x=>x.waited&&x.final&&x.values).length}/384`,pass:rows.length===384&&rows.every(x=>x.waited&&x.final&&x.values)}
}}));
