import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual as equal} from 'node:util';
const checkout=path.resolve(process.argv[2]),from=file=>pathToFileURL(path.join(checkout,file)).href;
const r=await import(from('src/index.js')),{OrderedThenable,ready}=await import(from('test/ordered-thenable.js'));
const tick=()=>new Promise(setImmediate),pending='<pending>',rows=[];
const observe=value=>{let state=pending;Promise.resolve(value).then(v=>state=v,e=>state={rejected:String(e)});return()=>state};
for(const mode of [r.CHAIN_MODE.Sequential,r.CHAIN_MODE.Unordered])for(const delivery of ['ready','sync','native','ordered'])for(const late of [false])for(const readers of ['early','fresh','both'])for(const route of ['at','crop','reverse'])for(const opposite of [false,true]){
 const ctx={execution:new r.Execution(),errorContext:'clipped copy partition'},wrap=v=>new r.Chain(v,ctx,mode),call=(a,m,args=[])=>r.run(a,[],m,args,ctx,{});
 const width=delivery==='ordered'?new OrderedThenable():Promise.withResolvers(),start=delivery==='ordered'?new OrderedThenable():Promise.withResolvers(),deferred=delivery==='native'||delivery==='ordered';
 const signal=(p,v)=>delivery==='ready'?v:delivery==='sync'?ready(v):p.promise??p;
 const optional=call(wrap(['B','C','D','E']),'slice',[0,signal(width,2)]),source=wrap(call(wrap(['A']),'concat',[optional,['Z']])),old=r.capturePath(source,[],ctx);
 const args=opposite?[1,0,Infinity]:[0,2,5];if(late)args[1]=signal(start,args[1]);
 const copy=wrap(call(source,'copyWithin',args));
 const read=()=>route==='at'?call(copy,'at',[-1]):route==='crop'?r.export(wrap(call(copy,'slice',[-1])),[],ctx):route==='reverse'?r.lookupPath(wrap(call(copy,'toReversed')),[0],ctx):call(wrap(call(copy,'flat')),'at',[-1]);
 const early=readers!=='fresh'?observe(read()):undefined;
 await tick();start.resolve(opposite?0:2);await tick();
 const fresh=readers!=='early'?observe(read()):undefined;await tick();await tick();
 const expected=opposite&&deferred?pending:route==='crop'?[opposite?'C':'Z']:opposite?'C':'Z';
 const during=[early?.(),fresh?.()].filter(x=>x!==undefined),pass=during.every(v=>equal(v,expected));
 width.resolve(2);await tick();await tick();
 const final=await r.export(copy,[],ctx),previous=await r.export(old,[],ctx),native=['A','B','C','Z'];native.copyWithin(opposite?1:0,opposite?0:2,opposite?Infinity:5);
 rows.push({mode,delivery,late,readers,route,opposite,expected,during,pass,finalPass:equal(final,native)&&equal(previous,['A','B','C','Z'])});
}
const selected=rows.filter(x=>!x.opposite),opposite=rows.filter(x=>x.opposite),describe=group=>group.some(x=>!x.pass)?JSON.stringify(group.filter(x=>!x.pass).slice(0,16)):`${group.length}/${group.length} traces`;
console.log(JSON.stringify({checkout,points:{
 'known-rear-through-moving-split':{area:'progress',expected:'72/72 traces',actual:describe(selected),pass:selected.length===72&&selected.every(x=>x.pass)},
 'copy-dependent-rear-waits':{area:'progress',expected:'72/72 traces',actual:describe(opposite),pass:opposite.length===72&&opposite.every(x=>x.pass)},
 'final-values-and-old-source':{area:'representation and identity',expected:'144/144 values and snapshots',actual:`${rows.filter(x=>x.finalPass).length}/${rows.length} values and snapshots`,pass:rows.length===144&&rows.every(x=>x.finalPass)}
}}));
