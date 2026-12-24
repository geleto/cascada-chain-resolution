import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {isDeepStrictEqual as eq} from 'node:util'
const checkout=path.resolve(process.argv[2]),load=f=>import(pathToFileURL(path.join(checkout,f)))
const r=await load('src/index.js'),{OrderedThenable}=await load('test/ordered-thenable.js')
const tick=()=>new Promise(setImmediate)
const gate=k=>{const d=k==='native'?Promise.withResolvers():new OrderedThenable();return {input:d.promise??d,resolve:x=>d.resolve(x)}}
const watch=v=>{const s={done:false};Promise.resolve(v).then(value=>Object.assign(s,{done:true,value}),error=>Object.assign(s,{done:true,error}));return s}
const groups=['paused','both-paused','waiting','closed','lagging','saved']
const tagAt=i=>i===0?'A':i===1?'B':'slot '+i
async function setup(producer,receiver,kind,route,size=2){
    const ctx={execution:new r.Execution(),errorContext:'paused cursor handoff'}
    const children=Array.from({length:size},(_,i)=>({tag:tagAt(i),token:()=>i}))
    const refs=children.map(x=>new WeakRef(x.token))
    const tail=gate(kind), payload=gate(kind)
    const base=new r.Chain(children,ctx,producer)
    const source=new r.Chain(r.run(base,[],'concat',[tail.input],ctx,{}),ctx,producer)
    const received=r.capturePath(source,[],ctx,receiver)
    const history=route==='saved'?r.capturePath(received,[],ctx):undefined
    const options=()=>({metadata:['index0','last'],...(receiver===r.CHAIN_MODE.Unordered?{windowEnd:size,onSkip(){throw Error('unexpected structural skip')}}:{})})
    const cursor=r.iterate(received,[],ctx,options())
    const second=route==='lagging'||route==='both-paused'?r.iterate(received,[],ctx,options()):undefined
    const first=[]
    async function readPrefix(c,n){
        for(let i=0;i<n;i++){
            const item=await c.next()
            first.push([await item.metadata.index0,await r.lookupPath(item.value,['tag'],ctx)])
            r.assignPath(item.value,[],null,ctx)
        }
    }
    await readPrefix(cursor,size)
    if(second)await readPrefix(second,route==='lagging'?size-1:size)
    if(receiver===r.CHAIN_MODE.Unordered)cursor.setWindow(size,size+1)
    const outstanding=route==='waiting'?watch(cursor.next()):undefined
    if(route==='closed')await cursor.return()
    r.run(source,[],'push',['parent'],ctx,{mutationScopeDepth:0})
    for(const c of [base,source,received])r.assignPath(c,[],null,ctx)
    return {ctx,producer,receiver,kind,route,size,refs,tail,payload,cursor,second,first,history,outstanding}
}
const cases=[]
for(const producer of [r.CHAIN_MODE.Sequential,r.CHAIN_MODE.Unordered])for(const receiver of Object.values(r.CHAIN_MODE))
for(const kind of ['native','ordered'])for(const route of groups)cases.push(await setup(producer,receiver,kind,route))
for(const size of [4,16,64])for(const receiver of [r.CHAIN_MODE.Sequential,r.CHAIN_MODE.Unordered])
for(const route of ['paused','closed','lagging'])cases.push(await setup(r.CHAIN_MODE.Sequential,receiver,'native',route,size))
for(let i=0;i<12;i++){await tick();global.gc()}
const rows=[]
for(const c of cases){
    const {ctx,cursor,second,route}=c
    const alive=c.refs.map(w=>!!w.deref())
    const initial=c.first.every(([index,tag])=>tag===tagAt(index))&&(!c.outstanding||!c.outstanding.done)
    let historical=true
    if(c.history){
        for(let i=0;i<c.size;i++)historical&&=(await r.lookupPath(c.history,[i,'token'],ctx))===c.refs[i].deref()
        r.assignPath(c.history,[],null,ctx)
    }
    if(second){
        if(route==='lagging'){
            const b=await second.next()
            historical&&=(await r.lookupPath(b.value,['token'],ctx))===c.refs.at(-1).deref()
            r.assignPath(b.value,[],null,ctx)
        }
        await second.return()
    }
    const next=c.outstanding??watch(cursor.next())
    if(route!=='closed')await cursor.return()
    const postClose=await cursor.next()
    c.tail.resolve([c.payload.input]);await tick()
    let beforePayload=Boolean(next.done&&next.value)
    if(route==='closed') beforePayload&&=next.value.done
    else beforePayload&&=!next.value.done&&(await next.value.metadata.index0)===c.size&&(await next.value.metadata.last)===true
    const data=route==='closed'?undefined:watch(r.lookupPath(next.value?.value,[],ctx))
    const deferred=route==='closed'||!data.done
    c.payload.resolve('T');await tick()
    const exact=route==='closed'||data?.value==='T'
    rows.push({producer:c.producer,receiver:c.receiver,kind:c.kind,route,size:c.size,alive,initial,historical,beforePayload,deferred,exact,postClose:postClose.done})
}
function point(area,expected,sample,check){
    const bad=sample.filter(x=>!check(x))
    const held={}
    for(const x of sample){const k=x.route+'/'+x.alive.filter(Boolean).length+' of '+x.size;held[k]=(held[k]??0)+1}
    return {area,expected,actual:JSON.stringify({cases:sample.length,failures:bad.length,held,examples:bad.slice(0,2)}),pass:sample.length>0&&!bad.length}
}
console.log(JSON.stringify({checkout,points:{
    'consumed-prefix-at-pause':point('ownership','Once all active cursors have transferred and released every prefix holder, all its tokens are collectible while the unopened suffix and next demand stay pending.',rows.filter(x=>['paused','both-paused'].includes(x.route)),x=>x.alive.every(v=>!v)),
    'unread-or-historical-prefix':point('ownership','A lagging second cursor must retain its exact last unread child. A saved Array must retain every original token.',rows.filter(x=>['lagging','saved'].includes(x.route)),x=>(x.route==='saved'?x.alive.every(Boolean):x.alive.at(-1))&&x.historical),
    'same-tail-after-demand-or-close':point('ordering and repair','Demand after the boundary still receives the original tail before its payload. A pre-issued pull survives return and all future pulls acknowledge closure.',rows,x=>x.initial&&x.historical&&x.beforePayload&&x.deferred&&x.exact&&x.postClose),
    'requested-or-closed-prefix':point('ownership','Starting a pull on the unresolved tail or closing the reader releases the exhausted prefix.',rows.filter(x=>['waiting','closed'].includes(x.route)),x=>x.alive.every(v=>!v))
}}))
