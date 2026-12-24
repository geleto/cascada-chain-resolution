import {registerHooks} from 'node:module'
globalThis.workCounts=Object.create(null)
globalThis.workHit=name=>{const c=globalThis.workCounts;c[name]=(c[name]??0)+1}
const targets={
 'chain.js':{'function chainFromPlacement(placement, operationContext, mode) {':'itemHolderAlloc'},
 'iterate.js':{'    readNext() {':'pull','    discover() {':'discover','    bindSlot(selected, member, release) {':'bind','    release() {':'cursorReleased'},
 'array-view.js':{'    static capturePoint(owner, key, operationContext) {':'viewPoint'},
 'array-occurrences.js':{'    next(first, end, search = false, splitRanks = false) {':'joinedNext'},
 'array-sequence.js':{'function captureSequencePoint(sequence, index, back, ctx) {':'sequencePoint'},
 'array-layout.js':{'function layoutAt(node, index) {':'layoutAt'},
 'language-properties.js':{'function readLanguagePlacement(parent, key, operationContext) {':'property'},
 'operation-lifecycle.js':{'        this.open = false':'ownerClosed'}
}
registerHooks({load(url,ctx,next){
 const got=next(url,ctx),name=url.split('/').at(-1)
 if(!url.includes('/src/')||!targets[name])return got
 let source=String(got.source)
 for(const [anchor,key] of Object.entries(targets[name])){
   if(!source.includes(anchor))throw Error('Missing measurement in '+name+': '+anchor)
   source=source.replace(anchor,anchor+';globalThis.workHit("'+key+'");')
 }
 return {...got,source}
}})