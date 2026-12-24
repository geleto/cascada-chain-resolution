import {K,world,control,watch,tick} from './public.mjs'
const full=process.argv.includes('--full')
for(const method of ['flat','slice','concat','splice','fill'])
for(const form of ['plain','nested','flag','marker'])
for(const method2 of ['toReversed','reverse','slice','none'])
for(const edit of ['assign','delete','none']){
  const w=world(K.CHAIN_MODE.Sequential), E=K.validationError('F',w.op('F'),K.ERROR_KIND.InvalidArrayOperation)
  const a=w.chain(form==='nested'?[[0],0]:[0,0])
  if(form==='flag')K.poisonPath(a,[1],E,w.op('flag'))
  if(form==='marker')K.appendMissingOutput(a,E,w.op('mark'))
  const h=control('native',method==='flat'?0:method==='concat'?[]:1)
  const params={flat:[h.input],slice:[0,h.input],concat:[h.input],splice:[h.input,0,2],fill:[8,0,h.input]}
  const x=w.chain(w.call(a,method,params[method]))
  const y=method2==='none'?x:w.chain(w.call(x,method2,method2==='slice'?[0]:[]))
  if(edit==='assign')K.assignPath(y,[1],7,w.op('assign'))
  if(edit==='delete')K.deletePath(y,[1],w.op('delete'))
  const seen=watch(w.call(y,'includes',[1]))
  const pre=seen.status
  h.release()
  await tick()
  const fresh=watch(w.call(y,'includes',[1]))
  await tick()
  if(full||seen.status==='waiting'||fresh.status==='waiting')console.log({method,form,method2,edit,early:seen.status,fresh:fresh.status,pre,direct:fresh.value===E?'E':fresh.value})
}