import assert from "node:assert/strict"
import * as api from "../../checkouts/gemini/src/index.js"
import { OrderedThenable, ready, rejected } from "../../checkouts/gemini/test/ordered-thenable.js"

const {
    Chain, CHAIN_MODE, Execution,
    import: importValue, export: exportValue, run, iterate,
    assignPath, deletePath, lookupPath, lookupPathForExpression,
    capturePath, poisonPath, repairPath,
    hasError, getErrors, isPoisoned, isPoisonError, isPoisonedValue,
    createPoisonError, ERROR_KIND,
} = api

function makeCtx(tag) {
    const fatals = []
    const execution = new Execution(e => fatals.push(e))
    return {
        execution, fatals,
        op: name => ({ execution, errorContext: { source: `${tag}:${name}` } }),
    }
}

async function flush(n = 30) {
    for (let i = 0; i < n; i++) await Promise.resolve()
    await new Promise(r => setImmediate(r))
    for (let i = 0; i < n; i++) await Promise.resolve()
}

function probe(v) {
    if (v === null || (typeof v !== "object" && typeof v !== "function") || typeof v.then !== "function")
        return { settled: true, sync: true, status: "sync", value: v }
    const s = { settled: false, sync: false, status: "pending", value: undefined, reason: undefined }
    v.then(val => { s.settled = true; s.status = "fulfilled"; s.value = val },
        err => { s.settled = true; s.status = "rejected"; s.reason = err })
    return s
}

const results = []
async function test(name, fn) {
    try {
        await fn()
        results.push({ name, pass: true })
        console.log(`PASS: ${name}`)
    } catch (err) {
        results.push({ name, pass: false, error: err })
        console.error(`FAIL: ${name}\n  ${err.stack || err}`)
    }
}

// 1. Hole vs present undefined vs payload Error vs flagged hole vs permanent structural Error
await test("F1.1 hole vs undefined vs payloadError vs flaggedHole vs structuralError", async () => {
    const { op, fatals } = makeCtx("f1.1")
    const ePayload = createPoisonError(new Error("payload-e"), op("ep"), ERROR_KIND.OperationInputFailed)
    const eFlag = createPoisonError(new Error("flag-e"), op("ef"), ERROR_KIND.OperationInputFailed)
    const eStruct = new Error("struct-e")

    // Build sparse array [ <hole>, undefined, ePayload, <flagged hole>, <structuralError> ]
    const raw = new Array(5)
    raw[1] = undefined
    raw[2] = ePayload
    raw[4] = "victim"
    const c = new Chain(importValue(raw, op("imp")), op("c"), CHAIN_MODE.Sequential)
    // Poison hole at index 3 via poisonPath -> flagged hole
    poisonPath(c, [3], eFlag, op("poison-hole"))
    // Structural error at index 4 via failed fill(X, 4, rejected)
    run(c, [], "fill", ["X", 4, rejected(eStruct)], op("struct-fill"), { mutationScopeDepth: 0 })

    // Shallow isPoisoned on each slot
    assert.equal(await isPoisoned(c, [], op("ip-root")), false)
    assert.equal(await isPoisoned(c, [0], op("ip-0")), false, "clean hole is not poisoned")
    assert.equal(await isPoisoned(c, [1], op("ip-1")), false, "present undefined is not poisoned")
    assert.equal(await isPoisoned(c, [2], op("ip-2")), true, "payload Error is poisoned")
    assert.equal(await isPoisoned(c, [3], op("ip-3")), true, "flagged hole is poisoned")
    assert.equal(await isPoisoned(c, [4], op("ip-4")), true, "structural Error is poisoned")
    assert.equal(await hasError(c, [], op("he-root")), true)

    // Lookups
    assert.equal(await lookupPath(c, [0], op("l0")), undefined)
    assert.equal(await lookupPath(c, [1], op("l1")), undefined)
    assert.equal(isPoisonError(await lookupPath(c, [2], op("l2"))), true)
    assert.equal(isPoisonError(await lookupPath(c, [3], op("l3"))), true)
    assert.equal(isPoisonError(await lookupPath(c, [4], op("l4"))), true)

    // Snapshot before repair
    const snapBefore = capturePath(c, [], op("snap"))

    // Repair flagged hole [3] -> clears status, preserves ABSENCE
    assert.equal(await repairPath(c, [3], op("rep-3")), undefined)
    assert.equal(await isPoisoned(c, [3], op("ip-3-after")), false)
    // Repair payload Error [2] -> leaves Error unchanged
    assert.equal(await repairPath(c, [2], op("rep-2")), undefined)
    assert.equal(await isPoisoned(c, [2], op("ip-2-after")), true)
    // Repair structural Error [4] -> leaves Error unchanged
    assert.equal(await repairPath(c, [4], op("rep-4")), undefined)
    assert.equal(await isPoisoned(c, [4], op("ip-4-after")), true)

    // Verify hole absence at [0] and repaired [3], present undefined at [1]
    const cleanCopy = new Chain(run(c, [], "slice", [0, 4], op("sl"), {}), op("cc"), CHAIN_MODE.Sequential)
    assignPath(cleanCopy, [2], "fixed", op("fix2"))
    const exp = await exportValue(cleanCopy, [], op("exp-cc"))
    assert.equal(0 in exp, false, "index 0 must stay hole")
    assert.equal(1 in exp, true, "index 1 must stay present undefined")
    assert.equal(exp[1], undefined)
    assert.equal(2 in exp, true)
    assert.equal(3 in exp, false, "repaired flagged hole at 3 must stay hole")

    // Earlier snapshot still sees flag at [3]
    assert.equal(await isPoisoned(snapBefore, [3], op("snap-ip-3")), true)
    assert.equal(fatals.length, 0)
})

// 2. Delete flagged hole advances identity vs delete clean hole preserves identity (opposite control)
await test("F1.2 delete flagged hole advances identity vs delete clean hole preserves identity", async () => {
    const { op, fatals } = makeCtx("f1.2")
    const eFlag = createPoisonError(new Error("fh"), op("ef"), ERROR_KIND.OperationInputFailed)

    // Flagged hole case
    const a1 = new Chain(importValue(new Array(2), op("i1")), op("a1"), CHAIN_MODE.Sequential)
    poisonPath(a1, [0], eFlag, op("p0"))
    const snap1 = capturePath(a1, [], op("s1"))
    deletePath(a1, [0], op("d0"))
    assert.equal(await isPoisoned(a1, [0], op("ip0")), false, "delete clears flagged hole")
    const pair1 = new Chain([lookupPath(snap1, [], op("ls1")), lookupPath(a1, [], op("la1"))], op("p1"), CHAIN_MODE.Unordered)
    // Compare identity via includes on snap1 vs a1 (must be false because delete of flagged hole was effective!)
    const box1 = new Chain([lookupPath(snap1, [], op("b1"))], op("box1"), CHAIN_MODE.Complete)
    const same1 = await run(box1, [], "includes", [lookupPath(a1, [], op("q1"))], op("inc1"), {})
    assert.equal(same1, false, "deleting flagged hole MUST advance identity")

    // Opposite control: delete clean hole preserves identity!
    const a2 = new Chain(importValue(new Array(2), op("i2")), op("a2"), CHAIN_MODE.Sequential)
    const snap2 = capturePath(a2, [], op("s2"))
    deletePath(a2, [0], op("d0-clean"))
    const box2 = new Chain([lookupPath(snap2, [], op("b2"))], op("box2"), CHAIN_MODE.Complete)
    const same2 = await run(box2, [], "includes", [lookupPath(a2, [], op("q2"))], op("inc2"), {})
    assert.equal(same2, true, "deleting clean hole MUST preserve identity")
    assert.equal(fatals.length, 0)
})

// 3. Pending delete of ordinary slot below MAX: lookup/at return undefined while iterate waits on membership; identity follows presence
await test("F1.3 delete slot with pending membership: lookup/at sync undefined, iterate waits, identity tracks presence", async () => {
    for (const delVal of [0, 1]) {
        const { op, fatals } = makeCtx(`f1.3-d${delVal}`)
        const pDel = new OrderedThenable()
        const c = new Chain(["A"], op("c"), CHAIN_MODE.Sequential)
        run(c, [], "splice", [0, pDel], op("sp"), { mutationScopeDepth: 0 })
        const beforeDel = capturePath(c, [], op("before"))
        deletePath(c, [0], op("del0"))
        const afterDel = capturePath(c, [], op("after"))

        const l0 = probe(lookupPath(c, [0], op("l0")))
        const at0 = probe(run(c, [], "at", [0], op("at0"), {}))
        const cur = iterate(c, [], op("cur"))
        const step0 = probe(cur.next())
        const box = new Chain([lookupPath(beforeDel, [], op("lb"))], op("box"), CHAIN_MODE.Sequential)
        const sameId = probe(run(box, [], "includes", [lookupPath(afterDel, [], op("la"))], op("id"), {}))
        await flush()

        assert.equal(l0.settled && l0.value === undefined, true, `del=${delVal}: lookupPath([0]) must return undefined immediately`)
        assert.equal(at0.settled && at0.value === undefined, true, `del=${delVal}: at(0) must return undefined immediately`)
        assert.equal(step0.settled, false, `del=${delVal}: iterate must wait on membership`)
        assert.equal(sameId.settled, false, `del=${delVal}: identity must wait on prior presence`)

        pDel.resolve(delVal)
        await flush()

        const s0 = await step0.value
        if (delVal === 0) {
            // Length was 1, slot 0 was present -> delete was effective -> identity changed; iterate yields 1 hole (undefined)
            assert.equal(s0.done, false)
            assert.equal(await exportValue(s0.value, [], op("e0")), undefined)
            assert.equal((await cur.next()).done, true)
            assert.equal(sameId.value, false, "del=0: deleting present slot must advance identity")
        } else {
            // Length was 0, slot 0 was absent -> delete was no-op -> identity preserved; iterate is done immediately
            assert.equal(s0.done, true)
            assert.equal(sameId.value, true, "del=1: deleting absent slot must preserve identity")
        }
        assert.equal(fatals.length, 0)
    }
})

// 4. Truncating length over pending splice + superseding write + older snapshot
await test("F1.4 length=2 over pending splice(1,p), superseding write, older snapshot", async () => {
    for (const outcome of ["zero", "one", "reject", "never"]) {
        const { op, fatals } = makeCtx(`f1.4-${outcome}`)
        const pDel = new OrderedThenable()
        const c = new Chain(["A", "B"], op("c"), CHAIN_MODE.Sequential)
        run(c, [], "splice", [1, pDel], op("sp"), { mutationScopeDepth: 0 })
        const snapBeforeTrunc = capturePath(c, [], op("snap"))
        assignPath(c, ["length"], 2, op("len2"))
        const snapAfterTrunc = capturePath(c, [], op("snap2"))

        // Check length=2 and index 0 immediately while pDel is pending
        assert.equal(await lookupPath(snapAfterTrunc, ["length"], op("l-len")), 2)
        assert.equal(await lookupPath(snapAfterTrunc, [0], op("l-0")), "A")
        const l1 = probe(lookupPath(snapAfterTrunc, [1], op("l-1")))
        await flush()
        assert.equal(l1.settled, false, "index 1 must wait on pDel")

        // Supersede index 1 on c -> immediately readable even if pDel never settles!
        assignPath(c, [1], "SUPER", op("sup1"))
        assert.equal(await lookupPath(c, [1], op("l-sup1")), "SUPER")
        assert.deepEqual(await exportValue(c, [], op("exp-sup")), ["A", "SUPER"])

        if (outcome === "zero") {
            pDel.resolve(0)
            await flush()
            assert.equal(l1.value, "B")
            const exp2 = await exportValue(snapAfterTrunc, [], op("exp2"))
            assert.deepEqual(exp2, ["A", "B"])
            assert.deepEqual(await exportValue(snapBeforeTrunc, [], op("exp1")), ["A", "B"])
        } else if (outcome === "one") {
            pDel.resolve(1)
            await flush()
            assert.equal(l1.value, undefined)
            const exp2 = await exportValue(snapAfterTrunc, [], op("exp2"))
            assert.equal(exp2.length, 2)
            assert.equal(0 in exp2, true)
            assert.equal(1 in exp2, false, "pDel=1 then length=2 leaves index 1 as hole")
            assert.deepEqual(await exportValue(snapBeforeTrunc, [], op("exp1")), ["A"])
        } else if (outcome === "reject") {
            pDel.reject(new Error("sp-fail"))
            await flush()
            assert.equal(isPoisonError(l1.value), true)
            assert.equal(await isPoisoned(snapAfterTrunc, [1], op("ip1")), true)
            assert.equal(await isPoisoned(c, [1], op("ip-sup1")), false, "superseded slot stays healthy")
        }
        assert.equal(fatals.length, 0)
    }
})

// 5. Explicit length assignment failure + scope (default vs root) + sibling write + repair across ALL 3 modes
await test("F1.5 invalid/pending length assignment scope & sibling write & repair across 3 modes", async () => {
    for (const [mName, mode] of [["Complete", CHAIN_MODE.Complete], ["Sequential", CHAIN_MODE.Sequential], ["Unordered", CHAIN_MODE.Unordered]]) {
        for (const rootScope of [false, true]) {
            const { op, fatals } = makeCtx(`f1.5-${mName}-root${rootScope}`)
            const pLen = new OrderedThenable()
            const r = new Chain({ a: [2, 1], tag: 0 }, op("r"), mode)
            const preCur = iterate(r, ["a"], op("pre-cur"))
            // assign r.a.length = pLen with scope 0 (root) or 1 (r.a)
            assignPath(r, ["a", "length"], pLen, op("set-len"), rootScope ? 0 : 1)
            const postCur = iterate(r, ["a"], op("post-cur"))
            const postStep0 = probe(postCur.next())
            // Push X after pending length assignment
            run(r, ["a"], "push", ["X"], op("push-x"), { mutationScopeDepth: rootScope ? 0 : 1 })
            const readAfterPush = probe(lookupPath(r, ["a", 0], op("read-a0")))
            assignPath(r, ["tag"], 9, op("set-tag"))
            const tagBeforeRepair = probe(lookupPath(r, ["tag"], op("tag-before")))
            await flush()

            // Pre-cursor works immediately
            const preS0 = await preCur.next()
            assert.equal(await exportValue(preS0.value, [], op("pre-e0")), 2)
            await preCur.return()

            // Post-cursor and post-push read MUST wait while pLen is pending in ALL 3 modes
            assert.equal(postStep0.settled, false, `${mName}/root=${rootScope}: postCur must wait on length write`)
            assert.equal(readAfterPush.settled, false, `${mName}/root=${rootScope}: read after push must wait on length write`)
            if (rootScope) assert.equal(tagBeforeRepair.settled, false, `${mName}/root=true: sibling tag waits on root-scoped length`)
            else assert.equal(tagBeforeRepair.settled && tagBeforeRepair.value === 9, true, `${mName}/root=false: sibling tag commits immediately`)

            // Reject with invalid length -1
            pLen.resolve(-1)
            await flush()

            assert.equal(postStep0.status, "rejected", `${mName}/root=${rootScope}: postCur rejects on invalid length`)
            assert.equal(isPoisonError(postStep0.reason), true)
            assert.equal(isPoisonError(readAfterPush.value), true)
            if (rootScope) {
                assert.equal(isPoisonError(tagBeforeRepair.value), true)
                await repairPath(r, [], op("rep-r"))
                assert.deepEqual(await exportValue(r, [], op("exp-r")), { a: [2, 1], tag: 0 })
            } else {
                assert.equal(tagBeforeRepair.value, 9)
                await repairPath(r, ["a"], op("rep-a"))
                assert.deepEqual(await exportValue(r, [], op("exp-r")), { a: [2, 1], tag: 9 })
            }
            assert.equal(fatals.length, 0)
        }
    }
})

// 6. Dynamic key resolving to "length", index, invalid key, or poison
await test("F1.6 dynamic key resolving to length / index / invalid / poison + delete length", async () => {
    for (const [label, keyVal] of [["length", "length"], ["index", 1], ["invalid", "foo"], ["reject", null]]) {
        const { op, fatals } = makeCtx(`f1.6-${label}`)
        const pKey = new OrderedThenable()
        const c = new Chain([10, 20, 30], op("c"), CHAIN_MODE.Unordered)
        assignPath(c, [pKey], 1, op("dyn-set"), 0, 0)
        const r0 = probe(lookupPath(c, [0], op("r0")))
        await flush()
        assert.equal(r0.settled, false, `${label}: read must wait while dynamic key could be "length"`)
        if (label === "reject") pKey.reject(new Error("key-boom"))
        else pKey.resolve(keyVal)
        await flush()
        if (label === "length") assert.deepEqual(await exportValue(c, [], op("e")), [10])
        else if (label === "index") assert.deepEqual(await exportValue(c, [], op("e")), [10, 1, 30])
        else {
            assert.equal(isPoisonError(r0.value), true)
            await repairPath(c, [], op("rep"))
            assert.deepEqual(await exportValue(c, [], op("e")), [10, 20, 30])
        }
        assert.equal(fatals.length, 0)
    }
    // delete a.length fails with PropertyValidation
    const { op, fatals } = makeCtx("f1.6-del-len")
    const c = new Chain([1, 2], op("c"), CHAIN_MODE.Unordered)
    const delRes = await deletePath(c, ["length"], op("del-len"), 0)
    assert.equal(isPoisonError(delRes), true)
    assert.equal(delRes.kind, ERROR_KIND.PropertyValidation)
    assert.equal(fatals.length, 0)
})

const failed = results.filter(r => !r.pass)
console.log(`\nF1 Summary: ${results.length - failed.length}/${results.length} passed`)
if (failed.length) process.exit(1)
