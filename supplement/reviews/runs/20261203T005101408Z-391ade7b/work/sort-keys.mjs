import path from 'node:path'
import {pathToFileURL} from 'node:url'
const checkout=path.resolve(process.argv[2]),load=f=>import(pathToFileURL(path.join(checkout,f)))
const measured=process.argv[3]!=='plain'
let roots,counts,phase
globalThis.sortKeyMeter=(which,source)=>{if(roots?.has(source)){const c=counts[phase]??={};c[which]=(c[which]??0)+1}}
const {instrumentRuntime}=await load('test/runtime-transform.js')
const at=(line,k)=>[line,line+'\n globalThis.sortKeyMeter('+JSON.stringify(k)+',array);']
const check=measured&&instrumentRuntime([['language-conversion.js',[
 at('function joinArrayText(array, separator, ancestry, operation) {','roots'),
 at('        for (const key of languageProperties.enumerableLanguageKeyCandidates(array, operationContext)) {','slots')
]]])
const r=await load('src/index.js'),tick=()=>new Promise(setImmediate),rows=[]
async function run(mode,method,shape,n,delayed){
 const ctx={execution:new r.Execution(),errorContext:'alias sort keys'},w=v=>new r.Chain(v,ctx,mode)
 const end=Promise.withResolvers(),control=Promise.withResolvers()
 const count=128,width=24
 const data=i=>Array.from({length:width},(_,j)=>j===0?(shape==='distinct'?(i%2?'q':'b'):'b'):j===1&&delayed?end.promise:'t')
 const arrays=Array.from({length:shape==='distinct'?count:1},(_,i)=>w(data(i)))
 const values=arrays.map(c=>r.lookupPath(c,[],ctx))
 const a=w(new Array(count)),mut={mutationScopeDepth:0}
 r.run(a,[],'fill',[values[0],0,count],ctx,mut)
 if(shape==='distinct')for(let i=0;i<count;i++)r.assignPath(a,[i],values[i],ctx)
 else for(let i=0;i<n;i++)r.assignPath(a,[i],values[0],ctx)
 r.run(a,[],'push',['!','n'],ctx,mut)
 const old=r.capturePath(a,[],ctx)
 counts={};roots=new WeakSet(values);phase='issue'
 let calls=0,aliasedPairs=0,badPairs=0
 const cmp=(left,right)=>{calls++;if(Array.isArray(left)&&Array.isArray(right)){if(left===right)aliasedPairs++;if(left[0]==='z'||right[0]==='z')badPairs++}return 0}
 const args=shape==='callback'?[cmp]:[]
 const raw=r.run(a,[],method==='mutation'?'sort':method,args,ctx,method==='mutation'?mut:{})
 const output=method==='mutation'?a:w(raw)
 let available=false;Promise.resolve(raw).then(()=>available=true)
 await tick();const early=available
 phase='settle';r.assignPath(arrays[0],[0],'z',ctx);end.resolve('t');await raw
 const work=counts;roots=undefined
 phase='read'
 const tags=await Promise.all(Array.from({length:count+2},async(_,i)=>{
   const v=await r.lookupPath(output,[i],ctx);if(typeof v==='string')return v
   return await r.lookupPath(output,[i,0],ctx)
 }))
 const expected=shape==='callback'?[...Array(count).fill('b'),'!','n']:shape==='distinct'?['!',...Array(count/2).fill('b'),'n',...Array(count/2).fill('q')]:['!',...Array(count).fill('b'),'n']
 const aliases=await Promise.all((shape==='callback'?[0,1,count-1]:[1,2,count/2]).map(i=>r.lookupPath(output,[i],ctx)))
 const identity=shape==='distinct'?aliases[0]!==aliases[1]:aliases.every(v=>v===aliases[0])
 const native=Array.from({length:count},()=>[]).concat('!','n');let expectedCalls=0;native.sort(()=>{expectedCalls++;return 0})
 const actualCalls=shape==='callback'?calls===expectedCalls&&aliasedPairs>0&&!badPairs:calls===0
 const ok=early===!delayed&&identity&&actualCalls&&tags.join('|')===expected.join('|')&&await r.lookupPath(arrays[0],[0],ctx)==='z'&&await r.lookupPath(old,[0,0],ctx)==='b'
 rows.push({mode,method,shape,n,delayed,ok,early,calls,identity,work,first:tags.slice(0,3),last:tags.at(-1)})
}
for(const mode of Object.values(r.CHAIN_MODE))for(const method of ['sort','toSorted','mutation'])for(const delayed of [false,true]){
 for(const n of [0,8,32,128])await run(mode,method,'aliases',n,delayed)
 for(const shape of ['distinct','callback'])await run(mode,method,shape,128,delayed)
}
if(check)check('root key preparation')
function point(area,expected,xs,f){const bad=xs.filter(x=>!f(x));return {area,expected,actual:JSON.stringify({cases:xs.length,failures:bad.length,examples:bad.slice(0,2),counts:xs.filter(x=>x.mode===1&&x.method==='sort'&&x.delayed).map(({shape,n,work,calls})=>({shape,n,work,calls}))}),pass:!bad.length}}
console.log(JSON.stringify({checkout,points:{
 'preserved-root-keys':point('representation and identity','The fixed 130-item permutation, exact alias groups, original keys, held payload readiness and post-write views agree for zero through 128 independently placed copies.',rows.filter(x=>x.shape==='aliases'),x=>x.ok),
 'separate-keys-and-callback':point('ordering and repair','Distinct Array roots require their own default keys and stable ordering; a supplied comparator gets its canonical aliases and the full native sequence of calls.',rows.filter(x=>x.shape!=='aliases'),x=>x.ok),
 ...(measured?{'key-preparation-work':point('work','Measure actual Array string conversions and slot visits for a fixed input and output. The independent 128-key control converts every root once and the supplied comparator consumes zero default keys.',rows,x=>x.ok&&(x.shape==='distinct'?x.work.issue?.roots===128:x.shape==='callback'?!x.work.issue?.roots:x.work.issue?.roots>=1))}:{})
}}))
