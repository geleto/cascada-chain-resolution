import assert from 'node:assert/strict'
import { getHeapSnapshot } from 'node:v8'

const [revision,method] = process.argv.slice(2)
const r = await import(new URL('../'+revision+'/src/index.js',import.meta.url))
const ctx={execution:new r.Execution(),errorContext:'ordinary strong paths'},mut={mutationScopeDepth:0}
const bind=value=>new r.Chain(value,ctx),tick=()=>new Promise(setImmediate)
const cut=Promise.withResolvers(),last=Promise.withResolvers()
globalThis.handoffSuspendedPayload=last.promise
function issue(){
    const list=bind(['A','B','C']),child=bind(r.import({handoffAuditChildTag:'audit-managed-child'},ctx))
    const id=r.lookupPath(child,[],ctx)
    r.run(list,[],'splice',[1,cut.promise],ctx,mut)
    let view=list
    if(method==='concat')view=bind(r.run(bind([last.promise,id]),[],'concat',[r.lookupPath(list,[],ctx)],ctx,{}))
    else r.run(list,[],method,[last.promise,id],ctx,mut)
    const held=bind(r.lookupPath(view,[],ctx))
    const ref=new WeakRef(id)
    r.assignPath(child,[],undefined,ctx);r.assignPath(view,[],undefined,ctx)
    if(view!==list)r.assignPath(list,[],undefined,ctx)
    return {held,ref}
}
const state=issue()
cut.resolve(1);await tick()
assert.equal(await r.lookupPath(state.held,[method==='push'?3:1,'handoffAuditChildTag'],ctx),'audit-managed-child')
r.assignPath(state.held,[],undefined,ctx);state.held=undefined
await tick();global.gc();await tick();global.gc()
const chunks=[];for await (const chunk of getHeapSnapshot())chunks.push(chunk)
const {nodes,edges,strings,snapshot:{meta}}=JSON.parse(Buffer.concat(chunks))
const nf=meta.node_fields,ef=meta.edge_fields,nw=nf.length,ew=ef.length
const ni=nf.indexOf('name'),nt=nf.indexOf('type'),ec=nf.indexOf('edge_count')
const ei=ef.indexOf('name_or_index'),et=ef.indexOf('type'),to=ef.indexOf('to_node')
const eTypes=meta.edge_types[et],nTypes=meta.node_types[nt]
const nodeName=i=>strings[nodes[i+ni]], nodeType=i=>nTypes[nodes[i+nt]]
const name=i=>eTypes[edges[i+et]]==='element'?String(edges[i+ei]):strings[edges[i+ei]]
const offsets=new Uint32Array(nodes.length/nw+1),targets=new Set()
let root
for(let n=0,e=0;n<nodes.length;n+=nw){
    offsets[n/nw]=e
    const end=e+nodes[n+ec]*ew
    for(;e<end;e+=ew) {
        if(eTypes[edges[e+et]]!=='property')continue
        if(name(e)==='handoffAuditChildTag')targets.add(n)
        if(name(e)==='handoffSuspendedPayload')root=edges[e+to]
    }
}
offsets[offsets.length-1]=edges.length
assert(root!==undefined)
const parent=new Int32Array(offsets.length);parent.fill(-1)
const via=new Int32Array(offsets.length),queue=[root];parent[root/nw]=root
for(let h=0;h<queue.length;h++){
    const n=queue[h]
    if(targets.has(n))break
    for(let e=offsets[n/nw];e<offsets[n/nw+1];e+=ew){
        const eType=eTypes[edges[e+et]], label=name(e)??'', dst=edges[e+to],dstType=nodeType(dst)
        if(eType==='weak'||['shortcut'].includes(eType)||['map','prototype','__proto__','native_context','scope_info','function_data','script_or_debug_info'].includes(label)||label.includes('part of key')||['code','string','closure code','symbol','number'].includes(dstType)||nodeName(dst)==='system / NativeContext')continue
        if(parent[dst/nw]!==-1)continue
        parent[dst/nw]=n;via[dst/nw]=e;queue.push(dst)
    }
}
const paths=[]
for(let target of targets){
    if(parent[target/nw]===-1)continue
    const path=[]
    for(let n=target;n!==root;n=parent[n/nw]){
        const src=parent[n/nw],e=via[n/nw]
        path.unshift(nodeName(src)+'.'+(name(e)??eTypes[edges[e+et]]))
    }
    path.push(nodeName(target));paths.push(path)
}
const live=state.ref.deref()!==undefined
last.resolve(7);await tick()
console.log(JSON.stringify({revision,method,live,matched:targets.size,paths}))
