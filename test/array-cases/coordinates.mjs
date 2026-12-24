// Finite coordinate experiment, separate from the runtime, case oracle and cache design.
// A world is the vector of input addresses selected at one possible length.
import assert from "node:assert/strict"
import { program, plan, held, K, J, E, from, now, wait, allowed, reject } from "./program.mjs"

const range = (low, high) => Array.from({ length: high - low + 1 }, (_, i) => low + i)
function widths(rows) {
    const lengths = rows.map(row => row.length)
    return range(Math.min(...lengths), Math.max(...lengths))
}
function hull(values) {
    const defined = values.filter(v => v !== undefined)
    return [...defined.length ? range(Math.min(...defined), Math.max(...defined)) : [],
        ...values.includes(undefined) ? [undefined] : []]
}
function step(row, [op, ...args]) {
    if (op === "slice") return row.slice(...args)
    if (op === "append") return row.concat(args)
    if (op === "remove") return row.toSpliced(...args)
    throw new Error(op)
}
// Count only active clamps. The shared endpoint at equality is not a separate region.
function clamps([lo, hi], [op, ...args]) {
    if (op === "append") return 0
    const cuts = op === "slice" ? args : [args[0], args[0] + args[1]]
    return new Set(cuts.map(Math.abs).filter(k => lo < k && k < hi)).size
}
const cells = n => range(0, n - 1)
const select = (row, end) => row.at(end === "rear" ? -1 : 0)

// At the second clamp retain a per-position source interval. Never intersect two
// independent cuts with the same length after forgetting their correlation.
// This is one explicit approximation for the experiment, not a specification of L1.
function fold(low, high, operations) {
    let exact = range(low, high).map(cells)
    let intervals = exact.map(row => row.map(i => [i])), breaks = 0
    for (const op of operations) {
        const lengths = widths(intervals)
        breaks += clamps([lengths[0], lengths.at(-1)], op)
        exact = exact.map(row => step(row, op))
        if (breaks < 2 || operations.length === 1) {
            intervals = exact.map(row => row.map(i => [i]))
            continue
        }
        const bounds = cells(lengths.at(-1)).map(i =>
            hull(intervals.flatMap(row => i < row.length ? row[i] : [])))
        intervals = lengths.map(n => step(bounds.slice(0, n), op[0] === "append" ?
            ["append", ...op.slice(1).map(i => [i])] : op))
    }
    const report = { low, high, breaks, lengths: exact.map(row => row.length),
        intervalLengths: widths(intervals) }
    for (const end of ["front", "rear"]) {
        const byLength = exact.map(row => select(row, end))
        const positions = [...new Set(byLength)]
        const interval = breaks >= 2 && operations.length > 1 ?
            hull(intervals.flatMap(row => select(row, end) ?? [undefined])) : positions
        for (const i of positions) assert(interval.includes(i))
        const extra = interval.filter(i => !positions.includes(i))
        report[end] = { byLength, positions, interval, extra }
    }
    return { report, exact, intervals }
}

export function compare(low, high, operations) {
    return fold(low, high, operations).report
}

// Test a potential delay from actual suppliers and alternatives, before
// looking at the incumbent timing. K failure marks the entire optional suffix.
// J, when present, is either healthy or failed until delivered.
export function lostProofs(program, settledJ = false) {
    const { initial, commands } = program
    const data = initial.a.concat(initial.b)
    const ops = commands.slice(3).filter(([, op]) => ["slice", "splice!", "concat"].includes(op))
        .map(([, op, , ...args]) => op === "concat" ? ["append", ...args[0]] :
            [op === "splice!" ? "remove" : op, ...args])
    const { exact, intervals, report } = fold(initial.a.length, data.length, ops)
    const choices = (i, failed) => {
        if (failed && i >= initial.a.length) return [true]
        const v = data[i]
        if (v?.control === "J" && !settledJ) return [false, true]
        return [!!(v?.error || v?.control && program.controls[v.control].value.error)]
    }
    const obstruction = (row, failed) => {
        const possible = row.map(candidates => candidates.flatMap(i => choices(i, failed)))
        if (possible.some(set => !set.includes(false))) return [true]
        return possible.some(set => set.includes(true)) ? [false, true] : [false]
    }
    const loss = {}
    for (const key of ["bad", "any"]) {
        const select = row => key === "bad" ? row.slice(0, 1) : row
        const truth = new Set(exact.flatMap(row => obstruction(select(row).map(i => [i]), false)))
        for (const v of obstruction(select(exact.at(-1)).map(i => [i]), true)) truth.add(v)
        const approx = new Set(key === "bad" ? report.front.interval.flatMap(i => choices(i, false)) :
            intervals.flatMap(row => obstruction(row, false)))
        if (truth.size === 1 && approx.size > 1) loss[key] = [...truth][0]
    }
    return loss
}

export const chains = [
    ["signed", 609, 1, 4, [["slice", -3], ["slice", 0, 2], ["slice", -1]]],
    ["many", 610, 0, 40, [["slice", -16, 16], ["slice", -6, 6], ["slice", -2, 2], ["slice", 0, 1]]],
    ["loss", 402, 1, 4, [["slice", -3, 3], ["slice", -2]]],
    ["group", 401, 0, 4, [["append", -10, -11], ["slice", 2], ["slice", 0, 3]]],
    ["inner", 409, 0, 4, [["remove", 1, 1]]],
    ["outer", 409, 0, 4, [["remove", 0, 1]]]
]

// Screen every structured program for a second clamp, independently of
// the six modeled chains. Err on the side of inspecting unrelated commands,
// different owners, ignored arguments and lengths that turn out to be fixed.
function possibleClamps([, op, , ...args]) {
    if (op === "scoped" || op === "repairCall") return 2
    if (op === "set") return +[args[0]].flat().includes("length")
    if (op === "pop!" || op === "shift!") return 1
    if (["includes", "indexOf", "lastIndexOf"].includes(op)) return +(args.length > 1)
    if (op === "fill!") args.shift()
    else if (op === "copyWithin!") return 2
    else if (!["slice", "splice!", "toSpliced"].includes(op)) return 0
    return args.slice(0, 2).filter(a => a !== 0).length
}

export function compositionSurvey(programs) {
    const screen = { descriptions: 0, noHeldInput: 0, fewerThanTwo: 0, modeled: 0, inspect: [] }
    for (const p of programs) {
        if (!p.commands) { screen.descriptions++; continue }
        if (!Object.values(p.controls).some(c => ["held", "never", "reject"].includes(c.delivery))) {
            screen.noHeldInput++
            continue
        }
        let count = 0
        for (const batch of [p.commands, p.parked, ...Object.values(p.before ?? {}), ...Object.values(p.after ?? {})])
            for (const command of batch ?? []) count += possibleClamps(command)
        if (count < 2) screen.fewerThanTwo++
        else if (p.coordinate) screen.modeled++
        else screen.inspect.push(p.id)
    }
    return screen
}

export function coordinateReports(programs) {
    const vectors = chains.map(([id, line, low, high, ops]) => ({
        id, line, ops, ...compare(low, high, ops),
        tightened: range(low, high - 1).map(n => compare(low, n, ops))
    }))
    return { vectors, screen: compositionSurvey(programs) }
}

export function* coordinateCases() {
    for (const [id, line, low, high, ops] of chains) {
        const inputs = id === "signed" ? ["distinct", "allBad"] :
            id === "many" ? ["distinct", "unreachable"] : id === "loss" ? ["distinct", "frontBad"] : ["distinct"]
        for (const input of inputs) for (const n of range(low, high)) for (const schedule of [["K", "J"], ["J", "K"]]) {
            const data = cells(high).map(i => {
                if (input === "allBad" || input === "frontBad" && i < 2) return E
                if (input === "unreachable" && i === 2) return J
                return i
            })
            const initial = { a: data.slice(0, low), b: data.slice(low), controls: [J] }
            const commands = [["bounded", "slice", "b", 0, K], ["base", "concat", "a", from("bounded")],
                ["other", "has", "controls"]]
            let source = "base"
            for (const [i, [op, ...args]] of ops.entries()) {
                if (op === "remove") commands.push(["batch", "splice!", source, ...args])
                else {
                    const dest = "s" + i
                    commands.push(op === "append" ? [dest, "concat", source, args] : [dest, op, source, ...args])
                    source = dest
                }
            }
            const questions = name => [
                [name + "n", "read", source, "length"], [name + "front", "at", source, 0],
                [name + "rear", "at", source, -1], [name + "bad", "has", name + "front"],
                [name + "any", "has", source], [name + "out", "export", source]
            ]
            const checks = [
                id === "signed" ? now("n", 1) : wait("n"), wait("front"), wait("rear"), wait("out"),
                ...["bad", "any"].map(k => input === "allBad" ? now(k, true) :
                    input === "frontBad" || input === "unreachable" ? allowed(k) :
                        id === "many" ? now(k, false) : wait(k))
            ]
            // J changes no reachable supplier before K. A newly issued
            // question has the same deadline as its already parked peer.
            if (schedule[0] === "J") checks.push(...checks.map(([, key, ...rule]) =>
                ["J.issue", "fresh." + key, ...rule]))
            const final = ops.reduce(step, cells(n))
            for (const prefix of ["", "fresh."]) {
                // The long chain never selects J. K alone fixes every point
                // and Boolean, including when a fresh query follows K first.
                const phase = prefix && schedule[0] === "K" ? "K.issue" : "K"
                checks.push(now(prefix + "n", final.length, phase))
                for (const side of ["front", "rear"]) {
                    const i = select(final, side)
                    checks.push(now(prefix + side, i === undefined ? { $: "undefined" } :
                        i < 0 ? i : data[i] === J ? E : data[i], phase))
                }
                assert(!final.some(i => data[i] === J))
                const fails = i => data[i] === E
                checks.push(now(prefix + "bad", fails(final[0]), phase),
                    now(prefix + "any", final.some(fails), phase),
                    now(prefix + "out", final.some(fails) ? E : final.map(i => i < 0 ? i : data[i]), phase))
            }
            yield program(["coord", id, input, n, schedule[0]].join("-"), plan + ":" + line, "§5.4",
                initial.a, [...commands, ...questions("")],
                "Keep the nearest undecided bounds. Compare the old and new front, rear, length and Error answers when one dependency settles.",
                checks, { initial, controls: { K: held(n - low), J: held(E) }, schedule,
                    coordinate: { id, input, n }, after: { [schedule[0]]: questions("fresh.") } })
        }
    }
    // The identity of the nearest undecided width changes on the same captured
    // chain. Both decisions can change the answer. Also retain a genuinely
    // unrelated payload in the single-width chains above.
    for (const [name, k, j] of [
        ["short", held(1), held(3)], ["long", held(3), held(2)],
        ["fail", reject("F"), held(1)]
    ]) for (const schedule of [["K", "J"], ["J", "K"]]) {
        const questions = name => [
            [name + "n", "read", "out", "length"], [name + "front", "at", "out", 0],
            [name + "rear", "at", "out", -1], [name + "bad", "has", name + "front"],
            [name + "any", "has", "out"], [name + "data", "export", "out"]
        ]
        yield program("coord-tighter-" + name + "-" + schedule[0], plan + ":409", "§5.4", [E], [
            ["u", "slice", "tail", 0, K], ["v", "slice", "u", 0, J],
            ["base", "concat", "a", from("v")], ["end", "slice", "base", -3],
            ["two", "slice", "end", 0, 2], ["out", "slice", "two", -1], ...questions("")
        ], "Tighten a captured width from either direction. Compare fresh and already issued reads at the same state.",
        [now("n", 1), wait("front"), wait("bad"),
            now("fresh.n", 1, schedule[0] + ".issue"), wait("fresh.front", schedule[0] + ".issue"),
            ...name === "fail" && schedule[0] === "K" ?
                [now("bad", true, "K"), now("fresh.bad", true, "K.issue")] :
                [wait("fresh.bad", schedule[0] + ".issue")]], {
            initial: { a: [E], tail: [1, 2, 3] }, controls: { K: k, J: j }, schedule,
            after: { [schedule[0]]: questions("fresh.") }
        })
    }
}
