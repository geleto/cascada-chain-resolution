import path from'node:path';import{pathToFileURL}from'node:url';import{isDeepStrictEqual as eq}from'node:util';
const checkout=path.resolve(process.argv[2]),u=f=>pathToFileURL(path.join(checkout,f)),r=await import(u('src/index.js')),{OrderedThenable,ready}=await import(u('test/ordered-thenable.js'));
const tick=()=>new Promise(setImmediate),flush=async()=>{await tick();await tick()},seen=v=>{const s={state:'pending'};Promise.resolve(v).then(value=>Object.assign(s,{state:'value',value}),error=>Object.assign(s,{state:'error',error}));return s};
function encode(x,m=new Map()){if(x===undefined)return{undefined:true};if(!x||typeof x!=='object')return x;if(m.has(x))return{ref:m.get(x)};const id=m.size;m.set(x,id);return Array.isArray(x)?{id,array:Array.from(x,v=>encode(v,m))}:{id,object:Object.fromEntries(Object.entries(x).map(([k,v])=>[k,encode(v,m)]))}}
function model(c){const original=[],shared=['s',original];original.push(shared,7);const next=c.write?[shared,8]:original;return c.reverse?[next,shared]:[shared,next]}
function infinite(c){const root=model(c),out=[];function visit(a,parents){for(const v of a)if(Array.isArray(v)){if(parents.has(v))out.push('#cycle');else visit(v,new Set([...parents,v]))}else out.push(v)}visit(root,new Set([root]));return out}
const rows=[],bad=[],check=(c,k,pass,actual)=>{if(!pass)bad.push({c,key:k,actual})};
for(const mode of[0,1,2])for(const depth of[4,Infinity])for(const reverse of[false,true])for(const write of[false,true])for(const delivery of['ready','sync','native','ordered'])for(const order of[0,1]){
 const c={mode,depth,reverse,write,delivery,order},ctx={execution:new r.Execution(),errorContext:'ready late ancestry reference'},wrap=(v,m=mode)=>new r.Chain(v,ctx,m),clear=a=>r.assignPath(a,[],null,ctx),deferred=delivery==='native'||delivery==='ordered';
 const gate=delivery==='ordered'?new OrderedThenable():Promise.withResolvers(),late=delivery==='ordered'?new OrderedThenable():Promise.withResolvers(),signal=deferred?gate.promise??gate:ready(write);
 const storage=[],shared=['s',storage];storage.push(shared,7);const source=wrap(storage,2),old=r.capturePath(source,[],ctx,2),entry=r.enter(source,[1],ctx,true,ch=>signal.then(w=>{if(w)r.assignPath(ch,[],8,ctx)})),successor=r.capturePath(source,[],ctx,2);
 const value=deferred?late.promise??late:r.lookupPath(successor,[],ctx),input=delivery==='sync'?ready(value):value,baseShared=r.lookupPath(old,[0],ctx),root=wrap(reverse?[input,baseShared]:[baseShared,input]),output=wrap(r.run(root,[],'flat',[depth],ctx,{}));
 const effects=[],host=new r.ContextChain({log:r.externalState({note(v){effects.push(v);return v}})},ctx,{log:{}}),effect=seen(r.run(host,['log'],'note',[r.lookupPath(output,[0],ctx)],ctx,{mutationScopeDepth:1}));
 r.assignPath(source,[0],'later',ctx);await flush();
 if(deferred){const deliver=()=>late.resolve(r.lookupPath(successor,[],ctx));if(order===0)deliver();else gate.resolve(write);await flush();if(order===0)gate.resolve(write);else deliver()}
 await entry;await flush();
 if(depth!==Infinity){const data=await r.export(output,[],ctx);check(c,'finite-native',eq(encode(data),encode(model(c).flat(depth))),{actual:encode(data),expected:encode(model(c).flat(depth))})}
 else if(mode===0){const err=await r.getErrors(output,[],ctx);check(c,'complete-cycle',r.isPoisonError(err),'Complete cycle failure')}
 else{const length=await r.lookupPath(output,['length'],ctx),expected=infinite(c),actual=[];for(let i=0;i<length;i++){await r.repairPath(output,[i],ctx);const v=await r.lookupPath(output,[i],ctx);actual.push(r.isPoisonError(v)?'#cycle':v)}check(c,'infinite-frontier',eq(actual,expected),{actual,expected})}
 await flush();const rejected=depth===Infinity&&mode===0;check(c,'effects',effect.state==='value'&&(rejected?r.isPoisonError(effect.value)&&effects.length===0:effect.value==='s'&&eq(effects,['s'])),{state:effect.state,effects});
 check(c,'later-source-write',await r.lookupPath(source,[0],ctx)==='later','later write commits only on live source');
 for(const ch of[source,old,successor,root,output])clear(ch);r.assignPath(host,[],null,ctx);rows.push(c);
}
const pt=(area,expected,keys)=>{const failures=bad.filter(x=>keys.includes(x.key));return{area,expected,actual:JSON.stringify({programs:rows.length,failures:failures.slice(0,16),failureCount:failures.length}),pass:!failures.length}};
console.log(JSON.stringify({checkout,points:{
 'ready-deferred-alias-graph':pt('representation and identity','Ready/sync/native/ordered finite flattening equals native Arrays, including retained cycle/alias structure',['finite-native']),
 'ready-deferred-cycle-frontier':pt('ordering and repair','All delivery orders match active-ancestry cycle cuts, exact repair and Complete failure',['complete-cycle','infinite-frontier']),
 'ready-deferred-native-effects':pt('ordering and repair','Prefix effects occur once where permitted and never for a Complete cycle failure; later source writes leave captures unchanged',['effects','later-source-write'])
}}));
