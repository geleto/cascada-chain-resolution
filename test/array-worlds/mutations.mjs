// An expression replacement is confined to one fresh child. The probes know
// only the public reference model. A wrong answer must match the predicted
// change, pass its control, and actually execute the changed expression.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'
import { normalizeModuleURL } from '../module-url.js'
import { receipt, options } from './reports.mjs'

const changes = {
    'gap-tie':['tokens','cut.after : t.gap < cut.i','!cut.after : t.gap < cut.i', "!cut.after"],
    'zero-tie':['tokens','if (k > n) return end(n)','if (k > n) return n===0 ? front : end(n)', "front"],
    'lost-empty':['tokens','places(tokens)\n    let next','places(cells.length ? tokens : [])\n    let next', "[]"],
    'contract-resize':['tokens','tokens.filter(t => t.gap < length)','tokens.map(t => ({...t,gap:Math.min(t.gap,length)}))'],
    'suppress-resize':['points',"length === n && name !== 'resize'","length === n"],
    'compression':['selection','i + inserted.length','i'],
    'transfer-failure':['selection',"possibleImages(a, table, 'outside', true)",'[]'],
    'lost-local':['tokens','...t, gap }))))','...t, causes:t.causes.slice(0,1), gap }))))', "t.causes.slice(0,1)"],
    'sort-end':['tokens','n + 1 }, (_, gap)','n }, (_, gap)', "n"],
    'filtered-gap':['selection',"possibleImages(a, table, 'inside', length === 0)","length ? possibleImages(a, table, 'inside', false) : []", "[]"],
    'duplicate-splice':['selection','sample.outside.map','[...sample.outside,...sample.inside].map', "sample.inside"],
    'lost-marker':['selection',"label('mark', j), true","label('mark', j), false", "false"],
    'duplicate-survivor':['selection','omitted ? a.cells : sample.keep','omitted ? [...a.cells,a.cells[0]] : sample.keep', "a.cells[0]"],
    'stored-role':['data','cell(report(tokens.flatMap(t => t.causes),site,tag),tag)','marker(report(tokens.flatMap(t => t.causes),site,tag),tag)'],
    'repair-prepend':['data','[...cells, item]','[item, ...cells]'],
    'per-token-count':['traversal','Number(!!(a.tokens.length || a.rejects.length))','a.tokens.length || Number(!!a.rejects.length)'],
    'first-cause-only':['traversal','...a.tokens.flatMap(t => t.causes), ...a.rejects','...a.tokens[0].causes, ...a.rejects','a.tokens[0].causes'],
    'overwrite-cause':['data','...members(status ? c.data.baseline : c.data, site.source)','...[]', "[]"],
    'lost-policy':['data','policy: a.policy, tokens','policy: "ordered", tokens', "\"ordered\""],
    'gate-payload':['traversal','return report([...a.cells.map(c => c.loss),','return report([...a.cells.map(c => c.loss || c.data),', "c.data"],
    'skip-hole':['traversal','items.push(indexed(c, i, n))','(c.present || false) && items.push(indexed(c, i, n))','false'],
    'presence':['traversal','present: c.present,','present: visible(c) !== undefined,', "visible(c) !== undefined"],
    'early-exit':['traversal','item.loop.index0 === breakAt','false'],
    'arrival-order':['traversal','for (const item of items) {','for (const item of items.toReversed()) {', "items.toReversed()"],
    'jump':['traversal','row.items.slice(0, first)','[]'],
    'widen':['traversal','!row.used.has(o) && o.loop.index0 < this.end','o.loop.index0 < this.end'],
    'serialize':['traversal',"this.rows.every(row => row.policy === 'prefix')","this.rows.every(row => row.policy !== 'ordered')"],
    'first-view':['traversal','policy: a.policy, ...traversal(a)','policy: arrays[0].policy, ...traversal(a)', "arrays[0].policy"],
    'offer-rank':['traversal','if (this.prefix) {','if (this.prefix || this.end===1) {', "this.end===1"],
    'terminal-role':['traversal','firstGap(a) : undefined','firstGap(a) : a.length','a.length'],
    'require-gap':['traversal','structuralError: !item.cell','structuralError: item.source.errorPosition !== undefined','item.source.errorPosition !== undefined'],
    'gap-rank':['traversal','synthetic(n, position, () => report([','synthetic(n, a.length, () => report([','a.length'],
    'earlier-write':['traversal','position.get(item.tag) ?? item.tag','item.tag'],
    'original-slots-only':['traversal','indexedOffers(remaining, lists)','[]'],
    'count-as-occurrence':['traversal','position.get(item.tag) ?? item.tag','item.source.index0'],
    'observation-path':['paths','const mutating = ack || fixing || bang','const mutating = true', "true"],
    'lost-suffix':['expand','args.forEach((v, i)','args.slice(0,1).forEach((v, i)', '1'],
    'invent-position':['expand','gap: cells.length','gap: 0', "0"],
    'flat-veto':['expand','!a.cells.some(sensitive)','false'],
    'flat-hole':['expand','if (!c.present) return\n            const key','if (false) return\n            const key', "false"],
    'suppress-gap':['expand','walk(v.cells, v.tokens,','walk(v.cells, [],', "[]"],
    'early-host':['data','if (result) return { actions: [], result }','if (false) return { actions: [], result }', "false"],
    'restored-slot':['points','damage([key], [c], tag, false, site)','c'],
    'lost-rejection':['points','rejects.push(report(errors))','void 0','0'],
    'poison-on-name':['points','if (nonIndex)','if (false)','false'],
    'drop-failed-name':['points','key.domain === ANY || key.domain === STRING','false'],
    'ignore-read-only-delete':['points',"name === 'delete' && (args[0] === 'length' || methods.includes(args[0]))","false","false"],
    'insert-on-miss':['points','const cells = a.cells.map((c, i) => {','const cells = (!hit && !failed(key) ? [...a.cells,cell(args[1],label("growth"))] : a.cells).map((c, i) => {', "cell(args[1],label(\"growth\"))"],
    'assignment-gate':['points','{ cells, rejects }, writes','{ cells, rejects, status:rejects[0] }, writes', "rejects[0]"],
    'ignore-hole':['points','a.cells.every(c => !c.present)','a.cells.every(c => !c.present || c.data === undefined)','c.data === undefined'],
    'ignore-veto':['selection','if (errors.some(e => e.skip))','if (errors.length>0 && errors.every(e => e.skip))', "errors.every(e => e.skip)"],
    'any-permission':['uses','uses.every(use => use.skip)','uses.some(use => use.skip)'],
    'first-permission':['uses','uses.every(use => use.skip)','uses[0].skip'],
    'by-leaf':['uses','uses.every(use => use.skip)','uses.filter((x,i) => uses.findIndex(y => x.error===y.error)===i).every(x=>x.skip)', "uses.filter((x,i) => uses.findIndex(y => x.error===y.error)===i)"],
    'lost-use':['uses','new Failure(failure.error, domain, skip, failure.origins)','new Failure(failure.error, domain, false, failure.origins)'],
    'first-child':['data','combine([...parts, gaps], STRING, site)','combine([...parts, gaps].filter(failed).slice(0,1), STRING, site)', "[...parts, gaps].filter(failed).slice(0,1)"],
    'tag-agreement':['uses','a.skip === b.skip && a.error === b.error','a.error === b.error'],
    'healthy-only':['uses','a.domain === b.domain','false'],
    'wrong-origin':['uses','sameOrigin(a.origins, b.origins)','true'],
    'uncertain-scalar':['uses','values.every(scalar)','(types.length===1 || false) && values.every(scalar)','false'],
    'all-scalar':['uses','[NUMBER, STRING, BOOLEAN].includes(typeOf(value))','[NUMBER, STRING, BOOLEAN].includes(typeOf(value)) || value?.skip','value?.skip'],
    'drop-ordinary':['expand','failed(value) && !scalar(value)','failed(value) && (!scalar(value) || !value.skip)', "!value.skip"],
    'compatible':['uses','x !== ANY && y !== ANY && x !== y','x !== ANY && y !== ANY && (x !== y || failed(a))', "failed(a)"],
    'premature-default':['uses','args[0].literal === true','true'],
    'total-operator':['uses','Number.isNaN(result)','false'],
    'host-blocker':['paths','if (failure) return fail(value,i,report([failure]))','if (failure) return value', "value"],
    'whole-veto':['index','rejects: [...a.rejects, report([result])]','rejects:[...a.rejects, report([result])],status:(result)', "(result)"],
    'noop-write':['index','writes.length ? version(a, patch) : a','version(a,patch)'],
    'suppress-splice':['selection',"['length',\n            ...sample.selected.map","[...(sample.selected.length || items.length ? ['length'] : []),\n            ...sample.selected.map", "sample.selected.length || items.length ? ['length'] : []"],
    'false-copy':['index','outcome(a, result, [], true)','outcome(a, a, [], true)'],
    'partial-insertion':['selection','if (errors.some(e => e.skip))','if (errors.some(e => e.skip) && !items.length)', "!items.length"],
    'swapped-search':['tokens',"if (name === 'includes' || name === 'indexOf') return [a, end(n)]","if (name === 'includes' || name === 'indexOf') return [{...a,after:false}, end(n)]", "false"],
    'discharged-needle':['scalars','if (a.tokens.length) return ctx.answer(asUse(start, resultDomain))','if (a.tokens.length) return ctx.answer(combine([start,needle], resultDomain))', "needle"],
    'overflow-eager':['uses','scalar:values.every(scalar)','scalar:!producerCanFail && values.every(scalar)', "!producerCanFail"],
    'wait-for-count':['proofs','widths.every(w => w > this.limit)','widths.every(w => w > this.limit) && this.rows.length===1','this.rows.length===1'],
    'drop-prior-veto':['index','rejects: [...a.rejects, report([result])]',
        "rejects: [...(name === 'splice' && a.rejects.length ? [] : a.rejects), report([result])]",'[]'],
    'resurrect-repaired':['selection','a.tokens.map((t, old) => ({ ...t, old }))',
        `a.tokens.concat(name !== 'slice' ? [] : a.cells.flatMap((c,i) =>
            c.source.includes(':store.') ? [{id:c.source,gap:i,causes:[c.data]}] : []))
            .map((t, old) => ({ ...t, old }))`, '{id:c.source,gap:i,causes:[c.data]}']
}

// Each replacement is an expression or names the unique subexpression
// to count. The comma operator stays inside any short-circuit or callback.
function inject([module,from,to,expression=to]) {
    const url=new URL('../reference/array-worlds/'+module+'.mjs',import.meta.url)
    const target=normalizeModuleURL(url)
    const source=readFileSync(url,'utf8').replaceAll('\r\n','\n')
    assert.notEqual(from,to,'empty change')
    assert.equal(source.split(from).length,2,'not a unique rule in '+module+': '+from)
    assert.equal(to.split(expression).length,2,'not a unique expression in '+to+': '+expression)
    const counted=to.replace(expression,'(globalThis.__fired(),'+expression+')')
    const mutated=source.replace(from,counted)
    let hits=0,loads=0
    globalThis.__fired=() => ++hits
    registerHooks({load(request,context,next) {
        if (normalizeModuleURL(request)!==target) return next(request,context)
        loads++
        return {format:'module',source:mutated,shortCircuit:true}
    }})
    return () => {
        assert.equal(loads,1)
        return hits
    }
}
// These suites also run unaltered in the parent. A syntax error, an
// unrelated assertion, or a zero-hit test cannot satisfy a named check.
const regressions = {
    'resurrect-repaired':['gaps','repair consumes its gap'],
    'drop-prior-veto':['gaps','veto preserves earlier rejections'],
    'lost-marker':['gaps','marked deletion obstructs Complete'],
    'stored-role':['gaps','stored Error is an ordinary member'],
    'lost-policy':['views','flat preserves Complete admission'],
    'skip-hole':['views','each indexed position consumes one iteration'],
    'terminal-role':['views','only structural evidence has a position'],
    'require-gap':['views','a report needs no source position'],
    'poison-on-name':['typing','a disclosed non-index preserves every cell'],
    'drop-failed-name':['paths','failed name can address a read-only property'],
    'ignore-read-only-delete':['paths','read-only names report even on an empty Array'],
    'suppress-resize':['assignment','equal resize clears a zero-length rejection'],
    'offer-rank':['credit','credit restricts every possible rank'],
    'widen':['credit','wider credit excludes issued positions'],
    'original-slots-only':['credit','bind the unissued slots after moving survivors'],
    'count-as-occurrence':['credit','credit restricts every possible rank'],
    'lost-rejection':['assignment','report depends on a possible miss'],
    'ignore-veto':['veto','one skippable control vetoes the entire operation'],
    'partial-insertion':['veto','one skippable control vetoes the entire operation'],
    'any-permission':['typing','mixed uses cannot authorize skipping'],
    'tag-agreement':['typing','different permissions prevent agreement'],
    'wrong-origin':['typing','shared reports preserve distinct origins'],
    'healthy-only':['typing','equivalent repeated failures agree'],
    'flat-hole':['expansion','flat excludes masked holes'],
    'wait-for-count':['producers','local capacity proof precedes dependency settlement']
}
async function regression(name) {
    const suite=await import('../reference/array-worlds/checks/'+name+'.mjs')
    const run=suite[name.replace(/s$/,'')+'Checks']
    assert.equal(typeof run,'function',name)
    return run
}
async function runOne(id) {
    const fired=inject(changes[id])
    const { probes }=await import('../reference/array-worlds/checks/power.mjs')
    const [read,expected,opposite,wrong]=probes[id]
    const before=fired()
    const value=read(true)
    const hits=fired()-before
    assert(hits>0,'unreached '+id)
    assert.throws(() => assert.deepEqual(value,expected),{code:'ERR_ASSERTION'})
    assert.deepEqual(value,wrong,'wrong reason '+id)
    assert.deepEqual(read(false),opposite,'opposing control '+id)
    const receipt={id,expected,altered:value,opposite,hits}
    if (regressions[id]) {
        const [suite,checkpoint]=regressions[id]
        const check=await regression(suite)
        const start=fired()
        assert.throws(check,error => error.code==='ERR_ASSERTION' && error.message.startsWith(checkpoint))
        const count=fired()-start
        assert(count>0,'unreached in '+suite+': '+id)
        receipt.regression={suite,checkpoint,hits:count}
    }
    return receipt
}
const [arg,mutant]=options({'--one':1})
if (arg==='--one') {
    assert(Object.hasOwn(changes,mutant),'unknown mutation '+mutant)
    console.log(JSON.stringify(await runOne(mutant)))
}
else {
    const { probes }=await import('../reference/array-worlds/checks/power.mjs')
    assert.deepEqual(Object.keys(probes).sort(),Object.keys(changes).sort())
    const suites=new Set()
    for (const [id,[name]] of Object.entries(regressions)) {
        assert(changes[id],id)
        suites.add(name)
    }
    for (const name of suites) (await regression(name))()
    const results=[]
    for (const [id,[read,expected,opposite]] of Object.entries(probes)) {
        assert.deepEqual(read(true),expected,'unmodified '+id)
        assert.deepEqual(read(false),opposite,'control '+id)
        const child=spawnSync(process.execPath,['--unhandled-rejections=strict',fileURLToPath(import.meta.url),'--one',id],
            {encoding:'utf8',windowsHide:true})
        if (child.error) throw child.error
        if (child.status!==0) console.error(id,child.stderr)
        else results.push(JSON.parse(child.stdout))
    }
    assert.equal(results.length,Object.keys(changes).length)
    // Record exact hits for the measured run. Re-execution must still
    // reach both witnesses and reproduce the same wrong answer and control.
    const reached=rows => rows.map(({hits,regression,...r}) => {
        assert(hits>0,r.id)
        if (!regression) return r
        assert(regression.hits>0,r.id+' regression')
        return {...r,regression:{suite:regression.suite,checkpoint:regression.checkpoint}}
    })
    receipt(new URL('power.json',import.meta.url),results,arg==='--write',reached)
    const independent=results.filter(row => row.regression).length
    assert(independent>=10,'Prompt 1 power check')
    console.log({mutants:results.length,independent})
}
