import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {isDeepStrictEqual as same} from 'node:util'
const checkout = path.resolve(process.argv[2])
const load = name => import(pathToFileURL(path.join(checkout, name)))
const r = await load('src/index.js')
const {ready, OrderedThenable} = await load('test/ordered-thenable.js')
const turn = () => new Promise(setImmediate)
const deferred = kind => kind === 'native' || kind === 'ordered'
function gate(kind, value) {
    const ctl = kind === 'ordered' ? new OrderedThenable() : Promise.withResolvers()
    return {input:deferred(kind) ? ctl.promise ?? ctl : kind==='sync' ? ready(value) : value,
        finish(){ if (deferred(kind)) ctl.resolve(value) }}
}
function signature(array, old) {
    const groups = new Map([[old,0]])
    return Array.from({length:array.length}, (_,i) => {
        if (!Object.hasOwn(array,i)) return 'hole'
        const child = array[i]
        if (child === undefined) return 'undefined'
        if (!groups.has(child)) groups.set(child,groups.size)
        return [groups.get(child),child[0]]
    })
}
async function program(s) {
    const {producer,receiver,history,method,write,kind,order} = s
    const ctx = {execution:new r.Execution(), errorContext:'sparse occurrence handoff'}
    const wrap = v => new r.Chain(v,ctx,producer)
    const child = wrap([1]), old = r.capturePath(child,[],ctx)
    const privateWrite = gate(kind,write), argument = gate(kind,method==='toSpliced' ? 5 : 0)
    const entry = r.enter(child,[0],ctx,true,inside =>
        r.continueOperation(privateWrite.input,ctx,doesWrite=>doesWrite ? r.assignPath(inside,[],1,ctx) : undefined))
    const captured = r.lookupPath(child,[],ctx)
    const literal = wrap([r.lookupPath(old,[],ctx),,captured,undefined,captured])
    const source = history==='literal' ? literal : wrap(r.run(literal,[],'slice',[],ctx,{}))
    const handoff = r.capturePath(source,[],ctx,receiver)
    const args = method === 'toSpliced' ? [argument.input,0] : [argument.input]
    const output = new r.Chain(r.run(handoff,[],method,args,ctx,{}),ctx,receiver)
    const joined = r.run(output,[],'join',['|'],ctx,{})
    const effects = []
    const sink = new r.ContextChain({out:r.externalState({inspect(array,oldChild){
        const sig = signature(array,oldChild)
        effects.push(sig)
        return sig.length
    }})},ctx,{out:{}})
    const call = r.run(sink,['out'],'inspect',[r.lookupPath(output,[],ctx),r.lookupPath(old,[],ctx)],ctx,{mutationScopeDepth:1})
    const options = {metadata:['index0']}
    if (receiver === r.CHAIN_MODE.Unordered)
        Object.assign(options,{windowEnd:1,onSkip(_from,end){cursor.setWindow(end,end+1)}})
    const cursor = r.iterate(output,[],ctx,options)
    const step = cursor.next(), close = cursor.return()
    r.assignPath(child,[0],99,ctx)
    r.assignPath(old,[0],88,ctx)
    for (const holder of new Set([literal,source,handoff,output])) r.assignPath(holder,[],null,ctx)
    if (order === 'argument-first') argument.finish()
    else privateWrite.finish()
    await turn()
    const before = effects.length
    if (order === 'argument-first') privateWrite.finish()
    else argument.finish()
    const [,length,text,item,closed] = await Promise.all([entry,call,joined,step,close])
    const sourceOld=[1], sourceNew=write ? [1] : sourceOld
    const native=[sourceOld,,sourceNew,undefined,sourceNew]
    const expected=method==='toSpliced' ? native.toSpliced(5,0) : native[method](0)
    const want=signature(expected,sourceOld)
    const point = !item.done && await r.lookupPath(item.value,[0],ctx)
    const index = !item.done && await item.metadata.index0
    const post = await cursor.next()
    return {...s,before,effects,want,text,wantText:expected.join('|'),point,index,
        graphOK:length===expected.length && effects.length===1 && same(effects[0],want),
        textOK:text===expected.join('|') && await r.lookupPath(child,[0],ctx)===99 && await r.lookupPath(old,[0],ctx)===88,
        cursorOK:point===1 && index===0 && closed.done && post.done,
        gateOK:before===0}
}
const rows=[]
for (const producer of Object.values(r.CHAIN_MODE)) for (const receiver of Object.values(r.CHAIN_MODE))
for (const history of ['literal','slice']) for (const method of ['slice','toSpliced','flat'])
for (const write of [false,true]) for (const kind of ['ready','sync','native','ordered'])
for (const order of (deferred(kind) ? ['argument-first','write-first'] : ['argument-first']))
    rows.push(await program({producer,receiver,history,method,write,kind,order}))
function point(area, expected, sample, rule) {
    const bad = sample.filter(row=>!rule(row))
    return {area,expected,actual:JSON.stringify({cases:sample.length,failures:bad.length,examples:bad.slice(0,3)}),pass:sample.length>0 && bad.length===0}
}
console.log(JSON.stringify({checkout,points:{
    'sparse-presence-and-alias-groups':point('representation and identity','Native argument assembly observes each prescribed sparse/dense occurrence and exactly the mutation-dependent alias partition.',rows,r=>r.graphOK),
    'old-text-after-later-writes':point('ordering and repair','The earlier join sees the captured child values and hole rules; the two later writers see their own ordered updates.',rows,r=>r.textOK),
    'issued-first-item':point('method and cursor surface','A bounded first pull keeps its captured child and index through return, owner clearing and the later writes. A post-close pull ends.',rows,r=>r.cursorOK),
    'host-owes-partition':point('progress','A delivered method argument cannot authorize the native call while an unresolved write can split its captured alias group.',rows.filter(r=>deferred(r.kind)&&r.order==='argument-first'),r=>r.gateOK && r.graphOK),
}}))
