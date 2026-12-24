import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {isDeepStrictEqual as equal} from 'node:util'
const checkout=path.resolve(process.argv[2])
const load=f=>import(pathToFileURL(path.join(checkout,f)))
const r=await load('src/index.js'), {OrderedThenable,ready}=await load('test/ordered-thenable.js')
const tick=()=>new Promise(setImmediate)
function watch(input) {
    const state={done:false}
    Promise.resolve(input).then(value=>Object.assign(state,{done:true,value}))
    return state
}
function gate(kind) {
    const g=kind==='ordered'?new OrderedThenable():Promise.withResolvers()
    return {input:g.promise??g, resolve:value=>g.resolve(value)}
}
const rows=[]
for(const mode of Object.values(r.CHAIN_MODE)) for(const consumer of Object.values(r.CHAIN_MODE))
for(const kind of ['ready','sync','native','ordered']) for(const spent of [false,true])
for(const end of [1,3]) for(const add of spent?[false]:[false,true]) {
    const ctx={execution:new r.Execution(),errorContext:'nested allowance'}
    const wrap=(x,m=mode)=>new r.Chain(x,ctx,m)
    const call=(a,name,args,d={})=>r.run(a,[],name,args,ctx,d)
    const push=(a,value)=>call(a,'push',[value],{mutationScopeDepth:0})
    const start=gate(kind), first=gate(kind), second=gate(kind), outer=gate(kind)
    const bound=kind==='ready'?end:kind==='sync'?ready(end):start.input
    const base=wrap(['A','B','C'],r.CHAIN_MODE.Sequential), a=wrap(call(base,'slice',[0,bound]))
    const old=r.capturePath(a,[],ctx)
    let later,earlierEntry,laterEntry
    const owner=r.enter(a,[],ctx,{mayPoisonScope:false,maximumCount:2},ref=>{
        push(ref,'O')
        earlierEntry=r.enter(ref,[],ctx,true,x=>{if(spent)push(x,'I');return first.input})
        laterEntry=r.enter(ref,[],ctx,true,x=>{later=x;return second.input})
        return outer.input
    })
    const output=r.capturePath(a,[],ctx,consumer), actions=[]
    const length=watch(r.lookupPath(output,['length'],ctx))
    const value=watch(r.export(output,[],ctx))
    const sink=new r.ContextChain({h:r.externalState({record(x){actions.push(x);return x}})},ctx,{h:{}})
    const effect=watch(r.run(sink,['h'],'record',[r.lookupPath(output,['length'],ctx)],ctx,{mutationScopeDepth:1}))
    start.resolve(end)
    await tick()
    const before={length:length.done?length.value:null,exported:value.done,calls:actions.slice()}
    const expected=['A','B','C'].slice(0,end)
    const original=[...expected]
    expected.push('O')
    if(spent)expected.push('I')
    if(add)push(later,'L')
    if(add)expected.push('L')
    first.resolve();second.resolve();outer.resolve()
    await Promise.all([owner,earlierEntry,laterEntry]);await tick()
    const preserved=equal(await r.export(old,[],ctx),original)
    const final=preserved&&length.value===expected.length&&equal(value.value,expected)&&effect.value===expected.length&&equal(actions,[expected.length])
    rows.push({mode,consumer,kind,spent,end,add,before,final})
}
function point(area,expected,sample,check) {
    const bad=sample.filter(x=>!check(x))
    const byKind={}
    for(const x of bad)byKind[x.kind]=(byKind[x.kind]??0)+1
    return {area,expected,actual:JSON.stringify({cases:sample.length,failures:bad.length,byKind,examples:bad.slice(0,3)}),pass:sample.length>0&&!bad.length}
}
console.log(JSON.stringify({checkout,points:{
 'spent-budget-releases-successor':point('progress','The two nested writes used the whole allowance before a sibling issuer entered. After the prefix settles, length, export and its host complete with every issuer held open.',rows.filter(x=>x.spent),x=>x.before.length===x.end+2&&x.before.exported&&equal(x.before.calls,[x.end+2])),
 'unspent-slot-requires-wait':point('progress','The last issuer can still add one slot or none. Length, export and the length-dependent host remain pending.',rows.filter(x=>!x.spent),x=>x.before.length===null&&!x.before.exported&&!x.before.calls.length),
 'nested-capture-effect-order':point('ordering and repair','Original captured prefix, final ordered data and exactly one length-dependent external effect match the all-ready program.',rows,x=>x.final)
}}))
