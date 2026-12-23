// Optional observation pass. No invented view implementation. These are compiled
// programs using the sibling checkout's own public environment and its own filters.
import { execFileSync } from "node:child_process"
import { pathToFileURL, fileURLToPath } from "node:url"
import { resolve } from "node:path"
import { setImmediate as drain } from "node:timers/promises"

const answer = v => v === undefined ? { $: "undefined" } :
    typeof v === "number" && !Number.isFinite(v) ? { $: String(v) } : v
const failure = e => ({ failed: e.kind || e.name, cause: (e.description || e.message).split("\n")[0],
    line: e.lineno, column: e.colno, label: e.label })
const attempt = async call => {
    try { return answer(await call()) }
    catch (e) { return failure(e) }
}

const expressions = [
    ["mixed", "x + s", 1], ["text", "x ~ s", 1],
    ["opposites", "x + y", Infinity, -Infinity], ["product", "x * y", 0, Infinity],
    ["nan", "x + 1", NaN], ["unsafe", "x + 1", Number.MAX_SAFE_INTEGER],
    ["int-string", "x | int(1)", "23"], ["int-fraction", "x | int(1)", 2.75],
    ["int-parse", "x | int(1, 16)", "ff"], ["int-variable", "x | int(y)", "bad", 9],
    ["int-override", "x | int(1)", 23, 1, "int"], ["int-reject", "x | int(1)"],
    ["int-override-reject", "x | int(1)", undefined, 1, "int"],
    ["number", "x | number(1)", 23], ["string", "x | string", [1, 2]],
    ["template-default", "x | string('none')", false],
    ["propagation", "x + 1"], ["filter", "x | prefix", 23, 1, "prefix"],
    ["same-spelling", "x | ordered", 23, 1, "ordered"],
    ["complete-reject", "x | complete", undefined, 1, "complete"]
]

async function runExpression(env, script, [id, expression, x, y, override], kind) {
    const code = script ? "return " + expression : "{{ " + expression + " }}"
    const calls = []
    if (override) env.addFilter(override, (...args) => { calls.push(args); return "custom" })
    const gate = Promise.withResolvers()
    gate.promise.catch(() => {})
    const reject = x === undefined
    const supply = () => reject ? gate.reject(new Error("input E")) : gate.resolve(x)
    const ctx = { s: "2", x: kind === "ready" && !reject ? x : gate.promise, y }
    if (kind === "ready") supply()
    let answer = { $: "pending" }
    const result = attempt(() => script ? env.renderScriptString(code, ctx) : env.renderTemplateString(code, ctx))
        .then(v => { answer = v })
    await drain()
    const before = { answer, calls: calls.length }
    if (kind === "held") supply()
    await result
    return { id: [script ? "script" : "template", id, kind].join("-"), code, before, answer, calls }
}

async function runLoop(env, script, pace, kind) {
    const command = pace === "each" ? (script ? "each" : "asyncEach") : "for"
    const end = pace === "each" ? "endeach" : "endfor"
    const suffix = typeof pace === "number" ? " of " + pace : ""
    const source = kind === "direct" || kind === "reverse" ? "items" : "items | prefix"
    const loop = command + " x in saved" + suffix
    const body = "see(x, loop.index0, loop.length, loop.last)"
    const code = script ? ["var saved = " + source, "text out", loop, "out(" + body + ")",
        ...pace === "each" ? [] : ["else", "out(empty())"], end, "return out.snapshot()"].join("\n") :
        "{% set saved = " + source + " %}{% " + loop + " %}{{ " + body + " }}{% else %}{{ empty() }}{% " + end + " %}"
    const seen = [], first = Promise.withResolvers(), second = Promise.withResolvers()
    let calls = 0, pulls = 0
    const ctx = {
        items: kind === "empty" ? [] : kind === "reverse" ? [first.promise, second.promise] : ["H", "T"],
        see(x, index, length, last) { seen.push([x, index, answer(length), last]); return x },
        empty() { seen.push("else"); return "empty" }
    }
    env.addFilter("prefix", items => {
        calls++
        if (kind === "throw") throw new Error("source E")
        if (kind === "generator" || kind === "generator-throw") return (async function* () {
            for (const item of items) {
                pulls++
                if (kind === "generator-throw" && item === "T") throw new Error("iterator F")
                yield item
            }
        })()
        return items
    })
    const result = attempt(() => script ? env.renderScriptString(code, ctx) : env.renderTemplateString(code, ctx))
    let reverse
    if (kind === "reverse") {
        second.resolve("T")
        await drain()
        reverse = seen.slice()
        first.resolve("H")
    }
    const output = await result
    return { id: [script ? "script" : "template", "loop", pace, kind].join("-"),
        code, reverse, seen, calls, pulls, output }
}

// Observe two different questions with the companion's actual compiler.
// Resumed callbacks can run early. Ordered text writes and the first visible
// return go through the runtime command machinery, independent of those calls.
async function control(env, pace, first, exit) {
    const loop = pace === "each" ? "each" : "for"
    const start = loop + " item in items" + (typeof pace === "number" ? " of " + pace : "")
    const code = [...exit ? [] : ["text out"], start,
        exit ? "return see(item)" : "out(see(item))", "end" + loop,
        exit ? 'return "empty"' : "return out.snapshot()"].join("\n")
    const held = [Promise.withResolvers(), Promise.withResolvers()]
    const seen = [], items = held.map(h => h.promise)
    const result = attempt(() => env.renderScriptString(code, { items, see(value) { seen.push(value); return value } }))
    let returned = false
    result.then(() => { returned = true })
    const release = i => held[i].resolve(i ? "T" : "H")
    release(first)
    await drain()
    const before = { seen: seen.slice(), returned }
    release(1 - first)
    const output = await result
    await drain()
    return { id: ["control", pace, first, exit ? "return" : "write"].join("-"), code, before, seen, output }
}

export async function companion(directory = fileURLToPath(new URL("../../../cascada/", import.meta.url))) {
    const cwd = resolve(directory)
    const git = (...args) => execFileSync("git", ["-c", "safe.directory=" + cwd.replaceAll("\\", "/"), ...args],
        { cwd, encoding: "utf8", windowsHide: true }).trim()
    const revision = git("rev-parse", "HEAD"), dirty = git("status", "--porcelain")
    const { AsyncEnvironment } = await import(pathToFileURL(resolve(cwd, "src/environment/environment.js")))
    const expressionsRun = [], loops = []
    for (const script of [true, false]) {
        for (const expression of expressions) for (const kind of ["ready", "held"])
            expressionsRun.push(await runExpression(new AsyncEnvironment(), script, expression, kind))
        for (const pace of ["for", "each", 1, 2])
            for (const kind of ["direct", "array", "generator", "reverse", "throw", "empty", "generator-throw"])
                loops.push(await runLoop(new AsyncEnvironment(), script, pace, kind))
    }
    const controls = []
    for (const pace of ["for", "each", 1, 2]) for (const first of [0, 1]) for (const exit of [false, true])
        controls.push(await control(new AsyncEnvironment(), pace, first, exit))
    return { revision, dirty, expressions: expressionsRun, loops, controls }
}
