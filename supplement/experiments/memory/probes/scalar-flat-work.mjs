import {registerHooks} from 'node:module'
import assert from 'node:assert/strict'
const [rev,limit='1000000']=process.argv.slice(2)
const max=Number(limit)
let visits=0
globalThis.studyScalarVisit=()=>{if(++visits>max)throw new Error('Scalar layout exceeded '+max+' node visits')}
registerHooks({load(url,context,next){
    const mod=next(url,context)
    if(!url.endsWith('/src/array-layout.js'))return mod
    const source=String(mod.source),anchor='if (!node.payloads || !node.fixedPresence) return node'
    assert.equal(source.split(anchor).length,2)
    return {...mod,source:source.replace(anchor,"globalThis.studyScalarVisit()\n    "+anchor)}
}})
try {await import(new URL('../'+rev+'/test/fixtures/array-flat-work.mjs',import.meta.url))}
finally {console.log(JSON.stringify({rev,visits}))}
