// Treat prose programs and each row of an example table as individually
// addressable source cases. Retain original wording by Git blob, including controls
// and preconditions. A related probe never implies that the whole row ran.
import { execFileSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import { readFileSync, writeFileSync } from "node:fs"
import assert from "node:assert/strict"
import { git, root, revision, archive } from "./evidence.mjs"

const documents = {
    spec: "docs/array-method-specification.md", iterate: "iterate-plan.md", poison: "poison-policy-plan.md",
    storage: "docs/array-view.md", bounds: "docs/work-bounds.md", recovery: "docs/array-recovery.md",
    scatter: "docs/array-scatter.md", views: "docs/array-iteration-views.md",
    assignment: "docs/array-scatter-assignment.md", methods: "docs/array-method-additions.md",
    typed: "docs/array-typed-thenables.md", integration: "docs/integration.md", data: "docs/data-limitations.md",
    entry: "docs/enter.md", plan: "docs/array-rewrite-plan-claude.md",
    interaction: "docs/array-interaction-audit.md", structural: "docs/array-structural-rewrite.md",
    follow: "docs/array-structural-follow-up.md", handoff: "docs/array-structural-follow-up-handoff.md",
    retrospective: "docs/array-iteration-retrospective.md", simplify: "simplifications.md",
    streaming: "docs/streaming-compound-error-causes-plan.md", repair: "repair-simplification-plan.md",
    history: "docs/array-rewrite-history.md", guardrails: "AGENTS.md"
}

// Start line, contract, related examples. An interval ends immediately before the next start.
// A source case includes its entire original setup and expectation, not a generated prediction.
const references = {
    spec: [
        [1, "D20/D23", "share-*,plain-*"], [62, "§2", "edge-*,reflect-*,conversion-*"],
        [102, "§3", "coord-*,probe32-*"], [130, "§4", "loss-*,insert-*"],
        [145, "§5", "remove-*,zero-splice-*,eq-rear-*"], [177, "§6", "copy-*,audit-f2-*"],
        [227, "§7", "sort-*,e8-*"], [261, "§8", "flat-*,native-cycle-*,self-capture"],
        [291, "§9", "search-*,audit-fg-*,separator-*"], [308, "§10", "role-*,flagged-hole-*"],
        [336, "§11", "alias-*,release-argument-*,handoff-*"], [368, "§12", "audit-f5-*,audit-f6-*"],
        [400, "§13", "eq-*"]
    ],
    iterate: [
        [1, "D33", "sparse-loop,view-default,save-*"], [106, "D11", "issuer-*"],
        [128, "§2", "edge-*,insert-*,held-final-*"], [217, "D17", "zero-splice-*,copy-self,search-*"],
        [252, "§5", "probe40-*,share-*"], [290, "D23", "plain-*,eq-*"], [331, "D17", "search-*"],
        [350, "D30", "key-*"], [356, "D21", "child-*,handoff-*,alias-*"], [415, "D20", "share-*,insert-*"],
        [480, "D26", "loss-*,role-*,skip-*"], [564, "D33", "sparse-loop,metadata-close,role-*"],
        [637, "D33", "effect,count-only,optional-*"], [701, "E6", "rank-*,skip-*,moving-*"],
        [763, "D33", "roles,ordinal,metadata-close"], [795, "§5.8", "release-argument-*,alias-*"],
        [867, "D3", "repair-*,child-*"], [877, "§6", "eq-*"], [971, "§7.1", "insert-*,sparse-loop,save-*"],
        [1075, "D21", "sparse-loop,metadata-close"], [1089, "D12", "resize-*,deferred-*,footer-*"],
        [1234, "D23", "copy-self"], [1248, "D33", "view-default,roles"]
    ],
    poison: [
        [1, "D33", "view-default,save-*,insert-*"], [125, "D12", "footer-*,resize-*"],
        [151, "D11", "role-*,sort-*"], [169, "D26", "loss-*,split-*,repair-*"],
        [256, "D21", "narrow-*,role-*"], [270, "D5", "getErrors-*,hasError-*,issuer-*"],
        [296, "D3", "repair-*,flagged-hole-*"], [308, "D11", "skip-*,role-append,issuer-*"]
    ],
    storage: [[1, "D21", "alias-*,role-*,known-input"], [52, "§5.4", "probe40-*,coord-*"],
        [68, "§5.8", "release-backing-*,copy-*,alias-*"], [114, "§5.9", "preparer-*,narrow-*"]],
    bounds: [[1, "§5.7", "authority-*,preparer-*"], [21, "§5.7", "audit-fa-*,audit-f5-*,audit-f6-*"],
        [57, "§5.8", "release-argument-*,snapshot-*"]],
    recovery: [[1, "D26", "loss-*,role-*,marker-proof"], [29, "D5", "terminal-*,report-demand,getErrors-*"],
        [45, "D5", "conversion-*,preparer-*"], [69, "D5", "typed-selection,typed-copy"],
        [93, "D5", "typed-converted,conversion-*"], [115, "D17", "search-*,typed-search"], [134, "D11", "issuer-*"]],
    scatter: [[1, "D26", "split-*,footer-ties-*"], [63, "D26", "surround-*,terminal-*"],
        [103, "D26", "gaps-*,tie-*,split-*"], [159, "D26", "collapse-*,empty-gap-*"],
        [207, "D26", "empty-gap-*,share-*,tie-*"], [254, "D11", "flat-*,role-*"],
        [285, "D23", "copy-self,share-*"], [295, "D33", "roles,program-six-*"],
        [342, "D33", "zero-field,ordinal"], [359, "D3", "repair-*,gap-collapse"],
        [391, "D33", "ordinal,rank-*,optional-*"], [444, "D26", "gaps-*,double-*"],
        [472, "§5.7", "gap-collapse,ordinal"], [529, "§5.7", "split-*,double-*,empty-gap-*"],
        [589, "§5.7", "patterned,local-causes"], [656, "D26", "split-*,repair-*,gaps-*"],
        [724, "D21", "role-*,save-*,child-policy"]],
    views: [[1, "D33", "view-default,effect"], [40, "D21", "save-*,view-type,view-failure,view-identity,view-capture,child-policy"],
        [62, "D33", "roles,role-*,terminal-*"], [82, "D28", "count-only,zero-field"],
        [100, "D33", "optional-*,metadata-close"], [118, "D33", "moving-*,held-final-*"],
        [140, "D33", "metadata-close,ordinal,zero-field"], [172, "D33", "collapse-*,program-six-*,admission-*,later-rank-*"]],
    assignment: [[1, "D30", "key-*,old-end"], [43, "D30", "signed-copy-*,erasure-*,typed-copy-root"],
        [63, "D30", "path-*,probe29"], [71, "D30", "bounds-*,zero-field"], [114, "D30", "failed-*,after-cut-*,full-key"],
        [139, "D30", "failed-*,discover-*,after-cut-*"], [165, "D30", "key-*,key-release,empty-rejection,known-input"],
        [193, "D30", "key-*,correct-*"], [199, "D30", "payload-*,key-release"], [201, "D30", "optional-key-*,empty-rejection"]],
    methods: [[1, "D31", "new-*,extra-*"], [35, "D31", "new-grow*,new-trim*,additional-*"],
        [57, "D31", "new-setAt!,new-deleteAt!,new-hasOwnAt,new-lengthAtLeast,new-lastOffsetOf"],
        [79, "D31", "new-sliceCount,new-fillCount!,new-copyWithinCount!,eq-batch*"],
        [115, "D31", "additional-*"]],
    typed: [[1, "D32", "typed-uses-*"], [33, "D32", "typed-convert-*,typed-compile"],
        [73, "D32", "typed-convert-*,typed-shape"], [106, "D32", "typed-operator,typed-handoff"],
        [146, "D32", "typed-selection,typed-permission,typed-handoff,handoff-*"],
        [187, "D32", "typed-copy,typed-selection,typed-boolean,typed-permission"],
        [233, "D32", "typed-shape,typed-control,typed-delete"], [322, "D32", "typed-twice-*,typed-converted"],
        [359, "D32", "typed-converted,conversion-*"], [389, "D32", "typed-nested,typed-authority,host-*"],
        [427, "D32", "typed-search,typed-moving"], [454, "D32", "typed-length,footer-*"],
        [470, "D32", "typed-shape,typed-boolean,typed-moving,typed-copy-root,typed-control"],
        [483, "D32", "typed-uses-*,typed-twice-*,typed-retirement"], [534, "D32", "typed-compile,typed-operator"]],
    entry: [[1, "D11", "issuer-*,authority-*"]], integration: [[1, "D33", "view-default,count-only,effect,ordinal"],
        [45, "D32", "typed-compile,typed-handoff"], [61, "D21", "handoff-*,alias-*,snapshot-*,authority-*"]],
    data: [[1, "D21", "handoff-*,snapshot-*,alias-*"], [87, "D5", "preparer-*,getErrors-*"],
        [176, "D21", "share-*,handoff-*"], [341, "D23", "plain-*,extra-*,role-*"],
        [377, "§5.9", "host-*,authority-*,snapshot-*"]],
    interaction: [[1, "§6", "audit-*,eq-*"]], structural: [[1, "§5.7", "audit-*,edge-*,rank-*"]],
    follow: [[1, "§5.8", "release-backing-*,audit-*"]], handoff: [[1, "§5.8", "release-backing-*,alias-*,audit-*"]],
    retrospective: [[1, "§8.1", "audit-*"]], simplify: [[1, "§5.15", "share-*,audit-*"]],
    streaming: [[1, "D5", "report-demand,terminal-*"]], repair: [[1, "D3", "child-*,repair-*"]],
    history: [[1, "§8.1", "local-causes,patterned,moving-*"]], guardrails: [[1, "§5.1", "authority-*,handoff-*,alias-*"]],
    plan: [
        [1, "§2", "edge-*"], [134, "§5.1", "share-*,child-*"], [169, "§5.2", "share-*,fixed-*,split-*"], [232, "D12", "feedback-*"], [236, "§5.2", "share-*,split-*"],
        [256, "D32", "typed-shape,typed-converted"], [280, "§5.2", "insert-*,share-*"],
        [351, "§5.3", "flagged-hole-*,role-*"], [387, "§5.4", "coord-*,coordinate-order-*"],
        [415, "§5.5", "edge-*,rank-*"], [467, "§5.6", "copy-*,erasure-*"],
        [500, "D17", "edge-*,clip-*,probe40-*"], [506, "D32", "typed-boolean,typed-shape"],
        [508, "§5.6", "sort-*,erasure-*"], [514, "D26", "gaps-*,collapse-*"],
        [516, "§5.6", "erasure-*,copy-*"], [520, "E5", "reflect-*,flagged-hole-*"],
        [522, "D26", "insert-*,repair-*,search-ranks-*"], [527, "D33", "release-zero-*,release-reject-*"],
        [528, "D3", "child-*"], [529, "D33", "terminal-*,roles"], [530, "D26", "surround-*,footer-ties-*,double-*"],
        [537, "D26", "empty-gap-*,gaps-*,tie-*"], [544, "D33", "marker-proof,roles,view-capture"],
        [545, "D26", "collapse-*,empty-gap-*,new-growTo!"], [552, "D26", "patterned,local-causes,gap-collapse"],
        [555, "D33", "ordinal,zero-field"], [560, "D26", "split-*,double-*,gaps-*"],
        [563, "D26", "fixed-*,split-*,surround-*"], [573, "D26", "gaps-*,empty-gap-*,double-*"],
        [580, "D26", "loss-*,split-*,gaps-*"], [583, "D11", "flat-*,patterned"],
        [586, "D33", "role-*,program-six-*,count-only"], [593, "D17", "loss-*,clip-*,presence-*,probe32-*"],
        [601, "D12", "footer-*,exports-*,independent-*,service-*,started-*,scope-*,late-call"], [609, "§5.4", "coord-signed-*,coord-many-*"],
        [611, "D11/D12", "flat-*,native-cycle-*,self-capture"], [617, "D17", "independent-*,zero-splice-*,sort-*"],
        [623, "D30", "failed-*,key-*,bounds-*,full-key,empty-rejection,after-cut-*"],
        [624, "D25", "delete-length-*,nested-length-*,length-edit-*"], [626, "D30", "failed-*,key-*,correct-*,optional-key-*"],
        [635, "D17", "zero-splice-*,search-*"], [637, "D32", "typed-search,typed-shape,typed-copy-root"],
        [640, "D30", "failed-*,presence-*,path-*"], [645, "D11", "flat-*,separator-*,issuer-*,remove-*"],
        [650, "D12", "resize-*,deferred-*,splice!-*,toSpliced-*"], [656, "D26", "gap-collapse,patterned"],
        [660, "D12", "retired-capacity,late-call,flat-*,gap-collapse"], [666, "§5.6", "erasure-*,sort-*,program-six-*,plain-*"],
        [674, "§5.7", "audit-f5-*,audit-f6-*,patterned"], [713, "§5.8", "release-argument-*,release-backing-*"],
        [738, "§5.9", "handoff-*,narrow-*,share-*,child-*,authority-*,destination-*"], [776, "§5.10", "ordinal,skip-*,effect"],
        [784, "§5.11", "eq-*"], [811, "§5.12", "share-*,audit-*"], [876, "§5.13", "audit-*"],
        [895, "§5.14", "probe29,probe40-*,e8-*,rank-*"], [911, "§5.15", "share-*,alias-*,narrow-*"],
        [948, "§5.16", "edge-*,search-*,optional-*"], [1016, "§5.17", "view-default,view-capture,child-policy"],
        [1068, "D30", "key-*"], [1082, "D31", "new-*"], [1090, "D26", "tie-*,gaps-*,loss-*"],
        [1131, "D3", "child-*,repair-*,roles"], [1186, "D21", "role-*,save-*,child-policy"],
        [1244, "§6", "eq-*,typed-uses-*"], [1252, "D21", "capture-slot-*"], [1253, "D32", "typed-uses-*,handoff-*"],
        [1254, "D3", "child-*,repair-*"], [1255, "D17", "narrow-*"], [1256, "D21", "alias-*,destination-*"],
        [1257, "D26", "empty-gap-*,gap-collapse"], [1258, "D12", "feedback-*,service-*,started-*,scope-*,footer-*"],
        [1259, "D21", "snapshot-*"], [1260, "§5.9", "authority-*"], [1261, "E8", "descriptor-*,e8-*"],
        [1262, "§5.8", "release-argument-*,release-backing-*"], [1264, "§6", "eq-*,typed-uses-*"],
        [1302, "§6.routes", "eq-*,typed-uses-*,rel-*"], [1322, "§6", "eq-*,program-six-*"], [1401, "§7.1", "edge-*,program-six-*,share-*,two-engines,correlated-*,copy-*"],
        [1481, "§8", "audit-*"], [1583, "§9", "edge-*,effect"], [1618, "§10", "probe40-*,coord-*"],
        [1692, "§11", "edge-*,program-six-*"]
    ]
}

// A section-level comparison is navigation. The §5.6 ledger records the
// narrower replay claim for each exact pinned row and its opposing control.
export function witnessRows(ids) {
    const source = readFileSync(new URL("WITNESSES.md", import.meta.url), "utf8")
    const map = new Map()
    for (const row of source.split(/\r?\n/).filter(s => /^\| \d+ \|/.test(s))) {
        const [, line, status, cases, reason] = row.split("|").map(s => s.trim())
        const related = Array.from(cases.matchAll(/`([^`]+)`/g), m => m[1])
        assert(["exact", "partial", "future", "retained"].includes(status), row)
        assert(reason && (status === "retained" ? cases === "—" : related.length > 0), row)
        for (const ref of related) assert(ids.some(id => ref.endsWith("*") ?
            id.startsWith(ref.slice(0, -1)) : id === ref), "Missing witness " + ref + " for " + line)
        assert(!map.has(+line))
        map.set(+line, { status, related, reason })
    }
    assert.equal(map.size, 167)
    return map
}

const reasons = {
    spec: "Legacy specification. Preserve the named reduction and full outcome. Re-adjudicate mode, recovery and capacity changes in L0.",
    iterate: "Legacy mode, scheduling or issuer assertion. Phase 6 replaces mode entry. Compiler-only actions require the integration path.",
    poison: "Incumbent policy. Compare D26 recovery and D33 traversal separately. Old delivery modes cannot implement the target.",
    storage: "Representation and retention evidence. Private backing or lifetime checks need the original instrumentation.",
    bounds: "Work obligation. Compare size series and live consumers, not just the scalar answer.",
    recovery: "Revised D5 and recovery obligations. The incumbent lacks structural group and use transport.",
    scatter: "Unplaced support, split groups or structural roles require D26. Preserve explicit cells and gap tokens in L0.",
    views: "D33 policy is not a Chain constructor argument. Saved selection, count and compiler effects require the successor.",
    assignment: "D30 replaces growth, D7, the empty D26 alternative and D29. Keep the incumbent observation separately.",
    methods: "D31 entries do not exist. Check through the new API in Phase 6. Old signatures are compatibility controls.",
    typed: "Trusted use, domain and permission have no incumbent public entry. Keep ordinary handoff and compiled controls separate.",
    integration: "The current kernel and sibling compiler do not yet share the proposed managed filter entry.",
    data: "Boundary contract. Use the existing kernel admission, attribution, ownership and authority witnesses.",
    entry: "Entry authority, capture and release depend on real kernel work, beyond pure layout.",
    interaction: "Historical audit. Retain its named caller, opposition and reproducer at the reported revision.",
    structural: "Historical structural experiment. The named source revisions and work instruments are distinct from this freeze.",
    follow: "Historical bound and release evidence. Keep its original scale and lifetime controls.",
    handoff: "Historical ownership experiment. Reproduction requires the original revision and host lifetime observer.",
    retrospective: "Historical comparison. Use the original report, regression route and named counter or public result.",
    simplify: "Historical simplification decisions. Retain the stated failure or cost separately from the proposed implementation.",
    streaming: "Later streaming phase. Current delivery owes a completed Error. Preserve capture, membership and independent progress now.",
    history: "Historical revision control. Never use a superseded alternative as an expected public result.",
    repair: "Legacy repair and publication controls. D3 structural repair is shallow and does not visit indexed payloads.",
    guardrails: "Shared boundary rule or development constraint. No independent Array opcode.",
    plan: "Design or verification constraint. Retain the stated proof, opposing input and cost for the named phase."
}

function planReason(line) {
    if (line >= 1401 && line < 1481) return "Pilot and phase scope. See phases.mjs for exactly the seven named Gate A groups."
    if (line >= 1481 && line < 1583) return "Source inventory obligation. Consult the verified §8.2 ledger and last-caller inventory."
    if (line >= 1016 && line < 1244) return "Successor rule. Separate the old mode, D26 recovery, D30 writes, D32 use and D33 policy."
    return reasons.plan
}

// All paths are relative to the pinned commit. Read blobs in one batch so later
// changes, renames and deletions cannot silently change a harvested witness.
export function tree(ref) {
    return git("ls-tree", "-r", ref).split("\n").map(line => {
        const [prefix, path] = line.split("\t")
        return { path, blob: prefix.split(" ")[2] }
    })
}
export function blobs(files) {
    const unique = Array.from(new Set(files.map(f => f.blob)))
    const bytes = execFileSync("git", ["cat-file", "--batch"], { cwd: fileURLToPath(root),
        input: unique.join("\n") + "\n", maxBuffer: 48 * 1024 * 1024, windowsHide: true })
    const out = new Map()
    let i = 0
    for (const id of unique) {
        const end = bytes.indexOf(10, i)
        const [hash, type, length] = bytes.toString("utf8", i, end).split(" ")
        assert.equal(hash, id)
        assert.equal(type, "blob")
        i = end + 1
        out.set(hash, bytes.toString("utf8", i, i + Number(length)).replaceAll("\r", "").split("\n"))
        i += Number(length) + 1
    }
    return out
}

function blocks(lines) {
    const rows = []
    for (let i = 0; i < lines.length; i++) {
        const s = lines[i], start = i + 1
        if (!s.trim() || /^#+ /.test(s) || /^\[[^\]]+\]:/.test(s)) continue
        let kind = "prose"
        if (/^\s*```/.test(s)) {
            kind = "block"
            do i++
            while (i < lines.length && !/^\s*```/.test(lines[i]))
            assert(i < lines.length, "Unclosed fence at " + start)
        } else if (s.startsWith("|")) {
            if (/^\| *:?-{2}/.test(s) || /^\| *:?-{2}/.test(lines[i + 1])) continue
            kind = "row"
        } else if (/^\s*(?:[-*]|\d+\.) /.test(s)) kind = "item"
        else {
            while (lines[i + 1]?.trim() && !/^(?:#|\||\s*(?:[-*] |\d+\. |```))/.test(lines[i + 1])) i++
        }
        const text = lines.slice(start - 1, i + 1).join("\n")
        rows.push({ start, end: i + 1, kind, text })
    }
    return rows
}

function originalRoutes(lines) {
    const map = new Map()
    for (let i = 256; i < 266; i++) {
        const [, title, ids] = lines[i].split("|")
        if (!ids || !/\d/.test(ids)) continue
        for (const tag of ids.split(",")) {
            const n = Number(tag)
            assert(!map.has(n))
            map.set(n, { line: i + 1, name: title.trim().split(". ")[0] })
        }
    }
    assert.equal(map.size, 78)
    return map
}

function harvestNotes(ids, files, contents) {
    const rows = []
    const docs = []
    const routes = []
    const witnesses = witnessRows(ids)
    const related = (patterns, file) => patterns.split(",").map(pat => {
        assert(ids.some(id => pat.endsWith("*") ? id.startsWith(pat.slice(0, -1)) : id === pat),
            file + " has unmatched related example " + pat)
        return pat
    })
    for (const [name, path] of Object.entries(documents)) {
        const file = files.find(f => f.path === path)
        assert(file, path)
        const lines = contents.get(file.blob)
        const original = name === "retrospective" && originalRoutes(lines)
        const refs = Object.fromEntries(lines.filter(s => /^\[.*?\]: /.test(s)).map(s => s.slice(1).split("]: ")))
        const examples = blocks(lines)
        docs.push({ name, path, blob: file.blob, lines: lines.length - Number(!lines.at(-1)), count: examples.length })
        for (const example of examples) {
            const { start, text } = example
            const [, clause, patterns] = references[name].findLast(([line]) => start >= line)
            const row = { id: name + ":" + start, source: path, clause, ...example,
                related: related(patterns, name), reason: name === "plan" ? planReason(start) : reasons[name] }
            if (name === "plan" && witnesses.has(start))
                Object.assign(row, witnesses.get(start))
            if (original && start >= 277 && start <= 369) {
                const match = text.match(/^\| (\d+) \|/)
                if (match) {
                    const index = Number(match[1])
                    const route = original.get(index)
                    const links = [...text.matchAll(/\]\[([^\]]+)\]/g)].map(m => refs[m[1]] ?? m[1])
                    row.status = "retained"
                    row.related = []
                    row.reason = text.split(/(?<!\\)\|/).at(-2).trim()
                    routes.push({ id: index, line: start, route, links, reason: row.reason, text })
                }
            }
            // Preserve both sides of the setup/result tables. Protect escaped pipes in filters.
            if (example.kind === "row") {
                const cells = text.slice(1).split(/(?<!\\)\|/).map(x => x.trim().replaceAll("\\|", "|"))
                if (!cells.at(-1)) cells.pop()
                row.columns = cells
            }
            rows.push(row)
        }
    }
    const obligations = rows.filter(r => r.source === documents.plan && r.kind === "row" &&
        r.start >= 500 && r.start <= 672)
    assert.deepEqual(obligations.map(r => r.start), [...witnesses.keys()])
    assert.equal(routes.length, 78)
    assert.deepEqual(routes.map(row => row.id), Array.from({ length: 78 }, (_, i) => i + 1))
    return { docs, rows, routes }
}
// A source program is identified by its complete path, even when an identical blob
// reappears in the following review. Keep archived harnesses inert.
const numbered = {
    1: "insert-*", 2: "resize-full", 3: "authority-true", 4: "authority-true", 5: "copy-self",
    6: "eq-suffix-*", 7: "share-*", 8: "search-*", 9: "e8-*", 10: "terminal-*", 11: "remove-*",
    12: "reflect-*", 13: "native-cycle-*", 14: "flat-53-*", 15: "search-ranks-*", 16: "flat-92680-*",
    17: "flat-100000-*", 18: "flat-92681-*", 19: "rank-*", 20: "flat-53-*", 21: "insert-*",
    22: "erasure-*", 23: "copy-*", 24: "split-*", 25: "narrow-*", 26: "role-*", 27: "role-*",
    28: "typed-uses-*", 29: "probe29", 30: "authority-true", 31: "split-*", 32: "probe32-*",
    33: "coord-inner-*", 34: "clip-*", 35: "coordinate-order-*", 36: "sort-*",
    38: "footer-*", 39: "child-*", 40: "probe40-*", 41: "insert-*", 42: "optional-*", 43: "loss-*",
    45: "copy-*", 46: "eq-*", 47: "plain-*"
}
function auditCase(path) {
    const name = path.split("/").at(-1)
    if (name === "report-claude.md") {
        const map = { "3f8": "audit-payload-*", "5c3": "audit-revisit", "662": "audit-f2-*", "c4d": "audit-fh-*" }
        return ["report", map[path.slice(0, 3)], "Read the original findings and replies at the reported revision. Keep withdrawn claims separate."]
    }
    if (/\/exp\//.test(path)) return ["experiment", "audit-*", "Candidate patch or harness for a separate patched checkout. Never apply to the freeze."]
    if (/\.py$/.test(path)) return ["generator", "audit-*", "Builds an archived generator or changes a historical source tree."]
    if (/\/src\//.test(path)) return ["source", "", "Patched historical source excerpt. No independent witness."]
    if (/\.m?js$|\.cjs$/.test(path)) {
        const n = Number(name.match(/^probe(\d+)/)?.[1])
        if (n === 37) return ["probe", "", name.startsWith("probe37b") ?
            "Retain ready conversion, invalid key, length and out-of-range with controls. Compare key-set-invalid and length-edit-* only for their own branches." :
            "Retain ready invalid, pending, invalid delivery and rejection for length, with and indexed writes, including empty selections. See empty-projection-with-* and length-edit-*."]
        if (n) {
            const reason = n === 24 || n === 31 ? "Superseded window model. Preserve counterexample, not policy." :
                [13, 14, 16, 17, 18, 20].includes(n) ? "Scale or cyclic expansion. Use heap-limited children for public counts." :
                    "Standalone script names an old checkout or public mode. Compare the recorded assertion or archived output."
            return ["probe", numbered[n], reason]
        }
        if (/^array-/.test(name)) return ["experiment", "edge-*", "Historical input copy. Compare the three in-tree experiments by revision."]
        if (/^(lib|h|w|count-hook|prof-sum|anchor-check|list-safeguards|stale-history|stale-check)\./.test(name))
            return ["helper", "audit-*", "Shared probe, profiler or source audit helper. No independent public result."]
        if (path.startsWith("d2dc")) return ["measurement", "",
            "d2dcfcfd word-facts trial for array-flat-prefix. Retain the baseline and eager profiles, differential seeds, opposing controls and finite-flat heap check."]
        if (/^(gx|ix|px|power|ex\.|ox\.|am\.)/.test(name)) {
            const about = name.startsWith("px") ? "Early versus fresh reader differential" :
                name.startsWith("gx") ? "Checkpoint unanimity and all-ready oracle" :
                    name.startsWith("power") ? "Fault injection on historical sources" : "Iterator, entry or missing-output oracle"
            return ["oracle", name.startsWith("gx") ? "eq-*" : "audit-*", about + ". Preserve seed, controls and original assertions."]
        }
        const routes = [
            [/^f2/i, "audit-f2-*"], [/^f3/i, "audit-f3-*"], [/^f4/i, "audit-f4-*"],
            [/^f5/i, "audit-f5-*"], [/^f6/i, "audit-f6-*"], [/^fA-|^a1-/i, "audit-fa-*"],
            [/^fG-|^g\d-/, "audit-fg-*"], [/^fH-|^h2-/, "audit-fh-*"], [/^st1\d/, "audit-payload-*"],
            [/^st[1-4]\./, "skip-*"], [/^st[5-9]|^fg-min/, "audit-revisit"], [/^flat|^f7/, "flat-*"],
            [/^cap|^k1-/, "footer-*"], [/^p1-life|^peak|^retainer|^own/, "release-backing-*"],
            [/^handoff|^p1-|^p2-|^h1-/, "handoff-*"], [/^s1-/, "sort-*"], [/^j1-/, "conversion-*"],
            [/^c1-/, "eq-*"], [/^pw-/, "rank-*"], [/^am-/, "skip-*"],
            [/^wk|^scale|^queue|^q1-|^simp/, "audit-f6-*"]
        ]
        const related = routes.find(([re]) => re.test(name))?.[1] ?? "audit-*"
        const classification = path.includes("/witness") ? "witness" : "probe"
        return [classification, related, classification === "witness" ?
            "Retain this exact script and its opposing run. The index suggests a family by filename only. Use the report mapping for reviewed public reductions." :
            "Revision-bound probe. Retain its setup, controls and reader order. The paired program is a related comparison only."]
    }
    if (/receipts\/|\.log$|\.txt$|\.json$|\.cpuprofile$/.test(path))
        return ["receipt", "", "Output, measurement or original exclusion list. No independent call."]
    if (/\.md$/.test(path)) return ["note", "", "Historical notes, manifest, source excerpt or design revision. Not an incumbent contract."]
    return ["source", "", "Candidate implementation excerpt. No independent witness."]
}

function archiveCases(files, ids) {
    const cases = files.map(({ path, blob }) => {
        const [kind, related, reason] = auditCase(path)
        if (kind === "probe" || kind === "witness") assert(related || reason, path)
        if (related) assert(ids.some(id => related.endsWith("*") ? id.startsWith(related.slice(0, -1)) : id === related), path)
        return { path, blob, kind, related, reason }
    })
    const reports = cases.filter(c => c.kind === "report")
    const contents = blobs(reports)
    const findings = []
    for (const { path, blob } of reports) {
        const lines = contents.get(blob)
        for (const [i, text] of lines.entries()) {
            if (!/^#{2,4} /.test(text)) continue
            const heading = text.replace(/^#+ /, "")
            if (reportContext.has(heading)) continue
            const key = path.split("/")[0].split("-")[0] + ":" + (i + 1)
            const comparison = reportLinks[key]
            assert(comparison, "Unmapped finding " + key)
            findings.push({ path, line: i + 1, text: heading, comparison })
        }
    }
    assert.equal(findings.length, Object.keys(reportLinks).length)
    return { cases, findings }
}

export function harvest(ids, includeArchive = true) {
    const files = tree(revision)
    const contents = blobs(files.filter(f => Object.values(documents).includes(f.path)))
    const notes = harvestNotes(ids, files, contents)
    const tests = files.filter(f => /^test\/(?:array-[^/]*\.test\.js|fixtures\/(?:array[^/]*|finite-flat\.mjs|flat-completion\.mjs)|get-errors\.test\.js)$/.test(f.path))
    const testsByBlob = blobs(tests)
    const originalTests = tests.map(({ path, blob }) => {
        const lines = testsByBlob.get(blob)
        return { path, blob, lines: lines.length - Number(!lines.at(-1)),
            titles: lines.flatMap((l, i) => /^\s*(?:it|test)(?:\.\w+)?\s*\(/.test(l) ? [i + 1] : []) }
    })
    return { ...notes, tests: originalTests, archive: includeArchive ? archiveCases(tree(archive), ids) : undefined }
}

const literal = value => "`" + String(value).replaceAll("|", "\\|") + "`"
const flatText = s => s.replaceAll("|", "\\|").replaceAll("\t", " ")
// Key by the pinned report directory and line. Different rounds reused
// finding numbers. A new heading must never shift another finding's evidence.
// Classify every section. Retain these contextual headings with the full
// report. The findings table separates historical results from withdrawals.
const reportContext = new Set([
    "Findings", "Findings by impact", "Coverage", "Reconciliation", "Review machinery",
    "Withdrawn candidates", "Withdrawn or not defects", "Controlled Array methods (22)",
    "Kernel routes", "Oracle power, measured against the repository safeguard faults",
    "Commands and seeds", "Verdict"
])
const reportLinks = {
    "3f8f77a3:12": "audit-payload-* · reverse the startup and payload deliveries",
    "3f8f77a3:39": "Retain the report’s reverse/splice scaling script and heap outcome",
    "3f8f77a3:62": "Retain the pending-start fill/copyWithin rewalk counters and bounded reader",
    "3f8f77a3:80": "Retain the zero-reader slice settlement measurement",
    "3f8f77a3:94": "Retain each late versus early pair and their three source revisions",
    "3f8f77a3:151": "Retain the excluded-child collection test while the unrelated tail is still held",
    "3f8f77a3:171": "O-1 compares a bounded pull without onSkip on ready and deferred tails against credited skips. O-2 measures issuance with an open mutable entry every 50 pushes. Keep the 2,000-edit stack control.",
    "3f8f77a3:181": "Rejected S-1 at line 183. Sending hasError through consumeArrayValue delays true for [E, A].concat(held T) and a failed splice start with held count. Keep both controls and the simplification receipt.",
    "5c340cc7:19": "Retain the four distinct re-selection failures below",
    "5c340cc7:27": "Retain the rear-take capacity projection and prior parked demand",
    "5c340cc7:62": "Retain the flat copy lacking a restriction and the fresh front reader",
    "5c340cc7:82": "Retain the interleaved entry, appended item and drop over a re-selected take",
    "5c340cc7:106": "audit-revisit · rear demand with an earlier length held",
    "5c340cc7:125": "While T is held, check reachability of the excluded child in [A, child, B].concat(T) after at(-1) or crops through toReversed and owner release.",
    "5c340cc7:145": "audit-flat-fill-* keeps incumbent copying fill and the D24 wrong-kind case. audit-flat-write-* uses fill! on a private result. Compare observer on/off, start 0/1 and held payload. test/array-partial-captures.test.js:434–453",
    "5c340cc7:174": "test/fixtures/array-history-depth.mjs:360–376 and array-pending-history.mjs:126–153 · splice, entry and no reader",
    "5c340cc7:207": "test/fixtures/array-pending-history.mjs:126–153 · concat, early hasError, opposite orders and counters",
    "5c340cc7:242": "Keep Complete crop retention, open mutable entry retention of a sibling and optional progress on closed points or derived crops separate. The report left these as observations.",
    "6621710:27": "audit-f2-* · cropped copy, both delivery orders",
    "6621710:58": "audit-f6-* · small copy history. Retain the depth-5000 scaling experiment",
    "6621710:107": "audit-f4-* · early includes present or absent before double reversal settles",
    "6621710:137": "audit-f5-* · short reversal history. Retain original issuance counts",
    "6621710:173": "audit-f3-* · switch point and Boolean reader order",
    "c4dcffc:36": "audit-fh-* · bounded search over a held toSpliced",
    "c4dcffc:78": "audit-fg-* · prior front reader with export and queries",
    "c4dcffc:145": "audit-fa-* · sampled append points. Retain original growth counters",
    "c4dcffc:180": "Repeat F3, F5 and F6 on round two. Preserve the F2 and F4 successes against their prior failures."
}

const frozenLine = (path, line) =>
    `https://github.com/geleto/cascada-chain-resolution/blob/${revision}/${path}?plain=1#L${line}`

export function sourceMarkdown(harvested) {
    const { docs, rows, routes, tests, archive: historical } = harvested
    const out = ["# Source and witness index", "",
        "Frozen tree " + literal(revision) + ". The source catalogue includes " + rows.length + " blocks. These are table rows, fenced programs, list items and prose paragraphs, including non-executable constraints. Each has a stable file alias and first line. Use " +
        literal("node test/array-cases/run.mjs --source plan:609") +
        " for the exact setup, control, contract and applicable caveat. A line inside a block selects the same case. " +
        literal("--source spec") + " returns a whole document’s cases. Only the separately recorded public programs are replays.",
        "", "Document and test paths open the working tree. Line numbers, retrospective families and regression routes open the frozen revision. The runner reads the same frozen blobs from local Git history. Each section lists related comparison programs. An asterisk selects an ID prefix. Read the original case for the full proof or opposing example. Keep earlier modes, old recovery-window proposals, D30/D31/D32/D33 targets and the later streaming phase distinct.",
        "", "Use [the §5.6 ledger](WITNESSES.md) for per-row execution status. These section ranges are navigation only.",
        "", "## Documents", "", "| Alias | Source | Lines | Blocks | Blob |", "| --- | --- | ---: | ---: | --- |"]
    for (const d of docs) out.push("| " + literal(d.name) + " | [" + d.path + "](../../" + d.path + ") | " +
        d.lines + " | " + d.count + " | " + literal(d.blob.slice(0, 12)) + " |")
    out.push("", "## Coverage and limits", "")
    for (const d of docs) {
        const list = references[d.name]
        out.push("### " + d.name, "", reasons[d.name], "",
            "| First line | Contract | Related cases |", "| ---: | --- | --- |")
        for (const [start, clause, patterns] of list)
            out.push("| [" + start + "](" + frozenLine(d.path, start) + ") | " + clause + " | " +
                patterns.split(",").map(literal).join(", ") + " |")
        out.push("")
    }
    out.push("## Retrospective", "",
        "Each numbered row is itself a historical case. Its first link contains the failure, observation and repair. The second link names the regression route. The retained check comes from that row’s own regression advice. Preserve the linked witness, its measurements and control. No small replay is implied.",
        "", "| Family | Regression route | Retained check | Original evidence |", "| ---: | --- | --- | --- |")
    const path = documents.retrospective
    for (const { id, line, route, reason, links } of routes)
        out.push("| [" + id + "](" + frozenLine(path, line) + ") | [" + flatText(route.name) + "](" +
            frozenLine(path, route.line) + ") | " + flatText(reason.replaceAll("\\|", "|")) + " | " + links.map(literal).join(", ") + " |")
    out.push("", "## Archived audits", "",
        "The [file index](evidence/audits.tsv) accounts for all " + historical.cases.length +
        " files at " + literal(archive) + ". Use " + literal("git archive --format=tar -o audits.tar " + archive) +
        " and extract to a separate temporary directory, or read one exact file with " + literal("git show <blob>") +
        ". The [public archive branch](https://github.com/geleto/cascada-chain-resolution/tree/archive/array-audits) preserves this snapshot and historical kernel commits. Original checkout directories are absent. A historical script can import another tree by absolute path or require a previous API or fault hook. Do not run it as a current regression without checking the fixture. Original timings, counterexamples and withdrawals belong to that revision.",
        "", "| Report and line | Recorded finding | Related comparison |", "| --- | --- | --- |")
    for (const { path: file, line, text, comparison } of historical.findings) {
        out.push("| " + literal(file.split("/")[0] + ":" + line) + " | " + flatText(text) + " | " +
            flatText(comparison) + " |")
    }
    out.push("", "## Test and fixture anchors", "",
        "These are source counts at the freeze. A single test declaration can generate many Mocha cases. The getErrors fixture is included separately for reflection control. Use " +
        literal("node test/array-cases/run.mjs --tests") + " for all declaration lines and blob IDs.",
        "", "| File | Lines | Blob |", "| --- | ---: | --- |")
    for (const t of tests) out.push("| [" + t.path + "](../../" + t.path + ") | " + t.lines + " | " + literal(t.blob.slice(0, 12)) + " |")
    return out.join("\n") + "\n"
}

export function writeSources(data, write = false) {
    const files = {
        "evidence/audits.tsv": ["path\tblob\tclass\tcomparison\tdisposition", ...data.archive.cases.map(
            r => [r.path, r.blob, r.kind, r.related || "—", r.reason].join("\t"))].join("\n") + "\n",
        "SOURCES.md": sourceMarkdown(data)
    }
    for (const [name, content] of Object.entries(files)) {
        const file = new URL(name, import.meta.url)
        if (write) writeFileSync(file, content)
        else assert.equal(readFileSync(file, "utf8").replaceAll("\r", ""), content, name + " stale")
    }
}
