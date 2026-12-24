const { spawnSync } = require('node:child_process')
const { writeFileSync } = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const cwd = path.resolve(process.env.SRC ?? process.cwd())
const commit = spawnSync('git', ['rev-parse','HEAD'], {cwd, encoding:'utf8'}).stdout.trim()
const target = 'd2dcfcfd4939f691432783edc0339520cf710041'
assert.equal(commit, target)
assert.equal(spawnSync('git',['diff','--quiet','HEAD','--','src','test'],{cwd}).status,0)
const hook = path.join(__dirname, 'word-facts.cjs')
const cases = [
    ['opposite-controls', ['node_modules/mocha/bin/mocha.js','--no-config','--reporter','dot','--grep','adjacent repeated references|separates a proved prefix','test/array-flat-prefix.test.js']],
    ['differential-24-seeds', ['test/fixtures/array-flat-prefix.mjs']],
    ['complete-128mb', ['--max-old-space-size=128','test/fixtures/finite-flat.mjs']],
]
const rows = []
for (const [fixture, args] of cases) for (const mode of ['baseline','lazy','eager']) {
    const result = spawnSync(process.execPath, ['--require',hook,'--unhandled-rejections=strict',...args], {
        cwd, windowsHide:true, encoding:'utf8', timeout:90000,
        env:{...process.env,CASCADA_WORD_TRIAL:mode,CASCADA_SEQUENCE_SEEDS:'24',NO_COLOR:'1'},
    })
    const stats = result.stdout?.match(/^WORD_TRIAL (.+)$/m)
    const row = { fixture, mode, args, code:result.status, stdout:result.stdout, stderr:result.stderr, error:result.error?.message,
        counts:stats && JSON.parse(stats[1]) }
    rows.push(row)
    console.log(JSON.stringify({fixture, mode, code:row.code, counts:row.counts, outcome:row.stdout?.split('WORD_TRIAL')[0]?.trim()?.slice(-170), detail:row.code !== 0 ? row.stderr?.slice(-260) : undefined}))
}
writeFileSync(path.join(__dirname, 'trials.json'), JSON.stringify({commit, node:process.version, seeds:24, rows},null,2)+'\n')
if (rows.some(r=>r.code!==0 || !r.counts)) process.exitCode=1
