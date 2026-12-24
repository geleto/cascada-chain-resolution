import assert from "node:assert/strict"
import path from "node:path"
import {pathToFileURL} from "node:url"
import {isDeepStrictEqual as equal} from "node:util"
const load = root => import(pathToFileURL(path.resolve(root, "src/index.js")))
const versions = await Promise.all(process.argv.slice(2,4).map(load))
const tick=()=>new Promise(resolve=>setImmediate(resolve)), held=Symbol("held")
const input=["A",,"C","D",undefined,"F"], mutation={mutationScopeDepth:0}
const methods=[[0,1,2],[0,2,5],[1,3],[2,0,4],[4,1],[2,1,3],[3,0,Infinity]]
const readers=[["point",0],["point",1],["point",3],["at",-1],["at",-2],["crop",0,2],["crop",1,4],["crop",-2],["crop",-4,-2]]
const outcome=(source,reader)=>reader[0]==="crop"?source.slice(...reader.slice(1)):source.at(reader[1])
async function capture(r,mode,cut,args,reader,late) {
    const ctx={execution:new r.Execution(),errorContext:"copy readiness comparison"}, wrap=v=>new r.Chain(v,ctx,mode)
    const a=wrap(input), p=Promise.withResolvers(), k=Promise.withResolvers(), b=Promise.withResolvers()
    r.run(a,[],"splice",[p.promise,k.promise],ctx,mutation)
    const out=wrap(r.run(a,[],"copyWithin",late?[args[0],b.promise,...args.slice(2)]:args,ctx,{}))
    const [method,...bounds]=reader
    let value=held
    const step=method==="crop"?r.export(wrap(r.run(out,[],"slice",bounds,ctx,{})),[],ctx):
        method==="at"?r.run(out,[],"at",bounds,ctx,{}):r.lookupPath(out,bounds,ctx)
    Promise.resolve(step).then(result=>{value=result})
    p.resolve(cut)
    if(late){await tick();b.resolve(args[1])}
    await tick()
    const during=value
    k.resolve(1)
    return {during,final:await step}
}
let count=0,gains=0
const losses=[],wrong=[]
for(const mode of [1,2]) for(const cut of [0,1,2,3,4,5]) for(const args of methods) for(const reader of readers) for(const late of [false,true]){
    const [before,after]=await Promise.all(versions.map(r=>capture(r,mode,cut,args,reader,late)))
    const allReady=[]
    for(let n=0;n<=input.length-cut;n++){const a=input.slice();a.splice(cut,n);a.copyWithin(...args);allReady.push(outcome(a,reader))}
    const meta={mode,cut,args,reader,late}
    if(before.during!==held && after.during===held)losses.push(meta)
    if(after.during!==held && !allReady.every(v=>equal(v,after.during)))wrong.push({...meta,during:after.during})
    assert.deepEqual(after.final,allReady[Math.min(1,input.length-cut)])
    if(before.during===held && after.during!==held)gains++
    count++
}
console.log(JSON.stringify({count,gains,losses:losses.length,wrong:wrong.length,examples:losses.slice(0,12),unsound:wrong.slice(0,3)}))
if(losses.length || wrong.length)process.exitCode=1
