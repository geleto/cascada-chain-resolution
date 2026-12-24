import {r,modes,context,chain,run,gate,ready,turn,receipt,assert} from './lib.mjs'
function canonical(x,seen=new Map()){
 if(r.isPoisonError(x))return {error:(x.errors??[x]).map(y=>y.kind+'/'+y.message).sort()}
 if(Array.isArray(x)){if(seen.has(x))return {ref:seen.get(x)};seen.set(x,seen.size);return Array.from({length:x.length},(_,i)=>Object.hasOwn(x,i)?canonical(x[i],seen):{hole:true})}
 if(x===undefined)return {undef:true}
 return x
}
const starts=[0,1,-1,'error'], firsts=['splice','copyWithin','fill','reverse','sort'],seconds=['slice','toReversed','flat','with','toSorted','at','includes','lastIndexOf']
async function execute(seed,mode,form) {
 const ctx=context('differential'),err=k=>r.validationError(k,ctx,r.ERROR_KIND.OperationInputFailed)
 const late=form==='ordered'||form==='native',binds=[]
 function input(value){const g=gate(form);binds.push([g,value]);return late?g.val:form==='sync'?ready(value):value}
 const root=Array(4);root[1]=input(seed%2?'one':err('payload'));root[2]='two';if(seed%3)root[0]=undefined
 const origin=chain(root,ctx,mode),old=r.capturePath(origin,[],ctx,mode)
 const pos=(seed*7)%4
 if(seed%5!==0)r.poisonPath(origin,[pos],input(err('flag')),ctx)
 const method=firsts[seed%firsts.length], start=starts[Math.floor(seed/5)%4]
 const bound=input(start==='error'?err('bounds'):start)
 const args=method==='splice'?[bound,1,'insert']:method==='copyWithin'?[1,bound,3]:method==='fill'?['fill',bound,3]:[]
 const direct=chain(run(origin,method,args,ctx,true),ctx,mode)
 const next=chain(r.lookupPath(origin,[],ctx),ctx,(mode+seed%3)%3)
 const op=seconds[(seed*3+Math.floor(seed/5))%seconds.length]
 const inp=op==='slice'?[0,3]:op==='with'?[-1,'tail']:op==='flat'?[0]:op==='at'?[-1]:op==='includes'||op==='lastIndexOf'?['two']:[]
 const projected=chain(run(next,op,inp,ctx),ctx,(mode+1)%3)
 const views=[
   r.export(old,[],ctx),r.export(direct,[],ctx),r.export(projected,[],ctx),
   r.isPoisoned(origin,[],ctx),r.hasError(projected,[],ctx),r.getErrors(projected,[],ctx),
   r.lookupPath(next,[pos],ctx),r.isPoisoned(origin,[pos],ctx)
 ]
 r.repairPath(origin,[pos],ctx);r.deletePath(origin,[3],ctx);r.assignPath(origin,[2],'later',ctx)
 views.push(r.export(origin,[],ctx),r.getErrors(origin,[],ctx),r.export(old,[],ctx))
 if(form==='native')binds.reverse()
 for(const [g,value] of binds){g.resolve(value);if(late)await turn()}
 const all=Promise.all(views.map(v=>Promise.resolve(v).then(x=>canonical(x))))
 const obs=await new Promise((resolve,reject)=>{
  const idle=()=>reject(new Error('Quiescent after all external inputs delivered'));process.once('beforeExit',idle)
  all.then(v=>{process.off('beforeExit',idle);resolve(v)},e=>{process.off('beforeExit',idle);reject(e)});setImmediate(()=>{})
 })
 assert.equal(ctx.execution.fatalError,null)
 return {method,op,obs}
}
await receipt('error-differential',async(test,out)=>{
 out.differences=[]
 for(const [mn,mode] of modes)for(let seed=0;seed<120;seed++){
  let baseline
  await test('ready baseline',mn+'/'+seed,async()=>{baseline=await execute(seed,mode,'ready')})
  if(!baseline)continue
  for(const form of ['sync','native','ordered'])await test(form,mn+'/'+seed,async()=>{
   const actual=await execute(seed,mode,form)
   try{assert.deepEqual(actual,baseline)}catch(e){
    if(out.differences.length<50)out.differences.push({seed,mn,form,method:actual.method,op:actual.op,expected:baseline.obs,actual:actual.obs})
    throw e
   }
  })
 }
})
