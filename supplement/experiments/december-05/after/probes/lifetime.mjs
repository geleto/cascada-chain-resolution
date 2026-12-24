import assert from 'node:assert/strict'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
const r=await import(pathToFileURL(path.resolve(process.argv[2],'src/index.js')))
function issue(mode,lag){
    const ctx={execution:new r.Execution(),errorContext:'discarded reversed sibling'},tail=Promise.withResolvers()
    const x={stamp:'old'}, weak=new WeakRef(x), a=new r.Chain([x,tail.promise],ctx,mode)
    const slow=lag?r.iterate(a,[],ctx,{metadata:['index0'],windowEnd:1}):null
    const b=new r.Chain(r.run(a,[],'toReversed',[],ctx,{}),ctx,(mode+1)%3)
    const crop=new r.Chain(r.run(b,[],'slice',[0,1],ctx,{}),ctx)
    const result=r.export(crop,[],ctx)
    r.assignPath(a,[0,'stamp'],'changed',ctx)
    for(const q of [crop,b,a])r.assignPath(q,[],null,ctx)
    return {ctx,tail,weak,slow,result,lag,mode}
}
const outcomes=[]
for(const mode of Object.values(r.CHAIN_MODE))for(const lag of [false,true])outcomes.push(issue(mode,lag))
for(let i=0;i<10;i++){await new Promise(setImmediate);global.gc()}
for(const row of outcomes){
    const {mode,lag,weak,result,tail,slow,ctx}=row
    assert.equal(!!weak.deref(),lag,'old child is held only by slow cursor, mode '+mode)
    if(slow){const step=await slow.next();assert.equal(await step.metadata.index0,0);assert.equal((await r.export(step.value,[],ctx)).stamp,'old');await slow.return()}
    tail.resolve('tail');assert.deepEqual(await result,['tail'])
    console.log({mode,lag,recovered:lag})
}
