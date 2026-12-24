import assert from "node:assert/strict"
import * as api from "../../checkouts/gemini/src/index.js"
import { OrderedThenable, ready, rejected } from "../../checkouts/gemini/test/ordered-thenable.js"

const {
    Chain, CHAIN_MODE, Execution,
    import: importValue, export: exportValue, run, iterate, enter,
    assignPath, deletePath, lookupPath, capturePath, repairPath,
    hasError, getErrors, isPoisoned, isPoisonError, ERROR_KIND,
} = api

const MAX_ARRAY_LENGTH = 0xffffffff
const MAX_COUNT = Number.MAX_SAFE_INTEGER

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

async function sameIdentity(chainA, chainB, op, tag) {
    const box = new Chain([lookupPath(chainA, [], op(`box-${tag}`))], op(`boxC-${tag}`), CHAIN_MODE.Complete)
    return await run(box, [], "includes", [lookupPath(chainB, [], op(`q-${tag}`))], op(`inc-${tag}`), {})
}

async function forceGC() {
    for (let i = 0; i < 8; i++) {
        global.gc()
        await new Promise(r => setTimeout(r, 10))
    }
}

function makeFullSparse(head = "HEAD", tail = "TAIL") {
    const a = new Array(MAX_ARRAY_LENGTH)
    a[0] = head
    a[MAX_ARRAY_LENGTH - 1] = tail
    return a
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

// F6.1: Real MAX_ARRAY_LENGTH streaming overflow, reverse loss, unshift+shift loss, bounded slice vs full consumers
await test("F6.1 real MAX_ARRAY_LENGTH streaming overflow, reverse loss, unshift+shift irreversible loss", async () => {
    const { op, fatals } = makeCtx("f6.1")
    const c = new Chain(importValue(makeFullSparse(), op("imp")), op("c"), CHAIN_MODE.Unordered)
    const pushRes = await run(c, [], "push", ["OVER"], op("push-over"), { mutationScopeDepth: 0 })
    assert.equal(isPoisonError(pushRes) && pushRes.kind === ERROR_KIND.InvalidArrayLength, true)
    assert.equal(await lookupPath(c, ["length"], op("len")), MAX_ARRAY_LENGTH + 1)
    assert.equal(await lookupPath(c, [0], op("l0")), "HEAD")
    const slotMax = await lookupPath(c, [MAX_ARRAY_LENGTH], op("lmax"))
    assert.equal(isPoisonError(slotMax) && slotMax.kind === ERROR_KIND.InvalidArrayLength, true)
    assert.equal(await hasError(c, [], op("he")), true)
    const ge = await getErrors(c, [], op("ge"))
    assert.equal(isPoisonError(ge) && ge.kind === ERROR_KIND.InvalidArrayLength, true)
    const exp = await exportValue(c, [], op("exp"))
    assert.equal(isPoisonError(exp) && exp.kind === ERROR_KIND.InvalidArrayLength, true)
    const j = await run(c, [], "join", [""], op("j"), {})
    assert.equal(isPoisonError(j) && j.kind === ERROR_KIND.InvalidArrayLength, true)

    // Bounded slice(0, 1) is healthy!
    const headSl = new Chain(run(c, [], "slice", [0, 1], op("sl"), {}), op("hsl"), CHAIN_MODE.Unordered)
    assert.deepEqual(await exportValue(headSl, [], op("ehsl")), ["HEAD"])
    assert.equal(await hasError(headSl, [], op("he-hsl")), false)

    // Reverse loses HEAD at MAX with NEW cause; index 0 gets old E1; earlier snap retains HEAD
    const snap = capturePath(c, [], op("snap"))
    const revRes = await run(c, [], "reverse", [], op("rev"), { mutationScopeDepth: 0 })
    assert.equal(isPoisonError(revRes) && revRes.kind === ERROR_KIND.InvalidArrayLength, true)
    const rev0 = await lookupPath(c, [0], op("rev0"))
    const revMax = await lookupPath(c, [MAX_ARRAY_LENGTH], op("revMax"))
    assert.equal(rev0, slotMax, "reversed index 0 preserves old overflow cause")
    assert.equal(isPoisonError(revMax) && revMax.kind === ERROR_KIND.InvalidArrayLength && revMax !== slotMax, true, "reversed MAX gets new capacity cause")
    assert.equal(await lookupPath(snap, [0], op("s0")), "HEAD")

    // unshift then shift at MAX loses TAIL irreversibly!
    const u = new Chain(importValue(makeFullSparse("H", "T"), op("iu")), op("u"), CHAIN_MODE.Unordered)
    await run(u, [], "unshift", ["X"], op("un"), { mutationScopeDepth: 0 })
    const sh = await run(u, [], "shift", [], op("sh"), { mutationScopeDepth: 0 })
    assert.equal(sh, "X")
    assert.equal(await lookupPath(u, ["length"], op("ulen")), MAX_ARRAY_LENGTH)
    const lastAfter = await run(u, [], "at", [-1], op("uat"), {})
    assert.equal(isPoisonError(lastAfter) && lastAfter.kind === ERROR_KIND.InvalidArrayLength, true, "unshift then shift at MAX loses old TAIL irreversibly")
    assert.equal(fatals.length, 0)
})

// F6.2: Complete mode receiving oversized streaming Array + splice oversized removed result + virtual index edits + pending virtual index
await test("F6.2 Complete cross-mode oversized capacity, splice removed capacity, virtual index edit & pending virtual key", async () => {
    const { op, fatals } = makeCtx("f6.2")
    const s = new Chain(importValue(makeFullSparse(), op("is")), op("s"), CHAIN_MODE.Unordered)
    await run(s, [], "push", ["O1", "O2"], op("pu2"), { mutationScopeDepth: 0 }) // length MAX + 2

    // Complete holder receiving MAX + 2
    const c1 = capturePath(s, [], op("c1"), CHAIN_MODE.Complete)
    // Zero-arg push! on MAX + 2 fails with capacity Error and flags retained Array
    const zPush = await run(c1, [], "push", [], op("zp"), { mutationScopeDepth: 0 })
    assert.equal(isPoisonError(zPush) && zPush.kind === ERROR_KIND.InvalidArrayLength, true)
    assert.equal(await isPoisoned(c1, [], op("c1ip")), true)
    await repairPath(c1, [], op("repc1"))
    assert.equal(await lookupPath(c1, ["length"], op("c1len")), MAX_ARRAY_LENGTH + 2)

    // pop! on MAX + 2 -> candidate MAX + 1 > MAX -> fails and flags retained MAX + 2!
    const popFail = await run(c1, [], "pop", [], op("popf"), { mutationScopeDepth: 0 })
    assert.equal(isPoisonError(popFail) && popFail.kind === ERROR_KIND.InvalidArrayLength, true)
    await repairPath(c1, [], op("repc1b"))

    // pop! on MAX + 1 -> shrinks to MAX -> commits MAX and returns removed Error without flagging receiver!
    const s1 = new Chain(importValue(makeFullSparse(), op("is1")), op("s1"), CHAIN_MODE.Unordered)
    await run(s1, [], "push", ["O1"], op("pu1"), { mutationScopeDepth: 0 }) // MAX + 1
    const cPopOk = capturePath(s1, [], op("cpok"), CHAIN_MODE.Complete)
    const popOk = await run(cPopOk, [], "pop", [], op("popok"), { mutationScopeDepth: 0 })
    assert.equal(isPoisonError(popOk) && popOk.kind === ERROR_KIND.InvalidArrayLength, true)
    assert.equal(await isPoisoned(cPopOk, [], op("cpok-ip")), false, "pop shrinking MAX+1 to MAX does not flag receiver")
    assert.equal(await lookupPath(cPopOk, ["length"], op("cpok-len")), MAX_ARRAY_LENGTH)

    // splice!(0, MAX + 2) on Complete MAX + 2 -> commits [] on receiver, returns capacity Error for oversized removed Array!
    const cSpl = capturePath(s, [], op("cspl"), CHAIN_MODE.Complete)
    const splRem = await run(cSpl, [], "splice", [0, MAX_ARRAY_LENGTH + 2], op("spl-all"), { mutationScopeDepth: 0 })
    assert.equal(isPoisonError(splRem) && splRem.kind === ERROR_KIND.InvalidArrayLength, true)
    assert.equal(await isPoisoned(cSpl, [], op("cspl-ip")), false, "valid receiver shrink not poisoned by oversized removed Array")
    assert.deepEqual(await exportValue(cSpl, [], op("ecspl")), [])

    // Complete deletePath on clean hole (index 1) of MAX+1 is no-op; on present index 0 fails & preserves index 0 after repair!
    const cDel = capturePath(s1, [], op("cdel"), CHAIN_MODE.Complete)
    const cDelSnap = capturePath(cDel, [], op("cdels"))
    assert.equal(await deletePath(cDel, [1], op("del-hole"), 0), undefined)
    assert.equal(await isPoisoned(cDel, [], op("cdel-ip1")), false)
    assert.equal(await sameIdentity(cDelSnap, cDel, op, "cdel-hole"), true, "deleting clean hole on oversized Complete Array is no-op")
    const delPres = await deletePath(cDel, [0], op("del-pres"), 0)
    assert.equal(isPoisonError(delPres) && delPres.kind === ERROR_KIND.InvalidArrayLength, true)
    await repairPath(cDel, [], op("rep-cdel"))
    assert.equal(await lookupPath(cDel, [0], op("cdel-0")), "HEAD")

    // Streaming delete of virtual index MAX replaces cause & advances identity; old snap keeps old cause!
    const oldVirtCause = await lookupPath(s1, [MAX_ARRAY_LENGTH], op("ovc"))
    const s1Snap = capturePath(s1, [], op("s1s"))
    const delVirt = await deletePath(s1, [MAX_ARRAY_LENGTH], op("del-virt"), 0)
    assert.equal(isPoisonError(delVirt) && delVirt.kind === ERROR_KIND.InvalidArrayLength, true)
    const newVirtCause = await lookupPath(s1, [MAX_ARRAY_LENGTH], op("nvc"))
    assert.equal(isPoisonError(newVirtCause) && newVirtCause !== oldVirtCause, true, "virtual delete publishes new capacity cause")
    assert.equal(await lookupPath(s1Snap, [MAX_ARRAY_LENGTH], op("s1s-vc")), oldVirtCause, "earlier snapshot retains old virtual cause")
    assert.equal(await sameIdentity(s1Snap, s1, op, "virt-del"), false, "virtual delete advances identity")

    // Creating virtual index MAX on an empty Array fails with PropertyValidation!
    const emptyArr = new Chain([], op("ea"), CHAIN_MODE.Unordered)
    const badCreate = await assignPath(emptyArr, [MAX_ARRAY_LENGTH], "NO", op("bc"), 0)
    assert.equal(isPoisonError(badCreate) && badCreate.kind === ERROR_KIND.PropertyValidation, true)

    // Pending virtual membership: length in [MAX, MAX + 1], assignPath([MAX], "V") when pDel resolves to 1 (length MAX -> INVALID KEY!) vs 0 (length MAX + 1 -> virtual capacity Error!)
    for (const delVal of [0, 1]) {
        const pDel = new OrderedThenable()
        const pv = new Chain(importValue(makeFullSparse(), op(`ipv-${delVal}`)), op(`pv-${delVal}`), CHAIN_MODE.Unordered)
        run(pv, [], "splice", [0, pDel, "X"], op(`spv-${delVal}`), { mutationScopeDepth: 0 })
        const pvSnap = capturePath(pv, [], op(`pvs-${delVal}`))
        assignPath(pv, [MAX_ARRAY_LENGTH], "V", op(`apv-${delVal}`), 0)
        const readRes = probe(lookupPath(pv, [0], op(`rpv-${delVal}`)))
        await flush()
        assert.equal(readRes.settled, false, `del=${delVal}: assignPath at pending virtual index gates Array until membership resolves`)
        pDel.resolve(delVal)
        await flush()
        if (delVal === 0) {
            // Length is MAX + 1 -> MAX is a valid virtual index -> publishes virtual capacity Error at MAX, index 0 is "X"!
            assert.equal(await isPoisoned(pv, [], op("pv0-ip")), false, "del=0: virtual assign does not flag Array root in Unordered")
            assert.equal(readRes.value, "X")
            const m0 = await lookupPath(pv, [MAX_ARRAY_LENGTH], op("pv0-m"))
            assert.equal(isPoisonError(m0) && m0.kind === ERROR_KIND.InvalidArrayLength, true)
        } else {
            // Length is MAX -> MAX is NOT a virtual index -> invalid Array key! Flags Array root at scope 0!
            assert.equal(isPoisonError(readRes.value) && readRes.value.kind === ERROR_KIND.PropertyValidation, true,
                `del=1: MAX not in range must fail with PropertyValidation, got ${readRes.value?.kind}`)
            await repairPath(pv, [], op("pv1-rep"))
            assert.equal(await lookupPath(pv, [0], op("pv1-0")), "X")
        }
    }
    assert.equal(fatals.length, 0)
})

// F6.3: Real MAX_COUNT (Number.MAX_SAFE_INTEGER) via 52x concat doubling + bulk skip at 2**41 + copyWithin near MAX_COUNT
await test("F6.3 real MAX_COUNT saturation, push vs unshift at K, copyWithin near K, bulk skip over 2**41", async () => {
    const { op, fatals } = makeCtx("f6.3")
    const e1 = new Error("M1"), e2 = new Error("M2")
    const m1 = new Chain(["a"], op("m1"), CHAIN_MODE.Unordered)
    run(m1, [], "fill", ["_", 0, rejected(e1)], op("fm1"), { mutationScopeDepth: 0 })
    const m2 = new Chain(["b"], op("m2"), CHAIN_MODE.Unordered)
    run(m2, [], "fill", ["_", 0, rejected(e2)], op("fm2"), { mutationScopeDepth: 0 })
    let s = new Chain(run(m1, [], "concat", [lookupPath(m2, [], op("lm2"))], op("s0"), {}), op("sC0"), CHAIN_MODE.Unordered)
    // 40 doublings -> length 2**41, append "B", run B=1 unordered cursor -> MUST skip 2**41 in bulk and deliver "B"!
    for (let i = 0; i < 40; i++) {
        s = new Chain(run(s, [], "concat", [lookupPath(s, [], op(`ls-${i}`))], op(`cat-${i}`), {}), op(`sC-${i + 1}`), CHAIN_MODE.Unordered)
    }
    const len40 = await lookupPath(s, ["length"], op("len40"))
    assert.equal(len40, 2 ** 41)

    // Test B=1 unordered cursor over 2**41 structural markers -> skips all 2**41 in bulk (<100 skipCalls) and rejects with M1 & M2!
    let r = 1, skipCalls = 0, skippedSlots = 0
    const cur = iterate(s, [], op("cur40"), {
        windowEnd: r,
        onSkip(_first, _end, _cause, count) {
            skipCalls++
            skippedSlots += count
            r += count
            cur.setWindow(0, r)
        },
    })
    let termErr
    try { await cur.next() } catch (e) { termErr = e }
    assert.equal(skippedSlots, 2 ** 41, "all 2**41 markers skipped")
    assert.equal(skipCalls < 100, true, `bulk skip must be O(1)/O(log L), got skipCalls=${skipCalls}`)
    assert.equal(isPoisonError(termErr), true)
    const leafCauses = termErr.errors ? termErr.errors.map(e => e.cause) : [termErr.cause]
    assert.equal(leafCauses.includes(e1) && leafCauses.includes(e2), true, "deduplicated terminal report has both M1 and M2")
    assert.equal(leafCauses.length, 2, "deduplicated terminal report has exactly 2 leaves")

    // Also test trailing B past MAX_ARRAY_LENGTH becomes structural capacity Error (withB = s.concat(["B"]))
    const withB = new Chain(run(s, [], "concat", [["B"]], op("catB"), {}), op("wB"), CHAIN_MODE.Unordered)
    const bAtTail = await lookupPath(withB, [2 ** 41], op("b-tail"))
    assert.equal(isPoisonError(bAtTail) && bAtTail.kind === ERROR_KIND.InvalidArrayLength, true, "B past MAX becomes capacity Error")

    // Continue doubling to hit Number.MAX_SAFE_INTEGER (52 total doublings -> 2**53 clipped to 2**53 - 1)
    for (let i = 40; i < 52; i++) {
        s = new Chain(run(s, [], "concat", [lookupPath(s, [], op(`ls2-${i}`))], op(`cat2-${i}`), {}), op(`sC2-${i + 1}`), CHAIN_MODE.Unordered)
    }
    assert.equal(await lookupPath(s, ["length"], op("lenK")), MAX_COUNT)

    // copyWithin(4, MAX_COUNT - 2, MAX_COUNT - 1) -> MAX_COUNT is odd (2**53-1), so index MAX_COUNT-2 is odd -> e2!
    const cwK = capturePath(s, [], op("cwK"), CHAIN_MODE.Unordered)
    await run(cwK, [], "copyWithin", [4, MAX_COUNT - 2, MAX_COUNT - 1], op("cwK-op"), { mutationScopeDepth: 0 })
    const slot4 = await lookupPath(cwK, [4], op("cwK-4"))
    assert.equal(slot4.cause, e2, "copyWithin near MAX_SAFE_INTEGER selects exact index MAX_COUNT-2 (odd -> e2) without rounding")

    // push!("X") at K commits no representable change & preserves identity; unshift!("X") commits ["X", ...] & advances identity!
    const sPush = capturePath(s, [], op("spK"), CHAIN_MODE.Unordered)
    const sPushSnap = capturePath(sPush, [], op("spKs"))
    const pKRes = await run(sPush, [], "push", ["X"], op("puK"), { mutationScopeDepth: 0 })
    assert.equal(isPoisonError(pKRes) && pKRes.kind === ERROR_KIND.InvalidArrayLength, true)
    assert.equal(await sameIdentity(sPushSnap, sPush, op, "pushK"), true, "push at MAX_COUNT has no representable change -> preserves identity")

    const sUn = capturePath(s, [], op("suK"), CHAIN_MODE.Unordered)
    const sUnSnap = capturePath(sUn, [], op("suKs"))
    const uKRes = await run(sUn, [], "unshift", ["X"], op("unK"), { mutationScopeDepth: 0 })
    assert.equal(isPoisonError(uKRes) && uKRes.kind === ERROR_KIND.InvalidArrayLength, true)
    assert.equal(await lookupPath(sUn, [0], op("suK0")), "X")
    assert.equal(await lookupPath(sUn, ["length"], op("suKlen")), MAX_COUNT)
    assert.equal(await sameIdentity(sUnSnap, sUn, op, "unshiftK"), false, "unshift at MAX_COUNT shifts prefix -> advances identity")
    assert.equal(fatals.length, 0)
})

// F6.4: Edit-history depth scaling (N = 50, 200, 800 pending splices) + reader count scaling (R = 10, 40, 160)
await test("F6.4 work scaling across 3 sizes: N pending splices (50/200/800) & R readers (10/40/160)", async () => {
    const historyStats = []
    for (const N of [50, 200, 800]) {
        const { op, fatals } = makeCtx(`f6.4-N${N}`)
        const starts = Array.from({ length: N }, () => new OrderedThenable())
        const t0 = performance.now()
        const c = new Chain(["A"], op("c"), CHAIN_MODE.Unordered)
        for (let i = 0; i < N; i++) {
            run(c, [], "splice", [starts[i], 0, i], op(`sp-${i}`), { mutationScopeDepth: 0 })
        }
        const tIssue = performance.now() - t0
        // Search for last insertion while all N starts are pending!
        const foundLast = await run(c, [], "includes", [N - 1], op("inc-last"), {})
        assert.equal(foundLast, true)
        // Pull all N+1 occurrences with an unordered cursor while all N starts are pending!
        const cur = iterate(c, [], op("cur"))
        let lastStep = null, pulled = 0
        for (let i = 0; i < N + 1; i++) {
            const st = await cur.next()
            assert.equal(st.done, false)
            pulled++
            const v = await exportValue(st.value, [], op(`ev-${i}`))
            if (v === N - 1) lastStep = st
        }
        assert.equal(pulled, N + 1)
        const tPull = performance.now() - t0
        // Resolving ONLY starts[N-1] must immediately settle lastStep.index without resolving starts[0..N-2]!
        const lastIdx = probe(lastStep.index)
        await flush()
        assert.equal(lastIdx.settled, false)
        starts[N - 1].resolve(0)
        await flush()
        assert.equal(lastIdx.settled && lastIdx.value === 0, true, `N=${N}: final insertion index settles from its own cut alone`)
        // Resolve remaining starts in reverse order
        for (let i = N - 2; i >= 0; i--) starts[i].resolve(i + 1)
        const endStep = await cur.next()
        assert.equal(endStep.done, true)
        const totalSubs = starts.reduce((sum, s) => sum + s.subscriptions, 0)
        const tTotal = performance.now() - t0
        historyStats.push({ N, tIssue: +tIssue.toFixed(1), tPull: +tPull.toFixed(1), tTotal: +tTotal.toFixed(1), subsPerCut: +(totalSubs / N).toFixed(2) })
        assert.equal(fatals.length, 0)
    }
    console.log("  [F6.4 history scaling]", JSON.stringify(historyStats))
    // subsPerCut must stay bounded (O(1) per cut, not growing with N!)
    assert.equal(historyStats[2].subsPerCut <= historyStats[0].subsPerCut * 1.5 + 2, true, "subscriptions per cut must stay O(1)")

    // Reader count scaling (R = 10, 40, 160)
    const readerStats = []
    for (const R of [10, 40, 160]) {
        const { op, fatals } = makeCtx(`f6.4-R${R}`)
        const pDel = new OrderedThenable()
        const c = new Chain(["A", "B", "C", "D"], op("c"), CHAIN_MODE.Unordered)
        run(c, [], "splice", [2, pDel, "X"], op("sp"), { mutationScopeDepth: 0 })
        const t0 = performance.now()
        const cursors = Array.from({ length: R }, (_, i) => iterate(c, [], op(`r-${i}`)))
        for (const cur of cursors) await cur.next()
        // Close half of the cursors while pDel pending
        for (let i = 0; i < R / 2; i++) await cursors[i].return()
        pDel.resolve(1)
        for (let i = R / 2; i < R; i++) {
            let cnt = 1
            while (!(await cursors[i].next()).done) cnt++
            assert.equal(cnt, 4)
        }
        readerStats.push({ R, ms: +(performance.now() - t0).toFixed(1), pDelSubs: pDel.subscriptions })
        assert.equal(fatals.length, 0)
    }
    console.log("  [F6.4 reader scaling] ", JSON.stringify(readerStats))
    assert.equal(readerStats[2].pDelSubs <= 4, true, "shared capture must not re-subscribe to pDel per reader")
})

// F6.5: WeakRef GC release with lagging reader & open dependency + toSorted source release
await test("F6.5 WeakRef GC release: toSpliced length-only vs lagging reader control, toSorted source release", async () => {
    if (typeof global.gc !== "function") throw new Error("Run with --expose-gc")

    function makeToSplicedCase(keepContentReader) {
        const { op, fatals } = makeCtx(`f6.5-${keepContentReader}`)
        const pCount = new OrderedThenable()
        let valD = { tag: "D", buf: new Uint8Array(4096) }
        const weakD = new WeakRef(valD)
        // Independently backed D via concat so shared prefix array does not pin D
        const pre = new Chain(["A", "B", "C"], op("pre"), CHAIN_MODE.Unordered)
        const src = new Chain(run(pre, [], "concat", [[valD]], op("cat"), {}), op("src"), CHAIN_MODE.Unordered)
        const spliced = new Chain(run(src, [], "toSpliced", [3, pCount], op("tsp"), {}), op("spliced"), CHAIN_MODE.Unordered)
        const lenWait = lookupPath(spliced, ["length"], op("len"))
        const reader = keepContentReader ? lookupPath(spliced, [3], op("read3")) : null
        assignPath(pre, [], null, op("clr-pre"))
        assignPath(src, [], null, op("clr-src"))
        assignPath(spliced, [], null, op("clr-spl"))
        return { pCount, weakD, lenWait, reader, fatals, op }
    }

    const released = makeToSplicedCase(false)
    const retained = makeToSplicedCase(true)
    await flush()
    await forceGC()
    assert.equal(Boolean(released.weakD.deref()), false, "length-only toSpliced must allow unreferenced D to be GC'd while pCount pending")
    assert.equal(Boolean(retained.weakD.deref()), true, "opposite control: lagging point read of slot 3 MUST retain D while pCount pending")
    retained.pCount.resolve(0)
    assert.equal((await retained.reader)?.tag, "D")
    assert.equal(await retained.lenWait, 4)

    // Observational toSorted(pCmp) releases former receiver container while pCmp is pending!
    function makeSortReleaseCase(keepSourceHolder) {
        const { op, fatals } = makeCtx(`f6.5-sort-${keepSourceHolder}`)
        const pCmp = new OrderedThenable()
        let rawSrc = [2, 1]
        const weakSrc = new WeakRef(rawSrc)
        const src = new Chain(importValue(rawSrc, op("is")), op("src"), CHAIN_MODE.Complete)
        const sorted = new Chain(run(src, [], "toSorted", [pCmp], op("ts"), {}), op("sorted"), CHAIN_MODE.Complete)
        if (!keepSourceHolder) assignPath(src, [], null, op("clr"))
        return { pCmp, weakSrc, sorted, keepHolder: keepSourceHolder ? src : null, fatals, op }
    }
    const sortRel = makeSortReleaseCase(false)
    const sortKeep = makeSortReleaseCase(true)
    await flush()
    await forceGC()
    assert.equal(Boolean(sortRel.weakSrc.deref()), false, "observational toSorted(pCmp) releases former receiver while pCmp pending")
    assert.equal(Boolean(sortKeep.weakSrc.deref()), true, "opposite control: live source holder keeps receiver alive")
    sortRel.pCmp.resolve((a, b) => a - b)
    assert.deepEqual(await exportValue(sortRel.sorted, [], sortRel.op("es")), [1, 2])
    assert.equal(sortRel.fatals.length, 0)
    assert.equal(sortKeep.fatals.length, 0)
})

const failed = results.filter(r => !r.pass)
console.log(`\nF6 Summary: ${results.length - failed.length}/${results.length} passed`)
if (failed.length) process.exit(1)
