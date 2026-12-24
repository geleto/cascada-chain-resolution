import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual as eq } from 'node:util';

const checkout = path.resolve(process.argv[2]);
const from = file => pathToFileURL(path.join(checkout, file)).href;
const r = await import(from('src/index.js'));
const { ready, OrderedThenable } = await import(from('test/ordered-thenable.js'));
const tick = () => new Promise(setImmediate);
const obs = value => {
    const answer = { done: false };
    Promise.resolve(value).then(value => Object.assign(answer, { done: true, value }),
        error => Object.assign(answer, { done: true, error }));
    return answer;
};

async function trace(config, delivery, order) {
    const { mode, receiver, dense, present, flagged, readers } = config;
    const ctx = { execution: new r.Execution(), errorContext: 'flat copied presence' };
    const wrap = (value, m = mode) => new r.Chain(value, ctx, m);
    const clear = chain => r.assignPath(chain, [], null, ctx);
    const call = (chain, method, args) => r.run(chain, [], method, args, ctx, {});
    const E = r.validationError('copied slot status', ctx, r.ERROR_KIND.OperationInputFailed);
    const cause = delivery === 'ordered' ? new OrderedThenable() : Promise.withResolvers();
    const selector = delivery === 'ordered' ? new OrderedThenable() : Promise.withResolvers();
    const input = (value, gate) => delivery === 'ready' ? value : delivery === 'sync' ? ready(value) : gate.promise ?? gate;
    const initial = [, 'old'];
    if (present) initial[0] = undefined;
    const source = wrap(r.import(initial, ctx));
    if (flagged) r.poisonPath(source, [0], input(E, cause), ctx);
    const sourceHistory = r.capturePath(source, [], ctx);
    r.run(source, [], 'copyWithin', [1, 0, input(1, selector)], ctx, { mutationScopeDepth: 0 });
    const crop = wrap(call(source, 'slice', [1, 2]));
    const copied = dense ? wrap(call(crop, 'toSpliced', [0, 0])) : crop;
    const output = wrap(call(copied, 'flat', [0]), receiver);
    const history = r.capturePath(output, [], ctx);
    const surviving = dense || present;
    const obstructed = flagged && surviving;
    const expectedData = surviving ? [undefined] : [];
    const effects = [];
    const hosts = [];
    const inspect = (chain, label) => {
        const host = new r.ContextChain({ api: r.externalState({ inspect(value) {
            if (label === 'body') { const record = { label, value: value === undefined ? 'undefined' : value }; effects.push(record); return record; }
            const record = { label, keys: Object.keys(value), length: value.length };
            effects.push(record);
            return record;
        } }) }, ctx, { api: {} });
        hosts.push(host);
        return obs(r.run(host, ['api'], 'inspect', [r.lookupPath(chain, [], ctx)], ctx, { mutationScopeDepth: 1 }));
    };
    const observations = [];
    const observe = label => {
        const value = { label, errors: obs(r.getErrors(history, [], ctx)), has: obs(r.hasError(history, [], ctx)),
            exported: obs(r.export(history, [], ctx)), native: inspect(history, label) };
        observations.push(value);
        return value;
    };
    if (readers !== 'fresh') observe('early');

    // Later exact repair changes only its own capture, while old diagnostics
    // retain their cause. The issued step then survives local return and a
    // later replacement of its parent Chain.
    const repaired = r.capturePath(output, [], ctx, receiver);
    r.repairPath(repaired, [0], ctx);
    const restored = r.capturePath(repaired, [], ctx);
    const restoredExport = obs(r.export(restored, [], ctx));
    const restoredNative = inspect(restored, 'repaired');
    const cursor = r.iterate(repaired, [], ctx, { bindingMode: receiver });
    const step = obs(cursor.next());
    const closed = obs(cursor.return());
    r.assignPath(repaired, [], ['later'], ctx);
    const afterReplacement = obs(r.export(repaired, [], ctx));
    clear(source); clear(crop); if (copied !== crop) clear(copied); clear(output);
    await tick(); await tick();
    const heldChoice = { repaired: restoredExport.done, step: step.done, closed: closed.done,
        replaced: afterReplacement.done, earlyEffects: effects.filter(x => x.label === 'early').length };

    if (order === 'cause-first') { cause.resolve(E); await tick(); }
    selector.resolve(1);
    await tick(); await tick();
    if (readers !== 'early') observe('fresh');
    await tick(); await tick();
    const settledSelector = {
        observations: observations.map(o => ({ label: o.label, errors: o.errors.done, has: o.has.done ? o.has.value : 'pending',
            exported: o.exported.done, native: o.native.done })),
        repaired: restoredExport.done, repairedNative: restoredNative.done, step: step.done,
        sourceCause: obs(r.getErrors(sourceHistory, [], ctx)),
    };
    await tick();
    const sourceCauseHeld = !settledSelector.sourceCause.done;
    // A real host body receives the repaired item through its ordinary Chain.
    const body = step.done && step.value && !step.value.done && !step.error ? inspect(step.value.value, 'body') : undefined;
    cause.resolve(E);
    await tick(); await tick();
    function norm(value) {
        if (value === E) return 'E';
        if (r.isPoisonError(value)) return { error: value.kind, errors: value.errors?.map(norm) };
        if (value === undefined) return 'undefined';
        if (Array.isArray(value)) return { length: value.length, slots: Array.from({ length: value.length }, (_, i) => i in value ? norm(value[i]) : 'hole') };
        if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, norm(v)]));
        return value;
    }
    const read = state => !state?.done ? 'pending' : state.error ? { rejected: norm(state.error) } : norm(state.value);
    const normalizedEffects = effects.map(record => record.label === 'body' ? { label: 'body' } : record);
    const actual = {
        observations: observations.map(o => ({ label: o.label, errors: read(o.errors), has: read(o.has), exported: read(o.exported), native: read(o.native) })),
        restored: read(restoredExport), restoredNative: read(restoredNative),
        step: !step.done ? 'pending' : step.error ? { rejected: norm(step.error) } : step.value.done ? 'done' : read(obs(r.export(step.value.value, [], ctx))),
        closed: read(closed), replaced: read(afterReplacement), sourceCause: read(settledSelector.sourceCause),
        effects: normalizedEffects, body: body ? read(body) : null,
    };
    // The body host consumes a scalar; use a scalar-specific callable below.
    if (step.done && !step.error && step.value && !step.value.done) {
        actual.step = norm(await r.export(step.value.value, [], ctx));
        clear(step.value.value);
    }
    const labels = readers === 'both' ? ['early', 'fresh'] : [readers];
    const nativeRecord = label => ({ label, keys: surviving ? ['0'] : [], length: surviving ? 1 : 0 });
    const expected = {
        observations: labels.map(label => ({ label, errors: obstructed ? 'E' : null, has: obstructed,
            exported: obstructed ? 'E' : norm(expectedData), native: obstructed ? 'E' : norm(nativeRecord(label)) })),
        restored: norm(expectedData), restoredNative: norm(nativeRecord('repaired')), step: surviving ? 'undefined' : 'done',
        closed: { done: true }, replaced: norm(['later']), sourceCause: flagged ? 'E' : null,
        body: surviving ? { label: 'body', value: 'undefined' } : null,
    };
    const expectedEffects = [...(!obstructed ? labels.map(nativeRecord) : []), nativeRecord('repaired')];
    const measuredEffects = effects.filter(x => x.label !== 'body').sort((a, b) => a.label.localeCompare(b.label));
    expectedEffects.sort((a, b) => a.label.localeCompare(b.label));
    const comparable = { ...actual }; delete comparable.effects;
    const dataPass = eq(comparable, expected) && eq(measuredEffects, expectedEffects);
    for (const c of [sourceHistory, history, repaired, restored, ...hosts]) clear(c);
    return { actual: comparable, expected, dataPass, effects: measuredEffects, expectedEffects,
        heldChoice, settledSelector: { ...settledSelector, sourceCause: sourceCauseHeld }, surviving, obstructed };
}

const failures = [], schedules = [], beforeSelector = [], sparseProgress = [], requiredCause = [], repairedProgress = [];
let references = 0, comparisons = 0;
for (const mode of [0, 1, 2]) for (const receiver of [0, 1, 2]) for (const dense of [false, true])
for (const [present, flagged] of [[false, false], [false, true], [true, true]]) for (const readers of ['early', 'fresh', 'both']) {
    const config = { mode, receiver, dense, present, flagged, readers };
    const reference = await trace(config, 'ready', 'cause-first'); references++;
    if (!reference.dataPass) failures.push({ config, delivery: 'ready', actual: reference.actual, expected: reference.expected, effects: reference.effects });
    for (const delivery of ['sync', 'native', 'ordered']) for (const order of ['cause-first', 'selector-first']) {
        const result = await trace(config, delivery, order); comparisons++;
        if (!result.dataPass) failures.push({ config, delivery, order, actual: result.actual, expected: result.expected, effects: result.effects });
        if (!eq(result.actual, reference.actual) || !eq(result.effects, reference.effects)) schedules.push({ config, delivery, order, actual: result.actual, expected: reference.actual });
        if (delivery !== 'sync') {
            beforeSelector.push({ config, delivery, order, actual: result.heldChoice, pass: !result.heldChoice.repaired && !result.heldChoice.step && result.heldChoice.closed });
            if (order === 'selector-first') {
                repairedProgress.push({ config, delivery, pass: result.settledSelector.repaired && result.settledSelector.repairedNative && result.settledSelector.step });
                for (const o of result.settledSelector.observations) {
                    if (!result.obstructed) sparseProgress.push({ config, delivery, observer: o.label, pass: o.errors && o.exported && o.native && o.has === false });
                    else requiredCause.push({ config, delivery, observer: o.label, pass: !o.errors && !o.exported && !o.native && o.has === true });
                }
                if (flagged) requiredCause.push({ config, delivery, observer: 'source-history', pass: result.settledSelector.sourceCause });
            }
        }
    }
}
const info = rows => ({ count: rows.length, failures: rows.filter(x => !x.pass).slice(0, 8), failureCount: rows.filter(x => !x.pass).length });
const check = (area, expected, rows) => ({ area, expected, actual: info(rows), pass: rows.length > 0 && rows.every(x => x.pass) });
const points = {
    'flat-copied-presence-values': { area: 'representation and identity', expected: 'Copied holes disappear from flat(0); densified and present undefined retain removable status and exact Error identity', actual: { references, comparisons, failures: failures.slice(0, 8), failureCount: failures.length }, pass: !failures.length },
    'flat-copied-order-and-repair': { area: 'ordering and repair', expected: 'All sync/native/ordered deliveries agree with ready values, native effects, exact repair and issued items across later replacement', actual: { comparisons, failures: schedules.slice(0, 8), failureCount: schedules.length }, pass: !schedules.length },
    'flat-selector-required-opposite': check('progress', 'Repair and the issued item wait for the genuinely ambiguous selector; local return finishes', beforeSelector),
    'flat-definite-hole-progress': check('progress', 'After selector delivery, absent flat contributions and healthy dense copies complete independently of the source cause', sparseProgress),
    'flat-present-status-opposite': check('progress', 'Present flagged undefined retains its blocker and old exact diagnostics wait for the Error cause', requiredCause),
    'flat-repair-before-cause': check('progress', 'Exact repair releases new native reads and issued items before the historical Error cause settles', repairedProgress),
    'flat-cross-mode-cursor-surface': { area: 'method and cursor surface', expected: '162 mode/presence/reader combinations and 972 delivery/order comparisons cover copyWithin, slice, toSpliced, flat(0), capture, repair and issued cursor return', actual: { references, comparisons }, pass: references === 162 && comparisons === 972 },
};
for (const point of Object.values(points)) point.actual = JSON.stringify(point.actual);
console.log(JSON.stringify({ checkout, points }));
