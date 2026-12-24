import assert from 'node:assert/strict'
import { resolve, dirname } from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { performance } from 'node:perf_hooks'
import { promiseHooks } from 'node:v8'

const [bundle, name, nText = '96', mode = 'Unordered', schedule = 'reverse', profile = 'heap'] = process.argv.slice(2)
const n = Number(nText)
const root = dirname(dirname(fileURLToPath(import.meta.url)))
const r = await import(pathToFileURL(resolve(root, bundle, 'src/index.js')))
const { OrderedThenable, ready } = await import(pathToFileURL(resolve(root, 'baseline/test/ordered-thenable.js')))
const tick = () => new Promise(setImmediate)
const ctx = { execution: new r.Execution(), errorContext: 'memory study' }
const mut = { mutationScopeDepth: 0 }
const seq = Array.from({length:n}, (_,i) => i)
let stage = 'setup'
const promiseCounts = {}
const stop = profile === 'promises' ? promiseHooks.createHook({init() {
    promiseCounts[stage] = (promiseCounts[stage] ?? 0) + 1
}}) : undefined
const heap = () => { global.gc(); return process.memoryUsage().heapUsed }
const signals = []
function input(value, reject = false) {
    if (schedule === 'ready' && !reject) return value
    if (schedule === 'sync' && !reject) return ready(value)
    const d = schedule === 'ordered' ? new OrderedThenable() : Promise.withResolvers()
    signals.push(() => reject ? d.reject(value) : d.resolve(value))
    return d.promise ?? d
}
const chain = value => new r.Chain(value, ctx, r.CHAIN_MODE[mode])
const clear = holder => r.assignPath(holder, [], undefined, ctx)
function workload() {
    let target
    const results = [], holders = [], cursors = []
    const edit = (m,args=[]) => r.run(target, [], m, args, ctx, mut)
    const read = (m,args=[]) => r.run(target, [], m, args, ctx, {})
    const hold = value => holders.push(chain(value))
    const save = value => results.push(value)
    const out = value => r.export(value, [], ctx)
    const assertValues = async expected => assert.deepEqual(await Promise.all(results), seq.map(expected))
    const assertOutputs = async expected => {
        for (const i of seq) assert.deepEqual(await out(holders[i]), expected(i))
    }
    let issue, check, cleanup
    const edges = ['push','push-lengths','push-views','unshift','splice-front','toSpliced-front','concat-front','reverse','toReversed','queue','fill-tail','copy-prefix']
    if (edges.includes(name)) {
        target=chain(['A','B','C'])
        edit('splice',[1,input(1)])
        let expected=['A','C']
        const old=[]
        issue=i=>{
            switch(name) {
            case 'push': case 'push-lengths': case 'push-views': {
                const length=edit('push',[input(i)])
                expected.push(i)
                if(name==='push-lengths') save(length)
                if(name==='push-views') hold(r.lookupPath(target,[],ctx))
                break
            }
            case 'unshift': edit('unshift',[input(i)]); expected.unshift(i); break
            case 'splice-front': edit('splice',[0,0,input(i)]); expected.unshift(i); break
            case 'toSpliced-front': {
                const next=chain(read('toSpliced',[0,0,input(i)]))
                clear(target); target=next; expected.unshift(i); break
            }
            case 'concat-front': {
                const before=chain([input(i)])
                const next=chain(r.run(before,[],'concat',[r.lookupPath(target,[],ctx)],ctx,{}))
                clear(target); clear(before); target=next; expected.unshift(i); break
            }
            case 'reverse': edit('reverse'); expected.reverse(); break
            case 'toReversed': {
                const next=chain(read('toReversed')); clear(target); target=next; expected.reverse(); break
            }
            case 'queue': edit('push',[input(i)]); save(edit('shift')); expected.push(i); old.push(expected.shift()); break
            case 'fill-tail': edit('push',[i]); edit('fill',[i,-1]); expected.push(i); break
            case 'copy-prefix': edit('push',[i]); edit('copyWithin',[0,1,2]); expected.push(i); expected.copyWithin(0,1,2); break
            }
        }
        check=async()=>{
            assert.deepEqual(await out(target),expected)
            if(name==='push-lengths') await assertValues(i=>3+i)
            if(name==='queue') assert.deepEqual(await Promise.all(results),old)
            if(name==='push-views') await assertOutputs(i=>['A','C',...seq.slice(0,i+1)])
        }
    } else if(name==='pop' || name==='shift'){
        const data=Array.from({length:n+3},(_,i)=>i)
        target=chain(data); edit('splice',[1,input(1)])
        const expected=data.slice(); expected.splice(1,1); const removed=[]
        issue=()=>{save(edit(name));removed.push(expected[name]())}
        check=async()=>{assert.deepEqual(await Promise.all(results),removed);assert.deepEqual(await out(target),expected)}
    } else if(['slice','with','toSorted','flat','join','at','includes-hit','includes-miss','indexOf','lastIndexOf','fill','copyWithin','sort'].includes(name)) {
        const data = name==='flat' ? [input([2,3]),1] : name==='toSorted'||name==='sort' ? [3,1,2] :
            ['at','join','includes-hit','includes-miss','indexOf','lastIndexOf'].includes(name) ? [1,2,input(3)] : [1,2,3]
        target=chain(data)
        if(name==='slice'){issue=i=>hold(read('slice',[1,input(1+i%3)]));check=()=>assertOutputs(i=>[1,2,3].slice(1,1+i%3))}
        if(name==='with'){issue=i=>hold(read('with',[input(i%3),i]));check=()=>assertOutputs(i=>[1,2,3].with(i%3,i))}
        if(name==='toSorted'){issue=()=>hold(read('toSorted',[input((a,b)=>a-b)]));check=()=>assertOutputs(()=>[1,2,3])}
        if(name==='sort'){issue=()=>edit('sort',[input((a,b)=>a-b)]);check=async()=>assert.deepEqual(await out(target),[1,2,3])}
        if(name==='flat'){issue=()=>hold(read('flat',[1]));check=()=>assertOutputs(()=>[2,3,1])}
        if(name==='join'){issue=()=>save(read('join',['-']));check=()=>assertValues(()=>'1-2-3')}
        if(name==='at'){issue=()=>save(read('at',[-1]));check=()=>assertValues(()=>3)}
        if(name==='includes-hit'){issue=()=>save(read('includes',[1]));check=()=>assertValues(()=>true)}
        if(name==='includes-miss'){issue=()=>save(read('includes',[9]));check=()=>assertValues(()=>false)}
        if(name==='indexOf'|| name==='lastIndexOf'){issue=()=>save(read(name,[3]));check=()=>assertValues(()=>2)}
        if(name==='fill'||name==='copyWithin'){
            const expected=data.slice()
            issue=i=>{if(name==='fill'){edit(name,[i,input(i%2),2]);expected.fill(i,i%2,2)}
                else {edit(name,[0,input(i%2),2]);expected.copyWithin(0,i%2,2)}}
            check=async()=>assert.deepEqual(await out(target),expected)
        }
    } else if(['lookup','expression','key','capture','export','hasError','getErrors','status','error-short','error-collect','enter-read','cursor','cursor-closed'].includes(name)) {
        const cause = new TypeError('input failure')
        const error = r.createPoisonError(cause,ctx,r.ERROR_KIND.OperationInputFailed)
        if(name==='cursor'||name==='cursor-closed') target=chain(input([3,4]))
        else if(name==='error-short'||name==='error-collect') target=chain({bad:error, child:input({x:7})})
        else if(name==='key') target=chain({left:7,right:9})
        else target=chain({child:input({x:7})})
        if(name==='lookup'){issue=()=>save(r.lookupPath(target,['child','x'],ctx));check=()=>assertValues(()=>7)}
        if(name==='expression'){issue=()=>save(r.lookupPathForExpression(target,['child','x'],ctx));check=()=>assertValues(()=>7)}
        if(name==='key'){issue=i=>save(r.lookupPath(target,[input(i%2?'left':'right')],ctx,0));check=()=>assertValues(i=>i%2?7:9)}
        if(name==='capture'){issue=()=>holders.push(r.capturePath(target,['child','x'],ctx));check=()=>assertOutputs(()=>7)}
        if(name==='export'){issue=()=>save(out(target));check=async()=>{
            const copies=await Promise.all(results);assert.equal(new Set(copies).size,n)
            for(const copy of copies)assert.deepEqual(copy,{child:{x:7}})
        }}
        if(name==='hasError'||name==='error-short'){issue=()=>save(r.hasError(target,[],ctx));check=()=>assertValues(()=>name==='error-short')}
        if(name==='getErrors'||name==='error-collect'){issue=()=>save(r.getErrors(target,[],ctx));check=async()=>{
            for(const value of await Promise.all(results)) if(name==='error-collect')assert.equal(value.cause,cause);else assert.equal(value,null)
        }}
        if(name==='status'){issue=()=>save(r.isPoisoned(target,['child','x'],ctx));check=()=>assertValues(()=>false)}
        if(name==='enter-read'){issue=()=>save(r.enter(target,['child'],ctx,false,inner=>r.lookupPath(inner,['x'],ctx)));check=()=>assertValues(()=>7)}
        if(name==='cursor'||name==='cursor-closed'){
            issue=()=>{const c=r.iterate(target,[],ctx,{metadata:['index0','length']});cursors.push(c);save(name==='cursor'?c.next():c.return())}
            check=async()=>{for(const v of await Promise.all(results)){
                if(name==='cursor-closed')assert.equal(v.done,true)
                else {assert(!v.done);assert.equal(await v.metadata.length,2);assert.equal(await r.lookupPath(v.value,[],ctx),[3,4][await v.metadata.index0])}
            }for(const c of cursors)await c.return()}
        }
    } else if(['assign','delete','repair','import','method-import','enter-write','external','managed-read','managed-write','bridges','reject-repair','sparse-slice','cycle-copy'].includes(name)) {
        target=chain({x:-1})
        if(name==='assign'){issue=i=>save(r.assignPath(target,['x'],input(i),ctx));check=async()=>{
            await assertValues(()=>undefined);assert.deepEqual(await out(target),{x:n-1})
        }}
        if(name==='delete'){target=chain(Object.fromEntries(seq.map(i=>['p'+i,i])));issue=i=>save(r.deletePath(target,[input('p'+i)],ctx,1,0))
            check=async()=>{await assertValues(()=>undefined);assert.deepEqual(await out(target),{})}}
        if(name==='repair'){
            const cause=r.createPoisonError(new Error('source'),ctx,r.ERROR_KIND.OperationInputFailed)
            r.poisonPath(target,['x'],cause,ctx)
            issue=()=>save(r.repairPath(target,[input('x')],ctx,0))
            check=async()=>{await assertValues(()=>undefined);assert.deepEqual(await out(target),{x:-1})}
        }
        if(name==='import'||name==='method-import'){const receive=name==='import'?r.import:r.importMethodResult
            issue=i=>hold(receive(input({x:i}),ctx));check=()=>assertOutputs(i=>({x:i}))}
        if(name==='enter-write'){issue=i=>{const value=input(i);save(r.enter(target,[],ctx,true,inner=>{r.assignPath(inner,['x'],value,ctx);return value}))}
            check=async()=>{await assertValues(i=>i);assert.deepEqual(await out(target),{x:n-1})}}
        if(name==='external'){
            const writes=[];const svc=r.externalState({write(x){writes.push(x);return x}})
            target=new r.ContextChain({svc},ctx,{svc:{}})
            issue=i=>save(r.run(target,['svc'],'write',[input(i)],ctx,{mutationScopeDepth:1}))
            check=async()=>{await assertValues(i=>i);assert.deepEqual(writes,seq)}
        }
        if(name==='managed-read'||name==='managed-write'){
            target=chain({x:-1,twice(x){return x*2},set(x){this.x=x;return x}})
            issue=i=>save(name==='managed-read'?read('twice',[input(i)]):edit('set',[input(i)]))
            check=async()=>{await assertValues(i=>name==='managed-read'?i*2:i);assert.equal(await r.lookupPath(target,['x'],ctx),name==='managed-read'?-1:n-1)}
        }
        if(name==='bridges'){issue=i=>save(r.continueOperation(input(i),ctx,x=>x+1));check=()=>assertValues(i=>i+1)}
        if(name==='reject-repair'){
            target=chain([]);const causes=new Set()
            issue=i=>{const v=i%7===0?new Error('deliberate rejection '+i):i;if(i%7===0)causes.add(v);edit('push',[input(v,i%7===0)])}
            check=async()=>{
                const failures=await r.getErrors(target,[],ctx), leaves=failures.errors??[failures]
                assert.equal(leaves.length,Math.ceil(n/7));assert.deepEqual(new Set(leaves.map(error=>error.cause)),causes)
                for(let i=0;i<n;i+=7)r.assignPath(target,[i],i,ctx)
                assert.deepEqual(await out(target),seq)
            }
        }
        if(name==='sparse-slice'){
            const sparse=new Array(65536); sparse[65534]=input(7); target=chain(sparse)
            issue=()=>hold(read('slice',[-4]));check=()=>assertOutputs(()=>{const a=new Array(4);a[2]=7;return a})
        }
        if(name==='cycle-copy'){
            const shared={value:input(7)}; shared.self=shared; target=chain({a:shared,b:shared})
            issue=()=>save(out(target));check=async()=>{for(const result of await Promise.all(results)){
                assert.equal(result.a,result.b);assert.equal(result.a.self,result.a);assert.equal(result.a.value,7)
            }}
        }
    } else throw Error('Unknown workload '+name)
    assert.equal(typeof issue,'function'); assert.equal(typeof check,'function')
    return {issue,check,clear(){
        for(const holder of holders) clear(holder)
        if(!(target instanceof r.ContextChain))clear(target)
        holders.length=results.length=cursors.length=0
        cleanup?.()
    }}
}
let w=workload()
await tick()
const start=heap(), times={}, heaps={}
stage='issue';let then=performance.now()
for(const i of seq)w.issue(i)
times.issue=performance.now()-then
heaps.issue=heap()-start
if(profile==='histogram'){
    const { histogram }=await import('./histogram.mjs')
    await histogram(bundle,name,n,mode,schedule)
}
await tick();heaps.pendingTurn=heap()-start
const order=Array.from(signals.keys())
if(schedule!=='forward')order.reverse()
const cut=Math.floor(order.length/2)
function deliver(from,to){for(let j=from;j<to;j++){const index=order[j], fn=signals[index];signals[index]=undefined;fn()}}
stage='partial';then=performance.now();deliver(0,cut);await tick()
times.partial=performance.now()-then;heaps.partial=heap()-start
stage='settle';then=performance.now();deliver(cut,order.length);await tick();await tick()
times.settle=performance.now()-then;heaps.settled=heap()-start
stage='check';await w.check()
stage='release';w.clear();w=undefined;signals.length=0;await tick();await tick()
heaps.released=heap()-start
assert.equal(ctx.execution.fatalError,null)
stop?.()
console.log(JSON.stringify({bundle,name,n,mode,schedule,profile,heaps,times,promiseCounts}))
