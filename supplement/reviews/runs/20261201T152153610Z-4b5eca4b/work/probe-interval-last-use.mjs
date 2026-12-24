import path from'node:path';import{pathToFileURL}from'node:url';import{isDeepStrictEqual as eq}from'node:util';
const checkout=path.resolve(process.argv[2]),from=f=>pathToFileURL(path.join(checkout,f)).href,r=await import(from('src/index.js')),{OrderedThenable,ready}=await import(from('test/ordered-thenable.js')),tick=()=>new Promise(setImmediate);
if(!global.gc)throw Error('use evidence runner');
function setup(producer,receiver,method,delivery,saved){
 const ctx={execution:new r.Execution(),errorContext:'selected interval last use'},wrap=(v,mode=producer)=>new r.Chain(v,ctx,mode),tail=Promise.withResolvers(),control=delivery==='ordered'?new OrderedThenable():Promise.withResolvers();
 const child={tag:'old'},alias=wrap(child),base=wrap(r.import([child,'B','C','Z'],ctx)),source=wrap(r.run(base,[],'concat',[tail.promise],ctx,{})),history=saved?r.capturePath(source,[],ctx):undefined;
 const value=method==='fill'?1:2,bound=delivery==='ready'?value:delivery==='sync'?ready(value):control.promise??control;
 const output=wrap(r.run(source,[],method,method==='fill'?['F',0,bound]:[0,1,bound],ctx,{}),receiver);
 for(const holder of [base,source])r.assignPath(holder,[],undefined,ctx);
 return{producer,receiver,method,delivery,saved,ctx,tail,control,value,output,history,alias,child:new WeakRef(child)};
}
const cases=[];for(const producer of [1,2])for(const receiver of [0,1,2])for(const method of ['fill','copyWithin'])for(const delivery of ['ready','sync','native','ordered'])for(const saved of [false,true])cases.push(setup(producer,receiver,method,delivery,saved));
for(const c of cases){c.control.resolve(c.value)}await tick();await tick();
const prefixes=[];for(const c of cases){prefixes.push(await r.lookupPath(c.output,[0],c.ctx)===(c.method==='fill'?'F':'B'));r.assignPath(c.alias,['tag'],'later',c.ctx);r.assignPath(c.alias,[],undefined,c.ctx);c.alias=undefined}
for(let i=0;i<12;i++){await tick();global.gc()}
const rows=cases.map(c=>({producer:c.producer,receiver:c.receiver,method:c.method,delivery:c.delivery,saved:c.saved,retained:!!c.child.deref()}));
let finals=true;for(const c of cases){if(c.saved)finals&&=await r.lookupPath(c.history,[0,'tag'],c.ctx)==='old';c.tail.resolve([]);await tick();finals&&=eq(await r.export(c.output,[],c.ctx),[c.method==='fill'?'F':'B','B','C','Z'])}
const excluded=rows.filter(x=>!x.saved),live=rows.filter(x=>x.saved),reference=excluded.filter(x=>['ready','sync'].includes(x.delivery));
console.log(JSON.stringify({checkout,points:{
 'selected-interval-releases-excluded-child':{area:'ownership',expected:'all 48 excluded children collected while tail stays held',actual:excluded.every(x=>!x.retained)?'all 48 excluded children collected while tail stays held':JSON.stringify(excluded.filter(x=>x.retained)),pass:excluded.length===48&&excluded.every(x=>!x.retained)},
 'historical-holder-retains-old-child':{area:'ownership',expected:'all 48 historical holders retain their old child',actual:`${live.filter(x=>x.retained).length}/48 retained`,pass:live.length===48&&live.every(x=>x.retained)},
 'ready-sync-last-use-control':{area:'ownership',expected:'24/24 ready/synchronous excluded children collected',actual:`${reference.filter(x=>!x.retained).length}/24 ready/synchronous excluded children collected`,pass:reference.length===24&&reference.every(x=>!x.retained)},
 'selected-prefix-progress':{area:'progress',expected:'96/96 prefixes readable before tail',actual:`${prefixes.filter(Boolean).length}/96 prefixes readable before tail`,pass:prefixes.length===96&&prefixes.every(Boolean)},
 'handoff-and-old-values':{area:'representation and identity',expected:'true',actual:String(finals),pass:finals}
}}));
