// Frozen test review. This is a source inventory, not an execution receipt.
// Keep it available even after the incumbent interface and registry change.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { receipt as check, options } from './reports.mjs'
import { createHash } from 'node:crypto'
import { revision, git } from '../array-cases/evidence.mjs'
import { safeguards } from '../array-cases/invariants.mjs'
import { scan } from './migrate/scan.mjs'
import { claims, programClaims, siteClaims, guardClaims } from './migrate/claims.mjs'
import { bounds, addresses, deletionRules, deletions } from './migrate/bounds.mjs'
import { migrationChecks } from '../reference/array-worlds/checks/migration.mjs'

const launch = '036764fd3bee860261230be0ca8acc9e97e231fc'
const changes = git('diff','--name-only',revision,launch,'--','test','docs/phase5-probes')
    .split('\n').filter(f => !f.startsWith('test/array-cases/'))
assert.deepEqual(changes,['test/array-proof-progress.test.js','test/safeguards/registry.mjs'])
const registry = git('show',launch+':'+changes[1])
const {SAFEGUARDS} = await import('data:text/javascript;base64,' + Buffer.from(registry).toString('base64'))
const historical = safeguards().sort((x,y) => x.n-y.n)
assert.equal(historical.length,344)
assert.equal(SAFEGUARDS.length,346)
const anchors = [121,179,288,315]
const guards = historical.map(({n,fact,producer,question,...g},i) => {
    const issued = SAFEGUARDS[i]
    const changed = anchors.includes(n)
    if (changed) assert.notDeepEqual(issued.faults,g.faults)
    assert.deepEqual(changed ? {...g,faults:issued.faults} : g,issued)
    return { n,fact,producer,question,...issued,...guardClaims({n,...g}),
        ...(changed ? {priorFaults:g.faults} : {}) }
})
for (const g of SAFEGUARDS.slice(344)) {
    const width = g.id === 'array-independent-width-thresholds'
    assert(width || g.id === 'array-overlapping-copy-failures')
    guards.push({...g, families:width ? ['widths'] : ['edit','status'],
        replacement:width ? 'width-* parked and fresh vs unresolved length' :
            'copy-pair-* vs copy-one-* (compare both against optional joint counting)'})
}
const [option,selector] = options({'--file':1,'--rows':[0,1],'--addresses':[0,1],
    '--guards':[0,1],'--observers':[0,1],'--deletions':[0,1],'--claims':[0,1]})
const index = new URL('migration.json',import.meta.url)
const {sites,scripts} = scan()
const grouped = Object.groupBy(sites,s => s.file)
const critical = addresses(sites)
const byFile = Object.groupBy(critical,s => s.file)
const removed = deletions(sites)
const deletionFiles = Object.groupBy(removed,s => s.file)
const observerCalls = sites.filter(s => s.kind==='run' && s.category==='observerWithScope')
assert(observerCalls.some(s => s.file==='test/run.test.js' && s.line===70))
assert.equal(new Set([...critical,...removed].map(s => s.file+'@'+s.offset)).size,critical.length+removed.length)
assert.equal(removed.length,96)
for (const site of removed) assert(Object.hasOwn(deletionRules,site.decision))
const programs = scripts.map(({path:file,blob}) => {
    const locations = grouped[file] || []
    const families = [...new Set([...programClaims(file),...locations.flatMap(siteClaims)])]
    return {file,blob,families,locations,addresses:byFile[file] || [],deletions:deletionFiles[file] || []}
})
const tests = programs.filter(x => /^test\/array-.*\.test\.js$/.test(x.file))
const fixtures = programs.filter(x => /^test\/fixtures\/(array-|finite-flat|flat-completion)/.test(x.file))
assert.equal(tests.length,40)
assert.equal(fixtures.length,25)
for (const {families} of [...programs,...guards]) for (const f of families) assert(Object.hasOwn(claims,f),f)
for (const [,,list] of Object.values(claims)) {
    for (const name of list.split(' ').filter(Boolean)) {
        assert(existsSync(new URL('../reference/array-worlds/checks/'+name+'.mjs',import.meta.url)),name)
    }
}
const values = xs => Object.fromEntries([...new Set(xs)].sort().map(k => [k,xs.filter(x => k === x).length]))
const digest = data => createHash('sha256').update(JSON.stringify(data)).digest('hex')
const receipt = {
    revision,launch,files:scripts.length,sites:sites.length,occurrences:values(sites.map(s => s.kind)),
    literalsAndExpressions:values(sites.filter(s => s.kind === 'run').map(s => s.category)),
    arrayFiles:tests.length, arrayDeclarations:tests.flatMap(t => t.locations).filter(s => s.kind === 'test').length,
    arrayFixtures:fixtures.length,addresses:critical.length,decisions:values(critical.map(s => s.decision)),
    deletions:removed.length,deletionPaths:values(removed.map(s => s.category)),
    deletionDecisions:values(removed.map(s => s.decision)),
    groups:values(programs.flatMap(p => p.families)),
    historical:historical.length,refinedAt68cecf0:anchors,added:guards.length-historical.length,
    guardGroups:values(guards.flatMap(g => g.families)),
    programDigest:digest(programs),guardDigest:digest(guards),ruleDigest:digest({claims,bounds,deletionRules}),
    examples:migrationChecks()
}

check(index,receipt,option==='--write')
if (!option || option === '--write') console.log(receipt)
else {
    const [mode,filter] = option === '--file' ? ['--rows',selector] : [option,selector]
    const rows = {'--rows':programs,'--addresses':critical,'--guards':guards,'--observers':observerCalls,
        '--deletions':removed.map(s => ({...s,rule:deletionRules[s.decision]})),
        '--claims':Object.entries(claims).map(([id,[clause,decision,checks,phases='4,5,6']]) =>
            ({ id,clause,decision,checks,phases }))}[mode]
    assert(rows,'Use --file, --rows, --addresses, --deletions, --observers, --guards or --claims')
    const selected = rows.filter(r => !filter || (r.file ?? r.id).includes(filter))
    assert(selected.length,'Unknown selection')
    for (const r of selected) console.log(JSON.stringify(r))
}
