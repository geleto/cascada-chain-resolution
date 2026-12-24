import {K,world,control,tick,watch} from './public.mjs'
const [kind='ordered',maskString='63',options='all',order='reverse',preFlag='yes',names='SU',values='plain']=process.argv.slice(2)
const mask=Number(maskString)
const modes={S:1,U:2,C:0}
async function run(mask, options) {
 const w=world(modes[names[0]]), E=K.validationError('mark',w.op('mark'),K.ERROR_KIND.OperationInputFailed)
 const base=values==='seed'?[2,1,,]:['A','B',,'D'];if(values!=='seed')base.length=3
 const src=w.chain(base);if(preFlag==='yes')K.poisonPath(src,[1],E,w.op('poison'))
 const inputValues=values==='seed'?[3,1,0,1,0,2]:['unused',1,0,1,0,2]
 const cc=inputValues.map((v,i)=>control(mask&(1<<i)?kind:'ready',v)), input=cc.map(c=>c.input)
 const detailed=['all','queries','full','family'].includes(options), h=w.op
 let mid=src, target
 function version(x){return K.capturePath(x,[],h('version'),modes[names[1]])}
 if(!options.startsWith('nofill')){
   const v=w.call(src,'fill',input.slice(0,3),true)
   if(detailed)w.exp(w.chain(v,modes[names[1]]))
   mid=options==='same'?src:version(src)
 }
 const output=w.call(mid,'copyWithin',input.slice(3),true)
 if(detailed)w.exp(w.chain(output,modes[names[1]]))
 target=['same','nofill','direct'].includes(options)?mid:version(mid)
 const saved=options==='all'?version(target):target
 if(options==='all'||options==='delete')K.deletePath(target,[1],h('delete'))
 const early=watch(w.exp(saved))
 const actualEarly=early.status
 const verify=['all','queries','nofillqueries'].includes(options)?[watch(w.read(saved,2)),watch(K.getErrors(saved,[],h('errors')))]:[]
 let effects
 if(options==='effect'){
   effects=[]
   const host=new K.ContextChain({sink:K.externalState({record(v){effects.push(v.join(''))}})},h('ctx'),{sink:{}})
   K.run(host,['sink'],'record',[early.done],h('host'),{mutationScopeDepth:1})
 }
 let releaseOrder=order==='reverse'?[5,4,3,2,1,0]:order==='forward'?[0,1,2,3,4,5]:order.split('').map(Number)
 for(const i of releaseOrder){cc[i].release();await Promise.resolve()}
 await tick()
 const v=await early.done, late=await w.exp(saved), point=await w.read(saved,2)
 const fmt=x=>x===E?'FLAG':x
 const expected=preFlag==='yes'?'FLAG':values==='seed'?[2,2,1]:['A','A','B']
 return {kind,mask,options,order,preFlag,names,values,before:actualEarly,early:fmt(v),late:fmt(late),point:fmt(point),verify:verify.map(x=>fmt(x.value)),effects,bad:JSON.stringify(fmt(v))!==JSON.stringify(expected)}
}
if(process.env.SWEEP){
 const flags=['yes','no']
 for(const name of ['all','queries','simple','direct','same','nofill','effect'])
 for(const m of [63,56,7,32,16,8,4,2,1,0,62,54,60,61,31,47,55,59])
 {const r=await run(m,name);if(r.bad)console.log(JSON.stringify(r))}
}else console.log(JSON.stringify(await run(mask,options)))
