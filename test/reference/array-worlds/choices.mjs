// Exhaustive counterfactuals for ordinary control failure (D17). The choice
// table is bounded by the small grammar. No production layout arithmetic.
import { failed } from './uses.mjs'

export function product(axes) {
    return axes.reduce((prefixes, values) => prefixes.flatMap(p => values.map(v => [...p, v])), [[]])
}

export function axis(n) {
    // At fixed n these represent every start side and coordinate, including
    // both strict overruns. A count uses the nonnegative subset.
    return Array.from({ length: 2 * n + 3 }, (_, i) => i - n - 1)
}

export function varies(rows, arg, observe) {
    const groups = new Map()
    for (const { choice, out } of rows) {
        const other = choice.map((v, i) => i === arg ? '*' : String(v)).join('/')
        const value = observe(out)
        if (!groups.has(other)) groups.set(other, value)
        else if (!Object.is(groups.get(other), value)) return true
    }
    return false
}

export function choices(values, n, compute, observe) {
    const indexes = [...values.keys()].filter(i => failed(values[i]))
    const rows = product(values.map(v => failed(v) ? axis(n) : [v]))
        .map(choice => ({ choice, out: compute(choice) }))
    const causes = field => indexes.filter(i => varies(rows, i, field)).map(i => values[i])
    const relevant = indexes.filter(i => varies(rows, i, observe))
    return { rows, causes, relevant, errors: relevant.map(i => values[i]), sample: rows[0].out }
}
