// Compare E1 logs with the written prediction (E1-PREDICTION.md), corrected only
// for the documented external-scope poison (log is poisoned by e1's failed argument).
import fs from "node:fs"
const file = process.argv[2] ?? "logs/e1-full.jsonl"
let mismatches = 0, cases = 0
for (const line of fs.readFileSync(file, "utf8").trim().split("\n")) {
    const o = JSON.parse(line); cases++
    const [mode, timing, outcome, variant] = o.case.split("/")
    const f = o.final, e = o.early
    const fail = outcome === "fail"
    const exp = {}
    exp.spliced = fail ? "E" : "[]"
    exp.nowOther = variant === "live" ? "[Z,B,C]" : "null"
    exp.nowB1 = variant === "live" ? "[A,B,C]" : "null"
    exp.nowTag = "T"
    exp.e0 = "undefined"
    const okItems = "[A,X,B,C]"
    if (!fail) {
        exp.nowItems = okItems; exp.nowB2 = okItems; exp.e1 = "undefined"; exp.e2 = "undefined"
        exp.afterRepairItems = okItems; exp.afterRepairHasError = "false"
    } else if (mode === "Complete") {
        exp.nowItems = "[A,B,C]"; exp.nowB2 = "E"; exp.e1 = "E"
        exp.e2 = "E" // log scope poisoned by e1 (documented); my original prediction was note([A,B,C])
        exp.afterRepairItems = "[A,B,C]"; exp.afterRepairHasError = "false"; exp.lateItems0 = "E"
    } else if (mode === "Sequential") {
        exp.nowItems = "E"; exp.nowB2 = "E"; exp.e1 = "E"; exp.e2 = "E"
        exp.afterRepairItems = "E"; exp.afterRepairHasError = "true"; exp.nowItemSlots = JSON.stringify(["E", "E", "E", "E"])
    } else {
        exp.nowItems = "[A,B,C,X]"; exp.nowB2 = "[A,B,C,X]"; exp.e1 = "undefined"; exp.e2 = "undefined"
        exp.afterRepairItems = "[A,B,C,X]"; exp.afterRepairHasError = "false"; exp.lateItems0 = "A"
    }
    const old = "[A,B,C]"
    let effects
    if (!fail) effects = [old, okItems, okItems]
    else if (mode === "Complete") effects = [old]
    else if (mode === "Sequential") effects = [old]
    else effects = [old, "[A,B,C,X]", "[A,B,C,X]"]
    if (variant === "queued") effects = ["Q", ...effects]
    exp.effects = JSON.stringify(effects)
    exp.fatal = "null"
    // early checkpoints for held timings
    const expEarly = {}
    expEarly.tag = "T"
    if (variant !== "queued") expEarly.effectsAfterE0 = JSON.stringify([old])
    else expEarly.effectsAfterE0 = "[]"
    if (timing === "native" || timing === "ordered") {
        // early reads are issued after the clear in cleared/queued variants
        expEarly.other = variant === "live" ? "[Z,B,C]" : "null"; expEarly.B1 = variant === "live" ? "[A,B,C]" : "null"
        expEarly.spliced = "pending"; expEarly.item0 = "pending"
        if (mode === "Complete") Object.assign(expEarly, { itemsLength: "pending", B2length: "pending", B2includesX: "pending", hasErrorItems: "pending" })
        if (mode === "Sequential") Object.assign(expEarly, { itemsLength: "4", B2length: "4", B2includesX: "pending", hasErrorItems: "pending" })
        if (mode === "Unordered") Object.assign(expEarly, { itemsLength: "4", B2length: "4", B2includesX: "true", hasErrorItems: "false" })
        expEarly.effectsBeforeSettle = variant === "queued" ? "[]" : JSON.stringify([old])
    }
    for (const [k, v] of Object.entries(exp)) if (f[k] !== v) { mismatches++; console.log(`MISMATCH ${o.case} final.${k}: expected ${v} got ${f[k]}`) }
    for (const [k, v] of Object.entries(expEarly)) if (e[k] !== v) { mismatches++; console.log(`MISMATCH ${o.case} early.${k}: expected ${v} got ${e[k]}`) }
}
console.log(`${cases} cases, ${mismatches} mismatches`)
