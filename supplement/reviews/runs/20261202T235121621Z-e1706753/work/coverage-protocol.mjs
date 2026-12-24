import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
const checkout=process.argv[2], from=rel=>pathToFileURL(path.join(checkout,rel)).href;
const r=await import(from('src/index.js'));
const {ready,OrderedThenable}=await import(from('test/ordered-thenable.js'));
const points={}, tick=()=>new Promise(setImmediate), modes=Object.values(r.CHAIN_MODE), mutate={mutationScopeDepth:0};
function record(id,area,expected,actual){const show=v=>typeof v==='string'?v:JSON.stringify(v);points[id]={area,expected:show(expected),actual:show(actual),pass:isDeepStrictEqual(expected,actual)}}
function observe(value){let state={status:'pending'};Promise.resolve(value).then(value=>state={status:'fulfilled',value},error=>state={status:'rejected',error});return()=>state}
function setup(mode){const ctx={execution:new r.Execution(),errorContext:'fixed review protocol'};const wrap=(v,m=mode)=>new r.Chain(v,ctx,m);return {ctx,wrap,call:(a,m,args=[],facts={})=>r.run(a,[],m,args,ctx,facts)}}
function deferred(delivery){if(delivery==='ordered'){const p=new OrderedThenable();return {promise:p,resolve:v=>p.resolve(v)}}return Promise.withResolvers()}
const argsByMethod={at:[1],concat:[[8,,9]],copyWithin:[0,2],fill:[9,1,3],flat:[1],includes:[1],indexOf:[1],join:['|'],lastIndexOf:[1],pop:[],push:[8],reverse:[],shift:[],slice:[1,3],sort:[],splice:[1,2,8],toReversed:[],toSorted:[],toSpliced:[1,2,8],toString:[],unshift:[8],with:[1,8]};
const mutators=new Set(['copyWithin','fill','pop','push','reverse','shift','sort','splice','unshift']);
let catalogue=0,catalogueBad=[];
for(const mode of modes)for(const [method,args0] of Object.entries(argsByMethod))for(const mutation of (mutators.has(method)?[false,true]:[false]))for(const delivery of ['ready','sync','native','ordered']) {
 const {ctx,wrap,call}=setup(mode),raw=[3,,1,2],a=wrap(r.import(raw,ctx)),old=wrap(r.lookupPath(a,[],ctx));
 const ref=[3,,1,2],native=Reflect.apply(Array.prototype[method],ref,structuredClone(args0));
 const expected=mutation||!mutators.has(method)?native:ref;
 const gates=[];const args=args0.map(v=>{if(delivery==='ready')return v;if(delivery==='sync')return ready(v);const p=deferred(delivery);gates.push([p,v]);return p.promise});
 const result=call(a,method,args,mutation?mutate:{});
 for(const [p,v] of gates.reverse())p.resolve(v);
 const out=await r.export(wrap(result),[],ctx),current=await r.export(a,[],ctx),previous=await r.export(old,[],ctx);
 catalogue++;
 if(!isDeepStrictEqual(out,expected)||!isDeepStrictEqual(current,mutation?ref:[3,,1,2])||!isDeepStrictEqual(previous,[3,,1,2])||!isDeepStrictEqual(raw,[3,,1,2]))catalogueBad.push({mode,method,mutation,delivery,out,current,expected});
}
record('method-catalogue','method and cursor surface',`${catalogue} native sparse comparisons, imported sources and old holders preserved`,catalogueBad.length?catalogueBad:`${catalogue} native sparse comparisons, imported sources and old holders preserved`);

const boundaries=[];
for(const mode of modes)for(const delivery of ['ready','sync','native','ordered'])for(const failure of [false,true]) {
 const {ctx,wrap}=setup(mode),p=deferred(delivery),root=wrap({a:[2,1],tag:0}),other=wrap({tag:0});
 const old=wrap(r.lookupPath(root,[],ctx));
 const cmp=failure?42:(x,y)=>x-y,allReady=delivery==='ready'||delivery==='sync';
 const result=r.run(root,['a'],'sort',[allReady?(delivery==='sync'?ready(cmp):cmp):p.promise],ctx,mutate);
 const cursor=r.iterate(root,['a'],ctx,mode===r.CHAIN_MODE.Unordered?{windowEnd:1,onSkip(_start,end){cursor.setWindow(end,end+1)}}:{}),step=observe(cursor.next());
 r.assignPath(root,['tag'],9,ctx,1);r.assignPath(root,['a',0],9,ctx,2);r.assignPath(other,['tag'],7,ctx);
 const closing=observe(cursor.return());
 r.repairPath(root,mode===r.CHAIN_MODE.Complete?[]:['a'],ctx);
 r.run(root,['a'],'push',[3],ctx,{mutationScopeDepth:1});
 await tick();
 const heldOk=allReady||step().status==='pending';
 const closeOk=closing().status==='fulfilled';
 const unrelated=r.lookupPath(other,['tag'],ctx)===7;
 if(!allReady)p.resolve(cmp);await tick();
 const value=await r.export(root,[],ctx),before=await r.export(old,[],ctx),direct=await result;
 const expected={a:failure?[2,1,3]:[9,2,3],tag:failure&&mode===r.CHAIN_MODE.Complete?0:9};
 const stepOk=failure?step().status==='rejected'&&r.isPoisonError(step().error):step().status==='fulfilled'&&r.lookupPath(step().value.value,[],ctx)===1;
 boundaries.push({mode,delivery,failure,pass:heldOk&&closeOk&&unrelated&&stepOk&&isDeepStrictEqual(value,expected)&&isDeepStrictEqual(before,{a:[2,1],tag:0})&&(failure?r.isPoisonError(direct):!r.isPoisonError(direct)),heldOk,closeOk,stepStatus:step().status,value,expected});
}
record('ancestor-barrier-effects-repair','ordering and repair','24 scope, early-close, old-capture and opposite-success traces pass',boundaries.every(x=>x.pass)?'24 scope, early-close, old-capture and opposite-success traces pass':boundaries.filter(x=>!x.pass));

const handoffs=[];
for(const sourceMode of modes)for(const receiving of modes)for(const closeFirst of [false,true]) {
 const {ctx,wrap,call}=setup(sourceMode),p=Promise.withResolvers(),child={tag:'old'},alias=wrap(child);
 const a=wrap([child,'B']),copy=wrap(call(a,'concat',[p.promise])),out=wrap(r.lookupPath(copy,[],ctx),receiving);
 const cursor=r.iterate(out,[],ctx,receiving===r.CHAIN_MODE.Unordered?{windowEnd:1,onSkip(_start,end){cursor.setWindow(end,end+1)}}:{});const step=observe(cursor.next());
 const closing=closeFirst?observe(cursor.return()):undefined;
 r.assignPath(a,[],undefined,ctx);r.assignPath(copy,[],undefined,ctx);r.assignPath(out,[],undefined,ctx);
 r.assignPath(alias,['tag'],'later',ctx);
 await tick();const held=sourceMode!==r.CHAIN_MODE.Complete||step().status==='pending';
 p.resolve([]);await tick();
 const state=step();const old=state.status==='fulfilled'?await r.lookupPath(state.value.value,['tag'],ctx):undefined;
 handoffs.push({sourceMode,receiving,closeFirst,pass:held&&old==='old'&&r.lookupPath(alias,['tag'],ctx)==='later'&&(!closing||closing().status==='fulfilled')});
 if(!closeFirst)await cursor.return();
}
record('cross-mode-pending-handoff','ownership','18 pending capture handoffs preserve old child through alias write and holder release',handoffs.every(x=>x.pass)?'18 pending capture handoffs preserve old child through alias write and holder release':handoffs.filter(x=>!x.pass));

const cursorRows=[];
for(const mode of modes) {
 const {ctx,wrap,call}=setup(mode),p=Promise.withResolvers(),a=wrap([p.promise,,3]);
 const bounded=mode===r.CHAIN_MODE.Unordered;
 const first=r.iterate(a,[],ctx,{metadata:['index0'],...(bounded?{windowEnd:1,onSkip(_start,end){first.setWindow(end,end+1)}}:{})}),second=r.iterate(a,[],ctx);
 const one=observe(first.next()),two=observe(second.next());await tick();
 const delivered=one().status==='fulfilled'&&two().status==='fulfilled';
 const payload=delivered?observe(r.lookupPath(one().value.value,[],ctx)):()=>({status:'bad'});
 const before=payload().status==='pending';
 r.assignPath(a,[1],'later',ctx);r.assignPath(a,['length'],0,ctx);
 const blocked=observe(first.next());await tick();const paced=mode===r.CHAIN_MODE.Unordered?blocked().status==='pending':blocked().status==='fulfilled';
 if(bounded)first.setWindow(1,2);await tick();const hole=blocked().status==='fulfilled'&&r.lookupPath(blocked().value.value,[],ctx)===undefined;
 await first.return();p.resolve('P');await tick();
 const rest=[r.lookupPath((await second.next()).value,[],ctx),r.lookupPath((await second.next()).value,[],ctx)];
 const done=await second.next();
 cursorRows.push({mode,pass:delivered&&before&&paced&&hole&&payload().value==='P'&&isDeepStrictEqual(rest,[undefined,3])&&done.done,delivered,before,paced,hole,payload:payload(),rest,done});
}
record('bounded-two-cursors-payload-and-cow','method and cursor surface','all cursor controls pass',cursorRows.every(x=>x.pass)?'all cursor controls pass':cursorRows.filter(x=>!x.pass));

const entries=[];
for(const missing of [false,true]) {
 const {ctx,wrap,call}=setup(r.CHAIN_MODE.Unordered),source=wrap([]),hold=Promise.withResolvers(),childHold=Promise.withResolvers();let inner,nested;
 const access={mayPoisonScope:false,maximumCount:1};
 const outer=r.enter(source,[],ctx,access,ch=>{inner=ch;return hold.promise});
 const child=r.enter(inner,[],ctx,access,ch=>{nested=ch;return childHold.promise});
 const later=call(source,'push',['B'],mutate),cursor=r.iterate(source,[],ctx,{windowEnd:2,metadata:['index0','last'],onSkip(_start,end){cursor.setWindow(end,end+2)}});
 const step=observe(cursor.next());await tick();
 const initial=step().status==='fulfilled'&&r.lookupPath(step().value.value,[],ctx)==='B'&&r.isPending(step().value.index,ctx);
 const error=r.createPoisonError('missing reserved contribution',ctx);
 if(missing)r.appendMissingOutput(nested,error,ctx);else call(nested,'push',['A'],mutate);
 hold.resolve();await tick();childHold.resolve();await Promise.all([outer,child]);
 let second,terminal;
 try{second=await cursor.next();terminal=second.done?second:await cursor.next()}catch(e){terminal=e}
 const ok=initial&&await step().value.index===1&&await later===2&&(missing?terminal===error:r.lookupPath(second.value,[],ctx)==='A'&&terminal.done);
 entries.push({missing,pass:ok});
}
record('nested-open-issuers-later-parent','method and cursor surface',true,entries.every(x=>x.pass));

const markers=[];
for(const mode of [r.CHAIN_MODE.Sequential,r.CHAIN_MODE.Unordered]) {
 const {ctx,wrap,call}=setup(mode),a=wrap(['A']),error=r.createPoisonError('marker',ctx);
 r.appendMissingOutput(a,error,ctx);call(a,'push',['B'],mutate);
 r.poisonPath(a,[0],error,ctx);const prior=wrap(r.lookupPath(a,[],ctx));r.repairPath(a,[0],ctx);
 const zero=r.lookupPath(a,[0],ctx),old=r.lookupPath(prior,[0],ctx),cursor=r.iterate(a,[],ctx,mode===r.CHAIN_MODE.Unordered?{windowEnd:1,onSkip(_from,end){cursor.setWindow(end,end+1)}}:{});
 const first=await cursor.next();if(mode===r.CHAIN_MODE.Unordered)cursor.setWindow(1,2);let second,last;
 try{second=await cursor.next();if(mode===r.CHAIN_MODE.Unordered)last=await cursor.next()}catch(e){last=e}
 markers.push({mode,pass:zero==='A'&&old===error&&r.lookupPath(first.value,[],ctx)==='A'&&last===error&&(mode!==r.CHAIN_MODE.Unordered||r.lookupPath(second.value,[],ctx)==='B')});
 r.assignPath(a,[],['replaced'],ctx);markers.push({mode,replaced:isDeepStrictEqual(await r.export(a,[],ctx),['replaced']),pass:isDeepStrictEqual(await r.export(a,[],ctx),['replaced'])});
}
record('marker-role-repair-and-supersession','ordering and repair',true,markers.every(x=>x.pass));

const limits=[];
for(const mode of modes) {
 const {ctx,wrap,call}=setup(mode),limit=0xffffffff,a=wrap(new Array(limit));
 const copy=call(a,'concat',[['lost']]);
 if(mode===r.CHAIN_MODE.Complete)limits.push(r.isPoisonError(await copy)&&r.lookupPath(a,['length'],ctx)===limit);
 else {
   const held=wrap(copy),tail=r.lookupPath(held,[limit],ctx);
   limits.push(r.isPoisonError(await tail)&&r.lookupPath(held,['length'],ctx)===limit+1&&r.lookupPath(held,[0],ctx)===undefined);
   const full=r.export(held,[],ctx);limits.push(r.isPoisonError(await full));
 }
}
record('real-capacity-bounded-fallback','representation and identity',true,limits.every(Boolean));

const conversions=[];
for(const mode of modes) {
 const {ctx,wrap,call}=setup(mode),a=wrap([[1,,2],,[3]]);
 conversions.push(isDeepStrictEqual(await r.export(wrap(call(a,'flat',[Infinity])),[],ctx),[1,2,3]));
 const cyc=[];cyc[0]=cyc;const flat=wrap(call(wrap(cyc),'flat',[Infinity]));conversions.push(await r.hasError(flat,[],ctx)===true);
 conversions.push(r.isPoisonError(await call(wrap([Symbol('bad')]),'join',[','])));
 const host=wrap({seen:0,read(x){return {same:x[0]===x[1],tag:x[0].tag}}}),child={tag:'old'},alias=wrap(child),array=wrap([child,child]);
 const result=r.run(host,[],'read',[r.lookupPath(array,[],ctx)],ctx,{});const saved=wrap(result);r.assignPath(alias,['tag'],'later',ctx);
 conversions.push(isDeepStrictEqual(await r.export(saved,[],ctx),{same:true,tag:'old'}));
}
record('flat-conversion-native-snapshot','method and cursor surface',true,conversions.every(Boolean));
console.log(JSON.stringify({checkout,points}));
