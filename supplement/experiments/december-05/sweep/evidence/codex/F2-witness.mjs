import {K,world,watch,control,tick} from './public.mjs'
const [style='native',schedule='copy-first',write='delete',data='healthy',queries='solo',m='Unordered',observer='export']=process.argv.slice(2)
const w=world(K.CHAIN_MODE[m]),cx=w.op
const a=w.chain(['A','B',,]),F=K.validationError('B flagged',cx('F'),K.ERROR_KIND.OperationInputFailed)
if(data==='flag')K.poisonPath(a,[1],F,cx('flag 1'))
const p=control(style,0),q=control(style,2)
w.call(a,'fill',['X',1,p.input],true)
w.call(a,'copyWithin',[1,0,q.input],true)
const old=K.capturePath(a,[],cx('old'),K.CHAIN_MODE[m])
if(write==='delete')K.deletePath(a,[1],cx('delete 1'))
if(write==='neighbor')K.deletePath(a,[2],cx('delete 2'))
const calls=[]
let result
if(observer==='host'){
 const host=new K.ContextChain({sink:K.externalState({record(v){calls.push(v.slice());return 'called'}})},cx('host'),{sink:{}})
 result=K.run(host,['sink'],'record',[w.read(old)],cx('record'),{mutationScopeDepth:1})
}else result=w.exp(old)
const early=watch(result)
const extra=queries==='extra'?[watch(w.read(old,2)),watch(K.isPoisoned(old,[2],cx('shallow'))),watch(K.hasError(old,[],cx('Boolean'))),watch(K.getErrors(old,[],cx('exact')))]:[]
await tick();const before=early.status
const [first,last]=schedule==='copy-first'?[q,p]:[p,q]
first.release();await tick();const middle=early.status
last.release();await tick()
const fmt=v=>v===F?'F':v
console.log(JSON.stringify({style,schedule,write,data,queries,m,observer,before,middle,firstResult:fmt(await early.done),calls,lateExport:fmt(await w.exp(old)),point:fmt(await w.read(old,2)),extra:extra.map(s=>fmt(s.value)),liveAt1:fmt(await w.read(a,1))}))
