// Run from the repository root. Keep the two kernels and the reference
// interpreter in different processes. Verification never records answers.
import assert from 'node:assert/strict'
import { spawnSync, execFileSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { readEvidence, revision } from '../array-cases/evidence.mjs'
import { scan, snapshot } from '../fixtures/array-dependencies.mjs'
import baseline from '../fixtures/array-imports-4699554.json' with { type: 'json' }

const root=fileURLToPath(new URL('../../',import.meta.url))
const model='test/reference/array-worlds/'
const cases='test/array-cases/run.mjs'
const harness='test/array-worlds/'
let jobs=0
function run(path,args=[],{cwd=root,flags=[],status=0,capture=false,timeout}={}) {
    console.log('\n'+[path,...args].join(' '))
    const child=spawnSync(process.execPath,['--unhandled-rejections=strict',...flags,path,...args],
        {cwd,windowsHide:true,encoding:'utf8',timeout,maxBuffer:24<<20,stdio:capture ? ['ignore','pipe','inherit'] : 'inherit'})
    if (child.error) throw child.error
    if (child.status!==status && capture) console.error(child.stdout)
    assert.equal(child.status,status,path+' '+args.join(' ')+' '+(child.signal ?? ''))
    jobs++
    return child.stdout
}
function pure() {
    // The single-edit native tagged-insertion control precedes all lists.
    run(model+'checks/tags.mjs')
    run(model+'benchmark.mjs')
    run('node_modules/mocha/bin/mocha.js',['test/array-dependencies.test.js','test/array-worlds.test.js'])
    for (const f of readdirSync(resolve(root,model+'checks')).sort()) {
        if (!f.endsWith('.mjs') || ['helpers.mjs','tags.mjs'].includes(f)) continue
        const limits = f==='huge.mjs' ? {flags:['--max-old-space-size=96'],timeout:30000} : {}
        run(model+'checks/'+f,[],limits)
    }
    run(model+'checks/grammar.mjs',['--words'])
    run(harness+'mutations.mjs')
}
function evidence() {
    run(cases,['--check'],{capture:true})
    // phases verifies the future, isolated, relations and ordinary reports
    // in the same pass. Check the extra physical and historic probes too.
    for (const script of ['codex','boundary','auxiliary','migration','phases']) run(harness+script+'.mjs')
}
function incumbent(cwd) {
    const git=args => execFileSync('git',['-c','safe.directory='+cwd.replaceAll('\\','/'),...args],
        {cwd,encoding:'utf8',windowsHide:true}).trim()
    assert.equal(git(['rev-parse','HEAD']),revision)
    git(['diff','--exit-code','HEAD','--','src','package.json','test'])
    assert.deepEqual(snapshot(scan(pathToFileURL(resolve(cwd,'src')+sep))),baseline)
    const live=(mode,flags=[]) => JSON.parse(run(cases,[mode],{cwd,flags,capture:true}))
    console.log('Incumbent',cwd,revision)
    live('--check')
    const {observedDifferences}=live('--diff')
    assert.deepEqual(observedDifferences,[])
    console.log({observedDifferences})
    for (const [mode,file] of [['--host','boundaries.json'],['--physical','physical.json'],['--release','release.jsonl']]) {
        const measured=live(mode,mode==='--release' ? ['--expose-gc'] : [])
        assert.deepEqual(measured,readEvidence(file),file)
        console.log('Matched',file)
    }
    run(cases,['--experiments'],{cwd})
    run('node_modules/mocha/bin/mocha.js',['test/array-membership-history.test.js'],{cwd})
    run(harness+'ready.mjs',[cwd,'10000'])
    for (const depth of [10,1000]) for (const suite of ['controls','direct']) {
        const direct=suite==='direct'
        const text=run('test/fixtures/array-fill-release.mjs',[suite,cwd],{
            flags:['--expose-gc','--stack-trace-limit='+depth],status:direct ? 2 : 0,capture:true
        })
        const result=JSON.parse(text)
        assert.deepEqual(result,{cases:direct ? 3 : 34,retained:direct ?
            ['Complete/ready/conversion','Complete/sync/conversion'] : []})
        console.log(direct ? 'KNOWN INCUMBENT FAILURE' : 'Passing controls',depth,result)
    }
    run(harness+'work/run.mjs',[cwd])
}

const args=process.argv.slice(2)
const select=args[0]?.startsWith('--') ? args.shift() : 'all'
assert(['all','--model','--evidence','--incumbent'].includes(select),'Unknown suite '+select)
const live=select==='all' || select==='--incumbent'
assert(args.length<=(live ? 1 : 0))
if (select==='--incumbent') assert(args.length,'Supply the detached incumbent checkout')
if (select==='all' || select==='--model') pure()
if (select==='all' || select==='--evidence') evidence()
if (live && args.length) incumbent(resolve(args[0]))
else if (select==='all') console.log('Recorded evidence only. Live comparison needs the frozen checkout.')
console.log({jobs,select,incumbent:live && Boolean(args.length)})
