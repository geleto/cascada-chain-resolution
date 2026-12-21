# Repair own-path poison without rollback

**D01 implementation.** The current runtime clears exact-path status and discards failed managed native work before adoption. See [the implementation and evidence](docs/audit-report.md#d01---exact-path-status-repair-implemented). The rules below describe the incumbent. At Array cutover apply [D3 and D30](docs/array-scatter-assignment.md#repair) in every [iteration view](docs/array-iteration-views.md). Shallow repair clears the selected status and receiver rejections, then materializes the first structural groups that fit. Indexed Errors, loss markers and child statuses survive. Preserve earlier captures and the selected policy.

Implementation contract for the [three Chain modes](poison-policy-plan.md), before incremental delivery from open entries. Genuine own-path status is repairable under ordinary selection and mutation authority; ordinary Error data is not. This includes Complete-mode failed mutation status, Stream positional flags, and failed mutating sort's status in every mode, but excludes failed copying-result Errors, permanent structural poison, and missing-output markers. Production behavior changes with implementation and authoritative contract updates.

## 1. Contract

Repair removes the exact selected path's own failure status, regardless of which operation introduced it. It leaves current data unchanged. It does not undo an operation, restore a predecessor, reconstruct missing data, or clear local property/element poison.

The distinction is status versus data poison. A Stream positional flag retains a known survivor at a deterministic fallback position; repair exposes it there without reconstructing its intended position. A potentially deleted/overwritten value becomes permanent structural poison, even when the command used !. A missing-output marker is ordinary Error data and needs ordinary removal/replacement. Genuine computed-key, scope, or canonical external path failures remain repairable without an explicit-! origin restriction.

| Selected state | Repair effect |
| --- | --- |
| Managed own-path status, including Complete-mode mutation failure, a Stream positional flag, or failed mutating sort | Clear that status and preserve the retained payload, fallback position where applicable, presence, pending versions, and local poison. |
| Failed copying-result Error, structural Error element, or missing-output marker | No hidden value to restore. Leave the Error unchanged. Ordinary replacement/removal remains available. |
| Canonical external own-path status | Clear only that status; preserve host state and descendant metadata. |
| Healthy or absent placement | No data change; clear selected canonical own status there if one exists. |
| Ordinary Error value, with no own status | Leave the Error unchanged; successful selection returns undefined without inspecting or repairing its payload. |
| Container with only descendant or regional poison | Do not recurse or clear it. Repair has no effect on those failures. |
| Invalid or inaccessible selection | Return the selection Error without changing state. |
| Off-path alias of a registered external identity | Apply ordinary managed-placement rules; do not clear canonical resource metadata or grant authority. |

A poisoned strict ancestor blocks ordinary access through it in every mode. Repair that ancestor before accessing a flagged descendant. Regional Array failure need not flag the Array root, so a positional flag on a retained element can normally be repaired directly at its fallback index. Clearing a descendant preserves ancestor status and local Error data.

Successful repair returns undefined after status publication, including when no own status exists. Selection, authority, or publication failures return poison. Error-query snapshots taken before repair retain their earlier status.

### Pending payloads and local poison

Clearing selected own status does not consume the selected payload. A pending payload may remain pending; an ordinary Error remains Error data. When own status and data poison coexist, clear only own status and return undefined. This avoids a result-only payload wait.

Traversing an intermediate Error or an unavailable parent is still a selection dependency. Repair cannot skip it merely because the eventual operation would clear metadata. Final selection and traversal through the selected value are different operations.

Check where a handoff reached before applying this rule. A holder of the selected Array's own status can clear it on its isolated copy, including when retained data exceed the ordinary Array limit. A selection blocked at a strict ancestor never acquired a repairable child. Later repair of the source ancestor serves later captures. [Access and extraction](poison-policy-plan.md#3-access-and-extraction)

## 2. No repair-only predecessor

The [normative sort contract](iterate-plan.md#13-selected-decisions) selects when sort publishes repairable status rather than Error data and what that status retains. Use this same status-clearing transition for it; add no sort-specific repair path or baseline.

Keep a placement's current logical data and its own failure status in the same versioning system. A flagged Array blocks ordinary access at every index until repair or permitted replacement produces a new version. Earlier captures and unrelated siblings retain their ordinary behavior. Scatter mode avoids creating status solely for uncertain position.

Every committed independent write survives. Other accessible regions can accept later mutations; repair clears only the selected status on current state. It must not reveal a saved pre-failure Array and discard those later writes.

After a Stream or Scatter mutation of [A,B,C,D] by splice(2,failedCount,"X"), the fallback [A,B,X,Error,Error] does not retain C/D for repair: their survival was uncertain. In contrast, failed-position pure insertion retains A/B/X, and Stream mode can repair their individual positional flags. Repair creates a successor; it does not restart an earlier captured iterator. Explicit assignment of a saved COW snapshot remains the way to request restoration.

In Complete mode ordinary consumption first passes the [shared Array access gate](poison-policy-plan.md#complete-access-gate), including reads and writes of the unchanged prefix. Queries, exact-path repair and permitted whole-Array replacement/deletion retain their exceptions. The same failed splice commits no candidate changes. It marks retained [A,B,C,D]; repair clears that status and exposes those same data. Required preparation may have run, but repair neither executes the failed splice nor restores discarded working state. Pending payloads keep their original producers. An already-issued repair with a pending target orders later affected reads like other mutations; earlier reads and Errors remain unchanged. No operation anticipates a repair or assignment that has not yet been issued.

Order every write relative to root repair. Suppose a mutating sort of `[2,1]` can still fail. An indexed assignment issued before repair cannot modify the retained Array if the sort fails. Repair then exposes `[2,1]`. An assignment issued after repair can commit on that successor. If the sort succeeds, the pre-repair assignment commits at its original turn and remains visible through repair. Captured reads on either side see their respective versions. [Whole-Array failure and ordered repair](poison-policy-plan.md#whole-array-failure-and-ordered-repair)

Ordinary replacement/deletion clears the own status at the selected location. A child replacement does not clear an ancestor's status. Creating or deleting a local Error at an Array index retains ordinary committed length behavior; status clearing itself neither grows nor shrinks the Array.

## 3. Keep necessary protection

Remove rollback and hidden storage retained solely to implement repair. Preserve captures and copies required by other owners, immutable outputs, imported-data protection, pending publication, and native isolation.

A write that never committed cannot be treated as a completed logical mutation. Conversely, failure cannot erase writes already committed by a controlled partial operation. Repair changes neither fact.

Opaque native mutation adopts its private working graph only after successful validation. If failure prevents adoption, keep current logical data and record path poison; the inadmissible private graph never becomes the data exposed by repair. This requires no repair-only predecessor and does not undo any committed logical write. Verify this boundary before removing old recovery storage.

## 4. Provenance and ownership

Own-path status belongs to the owning logical placement/version, not the Error object, kind, message, or source context. Remove explicit-! repair-origin flags and eligibility tests. Keep causal provenance for reporting and ordinary mutation authority for writes; neither is a second repair policy.

Ordinary Error values and stored payload rejection remain data poison. Ordinary access cannot bypass selected or ancestor path flags in any mode. Extraction of accessible data does not attach unrelated failures; status and marker roles contained in a captured substructure remain intact. Canonical external paths retain their existing authority rules.

Historical captures and COW preserve the selected data/status versions. Clearing one owner's status cannot change another owner or earlier snapshot. Record status on owned logical path/placement state, separately from shared payload identity; apply the policy's extraction rule at ordinary handoff.

An external setter/deletion failure can be cleared at its canonical own scope, including without a source `!`. This clears metadata only; it does not reverse host changes, replace fixed identities, re-register a resource, or grant native authority. Off-path aliases cannot clear canonical status.

## 5. Ordered and atomic clearing

Repair is an ordinary ordered mutation of selected status. It has no host effect and needs no native reservation merely to clear metadata; actual conflicting host effects retain their reservations.

1. Capture the selected current data/status at repair's program position.
2. Establish selection and authority without consuming unrelated descendant poison or hidden payloads.
3. Complete required COW and fallible publication preflight before clearing anything.
4. Publish the cleared managed own status and any selected canonical external own status in one protected transition. Preserve data and descendant status.
5. Expose completion only after commit. A supported failure preserves the previous state and returns its causal Error.

Apply the same last dependency to managed and canonical external status. Once selection, authority, retained data and earlier conflicting effects are established, exact repair can publish its clean successor while the old diagnostic is pending. An earlier write that was certainly blocked has no data effect left to order. A write that might have committed still matters. Captured reads, issued steps and direct results keep their exact cause dependencies. Keep open coverage while the issuer can change retained data, prevent selection or introduce an effect whose order matters to this successor. An overwritten status can still supply an earlier query. Already-started native access retains its own reservation. At a canonical location clear only its own metadata. [Complete capacity and repair witness](iterate-plan.md#required-capacity-proofs)

Late settlement may finish an earlier capture, but cannot reinstate cleared status or replace later data in the current version.

## 6. Repair-and-call

Preserve one combined ordered transition. Capture call inputs and reserve its position before suspension. Preflight the structural route, scope, and readonly capability; failure preserves the previous state and suppresses invocation.

After successful repair, use ordinary receiver, dispatch, authority, argument, and invocation processing under the original ordering. Local poison remains an input dependency. A new call failure publishes against current state and cannot resurrect the cleared status. For `{a:[2,1],tag:0}` under root flag E0, repair the root and invoke `a!.sort(7)` in that same explicitly root-scoped operation. Complete publishes the new comparator failure E1 at the root and blocks a following `tag=9`. Root repair then reveals tag 0. Stream and Scatter each publish E1 on `a` under the sort rule, so `tag=9` commits and exact repair of `a` reveals `[2,1]`. A capture of the original root still reports E0 in all three modes. [Scope owner](poison-policy-plan.md#publishing-a-nested-mutation-at-its-owner)

Do not implement this as an awaited public repair followed by newly issued public call. Parent repair does not reset descendant external status; a subsequent whole-resource call can remain blocked by it.

## 7. Implementation and verification

- Replace repair-only recovery storage with current data plus own status, using common placement versions, COW, and publication.
- Exercise the implemented exact-own external clearing through an Array loop and a computed canonical path. If `api.child` is already poisoned, repairing `api` preserves that child status and an ensuing call that requires the child makes no host invocation. Repairing the child at its own turn permits later use. Compare an earlier query and a later parent command. The [current boundary](docs/data-limitations.md#repair-transitions) governs this trace wherever older path or entry design notes describe clearing a subtree.
- Integrate all three modes and ordinary path blocking. Preserve positional status separately from permanent structural poison, missing-output markers, and payload poison.
- Verify repair after several continued writes, earlier captures, local/regional poison, absence, Array length, repeated failures, and replacement. Ready/pending own status with healthy, Error, or never-settling payloads returns undefined after successful status publication; ordinary local poison remains unchanged.
- Preserve failed-repair atomicity, combined-call ordering, fixed external identities, aliases/cycles, retirement/re-entry, and source release.
- Verify failed mutating sort in every mode: unchanged pre-sort data and payload producers, status-only repair, no fallback writes, effective flag identity, and unchanged earlier captures. Copying-sort failure leaves its source unchanged and has no repairable result; distinguish later publication failure from preparation/comparison failure.
- Audit opaque native failure publication before removing any isolation path. Do not replace an invalid working graph with fabricated healthy data.

Validate the [policy and query integration](poison-policy-plan.md) alongside this revision. The initial determined-layout cursor can precede the mode cutover; incremental Array delivery and open-entry failure behavior use the selected modes.
