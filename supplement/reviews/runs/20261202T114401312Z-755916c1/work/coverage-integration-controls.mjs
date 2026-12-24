import path from 'node:path';
import {pathToFileURL} from 'node:url';
const checkout=process.argv[2], cases=[];
globalThis.describe=(_name,body)=>body();
globalThis.it=(name,body)=>cases.push({name,body});
await import(pathToFileURL(path.join(checkout,'test/array-iteration.test.js')).href);
delete globalThis.describe; delete globalThis.it;
const groups=[
  ['private-failure-host-effects', 'ordering and repair', 'keeps the private failure distinct from the outside captures in ', 54],
  ['producer-footprint-handoff', 'ordering and repair', "keeps the splice producer's failure footprint after handoff in ", 54],
  ['external-registration-at-transfer', 'ownership', 'transfers inert external data with registration ', 6],
];
const points={};
for(const [key,area,prefix,count] of groups){
  const selected=cases.filter(item=>item.name.startsWith(prefix));
  for(const {body} of selected) await body.call({timeout(){}});
  points[key]={area,expected:`${count} pinned integration cases pass`,actual:`${selected.length} pinned integration cases pass`,pass:selected.length===count};
}
console.log(JSON.stringify({checkout,points}));
