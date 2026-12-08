import fs from "node:fs"
import { fmt } from "./lib.mjs"
const receivers = { abcd: () => ["a", "b", "c", "d"], empty: () => [], one: () => ["a"], nest: () => ["a", ["b", ["c", ["d"]]]] }
const tpl = { "[P]": P => [P], "[[P]]": P => [[P]], "P": P => P }
const L = fs.readFileSync(process.argv[2], "utf8").split("\n")
let n = 0, bad = 0
for (const l of L) {
    const m = l.match(/^(\w+)\.(\w+!?)\((.*)\) (Complete|Sequential|Unordered): (.*)$/)
    if (!m) continue
    const [, recv, method0, argText, mode, rest] = m
    const tplName = Object.keys(tpl).find(t => argText.split(",").includes(t) || argText === t)
    if (!tplName) continue
    for (const part of rest.split(" ; ")) {
        const k = part.indexOf("=>"), outcome = JSON.parse(part.slice(0, k) === "undefined" ? "null" : part.slice(0, k)), obs = JSON.parse(part.slice(k + 2))
        if (part.slice(0, k) === '"E"' || JSON.stringify(outcome).includes("E-inner")) continue
        const P = part.slice(0, k) === "undefined" ? undefined : outcome
        const a = receivers[recv]()
        const args = JSON.parse("[" + argText.split(",").map(s => s === tplName ? '"#"' : s).join(",") + "]").map(v => v === "#" ? tpl[tplName](P) : v)
        const method = method0.replace("!", "")
        let res
        try { res = a[method](...args) } catch (e) { res = "THROW " + e.message }
        n++
        const expRes = typeof res === "string" && res.startsWith("THROW") ? res : fmt(method0.endsWith("!") && ["fill", "copyWithin"].includes(method) ? a : res)
        const expRecv = method0.endsWith("!") ? fmt(a) : fmt(receivers[recv]())
        if (expRes !== obs.res || expRecv !== obs.recv) { bad++; console.log(`${recv}.${method0}(${argText}) ${mode} P=${JSON.stringify(P)}: ours res=${obs.res} recv=${obs.recv}; native res=${expRes} recv=${expRecv}`) }
    }
}
console.log(`checked ${n}, ${bad} mismatches`)
