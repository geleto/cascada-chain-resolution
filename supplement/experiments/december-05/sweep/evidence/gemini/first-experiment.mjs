import * as api from "../../checkouts/gemini/src/index.js"
import { OrderedThenable, ready, rejected } from "../../checkouts/gemini/test/ordered-thenable.js"

const {
    Chain,
    CHAIN_MODE,
    Execution,
    import: importValue,
    export: exportValue,
    run,
    iterate,
    assignPath,
    lookupPath,
    hasError,
    getErrors,
    isPoisoned,
    isPoisonError,
    repairPath,
} = api

function makeCtx(tag = "exp") {
    const fatals = []
    const execution = new Execution(err => fatals.push(err))
    return {
        execution,
        fatals,
        op: (name) => ({ execution, errorContext: { source: `${tag}:${name}` } }),
    }
}

function makeTrackedSparse(length, entries, counters) {
    const raw = new Array(length)
    for (const [idx, val] of entries) raw[idx] = val
    return new Proxy(raw, {
        getOwnPropertyDescriptor(target, prop) {
            counters.getOwnPropertyDescriptor++
            return Reflect.getOwnPropertyDescriptor(target, prop)
        },
        ownKeys(target) {
            counters.ownKeys++
            return Reflect.ownKeys(target)
        },
        get(target, prop, receiver) {
            counters.get++
            return Reflect.get(target, prop, receiver)
        },
    })
}

async function flushMicrotasks(turns = 12) {
    for (let i = 0; i < turns; i++) await Promise.resolve()
}

function probeState(val) {
    if (val === null || (typeof val !== "object" && typeof val !== "function") || typeof val.then !== "function") {
        return { settled: true, status: "sync", value: val }
    }
    const state = { settled: false, status: "pending", value: undefined, reason: undefined }
    val.then(
        v => { state.settled = true; state.status = "fulfilled"; state.value = v },
        e => { state.settled = true; state.status = "rejected"; state.reason = e },
    )
    return state
}

async function forceGC() {
    for (let i = 0; i < 6; i++) {
        global.gc()
        await new Promise(r => setTimeout(r, 5))
    }
}

// Build History H1 (mutating splice + push) or H2 (observational splice + slice + concat)
function buildHistory(historyName, mode, G, { pCtrl, pB, valA, valC, valD, valGarbage }) {
    const { execution, fatals, op } = makeCtx(`${historyName}-${mode}-G${G}`)
    const counters = { getOwnPropertyDescriptor: 0, ownKeys: 0, get: 0 }

    if (historyName === "H1") {
        const base = makeTrackedSparse(G + 4, [[0, valA], [G + 3, valC]], counters)
        const imported = importValue(base, op("import-base1"))
        const chain = new Chain(imported, op("chain1"), mode)
        const spliceRes = run(chain, [], "splice", [G + 1, pCtrl, pB], op("splice1"), { mutationScopeDepth: 0 })
        const pushRes = run(chain, [], "push", [valD], op("push1"), { mutationScopeDepth: 0 })
        return { execution, fatals, op, counters, chain, extraResults: { spliceRes, pushRes } }
    } else {
        const leftRaw = makeTrackedSparse(G + 1, [[0, valA]], counters)
        const midRaw = makeTrackedSparse(4, [[0, pB], [3, valC]], counters)
        const tailRaw = [valD, valGarbage]
        const leftChain = new Chain(importValue(leftRaw, op("import-left")), op("left"), mode)
        const midChain = new Chain(importValue(midRaw, op("import-mid")), op("mid"), mode)
        const tailChain = new Chain(importValue(tailRaw, op("import-tail")), op("tail"), mode)
        const midSpliced = run(midChain, [], "splice", [1, pCtrl], op("mid-splice"), {})
        const tailSliced = run(tailChain, [], "slice", [0, 1], op("tail-slice"), {})
        const combined = run(leftChain, [], "concat", [midSpliced, tailSliced], op("concat"), {})
        const chain = new Chain(combined, op("chain2"), mode)
        // Clear intermediate chains so only `chain` holds the result
        assignPath(leftChain, [], null, op("clear-left"))
        assignPath(midChain, [], null, op("clear-mid"))
        assignPath(tailChain, [], null, op("clear-tail"))
        return { execution, fatals, op, counters, chain, extraResults: {} }
    }
}

async function runBehavioralMatrix() {
    console.log("=== PART 1: Behavioral checkpoints across H1 & H2 x 3 modes (G=10) ===")
    const G = 10
    const modes = [
        ["Complete", CHAIN_MODE.Complete],
        ["Sequential", CHAIN_MODE.Sequential],
        ["Unordered", CHAIN_MODE.Unordered],
    ]

    for (const [modeName, mode] of modes) {
        for (const historyName of ["H1", "H2"]) {
            const pCtrl = new OrderedThenable()
            const pB = new OrderedThenable()
            const valA = { tag: "A" }
            const valB = { tag: "B" }
            const valC = { tag: "C" }
            const valD = { tag: "D" }
            const valGarbage = { tag: "GARBAGE" }

            const { op, counters, chain, fatals } = buildHistory(historyName, mode, G, {
                pCtrl, pB, valA, valC, valD, valGarbage,
            })

            const at0 = probeState(run(chain, [], "at", [0], op("at0"), {}))
            const atNeg1 = probeState(run(chain, [], "at", [-1], op("at-1"), {}))
            const incD = probeState(run(chain, [], "includes", [valD], op("incD"), {}))
            const incC = probeState(run(chain, [], "includes", [valC], op("incC"), {}))
            const exp = probeState(exportValue(chain, [], op("export")))
            const hErr = probeState(hasError(chain, [], op("hasError")))
            const isPois = probeState(isPoisoned(chain, [], op("isPoisoned")))

            // Bounded cursor 1 (windowEnd=2)
            const cur1 = iterate(chain, [], op("cur1"), {
                windowEnd: 2,
                metadata: ["index0", "first", "last", "revindex0", "length"],
            })
            const cur1s0 = probeState(cur1.next())

            // Wide cursor 2 (windowEnd=G+6) for unordered survival check
            const curWide = iterate(chain, [], op("curWide"), {
                windowEnd: G + 6,
                metadata: ["index0", "first", "last", "revindex0", "revindex", "length"],
            })

            await flushMicrotasks()

            let wideDeliveredBeforeCtrl = []
            if (mode !== CHAIN_MODE.Complete) {
                for (let k = 0; k < G + 4; k++) {
                    const p = probeState(curWide.next())
                    await flushMicrotasks(4)
                    if (!p.settled) {
                        // Record that pull k waited
                        wideDeliveredBeforeCtrl.push({ waitingAtPull: k })
                        break
                    }
                    if (p.status === "fulfilled" && !p.value.done) {
                        const elemExp = probeState(exportValue(p.value.value, [], op(`wide-elem-${k}`)))
                        await flushMicrotasks(2)
                        wideDeliveredBeforeCtrl.push({
                            pull: k,
                            index: probeState(p.value.index).status === "sync" ? p.value.index : "pending",
                            elemTag: elemExp.settled && elemExp.status === "sync" || elemExp.status === "fulfilled"
                                ? (elemExp.value && typeof elemExp.value === "object" ? elemExp.value.tag : elemExp.value)
                                : "pending",
                            last: probeState(p.value.metadata?.last).status === "sync" ? p.value.metadata.last : "pending",
                            revindex0: probeState(p.value.metadata?.revindex0).status === "sync" ? p.value.metadata.revindex0 : "pending",
                            length: probeState(p.value.metadata?.length).status === "sync" ? p.value.metadata.length : "pending",
                        })
                    }
                }
            }

            // Close cur1 before settling pCtrl, mutate source chain, check cur2 (staggered)
            const cur2 = iterate(chain, [], op("cur2"), {
                metadata: ["index0", "last", "length"],
            })
            const cur1Return = probeState(cur1.return())
            // Mutate index 0 and clear chain AFTER cur2 captured
            assignPath(chain, [0], { tag: "MUTATED" }, op("mut0"))
            assignPath(chain, [], null, op("clear-root"))
            await flushMicrotasks()

            const beforeSettle = {
                at0: at0.settled ? (at0.value?.tag ?? at0.value) : "PENDING",
                atNeg1: atNeg1.settled ? (atNeg1.value?.tag ?? atNeg1.value) : "PENDING",
                incD: incD.settled ? incD.value : "PENDING",
                incC: incC.settled ? incC.value : "PENDING",
                exp: exp.settled ? "SETTLED" : "PENDING",
                hErr: hErr.settled ? hErr.value : "PENDING",
                isPois: isPois.settled ? isPois.value : "PENDING",
                cur1s0: cur1s0.settled ? cur1s0.status : "PENDING",
                cur1Return: cur1Return.settled ? cur1Return.value : "PENDING",
                wideBeforeCount: wideDeliveredBeforeCtrl.length,
                wideFirstLast: wideDeliveredBeforeCtrl.length
                    ? [wideDeliveredBeforeCtrl[0], wideDeliveredBeforeCtrl[wideDeliveredBeforeCtrl.length - 2], wideDeliveredBeforeCtrl[wideDeliveredBeforeCtrl.length - 1]]
                    : [],
                countersBeforeSettle: { ...counters },
            }

            // Now settle pCtrl = 1 and pB = valB
            pCtrl.resolve(1)
            pB.resolve(valB)
            await flushMicrotasks(20)

            // Drain cur2 completely
            const cur2Items = []
            for (;;) {
                const step = await cur2.next()
                if (step.done) break
                const ev = await exportValue(step.value, [], op("c2-exp"))
                const idx = step.index !== undefined ? await step.index : await step.metadata.index0
                cur2Items.push({ idx, val: ev && typeof ev === "object" ? ev.tag : ev })
            }
            cur2Items.sort((a, b) => a.idx - b.idx)

            await curWide.return()
            const exported = await exp.value
            const holesCheck = !(1 in exported) && !(G in exported) && !((G + 2) in exported) && (0 in exported) && ((G + 1) in exported) && ((G + 3) in exported) && ((G + 4) in exported)

            console.log(`[${modeName} / ${historyName}] BEFORE settle:`, JSON.stringify(beforeSettle))
            console.log(`[${modeName} / ${historyName}] AFTER settle: len=${exported?.length}, holesOK=${holesCheck}, cur2Len=${cur2Items.length}, cur2Key=[0:${cur2Items[0]?.val}, G+1:${cur2Items[G+1]?.val}, G+3:${cur2Items[G+3]?.val}, G+4:${cur2Items[G+4]?.val}], hErr=${hErr.value}, isPois=${isPois.value}, fatals=${fatals.length}, countersAfter=${JSON.stringify(counters)}`)
        }
    }
}

async function runPendingNextCloseCheck() {
    console.log("\n=== PART 2: Closing cursor with an ALREADY-ISSUED pending next() ===")
    const G = 4
    for (const [modeName, mode] of [["Sequential", CHAIN_MODE.Sequential], ["Unordered", CHAIN_MODE.Unordered]]) {
        for (const historyName of ["H1", "H2"]) {
            const pCtrl = new OrderedThenable()
            const pB = new OrderedThenable()
            const { op, chain } = buildHistory(historyName, mode, G, {
                pCtrl, pB, valA: { tag: "A" }, valC: { tag: "C" }, valD: { tag: "D" }, valGarbage: { tag: "G" },
            })
            const cur = iterate(chain, [], op("cur-pending-close"), {
                windowEnd: mode === CHAIN_MODE.Unordered ? G + 6 : undefined,
            })
            // Consume all immediately available items until next() is pending
            let pendingNext = null
            let pulled = 0
            for (let i = 0; i < G + 6; i++) {
                const p = probeState(cur.next())
                await flushMicrotasks(4)
                if (!p.settled) {
                    pendingNext = p
                    break
                }
                pulled++
            }
            const ret = probeState(cur.return())
            await flushMicrotasks(4)
            const nextBeforeSettle = { settled: pendingNext?.settled, status: pendingNext?.status }
            pCtrl.resolve(1)
            pB.resolve({ tag: "B" })
            await flushMicrotasks(20)
            let itemVal = undefined
            if (pendingNext?.status === "fulfilled" && !pendingNext.value.done) {
                itemVal = await exportValue(pendingNext.value.value, [], op("pending-item-exp"))
            }
            console.log(`[${modeName}/${historyName}] pulledBeforeWait=${pulled}, retAfterClose=${JSON.stringify(ret.value)}, nextBeforeSettle=${JSON.stringify(nextBeforeSettle)}, nextAfterSettle=${JSON.stringify({ status: pendingNext?.status, done: pendingNext?.value?.done, itemVal })}`)
        }
    }
}

async function runFailureCheck() {
    console.log("\n=== PART 3: Failure outcome when pCtrl rejects ===")
    const G = 4
    for (const [modeName, mode] of [["Complete", CHAIN_MODE.Complete], ["Sequential", CHAIN_MODE.Sequential], ["Unordered", CHAIN_MODE.Unordered]]) {
        for (const historyName of ["H1", "H2"]) {
            const pCtrl = new OrderedThenable()
            const pB = new OrderedThenable()
            const errCtrl = new Error("ctrl-boom")
            const { op, chain } = buildHistory(historyName, mode, G, {
                pCtrl, pB, valA: { tag: "A" }, valC: { tag: "C" }, valD: { tag: "D" }, valGarbage: { tag: "G" },
            })
            const skips = []
            const cur = iterate(chain, [], op("cur-fail"), {
                onSkip(first, end, cause, count) {
                    skips.push({ first: probeState(first), end: probeState(end), cause: probeState(cause), count })
                },
                metadata: ["index0", "last", "length"],
            })
            const atNeg1 = probeState(run(chain, [], "at", [-1], op("at-1-fail"), {}))
            pCtrl.reject(errCtrl)
            pB.resolve({ tag: "B" })
            await flushMicrotasks(20)

            const delivered = []
            let terminalError = null
            for (;;) {
                try {
                    const step = await cur.next()
                    if (step.done) break
                    const ev = await exportValue(step.value, [], op("fail-item"))
                    const idx = step.index !== undefined ? await step.index : await step.metadata.index0
                    delivered.push({ idx, val: ev && typeof ev === "object" ? ev.tag : ev })
                } catch (err) {
                    terminalError = err
                    break
                }
            }
            const hErr = await hasError(chain, [], op("fail-hasError"))
            const gErr = await getErrors(chain, [], op("fail-getErrors"))
            let repairedLen = null
            if (mode === CHAIN_MODE.Complete && historyName === "H1") {
                await repairPath(chain, [], op("repair-h1"))
                const repExp = await exportValue(chain, [], op("rep-exp"))
                repairedLen = repExp?.length
            }
            console.log(`[${modeName}/${historyName}] delivered=${delivered.length} (tags=${delivered.filter(d => d.val !== undefined).map(d => `${d.idx}:${d.val}`).join(",")}), termErr=${isPoisonError(terminalError) ? terminalError.cause?.message || terminalError.kind : terminalError}, skips=${skips.map(s => s.count).join("+")}, atNeg1=${atNeg1.status === "fulfilled" || atNeg1.status === "sync" ? (isPoisonError(atNeg1.value) ? `POISON(${atNeg1.value.kind})` : atNeg1.value?.tag) : atNeg1.status}, hasError=${hErr}, getErrors=${isPoisonError(gErr) ? gErr.kind : gErr}, repairedLen=${repairedLen}`)
        }
    }
}

async function runWorkScalingCheck() {
    console.log("\n=== PART 4: Work scaling across G = 10, 100, 1000 ===")
    for (const historyName of ["H1", "H2"]) {
        for (const G of [10, 100, 1000]) {
            const pCtrl = new OrderedThenable()
            const pB = new OrderedThenable()
            const valA = { tag: "A" }, valB = { tag: "B" }, valC = { tag: "C" }, valD = { tag: "D" }
            const { op, counters, chain } = buildHistory(historyName, CHAIN_MODE.Unordered, G, {
                pCtrl, pB, valA, valC, valD, valGarbage: { tag: "G" },
            })
            const at0 = await run(chain, [], "at", [0], op("w-at0"), {})
            const atNeg1 = await run(chain, [], "at", [-1], op("w-at-1"), {})
            const incD = await run(chain, [], "includes", [valD], op("w-incD"), {})
            const cur = iterate(chain, [], op("w-cur"), { windowEnd: 2 })
            const s0 = await cur.next()
            const s1 = await cur.next()
            await cur.return()
            const boundedCounters = { ...counters }
            pCtrl.resolve(1)
            pB.resolve(valB)
            const exp = await exportValue(chain, [], op("w-exp"))
            const wholeCounters = { ...counters }
            console.log(`[${historyName} G=${G}] bounded(at0/at-1/incD/cur2)=${JSON.stringify(boundedCounters)}, afterWholeExport=${JSON.stringify(wholeCounters)}, expLen=${exp.length}, pCtrlSubs=${pCtrl.subscriptions}, pBSubs=${pB.subscriptions}`)
        }
    }
}

async function runRetentionCheck() {
    console.log("\n=== PART 5: WeakRef GC Retention (while pCtrl stays pending) ===")
    if (typeof global.gc !== "function") {
        console.log("SKIP: run with --expose-gc")
        return
    }
    const G = 50
    for (const historyName of ["H1", "H2"]) {
        // Case A: Only prefix slice(0, 2) kept alive after clearing root -> valD and valGarbage should be collected!
        let pCtrlA = new OrderedThenable()
        let pBA = new OrderedThenable()
        let weakA, weakD, weakGarbage, prefixChain, opA
        {
            let valA = { tag: "A", payload: new Array(1000).fill(1) }
            let valC = { tag: "C", payload: new Array(1000).fill(2) }
            let valD = { tag: "D", payload: new Array(1000).fill(3) }
            let valGarbage = { tag: "G", payload: new Array(1000).fill(4) }
            weakA = new WeakRef(valA)
            weakD = new WeakRef(valD)
            weakGarbage = new WeakRef(valGarbage)
            const built = buildHistory(historyName, CHAIN_MODE.Unordered, G, {
                pCtrl: pCtrlA, pB: pBA, valA, valC, valD, valGarbage,
            })
            opA = built.op
            prefixChain = new Chain(run(built.chain, [], "slice", [0, 2], opA("prefix"), {}), opA("prefix-chain"), CHAIN_MODE.Unordered)
            // Drop source chain and extraResults
            assignPath(built.chain, [], null, opA("drop-source"))
            built.extraResults.spliceRes = null
            built.extraResults.pushRes = null
        }
        await flushMicrotasks(10)
        await forceGC()
        const caseA = {
            valA_alive: Boolean(weakA.deref()),
            valD_alive: Boolean(weakD.deref()),
            valGarbage_alive: Boolean(weakGarbage.deref()),
        }
        // Verify prefixChain still works
        const prefixVal0 = await exportValue(prefixChain, [0], opA("check-p0"))

        // Case B (Opposite control): Keep staggered cur2 alive -> valA (not yet read by cur2) and valD MUST stay alive, while valGarbage is collected
        let pCtrlB = new OrderedThenable()
        let pBB = new OrderedThenable()
        let weakA2, weakD2, weakG2, cur2, opB
        {
            let valA = { tag: "A2", payload: new Array(1000).fill(1) }
            let valC = { tag: "C2", payload: new Array(1000).fill(2) }
            let valD = { tag: "D2", payload: new Array(1000).fill(3) }
            let valGarbage = { tag: "G2", payload: new Array(1000).fill(4) }
            weakA2 = new WeakRef(valA)
            weakD2 = new WeakRef(valD)
            weakG2 = new WeakRef(valGarbage)
            const built = buildHistory(historyName, CHAIN_MODE.Sequential, G, {
                pCtrl: pCtrlB, pB: pBB, valA, valC, valD, valGarbage,
            })
            opB = built.op
            const cur1 = iterate(built.chain, [], opB("c1"))
            await cur1.next()
            cur2 = iterate(built.chain, [], opB("c2"))
            await cur1.return()
            assignPath(built.chain, [], null, opB("drop-source2"))
            built.extraResults.spliceRes = null
            built.extraResults.pushRes = null
        }
        await flushMicrotasks(10)
        await forceGC()
        const caseB_beforeCur2Read = {
            valA_alive: Boolean(weakA2.deref()),
            valD_alive: Boolean(weakD2.deref()),
            valGarbage_alive: Boolean(weakG2.deref()),
        }
        // Now cur2 reads index 0 and drops its elem chain
        {
            const step0 = await cur2.next()
            assignPath(step0.value, [], null, opB("drop-step0"))
        }
        await flushMicrotasks(10)
        await forceGC()
        const caseB_afterCur2Read0 = {
            valA_alive: Boolean(weakA2.deref()),
            valD_alive: Boolean(weakD2.deref()),
        }
        await cur2.return()
        await flushMicrotasks(10)
        await forceGC()
        const caseB_afterCur2Close = {
            valA_alive: Boolean(weakA2.deref()),
            valD_alive: Boolean(weakD2.deref()),
        }

        console.log(`[${historyName}] Retention prefixOnly=${JSON.stringify(caseA)} (p0=${prefixVal0?.tag}), cur2Unread=${JSON.stringify(caseB_beforeCur2Read)}, cur2AfterRead0=${JSON.stringify(caseB_afterCur2Read0)}, cur2AfterClose=${JSON.stringify(caseB_afterCur2Close)}`)
    }
}

await runBehavioralMatrix()
await runPendingNextCloseCheck()
await runFailureCheck()
await runWorkScalingCheck()
await runRetentionCheck()
