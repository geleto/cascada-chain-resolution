import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2]),load=file=>import(pathToFileURL(path.join(checkout,file)))
const r=await load('src/index.js'),{OrderedThenable}=await load('test/ordered-thenable.js')
const tick=()=>new Promise(setImmediate)
function create(mode,method,kind,history,fail){
 const ctx={execution:new r.Execution(),errorContext:'copy sort late disposal'},make=v=>new r.Chain(v,ctx,mode)
 const deferred=()=>kind==='ordered'?new OrderedThenable():Promise.withResolvers(),bad=deferred(),tail=deferred()
 let payload={body:[4,8]}, weak=new WeakRef(payload)
 const err=r.validationError('independent tail',{...ctx,errorContext:'last'},r.ERROR_KIND.OperationInputFailed)
 const chain=make([payload,2,bad.promise??bad,tail.promise??tail])
 const old=history?r.capturePath(chain,[],ctx):undefined
 const raw=r.run(chain,[],method,[],ctx,{})
 r.assignPath(chain,[],undefined,ctx);payload=undefined
 bad.resolve(fail?Symbol('late'):3)
 return {mode,method,kind,history,fail,ctx,weak,raw,old,tail,err}
}
const cases=[]
for(const mode of Object.values(r.CHAIN_MODE))for(const method of ['sort','toSorted'])for(const kind of ['native','ordered'])
for(const h of [false,true])for(const fail of [false,true])cases.push(create(mode,method,kind,h,fail))
for(let i=0;i<30;i++){await tick();global.gc()}
const rows=[]
for(const c of cases){
 const retained=!!c.weak.deref();c.tail.resolve(c.fail?c.err:4)
 const result=await c.raw
 const oldOK=!c.history||await r.lookupPath(c.old,[0,'body',1],c.ctx)===8
 const final=c.fail?result.errors?.length===2&&result.errors.includes(c.err)&&result.errors.some(e=>e.kind===r.ERROR_KIND.ScalarConversionFailed):
 await r.lookupPath(new r.Chain(result,c.ctx,c.mode),[3,'body',1],c.ctx)===8
 rows.push({mode:c.mode,method:c.method,kind:c.kind,fail:c.fail,history:c.history,retained,final:!!final&&oldOK})
}
function p(expected,xs,retained){const bad=xs.filter(x=>x.retained!==retained||!x.final);return {area:'ownership',expected,actual:JSON.stringify({cases:xs.length,stillReachable:xs.filter(x=>x.retained).length,failures:bad.length,examples:bad.slice(0,3)}),pass:!bad.length}}
console.log(JSON.stringify({checkout,points:{
 'discard-late-failed-data':p('A copying sort proven to fail by a late delivery owes the remaining exact cause. Once the source is dropped, its prepared healthy record can collect while the tail is outstanding.',rows.filter(x=>x.fail&&!x.history),false),
 'retain-possible-permutation-or-history':p('The same healthy record stays live for a successful pending sort or a historical reader. Both receive its original value after the tail.',rows.filter(x=>!x.fail||x.history),true)
}}))
