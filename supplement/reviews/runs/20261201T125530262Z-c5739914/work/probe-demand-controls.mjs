import path from 'node:path';import {pathToFileURL} from 'node:url';
const checkout=process.argv[2],cases=[];
globalThis.describe=(_name,body)=>body();globalThis.it=(name,body)=>cases.push({name,body});
await import(pathToFileURL(path.join(checkout,'test/array-argument-demand.test.js')).href);
delete globalThis.describe;delete globalThis.it;
for(const {body} of cases)await body.call({timeout(){}});
console.log(JSON.stringify({checkout,points:{'pinned-demand-controls':{area:'progress',expected:'all registered pinned argument-demand controls pass',actual:`${cases.length} controls passed`,pass:cases.length>0}}}));
