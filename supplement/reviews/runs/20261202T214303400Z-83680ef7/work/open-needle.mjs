import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout = path.resolve(process.argv[2])
const load = name => import(pathToFileURL(path.join(checkout, name)))
const r = await load('src/index.js')
const {OrderedThenable} = await load('test/ordered-thenable.js')
const tick = () => new Promise(setImmediate)
const methods = ['includes','indexOf','lastIndexOf']
const expected = (method, hit) => method === 'includes' ? hit : hit ? 0 : -1

function issue(mode, method, history, kind) {
    const ctx = {execution:new r.Execution(), errorContext:'search before the first append'}
    const wrap = value => new r.Chain(value,ctx,mode)
    const token = () => 'old'
    const owner = wrap({tag:'old', token})
    r.assignPath(owner,['tag'],'old',ctx)
    const saved = history ? r.capturePath(owner,[],ctx) : undefined
    const source = wrap([])
    const close = kind === 'ordered' ? new OrderedThenable() : Promise.withResolvers()
    let inner
    const entry = r.enter(source,[],ctx,{mayPoisonScope:false,maximumCount:1},ref => {
        inner = ref
        return close.promise ?? close
    })
    const log = []
    const host = new r.ContextChain({out:r.externalState({note(x){log.push(x);return x}})},ctx,{out:{}})
    const answer = r.run(source,[],method,[r.lookupPath(owner,[],ctx)],ctx,{})
    const effect = r.run(host,['out'],'note',[answer],ctx,{mutationScopeDepth:1})
    return {ctx,owner,saved,inner,close,entry,log,answer,effect,weak:new WeakRef(token)}
}
function append(p, value) {
    return r.run(p.inner,[],'push',[value],p.ctx,{mutationScopeDepth:0})
}
async function finish(p, push, want) {
    p.close.resolve()
    const [, ,answer,effect] = await Promise.all([push,p.entry,p.answer,p.effect])
    return {answer,effect,log:p.log,pass:answer===want && effect===want && p.log.length===1 && p.log[0]===want}
}

const identity=[], lifetime=[]
for (const mode of Object.values(r.CHAIN_MODE)) for (const method of methods)
for (const kind of ['native','ordered']) for (const action of ['keep','write','use-history']) {
    const p = issue(mode,method,action === 'use-history',kind)
    const held = r.isPending(p.answer,p.ctx) && p.log.length===0
    if (action !== 'keep') r.assignPath(p.owner,['tag'],'old',p.ctx)
    const pushed = append(p,r.lookupPath(p.saved ?? p.owner,[],p.ctx))
    const final = await finish(p,pushed,expected(method,action !== 'write'))
    identity.push({mode,method,kind,action,held,...final,pass:held && final.pass})
}
function cleared(mode,method,historical,kind) {
    const p = issue(mode,method,historical,kind)
    r.assignPath(p.owner,[],null,p.ctx)
    return {mode,method,historical,kind,p}
}
const open=[]
for (const mode of [r.CHAIN_MODE.Sequential,r.CHAIN_MODE.Unordered]) for(const method of methods)
for (const historical of [false,true]) for(const kind of ['native','ordered'])
    open.push(cleared(mode,method,historical,kind))
for (let turn=0; turn<16; turn++) { await tick(); global.gc() }
for (const {mode,method,historical,kind,p} of open) {
    const alive = p.weak.deref() !== undefined
    const tag = historical ? r.lookupPath(p.saved,['tag'],p.ctx) : null
    const held = r.isPending(p.answer,p.ctx) && p.log.length===0
    const pushed = append(p,historical ? r.lookupPath(p.saved,[],p.ctx) : 'unrelated')
    const final = await finish(p,pushed,expected(method,historical))
    lifetime.push({mode,method,historical,kind,alive,held,...final,
        pass:held && alive === historical && (!historical || tag === 'old') && final.pass})
}
function point(area,expected,rows) {
    const bad = rows.filter(row=>!row.pass)
    return {area,expected,actual:JSON.stringify({cases:rows.length,failures:bad.length,retained:rows.filter(row=>row.alive).length,examples:bad.slice(0,4)}),pass:rows.length>0 && bad.length===0}
}
console.log(JSON.stringify({checkout, points:{
    'first-candidate-after-write':point('ordering and repair','The search uses the identity captured before the writer. Appending the new generation misses and passes that miss to the host.',identity.filter(row=>row.action==='write')),
    'unchanged-or-historical-candidate':point('representation and identity','Appending the unchanged or separately saved generation matches at index zero and invokes the host once.',identity.filter(row=>row.action!=='write')),
    'no-raw-needle-before-first-item':point('ownership','The captured identity is sufficient while the append is open. Its unowned payload collects before the first item.',lifetime.filter(row=>!row.historical)),
    'live-needle-before-first-item':point('ownership','A historical holder keeps the old graph readable during the same wait. Appending it still matches.',lifetime.filter(row=>row.historical)),
}}))
