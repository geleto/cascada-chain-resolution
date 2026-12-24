import assert from 'node:assert/strict'
import {K,world,watch,tick,control,mutate} from './public.mjs'
const yes=(x,desc)=>assert.equal(x,true,desc)
function leaves(v){return new Set(v?.errors??(v?[v]:[]))}
async function shape(mode){
  const w=world(mode), raw=[,undefined,'tail'], a=w.chain(K.import(raw,w.op('import')))
  const keep=K.capturePath(a,[],w.op('keep'),(mode+1)%3)
  const E=K.validationError('flag',w.op('flag'),K.ERROR_KIND.OperationInputFailed)
  const F=K.validationError('payload',w.op('payload'),K.ERROR_KIND.OperationInputFailed)
  await K.poisonPath(a,[0],E,w.op('flag'))
  await K.assignPath(a,[1],F,w.op('payload'))
  const snapshot=K.capturePath(a,[],w.op('snapshot'),mode)
  const probe=[w.read(snapshot,0),K.isPoisoned(snapshot,[],w.op('shallow')),K.hasError(snapshot,[],w.op('any')),K.getErrors(snapshot,[],w.op('errors')),w.exp(snapshot)]
  await K.repairPath(a,[0],w.op('repair hole'))
  await K.repairPath(a,[1],w.op('repair payload'))
  assert.equal(w.read(a,0),undefined);assert.equal(w.read(a,1),F)
  assert.deepEqual(await K.getErrors(a,[],w.op('after')),F)
  await K.deletePath(a,[1],w.op('delete'))
  await K.assignPath(a,[5],undefined,w.op('grow'))
  const large=await w.exp(a)
  assert.deepEqual(Object.keys(large),['2','5']);assert.equal(large.length,6)
  await K.assignPath(a,['length'],2,w.op('shrink'))
  await K.assignPath(a,['length'],3,w.op('extend'))
  assert.deepEqual(await w.exp(a),new Array(3))
  assert.deepEqual(await w.exp(keep),raw);assert.deepEqual(Object.keys(raw),['1','2'])
  const [point,shallow,any,exact,exported]=await Promise.all(probe)
  assert.equal(point,E);assert.equal(shallow,false);yes(any);assert.deepEqual(leaves(exact),new Set([E,F]));assert.deepEqual(leaves(exported),new Set([E,F]))
  console.log('shape',mode,'old keys 1,2; flagged hole E; payload F; live keys 2,5 at length 6; no keys after truncate/regrow')
}
async function searchSortFlat(mode){
  const w=world(mode), E=K.validationError('marker',w.op('marker'),K.ERROR_KIND.OperationInputFailed)
  const target=w.chain([],K.CHAIN_MODE.Unordered)
  K.appendMissingOutput(target,E,w.op('append'));w.call(target,'push',['match'],true)
  const received=K.capturePath(target,[],w.op('handoff'),mode)
  assert.equal(await w.call(received,'includes',['match']),true)
  assert.equal(await w.call(received,'indexOf',['match']),E)
  assert.equal(await w.call(received,'lastIndexOf',['match']),1)
  const separator=K.validationError('sep',w.op('sep'),K.ERROR_KIND.OperationInputFailed)
  assert.equal(await w.call(received,'join',[separator]),separator)
  assert.equal(await w.call(received,'toString'),E)
  assert.equal(await w.call(w.chain(['one']),'join',[separator]),'one')
  const shared={k:1}, seen=[], args=[shared,shared,{k:0}]
  const old=w.chain(K.import(args,w.op('import')))
  const sorted=w.chain(w.call(old,'toSorted',[(x,y)=>{seen.push([x.k,y.k,x===y,x===shared||y===shared]);return x.k-y.k}]))
  const native=[];args.toSorted((x,y)=>{native.push([x.k,y.k,x===y,false]);return x.k-y.k})
  assert.deepEqual(seen,native)
  const copy=await w.exp(sorted);assert.equal(copy[1],copy[2]);assert.deepEqual(args.map(x=>x.k),[1,1,0])
  const bad=w.chain([2,1]);const error=await w.call(bad,'sort',[()=>Promise.resolve(0)],true)
  assert.equal(error.kind,'InvalidCallbackResult');assert.equal(await w.read(bad,0),error)
  await K.repairPath(bad,[],w.op('repair sort'));assert.deepEqual(await w.exp(bad),[2,1])
  const branch=[1,[2]],cycle=[];cycle[0]=cycle
  const repeated=w.chain(w.call(w.chain([branch,branch]),'flat',[Infinity]))
  assert.deepEqual(await w.exp(repeated),[1,2,1,2])
  const trueCycle=w.chain(w.call(w.chain([cycle,cycle]),'flat',[Infinity]))
  const ce=await K.getErrors(trueCycle,[],w.op('cycle'))
  assert.equal(ce.kind,'InvalidArrayOperation')
  if(mode!==K.CHAIN_MODE.Complete){assert.equal(await w.read(trueCycle,0),ce);assert.equal(await w.read(trueCycle,1),ce)}
  console.log('scalar',mode,'includes true; indexOf E; lastIndexOf 1; callback trace',JSON.stringify(seen),'alias branches 1,2,1,2; cycle',ce.kind)
}
async function capacity(mode,grow){
  const w=world(mode),M=0xffffffff,initial=new Array(M-1); initial[0]='A'
  const a=w.chain(initial), old=K.capturePath(a,[],w.op('old'),mode)
  const hold=Promise.withResolvers();let inner
  const entry=K.enter(a,[],w.op('open'),{maximumCount:1,mayPoisonScope:false},ref=>{inner=ref;return hold.promise})
  const direct=watch(w.call(a,'push',['P'],true))
  const prefix=watch(w.read(a,0)),suffix=watch(w.call(a,'at',[-1]))
  await tick()
  const before=[prefix.status,suffix.status]
  assert.equal(prefix.status,mode===0?'waiting':'value');assert.equal(suffix.status,'waiting')
  assert.equal(w.read(old,0),'A')
  if(grow)w.call(inner,'push',['X'],true)
  hold.resolve();await entry
  const result=await direct.done,front=await prefix.done,rear=await suffix.done
  if(grow){
    if(mode===0){
      assert.equal(result.kind,'InvalidArrayLength');assert.equal(front,result);assert.equal(rear,result)
      await K.repairPath(a,[],w.op('repair capacity'))
      assert.equal(await w.call(a,'at',[-1]),'X')
    }else{
      assert.equal(result.kind,'InvalidArrayLength');assert.equal(front,'A');assert.equal(rear,result);assert.equal(await w.read(a,'length'),M+1)
      assert.equal(await w.read(a,M-1),'X');assert.equal(await K.hasError(a,[],w.op('any')),true)
    }
  }else{assert.equal(result,M);assert.equal(front,'A');assert.equal(rear,'P')}
  assert.equal(w.read(old,'length'),M-1)
  console.log('capacity',mode,grow,'before',before,'after',result?.kind??result,front?.kind??front,rear?.kind??rear)
}
async function cursors(){
  const w=world(2),E=K.validationError('skip',w.op('skip'),K.ERROR_KIND.OperationInputFailed)
  const p=Promise.withResolvers(),a=w.chain([])
  K.appendMissingOutput(a,E,w.op('missing'))
  w.call(a,'push',[p.promise,'tail'],true)
  const forwarded=w.chain([]), windows=[]
  let credit=0, c
  c=K.iterate(a,[],w.op('bounded'),{windowEnd:1,metadata:['index0','index','first','last','length','revindex','revindex0'],
    onSkip(first,end,cause,count,markers){
      credit+=count;windows.push([first,end,count])
      K.appendMissingOutput(forwarded,cause,w.op('forward'),markers)
      c.setWindow(credit,credit+1)
    }})
  const slow=K.iterate(a,[],w.op('second'),{metadata:['index0']})
  const first=await c.next()
  assert.equal(credit,1);assert.equal(first.metadata.index0,1);assert.deepEqual(first.metadata,{index0:1,index:2,first:false,last:false,length:3,revindex:2,revindex0:1})
  const payload=watch(w.read(first.value));assert.equal(payload.status,'waiting')
  await K.assignPath(a,[1],'new',w.op('later'))
  c.setWindow(2,3);const last=await c.next();assert.equal(w.read(last.value),'tail');yes(last.metadata.last)
  await assert.rejects(c.next(),cause=>cause===E);assert.equal(await w.read(forwarded,0),E)
  const late=[]
  try{for(;;){const step=await slow.next();if(step.done)break;late.push([await step.metadata.index0,watch(w.read(step.value))])}}catch(cause){assert.equal(cause,E)}
  p.resolve('old');assert.equal(await payload.done,'old')
  assert.deepEqual((await Promise.all(late.map(async([i,x])=>[i,await x.done]))).sort(),[[1,'old'],[2,'tail']])
  for(const outstanding of [false,true]){
    const delayed=Promise.withResolvers(), src=w.chain(delayed.promise),cur=K.iterate(src,[],w.op('close'))
    const asked=outstanding?watch(cur.next()):undefined
    assert.equal((await cur.return()).done,true);assert.equal((await cur.next()).done,true)
    if(asked)assert.equal(asked.status,'waiting')
    delayed.resolve(['owed'])
    if(asked)assert.equal(w.read((await asked.done).value),'owed')
  }
  console.log('cursor',JSON.stringify(windows),'one pending payload, saved old value, exact skip cause, two closes')
}
async function effects(mode,reverse){
 const w=world(mode), a=w.chain(['start']), closing=Promise.withResolvers(), x=control('ordered','X'), y=control('native','Y')
 const history=[],other=[]
 const host=new K.ContextChain({one:K.externalState({add(v){history.push(v)}}),two:K.externalState({add(v){other.push(v)}})},w.op('host'),{one:{},two:{}})
 const record=(key,arg)=>K.run(host,[key],'add',[arg],w.op('effect '+key),{mutationScopeDepth:1})
 let entered
 const e=K.enter(a,[],w.op('entry'),{maximumCount:2,mayPoisonScope:false},ref=>{
   entered=ref;w.call(ref,'push',[x.input],true);return closing.promise
 })
 const parent=w.call(a,'push',[y.input],true)
 const first=record('one',w.read(a,1)),second=record('one',y.input)
 record('two','independent')
 await tick();assert.deepEqual(history,[]);assert.deepEqual(other,['independent'])
 if(reverse){y.release();await tick();assert.deepEqual(history,[]);x.release()}else{x.release();await tick();y.release()}
 w.call(entered,'push',['in'],true);closing.resolve()
 await Promise.all([e,parent,first,second])
 assert.deepEqual(history,['X','Y']);assert.deepEqual(await w.exp(a),['start','X','in','Y'])
 console.log('effects',mode,reverse,history,other)
}
for(const m of Object.values(K.CHAIN_MODE)){
 await shape(m);await searchSortFlat(m);for(const grow of [false,true])await capacity(m,grow);for(const r of [false,true])await effects(m,r)
}
await cursors()