import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2])
const load=f=>import(pathToFileURL(path.join(checkout,f)))
const r=await load('src/index.js'), {OrderedThenable}=await load('test/ordered-thenable.js')
const tick=()=>new Promise(setImmediate)
function deferred(kind) {
    const d=kind==='ordered' ? new OrderedThenable() : Promise.withResolvers()
    return {input:d.promise ?? d,resolve:v=>d.resolve(v)}
}
function watch(x) {
    const obs={settled:false}
    Promise.resolve(x).then(value=>Object.assign(obs,{settled:true,value}))
    return obs
}
async function run(s) {
    const {mode,kind,route,firstPayload,write,tailHit,backwards}=s
    const ctx={execution:new r.Execution(),errorContext:'two readers share a search placement'}
    const wrap=x=>new r.Chain(x,ctx,mode)
    const original=wrap({v:1}), fork=r.capturePath(original,[],ctx)
    const mutation=deferred(kind), data=deferred(kind), tail=deferred(kind), range=deferred(kind)
    const entry=r.enter(fork,['v'],ctx,true,inside=>r.continueOperation(mutation.input,ctx,b=>b ? r.assignPath(inside,[],1,ctx) : undefined))
    const needle=r.lookupPath(original,[],ctx)
    const source=wrap(backwards ? [tail.input,data.input] : [data.input,tail.input])
    const a=r.run(source,[],'includes',route==='bound' ? [needle,range.input] : [needle],ctx,{})
    const b=r.run(source,[],backwards ? 'lastIndexOf' : 'indexOf',[needle],ctx,{})
    const left=watch(a),right=watch(b), effects=[]
    function sink(label,answer) {
        const ctxHost=new r.ContextChain({out:r.externalState({note(x){effects.push([label,x]);return x}})},ctx,{out:{}})
        return r.run(ctxHost,['out'],'note',[answer],ctx,{mutationScopeDepth:1})
    }
    const leftCall=sink('left',a),rightCall=sink('right',b)
    r.assignPath(source,[],null,ctx)
    if(firstPayload) { data.resolve(r.lookupPath(fork,[],ctx)); await tick() }
    if(route==='bound') { range.resolve(1); await tick() }
    const beforeTail=!left.settled && !right.settled && effects.length===0
    tail.resolve(tailHit ? needle : 'miss')
    await tick()
    const afterTail=left.settled && left.value===tailHit && !right.settled &&
        effects.length===1 && effects[0][0]==='left' && effects[0][1]===tailHit
    if(!firstPayload) { data.resolve(r.lookupPath(fork,[],ctx)); await tick() }
    r.assignPath(original,[],null,ctx)
    r.assignPath(fork,[],null,ctx)
    const stillHeld=!right.settled && effects.length===1
    mutation.resolve(write)
    const [,la,rb]=await Promise.all([entry,leftCall,rightCall])
    const wanted=write ? (tailHit ? (backwards?0:1) : -1) : (backwards?1:0)
    const final=la===tailHit && rb===wanted && right.settled && right.value===wanted &&
        effects.length===2 && effects[1][0]==='right' && effects[1][1]===wanted
    return {...s,wanted,beforeTail,afterTail,stillHeld,final,effects}
}
const rows=[]
for(const mode of Object.values(r.CHAIN_MODE))for(const kind of ['native','ordered'])
for(const route of ['bound','winner'])for(const firstPayload of [false,true])for(const write of [false,true])
for(const tailHit of (route==='bound'?[false,true]:[true]))for(const backwards of (route==='winner'?[false,true]:[false]))
    rows.push(await run({mode,kind,route,firstPayload,write,tailHit,backwards}))
function point(area,expected,rule) {
    const bad=rows.filter(row=>!rule(row))
    return {area,expected,actual:JSON.stringify({cases:rows.length,failures:bad.length,examples:bad.slice(0,4)}),pass:bad.length===0}
}
console.log(JSON.stringify({checkout,points:{
    'separate-search-lifetimes':point('progress','One search can publish and its host can run while the independent directional reader still owes its ordered candidate.',r=>r.beforeTail && r.afterTail && r.stillHeld),
    'other-search-keeps-publication':point('ownership','The surviving reader distinguishes its old and written generations after source clearing, with the same two ordered sink effects.',r=>r.final),
}}))
