// F1 Indexed access and shape. Public API only. Expectations are written from
// AGENTS.md "Language Graph", data-limitations "Logical Arrays"/"Mutation scopes",
// array-method-specification section 10, iterate-plan "Assigned length validity".
import { Checker, h } from "./lib-check.mjs"
const { r } = h
const C = new Checker("F1")
const MODES = ["Complete", "Sequential", "Unordered"]

const X = (chain, path, ctx, names) => h.settle(r.export(chain, path, ctx), ctx, names)
const P = (chain, path, ctx, names) => h.settle(new r.Chain(r.lookupPath(chain, path, ctx), ctx).constructor ? r.export(new r.Chain(r.lookupPath(chain, path, ctx), ctx), [], ctx) : undefined, ctx, names)
// identity: does the Array currently at chain/path still have the identity captured in `before`?
function identityHolder(chain, path, ctx) { return new r.Chain([r.lookupPath(chain, path, ctx)], ctx) }
const sameIdentity = (before, chain, path, ctx) => h.settle(r.run(before, [], "includes", [r.lookupPath(chain, path, ctx)], ctx, {}), ctx)
const present = async (chain, i, ctx) => { const e = await r.export(chain, [], ctx); return Array.isArray(e) ? String(i in e) : h.describe(e) }

// ---- identity probe self-test (control for the measuring tool)
{
    const ctx = h.context("F1 id"), S = new r.Chain(["A"], ctx)
    let before = identityHolder(S, [], ctx)
    C.expect("idprobe: untouched", await sameIdentity(before, S, [], ctx), "true")
    r.assignPath(S, [0], "A", ctx, 0)
    C.expect("idprobe: same-value assignment is effective", await sameIdentity(before, S, [], ctx), "false", "data-limitations Managed identity")
    before = identityHolder(S, [], ctx)
    r.deletePath(S, [5], ctx, 0)
    C.expect("idprobe: deleting absent index is a no-op", await sameIdentity(before, S, [], ctx), "true", "data-limitations: deleting absent Array positions is nonpublishing")
}

for (const mode of MODES) {
    const M = h.MODES[mode]
    // ---- F1.1 poisonPath grows at a missing index; repair restores hole, keeps length
    {
        const ctx = h.context("F1.1"), E = h.poison("E", ctx), names = { E }
        const S = new r.Chain(["A"], ctx, M)
        const snap = r.capturePath(S, [], ctx, M)
        const before = identityHolder(S, [], ctx)
        const pp = r.poisonPath(S, [3], E, ctx)
        C.expect(`${mode} 1.1 poisonPath result`, await h.settle(pp, ctx, names), "E", "integration.md: poisonPath returns the causal poison (corrected expectation)")
        C.expect(`${mode} 1.1 length after poisonPath[3]`, await h.settle(r.lookupPath(S, ["length"], ctx), ctx), "4", "AGENTS Language Graph: creating an Error at a missing index commits growth")
        C.expect(`${mode} 1.1 point[3]`, await h.settle(r.lookupPath(S, [3], ctx), ctx, names), "E")
        C.expect(`${mode} 1.1 point[0] unaffected`, await h.settle(r.lookupPath(S, [0], ctx), ctx, names), "A")
        C.expect(`${mode} 1.1 isPoisoned[3]`, await h.settle(r.isPoisoned(S, [3], ctx), ctx), "true")
        C.expect(`${mode} 1.1 isPoisoned[] (child flag does not poison parent)`, await h.settle(r.isPoisoned(S, [], ctx), ctx), "false", "poison-policy 4")
        C.expect(`${mode} 1.1 hasError[]`, await h.settle(r.hasError(S, [], ctx), ctx), "true")
        C.expect(`${mode} 1.1 getErrors[]`, await h.settle(r.getErrors(S, [], ctx), ctx, names), "E")
        C.expect(`${mode} 1.1 identity advanced by poisonPath`, await sameIdentity(before, S, [], ctx), "false")
        C.expect(`${mode} 1.1 snapshot before poisonPath`, await X(snap, [], ctx, names), "[A]")
        const rep = r.repairPath(S, [3], ctx)
        C.expect(`${mode} 1.1 repair result`, await h.settle(rep, ctx, names), "undefined")
        C.expect(`${mode} 1.1 after repair export`, await X(S, [], ctx, names), "[A,<hole>,<hole>,<hole>]", "repair restores the hole without shrinking length")
        C.expect(`${mode} 1.1 after repair hasError`, await h.settle(r.hasError(S, [], ctx), ctx), "false")
        const before2 = identityHolder(S, [], ctx)
        r.repairPath(S, [3], ctx)
        C.expect(`${mode} 1.1 healthy repair is a no-op`, await sameIdentity(before2, S, [], ctx), "true", "data-limitations: repairing healthy data publishes nothing")
    }
    // ---- F1.2 rejected stored payload poisons only that value; repair leaves data poison
    for (const timing of ["ready", "ordered"]) {
        const ctx = h.context("F1.2"), E = h.poison("E", ctx), names = { E }
        const S = new r.Chain(["A", "B"], ctx, M)
        const c = timing === "ordered" ? h.control("ordered", ctx) : undefined
        r.assignPath(S, [1], c ? c.value : E, ctx, 0)
        const early0 = h.now(r.lookupPath(S, [0], ctx), ctx, names), earlyLen = h.now(r.lookupPath(S, ["length"], ctx), ctx, names)
        const early1 = h.now(r.lookupPath(S, [1], ctx), ctx, names)
        C.expect(`${mode}/${timing} 1.2 point[0] while payload held`, early0, "A", "poison-policy: stored payload adds no Array-wide dependency")
        C.expect(`${mode}/${timing} 1.2 length while payload held`, earlyLen, "2")
        C.expect(`${mode}/${timing} 1.2 point[1] while payload held`, early1, timing === "ordered" ? "pending" : "E")
        c?.reject(E)
        await h.turns(2)
        C.expect(`${mode}/${timing} 1.2 point[1]`, await h.settle(r.lookupPath(S, [1], ctx), ctx, names), "E")
        r.repairPath(S, [1], ctx)
        C.expect(`${mode}/${timing} 1.2 repair leaves payload poison`, await h.settle(r.lookupPath(S, [1], ctx), ctx, names), "E", "repair-simplification: ordinary Error value unchanged")
        r.assignPath(S, [1], "C", ctx, 0)
        C.expect(`${mode}/${timing} 1.2 replacement`, await X(S, [], ctx, names), "[A,C]")
    }
    // ---- F1.3 explicit length assignment: wait, failure ownership, sibling, repair
    for (const timing of ["ready", "ordered"]) for (const outcome of [1, -1]) for (const scope of ["a", "root"]) {
        const ctx = h.context("F1.3"), names = {}
        const S = new r.Chain({ a: ["A", "B"], tag: 0 }, ctx, M)
        const old = r.capturePath(S, ["a"], ctx, M)
        const c = timing === "ordered" ? h.control("ordered", ctx) : undefined
        const w = r.assignPath(S, ["a", "length"], c ? c.value : outcome, ctx, scope === "root" ? 0 : 1)
        const read0 = r.lookupPath(S, ["a", 0], ctx)
        const cursor = r.iterate(S, ["a"], ctx)
        const first = cursor.next().then(s => s.done ? "done" : r.lookupPath(s.value, [], ctx), e => "rejected:" + h.describe(e))
        r.assignPath(S, ["tag"], 9, ctx, 1)
        const tagEarly = h.now(r.lookupPath(S, ["tag"], ctx), ctx)
        const k = `${mode}/${timing}/n=${outcome}/scope=${scope} 1.3`
        if (timing === "ordered") {
            C.expect(`${k} point[0] waits for pending length`, h.now(read0, ctx), "pending", "iterate-plan Assigned length validity (every mode)")
            C.expect(`${k} tag readable (sibling) while length pending`, tagEarly, scope === "root" ? "pending" : "9")
            c.resolve(outcome)
        }
        await h.turns(3)
        const lengthFailure = outcome === -1
        C.expect(`${k} point[0]`, await h.settle(read0, ctx, names), lengthFailure ? /^poison/ : "A")
        C.expect(`${k} first step`, await h.settle(await first, ctx, names), lengthFailure ? /^rejected:poison/ : "A")
        C.expect(`${k} old capture`, await X(old, [], ctx, names), "[A,B]")
        const wv = await h.settle(w, ctx, names)
        C.info(`${k} assignment result (issuance acknowledgement; no documented value)`, wv)
        C.expect(`${k} tag after`, await h.settle(r.lookupPath(S, ["tag"], ctx), ctx, names), lengthFailure && scope === "root" ? /^poison/ : "9")
        r.repairPath(S, scope === "root" ? [] : ["a"], ctx)
        C.expect(`${k} after repair a`, await X(S, ["a"], ctx, names), lengthFailure ? "[A,B]" : "[A]")
        C.expect(`${k} after repair tag`, await h.settle(r.lookupPath(S, ["tag"], ctx), ctx, names), lengthFailure && scope === "root" ? "0" : "9")
    }
    // ---- F1.4 deletion
    {
        const ctx = h.context("F1.4"), E = h.poison("E", ctx), names = { E }
        const S = new r.Chain(["A", "B", "C"], ctx, M)
        r.deletePath(S, [1], ctx, 0)
        C.expect(`${mode} 1.4 delete present`, await X(S, [], ctx, names), "[A,<hole>,C]")
        let before = identityHolder(S, [], ctx)
        r.deletePath(S, [1], ctx, 0)
        C.expect(`${mode} 1.4 delete hole is no-op`, await sameIdentity(before, S, [], ctx), "true")
        r.poisonPath(S, [1], E, ctx)
        before = identityHolder(S, [], ctx)
        r.deletePath(S, [1], ctx, 0)
        C.expect(`${mode} 1.4 delete flagged hole is effective`, await sameIdentity(before, S, [], ctx), "false", "spec 10: explicit deletion clears selected status even on a hole")
        C.expect(`${mode} 1.4 after delete flagged hole`, await X(S, [], ctx, names), "[A,<hole>,C]")
        // delete a pending payload without consuming it
        const never = h.control("ordered", ctx)
        r.assignPath(S, [2], never.value, ctx, 0)
        const d = r.deletePath(S, [2], ctx, 0)
        C.expect(`${mode} 1.4 delete pending payload result ready`, h.now(d, ctx, names), "undefined", "AGENTS: final write/delete does not consume the old target")
        C.expect(`${mode} 1.4 export after deleting pending payload`, h.now(r.export(S, [], ctx), ctx, names), "[A,<hole>,<hole>]")
    }
    // ---- F1.7 sparse growth, truncation, pending key
    for (const timing of ["ready", "ordered"]) {
        const ctx = h.context("F1.7"), names = {}
        const S = new r.Chain(["A", "B"], ctx, M)
        r.assignPath(S, [5], "F", ctx, 0)
        C.expect(`${mode}/${timing} 1.7 sparse growth`, await X(S, [], ctx), "[A,B,<hole>,<hole>,<hole>,F]")
        r.assignPath(S, ["length"], 1, ctx, 0)
        C.expect(`${mode}/${timing} 1.7 truncation`, await X(S, [], ctx), "[A]")
        r.assignPath(S, ["length"], 3, ctx, 0)
        C.expect(`${mode}/${timing} 1.7 length growth`, await X(S, [], ctx), "[A,<hole>,<hole>]")
        const key = timing === "ordered" ? h.control("ordered", ctx) : undefined
        r.assignPath(S, [key ? key.value : 1], "K", ctx, 0)
        const read0 = r.lookupPath(S, [0], ctx), len = r.lookupPath(S, ["length"], ctx)
        if (key) {
            C.expect(`${mode}/${timing} 1.7 point[0] while general key pending`, h.now(read0, ctx), "pending", "spec 5: an unresolved key may select length")
            key.resolve(1)
        }
        C.expect(`${mode}/${timing} 1.7 after key`, await X(S, [], ctx), "[A,K,<hole>]")
        C.expect(`${mode}/${timing} 1.7 point[0]`, await h.settle(read0, ctx), "A")
        C.expect(`${mode}/${timing} 1.7 length`, await h.settle(len, ctx), "3")
    }
}

// ---- F1.5 hole / present undefined / payload Error / flagged hole / flagged value matrix
const kinds = ["hole", "undef", "payloadE", "flaggedHole", "flaggedA"]
const expectations = {
    // [at(0), includes(undefined), indexOf(undefined), join(), toString(), slice(), toReversed(), flat(0)]
    hole: ["undefined", "true", "-1", "", "", "[<hole>]", "[undefined]", "[]"],
    undef: ["undefined", "true", "0", "", "", "[undefined]", "[undefined]", "[undefined]"],
    payloadE: ["E", "false", "-1", "E", "E", "E", "E", "E"],
    flaggedHole: ["E", "E", "-1", "E", "E", "E", "E", "[]"],
    flaggedA: ["E", "E", "E", "E", "E", "E", "E", "E"],
}
for (const mode of MODES) for (const kind of kinds) {
    const ctx = h.context("F1.5"), E = h.poison("E", ctx), names = { E }
    const initial = kind === "hole" || kind === "flaggedHole" ? [,] : kind === "undef" ? [undefined] : kind === "payloadE" ? [E] : ["A"]
    const S = new r.Chain(initial, ctx, h.MODES[mode])
    if (kind.startsWith("flagged")) r.poisonPath(S, [0], E, ctx)
    const obs = async (method, args) => h.settle(r.export(new r.Chain(r.run(S, [], method, args, ctx, {}), ctx, h.MODES[mode]), [], ctx), ctx, names)
    const got = [await obs("at", [0]), await obs("includes", [undefined]), await obs("indexOf", [undefined]), await obs("join", []),
        await obs("toString", []), await obs("slice", []), await obs("toReversed", []), await obs("flat", [0])]
    const names8 = ["at(0)", "includes(undefined)", "indexOf(undefined)", "join()", "toString()", "slice()", "toReversed()", "flat(0)"]
    got.forEach((g, i) => C.expect(`${mode} 1.5 ${kind} ${names8[i]}`, g, expectations[kind][i], "spec 10 flagged-hole projections"))
    // copies keep the flag repairably (slice) / as present undefined (toReversed)
    if (kind === "flaggedHole") {
        const sl = new r.Chain(r.run(S, [], "slice", [], ctx, {}), ctx, h.MODES[mode])
        const tr = new r.Chain(r.run(S, [], "toReversed", [], ctx, {}), ctx, h.MODES[mode])
        r.repairPath(sl, [0], ctx); r.repairPath(tr, [0], ctx)
        C.expect(`${mode} 1.5 flaggedHole slice copy repaired`, await X(sl, [], ctx, names), "[<hole>]")
        C.expect(`${mode} 1.5 flaggedHole toReversed copy repaired`, await X(tr, [], ctx, names), "[undefined]")
        C.expect(`${mode} 1.5 flaggedHole source still flagged`, await h.settle(r.lookupPath(S, [0], ctx), ctx, names), "E")
    }
    // iteration first step
    const cursor = r.iterate(S, [], ctx)
    const step = await cursor.next().then(s => s.done ? "done" : h.settle(r.export(s.value, [], ctx), ctx, names), e => "rejected:" + h.describe(e, names))
    const expectedStep = { hole: "undefined", undef: "undefined", payloadE: "E", flaggedHole: "rejected:E", flaggedA: "rejected:E" }[kind]
    C.expect(`${mode} 1.5 ${kind} first step`, await step, expectedStep, "iterate-plan cursor step 4/5")
    C.expect(`${mode} 1.5 ${kind} hasError`, await h.settle(r.hasError(S, [], ctx), ctx), kind === "hole" || kind === "undef" ? "false" : "true")
    C.expect(`${mode} 1.5 ${kind} isPoisoned[0]`, await h.settle(r.isPoisoned(S, [0], ctx), ctx), kind === "hole" || kind === "undef" ? "false" : "true")
    if (kind.startsWith("flagged")) {
        r.repairPath(S, [0], ctx)
        C.expect(`${mode} 1.5 ${kind} repaired`, await X(S, [], ctx, names), kind === "flaggedHole" ? "[<hole>]" : "[A]")
    }
}

process.exitCode = C.report() ? 1 : 0
