// Shared output conventions for the comparison tools. Keep this module
// independent of the model so mutation hooks can run before model import.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'

export function options(commands,argv=process.argv.slice(2)) {
    if (!argv.length) return argv
    const [option,...params]=argv
    const range=option==='--write' ? 0 : commands[option]
    const [min,max]=Array.isArray(range) ? range : [range,range]
    assert(params.length>=min && params.length<=max && params.every(p => p && !p.startsWith('--')),
        'Invalid arguments. Choose one of --write, '+Object.keys(commands).join(', '))
    return argv
}

export function receipt(file,report,write,compare=x => x) {
    const json=JSON.stringify(report,null,2)+'\n'
    if (write) writeFileSync(file,json)
    else assert.deepEqual(compare(JSON.parse(json)),compare(JSON.parse(readFileSync(file,'utf8'))))
    return report
}

// Group only actual discrepancies. Resolve both named cases and require
// the witness to contribute a difference of this kind on a real run.
export function discrepancies(definitions,programs,stream) {
    const table={},ids=new Set()
    if (stream && stream!=='all') assert(Object.hasOwn(definitions,stream),'unknown difference '+stream)
    function add({id,mode,route},diff) {
        const {reason:key,comparison}=diff
        assert(Object.hasOwn(definitions,key),'unclassified '+JSON.stringify([id,diff]))
        if (!table[key]) {
            const [clause,witness,control,phase,decision,contrast]=definitions[key]
            for (const name of [witness,control]) assert(programs.has(name),name)
            table[key]={clause,witness,control,phase,decision,...contrast && {contrast},ids:new Set(),counts:{},examples:{}}
        }
        const g=table[key]
        g.ids.add(id)
        ids.add(id)
        g.counts[comparison]=(g.counts[comparison] ?? 0)+1
        const seen=g.examples[comparison]
        if (!seen || seen.id!==g.witness && id===g.witness) {
            g.examples[comparison]=diff.q===undefined ? {id,...diff} :
                {id,mode,route,when:diff.when,question:diff.q,old:diff.seen,
                    target:diff.point ?? {timing:diff.q.startsWith('host.') ? 'suppressed action' : 'retired or no requested delivery'}}
        }
        if (stream==='all' || stream===key) console.log(JSON.stringify({id,mode,route,...diff}))
    }
    function finish() {
        for (const [key,g] of Object.entries(table)) {
            assert(g.ids.has(g.witness),key+' lacks its named difference '+g.witness)
            g.ids=[...g.ids].sort()
        }
        if (stream && stream!=='all') assert(table[stream],'no differences for '+stream)
        return table
    }
    return {add,finish,ids}
}
