import path from 'node:path';
import {pathToFileURL} from 'node:url';
const checkout=process.argv[2],r=await import(pathToFileURL(path.join(checkout,'src/index.js')));
const {ready,OrderedThenable}=await import(pathToFileURL(path.join(checkout,'test/ordered-thenable.js')));
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const watch=value=>{const state={value:'pending'};if(value&&typeof value.then==='function')value.then(v=>state.value=v,e=>state.value={reject:String(e)});else state.value=value;return state;};
const observed=v=>r.isPoisonError(v)?'Error':v;
const failures=[],stats={cases:0,skip:0,wait:0,match:0,repair:0};
for(const mode of [r.CHAIN_MODE.Complete,r.CHAIN_MODE.Sequential,r.CHAIN_MODE.Unordered])
for(const delivery of ['ready','sync','native','ordered'])
for(const present of [false,true])
for(const transform of ['direct','slice','reverse','toReversed','flat']) {
 const ctx={execution:new r.Execution(),errorContext:{}},cause=r.validationError('flag on first occurrence',ctx,r.ERROR_KIND.OperationInputFailed);
 const gate=delivery==='ordered'?new OrderedThenable():Promise.withResolvers(),pending=delivery==='native'||delivery==='ordered';
 const causeInput=delivery==='ready'?cause:delivery==='sync'?ready(cause):delivery==='ordered'?gate:gate.promise;
 const source=new r.Chain(r.import(present?[undefined,'X']:[,'X'],ctx),ctx,mode);
 const prior=r.capturePath(source,[],ctx,mode);
 r.poisonPath(source,[0],causeInput,ctx);
 const copy=transform==='direct'?r.capturePath(source,[],ctx,mode):new r.Chain(r.run(source,[],transform,transform==='flat'?[0]:[],ctx,{}),ctx,mode);
 const methods=['includes','indexOf','lastIndexOf'];
 const queries=methods.map(method=>watch(r.run(copy,[],method,[undefined],ctx,{})));
 const match=watch(r.run(copy,[],'includes',['X'],ctx,{}));
 const status=[watch(r.isPoisoned(source,[],ctx)),watch(r.isPoisoned(source,[0],ctx)),watch(r.getErrors(prior,[],ctx))];
 await tick();
 const hasSlot=present||transform==='toReversed',drops=!present&&transform==='flat';
 const wants=methods.map(method=>!hasSlot&&method!=='includes'?-1:drops?false:pending?'pending':'Error');
 const spec={mode,delivery,present,transform};
 const actual=queries.map(s=>observed(s.value));
 const statusWant=[false,true,null];
 if(!status.every((s,i)=>Object.is(s.value,statusWant[i])))failures.push({stage:'queries',...spec,expected:statusWant,actual:status.map(s=>observed(s.value))});
 for(let i=0;i<methods.length;i++)if(!Object.is(actual[i],wants[i]))failures.push({stage:'presence',...spec,method:methods[i],expected:wants[i],actual:actual[i]});
 if(match.value!==true)failures.push({stage:'match',...spec,expected:true,actual:observed(match.value)});
 stats.cases++;stats.skip+=wants.filter(x=>x===-1).length;stats.wait+=wants.filter(x=>x==='pending').length;stats.match+=match.value===true;
 // Repair only the live owner; earlier captured statuses remain observable.
 r.repairPath(source,[0],ctx);
 const repaired=watch(r.run(source,[],'includes',[undefined],ctx,{}));
 const historical=watch(r.run(prior,[],'indexOf',[undefined],ctx,{}));
 const repairedStatus=[watch(r.isPoisoned(source,[0],ctx)),watch(r.getErrors(source,[],ctx))];
 await tick();
 if(repairedStatus[0].value!==false||repairedStatus[1].value!==null)failures.push({stage:'queries',...spec,expected:[false,null],actual:repairedStatus.map(s=>observed(s.value))});
 if(repaired.value!==true||historical.value!==(present?0:-1))failures.push({stage:'repair',...spec,expected:[true,present?0:-1],actual:[observed(repaired.value),observed(historical.value)]});else stats.repair++;
 if(pending)gate.resolve(cause);
 await tick();
 const final=queries.map(s=>observed(s.value)),expected=wants.map(x=>x==='pending'?'Error':x);
 if(!final.every((v,i)=>Object.is(v,expected[i])))failures.push({stage:'captured',...spec,expected,actual:final});
 for(const holder of [source,copy,prior])r.assignPath(holder,[],null,ctx);
}
const points={};
for(const [key,area,stages,expected]of [
 ['definite-hole-excludes-status','progress',['presence'],'Directional searches skip definitely absent flagged slots; dense copies and includes retain the required status wait'],
 ['independent-match-through-flag','progress',['match'],'An independent eligible X match settles includes immediately'],
 ['shallow-status-and-healthy-errors','method and cursor surface',['queries'],'Shallow queries distinguish root from exact flagged hole, and healthy/repaired getErrors returns null'],
 ['status-capture-and-live-repair','ordering and repair',['repair','captured'],'Repair changes only the current owner; old unflagged and flagged captures preserve their original status']]){
 const bad=failures.filter(f=>stages.includes(f.stage));points[key]={area,expected,actual:JSON.stringify({...stats,failureCount:bad.length,failures:bad.slice(0,40)}),pass:!bad.length};
}
console.log(JSON.stringify({checkout,points}));
