import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {isDeepStrictEqual as eq} from 'node:util'
const checkout=path.resolve(process.argv[2]), load=f=>import(pathToFileURL(path.join(checkout,f)))
const r=await load('src/index.js'), {ready,OrderedThenable}=await load('test/ordered-thenable.js')
const tick=()=>new Promise(setImmediate), groups=new Map()
const observe=v=>{
    const s={status:'pending'}
    Promise.resolve(v).then(value=>Object.assign(s,{status:'ok',value}),value=>Object.assign(s,{status:'error',value}))
    return s
}
function check(id,area,expected,pass,detail) {
    if(!groups.has(id))groups.set(id,{area,expected,count:0,failed:0,examples:[]})
    const x=groups.get(id);x.count++
    if(!pass){x.failed++;if(x.examples.length<4)x.examples.push(detail)}
}
function input(delivery,value) {
    const deferred=delivery==='native'||delivery==='ordered'
    const gate=delivery==='ordered'?new OrderedThenable():Promise.withResolvers()
    return {value:deferred?gate.promise??gate:delivery==='sync'?ready(value):value,finish(){if(deferred)gate.resolve(value)}}
}
async function program(s) {
    if(process.env.CASCADA_TRACE)console.error(JSON.stringify(s))
    const {mode,delivery,nested,close,reversed,width,order}=s
    const deferred=delivery==='native'||delivery==='ordered', complete=mode===r.CHAIN_MODE.Complete
    const ctx={execution:new r.Execution(),errorContext:'skip into output'}
    const wrap=(v,m=r.CHAIN_MODE.Unordered)=>new r.Chain(v,ctx,m)
    const at=(v,p=[])=>r.lookupPath(v,p,ctx), push=(v,x)=>r.run(v,[],'push',[x],ctx,{mutationScopeDepth:0})
    const E=r.validationError('first',ctx,r.ERROR_KIND.OperationInputFailed)
    const F=r.validationError('second',ctx,r.ERROR_KIND.OperationInputFailed)
    const a=input(delivery,E),b=input(delivery,F),payload=Promise.withResolvers()
    const contextFacts={mayPoisonScope:false,mayEmitMissingOutput:true,maximumCount:3}
    let src=wrap([])
    for(const x of reversed?[b,a]:[a,b])r.appendMissingOutput(src,x.value,ctx)
    if(reversed)src=wrap(r.run(src,[],'toReversed',[],ctx,{}))
    push(src,payload.promise)
    const out=wrap(['base'],mode),old=r.capturePath(out,[],ctx)
    const h=Promise.withResolvers(),j=Promise.withResolvers()
    let inner,outer,reserved
    if(nested){
        outer=r.enter(out,[],ctx,contextFacts,ref=>{
            push(ref,'private')
            inner=r.enter(ref,[],ctx,{...contextFacts,maximumCount:2},slot=>{reserved=slot;return j.promise})
            return h.promise
        })
    }else{reserved=out;push(out,'private')}
    const skipped=[],answers=[],other=[],effects=[]
    function trim(rows){
        const ranges=rows.map(x=>[x.start,x.stop]).sort((a,b)=>a[0]-b[0]);let first=0
        for(const [lo,hi] of ranges){if(typeof lo!=='number'||lo>first||typeof hi!=='number')break;first=Math.max(first,hi)}
        return first
    }
    let end=width,cursor,closing
    const peer=r.iterate(src,[],ctx,{windowEnd:2,onSkip(start,stop,cause,n,markers){
        other.push({start,stop,cause,n}); peer.setWindow(trim(other),2+other.reduce((sum,x)=>sum+x.n,0))
    }})
    cursor=r.iterate(src,[],ctx,{bindingMode:mode,windowEnd:width,metadata:['index0','revindex0','last'],
        onSkip(start,stop,cause,n,markers){
            skipped.push({start,stop,cause,n})
            answers.push(observe(r.appendMissingOutput(reserved,cause,ctx,markers)))
            if(close && !closing)closing=observe(cursor.return())
            cursor.setWindow(trim(skipped),end+=n)
        }})
    const pull=observe(cursor.next())
    await tick()
    const directStep=pull.status==='ok'&&!pull.value.done ? pull.value : undefined
    const handed=directStep?observe(at(directStep.value)):undefined
    await tick()
    check('skip-credit-before-cause','progress','Two positional credits and an item at index 2 arrive before its payload, across either cursor close policy',
        directStep && await directStep.index===2 && handed.status==='pending' && skipped.reduce((sum,x)=>sum+x.n,0)===2 &&
        (!close||closing?.status==='ok'&&closing.value.done),{...s,step:pull.status,counts:skipped.map(x=>x.n)})
    // Clear the original after both readers have captured it. One reader has
    // already issued its item, the other has not issued its first next yet.
    r.assignPath(src,[],['new source'],ctx)
    const second=observe(peer.next())
    await tick()
    const endPeer=observe(peer.next()),endMain=observe(cursor.next())
    if(nested){if(order==='first')h.resolve();else j.resolve()}
    const blocked=observe(push(out,'parent')), failed=r.capturePath(out,[],ctx)
    const exact=observe(r.getErrors(failed,[],ctx)), historical=observe(at(failed,[0]))
    r.repairPath(out,[],ctx)
    const later=observe(push(out,'after')),current=observe(at(out,['length']))
    const host=new r.ContextChain({sink:r.externalState({put(n){effects.push(n);return n}})},ctx,{sink:{}})
    const effect=observe(r.run(host,['sink'],'put',[at(out,['length'])],ctx,{mutationScopeDepth:1}))
    if(nested){if(order==='first')j.resolve();else h.resolve()}
    await tick();await tick()
    check('private-prefix-after-repair','progress','After issuers close, exact repair and following data/effect publish while both diagnostics are still held',
        later.status==='ok'&&later.value===(complete?3:6)&&current.value===later.value&&effect.value===later.value&&eq(effects,[later.value]),
        {...s,later:later.status,count:later.value,observed:current.status,effect:effect.status,effects:[...effects]})
    if(deferred && complete) check('distinct-diagnostic-wait','progress','Old failed data and the blocked parent push still need the first cause',
        exact.status==='pending'&&blocked.status==='pending'&&historical.status==='pending',s)
    const first=order==='first'?a:b,last=order==='first'?b:a
    first.finish();await tick()
    if(deferred && complete)check('first-cause-only','ordering and repair','Complete publication consumes only the first owed positional cause',
        order==='first'?blocked.value===E&&exact.value===E:blocked.status==='pending'&&exact.status==='pending',
        {...s,old:exact.status,parent:blocked.status})
    if(deferred)check('exhaustion-needs-both','progress','Terminal failure waits for the full skipped-cause union, independent of issued return',
        endPeer.status==='pending'&&(close?endMain.value?.done:endMain.status==='pending'),s)
    last.finish();payload.resolve({name:'old payload'});await tick()
    await Promise.all([inner,outer])
    const leaves=x=>new Set(x?.errors??[x]),union=x=>leaves(x).size===2&&leaves(x).has(E)&&leaves(x).has(F)
    const peerName=second.status==='ok'&&!second.value.done?await at(second.value.value,['name']):null
    check('issued-and-late-readers','method and cursor surface','Both readers preserve the old payload and metadata. Closing during onSkip ends future steps and preserves the issued item',
        handed?.value?.name==='old payload'&&peerName==='old payload'&&await directStep?.metadata.last===true&&
        endPeer.status==='error'&&union(endPeer.value)&&(close?endMain.value?.done:endMain.status==='error'&&union(endMain.value))&&
        (await peer.next()).done&&(await cursor.next()).done,{...s,peerName,step:pull.status,endPeer:endPeer.status,endMain:endMain.status})
    const length=await at(out,['length'])
    const expected=complete?['base','private','after']:['base','private',E,F,'parent','after']
    const slots=[];for(let i=0;i<length;i++)slots.push(await at(out,[i]))
    check('positional-publication','ordering and repair','Streaming markers retain each Error and Complete repair exposes its exact private prefix',
        slots.length===expected.length&&slots.every((v,i)=>v===expected[i])&&(complete?blocked.value===E&&exact.value===E:blocked.value===5&&union(exact.value))&&
        eq(await r.export(old,[],ctx),['base'])&&other.reduce((n,x)=>n+x.n,0)===2,
        {...s,slots:slots.map(x=>x===E?'E':x===F?'F':x),parent:blocked.value===E?'E':blocked.value,groups:[skipped.length,other.length]})
    for (const c of [src,out,failed,old])r.assignPath(c,[],null,ctx)
}
for(const mode of Object.values(r.CHAIN_MODE))for(const delivery of ['ready','sync','native','ordered'])
for(const nested of [false,true])for(const close of [false,true])for(const reversed of [false,true])
for(const width of [1,3])for(const order of ['first','second'])if(!reversed || ['sync','ready'].includes(delivery)) await program({mode,delivery,nested,close,reversed,width,order})
const points={}
for(const [key,{area,expected,count,failed,examples}] of groups)points[key]={area,expected,actual:JSON.stringify({count,failed,examples}),pass:!failed}
console.log(JSON.stringify({checkout,points}))
