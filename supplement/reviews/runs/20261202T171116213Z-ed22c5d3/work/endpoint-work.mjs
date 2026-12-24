import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2]),load=f=>import(pathToFileURL(path.join(checkout,f)))
const r=await load('src/index.js'),{ready,OrderedThenable}=await load('test/ordered-thenable.js')
const tick=()=>new Promise(setImmediate)
const rows=[]
for(const n of [32,128,512,2048])for(const mode of Object.values(r.CHAIN_MODE))for(const method of ['indexOf','lastIndexOf','includes'])
for(const pattern of ['endpoint','next','sparse miss'])for(const delivery of ['ready','sync','native','ordered']){
 const ctx={execution:new r.Execution(),errorContext:'directional endpoints'}
 const backward=method==='lastIndexOf',at=backward?n-1:0
 const raw=pattern==='sparse miss'?new Array(n):Array(n).fill('unrelated')
 if(pattern==='endpoint')raw[at]='target'
 if(pattern==='next')raw[backward?at-1:at+1]='target'
 if(pattern==='sparse miss')raw[n>>1]='middle'
 let armed=false,keyLists=0,listed=0,slots=0
 const proxy=new Proxy(raw,{
  ownKeys(a){const keys=Reflect.ownKeys(a);if(armed){keyLists++;listed+=keys.length-1}return keys},
  getOwnPropertyDescriptor(a,k){if(armed&&typeof k==='string'&&/^\d+$/.test(k))slots++;return Reflect.getOwnPropertyDescriptor(a,k)}
 })
 const src=new r.Chain(r.import(proxy,ctx),ctx,mode)
 const signal=delivery==='ordered'?new OrderedThenable():Promise.withResolvers()
 const needle=delivery==='ready'?'target':delivery==='sync'?ready('target'):signal.promise??signal
 const expected=raw[method]('target')
 armed=true
 const answer=r.run(src,[],method,[needle],ctx,{})
 if(delivery==='native'||delivery==='ordered'){await tick();signal.resolve('target')}
 const actual=await answer;armed=false
 rows.push({n,mode,method,pattern,delivery,keyLists,listed,slots,ok:Object.is(actual,expected)})
}
function point(area,expected,group,pass,detail){
 const failures=group.filter(x=>!pass(x))
 return {area,expected,actual:JSON.stringify({programs:group.length,failures:failures.length,measurements:detail,examples:failures.slice(0,3)}),pass:!failures.length}
}
const endpoint=rows.filter(x=>x.pattern==='endpoint'&&x.method!=='includes')
const sparse=rows.filter(x=>x.pattern==='sparse miss'&&x.method!=='includes')
function series(group){return group.filter(x=>x.mode===r.CHAIN_MODE.Unordered&&x.delivery==='native').map(({method,n,keyLists,listed,slots})=>({method,n,keyLists,listed,slots}))}
console.log(JSON.stringify({checkout,points:{
 'endpoint-key-work':point('work','A directional search answered by its first physical slot enumerates a bounded number of unrelated physical keys as length grows',endpoint,x=>x.listed<=4&&x.slots<=4,series(endpoint)),
 'sparse-miss-control':point('work','An unsuccessful directional search visits only the stored sparse keys and a bounded number of endpoint descriptors',sparse,x=>x.ok&&x.listed<=4&&x.slots<=8,series(sparse)),
 'all-native-answers':point('method and cursor surface','All results agree with native JS at both endpoints and the adjacent position in every mode and delivery form',rows,x=>x.ok,[]),
 'includes-fast-hit':point('work','A hit at the first physical position lets includes finish without listing the remainder for a ready needle',rows.filter(x=>x.method==='includes'&&x.pattern==='endpoint'&&(x.delivery==='ready'||x.delivery==='sync')),x=>x.ok&&x.listed===0,[])
}}))
