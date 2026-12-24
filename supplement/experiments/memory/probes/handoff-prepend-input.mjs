import assert from 'node:assert/strict'
const [revision,consumer,build,cleanup] = process.argv.slice(2)
const r=await import(new URL('../'+revision+'/src/index.js',import.meta.url))
const ctx={execution:new r.Execution(),errorContext:'matched prepended input'},mut={mutationScopeDepth:0}
const bind=x=>new r.Chain(x,ctx),tick=()=>new Promise(setImmediate),clear=x=>r.assignPath(x,[],undefined,ctx)
const slow=Promise.withResolvers(),width=Promise.withResolvers()
function issue(){
    const child=bind(r.import({v:1},ctx)),id=r.lookupPath(child,[],ctx),ref=new WeakRef(id)
    let prefix=build==='literal'?bind([slow.promise,id]):bind([])
    if(build==='pushed')r.run(prefix,[],'push',[slow.promise,id],ctx,mut)
    let view=prefix
    if(consumer==='concat'){
        const source=bind(['A','B','C'])
        r.run(source,[],'splice',[1,width.promise],ctx,mut)
        view=bind(r.run(prefix,[],'concat',[r.lookupPath(source,[],ctx)],ctx,{}))
        clear(source)
    }
    const held=bind(r.lookupPath(view,[],ctx))
    clear(child)
    if(view!==prefix)clear(view)
    if(cleanup==='clear')clear(prefix)
    prefix=undefined
    return {held,ref}
}
const state=issue()
width.resolve(1);await tick()
assert.equal(await r.lookupPath(state.held,[1,'v'],ctx),1)
clear(state.held);state.held=undefined
async function alive(){await tick();global.gc();await tick();global.gc();return state.ref.deref()!==undefined}
const pending=await alive()
slow.resolve(9);const settled=await alive()
assert.equal(ctx.execution.fatalError,null)
console.log(JSON.stringify({revision,consumer,build,cleanup,pending,settled}))
