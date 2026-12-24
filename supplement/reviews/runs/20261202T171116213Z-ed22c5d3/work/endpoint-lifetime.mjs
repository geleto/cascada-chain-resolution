import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2]),load=f=>import(pathToFileURL(path.join(checkout,f)))
const r=await load('src/index.js'),{OrderedThenable}=await load('test/ordered-thenable.js')
const tick=()=>new Promise(setImmediate)
async function gc(){for(let i=0;i<9;i++){await tick();global.gc();await tick()}}
function watch(x){const o={state:'pending'};Promise.resolve(x).then(value=>Object.assign(o,{state:'ok',value}),value=>Object.assign(o,{state:'error',value}));return o}
function setup(ctx,mode,method,save,kind,density){
 const back=method==='lastIndexOf',hole=back?28:3,at=back?15:16
 const token={tag:'earlier'},weak=new WeakRef(token),data=new Array(32)
 // The eligible half has no other stored positions. Optional dense data on the excluded side must not force retention of the source.
 if(density==='excluded half')for(let i=back?16:0;i<(back?32:16);i++)data[i]=i
 const g=kind==='ordered'?new OrderedThenable():Promise.withResolvers()
 data[hole]=token;data[at]=g.promise??g
 const a=new r.Chain(data,ctx,mode)
 const history=save?r.capturePath(a,[],ctx):undefined
 const answer=watch(r.run(a,[],method,['target',at],ctx,{}))
 r.assignPath(a,[],null,ctx)
 return {weak,at,hole,history,answer,g,ctx,mode,method,save,kind,density}
}
const rows=[]
for(const mode of Object.values(r.CHAIN_MODE))for(const method of ['indexOf','lastIndexOf'])for(const save of [false,true])
for(const kind of ['ordered','native'])for(const density of ['two slots','excluded half'])
 rows.push(setup({execution:new r.Execution(),errorContext:'search final candidate'},mode,method,save,kind,density))
await gc()
const points={}
function test(k,area,expected,group,predicate){
 const bad=group.filter(x=>!predicate(x)).map(({mode,method,kind,density,save})=>({mode,method,kind,density,save}))
 points[k]={area,expected,pass:!bad.length,actual:JSON.stringify({count:group.length,failed:bad.length,examples:bad.slice(0,4)})}
}
test('excluded-child-release','ownership','A sole pending candidate does not retain the graph in a slot excluded by the bound once the caller replaces the source',rows.filter(x=>!x.save),x=>!x.weak.deref())
test('saved-child-opposite','ownership','An explicit old capture preserves that same child while the candidate is pending',rows.filter(x=>x.save),x=>!!x.weak.deref())
test('candidate-necessary','progress','The eligible value alone can change the numeric result, so the search still waits',rows,x=>x.answer.state==='pending')
for(const x of rows)x.g.resolve(x.kind==='ordered'?'target':'miss')
await tick()
for(const x of rows)if(x.save){
 x.oldTag=await r.lookupPath(x.history,[x.hole,'tag'],x.ctx)
 r.assignPath(x.history,[],null,x.ctx);x.history=undefined
}
await gc()
test('final-and-retirement','ownership','The candidate resolves the correct directional index and clearing the last history lets its child collect',rows,x=>x.answer.value===(x.kind==='ordered'?x.at:-1)&&(!x.save||x.oldTag==='earlier')&&!x.weak.deref())
console.log(JSON.stringify({checkout,points}))
