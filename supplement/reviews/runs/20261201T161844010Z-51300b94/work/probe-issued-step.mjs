import path from 'node:path';import{pathToFileURL}from'node:url';
const checkout=process.argv[2],r=await import(pathToFileURL(path.join(checkout,'src/index.js')).href),tick=()=>new Promise(setImmediate),cases=[],points={};
async function setup(mode,ready,keep,startValue,segmented){
 const ctx={execution:new r.Execution(),errorContext:'issued step data owner'},wrap=v=>new r.Chain(v,ctx,mode),gate=Promise.withResolvers();
 const values=[{tag:'A'},{tag:'B'},{tag:'C'}],refs=values.map(v=>new WeakRef(v));
 const base=new r.Chain(r.import(values,ctx),ctx,r.CHAIN_MODE.Sequential),alias=wrap(values[0]);
 const input=segmented?new r.Chain(r.run(base,[],'concat',[new Promise(()=>{})],ctx,{}),ctx,r.CHAIN_MODE.Sequential):base;
 const output=wrap(r.run(input,[],'toSpliced',[ready?startValue:gate.promise,1,'X'],ctx,{}));
 const history=keep?r.capturePath(output,[],ctx):undefined;
 const cursor=r.iterate(output,[],ctx,{metadata:['index0','last']}),other=r.iterate(output,[],ctx);
 const pulled=cursor.next(),close=await cursor.return();await other.return();
 r.assignPath(alias,['tag'],'later',ctx);
 for(const holder of [alias,base,input,output])r.assignPath(holder,[],null,ctx);
 let status='pending';pulled.then(()=>status='ready',()=>status='rejected');await tick();
 return {mode,ready,keep,startValue,segmented,ctx,gate,refs,history,pulled,close:close.done,status:()=>status};
}
for(const mode of [r.CHAIN_MODE.Sequential,r.CHAIN_MODE.Complete])for(const ready of [false,true])for(const keep of [false,true])for(const start of [0,1])for(const segmented of [false,true])cases.push(await setup(mode,ready,keep,start,segmented));
for(let i=0;i<16;i++){await tick();global.gc()}
const failures=[],controls=[];
for(const c of cases){const actual=c.refs.map(x=>Boolean(x.deref()));const expected=c.keep?[!c.ready||c.startValue!==0,!c.ready||c.startValue!==1,true]:[!c.ready||c.startValue!==0,false,false];const good=JSON.stringify(actual)===JSON.stringify(expected);const row={mode:c.mode,ready:c.ready,keep:c.keep,startValue:c.startValue,segmented:c.segmented,actual,expected};if(!good)failures.push(row);if(c.keep)controls.push({...row,pass:good})}
points['close-releases-unread']={area:'ownership',expected:'closed issued point retains its own candidate only; live historical owner retains its remaining array',actual:JSON.stringify({cases:cases.length,failures}),pass:failures.length===0};
let completed=true,pending=true;
for(const c of cases){pending&&=c.close&&(c.ready?c.status()==='ready':c.status()==='pending');c.gate.resolve(c.startValue);const step=await c.pulled;const value=await r.export(step.value,[],c.ctx);completed&&=!step.done&&JSON.stringify(value)===JSON.stringify(c.startValue===0?'X':{tag:'A'})&&await step.metadata.index0===0&&await step.metadata.last===false;r.assignPath(step.value,[],null,c.ctx)}
points['issued-step-survives-return']={area:'progress',expected:'return finishes immediately; unresolved issued point waits for selection then delivers its original value and coordinates',actual:JSON.stringify({completed,pending,cases:cases.length}),pass:completed&&pending};
points['historical-candidate-control']={area:'ownership',expected:'live snapshot retains all not-yet-excluded candidate payloads',actual:JSON.stringify({cases:controls.length,failures:controls.filter(x=>!x.pass)}),pass:controls.every(x=>x.pass)};
console.log(JSON.stringify({checkout,points}));
