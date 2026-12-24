import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
const checkout = path.resolve(process.argv[2])
const load = file => import(pathToFileURL(path.join(checkout,file)))
const r = await load('src/index.js')
const { ready, OrderedThenable } = await load('test/ordered-thenable.js')
const turn = () => new Promise(setImmediate)
const states = new Map()
const modes = Object.values(r.CHAIN_MODE)
function result(id,area,expected,pass,details) {
    const p=states.get(id) ?? {area,expected,total:0,failed:0,examples:[]}
    p.total++
    if (!pass) { p.failed++; if (p.examples.length<4) p.examples.push(details) }
    states.set(id,p)
}
function watch(value) {
    const out={state:'pending'}
    Promise.resolve(value).then(value=>Object.assign(out,{state:'ok',value}),value=>Object.assign(out,{state:'rejected',value}))
    return out
}
function input(kind,value) {
    const gate=kind==='ordered'?new OrderedThenable():Promise.withResolvers()
    const deferred=kind==='native'||kind==='ordered'
    return {deferred,value:deferred?gate.promise??gate:kind==='sync'?ready(value):value,release(){if(deferred)gate.resolve(value)}}
}
async function execute(s) {
    const {mode,binding,kind,fail,close,order,at}=s
    const ctx={execution:new r.Execution(),errorContext:'ordered scope, cursor and search'}
    const root=new r.Chain({box:{items:[3,1],note:'original'},outside:'old'},ctx,mode)
    const old=r.capturePath(root,[],ctx)
    const E=r.validationError('parent failed',ctx,r.ERROR_KIND.OperationInputFailed)
    const exact = value => value===E?'E':value
    const log=[], host=new r.ContextChain({
        body:r.externalState({record(value){log.push(['body',value]);return value}}),
        search:r.externalState({record(value){log.push(['search',value]);return value}}),
        sibling:r.externalState({record(value){log.push(['sibling',value]);return value}}),
    },ctx,{body:{},search:{},sibling:{}})
    const notify = (which,v) => r.run(host,[which],'record',[v],ctx,{mutationScopeDepth:1})
    const choice=input(kind,fail), from=input(kind,at)
    const entry=watch(r.enter(root,['box'],ctx,true,box=>{
        r.assignPath(box,['note'],'private',ctx)
        function finish(bad) {
            if (bad) return r.poisonPath(box,[],E,ctx)
            return r.run(box,['items'],'reverse',[],ctx,{mutationScopeDepth:1})
        }
        return choice.value?.then ? choice.value.then(finish) : finish(choice.value)
    }))
    const items=r.capturePath(root,['box','items'],ctx,binding)
    const facts={bindingMode:mode,metadata:['index0']}
    if(binding===r.CHAIN_MODE.Unordered)Object.assign(facts,{windowEnd:1,onSkip(start,stop,_cause,count){cursor.setWindow(stop,stop+1)}})
    const cursor=r.iterate(items,[],ctx,facts)
    const step=watch(cursor.next().then(async item=>{
        if (item.done) return 'done'
        const value=r.lookupPath(item.value,[],ctx)
        const callback=await notify('body',value)
        return [await item.metadata.index0,await value,callback]
    }))
    const localClose=close?watch(cursor.return()):undefined
    const search=r.run(root,['box','items'],'indexOf',[1,from.value],ctx,{})
    const found=watch(search), effect=watch(notify('search',search))
    const causes=watch(r.getErrors(root,['box'],ctx))
    r.assignPath(root,['box','note'],'parent',ctx)
    const beforeRepair=watch(r.run(root,['box','items'],'push',['before repair'],ctx,{mutationScopeDepth:2}))
    r.assignPath(root,['outside'],'free',ctx)
    const sibling=watch(notify('sibling',r.lookupPath(root,['outside'],ctx)))
    r.repairPath(root,['box'],ctx)
    const afterRepair=watch(r.run(root,['box','items'],'push',['after repair'],ctx,{mutationScopeDepth:2}))
    const current=watch(r.export(root,[],ctx)), historic=watch(r.export(old,[],ctx))
    await turn()
    if(choice.deferred) {
        result('ancestor-pull','progress','All consumers of the open parent wait; the earlier capture, sibling write and its independent callback complete.',
            step.state==='pending' && found.state==='pending' && effect.state==='pending' && current.state==='pending' &&
            sibling.value==='free' && historic.value?.box.note==='original' && isDeepStrictEqual(log,[['sibling','free']]) &&
            (!close || localClose.state==='ok' && localClose.value.done),{s,log,step:step.state,found:found.state,current:current.state})
    }
    if(order==='bound-first') {
        from.release();await turn()
        if(choice.deferred)result('bound-cannot-open-parent','progress','Delivering the search operand leaves the possible ancestor failure and its body/effect gate intact.',
            found.state==='pending'&&step.state==='pending'&&log.length===1,{s,found:found.state,step:step.state,log})
        choice.release()
    } else {
        choice.release();await turn()
        // If the captured ancestor failed, the unconsumed search bound is
        // irrelevant. On success, index zero can be excluded by that bound.
        if(choice.deferred)result('required-bound-or-blocker','progress','After parent closure failure propagates without the held bound; a healthy match still depends on range.',
            fail ? found.value===E && step.value===E && effect.value===E :
                found.state==='pending' && step.state==='ok' && effect.state==='pending',
            {s,found:found.state,value:exact(found.value),effect:effect.state,step:step.state})
        from.release()
    }
    await turn();await turn()
    const wanted=fail?'E':at===0?0:-1
    const expectedBox=fail?{items:[3,1,'after repair'],note:'private'}:
        {items:[1,3,'before repair','after repair'],note:'parent'}
    const expectedOld={box:{items:[3,1],note:'original'},outside:'old'}
    result('issuance-and-exact-repair','ordering and repair','Only writes allowed by the parent status appear after exact repair. The earlier query and step retain their original result and Error identity.',
        [found,effect,causes,beforeRepair,afterRepair,current].every(x=>x.state==='ok') &&
        exact(found.value)===wanted && exact(effect.value)===wanted && causes.value===(fail?E:null) &&
        exact(beforeRepair.value)===(fail?'E':3) && afterRepair.value===(fail?3:4) &&
        isDeepStrictEqual(current.value,{box:expectedBox,outside:'free'}) &&
        (fail ? step.state==='rejected' && step.value===E : isDeepStrictEqual(step.value,[0,1,1])),
        {s,found:exact(found.value),step:[step.state,exact(step.value)],causes:exact(causes.value),before:exact(beforeRepair.value),after:afterRepair.value,current:current.value})
    const expectedLog=fail?[['sibling','free']]:[['body',1],['search',wanted],['sibling','free']]
    result('loop-and-search-effects','method and cursor surface','The loop body and search sink run once each on success, neither on failure, and the disjoint sink always runs.',
        expectedLog.length===log.length && expectedLog.every(([k,v])=>log.filter(([a,b])=>a===k&&b===v).length===1),
        {s,log,expectedLog})
    result('captured-history','representation and identity','The earlier public holder preserves the source data through private writes, a blocked parent write and repair.',
        isDeepStrictEqual(historic.value,expectedOld) && isDeepStrictEqual(await r.export(old,[],ctx),expectedOld),{s,historic:historic.value})
    await cursor.return()
    const post=await cursor.next()
    result('closed-pull','method and cursor surface','Return preserves the issued step and every post-close pull is done.',post.done===true && entry.state!=='pending' &&
        (close?localClose.value?.done===true:true),{s,post,entry:entry.state})
}
for(const mode of modes)for(const binding of modes)for(const kind of ['ready','sync','native','ordered'])
for(const fail of [false,true])for(const close of [false,true])for(const order of ['bound-first','parent-first'])
for(const at of [0,1])await execute({mode,binding,kind,fail,close,order,at})
const points=Object.fromEntries([...states].map(([k,{area,expected,total,failed,examples}])=>[k,
    {area,expected,actual:JSON.stringify({total,failed,examples}),pass:failed===0}]))
console.log(JSON.stringify({checkout,points}))
