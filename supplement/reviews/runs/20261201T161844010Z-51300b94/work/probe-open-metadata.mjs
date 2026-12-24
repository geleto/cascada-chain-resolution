import path from 'node:path';import{pathToFileURL}from'node:url';import{isDeepStrictEqual}from'node:util';
const checkout=process.argv[2],r=await import(pathToFileURL(path.join(checkout,'src/index.js')).href);
const {OrderedThenable}=await import(pathToFileURL(path.join(checkout,'test/ordered-thenable.js')).href);
const tick=()=>new Promise(setImmediate),points={},rows=[],fields=['index0','index','first','last','length','revindex0','revindex'];
function watch(p){const s={state:'pending'};Promise.resolve(p).then(value=>Object.assign(s,{state:'ready',value}),error=>Object.assign(s,{state:'rejected',error:String(error)}));return s}
function defer(ordered){if(!ordered)return Promise.withResolvers();const p=new OrderedThenable();return {promise:p,resolve:v=>p.resolve(v)}}
for(const contribution of [0,1])for(const closeAt of ['first','second'])for(const reverse of [false,true])for(const ordered of [false,true])for(const slowFirst of [false,true]){
 const ctx={execution:new r.Execution(),errorContext:'nested metadata scheduling'},mode=r.CHAIN_MODE.Unordered,wrap=v=>new r.Chain(v,ctx,mode);
 const gates=['A','N','B'].map(()=>defer(ordered)),hold=defer(ordered),source=wrap([gates[0].promise]);
 const push=(owner,v)=>r.run(owner,[],'push',[v],ctx,{mutationScopeDepth:0});
 let inner,nested;
 const entry=r.enter(source,[],ctx,{mayPoisonScope:false,maximumCount:2},outer=>{
  nested=r.enter(outer,[],ctx,{mayPoisonScope:false,maximumCount:1},ch=>{inner=ch;return hold.promise});
  push(outer,gates[2].promise);
 });
 const saved=r.capturePath(source,[],ctx),fast=r.iterate(saved,[],ctx,{metadata:fields}),slow=r.iterate(saved,[],ctx,{metadata:fields,windowEnd:0});
 const parent=watch(push(source,'P')),slowFirstPull=slow.next(),slowInitial=watch(slowFirstPull);
 if(closeAt==='first')await slow.return();
 let first;if(slowFirst){slow.setWindow(0,1);first=await slowFirstPull;}const a=await fast.next();
 if(!slowFirst){slow.setWindow(0,1);first=await slowFirstPull;}
 const aPayload=watch(r.lookupPath(a.value,[],ctx));
 const b=await fast.next(),bPayload=watch(r.lookupPath(b.value,[],ctx));
 await fast.return();
 let issued,issuedState;
 if(closeAt==='second'){issued=slow.next();issuedState=watch(issued);await slow.return();slow.setWindow(1,2);}
 await tick();
 const before={aPending:aPayload.state==='pending',bPending:bPayload.state==='pending',bIndexPending:r.isPending(b.metadata.index0,ctx),bLast:b.metadata.last===true,parentPending:parent.state==='pending',issuedPending:!issuedState||issuedState.state==='pending'};
 if(contribution)push(inner,gates[1].promise);
 if(!contribution)hold.resolve();
 await tick();
 const structural=closeAt==='first'||issuedState.state==='ready';
 const chosen=issuedState?.value,chosenPayload=chosen&&watch(r.lookupPath(chosen.value,[],ctx));await tick();
 const payloadStillHeld=!chosenPayload||chosenPayload.state==='pending';
 for(const i of (reverse?[2,1,0]:[0,1,2])){gates[i].resolve(['A','N','B'][i]);await tick()}
 hold.resolve();await Promise.all([entry,nested]);await tick();
 const delivered=[a,b,first,...(chosen?[chosen]:[])],metas=[];
 for(const step of delivered){const value=await r.lookupPath(step.value,[],ctx),meta={};for(const[k,v]of Object.entries(step.metadata))meta[k]=await v;const idx=value==='A'?0:value==='N'?1:contribution+1,rev=contribution+1-idx;metas.push({value,actual:meta,expected:{index0:idx,index:idx+1,first:idx===0,last:rev===0,length:contribution+2,revindex0:rev,revindex:rev+1}})}
 const old=await r.export(saved,[],ctx),current=await r.export(source,[],ctx),native=contribution?['A','N','B']:['A','B'];
 rows.push({contribution,closeAt,reverse,ordered,slowFirst,before,structural,payloadStillHeld,metasOK:metas.every(m=>isDeepStrictEqual(m.actual,m.expected)),valuesOK:isDeepStrictEqual(old,native)&&isDeepStrictEqual(current,[...native,'P']),closed:(await fast.next()).done&&(await slow.next()).done});
}
function point(id,area,expected,predicate){const failures=rows.filter(x=>!predicate(x));points[id]={area,expected,actual:JSON.stringify({cases:rows.length,failures}),pass:failures.length===0}}
point('pull-before-payload','progress','A and guaranteed B steps arrive while all payloads, the earlier issuer and numeric B position are pending',x=>Object.values(x.before).every(Boolean)&&x.structural&&x.payloadStillHeld);
point('metadata-independent-of-close-and-window','method and cursor surface','metadata from two independent cursors resolves to ready-reference coordinates after early return and credit update',x=>x.metasOK&&x.closed);
point('nested-before-later-parent','ordering and repair','captured source contains A,[N],B and later parent contains A,[N],B,P in both payload delivery orders',x=>x.valuesOK);
console.log(JSON.stringify({checkout,points}));
