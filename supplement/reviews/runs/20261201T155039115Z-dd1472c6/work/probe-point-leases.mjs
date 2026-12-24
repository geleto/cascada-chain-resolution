import path from'node:path';import{pathToFileURL}from'node:url';import{isDeepStrictEqual as eq}from'node:util';
const checkout=path.resolve(process.argv[2]),from=f=>pathToFileURL(path.join(checkout,f)).href,{instrumentRuntime}=await import(from('test/runtime-transform.js'));
let phase='setup',counts={};globalThis.leasePoint=(read,retain)=>{const p=counts[phase]??={},key=(read?'read-':'graph-')+(retain?'retain':'release');p[key]=(p[key]??0)+1};
const loaded=instrumentRuntime([['array-sequence-layout.js',[[
 '        const [part, source] = stack.pop()',
 '        const [part, source] = stack.pop(); globalThis.leasePoint(read,retain)'
]]]]);
const r=await import(from('src/index.js')),tick=()=>new Promise(setImmediate),rows=[];
for(const mode of [1,2])for(const reader of ['front','rear','none'])for(const order of ['oldest','newest'])for(const n of [32,64,128]){
 const ctx={execution:new r.Execution(),errorContext:'ready point reader lease'},a=new r.Chain(['A','B','C','D'],ctx,mode),controls=[],reads=[];let early=true;counts={};phase='issue';
 for(let i=0;i<n;i++){
  const p=Promise.withResolvers();controls.push(p);r.run(a,[],'copyWithin',[p.promise,0,2],ctx,{mutationScopeDepth:0});
  if(reader!=='none'){const value=r.lookupPath(a,[reader==='front'?0:3],ctx);reads.push(value);if(reader==='front')early&&=value==='A';else early&&=value instanceof Promise}
 }
 phase='settle';for(const p of order==='oldest'?controls:controls.toReversed())p.resolve(2);await tick();await tick();
 phase='read';counts.read={};const out=await r.export(a,[],ctx),answers=await Promise.all(reads);
 phase='release';counts.release={};r.assignPath(a,[],undefined,ctx);await tick();
 rows.push({mode,reader,order,n,early,values:eq(out,['A','B','A','B'])&&answers.every(v=>v===(reader==='front'?'A':'B')),counts});
}
const growth=[];for(const mode of [1,2])for(const reader of ['front','rear','none'])for(const order of ['oldest','newest'])for(const stage of ['issue','settle','read','release'])for(const key of ['read-retain','read-release','graph-retain','graph-release']){
 const visits=rows.filter(x=>x.mode===mode&&x.reader===reader&&x.order===order).map(x=>x.counts[stage]?.[key]??0);
 growth.push({mode,reader,order,stage,key,visits,pass:visits.slice(1).every((v,i)=>v<3*visits[i]+16)});
}
loaded('point reader leases');const target=growth.filter(x=>x.reader==='front'),opposite=growth.filter(x=>x.reader!=='front');
console.log(JSON.stringify({checkout,points:{
 'ready-point-lease-work':{area:'work',expected:'all lease traversal phases grow less than 3x plus16 per doubled ready-scalar history',actual:JSON.stringify(target.filter(x=>!x.pass).length?target.filter(x=>!x.pass):target),pass:target.every(x=>x.pass)},
 'pending-and-no-reader-control':{area:'work',expected:'nonzero graph ownership work and bounded pending/no-reader histories',actual:JSON.stringify(opposite),pass:opposite.some(x=>x.key==='graph-retain'&&x.visits[0]>0)&&opposite.every(x=>x.pass)},
 'ready-and-pending-points':{area:'progress',expected:'all ready front points return A synchronously; rear points wait for selection',actual:`${rows.filter(x=>x.early).length}/36`,pass:rows.length===36&&rows.every(x=>x.early)},
 'lease-history-values':{area:'representation and identity',expected:'36/36 final arrays and captured scalar values match issuance order',actual:`${rows.filter(x=>x.values).length}/36`,pass:rows.length===36&&rows.every(x=>x.values)},
 'lease-phases':{area:'work',expected:'36 separate issue/settle/read/release recordings',actual:JSON.stringify(rows),pass:rows.length===36}
}}));
