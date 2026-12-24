import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
const checkout=process.argv[2], from=rel=>pathToFileURL(path.join(checkout,rel)).href;
const r=await import(from('src/index.js'));
const tick=()=>new Promise(setImmediate), points={};
function record(id,area,expected,actual){points[id]={area,expected:JSON.stringify(expected),actual:JSON.stringify(actual),pass:isDeepStrictEqual(expected,actual)}}
const records=[];
for(const mode of [r.CHAIN_MODE.Sequential,r.CHAIN_MODE.Unordered])for(const present of [false,true]) {
 const ctx={execution:new r.Execution(),errorContext:'write rule deletion trial'},wrap=v=>new r.Chain(v,ctx,mode);
 const call=(a,m,args=[],facts={})=>r.run(a,[],m,args,ctx,facts);
 const tail=Promise.withResolvers(),start=Promise.withResolvers();
 const optional=call(wrap(['T']),'slice',[0,tail.promise]);
 const a=wrap(call(wrap(present?[undefined,undefined,'C']:[,,'C']),'concat',[optional]));
 const before=wrap(r.lookupPath(a,[],ctx));
 const result=call(a,'copyWithin',[0,start.promise,2],{mutationScopeDepth:0});
 const after=wrap(r.lookupPath(a,[],ctx));
 const equality=call(wrap([r.lookupPath(before,[],ctx)]),'includes',[r.lookupPath(after,[],ctx)]);
 start.resolve(1);await tick();tail.resolve(0);await result;
 const output=await r.export(after,[],ctx),old=await r.export(before,[],ctx);
 records.push({mode,present,equal:await equality,length:output.length,presence:[0 in output,1 in output],values:[output[0],output[1],output[2]],oldPreserved:isDeepStrictEqual(old,output)});
}
record('clean-holes-preserve-identity','representation and identity',[true,true],records.filter(x=>!x.present).map(x=>x.equal));
record('present-undefined-writes','representation and identity',[false,false],records.filter(x=>x.present).map(x=>x.equal));
record('values-presence-and-old-holder','ownership',true,records.every(x=>x.length===3&&x.presence.every(p=>p===x.present)&&x.values[2]==='C'&&x.oldPreserved));
console.log(JSON.stringify({checkout,points,records}));
