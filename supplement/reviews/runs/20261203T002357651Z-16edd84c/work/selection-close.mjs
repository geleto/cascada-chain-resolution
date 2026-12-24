import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2]),load=f=>import(pathToFileURL(path.join(checkout,f)))
const r=await load('src/index.js'),{OrderedThenable}=await load('test/ordered-thenable.js')
const tick=()=>new Promise(setImmediate)
const bodyState=new WeakMap()
function gate(kind){const d=kind==='ordered'?new OrderedThenable():Promise.withResolvers();return {input:d.promise??d,resolve:x=>d.resolve(x)}}
function watch(v){const o={done:false};Promise.resolve(v).then(value=>Object.assign(o,{done:true,value}),error=>Object.assign(o,{done:true,error}));return o}
async function setup(mode,kind,route,pull,outcome,n){
    const ctx={execution:new r.Execution(),errorContext:'entry source'},hold=gate(kind)
    const wrap=v=>new r.Chain(v,ctx,mode)
    const cause=r.validationError('earlier failure',ctx,r.ERROR_KIND.OperationInputFailed)
    const final=outcome==='failure'?cause:['A']
    const root=route==='entry'?wrap(['A']):route==='path'?wrap({box:hold.input}):wrap(route==='ready'?final:hold.input)
    const key=route==='path'?['box']:[]
    let privateRoot
    const entry=route==='entry'?r.enter(root,[],ctx,true,inner=>{privateRoot=inner;return hold.input}):undefined
    const refs=[],contexts=[],bodies=[],requests=[]
    for(let i=0;i<n;i++){
        const token=()=>i, local=Object.freeze({execution:ctx.execution,errorContext:Object.freeze({token})})
        const reader=r.iterate(root,key,local)
        const body={index:i}
        bodyState.set(reader,body)
        bodies.push(new WeakRef(body))
        refs.push(new WeakRef(reader));contexts.push(new WeakRef(token))
        if(pull)requests.push(watch(reader.next()))
        if(!(await reader.return()).done||!(await reader.next()).done)throw Error('local close did not complete')
    }
    if(route!=='entry')r.assignPath(root,key,['later'],ctx)
    return {ctx,root,cause,route,kind,mode,pull,n,outcome,refs,contexts,bodies,requests,entry,finish(){
        if(route==='entry'&&outcome==='failure')r.poisonPath(privateRoot,[],cause,ctx)
        hold.resolve(route==='entry'?undefined:final)
    }}
}
const cases=[]
for(const mode of Object.values(r.CHAIN_MODE))for(const kind of ['native','ordered'])
for(const route of ['ready','root','path','entry'])for(const pull of [false,true])
for(const outcome of ['success','failure'])cases.push(await setup(mode,kind,route,pull,outcome,4))
for(const n of [16,32,64])cases.push(await setup(r.CHAIN_MODE.Unordered,'native','root',false,'success',n))
for(let i=0;i<14;i++){await tick();global.gc()}
const rows=[]
for(const c of cases){
    const cursors=c.refs.filter(w=>w.deref()).length,contexts=c.contexts.filter(w=>w.deref()).length
    const early=c.requests.filter(w=>w.done).length,bodies=c.bodies.filter(w=>w.deref()).length
    c.finish();await c.entry;await tick()
    let final=true
    for(const q of c.requests){
        if(c.outcome==='failure')final&&=q.done&&q.error===c.cause
        else {final&&=q.done&&q.value&&!q.value.done&&await r.lookupPath(q.value.value,[],c.ctx)==='A'
            if(q.value?.value)r.assignPath(q.value.value,[],null,c.ctx)}
    }
    rows.push({n:c.n,kind:c.kind,mode:c.mode,route:c.route,pull:c.pull,outcome:c.outcome,cursors,contexts,bodies,early,final})
}
function point(area,expected,xs,test) {
    const bad=xs.filter(x=>!test(x)),byRoute={}
    for(const x of xs){const k=x.route,z=byRoute[k]??={cases:0,cursors:0,contexts:0,bodies:0,total:0};z.cases++;z.cursors+=x.cursors;z.contexts+=x.contexts;z.bodies+=x.bodies;z.total+=x.n}
    return {area,expected,actual:JSON.stringify({cases:xs.length,failures:bad.length,byRoute,scale:xs.filter(x=>x.n>4),examples:bad.slice(0,3)}),pass:!bad.length}
}
console.log(JSON.stringify({checkout,points:{
 'unpulled-closed-reader':point('ownership','A closed cursor and the body state weakly keyed to it collect with no issued request, while the managed source remains pending.',rows.filter(x=>!x.pull&&x.route!=='ready'),x=>!x.cursors&&!x.bodies),
 'resident-ready-control':point('ownership','The same returned cursors and body state on an already selected Array or Error collect before the next use of their source.',rows.filter(x=>!x.pull&&x.route==='ready'),x=>!x.cursors&&!x.bodies),
 'issued-request-survives':point('ordering and repair','A pull issued before return keeps its original captured item or exact failure. No pending-source result arrives before its own input.',rows.filter(x=>x.pull),x=>x.final&&(x.route==='ready'?x.early===x.n:!x.early))
}}))
