import {pathToFileURL} from 'node:url';
const r=await import(pathToFileURL(process.argv[2]+'/src/index.js'));
const norm=x=> x instanceof Error ? [...(x.errors??[x])].map(e=>e.kind+':'+e.message).sort() : x;
for(const flagged of [false,true]) for(const pending of [false,true]){
 const ctx={execution:new r.Execution(),errorContext:'marker'};
 const a=new r.Chain(['A'],ctx,r.CHAIN_MODE.Unordered);
 if(flagged)r.assignPath(a,[0,'v'],'A',ctx);
 const error=r.validationError('marker',ctx,r.ERROR_KIND.OperationInputFailed);
 r.appendMissingOutput(a,error,ctx);
 const start=Promise.withResolvers(),payload=Promise.withResolvers();
 const b=new r.Chain(r.run(a,[],'toSpliced',[pending?start.promise:2,undefined,pending?payload.promise:'X'],ctx,{}),ctx,r.CHAIN_MODE.Unordered);
 const early=r.getErrors(b,[],ctx);
 start.resolve(2);payload.resolve('X');
 const earlyValue=await early;
 console.log(JSON.stringify({flagged,pending,early:norm(earlyValue),late:norm(await r.getErrors(b,[],ctx)),export:norm(await r.export(b,[],ctx))}));
}
