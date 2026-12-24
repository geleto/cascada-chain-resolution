import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2]),load=file=>import(pathToFileURL(path.join(checkout,file)))
const r=await load('src/index.js'),{OrderedThenable,ready}=await load('test/ordered-thenable.js')
const rows=[]
for(const mode of Object.values(r.CHAIN_MODE))for(const method of ['sort','toSorted','mutation'])
for(const kind of ['ready','sync','native','ordered'])for(const changed of [false,true])for(const reverse of [false,true]){
 const ctx={execution:new r.Execution(),errorContext:'push-only key generations'},w=v=>new r.Chain(v,ctx,mode)
 const p=kind==='ordered'?new OrderedThenable():Promise.withResolvers(),input=kind==='ready'?'p':kind==='sync'?ready('p'):p.promise??p
 const live=w(['b',input]),keep=[]
 let old,current
 await r.enter(live,[],ctx,{maximumCount:2,mayPoisonScope:false},privateArray=>{
   const first=r.capturePath(privateArray,[],ctx);keep.push(first);old=r.lookupPath(first,[],ctx)
   if(changed)r.run(privateArray,[],'push',['z'],ctx,{mutationScopeDepth:0})
   const last=r.capturePath(privateArray,[],ctx);keep.push(last);current=r.lookupPath(last,[],ctx)
 })
 const middle='b,p,m',left=reverse?current:old,right=reverse?old:current
 const data=w([left,middle,right,left,right])
 const mutation=method==='mutation',raw=r.run(data,[],mutation?'sort':method,[],ctx,mutation?{mutationScopeDepth:0}:{})
 p.resolve('p');const out=mutation?data:w(raw);await raw
 const actual=await Promise.all([0,1,2,3,4].map(i=>r.lookupPath(out,[i],ctx)))
 const expected=changed?[old,old,middle,current,current]:[old,old,old,old,middle]
 const ok=actual.every((v,i)=>v===expected[i])&&(changed?old!==current:old===current)&&await r.lookupPath(keep[0],['length'],ctx)===2&&await r.lookupPath(keep[1],['length'],ctx)===(changed?3:2)
 rows.push({mode,method,kind,changed,reverse,ok,actual:actual.map(x=>x===middle?'middle':x===old?'old':x===current?'new':'other')})
}
function point(expect,xs){const bad=xs.filter(x=>!x.ok);return {area:'representation and identity',expected:expect,actual:JSON.stringify({cases:xs.length,failures:bad.length,examples:bad.slice(0,2)}),pass:!bad.length}}
console.log(JSON.stringify({checkout,points:{
 'separate-push-generations':point('The held pre-push Array sorts before b,p,m and the same-origin appended Array after it. Both retained views keep their lengths and aliases.',rows.filter(x=>x.changed)),
 'unchanged-push-reference':point('Without the private push both captured values are identical, prepare the same key and remain in their stable positions ahead of b,p,m.',rows.filter(x=>!x.changed))
}}))
