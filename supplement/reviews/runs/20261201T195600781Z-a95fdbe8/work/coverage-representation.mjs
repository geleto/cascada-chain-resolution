import path from 'node:path';import {pathToFileURL} from 'node:url';import {isDeepStrictEqual as eq} from 'node:util';
const checkout=path.resolve(process.argv[2]),r=await import(pathToFileURL(path.join(checkout,'src/index.js')).href),tick=()=>new Promise(setImmediate);
const {OrderedThenable,ready}=await import(pathToFileURL(path.join(checkout,'test/ordered-thenable.js')).href);
const ops=[['copy-left','copyWithin',[0,2,5],true],['copy-right','copyWithin',[2,0,4],true],['copy-observe','copyWithin',[3,1,5],false],['reverse','reverse',[],true],['reverse-copy','toReversed',[],false],['slice','slice',[1,5],false],['splice','splice',[1,2,'insert'],true],['splice-copy','splice',[1,2,'insert'],false],['dense-splice','toSpliced',[1,2,'insert'],false],['fill','fill',['insert',1,4],true],['sort','sort',[(a,b)=>a.rank-b.rank],true],['sorted','toSorted',[(a,b)=>a.rank-b.rank],false],['flat','flat',[0],false]];
function signature(roots){const ids=new Map();return roots.map(root=>Array.from({length:root.length},(_,i)=>{if(!(i in root))return 'hole';const x=root[i];if(x===undefined)return 'undefined';if(!x||typeof x!=='object')return x;if(!ids.has(x))ids.set(x,ids.size);return {id:ids.get(x),tag:x.tag,rank:x.rank}}))}
let total=0;const failures=[],ownership=[];
for(const producer of Object.values(r.CHAIN_MODE))for(const consumer of Object.values(r.CHAIN_MODE))for(const shape of [0,1,2])for(const history of ['raw','reverse-twice','concat-empty','splice-zero','indexed-unused'])for(const spec of ops)for(const delivery of ['ready','sync','native','ordered'])for(const schedule of (delivery==='ready'||delivery==='sync'?['source-first']:['source-first','method-first'])){
 const [label,method,rawArgs,mutation]=spec,ctx={execution:new r.Execution(),errorContext:'representation matrix'},wrap=(v,m=producer)=>new r.Chain(v,ctx,m),p=delivery==='ordered'?new OrderedThenable():Promise.withResolvers(),q=delivery==='ordered'?new OrderedThenable():Promise.withResolvers();
 const signal=(deferred,value)=>delivery==='ready'?value:delivery==='sync'?ready(value):(deferred.promise??deferred),sourceControl=signal(p,history==='concat-empty'?[]:0);
 const a={tag:'A',rank:2},b={tag:'B',rank:1},insert={tag:'I',rank:3};
 const input=shape===0?[a,,b,a,undefined]:shape===1?[,a,a,,b]:[b,undefined,a,b,];
 let source=wrap(input);
 if(history==='reverse-twice'){r.run(source,[],'reverse',[],ctx,{mutationScopeDepth:0});r.run(source,[],'reverse',[],ctx,{mutationScopeDepth:0})}
 if(history==='concat-empty')source=wrap(r.run(source,[],'concat',[sourceControl],ctx,{}));
 if(history==='splice-zero')r.run(source,[],'splice',[2,sourceControl],ctx,{mutationScopeDepth:0});
 if(history==='indexed-unused')r.enter(source,[input.length+2],ctx,true,()=>sourceControl);
 const receiver=r.capturePath(source,[],ctx,consumer),old=r.capturePath(receiver,[],ctx),args=rawArgs.map(x=>x==='insert'?insert:x),actualArgs=[...args];
 const controlled=args.findIndex(x=>typeof x==='number');if(controlled>=0)actualArgs[controlled]=signal(q,args[controlled]);
 const direct=wrap(r.run(receiver,[],method,actualArgs,ctx,mutation?{mutationScopeDepth:0}:{}),consumer);
 const after=r.capturePath(receiver,[],ctx,consumer);
 const same=Promise.resolve(r.run(wrap([r.lookupPath(old,[],ctx)],consumer),[],'includes',[r.lookupPath(after,[],ctx)],ctx,{}));
 const index=input.findIndex(x=>x&&typeof x==='object'),alias=wrap(r.lookupPath(old,[index],ctx),consumer);r.assignPath(alias,['rank'],99,ctx);
 const resolveSource=()=>p.resolve(history==='concat-empty'?[]:0),resolveMethod=()=>q.resolve(args[controlled]);
 if(schedule==='source-first'){resolveSource();await tick();resolveMethod()}else{resolveMethod();await tick();resolveSource()}
 const bundle=wrap([r.lookupPath(old,[],ctx),r.lookupPath(after,[],ctx),r.lookupPath(direct,[],ctx)],consumer),output=await r.export(bundle,[],ctx);
 const beforeNative=input.slice(),currentNative=input.slice();let resultNative;
 if(mutation)resultNative=currentNative[method](...args);
 else {const copy=input.slice();resultNative=method==='splice'?(copy.splice(...args),copy):copy[method](...args)}
 const expected=signature([beforeNative,currentNative,resultNative]),actual=signature(output),identity=await same;
 const pass=eq(expected,actual)&&identity===!mutation;
 total++;if(!pass)failures.push({producer,consumer,shape,history,label,delivery,schedule,expected,actual,identity,expectedIdentity:!mutation});
 if(a.rank!==2||b.rank!==1||!eq(actual[0],expected[0]))ownership.push({producer,consumer,shape,history,label,delivery,schedule});
}
console.log(JSON.stringify({checkout,points:{
 'equivalent-sparse-histories':{area:'representation and identity',expected:'10530 matching sparse values, alias partitions and root identities',actual:failures.length?JSON.stringify(failures.slice(0,12)):`${total} matching sparse values, alias partitions and root identities`,pass:total===10530&&failures.length===0},
 'old-occurrences-and-imported-children':{area:'ownership',expected:'10530 preserved snapshots and input children after alias writes',actual:ownership.length?JSON.stringify(ownership.slice(0,12)):`${total} preserved snapshots and input children after alias writes`,pass:total===10530&&ownership.length===0}
}}));
