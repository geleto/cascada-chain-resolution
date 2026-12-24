import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual as eq } from 'node:util';
const checkout=path.resolve(process.argv[2]),from=f=>pathToFileURL(path.join(checkout,f)).href;
const r=await import(from('src/index.js')),{OrderedThenable}=await import(from('test/ordered-thenable.js'));
const tick=()=>new Promise(setImmediate),cases=[];
function setup(mode,receive,route,delivery,count,saved){
 const ctx={execution:new r.Execution(),errorContext:'shared pending points after full owner release'},wrap=(v,m=mode)=>new r.Chain(v,ctx,m);
 const control=delivery==='native'?Promise.withResolvers():new OrderedThenable();
 const pending=delivery==='native'?control.promise:control;
 const excluded={tag:'excluded'},candidate={tag:'old'},source=wrap(r.import(['A',excluded,candidate],ctx)),alias=wrap(candidate);
 const output=wrap(r.run(source,[],'toSpliced',[1,pending],ctx,{}));
 const history=saved?r.capturePath(output,[],ctx):undefined;
 const point=()=>route==='capture'?r.capturePath(output,[2],ctx,receive):wrap(route==='lookup'?r.lookupPath(output,[2],ctx):r.run(output,[],'at',[2],ctx,{}),receive);
 const one=point(),two=point();
 r.assignPath(alias,['tag'],'later',ctx);
 for(const h of [source,output,alias])r.assignPath(h,[],null,ctx);
 return {mode,receive,route,delivery,count,saved,ctx,control,history,one,two,excluded:new WeakRef(excluded),candidate:new WeakRef(candidate)};
}
for(const mode of [1,2])for(const receive of [0,1,2])for(const route of ['at','lookup','capture'])for(const delivery of ['native','ordered'])for(const count of [0,1])for(const saved of [false,true])cases.push(setup(mode,receive,route,delivery,count,saved));
for(let i=0;i<14;i++){await tick();global.gc();}
const retention=[];
for(const c of cases){const actual=[Boolean(c.excluded.deref()),Boolean(c.candidate.deref())],expected=[c.saved,true];retention.push({mode:c.mode,receive:c.receive,route:c.route,delivery:c.delivery,count:c.count,saved:c.saved,actual,expected,pass:eq(actual,expected)});}
for(const c of cases)c.control.resolve(c.count);
await tick();await tick();
const values=[];
for(const c of cases){
 const expected=c.count===0?{tag:'old'}:undefined,a=await r.export(c.one,[],c.ctx),b=await r.export(c.two,[],c.ctx);
 const history=c.saved?await r.export(c.history,[],c.ctx):undefined;
 const old=c.saved?eq(history,c.count===0?['A',{tag:'excluded'},{tag:'old'}]:['A',{tag:'old'}]):true;
 values.push({mode:c.mode,receive:c.receive,route:c.route,delivery:c.delivery,count:c.count,saved:c.saved,pass:eq(a,expected)&&eq(b,expected)&&old});
 for(const h of [c.one,c.two,c.history])if(h)r.assignPath(h,[],null,c.ctx);
}
for(let i=0;i<14;i++){await tick();global.gc();}
const retired=cases.map(c=>({mode:c.mode,receive:c.receive,route:c.route,delivery:c.delivery,count:c.count,saved:c.saved,actual:[Boolean(c.excluded.deref()),Boolean(c.candidate.deref())]}));
console.log(JSON.stringify({checkout,points:{
 'shared-points-exclude-unused-child':{area:'ownership',expected:'without history only the possible point candidate survives full-holder release while selection waits',actual:JSON.stringify({cases:retention.filter(x=>!x.saved).length,failures:retention.filter(x=>!x.saved&&!x.pass)}),pass:retention.filter(x=>!x.saved).every(x=>x.pass)},
 'full-history-retains-opposite':{area:'ownership',expected:'a live historical output preserves both unselected and candidate children until selection',actual:JSON.stringify({cases:retention.filter(x=>x.saved).length,failures:retention.filter(x=>x.saved&&!x.pass)}),pass:retention.filter(x=>x.saved).every(x=>x.pass)},
 'point-handoff-after-alias-write':{area:'representation and identity',expected:'all duplicate pending points preserve old values across alias write, full-owner release, collection and post-selection re-entry',actual:JSON.stringify({cases:values.length,failures:values.filter(x=>!x.pass)}),pass:values.length===144&&values.every(x=>x.pass)},
 'point-last-use-release':{area:'ownership',expected:'all original child graphs collect after pending point and history owners are cleared',actual:JSON.stringify({cases:retired.length,failures:retired.filter(x=>x.actual.some(Boolean))}),pass:retired.every(x=>!x.actual.some(Boolean))}
}}));
