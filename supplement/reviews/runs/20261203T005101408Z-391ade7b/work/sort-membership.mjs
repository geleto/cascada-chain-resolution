import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2]),load=f=>import(pathToFileURL(path.join(checkout,f)))
const r=await load('src/index.js'),{OrderedThenable}=await load('test/ordered-thenable.js')
const tick=()=>new Promise(setImmediate)
const gate=k=>{const x=k==='native'?Promise.withResolvers():new OrderedThenable();return {input:x.promise??x,resolve:v=>x.resolve(v)}}
function watch(v){const s={done:false};Promise.resolve(v).then(value=>Object.assign(s,{done:true,value}),error=>Object.assign(s,{done:true,error}));return s}
function setup(mode,method,kind,shape,role,position,late){
 const ctx={execution:new r.Execution(),errorContext:'error membership through sort'},w=v=>new r.Chain(v,ctx,mode),hold=gate(kind)
 const err=r.validationError('captured original',ctx,r.ERROR_KIND.OperationInputFailed)
 const member=role==='hole'?new Array(1):[{n:'base'}]
 const path=role==='hole'?[0]:[0,'n'],src=w(member)
 if(role!=='healthy')r.poisonPath(src,path,err,ctx)
 const history=r.capturePath(src,[],ctx)
 const optional=shape==='optional'
 let input
 if(optional){
   const cut=w(r.run(src,[],'toSpliced',[0,hold.input],ctx,{}))
   input=w(r.run(cut,[],'concat',[['z']],ctx,{}))
 }else if(shape==='open')input=w(r.run(src,[],'concat',[hold.input],ctx,{}))
 else {input=src;r.run(src,[],'push',[hold.input],ctx,{mutationScopeDepth:0})}
 const mutation=method==='mutation'
 const result=r.run(input,[],mutation?'sort':method,[],ctx,mutation?{mutationScopeDepth:0}:{})
 const out=mutation?input:w(result),saved=r.capturePath(out,[],ctx,r.CHAIN_MODE.Sequential)
 const exact=watch(r.getErrors(saved,[],ctx)),shallow=watch(r.isPoisoned(saved,[],ctx)),direct=watch(result)
 const first=watch(r.hasError(saved,[0],ctx)),actions=[]
 let actor,atCall
 function supply(who){
  if(actor)return;actor=who
  if(optional){hold.resolve(position==='front'?1:0);return}
  const cell=late==='poison'?err:position==='front'?'!':'z'
  hold.resolve(shape==='open'?[cell]:cell)
 }
 const host=new r.ContextChain({act:r.externalState({ready(v){actions.push(v);atCall={direct:direct.done,shallow:shallow.done,exact:exact.done,first:first.done};if(v)supply('host');return v}})},ctx,{act:{}})
 const observation=watch(r.hasError(saved,[],ctx)),effect=watch(r.run(host,['act'],'ready',[r.hasError(saved,[],ctx)],ctx,{mutationScopeDepth:1}))
 if(!mutation&&role!=='healthy')r.repairPath(src,path,ctx)
 return {ctx,mode,method,kind,shape,role,position,late,mutation,err,src,history,input,saved,direct,exact,shallow,first,observation,effect,actions,actor:()=>actor,atCall:()=>atCall,supply,optional,path}
}
const cases=[]
for(const mode of Object.values(r.CHAIN_MODE))for(const method of ['sort','toSorted','mutation'])for(const kind of ['native','ordered'])
for(const shape of ['fixed','open','optional'])for(const role of ['record','hole','healthy'])
for(const position of ['front','back'])for(const late of shape==='optional'?['text']:['text','poison']){
 if(shape==='open'&&mode===r.CHAIN_MODE.Complete)continue
 // The optional producer uses a present record. toSpliced densifies a source hole.
 if(shape==='optional'&&role!=='record')continue
 cases.push(setup(mode,method,kind,shape,role,position,late))
}
await new Promise(resolve=>process.once('beforeExit',resolve))
for(const c of cases){c.idle={actor:c.actor(),actions:[...c.actions],deep:c.observation.done?c.observation.value:'pending'};c.supply('control')}
await tick();await tick()
const rows=[]
for(const c of cases){
 const present=!c.optional||c.position==='back',has=c.role!=='healthy'&&present||c.late==='poison'
 // A single ordinary Error plus a flagged hole needs no comparison. A record plus a top-level Error needs two.
 const rootFailure=c.late==='poison'&&c.role!=='hole'
 let ok=c.direct.done&&c.exact.done&&c.effect.done&&c.actions.length===1&&c.actions[0]===has&&c.observation.value===has&&c.shallow.value===rootFailure
 const contains=c.exact.value===c.err||c.exact.value?.errors?.includes(c.err)
 ok&&=has?!!contains:c.exact.value===null
 if(!rootFailure){
  // Only records can move to position zero in two different successful orders.
  if(c.late==='text'&&c.role==='record'){
   const expected=c.optional?present:c.position==='back'
   ok&&=c.first.value===expected
  }
  if(c.role==='hole'&&c.late==='text'){
   const at=await r.lookupPath(c.saved,[1],c.ctx);ok&&=at===c.err
   await r.repairPath(c.saved,[1],c.ctx)
   const native=await r.export(c.saved,[],c.ctx);ok&&=Array.isArray(native)&&(1 in native)===(c.method==='toSorted')
  }
 }
 if(c.role!=='healthy')ok&&=await r.lookupPath(c.history,c.path,c.ctx)===c.err
 const certain=!c.optional&&c.role!=='healthy'
 rows.push({mode:c.mode,method:c.method,kind:c.kind,shape:c.shape,role:c.role,position:c.position,late:c.late,certain,idle:c.idle,atCall:c.atCall(),has,rootFailure,first:c.first.value,shallow:c.shallow.value,diagnostic:c.exact.value?.kind,ok})
}
function point(area,expected,xs,f){const bad=xs.filter(x=>!f(x)),groups={};for(const x of xs){const k=[x.shape,x.role,x.method].join('/'),g=groups[k]??=[0,0];g[0]++;if(x.idle.actor==='host')g[1]++}return {area,expected,actual:JSON.stringify({cases:xs.length,failures:bad.length,selfCompleted:xs.filter(x=>x.idle.actor==='host').length,groups,examples:bad.slice(0,2)}),pass:!bad.length}}
console.log(JSON.stringify({checkout,points:{
 'retained-member-authorizes-host':point('progress','A retained nested Error or flagged hole proves deep hasError while sorting. Its host supplies the remaining input unaided, including when sorting will succeed.',rows.filter(x=>x.certain),x=>x.idle.actor==='host'),
 'avoidable-or-absent-member':point('progress','A removable member and an otherwise healthy Array both have a legal clean completion. The host must wait for independent input.',rows.filter(x=>!x.certain),x=>!x.idle.actor&&!x.idle.actions.length&&x.idle.deep==='pending'),
 'permutation-and-role-after-repair':point('representation and identity','A permuted descendant Error leaves the root healthy. A required comparison consuming ordinary Error fails at the root. Captured records, exact causes, sorted hole density and post-repair roles agree with the two legal orders.',rows,x=>x.ok)
}}))
