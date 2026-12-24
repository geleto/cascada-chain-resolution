import assert from 'node:assert/strict'
const [rev,method,holding]=process.argv.slice(2)
const r=await import(new URL('../'+rev+'/src/index.js',import.meta.url))
const ctx={execution:new r.Execution(),errorContext:'last access'},mut={mutationScopeDepth:0}
const tick=()=>new Promise(setImmediate), bind=x=>new r.Chain(x,ctx)
const cut=Promise.withResolvers(), last=Promise.withResolvers()
function issue(){
    const source=bind(['A','B','C']),child=bind(r.import({v:'managed'},ctx))
    const id=r.lookupPath(child,[],ctx)
    r.run(source,[],'splice',[1,cut.promise],ctx,mut)
    let out=source
    let result
    if(method==='push'||method==='unshift')result=r.run(source,[],method,[last.promise,id],ctx,mut)
    else if(method==='toSpliced')out=bind(r.run(source,[],method,[0,0,last.promise,id],ctx,{}))
    else if(method==='concat')out=bind(r.run(bind([last.promise,id]),[],'concat',[r.lookupPath(source,[],ctx)],ctx,{}))
    else throw Error(method)
    const holder=holding==='view'?bind(r.lookupPath(out,[],ctx)):undefined
    const len=holding==='length'?(result??r.lookupPath(out,['length'],ctx)):undefined
    const refs=[new WeakRef(id),new WeakRef(out._state.value)]
    r.assignPath(child,[],undefined,ctx);r.assignPath(out,[],undefined,ctx)
    if(out!==source)r.assignPath(source,[],undefined,ctx)
    return {refs,holder,len}
}
const retained=issue()
async function alive(){await tick();global.gc();await tick();global.gc();return retained.refs.map(w=>w.deref()!==undefined)}
const pending=await alive()
cut.resolve(1);await tick()
if(holding==='length')assert.equal(await retained.len,4)
const afterWidth=await alive()
if(holding==='view'){
    assert.deepEqual(await r.lookupPath(retained.holder,[method==='push'?3:1,'v'],ctx),'managed')
    r.assignPath(retained.holder,[],undefined,ctx);retained.holder=undefined
}
const afterDrop=await alive()
last.resolve(7)
const finished=await alive()
assert.equal(ctx.execution.fatalError,null)
console.log(JSON.stringify({rev,method,holding,pending,afterWidth,afterDrop,finished}))
