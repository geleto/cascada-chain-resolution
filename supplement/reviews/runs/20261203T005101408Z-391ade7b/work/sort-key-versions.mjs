import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2])
const load=file=>import(pathToFileURL(path.join(checkout,file)))
const r=await load('src/index.js'),{OrderedThenable}=await load('test/ordered-thenable.js')
const tick=()=>new Promise(setImmediate)
function input(timing,value){
 if(timing==='ready')return {input:value,send(){}}
 if(timing==='sync')return {input:{then(f){f(value)}},send(){}}
 const p=timing==='ordered'?new OrderedThenable():Promise.withResolvers()
 return {input:p.promise??p,send(){p.resolve(value)}}
}
const rows=[]
async function run(mode,method,timing,shape,reverse){
 const ctx={execution:new r.Execution(),errorContext:'captured Array keys'}
 const w=v=>new r.Chain(v,ctx,mode), get=(a,p=[])=>r.lookupPath(a,p,ctx)
 const err=(id)=>r.validationError(id,{...ctx,errorContext:id},r.ERROR_KIND.OperationInputFailed)
 const e1=err('L'),e2=err('R'),a=input(timing,shape==='errors'?e1:'p'),b=input(timing,shape==='errors'?e2:'q')
 let source,control,expected,old,current
 if(shape==='versions'){
   const live=w(['b',a.input,b.input]),snap=r.capturePath(live,[],ctx)
   old=get(snap);r.assignPath(live,[0],'z',ctx);current=get(live)
   const eq=w(['b',a.input,b.input]),equalRoot=get(eq)
   source=w([current,old,equalRoot,old,current,'m'])
   expected=[old,equalRoot,old,'m',current,current]
   control=()=>r.assignPath(live,[0],'a',ctx)
 }else if(shape==='cycle'){
   const native=['b'];native.push(native,a.input,b.input)
   const cycle=get(w(native)),other=get(w(['b','',a.input,b.input]))
   source=w([other,cycle,'!',cycle,other]);expected=['!',other,cycle,cycle,other]
 }else{
   const left=get(w([a.input,Symbol('no text')])),right=get(w([b.input]))
   source=w([left,right,left,right])
 }
 const mutation=method==='mutation', result=r.run(source,[],mutation?'sort':method,[],ctx,mutation?{mutationScopeDepth:0}:{})
 const out=mutation?source:w(result)
 let settled=false;Promise.resolve(result).then(()=>{settled=true})
 await tick();const early=settled
 control?.()
 if(reverse){b.send();await tick();a.send()}else{a.send();await tick();b.send()}
 const value=await result
 let detail,ok
 if(shape==='errors'){
   const leaves=value.errors??[value],kinds=leaves.map(x=>x.kind)
   ok=leaves.includes(e1)&&leaves.includes(e2)&&leaves.length===3&&kinds.filter(k=>k===r.ERROR_KIND.ScalarConversionFailed).length===1
   detail={kinds,retained:[leaves.includes(e1),leaves.includes(e2)]}
 }else{
   const slots=await Promise.all(expected.map((_,i)=>get(out,[i])))
   const flags=slots.map((p,i)=>p===expected[i])
   ok=flags.every(Boolean)&&(shape!=='versions'||old!==current)
   detail={flags,olderAndNewerDistinct:old!==current}
 }
 ok&&=early===['ready','sync'].includes(timing)&&ctx.execution.fatalError===null
 rows.push({mode,method,timing,shape,reverse,ok,early,detail})
}
for(const mode of Object.values(r.CHAIN_MODE))for(const method of ['sort','toSorted','mutation'])
for(const timing of ['ready','sync','ordered','native'])for(const shape of ['versions','cycle','errors'])
for(const reverse of [false,true])await run(mode,method,timing,shape,reverse)
function p(area,expected,shape){
 const xs=rows.filter(x=>x.shape===shape),bad=xs.filter(x=>!x.ok)
 return {area,expected,actual:JSON.stringify({cases:xs.length,failures:bad.length,examples:bad.slice(0,3),sample:xs.at(-1)}),pass:!bad.length}
}
console.log(JSON.stringify({checkout,points:{
 'stable-separate-generations':p('representation and identity','The two captured generations sort on opposite sides of m. Equal keys from distinct roots retain source order and alias multiplicity after a third write.', 'versions'),
 'cycle-key-stability':p('representation and identity','An actual cyclic Array has the same text as the distinct acyclic Array with the cycle edge replaced by empty text. Stable sorting retains their exact issued identities.', 'cycle'),
 'late-independent-key-causes':p('ordering and repair','Every required top-level default key contributes its independent supplied Error. Repeated conversion of a Symbol contributes exactly one intrinsic leaf. Reverse delivery preserves the same exact causes.', 'errors')
}}))
