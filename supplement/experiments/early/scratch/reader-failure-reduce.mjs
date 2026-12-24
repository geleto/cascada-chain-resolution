import {r,context,observe,flush,status} from './probe-lib.mjs';
const variant=process.argv[2]??'simple',credit=process.argv.includes('--credit'),fresh=process.argv.includes('--fresh');
const ctx=context('lost-pull'),p=Promise.withResolvers();const E=r.validationError('E',ctx,r.ERROR_KIND.OperationInputFailed);
const wrap=v=>new r.Chain(v,ctx,r.CHAIN_MODE.Unordered);let a=wrap(['A','B','C']);
if(variant==='reverse')a=wrap(r.run(a,[],'copyWithin',[p.promise,1,3],ctx,{}));
else a=wrap(r.run(a,[],'fill',['Y',0,p.promise],ctx,{}));
if(variant==='reverse')a=wrap(r.run(a,[],'toReversed',[],ctx,{}));
if(fresh){p.resolve(E);await flush();}
const skipped=[];let cursor,windowFirst=0;cursor=r.iterate(a,[],ctx,{windowEnd:1,onSkip(first,end,cause,count){skipped.push([first,end,count]);if(credit){windowFirst=end;cursor.setWindow(end,end+1);}}});
const old=observe(cursor.next());
if(!fresh){p.resolve(E);await flush();}
const small=o=>({state:o.state,kind:o.value?.kind,error:o.value===E,done:o.value?.done});
await flush();console.log(JSON.stringify({variant,credit,fresh,old:small(old),skipped}));
cursor.setWindow(windowFirst,Math.max(10,windowFirst+1));await flush();console.log(JSON.stringify({afterWide:small(old),skipped}));
