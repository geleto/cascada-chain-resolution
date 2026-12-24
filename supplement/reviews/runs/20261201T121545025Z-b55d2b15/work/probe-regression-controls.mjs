import path from 'node:path';import {pathToFileURL} from 'node:url';
const checkout=process.argv[2],cases=[];
// This one pinned test module uses only describe/it and Node assertions.
// Collect its cases without importing a second checkout's runtime or helpers.
globalThis.describe=(_name,body)=>body();globalThis.it=(name,body)=>cases.push({name,body});
await import(pathToFileURL(path.join(checkout,'test/array-partial-captures.test.js')).href);
delete globalThis.describe;delete globalThis.it;
for(const {body} of cases)await body();
console.log(JSON.stringify({checkout,points:{'published-capture-controls':{area:'progress',expected:'23 pinned partial capture controls pass',actual:`${cases.length} pinned partial capture controls pass`,pass:cases.length===23}}}));
