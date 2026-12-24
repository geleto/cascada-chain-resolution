// Ordinals refer to the pinned registry blob. Never apply them to reordered guards.
import assert from "node:assert/strict"
import { readFileSync, writeFileSync } from "node:fs"
import { git, revision } from "./evidence.mjs"

const facts = {
    A: "Array access validity and outstanding whole failure",
    S: "Shape, bounds and count producer",
    P: "Presence and source selection",
    M: "Guaranteed occurrence membership",
    V: "Payload availability",
    E: "Status and structural Error membership",
    W: "Prescribed writes and direct completion"
}

// Each line identifies fact, producer, consumer question and one-based registry rows.
// The operation that creates the fact can be a kernel transition shared by many methods.
const matrix = `
P|Range, slice, splice|Which captured interval or end supplies the point?|1,5,6,12-14,19,20,23,26,28,29,36,37,92
V|Shared operands, reverse and copy|Which captured values can a reader still use?|2,4,7,17,27,34,35,84,86
W|Backing activation and retirement|Which live owner must protect the source?|3,8
A|Complete range|Can data cross before validation finishes?|9,10,90
V|Cursor close|Which issued pull still owns a result?|11
S|Indexed extension and range|Which bounds and width decisions remain live?|15,72,77,250,279,282,312,313,339,342,343
M|Cut and insertion|What can a search or bounded cursor select now?|16,38,45,46
S|Splice and removal|Which exact or maximum length wakes a parked question?|18,22,30-33
E|Splice and removal|Which selected positions or scopes owe failure?|21,24,25
P|copyWithin and fill|Which predecessor range and placement can reach the destination?|39,40,43,44,91
M|Sort|Which occurrences participate exactly once?|41
E|copyWithin and fill|Which errors survive a partial overwrite?|42,243
W|Entry, mutation and publication|Which scope, version and causal result are committed?|47,60,65,151,159,166,219,222,225,227-229,249,344
E|Historical metadata|Which issued status is still required and by whom?|48-50,58,66-68
A|External repair and mutation|Which earlier barrier, target or declared scope controls access?|51-57,61,63,102,147,149,150,152,153,157,287
V|Capture, lookup and delivery|Which selected root, payload or continuation is still needed?|59,62,64,69,73,83,114,131,181,182,233,234,236,259,274
V|Concat|Which operand is borrowed, captured or released?|70,71,78,79,82
V|Method preparation and conversion|Which source can still supply a result or diagnostic?|74,75,80,81,96,112,113,218,252-254,340,341
E|Generated Array program|Does the final query check the whole status?|76
W|Range overwrite|Does a prescribed write advance identity independently of equality?|85,246
W|Storage publication|Are destinations updated, forwarded or detached at last use?|87-89,105-111,235,267,281,284,292,295
A|Managed admission and classification|Is this receiver or identity admitted and still usable?|93,97,98,101,103,104,115-119,126-130,139-142,167-171
V|Sort|Does a comparison or later result still need the argument?|94,95
S|Search, preparation and conversion|Is the needed shape captured independently of discarded output?|99,100,220,221
A|Declaration and snapshot|Which categories and inspected sources can cross the boundary?|120-122,135-137,156,337,338
E|Reception, query and status|Which cause, Boolean or local failure can be observed?|123,125,132-134,138,154,155,158,164,204
W|Import, lease and re-entry|Which relationships and authorities must be restored?|124,160,238
A|Traversal and invocation|Which receiver capabilities or failures can reach a call?|143-146,148,161-163,165
V|Managed and external calls|When is an input, single use or staged output spent?|174-176,178-180,183,184,188-190,192-195,237
W|Invocation, gate and outward return|Which command, guard or rejection still owes completion?|177,185-187,191,251,255-258,323
V|Flat|Which captured Array, path or pending child is still reachable?|196,198,200-202,211
P|Flat|Which positions and ancestry are traversable at this depth?|197,199,209,210,213
M|Flat, concat and repeated spans|Which occurrences survive at the current frontier?|203,207,212
E|Search and repeated slots|Which effective statuses or shared diagnostics are reached?|205,208,244,245
M|Directional and ordered searches|Which run, candidate or terminal source can affect a match?|206,216,217,239
S|Flat expansion|Which count and capacity proof survive discarded work?|214,215
W|Capture and comparison|Which identity or pending partition can still affect equality?|172,173,223,224,314-320,322,330,331
W|Entry discovery and close|Which private or published effects have finished?|226,230-232,327
P|Sparse projection, copy and reversal|Which effective placements survive masking or densification?|240-242,247,248,278
W|Ownership and retirement|Which roots, children, pins or aliases keep an owner active?|260-264,268-273,283,296-300
E|Counter projection and retirement|Which active owner needs a summary or counter edge?|265,266,275-277,280
E|Status, repair and capture|What does a reader see before and after correction?|285,286,288-291,293,294,329
V|Handoff, invocation and retention|Which writer or subscriber still needs protection?|301-310
W|Snapshot and materialization|Which result identities and partition boundaries are authoritative?|311,332-336
W|Delete and assign|Does presence require a write or a dependency on a prior writer?|321,324-326,328
`

const blob = "4e7f9fc41328d611deade74837a69e7764a11943"
// The registry is a standalone declaration module at this exact revision.
// Keep the historical index readable after its live fault hooks are retired.
assert.equal(git("rev-parse", revision + ":test/safeguards/registry.mjs"), blob)
const corrected = "4af5adca9c666f004cbec2e32157d48b6ef83342"
async function registry(id) {
    const source = git("cat-file", "blob", id)
    return (await import("data:text/javascript;base64," + Buffer.from(source).toString("base64"))).SAFEGUARDS
}
const original = await registry(blob)
const SAFEGUARDS = await registry(corrected)
assert.deepEqual(SAFEGUARDS.map(g => g.id), original.map(g => g.id))
const corrections = {
    "array-concat-releases-prepared-parts": "a5cc176 targets the full assignment including receiverOrder, leaving only inputs unreleased.",
    "resumed-writer-releases-own-capture": "a5cc176 removed a title that matched no test. Keep the Promise length witness."
}
assert.deepEqual(SAFEGUARDS.filter((g, i) => JSON.stringify(g) !== JSON.stringify(original[i])).map(g => g.id),
    Object.keys(corrections))

export function safeguards() {
    const byId = new Map()
    for (const line of matrix.trim().split("\n")) {
        const [fact, producer, question, rows] = line.split("|")
        assert(facts[fact], fact)
        for (const item of rows.split(",")) {
            const [start, end = start] = item.split("-").map(Number)
            for (let n = start; n <= end; n++) {
                const entry = SAFEGUARDS[n - 1]
                assert(!byId.has(entry.id), "Repeated " + entry.id)
                byId.set(entry.id, { fact: facts[fact], producer, question, ...entry, n })
            }
        }
    }
    assert.deepEqual(SAFEGUARDS.filter(row => !byId.has(row.id)).map(row => row.id), [])
    return Array.from(byId.values())
}

export function markdown() {
    const indices = safeguards()
    const bySentence = Object.groupBy(indices, row => row.guards)
    const rows = Object.values(bySentence).map(([first, ...rest]) => ({ ...first, all: [first, ...rest] }))
    const lines = ["# Incumbent safeguards", "",
        "The [registry](../safeguards/registry.mjs) at \`" + revision.slice(0, 7) + "\` has " + indices.length +
        " entries and " + rows.length + " distinct guard sentences. The same ordered IDs use the corrected faults and Mocha fragments from `a5cc176`. Both changes are marked below.",
        "", "Two additional guards use [public observations](../array-proof-progress.test.js). `guard/array-overlapping-copy-failures` compares `copy-pair-*` with `copy-one-*`. `guard/array-independent-width-thresholds` checks `width-*` across both settlement orders.",
        "", "Before removing a witness, name its surviving test or exact replacement, run the clean control and show that the matching injected fault still fails. A family link or a port ticket alone cannot retire a guard.",
        "", "The headings use [specification §2](../../docs/array-method-specification.md#2-closed-fact-and-query-vocabulary), the producer and the reader’s question. Kernel transitions cover every method that crosses the boundary. Each \`guard/<id>\` is an existing witness case, including resource and internal failure controls that have no standalone public Array program. Keep the observation when the old fault text loses its target. Historical policy names and growth rules describe the freeze.", ""]
    for (const fact of Object.values(facts)) {
        lines.push("## " + fact, "")
        for (const [key, group] of Object.entries(Object.groupBy(rows.filter(row => row.fact === fact),
            row => row.producer + " · " + row.question))) {
            lines.push("### " + key, "")
            for (const { guards, all } of group) {
                lines.push("- " + guards)
                for (const item of all) {
                    lines.push("  - \`guard/" + item.id + "\`")
                    if (corrections[item.id]) lines.push("    - " + corrections[item.id])
                    for (const title of item.witnesses ?? []) lines.push("    - " + title)
                    if (item.open) lines.push("    - " + item.open)
                }
            }
            lines.push("")
        }
    }
    return lines.join("\n")
}

if (import.meta.main) {
    const file = new URL("INVARIANTS.md", import.meta.url)
    if (process.argv.includes("--write")) writeFileSync(file, markdown())
    else assert.equal(readFileSync(file, "utf8").replaceAll("\r", ""), markdown())
    console.log("Safeguards", SAFEGUARDS.length, "witnesses", SAFEGUARDS.flatMap(g => g.witnesses ?? []).length)
}
