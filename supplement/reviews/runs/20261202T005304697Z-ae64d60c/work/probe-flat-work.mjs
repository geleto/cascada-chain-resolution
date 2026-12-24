import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual as eq } from 'node:util';
const checkout = path.resolve(process.argv[2]);
const from = file => pathToFileURL(path.join(checkout, file)).href;
const measured = process.argv[3] !== 'plain';
globalThis.__flatReviewWork = {};
const hit = key => `globalThis.__flatReviewWork.${key}=(globalThis.__flatReviewWork.${key}??0)+1;`;
const { instrumentRuntime } = await import(from('test/runtime-transform.js'));
const edits = [
    ['array-flat-stream.js', [
        ['function readRecord(record, budget) {', `function readRecord(record, budget) {${hit('readRecord')}`],
        ['function select(p, budget, spent, ancestry) {', `function select(p, budget, spent, ancestry) {${hit('select')}`],
        ['function map(node, select, memo = new Map()) {', `function map(node, select, memo = new Map()) {${hit('flatMap')}`],
    ]],
    ['ownership.js', [
        ['acquire = value => {', `acquire = value => {${hit('leaseAcquire')}`],
        ['(this.#values ??= new Set()).add(value)', `{${hit('leaseAcquired')}(this.#values ??= new Set()).add(value)}`],
        ['release = () => {', `release = () => {${hit('leaseRelease')}`],
        ['for (const value of this.#values) metadata.decrementReadLease(value, operationContext)',
            `for (const value of this.#values) {${hit('leaseDropped')}metadata.decrementReadLease(value, operationContext)}`],
    ]],
    ['array-sequence-layout.js', [
        ['export function retainOperands(root, ctx, parent) {', `export function retainOperands(root, ctx, parent) {${hit('operands')}`],
        ['if (root) { updateOperands(root, ctx, false, parent); root = parent = undefined }',
            `if (root) {${hit('operandRelease')}updateOperands(root, ctx, false, parent); root = parent = undefined }`],
    ]],
    ['array-width.js', [
        ['function notifyReader(reader, active) {', `function notifyReader(reader, active) {${hit('widthAttempt')}`],
        ['    reader.low = low\n    reader.high = high', `    ${hit('widthEffective')}reader.low = low\n    reader.high = high`],
    ]],
];
const calibrated = measured ? instrumentRuntime(new Map(edits), true, pathToFileURL(path.join(checkout, 'src/'))) : undefined;
const r = await import(from('src/index.js'));
const tick = () => new Promise(setImmediate);
const obs = value => {
    const answer = { done: false };
    Promise.resolve(value).then(value => Object.assign(answer, { done: true, value }),
        error => Object.assign(answer, { done: true, error }));
    return answer;
};
const counters = ['readRecord', 'select', 'flatMap', 'leaseAcquire', 'leaseAcquired', 'leaseRelease', 'leaseDropped', 'operands', 'operandRelease', 'widthAttempt', 'widthEffective'];
const snapshot = () => Object.fromEntries(counters.map(key => [key, globalThis.__flatReviewWork[key] ?? 0]));
const difference = (a, b) => Object.fromEntries(counters.map(key => [key, b[key] - a[key]]));

async function trace(config, n) {
    const { mode, readers, order } = config;
    const ctx = { execution: new r.Execution(), errorContext: 'discarded flat operation work' };
    const wrap = value => new r.Chain(value, ctx, mode);
    const clear = chain => r.assignPath(chain, [], null, ctx);
    const calls = [], fronts = [];
    let current;
    let before = snapshot();
    for (let index = 0; index < n; index++) {
        const start = Promise.withResolvers(), count = Promise.withResolvers();
        calls.push({ start, count });
        const base = wrap(['A', 'B']);
        const inner = wrap(r.run(base, [], 'toSpliced', [start.promise, count.promise], ctx, {}));
        const outer = wrap(['S', r.lookupPath(inner, [], ctx)]);
        const output = wrap(r.run(outer, [], 'flat', [1], ctx, {}));
        if (readers === 'every') fronts.push(obs(r.lookupPath(output, [0], ctx)));
        if (current) clear(current);
        current = output;
        clear(outer); clear(inner); clear(base);
    }
    if (readers === 'one') fronts.push(obs(r.lookupPath(current, [0], ctx)));
    const tail = obs(r.lookupPath(current, [1], ctx));
    const length = obs(r.lookupPath(current, ['length'], ctx));
    await tick(); await tick();
    let now = snapshot();
    const issue = difference(before, now); before = now;
    const held = !tail.done && !length.done;
    const frontReady = fronts.every(answer => answer.done && !answer.error && answer.value === 'S');
    const sequence = order === 'newest' ? [...calls].reverse() : calls;
    for (const { start } of sequence) start.resolve(1);
    await tick(); await tick();
    now = snapshot();
    const start = difference(before, now); before = now;
    const partial = tail.done && !tail.error && tail.value === 'A' && !length.done;
    for (const { count } of sequence) count.resolve(1);
    await tick(); await tick();
    now = snapshot();
    const count = difference(before, now); before = now;
    const final = await r.export(current, [], ctx);
    await tick();
    now = snapshot();
    const read = difference(before, now); before = now;
    const correct = eq(final, ['S', 'A']) && length.done && !length.error && length.value === 2 && frontReady && partial;
    clear(current);
    await tick(); await tick();
    const release = difference(before, snapshot());
    return { config, n, held, frontReady, partial, correct, readerCount: fronts.length,
        counts: { issue, start, count, read, release }, actual: correct && held ? undefined : { final, fronts, tail, length } };
}

const rows = [];
for (const mode of [1, 2]) for (const readers of ['none', 'one', 'every']) for (const order of ['oldest', 'newest'])
    for (const n of [32, 64, 128]) rows.push(await trace({ mode, readers, order }, n));
calibrated?.('Discarded flat work exact counter anchors');
const series = [], bad = [];
if (measured) for (let index = 0; index < rows.length; index += 3) {
    for (const phase of ['issue', 'start', 'count', 'read', 'release']) for (const counter of counters) {
        const values = rows.slice(index, index + 3).map(row => row.counts[phase][counter]);
        const entry = { config: rows[index].config, phase, counter, values };
        series.push(entry);
        if (values[1] > 3.1 * values[0] + 64 || values[2] > 3.1 * values[1] + 64) bad.push(entry);
    }
}
const semantic = rows.filter(row => !row.correct);
const progress = rows.filter(row => !row.held || !row.frontReady || !row.partial);
const activeCounters = counters.filter(counter => !counter.startsWith('width'));
const nonzero = measured && activeCounters.every(counter => snapshot()[counter] > 0) &&
    series.some(entry => entry.counter === 'readRecord' && entry.phase === 'issue' && entry.values[2] >= 128);
console.log(JSON.stringify({ checkout, points: {
    'discarded-flat-values': {
        area: 'ordering and repair',
        expected: '36 independent-operation batches preserve primitive front readers, partial A and final fixed two-slot [S,A] output in both control orders',
        actual: JSON.stringify({ batches: rows.length, operations: rows.reduce((n, row) => n + row.n, 0), failures: semantic.slice(0, 8), failureCount: semantic.length }),
        pass: rows.length === 36 && !semantic.length,
    },
    'discarded-flat-required-choice': {
        area: 'progress',
        expected: 'Front S is immediately readable; tail and length initially wait, start=1 releases A while length still requires count',
        actual: JSON.stringify({ batches: rows.length, failures: progress.slice(0, 8), failureCount: progress.length }),
        pass: !progress.length,
    },
    ...(measured ? {
        'discarded-flat-phase-work': {
            area: 'work',
            expected: 'Every separate phase and calibrated counter grows by less than 3.1x plus 64 per doubling at 32/64/128 independent flat operations with only the final two-slot output retained',
            actual: JSON.stringify({ series: series.length, failures: bad, all: series }), pass: !bad.length,
        },
        'discarded-flat-counter-opposite': {
            area: 'work', expected: 'All nine flat/lease/operand counters execute nonzero work and readRecord reaches at least 128 issuance visits; both width-notification anchors are calibrated but this workload emits no notifications',
            actual: JSON.stringify({ nonzero, activeCounters, totals: snapshot(), widthScope: 'Attempted and effective notifyReader counts are zero; no width-callback coverage or saving is claimed' }), pass: nonzero,
        },
    } : {}),
} }));
