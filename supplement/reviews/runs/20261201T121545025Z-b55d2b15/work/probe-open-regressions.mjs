import path from 'node:path';import {pathToFileURL} from 'node:url';
const checkout=process.argv[2],cases=[];
globalThis.describe=(_name,body)=>body();globalThis.it=(name,body)=>cases.push({name,body});
await import(pathToFileURL(path.join(checkout,'test/array-open-append.test.js')).href);
delete globalThis.describe;delete globalThis.it;
// The evidence runner owns the bounded subprocess timeout.
for(const {body} of cases)await body.call({timeout(){}});
console.log(JSON.stringify({checkout,points:{'open-append-preservation':{area:'method and cursor surface',expected:'all cases registered by pinned open-append module pass',actual:`${cases.length} pinned open-append controls passed`,pass:cases.length>0}}}));
