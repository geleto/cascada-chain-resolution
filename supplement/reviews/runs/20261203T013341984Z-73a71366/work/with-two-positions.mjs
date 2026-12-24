import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2]),load=f=>import(pathToFileURL(path.join(checkout,f))),r=await load('src/index.js')
const {OrderedThenable,ready}=await load('test/ordered-thenable.js'),tick=()=>new Promise(setImmediate)
const gate=kind=>{const d=kind==='ordered'?new OrderedThenable():Promise.withResolvers();return {v:d.promise??d,set:v=>d.resolve(v)}}
function see(v){const s={done:false};Promise.resolve(v).then(value=>Object.assign(s,{done:true,value}));return s}
function make(mode,recv,kind,shape,idx,late,reader){
 const ctx={execution:new r.Execution(),errorContext:'one overwritten position'},w=(v,m=mode)=>new r.Chain(v,ctx,m),index=gate(kind),p=gate(kind)
 const error=n=>r.validationError(n,{...ctx,errorContext:n},r.ERROR_KIND.OperationInputFailed),a=error('left'),b=error('right')
 const only=shape==='one-position',alias=shape==='alias'||shape==='span',holes=shape==='flagged-holes'
 const left={e:a,...(only?{f:b}:{})},right=only?{ok:1}:alias?left:{e:b}
 const input=late?p.v:right
 let src
 if(holes){src=w(new Array(2));r.poisonPath(src,[0],a,ctx);r.poisonPath(src,[1],alias?a:b,ctx)}
 else if(shape==='span'){src=w(new Array(2));r.run(src,[],'fill',[late?p.v:left,0,2],ctx,{mutationScopeDepth:0})}
 else src=w([left,input])
 const old=r.capturePath(src,[],ctx),raw=r.run(src,[],'with',[index.v,'new'],ctx,{}),out=r.capturePath(w(raw),[],ctx,recv)
 const exact=reader==='solo'?undefined:see(r.getErrors(out,[],ctx)),shallow=reader==='solo'?undefined:see(r.isPoisoned(out,[],ctx)),direct=reader==='solo'?undefined:see(raw)
 let host,actor,when;const calls=[]
 function supply(who){if(actor)return;actor=who;index.set(idx)}
 const port=new r.ContextChain({port:r.externalState({resume(value){calls.push(value);when=[exact?.done,shallow?.done,direct?.done];if(value)supply('host');return value}})},ctx,{port:{}})
 function ask(){host=see(r.run(port,['port'],'resume',[r.hasError(out,[],ctx)],ctx,{mutationScopeDepth:1}))}
 if(reader!=='fresh')ask()
 r.assignPath(src,[],['current'],ctx)
 return {mode,recv,kind,shape,idx,late,reader,ctx,raw,out,old,src,a,b,only,alias,holes,actor:()=>actor,supply,ask,deliver:()=>p.set(right),calls,when:()=>when,host:()=>host}
}
const cases=[],rows=[]
for(const mode of Object.values(r.CHAIN_MODE))for(const recv of Object.values(r.CHAIN_MODE))for(const kind of ['native','ordered'])
for(const shape of ['different','alias','span','flagged-holes','one-position'])for(const idx of [0,-1,2])
for(const late of shape==='flagged-holes'?[false]:[false,true])for(const reader of ['early','fresh','solo'])cases.push(make(mode,recv,kind,shape,idx,late,reader))
await tick()
for(const c of cases){c.before=c.actor();c.deliver()}
await tick();for(const c of cases)if(c.reader==='fresh')c.ask()
await new Promise(resolve=>process.once('beforeExit',resolve))
for(const c of cases){c.idle={actor:c.actor()??null,when:c.when(),calls:c.calls.length};c.supply('control')}
await tick();await tick()
for(const c of cases){
 const val=await c.raw,exact=await r.getErrors(c.out,[],c.ctx),invalid=c.idx===2,has=invalid||!c.only||c.idx===-1
 let ok=c.calls.length===1&&c.calls[0]===has&&c.host().value===has&&(await r.isPoisoned(c.out,[],c.ctx))===invalid&&await r.lookupPath(c.src,[0],c.ctx)==='current'
 if(invalid)ok&&=exact===val&&val.kind===r.ERROR_KIND.InvalidArrayOperation
 else{
   const replaced=c.idx===0?0:1,other=1-replaced
   const leaves=exact?.errors??(exact?[exact]:[])
   const expected=c.only?(replaced===0?[]:[c.a,c.b]):[c.alias||other===0?c.a:c.b]
   ok&&=expected.length===leaves.length&&expected.every(x=>leaves.includes(x))&&await r.lookupPath(c.out,[replaced],c.ctx)==='new'
   if(c.holes){await r.repairPath(c.out,[other],c.ctx);const dense=await r.export(c.out,[],c.ctx);ok&&=other in dense&&dense[other]===undefined}
 }
 const before=await r.lookupPath(c.old,c.holes?[0]:[0,'e'],c.ctx);ok&&=before===c.a
 rows.push({mode:c.mode,recv:c.recv,kind:c.kind,shape:c.shape,idx:c.idx,late:c.late,reader:c.reader,only:c.only,before:c.before??null,idle:c.idle,final:ok})
}
function point(area,expected,xs,pred){const bad=xs.filter(x=>!pred(x)),groups={};for(const x of xs){const g=groups[x.shape]??=[0,0];g[0]++;if(x.idle.actor==='host')g[1]++}return {area,expected,actual:JSON.stringify({cases:xs.length,failures:bad.length,groups,examples:bad.slice(0,2)}),pass:!bad.length}}
console.log(JSON.stringify({checkout,points:{
 'two-positions-release-host':point('progress','A single with replacement can erase at most one erroneous position. Once two distinct positions are known obstructed, whole-result hasError can supply the still-unknown index, even when they have the same child or cause.',rows.filter(x=>!x.only),x=>x.idle.actor==='host'&&(x.reader==='solo'||x.idle.when.every(v=>v===false))&&(!x.late||!x.before)),
 'two-causes-one-position':point('progress','Two unrelated Errors inside a single top-level position can both disappear. A second healthy position permits clean replacement, so the host must wait.',rows.filter(x=>x.only),x=>!x.idle.actor&&!x.idle.calls),
 'position-specific-causes-and-holes':point('ordering and repair','The selected overwrite drops its displaced causes. Other positions retain precisely their own Errors, including aliased records and flagged holes. Repair reveals a dense slot and the original source capture remains independent.',rows,x=>x.final)
}}))
