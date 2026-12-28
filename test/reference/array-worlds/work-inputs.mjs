// Input construction and reference points shared by measurements. Avoid
// looking inside the runtime under test to decide what to measure or expect.
export const denseJobs = [
    { method: "splice", args: [1, 1], mutation: true },
    { method: "with", args: [0, 9] },
    { method: "toReversed", args: [] },
    { method: "with", args: [0, 9], suffix: true },
]
export function denseCase(job, size = 100_000) {
    const data = Array.from({ length: size }, (_, i) => i)
    const snapshot = data.slice()
    const result = snapshot[job.method](...job.args)
    const output = job.mutation ? snapshot : result
    const points = [0, 1, size >> 1, output.length - 1]
    return { data, args: job.args.slice(), size: output.length, values: points.map(i => [i, output[i]]),
        removed: job.mutation ? result : null }
}

export function repeatedCase(n) {
    const child = { n: 1 }
    child.self = child
    const i = Math.floor(n / 2)
    return { n, i, child, outer: [0, i - 1, i + 1, n - 1] }
}

export function pendingCut(n) {
    if (n % 2) throw Error("The descending odd-cut workload requires even n")
    const cuts = []
    for (let i = n - 1; i >= 1; i -= 2) cuts.push(i)
    return { n, cuts, length: n + cuts.length,
        probes: ["one reader", "many readers", "retained forks", "unrelated settlement", "release while held"],
        // A front tie puts the new cell before this token.
        at: k => k + Math.floor((k + 1) / 2) }
}

export const pendingRepair = {
    copies: 4, chunk: ["A", "B"], expected: [0, 2, 3, 5, 6, 8, 9, 11, 12],
}
export function growingStarts(n) {
    return { n, counts: Array.from({ length: n }, (_, j) => 2 * (j + 1)),
        positions: Array.from({ length: n }, (_, j) => [2 * j, j]),
        afterReverse: n + 1, pairs: n * (n + 3) / 2 }
}

// docs/phase5-probes/work-histories.mjs and work-release.mjs. A saved
// derivative is a fresh slice. Simulate the handoff independently of any
// physical backing, order gate or subscriber counter. A native Promise and
// an ordered thenable with the same deliveries are one abstract history.
// The live work fixtures still exercise both implementations.
export function* historyJobs() {
    const routes = ['push-pop','unshift-pop','unshift-shift','concat-shift',
        'concat-slice','alternating-ends','splice-window','sparse-assignment']
    for (const route of routes) for (const size of [32,64,128]) {
        for (const delivery of ['ready','held']) for (const readers of [false,true]) {
            const order = Array.from({length:size/2},(_,i) => size-i-1)
            order.push(...Array.from({length:size/2},(_,i) => i))
            yield {route,size,delivery,readers,order:delivery === 'ready' ? [] : order}
        }
    }
}

export function historySteps(route,i,value) {
    switch (route) {
    case 'push-pop': return [['push',value],['pop']]
    case 'unshift-pop': return [['unshift',value],['pop']]
    case 'unshift-shift': return [['unshift',value],['shift']]
    case 'concat-shift': return [['concat',[value]],['shift']]
    case 'concat-slice': return [['concat',[value]],['slice',1]]
    case 'alternating-ends': return i%2 ? [['unshift',value],['pop']] : [['push',value],['shift']]
    case 'splice-window': return [['splice',1,1,value]]
    case 'sparse-assignment': return [['length',5],['assign',4,value],['slice',1]]
    default: throw Error('Unknown history')
    }
}
