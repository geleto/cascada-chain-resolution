# Array engine handoff

This handoff covers [Phase 3](array-rewrite-plan-claude.md#prompt-3-kernel-spike-and-gate-a) on `array-engine`. The kernel work has not started. The [Phase 2 results](array-engine-decisions.md#phase-2-design-and-pilot) cover pure decisions and isolated boundary tests. Every candidate **public** observation below is outstanding.

**After the [longer history and reader review](array-engine-decisions.md#longer-histories-and-reader-work).** The pure evaluator supports parked readers, selective delivery, automatic collapse and a shared index for exact length across mixed edits. The [core estimate](array-engine-architecture.md#component-budgets) is exceeded by 751 lines. Longer histories have exposed repeated losses of placement, membership and structural information. Ordinary scalar readers still show cubic work on some schedules. Review the [design alternatives](prompts/array-engine-architecture-simplification.md) with the user before starting. Keep the same seven groups and delivery deadlines. Record the [freeze revision](#freeze-baseline) after the user reviews the separate fix and it lands on `main`.

## Scope and checkpoints

The [user decision in §10.6](array-rewrite-plan-claude.md#10-decisions-for-you) sets the scope by the evidence needed at Gate A. Complete the seven groups and their controls. Fix local defects and rerun affected checks. Bring a design problem to the user with a reduced case, its impact and alternatives. The user decides whether to continue at Gate A.

| Work in Phase 3 | Scope and evidence |
| --- | --- |
| Common permanent work | Merge the recorded freeze. Bind the opaque handle, issuer, publication, retained versions and early evidence before dispatch. Include the fixed expander's additional callers in the baseline. |
| Provider and removal of duplicate decisions | Replace the pilot's explicit wake and settlement inputs with the selected kernel transitions. Share demand narrowing, transfer and collapse with the scan. Count affected and unrelated probes. Check a previously queried port against an untouched one and remove superseded paths. |
| Temporary coexistence | Bind both routes, isolate the single producer bridge, add trace and fault controls. See [costs](#coexistence). |
| 1 · 3 IDs, 27 model variants | Reflected edge and same-version positive proof. Verify first delivery and both follow-up reads. |
| 2 · 101 IDs, 837 variants | Both destinations, corrections, moving edits, typed controls and D3. Check rejection and repair after an uncertain final write. Exercise narrowing that makes a later control irrelevant. |
| 3 · 30 IDs, 228 variants | Pull, credit, admission, independent fields, omitted causes and closure. Prove a blocked payload can finish after its placement without a second grant. |
| 4 · 20 IDs, 174 variants | Pending cuts and collapse. Compare zero-width support and fixed-width outputs before and after the link changes. |
| 5 · 50 IDs, 54 variants | Prove release with real COW, leases and backing, including independent ends of several cuts, sibling delivery and owner disposal. |
| 6 · 35 IDs, 139 variants | Real actions, mixed dispatch, typed transport and blocking. Check shared outcomes with cold and already read captures. |
| 7 · 11 IDs, 87 variants | Parent counters, feedback, late proof, independent reset and receiver-only repair. Check propagation before any affected continuation. |
| Additional controls and reruns | Exercise support cases below and compare unchanged incumbent behavior on its own routes. |
| Code review and report | Inspect reachable production calls, purity, guardrails, cleanup, progress, measured work, gaps and remaining risks. |
| **Total** | **250 IDs, 1,546 model variants**. These size the comparisons. All public observations remain due. |

Implement delivery and detachment once in the common provider. Each group checks its own obligations on those transitions. The standalone [supplier](../src/array/incremental.js) already demonstrates the mechanism against the scan. Kernel selection, ordering, retirement, real release and adoption are still outstanding. Only wire the threshold, credit and membership operations those groups need. The complete indexes, the full provider comparison, E10, exhaustive expansion and the [later campaigns](#later-acceptance) retain their assigned phases. Keep existing incumbent paths until their last caller migrates.

Start with group 1, then group 2, then 3–7. Review independent decision sites, retained state, ordinary-path work and [stop rules](#stop-rules) after each of the first two groups and at every new public boundary. Report passed, failed and unrun obligations separately. All seven groups must pass before recommending continuation.

## Freeze baseline

The [freeze policy](array-rewrite-plan-claude.md#10-decisions-for-you) requires a runnable revision of `main` containing the verified finite cyclic `flat` fix. The base inspected for preflight is `036764fd3bee860261230be0ca8acc9e97e231fc`. It reproduces the failure and is **not** an eligible baseline. The [separate candidate](array-engine-decisions.md#incumbent-freeze-candidate) on local `fix/finite-cyclic-flat` (`98cf1c5` for code, `7f86ddc` for the policy clarification) preserves incumbent overflow behavior by user decision. Await review before moving `main`. Record the landed revision here afterward. Keep it separate from the historical replay at `4699554`, the design measurements and the rewrite branch. The merge belongs to Prompt 3.

## Executable scope

Obtain the exact target script and opposing checks for a listed ID with `node test/array-worlds/phases.mjs --case insert-Scatter-reject`, substituting the ID. Use `--rows` for all cases. For the 135 command lists replay `kernel.steps`, its schedule, modes, target policies and routes. For the 115 separate recipes implement `kernel.steps` at the specified real boundary. Run `design.expectation` as the independent reference, with `design.rules` for the transfer. Preserve `kernel.checkpoint`, `kernel.control`, `opposing`, `links`, `feedback`, `boundaryClaims` and `pilot.scope`. A model control can describe a host effect. Only the live probe certifies the effect, its owner and release.

Record ID, revision, input, receiver policy, dispatch, version, output port, question, expected checkpoint and actual raw value or pending state. At issuance, inside synchronous callbacks, after draining, immediately around each delivery, at every feedback boundary **before** supplying its enabling input, then after collapse and release, compare every applicable reader order. Include earlier capture, direct, moved and newly selected controls. Count host actions, distinct physical probes, retained objects, subscriptions, notification batches, release and cause identities separately. A rescue delivery cannot earn an earlier pass. Preserve missed obligations even when the final value matches.

Test the [route detector](../test/array-pilot/routes.mjs) with child, deferred and expected failures. Extend positive receipts to prove engine binding before evidence, resolution of the actual receiver and authority, dispatch after every wait, question at the captured producer, committed publication, handoff and any action. Require the candidate entry, evaluator and named consumer on all selected calls. Allow a declared incumbent producer to answer about its version only. Reject any other incumbent selection, stub or missing receipt. Check reachable calls as well, including closure imports. Exercise cold, parked and fresh readers, real synchronous refinement, exclusion and independent release on the migrated paths.

The ID lists below are exact. Historical mode names identify source cases. Apply the [target views](array-iteration-views.md), [typed variants](array-typed-thenables.md#gate-a) and [Gate A checklist](array-rewrite-plan-claude.md#gate-a-checklist) to the assigned observations. Keep both opposing controls even for a syntactically identical command where the delivery, input or path differs.

### 1 · Reflected edge

Route the issued concat through the candidate adapter into an open append, reflect the binding without losing the opposite end and ask the candidate Range for `at`. Query that **result** through pending evidence and `hasError`. Require both positives in the caller's turn before delivering K (including K never), compare the direct tail, repeat on success and rejection. Log the two consumer orientations, kept occurrence, positive proof and pending exact collector. A candidate waiting on a materialized Array cannot pass.

~~~text
edge-held edge-reject edge-never
~~~

### 2 · Two outputs

Use the candidate invocation, placement and final key entries. Publish one Edit through the receiver and its independent call result. Trace one converted cut, both source ranges, traps, writes including length, identity, overwritten destinations, admission, independent holds, revision before and after repair and effective release. Run the nine insert scripts with the three target selections as well as a plain save. For `[7,8]` distinguish no insertion, inserting 9 with the cut held (including front insert at 1 on the pending receiver), known replacement and removal of held P from `[P]`. Check success, ordinary failure and veto on both outputs. A clean corrected selection and append must release K before supplying it. Compare the rear cut on rejection, one terminal after all indexed cells for the split support, independent repair and replacement, and the second failed-cut slice with the right supplier and relocated gap.

Use a separate owner for each final assignment or deletion. Publish through the reached slot, never a speculative whole-Array gate. Get the new count and T while the key waits. Use export of the correction or tail to enable it. Check the old capture, original-end miss, hole, both slots corrected with a remaining failed-key report, pending converted start and two edits with the same diagnostic but different skip permission. For a guaranteed moving insertion and final J = 0 bind slot 0 with one credit. With J = 2 bind A and X with two to release I. Repeat in ordered and admitted Complete on parked and fresh readers through both refinements.

~~~text
insert-Complete-front insert-Complete-rear insert-Complete-reject insert-Stream-front insert-Stream-rear
insert-Stream-reject insert-Scatter-front insert-Scatter-rear insert-Scatter-reject moving-set-0-0-J
moving-set-0-0-K moving-set-0-1-J moving-set-0-1-K moving-set-2-0-J moving-set-2-0-K moving-set-2-1-J
moving-set-2-1-K moving-delete-0-0-J moving-delete-0-0-K moving-delete-0-1-J moving-delete-0-1-K
moving-delete-2-0-J moving-delete-2-0-K moving-delete-2-1-J moving-delete-2-1-K key-set-first key-set-second
key-set-end key-set-far key-set-invalid key-set-failure key-set-sync key-set-syncError key-set-canonical
key-delete-first key-delete-second key-delete-end key-delete-far key-delete-invalid key-delete-failure
key-delete-sync key-delete-syncError key-delete-canonical correct-hit-0 correct-hit-2 correct-oldEnd-0
correct-oldEnd-2 correct-reject-0 correct-reject-2 zero-splice-ok zero-splice-rejected split-same split-lost
split-late share-none-ready share-one-ready share-remove-ready share-none-sync share-one-sync
share-remove-sync share-none-hold share-one-hold share-remove-hold share-none-fail share-one-fail
share-remove-fail repeat-cut-1-ok repeat-cut-1-bad repeat-cut--1-ok repeat-cut--1-bad typed-twice-bare-ok
typed-twice-bare-E typed-twice-bare-F typed-twice-int-ok typed-twice-int-E typed-twice-int-F
typed-ordinary-start-ok typed-ordinary-start-E typed-ordinary-start-F typed-converted typed-shape
typed-delete typed-copy-root key-release fixed guaranteed-moving-set-0-0-J guaranteed-moving-set-0-0-K
guaranteed-moving-set-0-1-J guaranteed-moving-set-0-1-K guaranteed-moving-set-2-0-J
guaranteed-moving-set-2-0-K guaranteed-moving-set-2-1-J guaranteed-moving-set-2-1-K
guaranteed-moving-delete-0-0-J guaranteed-moving-delete-0-0-K guaranteed-moving-delete-0-1-J
guaranteed-moving-delete-0-1-K guaranteed-moving-delete-2-0-J guaranteed-moving-delete-2-0-K
guaranteed-moving-delete-2-1-J guaranteed-moving-delete-2-1-K
~~~

### 3 · Recovery and delivery

Feed the public kernel cursor, metadata, count, entry target, Error and export consumers from the candidate captured shape. Record actual binding, first access, source and loop fields including `loop.structuralError`, credit, closure, use of each retained field and the owner's replacement. Save all policies. Compare the failed part with a gap and with a failed occupant. Require the prefix terminal before its suffix, Complete refusal and failed count before suffix rejection, then the exact suffix-inclusive cause. Check both lengths and last fields without another pull. Repair on each capture and replace the marker separately. Bind a deletion destination before knowing presence. Close one of two readers, replace the owner and check the other reader and retained fields.

At H break before inspection. Contrast later exact demand through the retained terminal (E plus F and inspection failure) with a stand-alone failed query. In Complete, B releases the optional first hole with two credits and keeps its rear fields. One credit and the saved crop still wait. Asking only the count during certain refusal proves an Error and leaves the target unchanged. The enabled pull publishes once before exact completion and cannot append a second time. Widen `[0,2)` to `[0,4)` for one terminal. It binds once and releases K. Retain its source position through close. Require 0 on J = 0 or 1 otherwise. Compare J supplied first. Check ordered effects on break. Combine a failed key with an interior gap and then a coincident terminal on an empty version. Check position 0 versus absent, including pending role for the same E, native export, and that repair appends only the unplaced causes.

~~~text
save-empty save-pair save-failure save-never role-missing role-payload role-slot role-append optional-zero
optional-one optional-fail program-six-held program-six-reject program-six-lost-healthy
program-six-lost-failed program-six-lost-never program-six-payload-healthy program-six-payload-failed
program-six-payload-never held-final-delete-0 held-final-delete-1 terminal-gap terminal-input zero-field
roles count-only report-demand ordinal effect marker-proof
~~~

### 4 · Pending cuts

Through candidate expansion, crop, collapse, capture and Complete cursor entry let the concat body release the start at cut 3. Require a wait at 2. Compare the companion flat IDs on their assigned pending-cut and collapse observations. The corresponding full `flat(1)` body check remains in Phases 4 and 6 under Prompt 2 item 17. On an empty source with E at gap 0, `slice(0,K)` has zero indexed length. Test Error, count and admission with parked and fresh readers before and after collapse, then 0, 1 or F in the resolving transition. Compare the unused depth in `flat(K)`. Drain via `splice!(0)`. Require two empty outputs, only the batch and saved capture carrying E, a healthy second drain, one length write and no indexed writes in both read orders. Record distinct structural and indexed settlements, old and new handles and the exact callback turn.

~~~text
release-zero-2-concat release-zero-2-flat release-zero-3-concat release-zero-3-flat release-one-2-concat
release-one-2-flat release-one-3-concat release-one-3-flat release-reject-2-concat release-reject-2-flat
release-reject-3-concat release-reject-3-flat empty-gap-same empty-gap-lost empty-gap-late
zero-evidence-same zero-evidence-other zero-evidence-zero zero-evidence-one gap-collapse
~~~

### 5 · Independent release

Use real publications, leases and parent registration through the nested owner. Capture the argument and backing independently in weak probes. Keep the removed result and count pending. Drop the caller, replace the receiver or overwrite slot 0. Check collection of big before delivering K, the surviving control with a saved successor, and the different masked backing lifetime. Resolve to 1 (batch `[1]`) or reject (failed direct result). Ensure later writes stand. Close one reader before the other, observe last-use release with the other live, then retire it. Check nested veto and rejection, sibling COW, identity and repair with an earlier query retained. Count registrations, later ownership and releases under GC on fresh executions.

~~~text
typed-nested shared-gc release-argument-Complete-overwrite-unused-ok
release-argument-Complete-overwrite-unused-reject release-argument-Complete-overwrite-saved-ok
release-argument-Complete-overwrite-saved-reject release-argument-Complete-replace-unused-ok
release-argument-Complete-replace-unused-reject release-argument-Complete-replace-saved-ok
release-argument-Complete-replace-saved-reject release-backing-Complete-overwrite-unused-ok
release-backing-Complete-overwrite-unused-reject release-backing-Complete-overwrite-saved-ok
release-backing-Complete-overwrite-saved-reject release-backing-Complete-replace-unused-ok
release-backing-Complete-replace-unused-reject release-backing-Complete-replace-saved-ok
release-backing-Complete-replace-saved-reject release-argument-Stream-overwrite-unused-ok
release-argument-Stream-overwrite-unused-reject release-argument-Stream-overwrite-saved-ok
release-argument-Stream-overwrite-saved-reject release-argument-Stream-replace-unused-ok
release-argument-Stream-replace-unused-reject release-argument-Stream-replace-saved-ok
release-argument-Stream-replace-saved-reject release-backing-Stream-overwrite-unused-ok
release-backing-Stream-overwrite-unused-reject release-backing-Stream-overwrite-saved-ok
release-backing-Stream-overwrite-saved-reject release-backing-Stream-replace-unused-ok
release-backing-Stream-replace-unused-reject release-backing-Stream-replace-saved-ok
release-backing-Stream-replace-saved-reject release-argument-Scatter-overwrite-unused-ok
release-argument-Scatter-overwrite-unused-reject release-argument-Scatter-overwrite-saved-ok
release-argument-Scatter-overwrite-saved-reject release-argument-Scatter-replace-unused-ok
release-argument-Scatter-replace-unused-reject release-argument-Scatter-replace-saved-ok
release-argument-Scatter-replace-saved-reject release-backing-Scatter-overwrite-unused-ok
release-backing-Scatter-overwrite-unused-reject release-backing-Scatter-overwrite-saved-ok
release-backing-Scatter-overwrite-saved-reject release-backing-Scatter-replace-unused-ok
release-backing-Scatter-replace-unused-reject release-backing-Scatter-replace-saved-ok
release-backing-Scatter-replace-saved-reject
~~~

### 6 · Host actions and authority

Run [the four E8 probes](#host-action-checks), [both Group 6 crossing forms](#crossings) and the incumbent dispatch interleaving. On broad managed authority reject descent onto the registered external target before the deeper key. Narrow to a permitted sibling. Require exactly one authorized action. At each entry record dispatch, preflight, gate, permission, action, cause and commitment. On managed and external services ignore the failed direct result, prove blocking on retry, repair, call successfully and recheck the prior query. Contrast defaulted input.

At the existing kernel evidence boundary retain the identical outward Promise. For the typed cases log receipt, selection before exact type, scalar contribution, permissions independent of E, singleton origins, comparison and expansion before disposition, early fallback, ordinary failed join and return at the named operation. Drop and re-enter the Record. Use separate competing-writer runs for direct `.then`, immediate `await`, unchanged `Promise.resolve` and a fresh forwarding Promise. Trace the still protected result versus a new receipt and end of handoff. No synthetic slot or extra owner.

~~~text
sort-throw-sort! sort-held-sort! sort-unused-sort! e8-ok-ready-1 e8-ok-ready-2 e8-ok-held-1 e8-ok-held-2
e8-throw-ready-1 e8-throw-ready-2 e8-throw-held-1 e8-throw-held-2 typed-copy typed-selection
typed-permission typed-retirement typed-authority typed-handoff typed-search two-engines handoff-direct
handoff-await handoff-resolve handoff-forward descriptor-Complete-early descriptor-Complete-required
descriptor-Stream-early descriptor-Stream-required descriptor-Scatter-early descriptor-Scatter-required
authority-true host-managed-nested host-external-nested authority-false host-managed-leaf host-external-leaf
~~~

### 7 · Capacity

Keep [full D12 through Gate A](array-engine-architecture.md#cost-limit-for-late-overflow). Compare healthy calls, held fit and held overflow. Report capacity-only allocations, active producer edges, proof work and last use separately from positioning and publication. List any special cases needed in ordinary reads, exports, mutations or iteration. If the cost is material, bring the fixed-slice counterexample and measured impact to the user for a decision on transitive failure. Retain the existing test expectations.

Project fixed selection through the real producer into indexed parents and imported Records. Log threshold proofs, group membership and edges, publication updates to counters, delivery, retirement and restoration. Let the independent feedback reader release the input. Repeat with another open producer. Capture the one-cell footer, prove the early answer, collapse, then supply M or M − 1. Check parent updates before dependent readers, fresh child Error with original capacity cause on export versus continued success, and committed answers in both cases. Prepare deep counters, drop the holder and establish retirement. Re-enter before proof or settle while retired and re-enter after proof. Require false while still healthy, true only on overflow. Compare subscription, host inspection and producer counts to exclude replay. Check typed comparison, extraction before and after proof and scalar contribution on both widths.

~~~text
footer-ready-room footer-sync-room footer-held-room footer-ready-full footer-sync-full footer-held-full
feedback-absent feedback-empty feedback-overflow typed-length retired-capacity
~~~

### Supporting controls

The catalogue assigns the first live comparison for these 23 IDs to Phase 3 outside the seven lists. Exercise late calls in 7, origin and preparation controls in 6 and retirement in 5 and 7. Preserve each separate script and limit each comparison to its Phase 3 claim.

~~~text
late-call origins-Complete-A-0 origins-Complete-A-1 origins-Complete-B-0 origins-Complete-B-1
origins-Complete-repeat-0 origins-Complete-repeat-1 origins-Stream-A-0 origins-Stream-A-1 origins-Stream-B-0
origins-Stream-B-1 origins-Stream-repeat-0 origins-Stream-repeat-1 origins-Scatter-A-0 origins-Scatter-A-1
origins-Scatter-B-0 origins-Scatter-B-1 origins-Scatter-repeat-0 origins-Scatter-repeat-1 preparer-true
preparer-false alias-during alias-after
~~~

Include these opposing ID controls on the named routes. Their other claims keep their later assignments.

Group 2

~~~text
end-count
~~~

Group 3

~~~text
fixed-payload held-final-set-0 held-final-set-1
~~~

Group 6

~~~text
sort-ordered-sort! sort-ties-sort! sort-throw-toSorted sort-pending-sort! sort-held-toSorted
sort-unused-toSorted
~~~

## Host action checks

E8 tests the [owners, boundaries and work bounds](array-engine-architecture.md#who-performs-a-host-action) with actual calls. Take raw observations at issue, action, publication, each refinement, result delivery and release. Run at ordinary entry and with the result unused.

| Group 6 action | Failure or opposing control | Required evidence |
| --- | --- | --- |
| [Sort](../test/array-sort-boundaries.test.js#L250) two sortable captured values, including equal 1s, with an ignored return | Throw from that comparison | One synchronous comparison at issuance, ordered operands, one stable write for a prescribed sort, or one contextual failure at the originating operation with original cause. Check receiver, direct result, selected scope and repair. |
| Hold the comparator, retain two readers including a prior capture, then replace the receiver | Fewer than two sortable values, then a comparator throwing upon use | Required comparison once on delivery even after replacement, no change to the prior capture, zero calls and no wait if unused. Distinguish certain from conditional demand. Check last release of exported arguments. |
| [Search](../test/array-search.test.js#L111) succeeds before the throwing Proxy slot | A required read reaches that same trap | Immediate hit with zero reads of that slot, one required failing read on the other route. Record descriptor, context and narrow failure. Exclude preparation from lazy-read counts. Check weak release with the Error alive. |

Supply actual outcomes to pure evaluation. Keep one owner for each host obligation and one ordered transition. A trace must account for every trap, read, conversion, getter, comparator, invocation, skip and release. Run the required synchronous Range with increasing N to distinguish linear frontier work from a repeated prefix. If a necessary trigger is intrinsically unavailable, add synchronous resume only for that action under [§5.9](array-rewrite-plan-claude.md#59-kernel-adapter) and rerun. Repeat including the throwing control in Phase 5 with both evaluators using the same outcomes. Repeat release without shadow.

## Crossings

[Mixed handoff](array-rewrite-plan-claude.md#mixed-handoff) requires **one execution per run**. Use the same command choices for delayed dispatch, gates, observations and publication. Log producer and consumer separately, including the exact outward object identity before await. Recheck through permanent kernel producers and consumers in Phase 6.

1. For Group 6 take incumbent Complete `p = [].concat(held, [7,E])`. Pass the exact Promise to the candidate. Repeat with a fresh `p.then(x => x)`. Candidate `at(-1)` decides which range to ask for. Its Boolean query must prove true on the former while the latter waits. At −2 both wait. While pending run an incumbent `[2].at(0)` and require immediate 2. Supply `[]` and require E and 7 or reject F and require the incumbent root F twice, with the original candidate choice intact. The all-candidate rejection puts one marker ahead of E and 7.
2. Use the **returned Array** from incumbent default `[7].concat(K)`. Length and last wait, the fresh candidate first point must release K with 7. Check the same capture after `[]` or `[8]` with (1,7) or (2,8). No reconstruction through native export.
3. In Phase 6 rerun both, then reverse both directions before removing an endpoint. Use a candidate producer that genuinely returns a pending Promise. Try `[7,E].with(K | int,E)` with a possible skip. The last point is always bad, the first can be healthy and exact failure can change. Compare producer evidence exposed to both consumers and a fresh Promise. Verify raw pendency or find a genuine pending result. Use a ready candidate Array with a held suffix for the second crossing. Run two readers with staggered release, sibling mutation and issuer sealing through a saved view. Check weak retention.
4. Keep final all-candidate checks with ordinary kernel certainty versus no evidence, delayed receiver, assignment, entry, query, export, managed arguments, passage of a Promise as-is versus forwarding and the returned Array. An isolated incumbent checkout cannot provide the common execution.

## Coexistence

Keep the incumbent intact on its remaining routes. Use one internal issuance choice and one adapter boundary with producer-specific evidence for the overlap. Ordinary executions select the incumbent. Designated tests can override one issuance. Neither view, method nor latency chooses it. The [entry trace](array-engine-architecture.md#from-kernel-entry-to-commit), [evidence replacements](array-engine-architecture.md#replacing-evidence-sites), [kernel inventory](../test/array-cases/KERNEL.md) and [call sites](../test/array-cases/SITES.md) govern the transitions below.

- To read incumbent evidence, bind its existing root latch and supported range, point and width suppliers to the producer-facing question interface. Determine orientation, requested interval, policy use and client verdict on the consumer. Preserve certainty independently of exact settlement. Never relower or recover the old output, or allow the candidate to execute its own operation through an old facet.
- To serve a remaining incumbent caller from a migrated producer, expose that caller's requested evidence through a temporary outward facet using the bound question. The producer retains control of its captured placements and validity. Adapt only an actual demand. Use the existing Promise registry and the captured handle on delivery. Drop a reader at its own last use. Keep the second direction for actual remaining callers and the Phase 6 test.
- In a focused incumbent Scatter run on `[7,8]`, `splice!(K,0,9)` with K rejected by E returns the failure and leaves indexed `[7,8,9]`. The candidate orders 7,8,E, with no new indexed position and source `errorPosition` 0 for E. A fresh `a[2] = 9` leaves `[7,8,9]` on the incumbent. D30 instead reports a rejection without growing. Compare the [insertion and final-key cases](../test/array-cases/catalogue.mjs) on their own routes. Keep the incumbent result under its old evidence, never turn a gap into a payload or apply a legacy growth rule to a candidate. Query their actual captured answers. Existing scripts document differences, they do not authorize translation to different outcomes.

### Storage boundary

Rechecked at `9246494`. These are the **25 distinct direct names** in the eight [§8.3](array-rewrite-plan-claude.md#83-mechanical-migration-checklist) files. A grouping covers every occurrence of the listed names, including optional accesses. Keep physical indexing and graph callbacks with the kernel. A consumer reads a captured handle supplied by the adapter. There is no second LayoutRegion on the candidate.

| Old members | Remaining readers and use at risk | Candidate contact and release test |
| --- | --- | --- |
| `prefix start end layout pending` | ArrayView, language properties, snapshots, final writes and counters. Bounds, retained prefix, readiness, visible version. | Shape, Range, status and D12 binding. Keep a ready scalar length when fixed. Check pending successor and empty snapshot, clipping and later regrowth. |
| `children visitChildKeys copyIndividualSlots holes implicit keys counts pointKeys gates skippedRun` | ArrayView, refcounts, snapshot. Sparse child edges, bulk roles, overrides and outstanding transitions. | Project retained placements and own roles over decided spans. Lease once per use, gate only actual destinations. Check COW, masked holes, zero width, releases and re-entry. |
| `versionAt capturePoint visit visitReadyMembers readyWindow` | ArrayView, language properties, observations, managed capture and ready snapshot including [construction](../src/external-snapshot.js#L123). | One-slot Range, Members, readiness check and actual descriptors, no subscription on ready-only traversal. Check early slot, pending sibling, alias and cycle. |
| `indexed indexFixed removeIndex resumeLayout releaseLayout` | Refcounts and parent placements. Reverse links, optional index and publication lifetime. | Counter hooks on installed spans and structural deltas, demand-driven activation and detachment. Re-enter before and after delivery without subscription replay. |

Trace indirect `ArrayView.region` tests too. In `iterate.js` outgoing edges and `.sequence` guide suffix release. Release by indexed use. In `mutations.js` preserve a shape on COW. In `language-conversion.js` use captured ordered spans for join. In `property-versions.js` keep overlays off physical writeback while projection owns a version. Independent declarations and external-tree readers still need logical keys. Keep readiness and policy through native assembly, observation and managed snapshots.

Replace `LengthState.minimum/maximum` by Shape bounds, `answer/currentAnswer/resolve` by the same immediate or parked question and `capture/captureExtent` by a link with the requested cap. Use Edit or Open for `add/grow`, share persistent blocks on `fork`, and attach `retain/release` to activation, last owner and last independent reader. Remove [direct `.widths`](../src/array-view.js#L420) with Range capture and [both parent hooks](../src/parent-placements.js#L221-L232) with shape activation. Keep unchanged-length fast answers, bounds after overlays, eligibility for physical sharing and sibling-independent publication. The pilot [handle](../src/array/adapter.js) exercises questions, policy and shared issue. [Physical](../test/array-pilot/physical.mjs), [views](../test/array-pilot/views.mjs), [ownership](../test/array-pilot/ownership.mjs) and [width](../test/array-pilot/width.mjs) test the pieces. Real handle installation is work for the spike.

### Cost comparison

Compare both options with the same coverage, delivery deadlines, route evidence and deletion gates. The 25 names require four kinds of contact. Reuse normal placement, handle and evidence operations. Group changes only when they use the same boundary. Recount actual production changes, live callers, retained owners and removal work at each move.

| Choice | Temporary work | Last use and risk |
| --- | --- | --- |
| Keep the incumbent while routes migrate | Select at issuance, record deferred dispatch and positive route evidence. Maintain separate recovery, private controls, child-process checks and before-throw receipts. | Remove hooks with their last dependency. Keep the selector until the coordinated switch. A swallowed fallback invalidates the run. |
| Keep a shared producer handle | Exercise incumbent-to-candidate evidence and the returned handle in Group 6. Preserve version, policy and validity across both crossings. Add the reverse direction for Phase 6. | Remove each direction after its final mixed consumer and repeated live checks. A detached replay alone cannot test a shared Promise. |
| Isolate the incumbent early | Retain both endpoints and the same selector, trace and crossings. Also split evidence, dispatch, region ownership, counters, readers, ready snapshots and private verification. | Adds a second owner lifetime and another set of test hooks until the last migration. It risks duplicating selection or retaining a delivered argument. |

**Keep the incumbent while routes migrate.** This avoids a second round of changes to still-live instrumentation. Rewriting old callers to understand new structural recovery would invalidate the comparison. If a family of shims becomes necessary, apply the [stop rules](#stop-rules). Track permanent integration separately from temporary support and both separately from Phase 6 removal of superseded production and test code. Keep the independent acceptance campaigns below.

## Removal and coverage

Use the [line inventory](../test/array-cases/INVENTORY.md) with its corrections, the [individual §8.2 claims](../test/array-cases/LEDGER.md), [last kernel callers](../test/array-cases/KERNEL.md), [private test dependencies](../test/array-cases/PRIVATE.md) and [safeguards](../test/array-cases/INVARIANTS.md) as the detailed checklist for this table. Confirm [§5.15](array-rewrite-plan-claude.md#515-rewrite-extract-or-keep) except for the decisions marked below. Take the old reference details and measured inputs from those rows, the expectation and controlling policy from the [current definitions](array-engine-architecture.md#method-definitions) and the [case map](../test/array-worlds/phases.mjs). `design.due` assigns the pure, provider and integration comparisons even on a Gate A case.

Recheck all callers at the change, including indirect readers, loader strings, command fixtures, re-exports, dynamic hooks and forks. Keep an incumbent path until the last such client moves **and** every surviving detail, workload and sensitivity test has passed on the replacement. Remove private fields, probes and old routes at that point. Replacement applies on a migrated path immediately. The table gives the last dependencies by duty. Shared modules can have several. A pilot trial identifies a permanent control to repeat on the new owner, never permission to delete the current one. Test paths in the last column are relative to [test/array-pilot](../test/array-pilot/).

| Disposition and reason | Last dependency before removal or narrowing | Replacement control and matched work |
| --- | --- | --- |
| Rewrite `array-sequence` and `array-sequence-layout`. A second pending map loses correspondence through edits. | Lookup, invocation, publication and cursor stop reading mapped sequences and stabilization caches. | Range over oriented spans, Shape and per-output validity. `gate` 1–4, `histories`, `depth` and 120/240/480 reverse, suffix and mixed lookups. |
| Rewrite `array-splice` and `array-layout-methods`. One cut must supply both outputs. | Old ready, regional and pending-start calls, removed-result capture, shift and append. | Edit, descriptor capture and independent publication. `physical`, `replacement`, `depth`, `width`, `dense`. Keep `3f8f77a`, held-start stack, scalar-backing outgoing edges, 100k copy and shifting-interior parent counts. |
| Rewrite `array-region`. Installation and lifetime stay in the kernel. | Last [storage readers](#storage-boundary), index maintenance, re-activation, point gates and callbacks. | Shape handle, opaque spans and role deltas. `ownership`, `views`, `capacity-work`, region-memory, release, parent and quiescence fixtures. Retain the new choice before releasing the old one. |
| Rewrite `array-append` as Open. The issuer alone knows the remaining shared budget. | `enter` and `run` seal, update, nested reservations and entry prefix evidence. | Shape, scope validity and result count through view capture. `expand`, `capacity-work`, issuer and open-append scripts. Repeat missing, exhausted, overspent and sealed issuer histories. |
| Rewrite `array-occurrences`. Delivery and selection need the same occurrences. | Search, cursor admission, metadata and ranks. | Members and report projection. `members`, `credit`, `ranks`, staggered readers at one and two credits, close and GC. |
| Rewrite `array-failure-observer` and facets. Keep `_pendingErrorEvidence` and actual forward and queued-certainty contracts. | [All evidence producers and consumers](array-engine-architecture.md#replacing-evidence-sites), including old Complete narrowing and both temporary crossings. | One bound question with role-specific proofs. `reports`, `validity`, `composition`, `transport`, `evidence`, exact versus early and queued refinement, 10k histories. |
| Rewrite `array-layout`. Extract only balanced join, restricted span, rotations and builder discipline. Caches and second tail limit would change D12. | Regional publication, Flat, intervals, occurrences, join, both sorts, cursor, capture and provisional capacity readers. | Opaque Range folds, sibling delivery and D12 success links. `rope`, `width`, `members`, `ownership`, `depth` and capacity controls. Repeated 10⁹, sparse M, marked and aligned overlaps, staggered placement release and clipped repeats. |
| Rewrite `array-interval`. Shared Edit reads the exact predecessor once. | `fill`, `copyWithin`, `with`, validation and publication including the discarded payload regression below. | `overwrite`, `decisions-l0`, `composition`, `replacement`, `writes`. Include windowed overlap once, sampled lengths, equal overwrite versus self-copy, early survival and real interval histories. |
| Rewrite `array-methods` bodies and controls. Extract stable ordering, ties and comparison obligation. | Last controlled invocation, conversion, join, sort preparation, ordered host result and tie reader. | Lowered demands, primitive bounds before objects, interval owner, Sort over captured entries with ordered runs, actual outcomes via adapter. `validity`, `physical`, `blocking` and E8, sparse ties, 100k dense, held key and conversion release. |
| Rewrite `array-flat` capture and `array-flat-evaluator` discovery. Extract finite cycle arithmetic with the freeze fix. | Incremental discovery, depth and presence, short-circuit capture, exact loss and last flat region. | Flat consumes captured depth and occurrences. Pure counts take finite depth, graph and cap. `cycles`, `expand`, `composition`, flat-work, held-depth refinement and E10 differential after Gate A. |
| Rewrite `array-search` as a client. No independent positional walker. | Last comparison, probe and queued-candidate release. | Member proof and Range, needle and equality policy. `members`, `typing-work`, E8 Proxy, held candidate, narrowed sparse prefix and original search lifetime probes. |
| Rewrite cursor in `iterate`. Replace skip and bulk-marker transport, binding mode and old fields. | `index`, `array-invocation`, `appendMissingOutput`, `onSkip` callers, field requests after close and D11 emission. | `credit`, `ranks`, `views`, `runs`, 679aeef staggered handoff, cursor-release and range-work. One body per indexed cell in ordered, including runs. Check the one ordered terminal and the distinct prefix terminal. D12 before rank arithmetic. |
| Extract `array-width` and `array-length` arithmetic. Replace old roots, watchers, drains and links. | Last [width and length reads](#storage-boundary), sequence, Open, view forks and notifications. | Numeric cut composition, bounds, slack, affine deletion, addition and persistent equal-rank compaction with narrowable shared blocks. `width`, `width-kernel`, `coordinates`, `histories`, fork-work, shrink, threshold and reverse lookups. |
| **E6** extract `freeSlot` and `occupy` arithmetic from `array-insertion-ranks`. Replace cursor wiring. | Last indexed skip, grant, retained rank and shared shift consumer. | [Rank decision](array-engine-architecture.md#rank-and-member-indexes), `credit` and `ranks`, stacked requests at 5k/10k and all [rank witnesses](../test/array-cases/CHECKS.md#e6--contract-and-cost-for-105-item-4). |
| Keep `array-view` and `array-ancestry` physical storage, sharing and clipping. | Retire just region and length contacts after the storage boundary above, including re-entry. | Generic owner callbacks and captured handles. `ownership`, `views`, `status`, alias, sparse COW, clipped tail, repeated cycles and backing-producers. |
| Keep `array-remap` physical helpers. Delete index carriers and method selection. | Both `sliceOutput` paths, `appendView`, mutation length COW, `captureRangeBaseline`, `createArrayFromRemap` and last [carrier users](../test/array-cases/CHECKS.md#index-carriers-and-physical-copying). | [Descriptor route](array-engine-architecture.md#physical-capture-from-a-decided-span), `physical`, `dense`, borrowed prefix, compaction, sparse concat keys once, early close, 100k copies and narrow reads. |
| Rewrite `array-invocation` as entry. Keep receiver-first contracts, contexts, leasing and result ownership. | Invocation selection, argument and separator control, path authority, `PendingFailure`, `RETURN_RECEIVER`, old mode branches and entry gates. | [Operation trace](array-engine-architecture.md#from-kernel-entry-to-commit), `blocking`, `transport`, `status`, `repair`, scope-recovery, invocation preparation, lease and repeated status/repair fixtures. |
| Carry pilot forward. Five nodes and four questions. | Replace only a deficient part identified at spike review. Remove selector, temporary facets and all stubs together with the last old routes in Phase 6. | All [pilot trials](../test/array-pilot/README.md#coverage-map), route negatives and direct public assertions after removal. Preserve independent L0 and L1 controls. |

### Claims to split at migration

- Preserve caller evidence and timings under [§7.2](array-rewrite-plan-claude.md#reviewing-existing-tests). D24 invalidates the old mutator-as-observation setup. Reissue a real mutation or valid independent producer for pull, capture, lease or conversion duties. Test the D24 failure separately **before** arguments. For truncation followed by a distant write add explicit resize for the hole and old-capture claims, then the D30 miss without it. Replace the old Complete and Stream data-path split with common recovery, D33 traversal and selected authority. Keep [every explicit caller](../test/array-pilot/CALLERS.md) in the coordinated migration, including embedded fixtures.
- Retire old per-projection and watcher identities, mirror caches and old skip counts. D11, D12, D26 and D33 supersede the unbounded tail, bulk skip and indexed-only scheduling assertions. Preserve cause, item, count, field, credit, closure and work distinctions. The diagnostic list limit remains separate. Move all uses of `MAX_COUNT` with their actual purpose to produced counts, the native limit or the logical count with its optional terminal. Keep the diagnostic list limit out of width arithmetic. Split status visibility from effective presence including a signed point, flagged hole, D30 Error and a new hole filled with undefined.
- Before interval deletion require the [failed fill lifetime check](array-rewrite-plan-claude.md#83-mechanical-migration-checklist) under all three choices, four deliveries, both stack settings and no shadow. Keep the exact new conversion Error alive and unformatted. Separate prebuilt, unused and successful retaining controls. The [incumbent failures](../test/array-cases/README.md#incumbent-failures-and-limits) remain observations about that API. Require candidate release. Repeat the historical progress and work corrections, including the 13 + 9 simplification controls, before replacing the last path.
- Recheck [every private probe](../test/array-cases/PRIVATE.md) when its first dependency moves. In particular retarget the branch hooks in splice-work, enumeration-work and pending-history. Preserve the independent technical probe. Prove an active refresh and a muted-counter failure for length, each replacement cost and every surviving injected fault at its intended statement. Recheck captures separately from peak uses. Split the two [combined retention fixtures](array-rewrite-plan-claude.md#83-mechanical-migration-checklist) before a dependency can suppress unrelated lifetime controls. Record blocked test, original checkpoint, dependency, still-running control, replacement probe, phase and evidence to restore in the existing inventory. **No incumbent check is made unavailable by this pilot.**

## Stop rules

The [§9 review](array-rewrite-plan-claude.md#9-risks-and-stop-rules) found no need for a second method interpreter, new node or question, relaxed deadline, imitation region, delegated consumer selection or changed deletion rule. The [coordinate comparison](array-engine-architecture.md#reusing-work-after-a-bound-changes) and [width checks](array-engine-architecture.md#extracted-structures) give one viable strategy at pilot sizes. The cap, retained roles and shared cut remain visible on their original output. No L2 parity or live mixed result is claimed.

For each proposed route repeat the [installed reader tests](../test/array-pilot/supply.mjs) with notifications from the actual producer. Verify an earlier width can eliminate a later veto, fixed spans release excluded and delivered slots during suspension, and a selected producer can fail before another operand arrives. The [10,000-input length controls](../test/array-pilot/live-widths.mjs) cover a shared prefix cut chain and retained concatenation prefixes. Repeat the mixed and descending-cut controls, open shared and distinct producers, and exact versus custom readiness predicates. Record proof visits as well as reader refreshes. Measure edits outside the installed projection, repeated point and Error queries, thresholds and early release separately. Replaying every unfinished edit at every wake would still fail the history bound.

Repeat the [longer histories](../test/array-pilot/long-histories.mjs) through live issue, adoption and release. Compare the sequence of accepted bindings through the last delivery and check their final ranks. A receipt must never replace a missing supplier. Compare an undecided sort followed by repair with an established sort failure awaiting only its exact cause. Repeat the [scalar reader controls](../test/array-pilot/observer-work.mjs) in both registration and delivery orders. Count observer scans and repeated blocker attachment even when consecutive readers share a projection. Preserve nested delivery and cancellation. Keep installed width work and unindexed work separate.

Stop and re-plan on an exception outside shared transfers, inability to match progress or work, an expanding set of route exceptions, failure to support the required crossings, reachable fallback, copied region API or inability to remove a migrated projection. Apply the [capacity cost review](#7--capacity) before adding widespread exceptions for late failure. Keep those conditions distinct from a local implementation failure with a demonstrated fix. Report any lost or changed answer, effect, identity, snapshot, deadline, fatal, missing trace and every unrun obligation. Require the candidate itself to show `true true`, all three splice choices and a two-output publication, then every assigned group and control with no unadjudicated early loss. Review the carried code for quality and the actual paths, measurements, lifetimes and gaps. Apply [§10.6](array-rewrite-plan-claude.md#10-decisions-for-you). The user decides whether to proceed, revise or stop.

## Later acceptance

Keep the complete [programs and campaigns](array-rewrite-plan-claude.md#acceptance-after-gate-a) separate from the proposed spike. All seven pilot routes stay live throughout later phases.

- **Phase 4** extends the same evaluator to all pure inputs, completes every client, transfer, Flat depth and D32 use, runs E10, the broad oracle, precision report, composition cases and rule faults. Include the remaining flat body case, full handoff, all six acceptance programs and independent schedules, beyond the assigned observations.
  - **Moving gaps after a second cut.** Carry a common source offset through contractions and insertions. Use the [independent `movingSuffix` checks](../test/reference/array-worlds/checks/gaps.mjs) with gap-only u, v, w carrying E, F, G. Let `a = [0,1].slice(0,K).concat(u,["X"],v,["X"],w)`, then grow to four and fill with X. The three gaps start at `s, s+1, s+2` where the prefix length s is 0, 1 or 2. A failed end also gives s = 2. Both examples now pass the [focused pure comparisons](../test/array-pilot/reports.mjs) using [one shared offset](array-engine-architecture.md#a-shared-offset-through-another-cut). Repeat them in the broader composition and provider checks.
    1. Take `b = a.slice(2)`, pop one cell from b, then take `c = b.slice(0,1)`. The selected gap at 0 always survives. Require ordered count 2, terminal position 0, Complete refusal and repaired length 2 before K. Only the cause G, F or E respectively depends on s.
    2. On a fresh copy of a, insert A at 1, then replace it by T with `splice!(1,1,"T")`. No gap lies inside the replacement. Require all three leaves in the terminal and the repaired value before K. Its original gap position still depends on K.
- **Phase 5** measures the complete provider at 10,000 edits, all historical and retained forms, at least 100k parity programs, incremental faults, memory without shadow, true wake counts, release, sensitive probes, extraction and line budgets, and E8 under shadow. Restore full workload coverage at the producer.
- **Phase 6** completes all live observation and effect matrices including mixed crossings, controls, reader orders, snapshots, repair, cursor fields, parents, readiness, error boundaries, capacity, real host actions and actual heap release. Verify both directions before the coordinated migration. Repeat acceptance after removal, including old and improved timing claims, matched healthy public operations, safeguards, strict dependencies, browser loading and independent audits. The [integration boundary](array-rewrite-plan-claude.md#integration-boundary) leaves compiler pacing and separate streaming work to their own phases.
