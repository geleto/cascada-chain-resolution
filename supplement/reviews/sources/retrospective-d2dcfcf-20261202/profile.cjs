const {spawnSync} = require('node:child_process')
const {readFileSync,writeFileSync} = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const cwd = path.resolve(process.env.SRC ?? process.cwd())
const commit = spawnSync('git',['rev-parse','HEAD'],{cwd,encoding:'utf8'}).stdout.trim()
assert.equal(commit,'d2dcfcfd4939f691432783edc0339520cf710041')
assert.equal(spawnSync('git',['diff','--quiet','HEAD','--','src','test'],{cwd}).status,0)
const profiles = []
for (const mode of ['baseline','eager']) {
    const output = path.join(__dirname,'profile-' + mode + '.json')
    const args = ['--require',path.join(__dirname,'word-facts.cjs'),'--unhandled-rejections=strict','test/fixtures/array-flat-prefix.mjs']
    const result = spawnSync(process.execPath,args,{cwd,encoding:'utf8',timeout:90000,windowsHide:true,
        env:{...process.env,CASCADA_WORD_TRIAL:mode,CASCADA_WORD_PROFILE:output,CASCADA_SEQUENCE_SEEDS:'8'}})
    assert.equal(result.status,0, result.stderr)
    profiles.push(JSON.parse(readFileSync(output,'utf8')))
}
const [base,eager]=profiles
assert.equal(base.length,eager.length)
let more=0, fewer=0, equal=0, largestExtra, largestSaving
for(let i=0; i<base.length; i++) {
    const [predicate,length,value,before]=base[i], after=eager[i][3]
    assert.deepEqual(base[i].slice(0,3),eager[i].slice(0,3))
    const difference=after-before
    if(difference>0) more++
    else if(difference<0) fewer++
    else equal++
    const entry={ordinal:i,predicate,length,value,before,after,difference}
    if(!largestExtra || difference>largestExtra.difference) largestExtra=entry
    if(!largestSaving || difference<largestSaving.difference) largestSaving=entry
}
const report={commit,fixture:'test/fixtures/array-flat-prefix.mjs',seeds:8,programs:96,requests:base.length,more,fewer,equal,largestExtra,largestSaving}
writeFileSync(path.join(__dirname,'profile-summary.json'),JSON.stringify(report,null,2)+'\n')
console.log(JSON.stringify(report))
