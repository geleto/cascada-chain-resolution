# Indexed assignment on logical Arrays

**D30, 15 December 2026, [plan v106](array-rewrite-plan-claude.md#indexed-assignment).** Use this rule for Scatter, Stream and Complete. It replaces the growth and failed-key rules in D7, D15, D25 and D29. [Ordinary Scatter gaps](array-scatter.md) and [existing windows](array-uncertainty-window.md#42-width-preserving-writes) still describe structural loss. Neither represents a rejected bounds check.

## Decision

An indexed assignment can replace an element or fill a hole **within the issued length**. Only explicit structural operations can grow a logical Array. To write index 100 on two cells, use `a.length = 101` or [`a.growTo!(101)`](array-method-additions.md#directional-resize) first. Use `a.push!(v)` to append. Resizing preserves the JavaScript distinction between a hole and present `undefined`. Imports, sparse copies, deletion and native export keep that distinction. Native code operating on its own ordinary Arrays keeps JavaScript semantics.

```js
a = ["A", "B"]
a[100] = 9                 // rejected, length 2
old = a
a.length = 101             // holes at 2 through 100
a[100] = 9                 // successful, earlier rejection still reported
repair(a)                  // length 101, slot 100 is 9, no bounds Error
```

The failed operation happened on a particular version. A later resize or write cannot retroactively make it valid. `old` still has two positions and the rejection. No user code has to manufacture an index to acknowledge it.

### Decide the write once

After ordinary path selection, authority and key preparation, use the predecessor at this operation's program position. Let M = `0xffffffff`. The key names a canonical index i in `[0,M)` or follows the failed-key rule. A key may be valid for the language and outside this receiver. Check those facts separately. D25 still reserves static `a.length` and `a["length"]` for resize. A computed `"length"` is an invalid mutation key. Keep its existing validation message. Reads, `delete`, `with` and `splice!` retain their own rules.

| Outcome on a fixed length n | Indexed effect | Failure visible on this version |
| --- | --- | --- |
| `0 ≤ i < n` | Replace that placement, including a hole, even for an equal value. Clear the replaced status and occupant. | A failed payload belongs only at i. Preserve the ordinary validation and pending-publication rules. |
| `n ≤ i < M`, including `i = n` | Leave all positions, presence and length unchanged. Never allocate a tail. | One [rejection](#rejected-writes) with a contextual `PropertyValidation` at the attempted write. Identify i and advise explicit growth. Do not include the current length, which need not be known. |
| Effective failed final key E, n > 0 | [Mark the existing positions](#failed-final-key) once over `[0,n)`. | E at every possible destination. No extra rejection for a hypothetical out-of-range index. |
| Failed final key E, n = 0 | Nothing can be written. | One rejection carrying E. Do not invent a second bounds cause. |

A rejected or poisoned key preserves its cause. An invalid input, including an invalid index spelling or M itself, gets its D7 validation cause. This differs from a canonical but out-of-bounds index. For D17 compare canonical indexes **before** the receiver check. On `["A"]`, 0 writes and 1 rejects, so a failed key cannot silently select 0. On `[]` every attempt must be reported, even though its exact cause may vary. A computed deletion on clean `[]` remains irrelevant. Keep the separate singleton rule for `with`.

The command acknowledges with `undefined` under D20. The rejected write and the failed key never place v. Drop the payload use as soon as it cannot be selected. An independent rejection of v contributes nothing. Preserve the key's own causes and any independent evaluation, effects, earlier captures and shared settlement. Marking slots, adding a rejection and clearing either are logical writes under D23. Use one ordered publication, including for a repeated rejected command that shares a diagnostic leaf. D10 deduplication affects reporting, never the prescribed write. On a known accessible receiver where this rule decides every outcome, even a pending K already guarantees a write. With `before = a` captured just before assignment, `[before].includes(a)` is false immediately, independently of the diagnostic and payload. Contrast `delete a[K]` on clean empty input.

**[D31 signed methods](array-method-additions.md#signed-points-and-scalar-observations).** Apply the same receiver rule to `setAt!` after signed point selection. Negative method indexes count from the end. Bracket assignment still requires a canonical key. A definite bounds miss or required control failure also fails the direct method result. Only the path command has the D20 acknowledgment. `deleteAt!` keeps ordinary deletion semantics on the selected position. `hasOwnAt` sees the effective D30 mark as present until cleared.

### Paths and authority

Apply the same bound wherever an ordinary managed path would otherwise create an out-of-range Array placement, including a broken prefix, publication of its failure and a contained command through an entry. On `a = []`, `a[5].x = 1` records the reached failure on a, creates no slot and never accesses x. With `a.length = 6` first, a broken prefix at the in-range hole still installs its ordinary local status. Exact repair restores that hole. Entering a reference by itself issues no write. A final deletion beyond the end remains a no-op.

Preserve failures before reaching the Array, failed intermediate selection, explicit broader scopes, authority denial, repair preflight and failed dispatch at their existing boundaries. A method requiring an absent receiver cannot run. The default bounds rule grants no ability to bypass a blocked ancestor. A known final overwrite needs no read of the former payload. Mutating through a child still needs a successful selected path. Internal assembly, append and insertion establish their own extents before publishing their new slots.

## Rejected writes

Keep the diagnostic on the **captured Array version**. It describes an operation with no destination. Use the existing version's Error evidence and composable D10 cause references. It has no index, missing-width allowance, structural gap, window, loss role, path flag or stored payload. No permanent rejected-index map or edit history is needed.

- `isPoisoned(a)` is false from this fact alone. Whole `hasError` and `getErrors` include it, also through a record or an indexed child holding this version. A selected point, including the rejected address, has its ordinary value and Error status. Presence, `length`, capacity, positional edits, search misses, intrinsic text, comparator demand and Complete admission ignore it. Actual pre-existing failures keep their own effects.
- Full native export, including host argument preparation, still collects the captured Errors and prevents the call. A clean point or independently selected clean Array can cross. Do not bypass the [native boundary](data-limitations.md#observation-and-effects). An intrinsic consuming just indexed data must not accidentally request a whole export.
- Retain the diagnostic on receiver successors, receiver-returning results, ordinary captures, handoffs and explicit mode changes that keep the Array. It stays there through append, sort, reverse, fill, deletion, a successful retry and even `batch = a.splice!(0)`. The batch takes only the removed data and selected structural evidence. A fresh data projection such as `slice()`, `concat`, `flat`, `with` or a copying permutation does not inherit rejected operations on the source container. Retained nested Arrays keep their own evidence. A loop that stores a delivered Error stores ordinary payload.
- `repair(a)` clears the rejections on that version. A directional trim to zero keeps them. A successful static `length = 0` resets them even when already empty. Whole replacement uses only the replacement's state. Other owners and snapshots retain their evidence. A point repair cannot acknowledge an operation that had no point.

### Iteration

Project the diagnostic **at the end of the logical loop**. It follows later appends and never moves to the front on reversal. Combine the distinct causes into one Error at that boundary. Apply ordinary credit, ordinal delivery, ordered effects and early exit. A break before the report leaves the source unchanged.

- In Scatter, for traversal only, include n among the distinct reporting gaps when a rejection survives. Combine with an existing report starting at n. A standalone report has `firstGap = n`, `span = 0` and `maxMissing = 0`. Combining leaves the existing structural allowance and span unchanged. The count is `n + |G ∪ {n}|` with a rejection, where G contains ordinary first gaps. Never persist that extra gap or pass it to selection, search, translation or D3.
- In Stream and Complete with no window, include one terminal Error after n positions, so `loopLength()` is `n + 1`. With a window, include the causes in the existing terminal loop Error, keeping `f + 1`. An independent Complete refusal still runs no body and owes only structural causes. Derive counts before admission and early exit. Actual loop copies check D12.
- A known report can bind before its payload. A possible report can delay exhaustion, count, last or reverse metadata and other answers that depend on its presence. It cannot shift the forward position of an earlier indexed item. The report alone never gates an indexed read or write.

**Terminal grouping control.** Let `u = [0].asStream().slice(0,badG).asScatter()` and `a = [7].concat(u)`. The indexed length is 1 and G first reports at 1. Reject `a[100] = 9` with R, capture old, then append T.

| Version | Logical loop | After shallow repair on that version |
| --- | --- | --- |
| old | `7, compound(G,R)` | `[7,G]` |
| after append | `7,G,T,R` | `[7,G,T]` |

Run this again using the same diagnostic leaf for both duties in the oracle. Count the deliveries by position even when the diagnostic deduplicates. A full drain before repair transfers G with the batch and leaves R alone on the emptied receiver. A real Stream conversion of old ends in one compound report. Complete refusal owes G alone. Whole native export of old owes both.

## Failed final key

A failed key on a nonempty Array could have replaced **each** existing position, including a hole. Commit one recovered layout. Put a recoverable write Error over each such position with shared cause E and its own retained occupant, presence, role, status and version. Preserve the original authority for pending delivery. A full sparse Array needs one covered span over the existing storage. There is no alternate target choice to carry through later edits, no hypothetical growth, and no search over combinations of failed keys.

```js
a = ["A", badF]
a[badE] = 9
old = a
a[0] = "X"
a.push!("T")
repair(a)                 // ["X", badF, "T"]
```

Before repair the first value is X and the last is T. The middle owes E and independent F. `old` still owes E at 0 and E and F at 1. A second failed key adds its own cause on its then-current slots. Merge compatible evidence without losing uses. Replacing one destination clears the previous failed writes there. Replacing every destination removes all their effects without an explicit repair. Do not leave a second diagnostic on the Array for the same failed key.

### Positions and consumers

1. The effective position is an accounted-for write Error, including over a hole. The saved presence is its repair baseline. A mere flag on a **definite** hole still follows the ordinary sparse rule. Never skip a possible write by treating its saved hole as a definite hole. A present Error creates no new managed child edge. Preserve access to the underlying version for D9 and repair. An independently surviving loss marker still blocks Complete admission for its own structural causes.
2. A point owes the failed write and the old obligations at that point under D9. On a marked position `isPoisoned(a[i])` is true. This alone leaves `isPoisoned(a)` false. A known failure proves `hasError` without a payload wait. Exact answers still need all selected independent causes, including an older pending member that can survive. A point outside n is clean `undefined` absent another blocker. No read of the failed right-hand value is needed. Search follows D19 on these effective positions. Only a surviving eligible match proves a hit.
3. A position-preserving transfer carries the marked position with its baseline, including a slice, splice removal, reverse, a retained span of a mode change or a copy from the pre-write source of `copyWithin!`. Both counted transfers, `sliceCount` and `copyWithinCount!`, use the same rule. Apply prescribed densification to the baseline too. A sparse transfer preserves a saved hole. Truncation clips uses, explicit growth adds clean holes, and deletion clears a selected write and its occupant. No regrowth resurrects a clipped use. A scalar extraction or storage of the exposed Error cannot carry authority to restore the old source slot.
4. A consumer that needs the damaged value follows its **own** established failure rule at that operation. It cannot invoke a comparator or another host action through a failed dependency. A transfer of an Error slot is different from consuming its root for discovery. `flat(0)` transfers effective present slots, with present `undefined` as the dense baseline of an affected hole. At positive depth a required failed discovery uses D11 in the destination mode. Keep its new role and all required D9 causes. A fresh marker, combined failure or scalar result is not a transferable write baseline. A later repair never replays an expansion or an effect.
5. On `a = [[], 1]` a **live** successful `a[K] = 9` gives `a.flat(1).slice(1)` equal to `[1]` at 0 and `[]` at 1. The selector matters even though every slot was present. After a failed key, Scatter instead sees two failed discoveries and the slice keeps the second marker. Repairing a restores `[[], 1]`. It cannot repair that derived marker. Reissue the operation on the repaired source. Include a variant appending 2 to the slice before sorting. The successful branches require different comparator work. No alternative may run speculatively.

**Sparse control.** Start with a hole at 0 and B at 1. Fail the key with E. Both positions expose E. A sparse `slice(0,1)` followed by repair restores a hole, so `indexOf(undefined)` is −1. A dense `toReversed()` followed by repair gives `[B,undefined]` with an own slot at 1. A successful clear of slot 0 removes only its mark. The earlier capture still owes E there.

### Existing windows and live bounds

Use the same assignment rule in each live outcome. Keep the key, eligibility, payload use, effects and diagnostic on the same issued edit. If a live length can still place i either inside or outside, defer only the observations that need that distinction. Never resolve a live decision as a failed window. A later resize cannot change the old bounds check.

For an already settled Stream or Complete window, let `N = f + b` and `H = N + m`, using the ordinary unbounded convention. Restrict targets to legal addresses independently. A width failure is not an input to revalidate.

- `i < N` is a guaranteed overwrite. Apply D15 at the front coordinate. `i ≥ H` is a guaranteed rejection. Keep the window exactly as it was.
- For `N ≤ i < H` use the existing single-cell conditional overwrite, as for `fill!(v, i, i + 1)`. Use the pre-edit occupants where the position exists, no write where absent, the same E11 boundary and D9 member collection, and D23 for a possible write. The old width failure already accounts for the undecidable bound. There is no evidence of a definite rejection and no new bounds leaf. Do not force a split, guarantee the payload, raise the least length or change the maximum. A settled window supplies no event to wait for.
- For a failed key, mark each reachable established slot with the recoverable write Error. Keep the established ends. Add the cause as a member wherever it can affect existing window positions, never as a new width cause. A surviving window can hold this use even with zero established cells. If no position can be reached, use the empty rejection rule. D1 and D12 continue to distinguish logical widths from directly addressable positions. Resolve candidate reach at both ends under the existing window rules.
- Loss of a recoverable position by absorption or consumption uses the ordinary D9 and D27 rules. A position transferred intact keeps its baseline in any mode. A rejection recorded on the receiver remains separate from the window, even if traversal combines their causes.

### Repair

On the reached version clear its own repairable status, the surviving failed-index overlays and the receiver's rejected writes in the same ordered publication. Reveal the **current** underlying positions. A retained ordinary slot flag, hidden Error, structural marker or child remains as it was. Do not walk children or roll back edits. Whole-Array repair owns the failed-key overlays. Exact slot repair keeps its ordinary own-status scope. Replacing or deleting a slot can instead discard its covered use. Repair-and-call starts from the resulting version.

Apply D3 to the independent [Scatter groups](array-scatter.md#repair-and-capacity) or [window](array-uncertainty-window.md#5-ways-out-of-the-window) on that recovered input. Remove rejection evidence before combining reports, including when structural and rejection uses share a leaf. Only structural evidence may materialize. No space is needed to clear a rejected write or an overlay, even at M. An independent member already consumed by a structural failure stays with that failure. Preserve the failed-sort baseline, capacity rules and exact cause lifetimes. Immediate repeat without another effect writes nothing.

## Implementation and acceptance

Use the existing Edit and four questions. The issued edit owns the predecessor bounds test and prescribed effects. Keep failed writes with versioned indexed spans and share their old placement references. The version owns a composable rejection cause reference only when required. A healthy Array needs no extra container. Reuse Shape's presence proofs, Range and Members for selected slots, ErrorBound and existing deep Error summaries for whole membership, and the cursor's terminal projection for delivery. Keep rejection causes separate until the consuming query. Neither the private D26 gap set nor path validity needs a new kind of obstruction.

For a span that carries a mark, keep the underlying indexed source and the applicable causes together. Restrict or move them with the same edit cut. A covering write drops only the replaced references. A repair can project the saved positions directly on the selected spans. Require a summary proving whether any marks survive so that write detection needs no scan of the Array. Verify a huge sparse input and a long sequence of repeated repairs with one outstanding older snapshot. The receiver rejection needs only its presence and shared diagnostic dependencies. It never enters the placement index.

### Required progress

```js
a = ["A", "B"]
a[K] = 9
old = a
a[0] = 7
a.push!("T")
```

| K | Indexed values after the edits | Full loop in logical order | Whole Errors |
| --- | --- | --- | --- |
| 0 | `[7,"B","T"]` | `7,"B","T"` | none |
| 1 | `[7,9,"T"]` | `7,9,"T"` | none |
| 100 | `[7,"B","T"]` | `7,"B","T",R` | bounds R |
| rejection E | `[7,E,"T"]` | `7,E,"T"` | E |

Before K settles, require `old.length === 2`, `old[100] === undefined`, the push count 3, `a[0] === 7`, `a.at(-1) === "T"` and `a[100] === undefined`. Check a clean `a.slice(0,1)` through native export. Let that export release K. Whole `hasError`, exact collection, `loopLength()` and the second value can differ. A known earlier independent Error may prove `hasError` sooner. Overwrite both original slots while K is held. All indexed data is now fixed, but a possible bounds rejection still matters for whole queries and the loop. A subsequent repair can clear that use without waiting on an unused payload. Preserve outstanding observations of old.

**Independent causes.** Replace B by a pending old value and 9 by a pending payload. After the overwrite of 0, K = 1 discards the old value on the current receiver. K = 0 or 100 cannot require the payload on that receiver. Rejection E also discards the payload, proves `hasError` true immediately and still needs the old value for exact collection. Check opposite settlement orders and a permanently held discarded input. As a control let the old value already be Error F and the payload Error V. With K held, every outcome leaves F or V, so the Boolean is true before the exact set is known.

On `[]` with K held every destination fails. `hasError` is true, length is 0, `loopLength()` is 1 and one report is guaranteed. Its payload can wait for the cause. Compare a held key on one slot. Separately use `a = [0].concat([1].slice(0,P))` in Scatter, then `a[1] = 9`. P = 0 leaves one slot and a terminal rejection. P = 1 leaves two slots. A failed P leaves a second position whose marking the assignment replaces. `a.loopLength()` is 2 at issuance. `a.length`, `a[1]` and `hasError(a)` can still differ. An unconstrained static resize instead admits more than these lengths.

### Verification by phase

- **Phase 0 and L0.** Replace the old growth expectations in the catalogue. Use an ordinary sparse JavaScript Array with an explicit bounds check, per-position saved occupants and an independent list of rejected attempts. Keep snapshots. Evaluate all-ready operations forwards. Enumerate small lengths through a reduced M (use M ≥ 2 when testing failed keys), holes, present `undefined`, shared causes, multiple failed keys, old pending members, repeated corrections and each temporal order. Use valid in-bounds JavaScript as the reference for ordinary edits. Test numeric and canonical string keys at 0, n − 1, n, M − 1 and invalid M, static and computed `length`, and held, invalid and rejected keys and values. Check result, effect, identity and timing separately. Never derive a settled failure by enumerating target histories.
- **Gate A.** In the existing edit/publication and recovery groups run the held-key program above and the empty rejection with a shared ordinary terminal cause. Verify real kernel handoff, release by the healthy projection, refusal of full native export before repair, independent publication and old-version retention. No new spike group.
- **Phases 4 and 5.** Test `copyWithin!` overlap, reverse, pop, deletion, truncation and regrowth, positive and zero-depth `flat`, a nested child, a failed sort and explicit mode changes. Pair a terminal D26 cause with a distinct or identical rejection. Append, reverse, take `slice()`, drain, repair and check both owners. Verify a structural Error remains after clearing only a rejected attempt. Compare a window with guaranteed, conditional and impossible addresses. Check Complete admission, Stream terminal aggregation, early exit, sparse M, M − 1, real overflow by insertion and operation-local `InvalidArrayLength`. Inject a whole gate, stale overlay, lost rejection, premature host call and spurious inserted slot.
- **Work and lifetime.** At N and 2N on a fixed small graph measure held keys later superseded, repeated marks, repeated bounds failures, old versions and repeated repairs. Count source visits, wakeups, retained causes and pending payload uses separately. Aggregate causes with sharing and release obsolete uses at last access. No extra table per numerical address, repeated copying of accumulated causes, scan of a large hole run, per-covered-cell subscription, traversal of spent history or replay of an old command. Exercise retirement and re-entry, including an unformatted diagnostic and a never-settling discarded payload.
- **Integration.** Cover default and broader scopes, broken prefixes and mutable entry, aliases and parent edges, capture versus visible lookup, shared input settlement, deep queries, calling native code and repair-and-call. Migrate the contracts and fixtures listed in [Prompt 1](array-rewrite-plan-claude.md#11-goal-prompts) with the corresponding cutover. An incumbent test demonstrating growth records the old behavior only.
