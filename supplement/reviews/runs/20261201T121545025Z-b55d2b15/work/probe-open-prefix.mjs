import path from 'node:path';import {pathToFileURL} from 'node:url';
const checkout=process.argv[2],from=rel=>pathToFileURL(path.join(checkout,rel)).href,r=await import(from('src/index.js'));
const {OrderedThenable}=await import(from('test/ordered-thenable.js'));
const tick=()=>new Promise(setImmediate),points={},rows=[];
function observe(v){let value='pending';Promise.resolve(v).then(x=>value=x);return()=>value}
for(const mode of [r.CHAIN_MODE.Sequential,r.CHAIN_MODE.Unordered])for(const method of ['slice','toReversed','flat'])for(const marker of [false,true])for(const error of [false,true])for(const timing of ['early','fresh','ready'])for(const delivery of ['native','ordered']) {
 const ctx={execution:new r.Execution(),errorContext:'open append prefix projection'},wrap=v=>new r.Chain(v,ctx,mode),call=(a,m,args=[])=>r.run(a,[],m,args,ctx,{});
 const a=wrap([]),old=wrap(r.lookupPath(a,[],ctx));let inside;
 const deferred=delivery==='native'?Promise.withResolvers():new OrderedThenable(),hold=deferred.promise??deferred;
 const entry=r.enter(a,[],ctx,{mayPoisonScope:false,mayEmitMissingOutput:marker,maximumCount:2},ch=>{inside=ch;return hold});
 const cause=r.createPoisonError('established contribution',ctx);
 const append=()=>error&&marker?r.appendMissingOutput(inside,cause,ctx):r.run(inside,[],'push',[error?cause:'A'],ctx,{mutationScopeDepth:0});
 if(timing==='ready'){append();deferred.resolve();await entry}
 const out=wrap(call(a,method));let status;
 if(timing!=='fresh')status=observe(r.hasError(out,[],ctx));
 if(timing!=='ready'){append();await tick();if(timing==='fresh')status=observe(r.hasError(out,[],ctx))}
 await tick();const during=status();
 if(timing!=='ready'){deferred.resolve();await entry}await tick();
 const exact=await r.getErrors(out,[],ctx),expectedError=error;
 rows.push({mode,method,marker,error,timing,delivery,during,after:status(),exact:error?exact===cause:exact===null,oldHealthy:r.hasError(old,[],ctx)===false});
}
const demanded=rows.filter(x=>x.error&&x.timing!=='ready'&&x.method!=='slice'),opposite=rows.filter(x=>!x.error&&x.timing!=='ready'),controls=rows.filter(x=>x.method==='slice'||x.timing==='ready');
points['open-prefix-projections-progress']={area:'progress',expected:'32 solo early/fresh mapped queries observe the established Error before issuer closure',actual:JSON.stringify(demanded),pass:demanded.length===32&&demanded.every(x=>x.during===true)};
points['healthy-issuer-may-still-error']={area:'progress',expected:'all healthy open queries wait, then finish false on closure',actual:JSON.stringify(opposite),pass:opposite.every(x=>x.during==='pending'&&x.after===false&&x.exact)};
points['direct-slice-and-ready-reference']={area:'progress',expected:'all ready and direct-prefix controls match their permitted result',actual:JSON.stringify(controls),pass:controls.every(x=>x.during===(x.timing==='ready'?x.error:x.error?true:'pending'))};
points['final-causes-and-old-capture']={area:'ordering and repair',expected:'all 144 mapped captures preserve final cause and older empty version',actual:String(rows.length)+' captures checked',pass:rows.length===144&&rows.every(x=>x.after===x.error&&x.exact&&x.oldHealthy)};
console.log(JSON.stringify({checkout,points}));
