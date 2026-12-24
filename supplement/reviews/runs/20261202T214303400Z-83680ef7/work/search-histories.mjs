import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2]),load=f=>import(pathToFileURL(path.join(checkout,f)))
const r=await load('src/index.js'),{ready,OrderedThenable}=await load('test/ordered-thenable.js')
const tick=()=>new Promise(setImmediate)
const watch=v=>{const s={state:'pending'};Promise.resolve(v).then(value=>Object.assign(s,{state:'ok',value}),value=>Object.assign(s,{state:'error',value}));return s}
const cases=new Map()
function record(k,area,expected,good,s){
 const p=cases.get(k)??{area,expected,pass:true,total:0,failed:0,examples:[]};cases.set(k,p);p.total++
 if(!good){p.pass=false;p.failed++;if(p.examples.length<5)p.examples.push(s)}
}
function gate(kind,v){
 const g=kind==='ordered'?new OrderedThenable():Promise.withResolvers()
 return {value:kind==='ready'?v:kind==='sync'?ready(v):g.promise??g,finish(){if(kind==='native'||kind==='ordered')g.resolve(v)}}
}
const A=Symbol('alias'),M=Symbol('marker'),F=Symbol('flagged hole'),P=Symbol('flagged present')
function oracle(seq,method,needle,from){
 const any=method==='includes',back=method==='lastIndexOf',n=seq.length,errors=new Set()
 let j=from===undefined?0:from
 if(j<0)j=n+j
 const lo=back?0:Math.max(0,j),hi=back?Math.min(n-1,j):n-1
 for(let i=back?hi:lo;lo<=i&&i<=hi;i+=back?-1:1){
  const v=seq[i]
  if(!any&&(!(i in seq)||v===F))continue
  if(v===F||v===P||v===M){const e=v===M?'M':'F';if(!any)return e;errors.add(e);continue}
  if(v===needle||any&&Number.isNaN(v)&&Number.isNaN(needle))return any?true:i
 }
 return errors.size?[...errors].sort().join('+'):any?false:-1
}
for(const mode of Object.values(r.CHAIN_MODE))for(const kind of ['ready','sync','native','ordered'])
for(const history of ['sparse','concat','dense reverse'])for(const selected of [0,2,4])
for(const order of ['bound first','selector first']){
 const ctx={execution:new r.Execution(),errorContext:'search histories'},wrap=(x,m=mode)=>new r.Chain(x,ctx,m)
 const em=r.validationError('marker',ctx,r.ERROR_KIND.OperationInputFailed),ef=r.validationError('flag',ctx,r.ERROR_KIND.OperationInputFailed)
 const classify=v=>{
  if(v===em)return 'M';if(v===ef)return 'F'
  if(v?.errors)return [...new Set(v.errors.map(classify))].sort().join('+')
  return v
 }
 const pay=gate(kind,NaN),sel=gate(kind,selected),raw=new Array(5),alias={label:'old'}
 raw[2]=alias;raw[3]=undefined;raw[4]=pay.value
 const stream=wrap(raw,r.CHAIN_MODE.Unordered)
 r.poisonPath(stream,[0],ef,ctx);r.appendMissingOutput(stream,em,ctx)
 const old=r.capturePath(stream,[],ctx),src=r.capturePath(stream,[],ctx,mode)
 r.run(src,[],'copyWithin',[1,sel.value,6],ctx,{mutationScopeDepth:0})
 const ref=[F,,A,undefined,NaN,M];ref.copyWithin(1,selected,6)
 let seq=ref,view=src
 if(history==='concat'){view=wrap(r.run(src,[],'concat',[r.lookupPath(src,[],ctx)],ctx,{}));seq=ref.concat(ref)}
 if(history==='dense reverse'){view=wrap(r.run(src,[],'toReversed',[],ctx,{}));seq=Array.from(ref).reverse().map(v=>v===F?P:v)}
 const bounds=[undefined,0,2,-3,seq.length-1,seq.length,Infinity,-Infinity]
 const ns=[undefined,NaN,A,'missing'],gs=bounds.map(x=>gate(kind,x)),rows=[]
 for(const method of ['includes','indexOf','lastIndexOf'])for(const [bi,from] of bounds.entries())for(const [ni,needle] of ns.entries()){
  const input=needle===A?r.lookupPath(old,[2],ctx):needle
  const value=r.run(view,[],method,[input,gs[bi].value],ctx,{})
  rows.push({method,bi,ni,seen:watch(value),wanted:oracle(seq,method,needle,from)})
 }
 const hostLog=[],chosen=rows.find(x=>x.method==='indexOf'&&x.bi===2&&x.ni===2)
 const host=new r.ContextChain({sink:r.externalState({write(v){hostLog.push(v);return v}})},ctx,{sink:{}})
 // Capture the exact search result while the source is still current.
 const issued=r.run(view,[],'indexOf',[r.lookupPath(old,[2],ctx),gs[2].value],ctx,{})
 const effect=watch(r.run(host,['sink'],'write',[issued],ctx,{mutationScopeDepth:1}))
 r.assignPath(view,[],['replacement'],ctx)
 r.assignPath(stream,[2,'label'],'new',ctx)
 if(order==='bound first'){gs.forEach(g=>g.finish());await tick();sel.finish();pay.finish()}else{sel.finish();pay.finish();await tick();gs.forEach(g=>g.finish())}
 await tick()
 const s={mode,kind,history,selected,order}
 for(const {method,bi,ni,seen,wanted} of rows){
  const got=classify(seen.value)
  record('eligible-search-order','ordering and repair','Search matches the independent slot-role oracle for every directional bound, eligible Error and sparse/dense position',seen.state==='ok'&&Object.is(got,wanted),{...s,method,bi,ni,wanted,got,state:seen.state})
 }
 const wanted=chosen.wanted
 record('search-host-effect','method and cursor surface','The captured directional answer reaches the declared host exactly once when healthy and suppresses the call on a structural Error',effect.state==='ok'&&Object.is(classify(effect.value),wanted)&&(typeof wanted==='number'?hostLog.length===1&&hostLog[0]===wanted:!hostLog.length),{...s,wanted,got:classify(effect.value),hostLog})
 r.repairPath(old,[0],ctx)
 const prefix=wrap(r.run(old,[],'slice',[0,2],ctx,{}))
 const recovered=await r.export(prefix,[],ctx)
 record('history-and-sparse-repair','representation and identity','Repair restores the historical pair of holes and leaves its old aliased child stable through the later write',Array.isArray(recovered)&&recovered.length===2&&!(0 in recovered)&&!(1 in recovered)&&await r.lookupPath(old,[2,'label'],ctx)==='old'&&await r.lookupPath(stream,[2,'label'],ctx)==='new'&&await r.lookupPath(view,[0],ctx)==='replacement',s)
}
const points=Object.fromEntries([...cases].map(([k,{area,expected,pass,total,failed,examples}])=>[k,{area,expected,pass,actual:JSON.stringify({total,failed,examples})}]))
console.log(JSON.stringify({checkout,points}))
