import path from 'node:path';import{pathToFileURL}from'node:url';
const checkout=process.argv[2],points={};
for(const [file,id,area,expected,filter]of [
 ['array-partial-captures.test.js','partial-capture-controls','progress',36],
 ['array-flat-stream.test.js','flat-depth-discovery-controls','method and cursor surface',undefined],
 ['array-range-preparation.test.js','range-handoff-controls','ownership',3,name=>name.startsWith('keeps the captured fill payload')||name.startsWith('preserves a Complete interval result')||name.startsWith('keeps an issued pull')]
]){
 const cases=[];globalThis.describe=(_name,body)=>body();globalThis.it=(name,body)=>{if(!filter||filter(name))cases.push({name,body})};
 await import(pathToFileURL(path.join(checkout,'test',file)).href);delete globalThis.describe;delete globalThis.it;
 for(const {body}of cases)await body.call({timeout(){}});
 points[id]={area,expected:expected?`${expected} selected pinned controls pass`:'all registered pinned flat controls pass',actual:`${cases.length} selected pinned controls pass`,pass:expected?cases.length===expected:cases.length>0};
}console.log(JSON.stringify({checkout,points}));

