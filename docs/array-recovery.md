# Array recovery and retained evidence

**Rewrite contract, v122, 30 December 2026.** Every view uses [Scatter](array-scatter.md) for data and edits. [D33](array-iteration-views.md) changes traversal, including which failures interrupt it. This document collects the common failure, progress and evidence rules that still apply after removing the uncertainty window. The [integration contract](integration.md#array-modes) describes the incumbent kernel.

## Ordinary failures

Start with the all-ready operation on its issued predecessor. Apply [D17](array-rewrite-plan-claude.md#order-of-evaluation) to each control, output and effect. Include holes, status, identity, host actions and occupied gaps when testing relevance. Then apply [D32](array-typed-thenables.md#decision-order) to required controls. A veto prevents the controlled edit, leaves the data and records a [rejection](array-scatter-assignment.md#rejected-writes) for a reached Array mutation. A pure call fails at its root. An ordinary failure uses the rows below. The next operation sees the resulting version. It never chooses an imagined successful outcome of a failed edit.

A method's direct failure owes its required failures. Project the receiver, removed result or other copy under its own rule. A failed mutator can publish accessible data even when no successful direct result exists. Ordinary path assignment and deletion acknowledge with `undefined` (D20). Preserve independent completion, authority and capture obligations. The [Array plan](array-rewrite-plan-claude.md#52-nodes) governs validity and actual overflow, including oversized recovery.

| Ordinary failure | What survives on the reached Array or copy |
| --- | --- |
| `resize!` amount, including invalid length | Keep the old indexed count. Mark the old candidates for lost membership, including holes. Keep old gaps. If empty, add a structural interruption at gap 0. Only a [successful exact resize](array-scatter.md#explicit-length-writes) makes the explicit cut. |
| Directional resize | [D31](array-method-additions.md#failed-resize) places failed effective growth at the old terminal gap. Failed trim marks possible losses. Neither resizes on failure. |
| Bracket assignment, `setAt!`, `with` | [D30](array-scatter-assignment.md#decide-the-write-once) replaces possible destinations with present Error cells and records a rejection if a miss is possible. A disclosed non-index name or definite bounds miss leaves the positions alone and records that miss. `with` owns its fresh dense copy. |
| Sparse `delete` or `deleteAt!` | Preserve length. Deleting `length` or a method rejects without changing any slot. Other non-index names are absent. An ordinary failure before the index becomes known marks reachable present occupants. A clean hole stays clean. A flagged hole stays absent with the cause and its former Error on its status. That failure and an indexed miss add no rejection. |
| Fixed-slot fill or copy | Mark only affected destinations. Use the pre-edit sources even on overlap. Keep independent status and loss roles where owed. Apply the same rules to [counted ranges](array-method-additions.md#counted-ranges). |
| `slice` and `sliceCount` | [Recover the output](array-scatter.md#failed-slice-selection) with indexed loss where membership or origin could change. Project possible suppliers per position and rebase the support of each affected gap separately. |
| `splice!` and `toSpliced` | [Recover deletion](array-rewrite-plan-claude.md#scatter-deletion-recovery) and insertion separately. Compress one uncertain run that could all disappear to one loss marker. Otherwise mark the individual candidates. Insert at an established position before compression. Omit items whose start loses indexed placement and retain that cause over the recovered gaps. Apply [gap-only failures](array-scatter.md#when-only-a-gap-can-change) even on an empty selection. The dense copy changes only itself. |
| Missing part or depth failure | Use [D11](#open-producers) for a missing contribution. Apply the [depth rule](array-scatter.md#flattening-and-depth) to a failed required depth. Retained children, actual expansions and absent parts have different duties. |
| Ordinary required sort failure | Wait behind a genuinely undecided sort, including for repair. Once failure is established, repair can precede its exact cause. `sort!` stages privately and retains the pre-sort version under repairable status. `toSorted` returns a root Error. An unplaced report takes no comparator slot. Fewer than two possibly sortable values need no comparator. Apply the ordinary permutation and [prescribed writes](array-scatter.md#writes-and-identity) even without a comparison. |

An indexed marker records structural loss. An ordinary payload Error, fixed-slot failure or status does not acquire that role merely by failing. In particular a failed sparse deletion leaves the position accounted for. A failed splice deletion can lose an occurrence. Keep the role and the structural causes of a possible surviving marker across an uncertain overwrite. A definite replacement, removal or exclusion ends that use. A gap and a receiver rejection have their own [corrections](array-scatter-assignment.md#repair). An indexed overwrite cannot clear either. A stored report is ordinary data.

**Controls for D6–D8 and D20.** On `[A,B,C]`, `splice!(1,badE)` leaves `[A,marker(E)]`. `splice!(badE,1)` leaves three markers. `splice!(badE,1,"X")` also leaves one unplaced E. A covering fill removes the markers alone. On `[]`, failed `resize!` and failed assignment each leave one diagnostic and no indexed position. Only the resize failure interrupts the structure. Repair stores the first as a payload and clears the second. On that clean empty input `delete a[K]` preserves the length immediately. The whole Error query depends on whether K names `length` or a method or fails before disclosing a name. `delete a[K | int]` cannot name either and requires no K. On sparse length M all canonical bracket indexes fit. At M − 1 a failed bracket key can also miss. Failed signed selectors can miss at either length.

**Access and scope.** A failed root, broken intermediate, authority failure or blocking status takes the ordinary [scope route](error-handling.md#scope-transitions). The Array rules need an accessible receiver. Keep [broader mutation scope](array-rewrite-plan-claude.md#explicit-scope-and-receiver-recovery) and receiver effects separately. After `x!.arr.sort(cmp)` with a required throwing comparator, repairing x can expose a still-blocked Array. Repairing that Array clears its sort status and applies D3 to its baseline in one publication. With `[B,P,C]` a pending sortable P can hold even an unrelated read past the sort because failure could block the whole result. Contrast `[P].sort!()`. Preserve [capture and extraction](array-rewrite-plan-claude.md#capture-and-extraction) for a retained placement. A projected Error alone gives no access to a hidden baseline.

## Error delivery across phases

**Which causes belong to an answer and when the caller can inspect them are separate decisions.** First select the causes on the captured version under D9 and D10. A retained binding or copy keeps that selection through cursor close and later repairs. Release evidence at its last use. One report can owe several causes. The same cause can also appear on an indexed use or in another capture.

| Observation | Array rewrite | [Streaming compound Errors](streaming-compound-error-causes-plan.md#producing-and-inspecting-a-compound-error) after the rewrite |
| --- | --- | --- |
| Certain failure, a guaranteed binding in credit, an independent field or an ordered effect | Release each at its own deadline. A binding can have a pending payload. | Same deadlines. |
| Error value inside Cascada | Deliver the completed diagnostic under [principle 8](array-rewrite-plan-claude.md#51-principles). | Once failure is certain and required effects and publication permit, deliver the Error. Its read-only `errors` Array can start empty and expose confirmed causes as they become irrevocable. |
| Exact `getErrors`, final script failure and native delivery of a complete diagnostic | Wait while the distinct causes can still change. | Same completion rule. |

**Review rule.** A wait solely for another possible cause of the same Error is a known cost of completed delivery. Early inspection is assigned to the [streaming phase](streaming-compound-error-causes-plan.md#reports-in-prefix-and-ordered). Check for a wrong set of causes, a delayed independent observation, a lost capture, unnecessary retention, or an interface that would force replay to stream those causes. Never drop an owed cause to make the first one available sooner.

**What must survive the rewrite.** For each requested answer, distinguish failure certainty, confirmed contributions and evidence that can still change its diagnostic. A confirmed cause belongs irrevocably to *this* answer with its attribution. Certainty can precede the first such cause. In [the two ordered cases](streaming-compound-error-causes-plan.md#reports-in-prefix-and-ordered) the terminal has the same possible children, E and F. Only one case permits immediate inspection of F in the later phase.

In L0 derive the confirmed leaves from the common membership across the small live outcomes for the same binding. In [Phase 2](array-rewrite-plan-claude.md#prompt-2-engine-design-and-pilot-evaluator) show how a consumer could obtain proved contributions as the same captured selection refines, without replaying edits, repeating a host action or retaining discarded history. Use the existing shared evidence and [progress rules](array-rewrite-plan-claude.md#516-early-answers-and-implementation-cost). Exhaustive enumeration belongs to L0. Building a child stream and changing public delivery belong to the later phase.

## Error references

**D9.** Fix the failed outcome first. A result owes every failure of a required action and the Errors of every occupant it can still represent. Charge these per position and per selected range. When recovery replaces a flagged occupant with an Error cell, include the flag and the independently owed Errors of its former value, including nested Errors. The former data is no longer a repair target. A surviving flag still masks its baseline on ordinary member queries. Preserve independently owed structural evidence. An omitted insertion consumes no discarded payload. A failure that caused an action to fail remains owed even when the action discarded its payload.

- After `[1,P,3].fill!("V",badE)`, positions 0 and 2 owe E now. Position 1 owes E and any failure of P. Failure certainty at 1 needs no P. Its exact Error can wait. A fresh overwrite at 1 can release that use on the new owner.
- On `[A,B,P]` after `splice!(1,badE)`, indexed length 2, direct E, prefix count 2 and Complete refusal E are ready. The marker, prefix terminal and exact collection still need P. Earlier captures preserve their own obligations.
- On `[A,B]` after `splice!(badE,badF,"X")` the direct failure and deletion marker owe E and F. The omitted insertion owes only E. Overwriting the marker leaves E. With `badE | int` instead, a veto keeps A and B and records one rejection with both causes. Ordinary F makes the direct failure ordinary on reuse. Move the start to the known end with no selectable gap and the failed count is irrelevant.

**D10.** Create each failure once at its own source. Each selected use can owe direct causes, possible or pending members, structural evidence and rejections. Preserve the role, selection and lifetime of each use through terminal collection and repair. Only the kernel reduces a requested collection to distinct leaves under [the Error contract](error-handling.md#compound-errors). A singleton is the original Error. Several leaves give one completed `CompoundPoisonError` in unspecified order. Forward an existing contribution intact. Independent collections owe the same leaves, kinds and attribution without any shared wrapper requirement.

For `[P,Q].fill!("V",badE)`, let P fail with F while Q is held. Cell 0 can deliver its completed compound {E,F}. If Q later fails with the same F, cell 1 gives {E,F} too. No interning or earlier wait for Q is needed. A consumer requesting just a binding or a Boolean proof need never flatten the compound. [Streaming compound causes](streaming-compound-error-causes-plan.md) is separate later work.

**Overlapping selections.** A failed `sliceCount(badE,64)` on 128 distinct failed payloads selects a different suffix for each marker. For non-nested sets, use `copyWithinCount!(K,0,64)` on the same input with an ordinary failed target. Each reachable destination from 64 to 127 can keep its own occupant or receive any of the first 64. Rejoining the same inputs creates no new origin. Count requested leaf output separately. A whole query or failing export must not collect the individual reports first. Release each use at its last consumer. See [how the engine shares evidence](array-engine-architecture.md#shared-error-evidence).

### Collecting member Errors

**Capture at issuance, collect on demand.** A prefix terminal selects the omitted range of the captured traversal once its cut is known. Preserve the exact versions and outstanding producer duties needed for that range. Use ordinary query visibility within it. A flag hides its repair baseline. D9 separately requires the former occupant’s Errors when recovery actually replaces it. Retain independently owed structural causes in either case.

Binding the terminal, asking for metadata or proving `hasError` from the interruption requires no diagnostic walk of the omitted suffix. Start the extra member inspection only when a consumer needs the diagnostic or its children. Preserve independently required preparation, host ordering and publication. Release abandoned uses at last use. An issued demand, retained binding or copy still owns its captured evidence after cursor close, repair or owner replacement. No recapture or wait for every earlier body to finish.

**Inspection boundary.** When a prefix terminal or D9 replacement already owes E, a supported reflection failure while inspecting a required member contributes `QueryReflectionFailed` with the exact cause and the collecting operation’s source. End only the inaccessible branch. Keep E and all other owed causes, including those in accessible siblings. Never poison the inspected input. A failure already established during preparation keeps its own attribution. Failure to read a slot for a cursor step still follows `LookupReflectionFailed`. If [inspection by `getErrors` itself fails](data-limitations.md#deterministic-error-reporting), the query still returns that failure in place of its collection. Internal traversal defects remain fatal.

**Checks.** With `a = ["H"].concat(badE,[P,badF])` under `prefix` and two credits, issue the terminal binding before breaking at H. Repeat with only a Boolean check on the terminal. After ordinary preparation, neither path should inspect a large P solely for this diagnostic. On another run retain the terminal binding, close the cursor and replace a, then request the exact diagnostic. A healthy P leaves E and F. If P was admitted successfully but its required member inspection throws Q, expect E, F and the contextualized inspection failure. Repeat with P held through close and with the failing member and F exchanged. Complete refuses for E alone without inspecting P. On `[1,P,3].fill!("V",badE)` only the middle cell can add the inspection failure to E. Check [early reading of E](streaming-compound-error-causes-plan.md#reports-in-prefix-and-ordered) in the later phase.

## Agreement on a failed use

**D5 and D32.** Ask what the unsettled choice can still change for this observation. If every possible supplier gives the same present unmasked payload use, forward it intact, even pending or failed. For a common use, establish agreement on the live failure contributions and attribution, successful domain, disposition, selected diagnostic representative and outstanding producer duties. Derive a narrower answer as soon as the alternatives agree on what it consumes. Keep presence, coverage, structural role, repair baseline, positioning and prescribed writes separate. Agreement on an answer never cancels an actual failed edit. Equality of primitive reads includes the sign of zero. A hole and a present `undefined` can agree on a read and disagree on a sparse transfer.

```js
x = badE | int
a = [1].slice(0,K)
a.push!(x,x)
r = a[1]
c = a.slice(1,2)
```

| Outcome of K | Indexed a | Supplier at 1 |
| --- | --- | --- |
| 0 | `[x,x]` | Second x |
| 1 | `[1,x,x]` | First x |
| Ordinary failure W | `[marker(W),x,x]` | First x |

Both r and `c[0]` forward skippable E with Number domain while K is held. The copy admits Complete. `["text"].includes(r)` gives false and can release K. On ordinary rejection the source owes W and E. W has no use in r or c. On `b = ["B"]`, `b.splice!(r,0,"Y")` records a rejection, `b.slice()` is clean and repair leaves B. Retain r and overwrite a. Repeat with a rear read on the reversed capture.

Change **only** the second x to ordinary `badE`. The singleton diagnostic E is still known. K = 0 now gives ordinary recovery on b, with an omitted insertion, a damaged slice and repair to `["B",E]`. K = 1 or rejection still gives a veto. Change the second x instead to `badE | string`. Now both veto, but the String comparison needs K. Repeat with W and E the same leaf. Neither diagnostic identity nor early permission decides all consumers.

With `x = Q | int` held, the common use forwards Q's own pending obligations. The disjoint comparison is ready. `hasError(r)` still needs Q. With `Q | int(0)` it is false immediately. Distinguish one captured use stored twice from independent checks that can fail separately.

## Failure origins and reporting

Compare original contributions before diagnostic deduplication. A shared host cause, equal context or the representative returned by `combineErrors` cannot establish common origin. [First import preparation](data-limitations.md#deterministic-error-reporting) can change diagnostic grouping. It cannot select the next edit.

In import A, `left` rejects with a native Error. A delayed child of A and a separate import B both supply the same record whose `right` independently rejects with that native Error. Use distinct source contexts for A and B and equal failure kinds. Reverse which first prepares the record. Call the two language failures e1 and e2.

```js
x = e1 | int
y = [e1,e2].join(",") | int
a = [1].slice(0,K)
a.push!(x,y)
r = a[1]
```

A first can give a displayed singleton e1 for y. B first can give two leaves. The original inputs of x and y differ in **both** runs. Retain the selection where those origins matter. K = 0 selects y, K = 1 or ordinary rejection selects x. Both uses are failed Number uses with veto permission. A disjoint comparison and the decision to skip `b.splice!(r,0,"Y")` on `["B"]` need no K. Where the owed leaves differ, exact reporting does. Never force an otherwise determined observation to wait for an origin comparison.

As a control, supply one already contextualized E to both positions. Repetition of one origin in the join preserves agreement. Forward the common use. Check receipt through filters, copying, a retained capture and collapse. [Prompt 2](array-rewrite-plan-claude.md#prompt-2-engine-design-and-pilot-evaluator) compares 65 references to one use with independently combined uses of the same original failures, then changes one origin without changing its displayed singleton. Preserve the proof through shared references without a second flattened list per use.

**Forwarding after reduction.** Give e and f distinct contextual Error objects for the same host cause, context and kind. Compare `[e,f].join(",")` with `[f,e].join(",")`. Record which leaf each completed join supplies as its diagnostic. In the held-slice example above use those results for x and y. If the representatives differ, the selected lookup and a stored copy must preserve the chosen diagnostic object. The [transformed value](array-typed-thenables.md#error-identity-and-transport) can have its own identity. Equality of the two original sets alone cannot decide that result. An already proved failure or common comparison can proceed. A fresh collection keeps its ordinary D10 rule.

Retain original uses while they can still affect a duty, including a pending permission, a live choice or independently selected evidence. After those duties settle, keep the resulting use and its exact diagnostic. No consumer needs a permanent record of every input folded into a completed singleton just to reproduce that singleton. Check a rolling `v = [v,e].join(",")` with fresh equivalent failures, keeping only v, then with one older capture. Measure retained inputs independently of requested diagnostics.

## Searches

Apply [the directional cuts](array-scatter.md#cuts-select-cells-and-gaps-separately) to recovered positions and gaps. Test the original anchors even when no indexed comparison is possible. A gap at the native limit M can obstruct `includes(P,M)` while `at(M)` is absent. A gap costs no needle comparison. A rejection on the container alone has no search position.

- **D18.** Apply [D32 comparison exclusion](array-typed-thenables.md#search-by-type). A compatible or untyped failed payload can obstruct a miss. A native Error stored as ordinary data stays comparable. On `[badE,"X"]`, `includes("X")` gives true, `indexOf("X")` owes E and `lastIndexOf("X")` gives 1. On the same input with a Number use of E the String comparison excludes that failure. Keep independent status and structural obstructions.
- **D19.** Use known matches, types, bounds, clean holes, repeated values and guaranteed members. A structural Error cell keeps no candidate values to prove a mismatch. A search that needs a miss owes the selected gaps. An ordered index search follows the first decisive indexed comparison or obstruction. A surviving gap cannot defeat a real indexed hit. After `["A","B","C"].fill!("V",1,K)`, `includes("A")` gives true now. `includes("Z")` can still owe K's Error. This is the approved [coarse miss rule](declined-optimizations.md).
- **Guaranteed members.** Use the captured identity key and the positions an actual occurrence can occupy. Never retain a source graph for comparison alone. Let left and right each supply zero or one slot by slicing a one-cell input to a held end. In `t = left.concat(["L","X"],right.slice(0))`, X occupies 1 or 2, so `t.includes("X",1)` and `t.slice(1).includes("X")` are true now. Swap L and X and both can lose the match. A promised insertion that can still be omitted is no guaranteed member. A known rear distance can answer [`lastOffsetOf`](array-method-additions.md#signed-points-and-scalar-observations) before the front index is known.

### Searching a repeated failed use

```js
x = badE | int
a = [1].slice(0,K)
a.push!(0)
a.fill!(x)
```

The outcomes are `[x]` and `[x,x]`, including replacement of the marker on a rejected K. With needle 42, `includes`, `indexOf`, `lastIndexOf` and `lastOffsetOf` each owe skippable E alone. The first has Boolean domain and the others Number. With `"text"` all four miss cleanly. Omit the push and the empty alternative makes the compatible search wait. Restore the push and fill with 42. `includes(42)` is true, `indexOf(42)` and `lastOffsetOf(42)` give 0 and `lastIndexOf(42)` needs K. For a `NaN` fill keep strict equality and SameValueZero separate.

## Open producers

**D11.** A missing contribution of unknown count at an established boundary supplies one indexed loss marker. This includes an unclassified failed part, a missing Array for expansion, an unlimited cycle edge and a required producer or loop output whose count was lost. Preserve declared fixed output duties. A [known scalar](array-typed-thenables.md#scalar-contributions) supplies a payload even on ordinary failure. A later capacity failure of an Array already selected for expansion follows [D12](array-rewrite-plan-claude.md#52-nodes).

Each push-only entry's `maximumCount` caps the **total** positions from it and its nested issuers. Spend one for each actual append position, including a marker. Apply the remaining budget once across unfinished contributions. A nested ceiling may tighten its own share. A sibling cannot reuse spent space. Selection, deletion and a change of view never increase issuance authority. Keep independent issuers separate. A capture includes unfinished contributions already reserved on it and excludes later commands. Close each dependency at its own seal or last use.

On `["A"]` with a ceiling of two, issue one actual append and one missing contribution. Reverse issuance, settlement and nesting independently. Position 3 is absent throughout. The two positions after A belong to those contributions in issuance order. With only one possible append and `mayPoisonScope: false`, a healthy-only issuer permits a Complete body for A before sealing. If `mayEmitMissingOutput` and unused capacity still permit loss, Complete waits. Seal cleanly to admit, or publish a marker to refuse. Reaching the bound closes the possibility of *further* loss. Check any evidence already present. Preserve a real scope gate.

**Loop output.** On indexed `[A,marker(E),B]`, pushing each delivered item gives `[A,E,B]` from `ordered` and `[A,E]` from `prefix` when B is healthy. These stored Errors are payloads. A clean hole binds `undefined` with [`loop.source.present`](array-iteration-views.md#captured-source-metadata) false. Pushing that item stores present `undefined`. An indexed binding retains its captured placement baseline. A failed test that loses a possible append instead contributes a D11 marker to its output. An admitted Complete loop uses Scatter progress. A refused Complete loop executes no body or `else`. As soon as refusal is certain, apply the declared missing-output route at each target’s ordered turn, keeping the potentially pending cause and shared ceiling. Completing that cause never issues another marker. Never run the body to discover how much it would have appended. See [integration](integration.md#array-view-integration) for pacing, metadata and compiled effects.
