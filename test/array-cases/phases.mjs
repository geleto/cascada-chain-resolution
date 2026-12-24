import assert from "node:assert/strict"

// IDs with a trailing * select that family. Each group names the observations
// within its fixtures. Group membership never imports all checks of a method.
const boundaries = [
    [1252, "capture", "D21", "capture-slot-*,role-*,view-capture,view-identity", "Repair the captured flag. The old alias retains status.",
        "Lookup then assign stores visible Error data.", 3],
    [1253, "transfer", "D32", "typed-uses-*,typed-selection,typed-permission,typed-copy,typed-retirement,typed-twice-*,typed-ordinary-start-*,typed-converted,handoff-*,conversion-*,preparer-*,origins-*",
        "Observe exact contribution, permission, stored cells and post-repair identity separately.",
        "Plain E, mixed conversion and forwarding Promise.", 3],
    [1254, "repair", "D3", "child-*,repair-*,flagged-hole-*",
        "Compare parent identity at issuance, after repair, replacement and child delivery.",
        "A clean child versus a storable group, prior status and deferred splice.", 6],
    [1255, "narrow", "D17", "narrow-*,edge-*", "Only the selected failed slot proves true.",
        "An adjacent healthy slot and a parent that can fail.", 3],
    [1256, "aliases", "D21", "alias-*,destination-*,self-capture,retired-capacity",
        "Keep exact rear child after alias COW. Verify parent key and re-entry after settlement.",
        "Settle during retirement. Public comparisons alone do not prove retirement.", 3],
    [1257, "deep", "D26", "empty-gap-*,empty-rejection,gap-collapse", "Count a zero-cell obstruction on cold and indexed parents.",
        "slice(0,0) versus slice() and a through-end drain.", 3],
    [1258, "capacity", "D12", "footer-held-*,footer-ready-*,footer-sync-*,exports-*,independent-room-*,independent-full-*,feedback-*,service-*,started-*,scope-*,deferred-*,late-call,retired-capacity",
        "Check committed and fresh questions, two settlement orders, owner and indexed parent publication.",
        "Use M-1 and M. Preserve started work versus a queued action.", 3],
    [1259, "snapshot", "D21", "snapshot-*", "External snapshot consumes ready data without subscribing.",
        "A held member cannot cross as ready.", 6],
    [1260, "authority", "§5.9", "authority-*,host-*,typed-authority",
        "Block before a deeper key and keep exact attribution.", "The allowed sibling runs once.", 3],
    [1261, "actions", "E8", "issuer-*,markers-*,descriptor-*,e8-*,sort-*,getErrors-*,hasError-*,cursor-*,report-demand,view-type,view-failure",
        "Count required actions at issuance and demand, including throws and suffix inspection.",
        "Early hit and fewer than two sortable cells.", 3],
    [1262, "release", "§5.8", "release-argument-*,release-backing-*,shared-gc",
        "Collect discarded inputs while the other output is live. Keep masked backing separate.",
        "A pre-correction capture must retain the input.", 3]
]

const groups = [
    [1, "1449", "edge-*", "Two positive Booleans before the opposite part, then both again."],
    [2, "1450–1451", "repeat-cut-*,insert-*,moving-*,guaranteed-moving-*,key-*,correct-*,zero-splice-*,share-*,split-*,fixed,key-release,typed-shape,typed-twice-*,typed-ordinary-start-*,typed-converted,typed-copy-root,typed-delete",
        "One issued edit, batch, receiver, publication, grant and feedback. Moving edit both ways."],
    [3, "1452–1457", "program-six-*,save-*,role-*,marker-proof,held-final-delete-*,optional-zero,optional-one,optional-fail,terminal-*,zero-field,roles,count-only,report-demand,ordinal,effect",
        "Capture, count, reports, refusal, binding versus demand, correction and retained fields."],
    [4, "1458", "zero-evidence-*,release-zero-*,release-one-*,release-reject-*,empty-gap-*,gap-collapse",
        "Selected cut, indexed collapse and both drain readers."],
    [5, "1459", "release-argument-*,release-backing-*,typed-nested,shared-gc",
        "Independent release. Compare actual commitment and the saved-use control."],
    [6, "1460", "descriptor-*,authority-*,handoff-*,host-*,e8-*,sort-throw-sort!,sort-held-sort!,sort-unused-sort!,two-engines,typed-handoff,typed-permission,typed-selection,typed-copy,typed-retirement,typed-authority,typed-search",
        "E8, mixed dispatch, authorization, typed transfer, re-entry and blocked retries."],
    [7, "1461", "feedback-*,footer-ready-*,footer-sync-*,footer-held-*,retired-capacity,typed-length",
        "Late proof, fixed-selection feedback, parent restoration, typed extraction and fit."]
]

const originals = [
    [1, "edge-*,narrow-*"], [2, "reflect-*"], [3, "erasure-*,correlated-*,copy-*"],
    [4, "insert-*"], [5, "issuer-*,two-engines,handoff-*,shared-gc"], [6, "program-six-*,terminal-*,roles"]
]

export function coverage(ids) {
    function expand(patterns) {
        return [...new Set(patterns.split(",").flatMap(pat => {
            const matches = ids.filter(id => pat.endsWith("*") ? id.startsWith(pat.slice(0, -1)) : id === pat)
            assert(matches.length > 0, "Unresolved phase entry " + pat)
            return matches
        }))]
    }
    return {
        boundaries: boundaries.map(([line, id, clause, pattern, required, control, first]) =>
            ({ line, id, clause, phases: first === 3 ? [0, 3, 6] : [0, 6], required, control, cases: expand(pattern) })),
        gate: groups.map(([group, lines, pattern, scope]) =>
            ({ group, lines, phases: [2, 3], scope, cases: expand(pattern) })),
        acceptance: originals.map(([id, pattern]) =>
            ({ id, line: 1437 + id, phases: [1, 4, 5, 6], cases: expand(pattern) }))
    }
}
