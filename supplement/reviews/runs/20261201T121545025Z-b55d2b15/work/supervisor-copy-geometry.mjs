import assert from "node:assert/strict"
import path from "node:path"
import { pathToFileURL } from "node:url"
const r = await import(pathToFileURL(path.resolve(process.argv[2], "src/index.js")))
const modes = [r.CHAIN_MODE.Sequential, r.CHAIN_MODE.Unordered]
const mutation = {mutationScopeDepth: 0}
const tick = () => new Promise(resolve => setImmediate(resolve))
let count = 0
if (process.argv[3]) {
    const n = Number(process.argv[3])
    const ctx = {execution:new r.Execution(),errorContext:"copy history"}
    const wrap = v => new r.Chain(v,ctx,modes[1])
    let a = wrap(["A","B","C","D"]), model = ["A","B","C","D"]
    const p=Promise.withResolvers(), k=Promise.withResolvers()
    r.run(a,[],"splice",[p.promise,k.promise],ctx,mutation)
    for (let i=0;i<n;i++) {
        const args=i%2 ? [1,0,3] : [0,1,2]
        a=wrap(r.run(a,[],"copyWithin",args,ctx,{}))
        model.copyWithin(...args)
    }
    const point=r.lookupPath(a,[0],ctx), value=r.export(a,[],ctx)
    p.resolve(2); k.resolve(0)
    assert.equal(await point,model[0])
    assert.deepEqual(await value,model)
    console.log("complete",n)
} else {
    for (const mode of modes) for (const cut of [0,2,4]) for (const drop of [0,2,8])
    for (const target of [0,1,3,7]) for (const first of [0,2,4]) for (const end of [1,3,6,Infinity])
    for (const mutate of [false,true]) {
        const ctx={execution:new r.Execution(),errorContext:"clipped copy windows"}
        const wrap=v=>new r.Chain(v,ctx,mode), input=["A",,undefined,"D",,"F"], a=wrap(input)
        const p=Promise.withResolvers(), k=Promise.withResolvers(), start=Promise.withResolvers()
        r.run(a,[],"splice",[p.promise,k.promise],ctx,mutation)
        const result=r.run(a,[],"copyWithin",[target,start.promise,end],ctx,mutate?mutation:{})
        const out=r.export(mutate?a:wrap(result),[],ctx)
        if (cut===2) {p.resolve(cut); await tick(); start.resolve(first)}
        else {start.resolve(first); await tick(); p.resolve(cut)}
        k.resolve(drop)
        const expected=input.slice()
        expected.splice(cut,drop)
        expected.copyWithin(target,first,end)
        assert.deepEqual(await out,expected,JSON.stringify({mode,cut,drop,target,first,end,mutate}))
        count++
    }
    console.log("matched native results and holes",count)
}
