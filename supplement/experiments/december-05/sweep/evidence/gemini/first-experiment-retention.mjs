import * as api from "../../checkouts/gemini/src/index.js"
import { OrderedThenable } from "../../checkouts/gemini/test/ordered-thenable.js"

const {
    Chain,
    CHAIN_MODE,
    Execution,
    import: importValue,
    export: exportValue,
    run,
    iterate,
    assignPath,
} = api

function makeCtx(tag = "ret") {
    const execution = new Execution()
    return {
        execution,
        op: (name) => ({ execution, errorContext: { source: `${tag}:${name}` } }),
    }
}

async function flushMicrotasks(turns = 12) {
    for (let i = 0; i < turns; i++) await Promise.resolve()
}

async function forceGC() {
    for (let i = 0; i < 8; i++) {
        global.gc()
        await new Promise(r => setTimeout(r, 10))
    }
}

function buildH(historyName, mode, G, pCtrl, pB) {
    const { execution, op } = makeCtx(`${historyName}-${mode}`)
    let valA = { tag: "A", buf: new Uint8Array(4096) }
    let valC = { tag: "C", buf: new Uint8Array(4096) }
    let valD = { tag: "D", buf: new Uint8Array(4096) }
    let valGarbage = { tag: "G", buf: new Uint8Array(4096) }
    const refs = {
        valA: new WeakRef(valA),
        valC: new WeakRef(valC),
        valD: new WeakRef(valD),
        valGarbage: new WeakRef(valGarbage),
    }

    let chain
    if (historyName === "H1") {
        const base = new Array(G + 4)
        base[0] = valA
        base[G + 3] = valC
        chain = new Chain(importValue(base, op("import-base1")), op("chain1"), mode)
        run(chain, [], "splice", [G + 1, pCtrl, pB], op("splice1"), { mutationScopeDepth: 0 })
        run(chain, [], "push", [valD], op("push1"), { mutationScopeDepth: 0 })
    } else {
        const leftRaw = new Array(G + 1)
        leftRaw[0] = valA
        const midRaw = new Array(4)
        midRaw[0] = pB
        midRaw[3] = valC
        const tailRaw = [valD, valGarbage]
        const leftChain = new Chain(importValue(leftRaw, op("import-left")), op("left"), mode)
        const midChain = new Chain(importValue(midRaw, op("import-mid")), op("mid"), mode)
        const tailChain = new Chain(importValue(tailRaw, op("import-tail")), op("tail"), mode)
        const midSpliced = run(midChain, [], "splice", [1, pCtrl], op("mid-splice"), {})
        const tailSliced = run(tailChain, [], "slice", [0, 1], op("tail-slice"), {})
        const combined = run(leftChain, [], "concat", [midSpliced, tailSliced], op("concat"), {})
        chain = new Chain(combined, op("chain2"), mode)
        assignPath(leftChain, [], null, op("clear-left"))
        assignPath(midChain, [], null, op("clear-mid"))
        assignPath(tailChain, [], null, op("clear-tail"))
    }
    return { execution, op, chain, refs }
}

function makeControlRef() {
    let x = { buf: new Uint8Array(4096) }
    return new WeakRef(x)
}

function setupPrefixOnly(historyName, G) {
    const pCtrl = new OrderedThenable()
    const pB = new OrderedThenable()
    const { op, chain, refs } = buildH(historyName, CHAIN_MODE.Unordered, G, pCtrl, pB)
    const prefixChain = new Chain(run(chain, [], "slice", [0, 2], op("prefix"), {}), op("prefix-chain"), CHAIN_MODE.Unordered)
    assignPath(chain, [], null, op("drop-source"))
    return { pCtrl, pB, op, prefixChain, refs }
}

async function setupStaggeredCursors(historyName, G, mode) {
    const pCtrl = new OrderedThenable()
    const pB = new OrderedThenable()
    const { op, chain, refs } = buildH(historyName, mode, G, pCtrl, pB)
    const cur1 = iterate(chain, [], op("c1"))
    const step0 = await cur1.next()
    assignPath(step0.value, [], null, op("drop-c1-s0"))
    const cur2 = iterate(chain, [], op("c2"))
    await cur1.return()
    assignPath(chain, [], null, op("drop-source"))
    return { pCtrl, pB, op, cur2, refs }
}

async function readAndDropStep0(cur2, op) {
    const s0 = await cur2.next()
    const tag = (await exportValue(s0.value, [], op("read-s0")))?.tag
    assignPath(s0.value, [], null, op("drop-c2-s0"))
    return tag
}

function snapshot(refs) {
    return {
        A: Boolean(refs.valA.deref()),
        C: Boolean(refs.valC.deref()),
        D: Boolean(refs.valD.deref()),
        G: Boolean(refs.valGarbage.deref()),
    }
}

// Sanity test of measuring tool
const ctrlRef = makeControlRef()
await forceGC()
console.log("Measuring tool control (must be false):", Boolean(ctrlRef.deref()))

for (const historyName of ["H1", "H2"]) {
    // 1. Prefix-only slice(0, 2) while pCtrl stays pending
    const t1 = setupPrefixOnly(historyName, 50)
    await flushMicrotasks(15)
    await forceGC()
    const prefixSnap = snapshot(t1.refs)
    const p0 = await exportValue(t1.prefixChain, [0], t1.op("p0"))
    console.log(`[${historyName}] prefixOnly (pCtrl held): alive=${JSON.stringify(prefixSnap)}, p0=${p0?.tag}`)

    // 2. Staggered cur2 (cur1 pulled 0 and closed; source chain cleared) in Sequential & Unordered
    for (const [mName, mode] of [["Sequential", CHAIN_MODE.Sequential], ["Unordered", CHAIN_MODE.Unordered]]) {
        const t2 = await setupStaggeredCursors(historyName, 50, mode)
        await flushMicrotasks(15)
        await forceGC()
        const beforeC2 = snapshot(t2.refs)

        const tag0 = await readAndDropStep0(t2.cur2, t2.op)
        await flushMicrotasks(15)
        await forceGC()
        const afterC2Read0 = snapshot(t2.refs)

        await t2.cur2.return()
        await flushMicrotasks(15)
        await forceGC()
        const afterC2Close = snapshot(t2.refs)

        console.log(`[${historyName}/${mName}] cur2Unread=${JSON.stringify(beforeC2)}, afterRead0(${tag0})=${JSON.stringify(afterC2Read0)}, afterClose=${JSON.stringify(afterC2Close)}`)
    }
}
