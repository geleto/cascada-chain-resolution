import {r,modes,context,flush,assert} from './probe-lib.mjs';
assert(global.gc,'--expose-gc');
const rows=[];
function issue(mode,shape,route,live){
 const ctx=context('retention'),hold=Promise.withResolvers(),count=Promise.withResolvers();
 const wrap=v=>new r.Chain(v,ctx,mode);const x={id:'excluded'},y={id:'selected'};
 const source=wrap(['prefix',x]),saved=live?r.capturePath(source,[],ctx):undefined;
 let a=wrap(r.run(source,[],'concat',[hold.promise],ctx,{})),drop=[source,a],index=2;
 if(shape==='reverse'){a=wrap(r.run(a,[],'toReversed',[],ctx,{}));drop.push(a);index=-1;}
 if(shape==='cut'){a=wrap(r.run(a,[],'toSpliced',[1,count.promise],ctx,{}));drop.push(a);index=2;}
 if(shape==='mask'){r.assignPath(a,[1],'replaced',ctx);index=2;}
 if(shape==='crop'){a=wrap(r.run(a,[],'slice',[2,3],ctx,{}));drop.push(a);index=0;}
 if(shape==='reverse')index=0;
 let keep;
 if(route==='point')keep=wrap(r.run(a,[],'at',[index],ctx,{}));
 if(route==='capture')keep=r.capturePath(a,[index],ctx);
 if(route==='export')keep=r.export(a,[index],ctx);
 if(route==='query')keep=r.getErrors(a,[index],ctx);
 if(route==='cursor'){
  const part=wrap(r.run(a,[],'slice',[index,index+1],ctx,{}));drop.push(part);
  const cursor=r.iterate(part,[],ctx);keep=cursor.next();cursor.return();
 }
 for(const h of new Set(drop))r.assignPath(h,[],undefined,ctx);
 return {ctx,hold,count,weak:new WeakRef(x),saved,keep,shape,route,mode,live,y};
}
for(const [,mode]of modes.filter(([n])=>n!=='Complete'))for(const shape of ['concat','cut','mask','crop'])for(const route of ['point','capture','export','query','cursor'])for(const live of [false,true])rows.push(issue(mode,shape,route,live));
for(let i=0;i<12;i++){await flush();global.gc();}
const retained=[];
for(const row of rows){const actual=Boolean(row.weak.deref());if(actual!==row.live)retained.push({shape:row.shape,route:row.route,mode:row.mode,live:row.live,actual});}
console.log('retained',JSON.stringify(retained));
for(const row of rows){
 if(row.saved)assert.equal(r.lookupPath(row.saved,[1,'id'],row.ctx),'excluded');
 row.hold.resolve([row.y]);row.count.resolve(0);await flush();
 const result=row.route==='point'||row.route==='capture'?await r.export(row.keep,[],row.ctx):row.route==='cursor'?await r.export((await row.keep).value,[],row.ctx):await row.keep;
 assert.deepEqual(result,row.route==='query'?null:row.y,JSON.stringify({shape:row.shape,route:row.route}));
}
console.log(JSON.stringify({cases:rows.length,retained:retained.length}));
