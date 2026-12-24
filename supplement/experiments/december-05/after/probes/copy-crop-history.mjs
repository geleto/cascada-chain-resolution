import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
let builds=0, depth=0, high=0
globalThis.countCopyHistory=()=>{builds++}
globalThis.copyCropDepth=d=>{depth+=d;high=Math.max(high,depth)}
if(!process.argv.includes('--ordinary'))registerHooks({load(url,context,next){
 const res=next(url,context)
 if(url.endsWith('/src/array-sequence.js')){
    const k='const step = work.next(answer)',src=String(res.source);assert.equal(src.split(k).length,2)
    return {...res,source:src.replace(k,'let step;globalThis.copyCropDepth(1);try{step=work.next(answer)}finally{globalThis.copyCropDepth(-1)}')}
 }
 if(!url.endsWith('/src/array-sequence-layout.js'))return res
 const key='function deriveSequenceLayout(output, left, right, project, ctx, prerequisite) {',src=String(res.source)
 assert.equal(src.split(key).length,2);return{...res,source:src.replace(key,key+'globalThis.countCopyHistory();')}
}})
const r=await import(pathToFileURL(path.resolve(process.argv[2],'src/index.js')))
const tick=()=>new Promise(setImmediate),m={mutationScopeDepth:0}, sizes=(process.argv[3]||'16,32,64').split(',').map(Number)
for(const reader of (process.argv[4]||'none,point,crop,tail,mid,back').split(','))for(const n of sizes){
 const ctx={execution:new r.Execution(),errorContext:reader},g=Promise.withResolvers(),native=['A','B','C']
 const a=new r.Chain(native.slice(),ctx,r.CHAIN_MODE.Sequential),call=(method,args,opts={})=>r.run(a,[],method,args,ctx,opts)
 call('splice',[1,g.promise],m);native.splice(1,1)
 for(let i=0;i<n;i++){call('push',[i],m);native.push(i);call('copyWithin',[0,1],m);native.copyWithin(0,1)}
 builds=high=0
 const pos=reader==='tail'?-1:reader==='mid'?Math.floor(n/2):0
 const sub=reader==='none'?null:reader==='point'?r.lookupPath(a,[0],ctx):reader==='back'?call('at',[-Math.floor(n/2)]):
     r.export(new r.Chain(call('slice',pos===-1?[pos]:[pos,pos+1]),ctx),[],ctx)
 const early=builds; builds=0
 g.resolve(1);await tick()
 if(sub!==null)assert.deepEqual(await sub,reader==='point'?native[0]:reader==='back'?native.at(-Math.floor(n/2)):pos===-1?native.slice(-1):native.slice(pos,pos+1))
 assert.deepEqual(await r.export(a,[],ctx),native)
 console.log({reader,n,early,settle:builds,maxDepth:high})
}
