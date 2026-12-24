import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {execFileSync} from 'node:child_process'

const checkout = path.resolve(process.argv[2])
const tests = []
globalThis.describe = (_name, body) => body()
globalThis.it = (name, body) => tests.push({name, body})
await import(pathToFileURL(path.join(checkout, 'test/array-capacity-layout.test.js')))
delete globalThis.describe
delete globalThis.it
const failures = []
for (const {name, body} of tests) {
    try {
        await body.call({timeout() {}})
    } catch (error) {
        if (error.code !== 'ERR_ASSERTION') throw error
        failures.push({name, message: error.message.slice(0, 220)})
    }
}
const seeds = 8
const flat = JSON.parse(execFileSync(process.execPath,
    ['--unhandled-rejections=strict', path.join(checkout, 'test/fixtures/array-flat-prefix.mjs')],
    {encoding: 'utf8', cwd: checkout, timeout: 95000, env: {...process.env, CASCADA_SEQUENCE_SEEDS: String(seeds)}}))
console.log(JSON.stringify({checkout, points: {
    'sibling-capacity-contracts': {
        area: 'ordering and repair',
        expected: 'The pinned capacity-layout tests preserve Complete scope, selected causes, repair, bounds and counted virtual slots across handoff.',
        actual: JSON.stringify({tests: tests.length, failures}),
        pass: tests.length >= 30 && !failures.length
    },
    'finite-flat-prefix-and-final-graph': {
        area: 'representation and identity',
        expected: 'Native-equivalent prefixes at every release and a graph-equivalent final value for seeds 1 through 8, depths 3, 5 and 8, two modes and two delivery types.',
        actual: JSON.stringify(flat),
        pass: flat.programs === seeds * 12 && flat.finals === flat.programs && flat.prefixes >= flat.programs
    }
}}))
