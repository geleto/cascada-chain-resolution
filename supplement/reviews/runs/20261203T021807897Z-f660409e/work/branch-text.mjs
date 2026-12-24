import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2]),load=f=>import(pathToFileURL(path.join(checkout,f))),plain=process.argv[3]==='plain'
const {instrumentRuntime}=await load('test/runtime-transform.js')
let counts,phase
globalThis.reviewTextDescent=()=>{if(counts)counts[phase]++}
const anchor='function joinArrayText(array, separator, ancestry, operation) {'
const instrumentation=!plain&&instrumentRuntime([['language-conversion.js',[[anchor,anchor+'\n    globalThis.reviewTextDescent()']]]])
const r=await load('src/index.js'),{ready,OrderedThenable}=await load('test/ordered-thenable.js')
const tick=()=>new Promise(setImmediate),rows=[],cuts=[],versions=[]
function context(){return {execution:new r.Execution(),errorContext:'text by ancestry'}}
function input(kind,v){const g=kind==='ordered'?new OrderedThenable():Promise.withResolvers()
 return {v:kind==='ready'?v:kind==='sync'?ready(v):g.promise??g,release:()=>g.resolve(v)}}
for(const mode of Object.values(r.CHAIN_MODE))for(const form of ['siblings','binary'])for(const size of (form==='siblings'?[8,32,128]:[3,5,7]))
for(const kind of ['ready','sync','native','ordered']) {
 const ctx=context(),w=v=>new r.Chain(v,ctx,mode),e=r.validationError('shared scalar',ctx,r.ERROR_KIND.OperationInputFailed)
 const gate=input(kind,form==='siblings'?null:e),leaf=[gate.v]
 let root=leaf
 if(form==='siblings')root=Array(size).fill(leaf)
 else for(let d=0;d<size;d++)root=[root,root]
 const src=w(root),saved=r.capturePath(src,[],ctx)
 counts={issue:0,settle:0};phase='issue'
 const raw=r.run(src,[],'join',[''],ctx,{})
 const measured=counts
 let answer;Promise.resolve(raw).then(v=>answer=v)
 await tick()
 const early=answer!==undefined,expectedEarly=kind==='ready'||kind==='sync'
 phase='settle';gate.release()
 const out=await raw;await tick();counts=undefined
 const proper=form==='siblings'?out==='':out===e
 rows.push({mode,form,size,kind,early,counts:measured,ok:proper&&early===expectedEarly&&await r.lookupPath(saved,['length'],ctx)===(form==='siblings'?size:2)})
}
function cycles(reversed,wrap){
 const a=['a'],shared=['x',a],b=['b',shared];a.push(shared)
 return reversed?[wrap(b),wrap(a)]:[wrap(a),wrap(b)]
}
for(const mode of Object.values(r.CHAIN_MODE))for(const reverse of [false,true])for(const kind of ['ready','sync','native','ordered'])for(const method of ['join','toString','separator']){
 const ctx=context(),w=v=>new r.Chain(v,ctx,mode),gates=[]
 const graph=cycles(reverse,v=>{const g=input(kind,v);gates.push(g);return g.v})
 const oracle=cycles(reverse,v=>v),expected=method==='separator'?['L','R'].join(oracle):method==='join'?oracle.join('|'):oracle.toString()
 const src=w(graph),old=r.capturePath(src,[],ctx)
 const result=method==='separator'?r.run(w(['L','R']),[],'join',[r.lookupPath(src,[],ctx)],ctx,{}):r.run(src,[],method,method==='join'?['|']:[],ctx,{})
 r.assignPath(src,[],['later'],ctx)
 for(const g of gates.reverse())g.release()
 const actual=await result
 cuts.push({mode,reverse,kind,method,expected,actual,ok:actual===expected&&await r.lookupPath(src,[0],ctx)==='later'&&await r.lookupPath(old,[0,0],ctx)===(reverse?'b':'a')})
}
for(const mode of Object.values(r.CHAIN_MODE))for(const kind of ['ready','sync','native','ordered']){
 const ctx=context(),w=v=>new r.Chain(v,ctx,mode),child=w(['one']),a=r.capturePath(child,[],ctx)
 r.assignPath(child,[0],'two',ctx)
 const old=r.lookupPath(a,[],ctx),next=r.lookupPath(child,[],ctx),g=input(kind,'tail')
 const parent=w([old,next,old,next,g.v]),result=r.run(parent,[],'join',['/'],ctx,{})
 r.assignPath(child,[0],'three',ctx);g.release()
 const actual=await result
 versions.push({mode,kind,actual,ok:actual==='one/two/one/two/tail'&&await r.lookupPath(child,[0],ctx)==='three'})
}
if(instrumentation)instrumentation('actual nested text conversions')
function point(area,expected,xs,pred,extra){const bad=xs.filter(x=>!pred(x));return {area,expected,actual:JSON.stringify({cases:xs.length,failed:bad.length,examples:bad.slice(0,3),...extra}),pass:!bad.length}}
const sampled=rows.filter(x=>x.mode===Object.values(r.CHAIN_MODE)[0]&&x.kind==='native').map(({form,size,counts})=>({form,size,...counts}))
const points={
 'same-parent-text':point('representation and identity','Repeated references under one parent yield the same empty string or the same single Error object for every timing.',rows,x=>x.ok),
 'different-cycle-path':point('ordering and repair','A shared nested Array has different text depending on the path that already contains its ancestor. Both orders, both text methods and separator conversion match native all-ready strings.',cuts,x=>x.ok),
 'distinct-child-generations':point('ownership','Old and new child generations contribute their respective text after a further child write.',versions,x=>x.ok)
}
if(!plain)points['actual-text-descents']=point('work','Count actual inner and outer join assembly starts separately at issuance and settlement, with a fixed visible result. Every distinct level in the binary graph still requires conversion.',rows,x=>x.counts.issue+x.counts.settle>=(x.form==='binary'?x.size+1:2),{sampled})
console.log(JSON.stringify({checkout,points}))
