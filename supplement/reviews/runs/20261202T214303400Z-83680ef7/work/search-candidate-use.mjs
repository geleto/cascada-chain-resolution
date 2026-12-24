import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout = path.resolve(process.argv[2])
const load = name => import(pathToFileURL(path.join(checkout,name)))
const measured = process.argv[3] !== 'plain'
let counts, phase = 'setup'
function record(event) {
    if (!counts) return
    counts[phase] ??= {created:0,closed:0,resumed:0}
    counts[phase][event]++
}
globalThis.candidateCounter = () => {
    if (!counts) return
    record('created')
    return record
}
const edits = [
    ['function waitIdentities(left, right, owner) {','function waitIdentities(left, right, owner) {\n    const count = globalThis.candidateCounter()'],
    ['        close() {\n            this.detach()', '        close() {\n            count?.("closed")\n            this.detach()'],
    ['        resume() {\n            if (this.left', '        resume() {\n            count?.("resumed")\n            if (this.left'],
]
const verify = measured && (await load('test/runtime-transform.js')).instrumentRuntime([['captured-identity.js',edits]])
const r=await load('src/index.js'), { ready,OrderedThenable }=await load('test/ordered-thenable.js')
const tick=()=>new Promise(setImmediate)
function gate(kind,value) {
    const control=kind==='ordered'?new OrderedThenable():Promise.withResolvers()
    const pending=kind==='ordered'||kind==='native'
    return {input:pending?control.promise??control:kind==='sync'?ready(value):value,
        finish(){if(pending)control.resolve(value)}}
}
function see(v) {
    const out={state:'pending'}
    Promise.resolve(v).then(value=>Object.assign(out,{state:'ok',value}),value=>Object.assign(out,{state:'error',value}))
    return out
}
function active() { return Object.values(counts).reduce((n,c)=>n+c.created-c.closed,0) }
async function program(s) {
    const {kind,mode,history,n,method,policy,writes,tailHit,reverse}=s
    const deferred=kind==='native'||kind==='ordered'
    const backwards=method==='lastIndexOf', any=method==='includes'
    const ctx={execution:new r.Execution(),errorContext:'conditional search comparison'}
    const raw={k:1}, original=new r.Chain(raw,ctx,mode), needle=r.lookupPath(original,[],ctx)
    const values=new Array(2*n+1), entries=[], gates=[], forks=[]
    for(let i=0;i<n;i++) {
        const fork=r.capturePath(original,[],ctx), g=gate(kind,writes)
        forks.push(fork);gates.push(g)
        entries.push(r.enter(fork,['k'],ctx,true,
            inside=>r.continueOperation(g.input,ctx,write=>write?r.assignPath(inside,[],1,ctx):undefined)))
        values[backwards?2*n-2*i:2*i]=r.lookupPath(fork,[],ctx)
    }
    const finalIndex=backwards?0:2*n
    const suffix=gate(kind,tailHit?needle:'different domain')
    values[finalIndex]=suffix.input
    let source=new r.Chain(values,ctx,mode)
    if(history==='slice') source=new r.Chain(r.run(source,[],'slice',[],ctx,{}),ctx,mode)
    const bound=gate(kind,policy==='excluded'?finalIndex:backwards?2*n:0)
    const effects=[],host=new r.ContextChain({log:r.externalState({note(x){effects.push(x);return x}})},ctx,{log:{}})
    counts={};phase='issue'
    const answer=r.run(source,[],method,[needle,bound.input],ctx,{})
    const found=see(answer),called=see(r.run(host,['log'],'note',[answer],ctx,{mutationScopeDepth:1}))
    r.assignPath(source,[],[],ctx)
    await tick()
    const before=active()
    phase='range'
    bound.finish()
    await tick()
    const afterRange=active(), atRange=found.state
    phase='win'
    if(policy==='winner')suffix.finish()
    await tick()
    const afterWin=active(), win=found.state
    phase='entries'
    for(const g of reverse?gates.toReversed():gates) g.finish()
    await Promise.all(entries)
    await tick()
    const beforeTail=found.state
    phase='tail'
    if(policy!=='winner')suffix.finish()
    await tick()
    for(const fork of forks)r.assignPath(fork,[],null,ctx)
    r.assignPath(original,[],null,ctx)
    const wanted=policy!=='excluded'&&!writes?(any?true:backwards?2*n:0):tailHit?(any?true:finalIndex):any?false:-1
    const row={...s,before,afterRange,afterWin,atRange,win,beforeTail,counts,observed:found.value,wanted,effects,
        kernelOK:found.state==='ok'&&found.value===wanted&&called.value===wanted&&effects.length===1&&effects[0]===wanted}
    if(deferred) {
        row.kernelOK &&= atRange==='pending'
        if(policy==='excluded'||policy==='included'&&writes) row.kernelOK &&= beforeTail==='pending'
        if(policy==='included'&&!writes) row.kernelOK &&= beforeTail==='ok'
        if(policy==='winner') row.kernelOK &&= win===(any?'ok':'pending')
    }
    row.exclusionOK=!measured||afterRange===0&&(counts.entries?.resumed??0)===0
    row.requiredOK=!measured||before>0&&afterRange>0&&(counts.entries?.resumed??0)>0
    row.closeOK=!measured||(any?afterWin===0&&(counts.entries?.resumed??0)===0:afterWin>0)
    counts=undefined
    return row
}
const rows=[]
for(const mode of Object.values(r.CHAIN_MODE))for(const history of ['literal','slice'])
for(const kind of ['ready','sync','native','ordered'])for(const method of ['includes','indexOf','lastIndexOf'])
for(const policy of ['excluded','included','winner'])for(const writes of [false,true])
for(const n of (method==='includes'&&policy==='excluded'&&kind==='native'?[4,16,64]:[4])){
    for(const tailHit of (policy==='winner'?[true]:[false,true])) {
        rows.push(await program({kind,mode,history,n,method,policy,writes,tailHit,reverse:!tailHit}))
    }
}
if(verify)verify('candidate cancellation')
function point(area,expected,sample,rule) {
    const bad=sample.filter(x=>!rule(x))
    const bands=Object.fromEntries([4,16,64].map(n=>{
        const group=sample.filter(x=>x.n===n&&x.method==='includes')
        return [n,[...new Set(group.map(x=>[x.before,x.afterRange,x.counts.entries?.resumed??0].join('/')))]]
    }))
    return {area,expected,actual:JSON.stringify({programs:sample.length,failures:bad.length,bands,examples:bad.slice(0,3)}),pass:sample.length>0&&bad.length===0}
}
const deferred=rows.filter(x=>x.kind==='native'||x.kind==='ordered')
console.log(JSON.stringify({checkout,points:{
    'excluded-queries':point('work','Once the delivered bound excludes a prefix, no identity query for that prefix remains attached or resumes on later publication.',deferred.filter(x=>x.policy==='excluded'),x=>x.exclusionOK),
    'eligible-queries':point('work','An admitted possible match keeps a real identity query through bound delivery and publication resumes it.',deferred.filter(x=>x.policy==='included'),x=>x.requiredOK),
    'whole-search-close':point('ownership','A later eligible match closes all losing includes queries. A directional search still owes its earlier candidate.',deferred.filter(x=>x.policy==='winner'),x=>x.closeOK),
    'values-and-effects':point('ordering and repair','Sparse histories, all-ready and deferred inputs agree on the result, its propagation and the sole authorized host effect.',rows,x=>x.kernelOK),
}}))
