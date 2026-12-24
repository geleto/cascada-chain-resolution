// Run each scale separately. A child crash is evidence, never a pass or a lost row.
import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import { program, modes, routes, K, P, held, reject, E, plan, now, from, wait } from "./program.mjs"

const M = 0xffffffff
const capacity = { kind: "ArrayCapacityExceeded" }
const sparse = length => ({ $: "sparse", length })
const depths = [0, 1, 2, 53, 92680, 92681, 1e5, 1e6, 2147483646, 2147483647, 1e300]
export const groups = [...depths.map(d => "flat-" + d), "footer", "write", "resize", "splice", "deferred", "native-cycle", "capacity"]
const delivery = (kind, value) => ({ delivery: kind, value })

export function* limits(group) {
    if (group === "capacity") {
        for (const q of ["absent", "empty", "overflow"]) {
            const extra = q !== "absent", fails = q === "overflow"
            const end = extra ? "P" : "K"
            yield program("feedback-" + q, plan + ":232", "D12", ["A"], [
                ["x", "concat", "a", K, ...extra ? [P] : []],
                ["t", "slice", "x", 0, 1], ["cell", "at", "t", 0], ["width", "read", "t", "length"],
                ["copy", "export", "t"], ["count", "read", "x", "length"]
            ], "Resolve K from the captured slice. Its local fit can participate in proving the source fit. A pending outside producer still matters. Preserve the committed copy.",
            [now("cell", "A"), now("width", 1), now("copy", ["A"]), wait("count"),
                ...extra ? [wait("count", "K")] : [], now("count", fails ? capacity : 2, end),
                now("fresh", fails ? capacity : ["A"], end + ".issue")], {
                controls: { K: held(from("t")), ...extra ? { P: held(sparse(fails ? M - 1 : 0)) } : {} },
                after: { [end]: [["fresh", "export", "t"], ["late", "at", "x", 1],
                    ...fails ? [] : [["whole", "export", "x"]]] }
            })
        }
        for (const n of [M - 1, M]) {
            const tag = n === M ? "full" : "room"
            for (const leading of [false, true]) for (const schedule of [["K", "P"], ["P", "K"]]) {
                const blocked = n === M && schedule[0] === "K"
                yield program((leading ? "started-" : "service-") + tag + "-" + schedule[0], plan + ":1258", "D12", [], [
                    leading ? ["r", "concat", "a", ["T"], K] : ["r", "concat", "a", K, ["T"]],
                    leading ? ["t", "slice", "r", 0, 1] : ["t", "slice", "r", -1],
                    ["one", "save!", "service", from("t")], ["two", "save!", "service", from("t")],
                    ["before", "at", "t", 0]
                ], "The first native mutation starts immediately. Keep its completion. A reserved second call that still needs a failed input cannot start after proof. Earlier committed calls stand.",
                [now("before", "T"), now("host.count", 1), wait("one"), wait("two"),
                    now("host.count", schedule[0] === "P" ? 2 : 1, schedule[0]),
                    now("one", 1, "P"), now("two", blocked ? capacity : 2, "P"),
                    now("host.count", blocked ? 1 : 2, schedule[1])], {
                    initial: { a: [], service: { $: "service", hold: "P" } }, actions: true,
                    controls: { K: held(sparse(n)), P: held(1) }, schedule
                })
            }
            for (const depth of [0, 1]) for (const delivery of ["ready", "sync", "held"]) {
                const stopped = n === M && depth === 0 && delivery !== "held"
                yield program(["scope", tag, depth, delivery].join("-"), plan + ":604", "D12", [], [
                    ["x", "concat", "a", K], ["place", "set", "o", "arr", from("x")],
                    ["prior", "capture", "o"], ["write", "scoped", "o", depth, ["arr"], "push", "tail"],
                    ["saved", "capture", "o"], ["sibling", "read", "o", "other"],
                    ["commit", "set", "o", "other", 2], ["early", "repair", "o"],
                    ["old", "read", "prior", "other"], ["post", "read", "o", "other"]
                ], "An independent sibling commit survives late proof. At early overflow only broad scope blocks the sibling. Repair the outer placement before the Array. Preserve the pre-push capture.",
                [now("old", 7), now("sibling", stopped ? capacity : 7), now("post", stopped ? 7 : 2),
                    ...delivery === "held" ? [now("other", 2, "K.issue"), now("previous", 7, "K.issue")] : []], {
                    initial: { a: [], o: { other: 7 } }, controls: { K: { delivery, value: sparse(n) } },
                    ...delivery === "held" ? { after: { K: [
                        ["blocked", "poisoned", "o"], ["outer", "repair", "o"],
                        ["other", "read", "o", "other"], ["inner", "poisoned", "o", "arr"],
                        ["child", "repair", "o", "arr"], ["n", "read", "o", "arr", "length"],
                        ["earlier", "repair", "saved"], ["previous", "read", "saved", "other"],
                        ["oldN", "read", "prior", "arr", "length"]
                    ] } } : {}
                })
            }
        }
        return
    }
    if (group === "native-cycle") {
        for (const shape of ["one", "two", "limited"]) {
            const A = { label: "A", value: [{ alias: "A" }] }
            if (shape === "two") A.value.push({ alias: "A" })
            if (shape === "limited") A.value.push(P, 1)
            for (const d of shape === "limited" ? [1] : [3, 1e300])
                yield program("native-cycle-" + shape + "-" + d, plan + (shape === "limited" ? ":616" : ":613"),
                    "D12", A, [["flat", "flat", "a", d], ["n", "read", "flat", "length"]],
                    "Count finite expansion independently. At model limit four the limited graph of five positions overflows.",
                    [now("n", shape === "limited" ? 5 : shape === "one" ? 1 :
                        d === 3 ? 16 : capacity, shape === "limited" ? "P" : "issue")],
                    { imported: true, controls: shape === "limited" ? { P: held(E) } : {}, limit: M,
                        ...shape === "limited" ? { model: { limit: 4, indexed: 5, checks: [now("n", capacity, "P")] } } : {} })
        }
        return
    }
    if (group.startsWith("flat-")) {
        const depth = Number(group.slice(5))
        for (const kind of ["ready", "sync", "held"]) for (const [name, payload] of [["value", 1], ["error", E]]) {
            const B = { label: "B", value: [{ alias: "B" }, P] }
            const A = { label: "A", value: [{ alias: "A" }, B] }
            const count = depth < 92681 ? 1 + (depth + 1) * (depth + 2) / 2 : capacity
            yield program([group, kind, name].join("-"), plan + ":615", "D12", A, [
                ["flat", "flat", "a", depth], ["count", "read", "flat", "length"]
            ], "Count the captured graph, conserving one position for each marker. Never export the huge graph.",
            [now("count", count, kind === "held" ? "P" : "issue")],
            { controls: { P: delivery(kind, payload) }, imported: true })
        }
        return
    }
    for (const n of [M - 1, M]) {
        const tag = n === M ? "full" : "room"
        if (group === "deferred") {
            for (const kind of ["repair", "reset", "point"]) {
                yield program("deferred-" + kind + "-" + tag, plan + ":651", "D12", [1, 2, 3], [
                    ["resize", "set", "a", "length", K], ["push", "push!", "a", "x"],
                    ["edge", "at", "a", -1], ["captured", "capture", "a"], ["visible", "move", "a"],
                    kind === "repair" ? ["edit", "repair", "a"] : ["edit", "set", "a",
                        kind === "point" ? 0 : "length", kind === "point" ? 99 : 0],
                    ["immediate", "read", "a", 0]
                ], "An independent reset stands. A dependent point does not survive overflow. Compare reached placement and projected value.",
                [now("edge", "x"), wait("push")], { controls: { K: held(n) },
                    after: { K: [["v", "read", "a", "length"], ["clear", "repair", "a"],
                        ["restored", "read", "a", 0], ["fix", "repair", "captured"], ["old", "read", "captured", 0],
                        ["project", "repair", "visible"], ["data", "read", "visible", 0]] } })
            }
        } else if (group === "footer") {
            for (const value of ["never", "reject"]) yield program("independent-" + tag + "-" + value, plan + ":603",
                "D12", [], [
                    ["joined", "concat", "a", K, [P]], ["cut", "slice", "joined", -1],
                    ["store", "set", "record", "t", from("cut")], ["cutExport", "export", "cut"],
                    ["both", "export", "record"]
                ], "The first export owes no separate P after overflow. The Record still does.",
                [n === M ? now("cutExport", capacity, "K") : wait("cutExport", "K"), wait("both", "K"),
                    ...value === "reject" ? [now("cutExport", n === M ? capacity : { error: "F" }, "P"),
                        now("both", n === M ? [capacity, { error: "F" }] : { error: "F" }, "P")] : []],
                { controls: { K: held(sparse(n)), P: value === "never" ? { delivery: "never" } : reject("F") },
                    initial: { a: [], record: { independent: P } } })
            const late = [["late", "at", "saved", -1], ["lateDeep", "has", "record"],
                ["child", "read", "record", "t", 0], ["current", "export", "joined"]]
            for (const kind of ["ready", "sync", "held"]) yield program("footer-" + kind + "-" + tag,
                plan + ":601", "D12", [], [
                    ["joined", "concat", "a", K, ["footer"]], ["early", "at", "joined", -1],
                    ["cut", "slice", "joined", -1], ["n", "read", "joined", "length"],
                    ["parent", "set", "record", "t", from("cut")], ["deep", "has", "record"],
                    ["saved", "capture", "joined"], ["change", "set", "joined", [], []]
                ], "A committed footer stands. Fresh dependent reads see actual overflow on the captured version.",
                [now("early", kind === "held" || n < M ? "footer" : capacity),
                    now("deep", kind !== "held" && n === M),
                    now("lateDeep", n === M, kind === "held" ? "K.issue" : "parked.issue"),
                    now("current", [], kind === "held" ? "K.issue" : "parked.issue"),
                    now("late", n < M ? "footer" : capacity, kind === "held" ? "K.issue" : "parked.issue")],
                { initial: { a: [], record: {} }, controls: { K: delivery(kind, sparse(n)) },
                    ...kind === "held" ? { after: { K: late } } : { parked: late } })
            for (const schedule of [["K", "P"], ["P", "K"]]) yield program("exports-" + tag + "-" + schedule[0],
                plan + ":603", "D12", [], [
                    ["joined", "concat", "a", K, [P]], ["cut", "slice", "joined", -1],
                    ["store", "set", "record", "t", from("cut")], ["cutExport", "export", "cut"],
                    ["both", "export", "record"]
                ], "A separate member still owes P after capacity failure. Reverse settlements on fresh owners.",
                [wait("cutExport"), wait("both"),
                    ...schedule[0] === "K" ? [n === M ? now("cutExport", capacity, "K") : wait("cutExport", "K"),
                        wait("both", "K")] : [],
                    now("cutExport", n === M && schedule[0] === "K" ? capacity : [5], "P"),
                    now("both", n === M && schedule[0] === "K" ? capacity : { t: [5], independent: 5 }, "P")],
                { controls: { K: held(sparse(n)), P: held(5) }, initial: { a: [], record: { independent: P } }, schedule })
        } else if (group === "write") {
            for (const index of [n - 1, n]) yield program("write-" + tag + "-" + index, plan + ":628",
                "D30", sparse(n), [
                    ["write", "set", "a", K, 9], ["read", "read", "a", n - 1],
                    ["n", "read", "a", "length"], ["status", "has", "a"]
                ], "Check native maximum canonical index separately from receiver bounds. No assignment extends length.",
                [now("n", n)], { controls: { K: held(index) } })
        } else if (group === "resize") {
            yield program("resize-" + tag, plan + ":653", "D12", [], [
                ["grow", "set", "a", "length", n], ["write", "set", "a", n - 1, 1],
                ["unchanged", "push!", "a"], ["prior", "capture", "a"], ["push", "push!", "a", 2],
                ["old", "read", "prior", n - 1], ["repair", "repair", "a"], ["last", "at", "a", -1]
            ], "One free position fits. Actual overflow restores the baseline on repair.",
            [now("old", 1), now("last", n === M ? 1 : 2)])
        } else if (group === "splice") {
            for (const op of ["splice!", "toSpliced"]) for (const timing of ["held", "sync", "ready"])
                for (const [name, control] of [["remove", held(1)], ["add", held(0)], ["reject", reject()]])
            {
                const mutation = op === "splice!", heldCount = timing === "held"
                const overflow = n === M && name !== "remove"
                const failure = name === "reject" ? overflow ? [E, capacity] : E : capacity
                const at = heldCount ? "K" : "issue"
                const restored = !mutation ? "A" : name === "remove" ? "X" :
                    name === "reject" && !overflow ? E : "A"
                yield program([op, timing, name, tag].join("-"), plan + ":654", "D12", sparse(n), [
                    ["last", "set", "a", n - 1, "A"], ["saved", "capture", "a"],
                    ["batch", op, "a", n - 1, K, "X"],
                    ["direct", "read", "batch", "length"], ["directErrors", "errors", "batch"], ["n", "read", "a", "length"],
                    ["prior", "at", "saved", -1], ["receiver", "errors", "a"],
                    ["repair", "repair", "a"], ["survivor", "at", "a", -1]
                ], "Keep direct failure and the independently determined capacity cause. Compare [A] at a reduced limit of one.",
                [now("prior", "A"), now("repair", { $: "undefined" }),
                    ...mutation && heldCount ? [wait("survivor")] : [],
                    ...overflow || name === "reject" ? [now("directErrors", failure, at),
                        now("receiver", mutation ? failure : null, mutation ? at : "issue")] : [],
                    now("survivor", heldCount && mutation && overflow ? failure : restored, mutation ? at : "issue"),
                    ...heldCount ? [now("restored", restored, "K.issue")] : []],
                { limit: M, controls: { K: heldCount ? control :
                    delivery(timing === "sync" && name === "reject" ? "sync-reject" : timing, control.value) },
                    ...heldCount ? { after: { K: [["fix", "repair", "a"], ["restored", "at", "a", -1]] } } : {} })
            }
        }
    }
}

export function hazardous(group) {
    return group.startsWith("flat-") && Number(group.slice(5)) > 53
}
export function isolated(group, timeout = 12000) {
    const child = spawnSync(process.execPath, ["--unhandled-rejections=strict", "--max-old-space-size=128",
        fileURLToPath(import.meta.url), "child", group], { encoding: "utf8", timeout, windowsHide: true })
    if (child.error && child.error.code !== "ETIMEDOUT") throw child.error
    const lines = child.stdout.trim().split(/\r?\n/).filter(Boolean)
    const rows = lines.map(line => JSON.parse(line))
    const unfinished = rows.at(-1)?.start
    const status = child.error?.code ?? child.signal ?? child.status
    const diagnostic = child.stderr.match(/FATAL ERROR: [^\n]+|[A-Za-z]*Error: [^\n]+/)?.[0]
    return { group, status, unfinished, diagnostic, runs: rows.filter(row => row.trace) }
}

if (import.meta.main && process.argv[2] === "child") {
    const { execute } = await import("./runner.mjs")
    const group = process.argv[3]
    for (const route of hazardous(group) ? ["direct"] : routes) for (const p of limits(group)) for (const mode of modes) {
        const id = p.id + "/" + mode + "/" + route
        console.log(JSON.stringify({ start: id }))
        const trace = await execute(p, mode, route)
        console.log(JSON.stringify({ id, trace }))
    }
}
