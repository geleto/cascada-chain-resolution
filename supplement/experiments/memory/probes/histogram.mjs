import { getHeapSnapshot } from 'node:v8'
import { Session } from 'node:inspector'
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export async function histogram(bundle,name,n,mode,schedule) {
    const scripts = new Map(), session = new Session()
    session.connect()
    session.on('Debugger.scriptParsed', ({params}) => {
        if (params.url.includes('/'+bundle+'/src/')) scripts.set(Number(params.scriptId), params.url.split('/').at(-1))
    })
    await new Promise((resolve,reject) => session.post('Debugger.enable',{},err=>err?reject(err):resolve()))
    session.disconnect()
    const chunks=[]
    for await (const chunk of getHeapSnapshot()) chunks.push(chunk)
    const {snapshot:{meta},nodes,strings,locations}=JSON.parse(Buffer.concat(chunks))
    const fields=meta.node_fields, width=fields.length
    const ti=fields.indexOf('type'), ni=fields.indexOf('name'), si=fields.indexOf('self_size')
    const types=meta.node_types[ti], entries=new Map(), closures=new Map(), locs=new Map()
    const l=meta.location_fields
    for(let i=0;i<locations.length;i+=l.length){
        const file=scripts.get(locations[i+l.indexOf('script_id')])
        if(file)locs.set(locations[i+l.indexOf('object_index')],file+'@'+(1+locations[i+l.indexOf('line')]))
    }
    function bump(map,key,bytes){let val=map.get(key);if(!val)map.set(key,val={count:0,bytes:0});val.count++;val.bytes+=bytes}
    for(let i=0;i<nodes.length;i+=width){
        const type=types[nodes[i+ti]], label=strings[nodes[i+ni]], bytes=nodes[i+si]
        const key=type==='object'||type==='hidden'?type+' '+label:type
        bump(entries,key,bytes)
        if(type==='closure')bump(closures,locs.get(i)??'other '+label,bytes)
    }
    const toObj=map=>Object.fromEntries([...map].sort((a,b)=>b[1].bytes-a[1].bytes))
    const path=fileURLToPath(new URL('../results/heap-'+[bundle,name,n,mode,schedule].join('-')+'.json',import.meta.url))
    writeFileSync(path,JSON.stringify({classes:toObj(entries),closureSites:toObj(closures)},null,2))
}
