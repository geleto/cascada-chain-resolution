# Repair own-path poison without rollback

**D01 implementation.** The [incumbent](docs/integration.md#array-modes) clears exact-path status and discards failed managed native work before adoption. See [the implementation and evidence](docs/audit-report.md#d01---exact-path-status-repair-implemented).

**Array rewrite target.** Apply [D3 and D30](docs/array-scatter-assignment.md#repair) in every [iteration view](docs/array-iteration-views.md). Shallow repair clears the selected status and receiver rejections, then materializes the first structural groups that fit. Indexed Errors, loss markers and child statuses survive. Preserve earlier captures and the selected policy.

The [Array policy](poison-policy-plan.md) uses the same repair in every view. Preserve each placement's current data, its separate status and any unsettled producer. A failed result or an Error payload grants no authority to repair a different placement.

## 1. Contract

Repair clears the selected placement's own failure. For an Array, remove receiver rejections, then insert the first ordered structural groups that fit as ordinary Error payloads at their first gaps. Remove only the stored occurrences. Keep remaining exact supports translated past the inserted cells. Full capacity prevents storage, never status or rejection clearing. Retry after freeing room requires another explicit repair. Preserve indexed loss, independent causes and historical captures. [D3, D12 and D30](docs/array-scatter.md#repair-and-capacity)

| Selected state | Repair effect |
| --- | --- |
| Managed own status, including a failed mutating sort | Clear the status over the current baseline. Apply the Array edit there if applicable. |
| Failed copying-result Error, structural Error element, or missing-output marker | No hidden value to restore. Leave the Error unchanged. Ordinary replacement/removal remains available. |
| Canonical external own-path status | Clear only that status; preserve host state and descendant metadata. |
| Healthy or absent placement | Preserve absence. On a logical Array apply the shallow edit even without a root blocker. Clear selected canonical own status if present. |
| Ordinary Error value, with no own status | Leave the Error unchanged; successful selection returns undefined without inspecting or repairing its payload. |
| Container with only descendant or indexed poison | Leave descendant status and indexed Errors intact. Do not recurse. |
| Invalid or inaccessible selection | Return the selection Error without changing state. |
| Off-path alias of a registered external identity | Apply ordinary managed-placement rules; do not clear canonical resource metadata or grant authority. |

A strict ancestor blocker prevents access until repaired. A flag over a hole preserves absence. A flag over a marker preserves the loss role. Exact repair of an accessible index exposes its underlying occupant. A failed bounded write can replace either with a present Error cell. Slot repair cannot undo that write.

Successful repair returns undefined after status publication, including when no own status exists. Selection, authority, or publication failures return poison. Error-query snapshots taken before repair retain their earlier status.

### Pending payloads and local poison

Commit the repair successor once ordered publication permits, even over a pending payload. Bind the Array edit to that captured value. Earlier data poison remains. Clearing status changes the enclosing identity immediately. An Array identity changes for cleared rejections or materialized groups. A conditional change can delay identity alone. Coalesce repeated repairs of the unchanged baseline. A committed repair before a [late capacity proof](docs/data-limitations.md#array-capacity) keeps its producer dependency. A fresh repair after proof selects the published baseline.

Traversing an intermediate Error or an unavailable parent is still a selection dependency. Repair cannot skip it merely because the eventual operation would clear metadata. Final selection and traversal through the selected value are different operations.

Check where a handoff reached before applying this rule. A holder of the selected Array's own status can clear it on its isolated copy, including when capacity prevents group storage. A selection blocked at a strict ancestor never acquired a repairable child. Later repair of the source ancestor serves later captures. [Access and extraction](poison-policy-plan.md#3-access-and-extraction)

## 2. No repair-only predecessor

The [normative sort contract](iterate-plan.md#13-selected-decisions) selects when sort publishes repairable status rather than Error data and what that status retains. Use this same status-clearing transition for it; add no sort-specific repair path or baseline.

Keep a placement's current logical data and its own failure status in the same versioning system. A flagged Array blocks ordinary access at every index until repair or permitted replacement produces a new version. Earlier captures and unrelated siblings retain their ordinary behavior. A view filter never creates a blocker.

After `[A,B,C,D].splice!(2,badE,"X")` the receiver has `[A,B,X,marker(E)]`. Shallow repair keeps that marker and every subsequent committed write. On a fresh `[A,B]` after `splice!(badE,0,"X")`, repair stores E before A if space permits. Neither case restores X at a guessed position or restarts an older cursor. A stored visible Error remains payload. A separately captured placement retains its own repair authority.

Order every write relative to root repair. Suppose a mutating sort of `[2,1]` can still fail. An indexed assignment issued before repair cannot modify the retained Array if the sort fails. Repair then exposes `[2,1]`. An assignment issued after repair can commit on that successor. If the sort succeeds, the pre-repair assignment commits at its original turn and remains visible through repair. Captured reads on either side see their respective versions. [Whole-Array failure and ordered repair](poison-policy-plan.md#whole-array-failure-and-ordered-repair)

Ordinary replacement/deletion clears the own status at the selected location. A child replacement does not clear an ancestor's status. Creating or deleting a local Error at an Array index retains ordinary committed length behavior; status clearing itself neither grows nor shrinks the Array.

## 3. Keep necessary protection

Remove rollback and hidden storage retained solely to implement repair. Preserve captures and copies required by other owners, immutable outputs, imported-data protection, pending publication, and native isolation.

A write that never committed cannot be treated as a completed logical mutation. Conversely, failure cannot erase writes already committed by a controlled partial operation. Repair changes neither fact.

Opaque native mutation adopts its private working graph only after successful validation. If failure prevents adoption, keep current logical data and record path poison; the inadmissible private graph never becomes the data exposed by repair. This requires no repair-only predecessor and does not undo any committed logical write. Verify this boundary before removing old recovery storage.

## 4. Provenance and ownership

Own-path status belongs to the owning logical placement/version, not the Error object, kind, message, or source context. Remove explicit-! repair-origin flags and eligibility tests. Keep causal provenance for reporting and ordinary mutation authority for writes; neither is a second repair policy.

Ordinary Error values and stored payload rejection remain data poison. Ordinary access cannot bypass selected or ancestor path flags. Extraction of accessible data does not attach unrelated failures; status and marker roles contained in a captured substructure remain intact. Canonical external paths retain their existing authority rules.

Historical captures and COW preserve the selected data/status versions. Clearing one owner's status cannot change another owner or earlier snapshot. Record status on owned logical path/placement state, separately from shared payload identity; apply the policy's extraction rule at ordinary handoff.

An external setter/deletion failure can be cleared at its canonical own scope, including without a source `!`. This clears metadata only; it does not reverse host changes, replace fixed identities, re-register a resource, or grant native authority. Off-path aliases cannot clear canonical status.

## 5. Ordered and atomic clearing

Repair is an ordered mutation. Metadata clearing needs no native reservation. Actual conflicting external operations keep their reservations.

1. Capture the selected current data/status at repair's program position.
2. Establish selection and authority without consuming unrelated descendant poison or hidden payloads.
3. Complete required COW and fallible publication preflight before clearing anything.
4. Publish the cleared managed own status and any selected canonical external own status in one protected transition. Apply the Array edit if applicable and preserve descendant status.
5. Expose completion only after commit. A supported failure preserves the previous state and returns its causal Error.

Apply the same last dependency to managed and canonical external status. Once selection, authority, retained data and earlier conflicting effects are established, exact repair can publish its clean successor while the old diagnostic is pending. An earlier write that was certainly blocked has no data effect left to order. A write that might have committed still matters. Captured reads, issued steps and direct results keep their exact cause dependencies. Keep open coverage while the issuer can change retained data, prevent selection or introduce an effect whose order matters to this successor. An overwritten status can still supply an earlier query. Already-started native access retains its own reservation. At a canonical location clear only its own metadata. [Complete capacity and repair witness](iterate-plan.md#required-capacity-proofs)

Late settlement may finish an earlier capture, but cannot reinstate cleared status or replace later data in the current version. Actual producer overflow can still fail a dependent successor.

## 6. Repair-and-call

Preserve one combined ordered transition. Capture call inputs and reserve its position before suspension. Preflight the structural route, scope, and readonly capability; failure preserves the previous state and suppresses invocation.

Prepare and invoke once over the repaired selection. A remaining blocker prevents invocation. For `{a:[2,1],tag:0}` under root flag E0, repair the root and invoke a required failing sort with root authority. Publish E1 on the Array and the explicit outer scope. A following `tag=9` is blocked. Repairing the root exposes tag 0 and the blocked Array. Exact Array repair then exposes `[2,1]`. An earlier capture retains E0. With narrow authority the sibling stays available. A [typed veto](docs/array-typed-thenables.md#paths-repair-and-host-actions) publishes only the new child rejection. A failed repair never adds one. Host mutation failure keeps ordinary blocking status.

Do not implement this as an awaited public repair followed by newly issued public call. Parent repair does not reset descendant external status; a subsequent whole-resource call can remain blocked by it.

## 7. Implementation and verification

- Replace repair-only recovery storage with current data plus own status, using common placement versions, COW, and publication.
- Exercise the implemented exact-own external clearing through an Array loop and a computed canonical path. If `api.child` is already poisoned, repairing `api` preserves that child status and an ensuing call that requires the child makes no host invocation. Repairing the child at its own turn permits later use. Compare an earlier query and a later parent command. The [current boundary](docs/data-limitations.md#repair-transitions) governs this trace wherever older path or entry design notes describe clearing a subtree.
- Check all three views, ordinary path blocking, unplaced versus indexed loss, receiver rejection, fixed-slot failure, pending baseline identity and disjoint child flags.
- Verify repair after several continued writes, earlier captures, local/regional poison, absence, Array length, repeated failures, and replacement. Ready/pending own status with healthy, Error, or never-settling payloads returns undefined after successful status publication; ordinary local poison remains unchanged.
- Preserve failed-repair atomicity, combined-call ordering, fixed external identities, aliases/cycles, retirement/re-entry, and source release.
- Verify failed mutating sort in every view: unchanged pre-sort data and payload producers, shallow repair at the original first gaps, no fallback writes, effective flag identity, and unchanged earlier captures. Copying-sort failure leaves its source unchanged and has no repairable result; distinguish later publication failure from preparation/comparison failure.
- Audit opaque native failure publication before removing any isolation path. Do not replace an invalid working graph with fabricated healthy data.

Validate [policy and query integration](poison-policy-plan.md), including exact-path external clearing and open issuer order.
