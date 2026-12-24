import assert from 'node:assert/strict'
const [rev,shape,inputs,calls,size='450']=process.argv.slice(2)
const r=await import(new URL('../'+rev+'/src/index.js',import.meta.url))
const n=Number(size),ctx={execution:new r.Execution(),errorContext:'array workload controls'}
const mut={mutationScopeDepth:0},tick=()=>new Promise(setImmediate),heap=()=>{global.gc();return process.memoryUsage().heapUsed}
const initial=shape==='open'?['A','B','C']:['A','C']
const chain=new r.Chain(initial,ctx)
const cut=Promise.withResolvers(),signals=[],expected=Array.from({length:n},(_,i)=>i)
const edit=(name,args)=>r.run(chain,[],name,args,ctx,mut)
if(shape==='open') edit('splice',[1,cut.promise])
await tick();const start=heap()
let publicPending=0
function input(i){
    if(inputs==='ready')return i
    const d=Promise.withResolvers();signals.push(()=>d.resolve(i));return d.promise
}
if(calls==='many'){
    for(const i of expected)if(edit('push',[input(i)]) instanceof Promise)publicPending++
}else if(calls==='one'){if(edit('push',expected.map(input)) instanceof Promise)publicPending++}
else throw Error(calls)
const issue=heap()-start;await tick();const pendingTurn=heap()-start
for(let i=signals.length-1;i>=0;i--)signals[i]()
signals.length=0;await tick();const beforeCut=heap()-start
cut.resolve(1);await tick();await tick();const settled=heap()-start
assert.deepEqual(await r.export(chain,[],ctx),['A','C',...expected])
console.log(JSON.stringify({rev,shape,inputs,calls,n,publicPending,issue,pendingTurn,beforeCut,settled}))
