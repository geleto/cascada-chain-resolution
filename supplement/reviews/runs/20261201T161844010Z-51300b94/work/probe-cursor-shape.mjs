import path from 'node:path';
import {pathToFileURL} from 'node:url';
const checkout=process.argv[2];
const r=await import(pathToFileURL(path.join(checkout,'src/index.js')).href);
const {ready:sync,OrderedThenable}=await import(pathToFileURL(path.join(checkout,'test/ordered-thenable.js')).href);
const tick=()=>new Promise(setImmediate), cases=[], points={};
const fields=['index0','index','first','last','length','revindex0','revindex'];
function watch(p){const state={state:'pending'};Promise.resolve(p).then(value=>Object.assign(state,{state:'ready',value}),error=>Object.assign(state,{state:'error',error:String(error)}));return state;}
async function setup(side,field,keep,delivery,cut){
 const ctx={execution:new r.Execution(),errorContext:'cursor numeric-only ownership'},mode=r.CHAIN_MODE.Unordered;
 const wrap=v=>new r.Chain(v,ctx,mode),call=(a,m,args)=>r.run(a,[],m,args,ctx,{});
 const gate=delivery==='ordered'?(()=>{const p=new OrderedThenable();return {promise:p,resolve:v=>p.resolve(v)}})():Promise.withResolvers(),a={tag:'A'},b={tag:'B'};
 const ready=delivery==='ready'||delivery==='sync';
 const refs=[new WeakRef(a),new WeakRef(b)];
 const alias=wrap(a),base=wrap(r.import([a],ctx)),fixed=wrap(r.import([b],ctx));
 const variable=wrap(call(base,'slice',[0,ready?(delivery==='sync'?sync(cut):cut):gate.promise]));
 const source=wrap(side==='before'?call(variable,'concat',[r.lookupPath(fixed,[],ctx)]):call(fixed,'concat',[r.lookupPath(variable,[],ctx)]));
 const saved=keep==='history'?r.capturePath(source,[],ctx):undefined;
 const cursor=r.iterate(source,[],ctx,{metadata:field==='all'?fields:field==='none'?[]:[field]});
 let result=watch(cursor.next());
 for(let i=0;i<3&&result.state==='pending';i++)await tick();
 if(result.state!=='ready')throw new Error('fixed occurrence must deliver: '+JSON.stringify({side,field,keep,ready,state:result.state}));
 if(ready&&cut===1&&side==='before'){
  if((await r.lookupPath(result.value.value,[],ctx)).tag!=='A')throw new Error('ready prefix');
  r.assignPath(result.value.value,[],null,ctx);result=watch(cursor.next());await tick();
 }
 const item=result.value,payload=await r.lookupPath(item.value,[],ctx);
 if(payload.tag!=='B')throw new Error('wrong fixed occurrence');
 const metadata=keep==='drop'?undefined:item.metadata;
 const initial=Object.fromEntries(Object.entries(item.metadata??{}).map(([k,v])=>[k,r.isPending(v,ctx)?'pending':v]));
 r.assignPath(item.value,[],null,ctx);
 await cursor.return();
 const done=await cursor.next();
 r.assignPath(alias,['tag'],'later',ctx);
 for(const holder of [alias,base,fixed,variable,source])r.assignPath(holder,[],null,ctx);
 return {side,field,keep,delivery,cut,ready,ctx,gate,refs,metadata,initial,saved,cursor:new WeakRef(cursor),done:done.done};
}
for(const side of ['before','after'])for(const field of ['none','index0','index','first','length','revindex0','revindex','last','all'])for(const keep of ['metadata','drop','history'])for(const delivery of ['ready','sync','native','ordered'])for(const cut of [0,1])cases.push(await setup(side,field,keep,delivery,cut));
for(let i=0;i<16;i++){await tick();global.gc();}
const observed=cases.map(c=>({side:c.side,field:c.field,keep:c.keep,delivery:c.delivery,cut:c.cut,ready:c.ready,retained:c.refs.map(x=>Boolean(x.deref())),cursor:Boolean(c.cursor.deref()),initial:c.initial}));
const exclusions=observed.filter(c=>c.keep!=='history'),opposites=observed.filter(c=>c.keep==='history'&&!c.ready);
const retained=exclusions.filter(c=>c.retained.some(Boolean)||c.cursor);
points['numeric-only-releases-payload']={area:'ownership',expected:'no child or closed cursor retained once cursor, item binding and source are retired; numeric metadata may remain pending',actual:{cases:exclusions.length,retained},pass:retained.length===0};
points['historical-holder-retains-payload']={area:'ownership',expected:'both children retained by unresolved historical source',actual:{cases:opposites.length,failures:opposites.filter(c=>!c.retained.every(Boolean))},pass:opposites.every(c=>c.retained.every(Boolean))};
const prerequisites=observed.filter(c=>!c.ready).filter(c=>{const expected=c.side==='before'?{index0:'pending',index:'pending',first:'pending',length:'pending',last:true,revindex0:0,revindex:1}:{index0:0,index:1,first:true,length:'pending',last:'pending',revindex0:'pending',revindex:'pending'};return Object.entries(c.initial).some(([k,v])=>v!==expected[k])});
points['independent-metadata-prerequisites']={area:'progress',expected:'a fixed suffix has ready last/reverse indexes despite pending forward index; a fixed prefix has ready first/forward indexes despite pending trailing width',actual:{cases:observed.filter(c=>!c.ready).length,failures:prerequisites},pass:prerequisites.length===0};
let values=true,metadataOK=true;
for(const c of cases){
 c.gate.resolve(c.cut); await tick();
 if(c.saved){const old=c.cut?(c.side==='before'?[{tag:'A'},{tag:'B'}]:[{tag:'B'},{tag:'A'}]):[{tag:'B'}];values&&=JSON.stringify(await r.export(c.saved,[],c.ctx))===JSON.stringify(old);}
 const idx=c.side==='before'?c.cut:0,rev=c.side==='after'?c.cut:0;
 const expected={index0:idx,index:idx+1,first:idx===0,last:rev===0,length:1+c.cut,revindex0:rev,revindex:rev+1};
 if(c.metadata)for(const [k,v] of Object.entries(c.metadata))metadataOK&&=await v===expected[k];
 values&&=c.done;
}
points['metadata-after-close']={area:'method and cursor surface',expected:'surviving metadata resolves to ready-reference coordinates after return and width delivery',actual:{metadataOK,cases:cases.length},pass:metadataOK};
points['captured-values-after-alias-write']={area:'ordering and repair',expected:'saved old sources match ready reference with A unchanged by alias write, and closed cursors remain done',actual:{values,cases:cases.length},pass:values};
for(let i=0;i<16;i++){await tick();global.gc();}
const settledLeaks=cases.filter(c=>c.keep!=='history').filter(c=>c.refs.some(x=>x.deref())||c.cursor.deref()).map(c=>({side:c.side,field:c.field,keep:c.keep,delivery:c.delivery,cut:c.cut}));
points['settled-shape-releases-payload']={area:'ownership',expected:'all nonhistorical payloads and cursors collect after width delivery',actual:{cases:exclusions.length,failures:settledLeaks},pass:settledLeaks.length===0};
for(const point of Object.values(points))point.actual=JSON.stringify(point.actual);
console.log(JSON.stringify({checkout,points}));
