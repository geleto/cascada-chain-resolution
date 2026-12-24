import {registerHooks} from 'node:module'
const id=new WeakMap();let next=0
function identity(n){if(!n||typeof n!=='object')return null;if(!id.has(n))id.set(n,++next);return id.get(n)}
function brief(n){return n&&[identity(n),n.minimum,n.maximum,n.used,n.available,n.frontier,n.remainingEnd,identity(n.part),n.part?.head?.length,n.part?.tail?.length,n.part?.node?.length]}
globalThis.occTrace=(event,node,...extra)=>console.error(event,JSON.stringify(brief(node)),...extra)
globalThis.scanTrace=(event,...fields)=>console.error(event,...fields)
registerHooks({load(url,context,nextLoad){
 const got=nextLoad(url,context)
 if(!url.endsWith('/array-occurrences.js')&&!url.endsWith('/array-search.js'))return got
 let s=String(got.source)
 const rules=url.endsWith('/array-occurrences.js')?[
 ['const release = watch(part, (minimum, maximum) => {','const release = watch(part, (minimum, maximum) => {globalThis.occTrace("watch",leaf,minimum,maximum,leaf.part===part);'],
 ['const [node, from, to, low, high, origin] = todo.pop()','const [node, from, to, low, high, origin] = todo.pop();globalThis.occTrace("next",node,from,to,low,high);'],
 ['const current = currentPart(node.part)','globalThis.occTrace("passes",node); const current = currentPart(node.part)'],
 ['function branch(node, left, right) {','function branch(node, left, right) {globalThis.occTrace("branch",node,JSON.stringify([briefUnused(left),briefUnused(right)])); function briefUnused(n){return [n.minimum,n.maximum,n.used]}'],
 ['done(first = 0) { return this.root.frontier','done(first = 0) {globalThis.occTrace("done?",this.root,first); return this.root.frontier'],
 ['this.wake?.()','globalThis.scanTrace("wake"); this.wake?.()']
 ]:[
 ['if (awaiting) { awaiting = false; scan() }','globalThis.scanTrace("notice",awaiting);if (awaiting) { awaiting = false; scan() }'],
 ['const item = occurrences.next(0, Number.MAX_SAFE_INTEGER, true)','const item = occurrences.next(0, Number.MAX_SAFE_INTEGER, true);globalThis.scanTrace("selected",item?.low,item?.high,item?.group?.length);'],
 ['function exhausted() {','function exhausted() {globalThis.scanTrace("exhausted",remaining);']
 ]
 for(const [a,b] of rules){if(!s.includes(a))throw Error('missing trace point '+a);s=s.replace(a,b)}
  if(url.endsWith('/array-occurrences.js')){
   const start=s.indexOf('    next(first, end, search = false, splitRanks = false) {',s.indexOf('class JoinedOccurrences'))
   const end=s.indexOf('    done(first = 0)',start)
   let i=0
   const body=s.slice(start,end).replace(/\bcontinue\b/g,() => '{globalThis.scanTrace("skip'+(++i)+'");continue}').replace('if (current?.awaitSelection','globalThis.scanTrace("current",Object.keys(current??{}).join(","),current?.node?.length,current?.head?.length,current?.tail?.length,current?.minimum,current?.maximum,!!node.resumeChoice);if (current?.awaitSelection')
   s=s.slice(0,start)+body+s.slice(end)
 }
 return {...got,source:s}
}})