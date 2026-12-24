import path from 'node:path';
import {pathToFileURL} from 'node:url';
const checkout=process.argv[2],r=await import(pathToFileURL(path.join(checkout,'src/index.js')));
const rows=[];
for(const mode of [r.CHAIN_MODE.Complete,r.CHAIN_MODE.Sequential,r.CHAIN_MODE.Unordered]){
 const ctx={execution:new r.Execution(),errorContext:{}},gate=Promise.withResolvers();
 const source=new r.Chain([gate.promise,2],ctx,mode),cursor=r.iterate(source,[],ctx,{windowEnd:1,onSkip(){}});
 const identity=cursor[Symbol.asyncIterator]()===cursor,step=await cursor.next();
 const before=r.lookupPath(step.value,[],ctx);
 r.assignPath(source,[0],'later',ctx);
 const close=await cursor.return(),done=await cursor.next();
 gate.resolve('old');
 rows.push({mode,identity,issued:step.done===false,payloadPending:r.isPending(before,ctx),close:close.done,done:done.done,value:await before,live:r.lookupPath(source,[0],ctx)});
}
const pass=rows.every(x=>x.identity&&x.issued&&x.payloadPending&&x.close&&x.done&&x.value==='old'&&x.live==='later');
console.log(JSON.stringify({checkout,points:{'async-iterator-and-close':{area:'method and cursor surface',expected:'Each cursor is its async iterator; close ends future pulls while the delivered binding retains its old pending payload',actual:JSON.stringify(rows),pass}}}));
