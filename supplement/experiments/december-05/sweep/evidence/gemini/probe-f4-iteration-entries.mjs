import assert from "node:assert/strict"
import * as api from "../../checkouts/gemini/src/index.js"
import { OrderedThenable, ready, rejected } from "../../checkouts/gemini/test/ordered-thenable.js"

const {
    Chain, CHAIN_MODE, Execution,
    import: importValue, export: exportValue, run, iterate, enter,
    assignPath, lookupPath, poisonPath, repairPath, appendMissingOutput,
    hasError, getErrors, isPoisoned, isPoisonError, createPoisonError, ERROR_KIND,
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
        return { settled: true, status: "sync", value: v }
    const s = { settled: false, status: "pending", value: undefined, reason: undefined }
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

// F4.1: Bounded unordered window (B=1) + skip credits + appendMissingOutput (streaming & Complete targets) + all 7 metadata fields
await test("F4.1 B=1 unordered skip credit, appendMissingOutput, metadata on [StructErr, B]", async () => {
    const { op, fatals } = makeCtx("f4.1")
    const errSkip = new Error("skip-0")
    const src = new Chain(["X"], op("src"), CHAIN_MODE.Unordered)
    run(src, [], "fill", ["Y", 0, rejected(errSkip)], op("sf"), { mutationScopeDepth: 0 })
    run(src, [], "push", ["B"], op("sp"), { mutationScopeDepth: 0 })

    const streamOut = new Chain([], op("sout"), CHAIN_MODE.Unordered)
    const compOut = new Chain([], op("cout"), CHAIN_MODE.Complete)
    let f = 0, r = 1
    const skips = []
    const cur = iterate(src, [], op("cur"), {
        windowEnd: r,
        metadata: ["index0", "index", "first", "length", "last", "revindex0", "revindex"],
        onSkip(first, end, cause, count, markers) {
            skips.push({ first, end, cause, count })
            appendMissingOutput(streamOut, cause, op("amo-s"), markers)
            appendMissingOutput(compOut, cause, op("amo-c"), markers)
            r += count
            cur.setWindow(f, r)
        },
    })

    const step0 = await cur.next()
    assert.equal(step0.done, false)
    assert.equal(await exportValue(step0.value, [], op("ev0")), "B")
    assert.equal(skips.length, 1)
    assert.equal(skips[0].count, 1)
    assert.equal(await step0.index, 1)
    assert.equal(await step0.metadata.index0, 1)
    assert.equal(await step0.metadata.index, 2)
    assert.equal(await step0.metadata.first, false)
    assert.equal(await step0.metadata.length, 2)
    assert.equal(await step0.metadata.last, true)
    assert.equal(await step0.metadata.revindex0, 0)
    assert.equal(await step0.metadata.revindex, 1)

    // Push B into streamOut & compOut
    const sPushLen = await run(streamOut, [], "push", ["B"], op("ps"), { mutationScopeDepth: 0 })
    assert.equal(sPushLen, 2, "streaming target has [marker, B]")
    assert.equal(await isPoisoned(streamOut, [0], op("so0")), true)
    assert.equal(await lookupPath(streamOut, [1], op("so1")), "B")
    const cPushRes = await run(compOut, [], "push", ["B"], op("pc"), { mutationScopeDepth: 0 })
    assert.equal(isPoisonError(cPushRes), true, "Complete target blocked by missing output")
    await repairPath(compOut, [], op("repc"))
    assert.deepEqual(await exportValue(compOut, [], op("ec")), [])

    // Terminal step rejects with errSkip
    let termErr
    try { await cur.next() } catch (e) { termErr = e }
    assert.equal(isPoisonError(termErr) && termErr.cause === errSkip, true)
    assert.equal(fatals.length, 0)
})

// F4.2: Compressed copyWithin skip at B=1 with pending cause: B progresses & streaming push returns 3 BEFORE pStart settles!
await test("F4.2 compressed copyWithin skip at B=1 with pending pStart: B runs before pStart settles", async () => {
    for (const startVal of [0, 1, "reject"]) {
        const { op, fatals } = makeCtx(`f4.2-${startVal}`)
        const eE = new Error("E-err"), eF = new Error("F-err"), eP = new Error("P-err")
        const a = new Chain(["x"], op("a"), CHAIN_MODE.Unordered)
        run(a, [], "fill", ["_", 0, rejected(eE)], op("fE"), { mutationScopeDepth: 0 })
        const b = new Chain(["y"], op("b"), CHAIN_MODE.Unordered)
        run(b, [], "fill", ["_", 0, rejected(eF)], op("fF"), { mutationScopeDepth: 0 })
        const arr = new Chain(run(a, [], "concat", [lookupPath(b, [], op("lb")), ["B"]], op("cat"), {}), op("arr"), CHAIN_MODE.Unordered)
        const pStart = new OrderedThenable()
        run(arr, [], "copyWithin", [0, pStart, 2], op("cw"), { mutationScopeDepth: 0 })

        const streamOut = new Chain([], op("sout"), CHAIN_MODE.Unordered)
        const compOut = new Chain([], op("cout"), CHAIN_MODE.Complete)
        let r = 1
        let skippedTotal = 0
        const cur = iterate(arr, [], op("cur"), {
            windowEnd: r,
            onSkip(first, end, cause, count, markers) {
                skippedTotal += count
                appendMissingOutput(streamOut, cause, op("amo-s"), markers)
                appendMissingOutput(compOut, cause, op("amo-c"), markers)
                r += count
                cur.setWindow(0, r)
            },
        })

        // Pull B BEFORE pStart settles!
        const sB = probe(cur.next())
        await flush()
        assert.equal(sB.settled && sB.status === "fulfilled" && !sB.value.done, true, `start=${startVal}: B must be delivered while pStart pending`)
        assert.equal(skippedTotal, 2, "both obstructed slots credited while pStart pending")
        assert.equal(await exportValue(sB.value.value, [], op("evB")), "B")
        const pushLen = probe(run(streamOut, [], "push", ["B"], op("pushB"), { mutationScopeDepth: 0 }))
        await flush()
        assert.equal(pushLen.settled && pushLen.value === 3, true, "streaming target push returns 3 while pStart pending")

        // Terminal exhaustion waits for pStart to know exact causes
        const term = probe(cur.next())
        await flush()
        assert.equal(term.settled, false, "terminal rejection waits for pStart cause")

        if (startVal === "reject") pStart.reject(eP)
        else pStart.resolve(startVal)
        await flush()

        assert.equal(term.status, "rejected")
        const causes = term.reason.errors ? term.reason.errors.map(e => e.cause) : [term.reason.cause]
        const s0 = await lookupPath(streamOut, [0], op("so0"))
        const s1 = await lookupPath(streamOut, [1], op("so1"))
        const cErr = await getErrors(compOut, [], op("cge"))
        assert.equal(s1.cause, eF)
        if (startVal === 0) {
            assert.equal(s0.cause, eE)
            assert.equal(cErr.cause, eE, "Complete target gets first owed cause E")
            assert.equal(causes.includes(eE) && causes.includes(eF), true)
        } else if (startVal === 1) {
            assert.equal(s0.cause, eF)
            assert.equal(cErr.cause, eF, "Complete target gets first owed cause F")
            assert.equal(causes.includes(eF) && !causes.includes(eE), true)
        } else {
            assert.equal(s0.cause, eP)
            assert.equal(cErr.cause, eP)
            assert.equal(causes.includes(eP) && causes.includes(eF), true)
        }
        assert.equal(fatals.length, 0)
    }
})

// F4.3: Bounded window B=2 on ["old"].splice!(pStart, 1, "new"), trim [1,2) finishes pull; return() synchronously inside onSkip!
await test("F4.3 window trim on splice!(p,1,'new') + synchronous return() inside onSkip", async () => {
    const { op, fatals } = makeCtx("f4.3")
    const pStart = new OrderedThenable()
    const c = new Chain(["old"], op("c"), CHAIN_MODE.Unordered)
    run(c, [], "splice", [pStart, 1, "new"], op("sp"), { mutationScopeDepth: 0 })
    const cur = iterate(c, [], op("cur"), { windowEnd: 2 })
    const s0 = probe(cur.next())
    await flush()
    assert.equal(s0.settled && !s0.value.done, true, "window [0,2) delivers 'new' immediately")
    assert.equal(await exportValue(s0.value.value, [], op("ev")), "new")

    const s1 = probe(cur.next())
    await flush()
    assert.equal(s1.settled, false)
    pStart.resolve(0)
    await flush()
    assert.equal(await s0.value.index, 0)
    cur.setWindow(1, 2)
    await flush()
    assert.equal(s1.settled && s1.value.done === true, true, "trimming to [1,2) finishes outstanding pull when 'old' deleted")

    // Synchronous return() inside onSkip during active next()
    const e1 = new Error("s1"), e2 = new Error("s2")
    const a1 = new Chain(["a"], op("a1"), CHAIN_MODE.Unordered)
    run(a1, [], "fill", ["_", 0, rejected(e1)], op("fa1"), { mutationScopeDepth: 0 })
    const a2 = new Chain(["b"], op("a2"), CHAIN_MODE.Unordered)
    run(a2, [], "fill", ["_", 0, rejected(e2)], op("fa2"), { mutationScopeDepth: 0 })
    const both = new Chain(run(a1, [], "concat", [lookupPath(a2, [], op("la2")), ["GOOD"]], op("cb"), {}), op("both"), CHAIN_MODE.Unordered)
    let skipCalls = 0, retPromise
    const curSkip = iterate(both, [], op("cur-skip"), {
        onSkip() {
            skipCalls++
            if (skipCalls === 1) retPromise = curSkip.return()
        },
    })
    const activePull = await curSkip.next()
    const retVal = await retPromise
    assert.equal(retVal.done, true, "sync return() inside onSkip returns { done: true }")
    assert.equal(activePull.done, false, "already-issued pull still finishes delivering GOOD")
    assert.equal(await exportValue(activePull.value, [], op("evg")), "GOOD")
    // Subsequent next() returns done immediately because cursor closed
    assert.equal((await curSkip.next()).done, true)
    assert.equal(fatals.length, 0)
})

// F4.4: Open & nested push-only enter with bounded optional append + metadata + later parent command + Complete gate
await test("F4.4 open & nested push-only enter, bounded optional append, metadata, later parent push, Complete vs Unordered", async () => {
    const { op, fatals } = makeCtx("f4.4")
    const gateOuter = new OrderedThenable()
    const gateInner = new OrderedThenable()

    // Unordered: bounded open entry (maximumCount: 1) + later parent push("B") -> B is immediately deliverable with last=true, revindex0=0!
    const u = new Chain([], op("u"), CHAIN_MODE.Unordered)
    enter(u, [], op("ent-u"), { mayPoisonScope: false, maximumCount: 1 }, async entered => {
        // Nested push-only enter inherits remainingCount=1!
        enter(entered, [], op("ent-u-inner"), { mayPoisonScope: false, maximumCount: 1 }, async inner => {
            const add = await gateInner
            if (add) run(inner, [], "push", ["A"], op("pu-a"), { mutationScopeDepth: 0 })
        })
        await gateOuter
    })
    run(u, [], "push", ["B"], op("pu-b"), { mutationScopeDepth: 0 })

    const curU = iterate(u, [], op("cur-u"), {
        windowEnd: 2,
        metadata: ["index0", "index", "first", "last", "revindex0", "revindex", "length"],
    })
    const stepB = probe(curU.next())
    await flush()
    assert.equal(stepB.settled && !stepB.value.done, true, "Unordered B delivered immediately behind bounded open entry")
    assert.equal(await exportValue(stepB.value.value, [], op("ev-b")), "B")
    assert.equal(stepB.value.metadata.last, true, "B.metadata.last is synchronously true")
    assert.equal(stepB.value.metadata.revindex0, 0, "B.metadata.revindex0 is synchronously 0")
    assert.equal(stepB.value.metadata.revindex, 1, "B.metadata.revindex is synchronously 1")
    const idxB = probe(stepB.value.metadata.index0)
    const lenB = probe(stepB.value.metadata.length)
    await flush()
    assert.equal(idxB.settled, false, "B.index0 waits for open nested entry")
    assert.equal(lenB.settled, false, "B.length waits for open nested entry")

    // Close cursor AND clear source chain u — delivered B's pending metadata MUST still settle!
    await curU.return()
    assignPath(u, [], null, op("clear-u"))
    // Close outer FIRST while inner stays open — idxB must STILL wait for inner!
    gateOuter.resolve()
    await flush()
    assert.equal(idxB.settled, false, "closing outer while nested issuer open still holds B.index0")
    gateInner.resolve(true)
    await flush()
    assert.equal(idxB.value, 1, "B.index0 resolves to 1 after nested push(A) even after cursor close & source clear")
    assert.equal(lenB.value, 2, "B.length resolves to 2")

    // Opposite control: Complete mode with mayEmitMissingOutput: true gates outside consumer until entry closes!
    const gateC = new OrderedThenable()
    const comp = new Chain(["PRE"], op("comp"), CHAIN_MODE.Complete)
    enter(comp, [], op("ent-c"), { mayPoisonScope: false, maximumCount: 1, mayEmitMissingOutput: true }, async entered => {
        // Private read inside entry works immediately without waiting on enclosing entry!
        assert.equal(await lookupPath(entered, [0], op("priv-0")), "PRE")
        await gateC
        run(entered, [], "push", ["POST"], op("pc-post"), { mutationScopeDepth: 0 })
    })
    const outRead = probe(lookupPath(comp, [0], op("out-0")))
    await flush()
    assert.equal(outRead.settled, false, "Complete mode gates outside read while open entry mayEmitMissingOutput")
    gateC.resolve()
    await flush()
    assert.equal(outRead.value, "PRE")
    assert.deepEqual(await exportValue(comp, [], op("exp-c")), ["PRE", "POST"])
    assert.equal(fatals.length, 0)
})

// F4.5: Two cursor speeds, self-modifying source, pending/poisoned payloads, healthy hole binding, NotIterable, early return before pull
await test("F4.5 two cursor speeds, self-modifying source, payload poison vs hole, NotIterable, early close", async () => {
    const { op, fatals } = makeCtx("f4.5")
    const pPay = new OrderedThenable()
    const ePay = createPoisonError(new Error("pay-err"), op("epay"), ERROR_KIND.OperationInputFailed)
    const raw = new Array(4)
    raw[0] = pPay
    raw[2] = ePay
    raw[3] = "D"
    const c = new Chain(importValue(raw, op("iraw")), op("c"), CHAIN_MODE.Sequential)
    const fast = iterate(c, [], op("fast"), { metadata: ["length", "last"] })
    const slow = iterate(c, [], op("slow"), { metadata: ["length", "last"] })

    // Fast cursor pulls all 4 steps immediately (without awaiting pPay!) while mutating live source after step 0!
    const f0 = await fast.next()
    assert.equal(f0.done, false)
    assert.equal(f0.metadata.length, 4)
    // Self-modify live source: overwrite index 3 and push "EXTRA"
    assignPath(c, [3], "MUTATED", op("mut3"))
    run(c, [], "push", ["EXTRA"], op("pu-ex"), { mutationScopeDepth: 0 })

    const f1 = await fast.next() // hole -> present undefined binding!
    const f2 = await fast.next() // ordinary payload poison -> delivered in elemChain!
    const f3 = await fast.next() // captured "D", NOT "MUTATED"!
    assert.equal(f3.metadata.length, 4, "live push cannot change captured length")
    assert.equal(f3.metadata.last, true)
    assert.equal((await fast.next()).done, true)

    assert.equal(await exportValue(f1.value, [], op("ef1")), undefined)
    assert.equal(await isPoisoned(f1.value, [], op("ipf1")), false)
    assert.equal(await isPoisoned(f2.value, [], op("ipf2")), true)
    assert.equal(await lookupPath(f2.value, [], op("lf2")), ePay)
    assert.equal(await exportValue(f3.value, [], op("ef3")), "D")

    // Slow cursor starts AFTER fast finished and source mutated — still sees original 4 items!
    const sVals = []
    for (;;) {
        const st = await slow.next()
        if (st.done) break
        sVals.push(st.value)
    }
    assert.equal(sVals.length, 4)
    pPay.resolve("P_VAL")
    assert.equal(await exportValue(sVals[0], [], op("es0")), "P_VAL")
    assert.equal(await exportValue(sVals[1], [], op("es1")), undefined)
    assert.equal(await lookupPath(sVals[2], [], op("ls2")), ePay)
    assert.equal(await exportValue(sVals[3], [], op("es3")), "D")

    // Non-Array source rejects with NotIterable
    const nonArr = new Chain({ x: 1 }, op("na"), CHAIN_MODE.Unordered)
    const curNa = iterate(nonArr, [], op("cur-na"))
    let naErr
    try { await curNa.next() } catch (e) { naErr = e }
    assert.equal(isPoisonError(naErr) && naErr.kind === ERROR_KIND.NotIterable, true)

    // Early return() before any pull on pending failing source -> no unhandled rejection, returns done
    const pFail = new OrderedThenable()
    const failSrc = new Chain(pFail, op("fs"), CHAIN_MODE.Unordered)
    const curEarly = iterate(failSrc, [], op("cur-early"))
    assert.equal((await curEarly.return()).done, true)
    assert.equal((await curEarly.return()).done, true)
    assert.equal((await curEarly.next()).done, true)
    pFail.reject(new Error("ignored-after-close"))
    await flush()
    assert.equal(fatals.length, 0)
})

const failed = results.filter(r => !r.pass)
console.log(`\nF4 Summary: ${results.length - failed.length}/${results.length} passed`)
if (failed.length) process.exit(1)
