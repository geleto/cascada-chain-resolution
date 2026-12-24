import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2]),load=f=>import(pathToFileURL(path.join(checkout,f)))
const r=await load('src/index.js'),{ready,OrderedThenable}=await load('test/ordered-thenable.js')
const tick=()=>new Promise(setImmediate)
const watch=v=>{const s={state:'pending'};Promise.resolve(v).then(value=>Object.assign(s,{state:'ok',value}),value=>Object.assign(s,{state:'error',value}));return s}
const points={}
function check(key,area,expected,pass,detail){
 const x=points[key]??={area,expected,pass:true,actual:{count:0,failed:0,examples:[]}}
 x.actual.count++
 if(!pass){x.pass=false;x.actual.failed++;if(x.actual.examples.length<5)x.actual.examples.push(detail)}
}
for(const mode of Object.values(r.CHAIN_MODE))for(const method of ['toReversed','toSpliced','with','slice'])for(const role of ['hole','flagged hole','flagged data','payload','marker'])
for(const kind of ['ready','sync','native','ordered']){
 const ctx={execution:new r.Execution(),errorContext:'copy roles'}
 const chain=(v,m=mode)=>new r.Chain(v,ctx,m)
 const E=r.validationError('same leaf',ctx,r.ERROR_KIND.OperationInputFailed)
 const mappedIndex=method==='toReversed'?1:0
 const gate=kind==='ordered'?new OrderedThenable():Promise.withResolvers(),held=kind==='ordered'||kind==='native'
 const value=held?gate.promise??gate:kind==='sync'?ready(E):E
 const source=chain(role==='marker'?[]:role==='flagged data'?['A']:role==='payload'?[value]:new Array(1),r.CHAIN_MODE.Unordered)
 if(role==='marker')r.appendMissingOutput(source,value,ctx)
 if(role.startsWith('flagged'))r.poisonPath(source,[0],value,ctx)
 r.run(source,[],'push',['tail'],ctx,{mutationScopeDepth:0})
 const captured=r.capturePath(source,[],ctx,mode)
 const copy=chain(r.run(captured,[],method,method==='with'?[1,'tail']:method==='toSpliced'?[2,0]:[],ctx,{}))
 const old=r.capturePath(copy,[],ctx)
 const historical=watch(r.lookupPath(old,[mappedIndex],ctx))
 r.assignPath(source,[0],'new source',ctx)
 r.repairPath(copy,[mappedIndex],ctx)
 const after=watch(r.lookupPath(copy,[mappedIndex],ctx))
 if(held)gate.resolve(E)
 await tick()
 const wanted=role==='marker'||role==='payload'?E:role==='flagged data'?'A':undefined
 const prior=role==='hole'?undefined:E
 const tail=await r.lookupPath(copy,[1-mappedIndex],ctx)
 const spec={mode,method,role,kind,after:after.state,current:after.value===E?'E':after.value,old:historical.value===E?'E':historical.value,tail}
 check('copied-repair-roles','ordering and repair','A permanent marker or Error payload survives repair; only a removable flag reveals the old underlying data or hole',after.state==='ok'&&after.value===wanted&&historical.state==='ok'&&historical.value===prior&&tail==='tail',spec)
 if(role==='hole'||role==='flagged hole'){
  const a=await r.export(copy,[],ctx)
  check('dense-versus-sparse-presence','representation and identity','Repair exposes an own undefined in a dense copy and preserves a hole in a sparse slice',Array.isArray(a)&&a.length===2&&Object.hasOwn(a,mappedIndex)===(method!=='slice'),spec)
 }
}
for(const method of ['toSpliced','with','slice'])for(const selected of [0,1])for(const role of ['flagged','payload'])for(const kind of ['ordered','native']){
 const ctx={execution:new r.Execution(),errorContext:'mixed copy'}
 const wrap=v=>new r.Chain(v,ctx,r.CHAIN_MODE.Unordered)
 const E=r.validationError('first',ctx,r.ERROR_KIND.OperationInputFailed),F=r.validationError('marker',ctx,r.ERROR_KIND.OperationInputFailed)
 const src=wrap(role==='flagged'?['A']:[E]),control=kind==='native'?Promise.withResolvers():new OrderedThenable()
 if(role==='flagged')r.poisonPath(src,[0],E,ctx)
 r.appendMissingOutput(src,F,ctx);r.run(src,[],'push',['B'],ctx,{mutationScopeDepth:0})
 r.run(src,[],'copyWithin',[0,control.promise??control,2],ctx,{mutationScopeDepth:0})
 const dst=wrap(r.run(src,[],method,method==='with'?[2,'B']:method==='toSpliced'?[3,0]:[],ctx,{}))
 const old=r.capturePath(dst,[],ctx),historic=watch(r.lookupPath(old,[0],ctx))
 r.repairPath(dst,[0],ctx)
 const now=watch(r.lookupPath(dst,[0],ctx))
 await tick()
 const waiting=now.state==='pending'&&historic.state==='pending'
 control.resolve(selected);await tick()
 const expected=selected===1?F:role==='flagged'?'A':E
 check('mixed-selection-repair','progress','When selection can keep a removable flag, payload or permanent marker, repaired data waits for the selection and then follows its exact role',waiting&&now.state==='ok'&&now.value===expected&&historic.value===(selected?F:E),{method,selected,role,kind,waiting,state:now.state,now:now.value===E?'E':now.value===F?'F':now.value})
}
for(const p of Object.values(points))p.actual=JSON.stringify(p.actual)
console.log(JSON.stringify({checkout,points}))
