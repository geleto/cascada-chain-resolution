import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import path from 'node:path'
const r=await import(pathToFileURL(path.resolve(process.argv[2],'src/index.js')))
const mutate={mutationScopeDepth:0}, tick=()=>new Promise(setImmediate), P=Symbol('pending')
let section='starting', finished=0
process.on('beforeExit',()=>{if(section){console.error('event loop drained',section);process.exitCode=1}})
function world(mode,name){
 const ctx={execution:new r.Execution(),errorContext:name}, wrap=(v,m=mode)=>new r.Chain(v,ctx,m)
 return {ctx,wrap,call:(a,name,args=[],edit=false)=>r.run(a,[],name,args,ctx,edit?mutate:{}),
   out:(a,p=[])=>r.export(a,p,ctx), err:name=>r.validationError(name,ctx,r.ERROR_KIND.OperationInputFailed)}
}
function observe(v){const box={now:P}; box.done=Promise.resolve(v).then(x=>box.now=x);return box}
const methods=process.argv.slice(3)
for(const mode of Object.values(r.CHAIN_MODE)) for(const opposite of [false,true]) {
 const label=(family)=>section=family+' '+mode+' '+opposite
 if(!methods.length||methods.includes('shape')){
 label('shape')
 const {ctx,out,err,wrap}=world(mode,section), host=Object.freeze([,undefined,Object.freeze({n:1})])
 const a=new r.ContextChain(host,ctx,undefined,mode), old=r.capturePath(a,[],ctx,(mode+1)%3), e=err('flag')
 r.poisonPath(a,[0],e,ctx); const flagged=r.capturePath(a,[],ctx)
 assert.equal(await r.getErrors(flagged,[0],ctx),e)
 if(opposite) r.assignPath(a,[0],undefined,ctx); else r.repairPath(a,[0],ctx)
 r.assignPath(a,[4],'gone',ctx);r.deletePath(a,[4],ctx);r.assignPath(a,['length'],3,ctx)
 r.assignPath(a,[2,'n'],2,ctx); const v=await out(a)
 assert.equal(v.length,3);assert.equal(0 in v,opposite);assert.equal(1 in v,true);assert.equal(v[2].n,2)
 assert.deepEqual(await out(old),[,undefined,{n:1}]);assert.equal(await out(flagged,[0]),e);assert.deepEqual(host,[,undefined,{n:1}])
 finished++
 }
 if(!methods.length||methods.includes('edits')){
 label('edits')
 const {ctx,call,wrap,out}=world(mode,section), host=[,'b',undefined], a=new r.ContextChain(host,ctx,undefined,mode)
 const native=host.slice(), holds=[], reverse=c=>wrap(r.lookupPath(c,[],ctx),(mode+2)%3)
 function keep(){holds.push([reverse(a),native.slice()])}
 function edit(m,args){const actual=call(a,m,args,true), expect=native[m](...args);return [wrap(actual),Array.isArray(expect)?expect.slice():expect]}
 const direct=[]
 keep(); direct.push(edit('unshift',['Z']));direct.push(edit('pop',[]));direct.push(edit('shift',[]));direct.push(edit('push',[undefined,'C']))
 keep();direct.push(edit('reverse',[]));const original=wrap(call(a,'toSpliced',[-2,1,'T']))
 const expected=native.toSpliced(-2,1,'T');const withResult=wrap(call(original,'with',[-1,'W']))
 direct.push(edit('splice',[1,opposite?0:1,'M']))
 const result=wrap(call(a,'concat',[['Y']]))
 assert.deepEqual(await out(original),expected);assert.deepEqual(await out(withResult),expected.with(-1,'W'))
 assert.deepEqual(await out(result),native.concat(['Y']));assert.deepEqual(await out(a),native)
 for(const [c,val] of [...holds,...direct])assert.deepEqual(await out(c),val)
 finished++
 }
 if(!methods.length||methods.includes('scalar')){
 label('scalar')
 const {ctx,wrap,call,out,err}=world(mode,section); const shared=['x',,'y'], top=wrap([shared,shared,'tail'])
 assert.deepEqual(await out(wrap(call(top,'flat',[Infinity]))),['x','y','x','y','tail'])
 assert.equal(await call(top,'toString'),[shared,shared,'tail'].toString());assert.equal(await call(top,'join',['|']),[shared,shared,'tail'].join('|'))
 const sorted=wrap([,undefined,'z','a','y']), before=r.capturePath(sorted,[],ctx)
 const result=wrap(call(sorted,'toSorted',[(x,y)=>x.localeCompare(y)]))
 const native=[,undefined,'z','a','y']
 assert.deepEqual(await out(result),native.toSorted((x,y)=>x.localeCompare(y)))
 await call(sorted,'sort',[(x,y)=>x.localeCompare(y)],true);assert.deepEqual(await out(sorted),native.slice().sort())
 assert.deepEqual(await out(before),native)
 let calls=0;const cause=err('comparator'), bad=wrap(opposite?[,'a',undefined]:['z','a'])
 const failed=wrap(call(bad,'toSorted',[()=>{calls++;throw cause}]))
 const f=await r.getErrors(failed,[],ctx)
 assert.equal(calls,opposite?0:1);assert.equal(f,opposite?null:cause)
 const needle=wrap([,undefined,NaN,'x','x'])
 assert.equal(await call(needle,'includes',[NaN]),true);assert.equal(await call(needle,'indexOf',[NaN]),-1)
 assert.equal(await call(needle,'lastIndexOf',['x',opposite?-2:-1]),opposite?3:4)
 const edge=Promise.withResolvers(), cyc=['p',edge.promise,'q']
 const flatten=wrap(call(wrap([cyc,cyc]),'flat',[opposite?1:Infinity]))
 const head=observe(out(flatten,[0]));await tick()
 if(!opposite && mode!==r.CHAIN_MODE.Complete)assert.equal(head.now,'p')
 edge.resolve(cyc);await tick();assert.equal(await head.done,opposite?'p':mode===r.CHAIN_MODE.Complete?await r.getErrors(flatten,[],ctx):'p')
 if(opposite) {const values=await out(flatten);assert.equal(values.length,6);assert.equal(values[1],values[4]);assert.equal(values[1][1],values[1])}
 else {assert.equal(await r.hasError(flatten,[],ctx),true);if(mode!==r.CHAIN_MODE.Complete){assert.equal(await out(flatten,['length']),6);const blocker=await out(flatten,[1]);assert.equal(blocker.kind,r.ERROR_KIND.InvalidArrayOperation);assert.equal(await out(flatten,[3]),mode===r.CHAIN_MODE.Sequential?blocker:'p')}}
 finished++
 }
 if(!methods.length||methods.includes('entry')){
 label('entry')
 const {ctx,wrap,out,call}=world(mode,section), a=wrap(['H']), gate=Promise.withResolvers(), pay=Promise.withResolvers()
 const opts={maximumCount:2,pushOnly:true,mayPoisonScope:false}
 const entry=r.enter(a,[],ctx,opts,outer=>r.enter(outer,[],ctx,{...opts,maximumCount:1},inner=>{
    return gate.promise.then(()=>call(inner,'push',[pay.promise],true))
 }))
 const historical=r.capturePath(a,[],ctx,mode), fast=r.iterate(historical,[],ctx,{metadata:['index0'],windowEnd:1})
 const slow=r.iterate(historical,[],ctx,{metadata:['index0']})
 const f=await fast.next();assert.equal(await out(f.value),'H');assert.equal(await f.metadata.index0,0)
 const s=await slow.next();assert.equal(await out(s.value),'H')
 const parent=call(a,'push',['parent'],true)
 let p
 if(opposite){fast.setWindow(0,2);p=fast.next();assert.equal((await fast.return()).done,true)}
 else {await fast.return();assert.equal((await fast.next()).done,true)}
 gate.resolve();await entry;pay.resolve('inner')
 if(p){const issued=await p;assert.equal(issued.done,false);assert.equal(await out(issued.value),'inner')}
 const next=await slow.next();assert.equal(await out(next.value),'inner');assert.equal(await next.metadata.index0,1)
 assert.equal((await slow.next()).done,true);assert.equal(await parent,3);assert.deepEqual(await out(a),['H','inner','parent'])
 finished++
 }
 if(!methods.length||methods.includes('ownership')){
 label('ownership')
 const {ctx,wrap,out,call,err}=world(mode,section), a=wrap([1],r.CHAIN_MODE.Unordered), e=err('E'), events=[]
 r.appendMissingOutput(a,e,ctx); call(a,'push',['after'],true)
 const hist=r.capturePath(a,[],ctx,mode), lookup=out(hist,[1])
 const query=r.hasError(hist,[],ctx), exact=r.getErrors(hist,[],ctx)
 const host=new r.ContextChain({target:r.externalState({record(x){events.push(x)}})},ctx,{target:{}})
 await r.run(host,['target'],'record',[r.lookupPath(a,[0],ctx)],ctx,{mutationScopeDepth:1})
 if(opposite)r.assignPath(a,[1],'replaced',ctx);else r.repairPath(a,[1],ctx)
 assert.equal(await query,true);assert.equal(await exact,e);assert.equal(await lookup,e)
 assert.equal(await r.getErrors(a,[],ctx),opposite?null:e);assert.equal(await out(a,[2]),'after')
 assert.deepEqual(events,[1]);assert.equal(await r.isPoisoned(hist,[],ctx),false)
 finished++
 }
}
section=null;console.log({passed:finished})
