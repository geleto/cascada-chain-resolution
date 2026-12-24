import {pathToFileURL} from "node:url"
import path from "node:path"
const r=await import(pathToFileURL(path.resolve(process.argv[2],"src/index.js")))
const tick=()=>new Promise(setImmediate)
function watch(result) { const state={}; Promise.resolve(result).then(value=>state.value=value); return state }
for (const mode of Object.values(r.CHAIN_MODE)) {
  for (const exposure of ["ready","pending","selection"]) {
    const ctx={execution:new r.Execution(),errorContext:"nested scope"}
    const gate=Promise.withResolvers(), payload=Promise.withResolvers()
    const array=[Symbol("bad"),1,exposure==="ready" ? 3 : payload.promise]
    const src=new r.Chain({arr:exposure==="selection"?gate.promise:array,other:"untouched"},ctx,mode)
    const result=r.run(src,["arr"],"sort",[],ctx,{mutationScopeDepth:0})
    const root=watch(r.isPoisoned(src,[],ctx)),child=watch(r.isPoisoned(src,["arr"],ctx)),
        sibling=watch(r.hasError(src,["other"],ctx)),deep=watch(r.hasError(src,[],ctx))
    if(exposure==="selection")gate.resolve(array)
    await tick()
    const early={root:root.value,child:child.value,sibling:sibling.value,deep:deep.value}
    payload.resolve(3);await result;await tick()
    console.log(JSON.stringify({mode,exposure,early,late:{root:root.value,child:child.value,sibling:sibling.value,deep:deep.value},live:[await r.isPoisoned(src,[],ctx),await r.isPoisoned(src,["arr"],ctx),await r.hasError(src,["other"],ctx)]}))
  }
}
