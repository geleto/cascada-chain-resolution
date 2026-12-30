// Record limits before measuring the pilot. Compare like public calls again
// at cutover. A stand-alone pure run is only a lower bound on integration.
import baseline from "./baseline.json" with { type: "json" }

export function median(xs) {
    const a = xs.toSorted((x, y) => x - y)
    return (a[a.length >> 1] + a[(a.length - 1) >> 1]) / 2
}
export const ratio = (a, b) => Math.round(1000 * a / b) / 1000

// Pin one budget per form, method and size. The middle of the three incumbent
// modes avoids taxing one outlier and does not choose a new policy by speed.
export function budget(name, form, n) {
    const samples = baseline.rows.filter(r => r.name === name && r.form === form)
        .map(r => r.samples.find(s => s.n === n))
    const us = median(samples.map(s => s.us))
    const bytes = median(samples.map(s => s.allocated))
    return { us, bytes, maxUs: 1.25 * us, maxBytes: 1.15 * bytes }
}

if (import.meta.main) {
    for (const name of Object.keys(baseline.fixtures)) {
        for (const form of ["ready", "payload", "producer"]) {
            console.log(name, form, ...baseline.sizes.map(n => budget(name, form, n)))
        }
    }
    for (const key of ["micros", "bytes"]) {
        const variation = baseline.rows.flatMap(row => row.samples.map(s =>
            ratio(Math.max(...s[key]), Math.min(...s[key]))))
        console.log(key, "max/min median", median(variation), "above 2", variation.filter(x => x > 2).length)
    }
}
