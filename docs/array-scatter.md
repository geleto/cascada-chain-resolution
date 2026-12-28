# Scatter recovery for all logical Arrays

**D26, revised 18 December 2026.** [Plan v121](array-rewrite-plan-claude.md#protected-ends) and [D33](array-iteration-views.md) use these rules for **every** Array, including the pilot. A Scatter loop in these examples means the default `ordered` traversal. A Complete loop means `complete` and shares [Scatter scheduling after admission](array-iteration-views.md#scheduling-after-admission). The [ordered projection](#one-ordered-projection) serves traversal and repair. Synthesized ordered reports bind [by ordinal](#ordinal-delivery) and can supply [one source position](#report-metadata). Exact fragments stay private. The **v97 aggregate** below is the superseded selection rule at `acd4855`. v98 introduced exact selection. Its single report at the last gap is superseded by [reports at first gaps](#reporting-at-the-first-surviving-gap). The incumbent kernel does not implement these changes.

**Scope.** D26 describes structural gaps. [D30, indexed assignment](array-scatter-assignment.md) preserves length. A failed key replaces possible destinations with Error cells. A definite miss or a failed replacement index that could miss also records a rejection on the receiving version. The loop can report it at the end. Only the [traversal projection](array-scatter-assignment.md#iteration) combines that evidence with an ordinary terminal group. All gap formulas and invariants below use ordinary D26 inputs unless explicitly extended for traversal. [D31](array-method-additions.md) uses these same gap operations for counted extraction, directional resize and the full backward search.

**Typed controls (D32).** Apply [relevance and veto](array-typed-thenables.md#decision-order) before the ordinary failure rows below. A skipped Array mutation records one [D30 rejection](array-scatter-assignment.md#rejected-writes). It changes identity without editing data, moving gaps or adding structural evidence. A skipped pure call has no result Array. A [mixed direct failure](array-typed-thenables.md#skippability-of-a-result) is ordinary on reuse even though the first mutation was skipped. Neither a synthesized report nor its deduplicated causes grants permission. A stored typed payload keeps its Error even where [type exclusion](array-typed-thenables.md#search-by-type) proves a comparison irrelevant. An ordinary failed Number rules out a String just as a skippable one does. This never excludes an occupied gap on the basis of payload type.

**Correctness guarantee.** For each unplaced contribution, preserve exactly the gaps where it can interrupt the recovered order. An extraction, including one with zero indexed cells, inherits that contribution if and only if its cuts enclose at least one such gap. Keep only the enclosed possibilities, rebased to the result. A successful splice leaves exactly the complementary gaps on the receiver before contraction. Every reported unplaced cause needs a witness in the selection. Carry the surviving fragments into the next edit and apply its own removal and recovery rules.

**Determinism.** The issued operations and their outcomes determine those gaps. Ready inputs, synchronous delivery and either settlement order give the same membership, subject to the existing [D12 commitment rule](array-rewrite-plan-claude.md#52-nodes). Storage splits, collapse, cached projections, query order and physical sharing cannot change it. v97 also gives deterministic answers. Its aggregate can include a cause at a gap that cause cannot reach.

**Recovery is observable.** A spurious interruption can make `repair` insert an Error into a clean selection. A lost interruption can make a partial correction look complete. Check [sequential equivalence through recovery](#sequential-equivalence-through-recovery) across failures, corrections and subsequent edits.

Use [one private range container](#one-storage-design) for unplaced evidence. Derive [reports by first gap](#reporting-at-the-first-surviving-gap), the first occupied gap and a single shallow repair. Exact membership can require a wait. A sorting write deliberately resets possible locations. A clean selection makes no claim about values in a hypothetical successful execution.

## Why splits are necessary

Programs use the plan’s Array notation and distinct failure causes E, F and G unless stated otherwise. `badE` is a failed required input with cause E. Bare Arrays start `ordered`. Use independent captures for mutating controls.

For a singleton fixture, start with `u = ["seed"]`, issue `u.splice!(badE,0,P)`, then `u.pop!()`. The omitted item consumes no P. Removing the sole cell returns "seed" and leaves E at gap 0. Construct v similarly with F. These fixtures have no indexed position and exactly one interruption each.

### An insertion creates a clean interior

```text
a = ["A", "B"]
a.splice!(badE, 0, "lost")
a.splice!(1, 0, "X")
front = a.slice(1, 2)
rear  = a.slice(-2, -1)
```

The indexed cells are `["A","X","B"]`. The first insertion was omitted. Its E can initially be at gaps 0, 1 and 2. The successful front insertion goes before the old gap at 1.

```text
gap           0       1       2       3
cell              A       X       B
possible E    •               •       •
```

Both slices read X at index 0. Both carry E under v97. With exact ranges the front slice selects gap 1 alone, so it exports `["X"]` and a Complete loop can run its body. The rear slice selects gap 2 and refuses with E. On a separate run change the second start to −1. That puts X after the tied gap and exchanges the two answers.

**Why endpoints cannot decide this.** Start a second Array at `["A","X","B"]` and fail the same insertion with the same E **after** X is present. Both histories have the same indexed cells, extreme gaps 0 and 3 and one cause. In the second history E can occupy gap 1. Its front slice must report E. In the first history E cannot occupy gap 1. Its front slice must be healthy. Even one enclosing interval per cause loses the distinction. This is visible with every input ready.

On the original a, issue `a.splice!(badF,0,"lost too")`. F covers every current gap. **Fresh** front and rear selections now owe F alone and E plus F respectively. Earlier captures are unchanged. The two failed mutators keep their own direct failures.

On fresh copies compare `a.splice!(1,1)` and `a.splice!(-2,1)` before adding F. The removed Arrays have the front and rear answers above. Both receivers have indexed `["A","B"]`. The front cut takes no occupied gap and contracts {0,2,3} to {0,1,2}. The rear cut takes gap 2, leaving {0,3} to contract to {0,2}. A subsequent `slice(1,2)` owes E only on the first receiver. Both whole receivers still count E once.

### An independent tail excludes an earlier failure

```text
a = ["A", "B"]
a.splice!(K, 0, "X")        // K held
a.push!("T")
a.splice!(badF, 0, "Y")
tail = a.slice(-1)
```

T is last in every outcome. If K fails with E, every possible E is at or before the gap preceding T. The rear cut selects only the gap after T. F can occur there. v97 retains both possible causes because F defeats protection of the aggregate. Exact selection owes F alone. A later rejection of K cannot add E to this answer. The whole Array still owes E on rejection and `a.slice(-2)` can select both causes.

`hasError(tail)` is true and Complete can rule out every body immediately under both rules. Under the current reporting contract exact selection also lets `getErrors(tail)`, a full `includes("absent")` miss, export and exact refusal finish with F while K is held. The caller can use any of those completed answers to release K.

## Where progress changes

Separate **certainty of failure** from **completion of its causes**. For wait analysis, assume a future streamable compound can be delivered as soon as at least one Error is certain, even if the children are still unknown. In the tail example either rule would allow that delivery immediately. Exact selection determines which causes belong and releases the tail’s dependence on K. The current rewrite still completes the causes owed by a reported Error.

### A clean outcome is still possible

```text
a = ["A", "B"]
a.splice!(badE, 0, "lost")
a.splice!(K, 0, "X")        // K held
a.fill!(0)
s = a.slice(1, 2)
```

The fill makes the indexed result `[0]` in every outcome. v97 always retains E because at most one position is protected at the front. `hasError(s)` is true now and Complete can rule out every body now. With exact gaps, K = 1 leaves gap 1 clean. K = 2 leaves E there. Rejection leaves E and the new failed insertion. The Boolean and Complete admission must wait. If the caller releases K only after that Boolean, it stalls. No Error can be delivered early while the clean outcome is possible. A point on the decided cell stays usable.

Capture `old = s`, issue `repair(s)` and test `[old].includes(s)`. Under v97 the combined diagnostic goes after the cell. Length 2 and identity separation are certain while its causes may still be pending. With exact gaps the repair successor can still commit immediately. Its length and identity comparison wait for 1 and true on the clean branch or 2 and false on the damaged branch. Apply [pending repair](array-rewrite-plan-claude.md#repair-of-a-pending-value), including the independent own-status write.

The same wait applies to every front `slice(i,i+1)` with `1 ≤ i < n` on n initial cells. A successful insertion at front cut i skips gap i. An insertion at front cut n still covers gap i with E. Filling every cell hides the indexed difference. This can leave n − 1 readers waiting on one input.

### Only selected members can delay exact reporting

Use u and v from the [singleton fixture](#why-splits-are-necessary) with E and F. Make a third such input g with G. Optional selection of G at 0 can change the first report’s payload while preserving its existence.

```js
a = u.concat(g.slice(0,K), ["X"], v)
left = a.slice(0,1)
right = a.slice(-1)
```

Left has E at gap 0 and may also have G there. Right has F at gap 1. Both `hasError` answers and both refusals to run a Complete body are certain. Left’s exact report, full miss, export and structural refusal need K. At 0 they owe E. At 1 they owe E and G. A rejected end J adds J to the selected G at 0. Right owes only F immediately. Excluding K from right cannot drop a live use on left.

The whole ordered sequence has two reports with X between them. Its count 3, the second diagnostic and both insertion positions on repair are already decided. With sufficient credit F can be delivered with the first diagnostic still pending. An earlier exit still suppresses later effects.

For a **member** control, use `a = [P]`, `a.splice!(0,badE)`, then `a.push!("X")` and expand v at the end. The front marker owes E and any failure of P. Complete refusal on the front selection owes E without P. The rear one-cell selection still owes only F. The whole prefix terminal needs P. Never attach a discarded insertion payload to its gap.

### Capacity can change downstream

From the first example take front and rear selections of X. Both contain one indexed cell. Only rear carries E. Concatenate each with a sparse Array of length M − 1. Both fit. Only rear has more than M ordered items. Repair with no space keeps E unplaced. A full loop copy would overflow. Repeat with M − 2 additional cells and verify the stored report and earlier captures. See [D12](array-rewrite-plan-claude.md#52-nodes).

## Scatter selection and movement

### One range per unplaced contribution, split as needed

On a Scatter version with n indexed positions there are n + 1 gaps, numbered 0 through n. The support of one structural contribution is a set of these integer gaps. Its logical records are closed ranges `[lo,hi]` with a shared contribution reference. Split, trim and coalesce adjacent or overlapping fragments of the **same occurrence**. An omitted insertion of three items has one support just like an omission of one item. A compound failure does not produce one spatial record per child. Contributions can overlap, and two distinct contributions can share their diagnostic.

- **New evidence.** Apply [D17 and recovery](array-rewrite-plan-claude.md#order-of-evaluation) first. A failed start that loses the indexed placement of supplied items adds `[0,n]` on the recovered indexed receiver, even when deletion also left markers. Count surviving indexed positions after deletion recovery. Omitted payloads give no independent cause or wait. A failed count at an established start uses deletion recovery, including [a failure affecting only a gap](#when-only-a-gap-can-change). A pure deletion introduces no new occurrence. When only the order or transfer of an existing interruption can vary, [preserve the indexed insertion](#splice-on-zero-indexed-cells).

- **Directional resize (D31).** A failed effective growth adds one occurrence at the pre-edit terminal gap n. Apply [D17 before recovery](array-method-additions.md#failed-resize). A failed effective trim marks the existing candidates for loss. It leaves the old gaps and adds no occurrence.
- **Singletons.** `[g,g]` is a real interruption at one gap, occupying zero cells. A failed effective static length on an empty Array leaves one at 0. Splitting, clipping, contraction or combining empty parts can also leave a singleton. A set with no ranges is clean. A gap with no indexed cells can survive in a capture.
- **Indexed Errors.** Keep D11’s one indexed loss marker for a missing part or failed producer at an established boundary. Keep the D26 rules for nonempty static length failures, uncertain splice deletion, known-destination writes, flags, payloads and sparse deletion. An indexed marker already occupies one position. It can be overwritten or removed. Replacing it with a singleton would change indexing, capacity, overwrite, delivery and repair. These failures do not add a new kind of gap.

For `a[badE] = v` use [D30](array-scatter-assignment.md#failed-final-key), including on an empty receiver. A direct overwrite clears the covered destination. Replacing positions preserves independent interruptions and cannot acknowledge a rejected operation. Neither failure adds a gap.

### Cuts select cells and gaps separately

Use the [same issued cut](array-rewrite-plan-claude.md#shared-edit-description) on the **pre-edit** version. Think of the order `gap 0, cell 0, gap 1, …, cell n−1, gap n`. This is an oracle, never a request to allocate a token per position. Where a cut falls relative to its tied gap also determines which side an insertion takes.

1. Use the method’s ordinary conversions and defaults. Keep the two cuts i and j independently, including their original sides. Select indexed cells in `[i,j)` and select gaps separately, even when `i = j`. A full handoff keeps every gap.
2. The left cut includes gap i if it falls **before** the gap. The right cut includes gap j if it falls **after** the gap. All strictly interior gaps qualify. Equivalently query the closed interval `[i + afterLeft, j − beforeRight]` with each flag interpreted as 0 or 1. An interval with lower endpoint above its upper endpoint selects no gap. At equal coordinates only a cut from before to after encloses that one gap. Never move an earlier right cut forward to the left cut.
3. Intersect **each fragment** with that interval. Drop empty intersections and subtract i from each surviving endpoint. Keep each remaining fragment with its occurrence and local causes. Never clamp an excluded gap onto a new edge. A second selection starts from the trimmed version. A direct search just folds the matching evidence.

| Request | Position of the cut before clipping away the anchor |
| --- | --- |
| `slice` start or end | A converted front distance in `[0,n]` is before the gap. A rear start or end in `[−n,0)` is after the gap. Zero includes −0. Strictly before the front falls before gap 0. Strictly past the back falls after gap n. The rule includes infinities. Omitted or undefined start means before gap 0. Omitted or undefined end means after gap n. |
| `sliceCount` | Keep the slice start side even on an indexed-empty source. Advance by the [requested count](array-method-additions.md#counted-cuts-in-scatter), retaining the side on an exact fit. Strict overrun ends after gap n. Zero selects nothing. |
| Successful `splice!` and `toSpliced` | The left side is the insertion side for the original start. Advance the cut by the requested nonnegative count, retaining its side when the count fits, including equality. A finite request greater than the remaining indexed length, a delete-through-end omission or positive infinity ends after gap n. Omitting both arguments removes nothing. An explicit undefined count converts to zero. Use the slice start side at every length. At n = 0 a converted start ≤ 0 is before gap 0 and a positive start is after it. Only a before-to-after cut encloses it. A zero count never encloses a gap. |
| `includes` and `indexOf` on an otherwise unproved miss | Same gap selection as `slice(fromIndex)`. The right edge is unrestricted. |
| `lastIndexOf` on an otherwise unproved miss | Start before gap 0. For the converted inclusive index b, the last included gap is `min(n,b)` for b ≥ 0 and `n + b + 1` for b < 0. A negative endpoint here selects no gaps. Omission ends after gap n. Explicit undefined converts to zero. Thus `−n−1` includes just gap 0 even though no cell qualifies, and `−n−2` excludes it. |
| `lastOffsetOf` on an otherwise unproved miss | Use the entire `lastIndexOf` selection with start omitted. A winning match returns its rear distance. |

Keep [search completion](array-rewrite-plan-claude.md#protected-ends), including candidate eligibility, holes, known hits, numeric index and the first directional **indexed** obstruction. A guaranteed `includes` hit still wins. A selected unplaced contribution affects the miss and does not create a searchable cell or a new directional stop. Never consume a needle solely for a gap. If every possible start excludes all comparisons and evidence, skip both arguments and return false or −1. Apply the following argument rule before collecting evidence for a miss.

**Failed search start.** After establishing receiver access, ask whether a surviving gap makes `fromIndex` required for every healthy needle. A start excluding everything misses. A start including the gap can hit or fail but cannot give that healthy miss. If this proves the start necessary, a failed start F alone settles the scalar result. No comparison or gap collection is required. Release the needle even if already failed or indefinitely pending. A pending start can still select a valid comparison. Test necessity in each live outcome before joining answers. An unresolved gap can change which causes are owed.

On `a = ["A"].concat(u)` with E at gap 1, `a.includes(P,badF)` returns F immediately for P held or failed with G. Neither G nor E contributes. At start 1 return E without P, at 2 return false without P and at 0 compare A. Repeat with `indexOf` and with `lastIndexOf` using the opposite direction. On clean `["A"]` a mismatch can discharge the start, so `includes("Z",badF)` is false, `includes(P,badF)` waits if P could match and `includes(badG,badF)` owes both. Keep the existing candidate and failure rules wherever the unconditional proof does not apply.

**Capacity boundary.** The native limit M excludes indexed candidates at M. A gap there is still structural. On a full Scatter Array with E only at gap M, `at(M)` gives `undefined`, `includes(P,M)` gives E without P, `includes(P,M+1)` gives false, and `slice(M)` takes E alone. `splice!(M,1)` transfers E and preserves all M cells. Check this with reduced M and sparse storage. Keep the ordinary D12 test on each actual output.

**Discriminating cases.** Use the [E/F example](#only-selected-members-can-delay-exact-reporting) with K = 0. Make a fresh selection for each request. Compare only inherited causes. For a successful splice also check which gaps remain on the receiver.

| Selected causes | Requests on `["X"]` with E at 0 and F at 1 |
| --- | --- |
| E and F | `slice()`, `slice(0,2)`, `slice(-2)`, `splice!(0)`, `splice!(0,2)`, `lastIndexOf("Z")`, `lastIndexOf("Z",-1)` |
| E | `slice(0,1)`, `splice!(0,1)`, `splice!(-2,1)`, `lastIndexOf("Z",0)`, `lastIndexOf("Z",-2)`, `slice(0,-1)` |
| F | `slice(-1)`, `splice!(-1,1)`, `includes("Z",-1)`, `indexOf("Z",-1)`, `slice(1)`, `splice!(1,1)`, `includes("Z",1)` |
| Neither | `slice(-1,1)` selects X without a gap. `slice(1,1)`, `slice(2)`, `splice!(0,0)`, `splice!(2,1)`, `includes("Z",2)` and `lastIndexOf("Z",-3)` exclude both. The point `at(0)` reads X independently. |

**Mixed anchors are an observable choice.** On three cells `slice(1,-1)` includes gaps 1 and 2. `slice(-2,2)` takes the same middle cell with neither gap. In particular after a sorting write covering all gaps, the second request admits that cell if otherwise healthy. This follows even by taking `slice(0,2)` and then `slice(-1)`. Protecting every nonempty ranked selection would require an additional rule that survives repeated cuts. Decide the two cuts independently on the recovered order. A caller seeking a guarantee about the entire ranking checks the source. Do not flatten a sequence of selections to the final cell interval alone.

**Zero cells can enclose a gap.** On `a = ["A"].concat(u,["B"])`, `a.slice(1,-1)` selects only gap 1. Its indexed length is 0, the ordered and prefix loops each give E, Complete refuses and repair stores `[E]`. The two equal-side cuts `slice(1,1)` and `slice(-1,-1)` are healthy. On u itself, `slice()`, `slice(0)` and `slice(-1)` keep E. `slice(0,0)` and `slice(1)` exclude E. Unrestricted `includes`, `indexOf` and `lastIndexOf` give E even with a held needle. A forward start of 1 or backward start of −2 excludes it.

**Wait and progress.** Start with `a = ["header"]`, issue `a.splice!(K,0,"row")` and take `rows = a.slice(1)`. Every successful start leaves one selected healthy cell. Failure leaves no selected cell and an interruption at local gap 0. Require `rows.loopLength()` and the length of a repaired copy to give 1 now. The original indexed length, `hasError`, Complete admission and the repair write wait for K. On rejection the unmodified rows report E and repair stores `[E]`. A separate `slice(1,1)` is healthy now. Check both observations before allowing either independent answer to release K.

**Failed and pending controls.** A held control keeps its legal outcomes, including rejection. Apply D17 per duty to the indexed layout, the disposition of occupied gaps and the prescribed effects. A required splice-control failure fails its direct result. Never partition the input by a hypothetical successful removal. Use the existing deletion and insertion recovery maps when cells are affected. For a held expected control also consider a skip. For example, on an indexed-empty source with G at 0, `splice!(K | int,0,"X")` can order X before or after G. On filter failure return E, retain G exactly and add E only as a rejection. No X is placed. On clean `[]` the start is irrelevant and the insertion proceeds at once.

### Failed slice selection

Use one rule in **output coordinates** for `slice` and [`sliceCount`](array-method-additions.md#failed-counted-selection). Recover the greatest possible indexed extent. Give each position whose membership or origin can change a structural loss marker with the relevant failed controls and the D9 evidence of every source able to supply it. A maximum-length selection gives the extent only. Compute each occupied gap’s possible **rebased** locations separately.

- **Failed start, ordinary end.** Normalize the end to position e and its original side. Omitted, `undefined` or failed end uses e = n after gap n. The result has e cells. Output j in `[0,e)` can come from any source in `[j,e)`. Include g below e, and g = e exactly when the end cut is after that gap. Each included g maps to the closed interval `[0,g]`. A front start at g admits g at zero. Every start from 0 through g supplies the corresponding distance. For any source i in `[j,e)`, start `i−j` supplies i at j. A smaller source would require a negative normalized start.
- **Established start, failed end or count.** Retain the start’s side and position S. Use its through-end selection, with output j supplied only by `S+j`. Rebase selected gaps by S. Apply the [gap-only rule](#when-only-a-gap-can-change) where no indexed choice can change.
- **Failed start, positive count C.** Limit indexed extent to `min(n,C)`. Position j still has origins `[j,n)`. The gap images are `[0,min(g,C)]`, including a possible exact rear tie. Both failed controls use the through-end maximum. A known zero count ignores the start.

Project each local cause from its own enclosed gaps before coalescing images. Keep the occurrence intact, including when its images overlap. Apply D17 before aggregation. Use shared suffix diagnostics bounded by the applicable end. Computing every possible pair of source and output positions is unnecessary.

**Checks.** In the [one-cell example](#cuts-select-cells-and-gaps-separately) `slice(badG,1)` retains E and excludes F. `slice(-1,badG)` retains F and excludes E. Both also have indexed loss G. On `[badF,"B",badG].slice(badE)` position 0 owes E, F and G, position 1 owes E and G, and position 2 owes E and G. Hold the last input pending and require immediate failure certainty but exact diagnostics only after delivery. For `a = ["A"].concat(u)` with U only at gap 1, `a.slice(badE)` retains U at both gaps as one occurrence. Its `slice(0,1)` still owes E and U. Compare `a.sliceCount(badE,Infinity)` before and after that second cut, reversal, repair and view selection. Also run `u.sliceCount(badE,1).slice(-1,1)` on an indexed-empty u with U at 0. The indexed result stays empty and one report owes E and U. Using the clipped indexed extent of zero as the requested count would lose it.

### When only a gap can change

**D17, D26.** Compare the ordinary possible outputs before failure. If the control can change only the selection, removal or relative order of existing gap evidence, it is still required. On failure keep the possibly selected evidence on a slice, or retain the affected evidence on the receiver-shaped result of either splice. Include the failure as a structural cause of that evidence at the affected gap. Preserve the original occurrence and its other causes. Add no position, independent occurrence or group. Do all independently determined work, including insertion at an established indexed position, the splice length write and ordinary densification. `toSpliced` changes only its copy.

For raw slice bounds with no selectable cell the only possible selection is one gap or none. For a count with no deletable cell the only possible removal is the tied terminal gap. At zero indexed length apply [both controls together](#splice-on-zero-indexed-cells). If no occupied gap can change, ignore that control, including its failure and conversion. Keep the usual indexed recovery when the control can affect cells. If both slice bounds fail, charge each required cause once at collection. On u, `slice(badF,badG)` keeps E with F and G at 0 on the same occurrence. `slice(badF,0)` and `slice(1,badG)` exclude gap 0 for every valid choice and give healthy `[]`. A depth that cannot affect an indexed contribution or another duty is [irrelevant](#flattening-and-depth).

| On fresh `a = ["A"].concat(u)` with E at 1 | While K is held | Decided outcomes |
| --- | --- | --- |
| `s = a.slice(1,K)` | `s.length` is 0. Its `hasError` and report count wait. | K = 1 excludes E, 2 keeps E. Failure F gives one report with E and F at `loop.source.errorPosition = 0`. Complete refuses with both. Repair stores one compound. |
| `r = a.splice!(1,K)` | A and the receiver length 1 are ready. Both owners’ evidence waits. Even the removed length waits for direct success. | K = 0 returns clean `[]` and leaves E. K = 1 returns zero cells carrying E and clears the receiver. Failure F gives direct F and leaves A with E and F at 1. The earlier capture owes E alone. |
| `a.splice!(1,K,"T")` or `a.toSpliced(1,K,"T")` | The receiver-shaped result has A,T at length 2 now. | On failure F the insertion moves the retained evidence to gap 2. The mutator reports F directly. The copy keeps the original source unchanged. |
| `u.includes(P,K)` with P held | The start matters. The needle never does. | K = 0 gives E, 1 gives false and a failed required start gives its own failure. Repeat with `indexOf` and the backward cuts for `lastIndexOf`. On a, a start of 0 can also require comparing A. |
| `a.splice!(2,K)` or `["A"].splice!(1,K)` | Clean removed `[]` now. The length write still publishes. | No count takes a cell or occupied gap. On a the old E survives even if K fails. |

**Local evidence.** For E over {0,1} on `["A"]` issue `a.splice!(1,badF)`. Only gap 1 could leave. Whole reporting and repair owe E and F in the original single group at 0. `slice(0,1)` owes E alone and `slice(1)` owes both. From the same failed baseline, `splice!(1,1)` transfers E and F and leaves E alone. Compare `["A"].concat(u)` with E only at 1. After `splice!(0,badF)`, F belongs to the indexed deletion marker and `slice(1)` owes E alone. After `splice!(1,badF)`, the same slice owes E and F. Move this evidence with its affected tokens through later maps. Union the selected structural references within each occurrence before reporting, separately from indexed member evidence. If several occurrences share the affected gap, each keeps its own affected use. A shared leaf still deduplicates within each collection. A later clip or repair must release only the spent uses.

### Apply each edit once

Apply the maps to each contribution of each structural source occurrence. The indexed implementation retains its ordinary density, hole, placement, status and value rules. For an interruption tied at i, “before” means the new cells precede it.

[Failed writes](array-scatter-assignment.md#positions-and-consumers) transfer with their indexed positions. A pop can remove the last such use. Contraction preserves an ordinary interruption. A [bounds rejection](array-scatter-assignment.md#rejected-writes) stays on the receiver even through a full drain. Neither the removed result nor a fresh selection takes that operation record.

| Operation | Exact map or disposition |
| --- | --- |
| Contract cells `[i,j)` | Among surviving gaps, those below i stay. All gaps in `[i,j]` meet at i. Higher gaps move by `i − j`. Shifts, pops and both D31 trims even through zero contract all gaps. A successful splice contracts only the complement below. Scalar results see just their cells. |
| Insert k cells at i | Move g by k for `g ≥ i` for insertion before the tied gap or `g > i` for insertion after it. Leave the skipped gaps uncovered by the old contribution. `unshift!` inserts before. `push!`, open appends, explicit length growth and both D31 growth methods insert after, counting new holes. A D11 marker contributes one indexed cell. |
| Successful static `length = m` | Restrict every old support to `g < m`, even for m = n. Clip each local cause with its own gaps. No rebasing or contraction. See [explicit length writes](#explicit-length-writes). |
| Successful `splice!` and `toSpliced` | Use one pre-edit cut. For each support S and enclosed interval Q, the removed Array takes `S ∩ Q`, rebased by −i. The receiver-shaped result keeps `S ∖ Q`, contracts `[i,j]` and inserts at the original start’s side. Apply this to the dense copy even though it returns no removed Array. An absent support contributes nothing. Keep an occurrence once within each output that still has any of its tokens. |
| [Deletion compression](array-rewrite-plan-claude.md#scatter-deletion-recovery) of `[i,j)` | First insert the k established items on the original side (k = 0 if none). For the displaced run `[a,b) = [i+k,j+k)` keep gaps through a, move b to a + 1 and map each strictly interior gap to **both** a and a + 1. Translate later gaps by `1 − (b − a)`. If recovery instead marks the candidates individually, their old cuts stay. Add the independent omitted-insertion range if owed. |
| In-place index, sparse `delete`, `setAt!`, `deleteAt!`, `with`, `fill!`, `copyWithin!` and their counted overwrites | Preserve receiver gaps, including over a copied or overwritten span. Indexed writes never extend the Array. A retained child keeps its own version. Three spans in `copyWithin!` still use the receiver’s interruptions once. |
| `reverse!`, `toReversed` | Reflect each `[l,r]` to `[n − r,n − l]`. Preserve sparse reversal and densify holes to present `undefined` in the copy. |
| `sort!`, `toSorted` | A prescribed indexed sorting write gives **each** surviving contribution support `[0,n]`, even if values stay tied. Fold every surviving local cause into its owning occurrences over the full image before dropping obsolete cuts. Sparse `sort!` with no present slots writes nothing, including when holes have flags. Dense `toSorted` writes the densified positions when n > 0. Keep comparator demand, action counts and the original failed-sort baseline. |
| `concat` and ordered expansion | Offset every expanded occurrence by the preceding indexed output width, regardless of its view. Merge contributions at a seam without dropping either one. Empty parts can contribute. `a.concat(a)` expands twice. A stored Array stays a child. |
| `flat` | For each outer gap g use the output count after the first g positions. Holes contribute zero. Expanding `[A,[X,Y],B]` maps full outer support to `[0,1]` and `[3,4]`. The inner gap between X and Y belongs to the child if covered there. Offset actual child expansions independently. At depth zero keep child structure nested. For a failed depth use the [actual Scatter skeleton](#flattening-and-depth). Project each outer gap by the count emitted before it, including surviving loss markers. No hypothetical child promotion or new inspection. Preserve cycle, depth and entry bounds. |
| Reset and handoff | The static cut at 0 clears the set even on an indexed-empty source. Directional trims keep contracted evidence even at zero. Whole replacement takes only the replacement’s state. A capture, ordinary handoff or nested move retains the issued support even on zero cells. Each receiver-shaped copy uses its own row. |

### Explicit length writes

A successful static `a.length = m` declares the prefix to keep. Use the gap selection of `slice(0,m)` on the old version. Keep the first `min(n,m)` indexed positions, then grow with clean holes if necessary. At m > n all old gaps survive, including n before the new holes. At m = n the old terminal gap disappears. At m = 0 no gap survives. A split support keeps only fragments below m. Drop excluded local evidence and selection dependencies at last use. A positive m preserves [D30 rejections](array-scatter-assignment.md#rejected-writes). Zero resets them too. Preserve the prescribed write even at equal length, the direct outcome of every earlier operation, required publication duties and older captures.

This cut belongs only to a **successful explicit assignment**. Never infer it from the final length of another edit or from an internal length write. A failed static length keeps the existing failure recovery. A directional growth, including a no-op, preserves all gaps. A directional trim contracts them. A splice uses its own two cuts. For a held m evaluate the successful cuts and relevant failure separately.

- On `["A","B"]` issue `growTo!(K)` then `length = 1`. The current owner is healthy `["A"]` even with K held. A failed growth adds E at 2 only on the earlier version. The direct failure and a capture before truncation still owe E. Repeat with `trimTo!(1)`, where that failure survives at 1.
- On `["A"].concat(u)`, `length = 1` removes E, `length = 2` keeps E at 1 before a new hole, and `growTo!(1)` or `splice!()` keeps E at 1. On `["A"]` with E over {0,1} and F local to 1, `length = 1` leaves E alone at 0. Regrowth cannot revive F.
- On `[0].slice(0,K).concat(u)` set `length = 1` and overwrite 0 with X. The point is ready. K = 0 leaves E,X. K = 1 or failed K leaves X alone. Report count, whole health and admission depend on K. Compare [growth with no cut](#scheduling-with-held-inputs).

### Partition before contraction

When a splice succeeds, each old gap goes to exactly one side. Decide this before moving either edge. A split occurrence can survive on both sides, each with only its own surviving evidence. Preserve an older capture unchanged. Read both outputs in either order and drop either one before the other settles. The receiver uses the same complement when the caller discards the removed result. Scalar removals have no structural selection to transfer.

| Original order or support | Operation | Removed Array in loop order | Receiver in loop order |
| --- | --- | --- | --- |
| E,A,B | `splice!(0,1)` | E,A | B |
| A,E,B | `splice!(0,1)` | A | E,B |
| A,E,B | `splice!(1,1)` | E,B | A |
| A,B,E | `splice!(0,2)` | A,B | E |
| A,B,E | `splice!(0)` or `splice!(0,Infinity)` | A,B,E | Empty and healthy |
| E alone | `splice!(0)`, `splice!(-1,1)` or `splice!(0,1)` | E | Empty and healthy |
| E alone | `splice!()`, `splice!(K,undefined)`, `splice!(1)` or `splice!(Infinity,1)` | Empty and healthy | E |
| A,B with E over {0,1,2} | `splice!(0,1)` | E,A from gap 0 | E,B from gaps 1 and 2 |

For the first row, `batch.concat(receiver)` gives E,A,B with one report. Keeping E on both would produce E,A,E,B. In the last row both copies have a real witness and the two expansions do give E,A,E,B. A through-end drain from before gap 0 leaves the queue clean. Drain again immediately and after appending another batch. The old cause belongs only to the first batch and earlier captures. Taking exactly n cells from the front can leave gap n behind. A rear start of −n on a nonempty source can leave gap 0 behind.

### Splice on zero indexed cells

Use the same converted start as `sliceCount`. Negative distances clip before the front, zero (including −0) is before gap 0, and any positive integer or positive infinity is past it. Both splice forms establish indexed start 0 and delete zero cells. With no occupied gap, neither control is needed, even with supplied items. A D30 rejection alone leaves this shortcut intact. Its traversal report follows the new end. On u containing E at 0 the following are the complete ordinary choices for k inserted items.

| Start side | Count | Removed gaps | Receiver or dense copy |
| --- | --- | --- | --- |
| Before | Positive or through end | E at 0 | Items alone |
| Before | Zero | None | Items then E at k |
| After | Any | None | E at 0 then items |

With neither argument supplied take nothing. Explicit undefined count is zero. On success `splice!(1,1)` agrees with `sliceCount(1,1)` and takes nothing. `splice!(Infinity,0,"X")` orders E,X like `push!`, while `splice!(0,0,"X")` orders X,E like `unshift!`. Check `toSpliced` on a fresh source and the held prefix `[0].slice(0,J).concat(u)` followed by `splice!(Infinity,1)`. The batch stays clean for every J and E stays on the receiver.

Apply D17 to **each duty** in the table. With an effective ordinary control failure and no D32 veto, fail the direct mutator result and keep the established indexed edit. For the receiver-shaped result keep E at the union of its possible **retained** locations. Charge each failed control only at locations whose membership it can change with the other input fixed to some legal choice. Preserve E once. This is a projection of the original occurrence. No removed result escapes on direct failure. The copy has the same recovery and leaves its source alone.

- `u.splice!(K,0,"X")` gives indexed X and length 1 immediately. Its loop count is 2. The direct result, the two one-cell directional selections and the position of the repaired payload can depend on K. K = 0 puts E at 1, K = 1 puts it at 0. Failure F leaves E with F on {0,1}, one group at 0. With k > 1 use {0,k} only. With no items and zero count ignore K.
- `u.splice!(K,1)` can transfer E or leave it. Failure F retains E with F at 0. With items, the only surviving image for this positive count is still 0. In `u.splice!(1,J,"X")` ignore J even on failure, while `u.splice!(0,badG,"X")` retains E with G at 1.
- For `u.splice!(badF,badG,"X")` the direct failure owes F and G. E survives at 0 with F and at 1 with F and G. The count can change only the latter location. Without items both images meet at 0 and both failures apply there. Check both settlement orders, diagnostic deduplication, later clipping and repair.

**A rejection can share a report without becoming structural.** On the same u with E at 0, `u.splice!(badF | int,0,"X")` leaves zero cells. Its sole report combines E and F at 0. `u.slice()` carries E alone, `u.slice(0,0)` neither and Complete refuses for E alone. Repair clears F and stores only E. If F is the same leaf as E, the one rejection still writes and must not erase or duplicate the structural use at repair. Instead append X first. The loop now gives E,X,F. A previous capture still has the single combined report. With a rejection alone at zero indexed length, D17 still establishes the insertion immediately. A skipped `toSpliced` returns a root Error without changing u.

### Flattening and depth

**Recovery decides relevance.** On a Scatter receiver, depth operates on actual present occurrences. An omitted item has no cell to classify, inspect, expand or replay. Determine depth demand from actual indexed data, classification, structural roles and effects. Keep each existing unplaced contribution’s own causes. Never attach a failed depth to an earlier gap just because a hypothetical omitted item could itself have been an Array.

An [established typed scalar](array-typed-thenables.md#scalar-contributions) contributes one present payload at every reached depth even on ordinary, mixed or skippable failure. For `n = [7].indexOf(K)`, Scatter `[].concat(n)` and `[n].flat(1)` each contain one present payload, including when n owes a comparison Error. Complete admits either result. No D11 marker, gap or rejection is created. This includes [a choice between Number and String](array-typed-thenables.md#answers-before-the-exact-type) when each branch contributes a payload. It cannot by itself make depth relevant. Conversely, if depth can change a real indexed contribution, a required skippable depth failure prevents the entire copy.

**Held depth.** For early count bounds compare the depth-zero skeleton with positive depths using only the levels that `flat(1)` would need. Sum sibling contributions for the **same depth** before combining bounds. Use a fixed count where the child already consists of classified leaves. At the next boundary a deeper expandable or unclassified contribution may supply zero to an unknown number of positions. Do not walk deeper or scan cycles just to tighten this bound. In `[[1,2],[]].flat(K)`, depth zero and positive depths each supply two slots and ordinary failure leaves two markers. In `[[[7]]].flat(K)` the count is one at every actual depth, but this bound may wait for K. See the [cost decision](declined-optimizations.md). Use the normal expansion rules once depth is selected.

For a successful expansion, skip holes and map each outer gap g to the number of positions emitted by the first g source positions. Offset each expanded child’s own support once. When an effective ordinary depth fails, use the [depth-zero Scatter skeleton](array-method-specification.md#failed-depth), preserving indexed markers and charging the failed control to the affected skeleton positions with D9. Use the count of preceding **emitted skeleton positions** for each outer gap. For `[[1,2]].concat(u,[[3,4]]).flat(badD)` the two affected slots surround E at gap 1. After a covering fill there is still one interruption at 1. Neither outer gap acquired it.

**Complete admission after failed Scatter depth.** Each depth-zero skeleton occurrence replaced because its expansion or placement is lost carries the structural loss role, even when all depths would emit the same count. For `[[7]]`, `[[1,2],[]]` and `[child]` with `child = [].concat(badF)` in Scatter, a Complete loop on `flat(badD)` refuses for D. In the third case the marker's full diagnostic owes D and F. F is a member here, since no child expansion occurred. Compare `flat(0)` retaining the child and `flat(1)` forwarding its loss marker. Overwrite all affected skeleton slots to clear D on the current owner. A depth that cannot affect an indexed contribution or other required duty still adds no failure.

**No hypothetical expansion.** For the indexed-empty u, `u.flat(K)`, `(u | prefix).flat(K)` and `u.flat(K) | complete` all have zero cells and E at gap 0. Only their traversal policy differs. In the absence of another duty D17 skips K entirely, including a rejected `K | int`. Do not inspect, convert, subscribe or retain a depth solely because of a gap. Contrast `[u].flat(K)` where depth zero retains u and depth one actually expands it. The receiver then has one or zero indexed cells.

**Input lifetime.** A deferred depth such as `[P]` may distinguish zero and one on a depth-sensitive source. Share the intrinsic conversion once where required. [Controlled scalar conversion](run.md#cascada-scalar-conversion) ignores `valueOf`, `toString` and `Symbol.toPrimitive` hooks. Once no duty remains, release the scalar dependency. Preserve shared settlement and any independently owed [producer action](array-rewrite-plan-claude.md#59-kernel-adapter) at its ordered turn. Neither a later read nor shadow evaluation may repeat it.

**Repair distinguishes the cases.** Use the [Scatter singleton fixture](#why-splits-are-necessary) with an omitted item that the caller can replace by `[7,8]`.

```text
r = u.flat(K)
old = r
repair(r)
r.splice!(0,1,7,8)
```

With K held, zero, positive, invalid or rejected with D, old has zero indexed cells, one logical report and `getErrors(old)` gives E alone now. Repair stores `[E]` immediately. The splice returns `[E]` and export gives `[7,8]` now. An earlier capture keeps E. As a control repair a fresh copy of u, install `[7,8]` at index 0 and **then** run `flat(1)`. The same two cells result. Installing that Array as one value **after** flattening gives `[[7,8]]`. No later write repeats the earlier flatten.

Now let `a = u.concat([[1,2]],["T"])` and `r = a.flat(K)`. Depth 0 retains the child, depth 1 expands it and failure D leaves `[marker(D),"T"]` with E still at gap 0. The indexed length can differ, and the whole exact report waits for E versus E and D. The tail `slice(-1)` is healthy now. On failure retain the original result and issue `r.splice!(-2,1,1,2)`. The rear tie preserves E at the front. The removed Array gets the marker and no E. The corrected receiver owes E alone. After `repair(r)` and `r.splice!(0,1,7,8)`, export gives `[7,8,1,2,"T"]`, as when restoring the missing input on the source first and then flattening at depth 1. The earlier result still owes E and D.

Retrying `flat(1)` on the original captured a creates a fresh output from a. Retrying on an already recovered output consumes that output, including surviving markers. A stored Error after repair is an actual indexed payload with the ordinary depth-dependent discovery rules. These differences are observable even when all inputs are ready.

### Writes and identity

Equal union and equal extremes no longer prove unchanged structure. Put E and F at opposite ends of a one-hole Array by concatenating the two empty contributions around a clean hole. Capture `old = a` and issue `a.reverse!()`. `a.slice(0,1)` now reports F. The original selection reported E. No indexed write explains this. The successor must separate from old. Verify `[old].includes(a)` is false, old still selects E and the enclosing owner also separates.

**D23.** Prescribe a structural reversal write when any occupied gap moves, even when symmetric supports produce the same final ranges. Given the aggregate extremes l and r, this is exactly `l ≠ r` or `2 × l ≠ n` when evidence exists. A lone central gap on two clean holes adds no write. The test needs no per-cause equality, diagnostic settlement or scan. Indexed writes still count independently. A physical split, merge, rebalancing or cache fill never writes.

**Sparse sorting.** On a one-hole Array with an own flag at 0 and E only at gap 1, `sort!()` leaves the hole and its status in place. Identity is unchanged and `slice(0,1)` excludes E. A dense `toSorted()` makes the hole present with its status and gives E full support. On `[hole,"A"]` with that flagged hole and E at 2, sparse sorting moves A ahead of the hole, publishes a write and maps E to [0,2]. Keep the independent rules for status movement on reversal and copying.

This changes identity even for one full `[0,1]` contribution on a singleton with no indexed write. v97 leaves that case unchanged. The alternative is to compare each occurrence’s support with its reflection, preserving identity for symmetric supports. That can require a scan or maintained symmetry facts even when the outer cuts are known. Comparing the aggregate alone fails the E/F control. For a pending control issue `a = [,].slice(0,K).concat(u)` with the empty fixture, then `a.length = 2`. K = 0 puts it at 0 and reversal writes. K = 1 puts it at the center and reversal writes nothing. An identity comparison must wait. A prior capture retains its own gap in either case.

## Consumers of the selected version

Reduce the surviving occurrences to a summary for callers that need one. With no contribution there is no summary. Otherwise use the least and greatest surviving gaps l and r and the [D10 references](array-rewrite-plan-claude.md#58-retention) by role. The protected lengths are l and n − r. Derive this summary from the authoritative range set. A summary alone cannot answer another selection.

**Separate summaries by question.** U supplies whole diagnostic evidence. The extremes l and r protect the two indexed ends. [Report placement](#reporting-at-the-first-surviving-gap) instead uses the first surviving gap of each occurrence. Equal outer bounds, equal union of all occupied gaps and equal U do not prove equal report groups.

| Caller | What it needs |
| --- | --- |
| Point, indexed length, `lengthAtLeast`, `hasOwnAt`, scalar removal | Use the indexed layout and any [D30 Error cells](array-scatter-assignment.md#positions-and-consumers). Neither an ordinary gap nor a rejected operation supplies a position. A stored child, placement flag, indexed Error or whole-result failure keeps its own obligations. |
| `hasError`, `getErrors`, export | A proved selected interruption or a receiver rejection establishes true. Include the latter on whole captures, even inside a parent. Exact reports collect all selected structural and member causes plus independent indexed and child obligations. A hidden pending member may affect an exact report without affecting failure certainty. Preserve deep summaries through retirement and re-entry, including zero cells. |
| `complete` loop and count | One selected interruption suffices to deny admission. Traversal refuses on structural loss and the count returns the same structural Error. Only traversal triggers loop failure effects. Independent indexed loss and scope blockers still apply. A clean selection can admit while another part of the source is pending. Selecting the view itself requires no admission. |
| `ordered` loop and `loopLength()` | One report per distinct first gap on the selected version. Merge only co-located reports. Derive logical ranks, credit, effects, exit and copies from that order. Measure [the structural report position](#report-metadata) in the same indexed coordinates as the other [`loop.source` fields](array-iteration-views.md#captured-source-metadata). Count can settle before individual ranks or diagnostics. |
| Shallow repair | First clear rejected operations on the reached Array under [D30](array-scatter-assignment.md#repair). [Materialize the remaining ordinary groups](#repair-and-capacity) as payload while space remains. Preserve every remaining occurrence at its translated gaps. Keep indexed Errors, markers, children and slot flags. Apply D3 to pending versions. In the E/F example with K = 0, left repairs to `[E,"X"]` and right to `["X",F]`. The first slot on left can publish while K is held. |
| Text, sort and host operations | Use indexed positions for separator and comparator demand. Keep conversion order and required host actions. Whole text conversion still owes all retained unplaced causes at its collection boundary. Earlier required argument failure takes its own precedence. |
| `prefix` loop and count | Stop at the earlier of the first occupied gap and the first indexed loss. Include one final item at that cut in the count. Its binding can precede exact delivery of the [omitted causes](array-iteration-views.md#first-loss-and-admission). |
| View selection and actual expansion | Selection preserves every position, support, role and producer. Expansion uses actual indexed widths and the method’s ordinary slot rules. No admission at either boundary. |

For `ordered` [D30 traversal](array-scatter-assignment.md#iteration) add n to the set of starts if the receiver has a rejection. If a structural group starts there, combine the diagnostics for delivery only. Otherwise the extra report has no structural position and `loop.source.errorPosition` is `undefined`. Real appends precede this report. Use the original structural starts for selection and repair. On `a = [1]` after `a[4] = 9`, `a.includes(9)` is false and `a.slice()` is clean, while the full loop yields 1 then the rejection. Complete admits it and native export reports the rejection.

**What to count.** A fragment locates an interruption. An occurrence chooses one first surviving gap. Each distinct first gap contributes one ordered report. A distinct diagnostic leaf is counted once within a collection. No caller needs the number of omitted values or a count of identical contributions at identical support. Keep local causes and independent lifetimes.

- In the split example `a.slice(0,3)` keeps gaps 0 and 2 of E. A second `slice(-1)` on that selection is healthy, while `a.slice(-1)` owes E. Both fragments together still give just one report.
- Put the same zero-cell u at both ends of `a = u.concat(["X"],u)`. The original gives E,X,E. After a prescribed singleton sorting write both occurrences cover both gaps. The result gives E,X. The front selections report E once on each version.
- In `u.concat(u)` both contributions are at gap 0. Starting from u, double 53 times, then append another u by expansion. The length stays zero and there is just one report. Identical support and evidence permit constant-size grouping. Contrast [many distinct starts](#sharing-through-edits-and-captures).
- Use [one issuer ceiling](array-recovery.md#open-producers) for actual and possible output. A missing producer contribution at an established boundary spends one position for a D11 marker. Preserve the remaining budget across nested issuers. A subsequent selection never refunds it.

### Reporting at the first surviving gap

**D13, D26, D28.** For each selected structural occurrence take the least gap of its entire surviving support on this captured version. Group by that number alone. Let G be the ordered set of distinct first gaps and k its size. In the sequential reference walk gaps 0 through n in order. At a gap in G emit the group's Error, then emit the indexed item there if any. Gap n follows the last cell. This describes the logical order. No indexed cell is inserted during traversal. Scatter can still deliver a later indexed occurrence before an earlier item. Synthesized report bindings follow their own ordinal order.

- A group is a warning at the **first possible interruption**. Every structural occurrence covers its reporting gap. Its diagnostic can include a [local cause](#when-only-a-gap-can-change) from another surviving gap of that same occurrence. Reporting that cause does not extend its support. Overlap later, adjacency, transitive contact, shared leaves and overlapping outer bounds cannot combine distinct starts. A contribution split across several ranges supplies one report at its first surviving gap. A selection can remove that gap and promote a later one. Recompute on the result after each projection, including reversal. Grouping for delivery never edits the underlying supports.
- At g combine only the structural causes of occurrences whose first gap is g. Use [ordinary collection](error-handling.md#compound-errors) within that group. One distinct leaf gives that original Error. Several give one completed compound. A positioned Error, including a loss marker at indexed position g, stays a separate item. The same leaf may occur in different groups. Whole `getErrors`, native export and other exact collections still deduplicate across their own selected inputs.
- With `p(t) = count of g in G with g < t`, the report at g has zero-based rank `g + p(g)` and cell i has rank `i + p(i + 1)`. Full loop count is `n + k`. Count holes as items with value `undefined`. Use those ranks for both directions of metadata, credit, exactly-once delivery, logical body effects, early exit and copies. A break at the first report suppresses later effects, including effects of a physically earlier delivery at a later rank. An ordinary loop copy stores report items as payload. A structural copy uses the captured gaps.
- Evaluate groups, ranks and counts **within each outcome**. Bind [the next synthesized report](#ordinal-delivery) on demand as soon as it is guaranteed within credit. Its exact group, rank and payload can still vary. A pending report payload cannot block the next eligible binding. Each payload collects every cause owed by its own group and can settle independently. Indexed occurrences keep their own eligibility. A decided count needs neither exact diagnostics nor individual report positions. The [later streaming phase](streaming-compound-error-causes-plan.md#reports-in-prefix-and-ordered) can expose confirmed children within each report. It preserves the groups, ranks and independent repair slots.

**Examples.** Use the [empty fixtures](#why-splits-are-necessary). Here E, F and G₁ name distinct failures.

| Captured Scatter version | Logical sequence and control |
| --- | --- |
| `x = u.concat(["X"],v)` | E at 0 and F at 1 give `[E,"X",F]`. Ranks are 0, 1 and 2. Only E is eligible with credit `[0,1)`. A break at X suppresses F's effects. On reversal expect `[F,"X",E]`. On the original, `x.slice(0,1)` keeps only E and `x.slice(-1)` only F. |
| Omit an insertion anywhere on each of `[A]` and `[B]`, then concatenate | E covers 0–1 and F covers 1–2. The result orders E,A,F,B. Merging at the shared gap 1 would move E past A. In contrast `[A].concat(u,v,[B])` puts both starts at 1 and orders A,compound(E,F),B. Only starts already at the seam can combine across a concatenation. |
| On fresh x also omit an insertion anywhere with G₁ | E covers 0, F covers 1, G₁ covers both. Order is compound(E,G₁),X,F. A fresh rear `slice(-1)` groups F and G₁ at 1. The original report grouping cannot answer that selection. Sorting x with a prescribed write gives every occurrence first gap 0 and one compound before X. |
| `u.concat(["X"],u)` versus `u.concat(u)` | E,X,E versus one E. In both cases the whole collection gives E once. Equal Error identity cannot determine group count. Repeating a zero-cell expansion does not enumerate its multiplicity. |
| The [split insertion](#an-insertion-creates-a-clean-interior) | E covers gaps 0, 2 and 3. Order is E,A,X,B. In `a.slice(1)` only old gaps 2 and 3 survive, so the order becomes X,E,B. The old capture still starts with E. |

**Reversal can change the count.** On `a = u.concat(["X"])`, fail `a.splice!(badF,0,"lost")`. E at 0 and F at 0–1 give compound(E,F),X. Reversal puts E at 1 and leaves F at 0–1. Expect F,X,E, count 3 and a D23 write even though X stays put. A second reversal restores the original sequence. With room, repairing before reversal gives X,compound(E,F) after reversal. Repairing the reversed source instead gives F,X,E. As a control, reversing x in the first row preserves count 3. In general the reversed group count is the number of distinct **last** gaps before reversal.

### Report metadata

**`loop.source.errorPosition`** on an `ordered` structural report is the common first surviving gap g of its contributors on the captured Array. It counts indexed positions before the earliest possible interruption represented by the report. Include holes and exclude all synthetic items. For indexed length n the result lies in `[0,n]`. The report has a source length but no index or presence. In E, X, F with only X indexed, F has `loop.index0 = 2` and `loop.source.errorPosition = 1`.

Use the [captured source fields](array-iteration-views.md#captured-source-metadata) for all items. An indexed Error, a stored report, a prefix terminal and a standalone [rejected write](array-scatter-assignment.md#iteration) give `undefined` for this field. A rejection sharing an `ordered` structural report at n leaves its position n intact. Decide the structural role before deduplicating its causes. Keep the Error and its children unchanged.

An omitted insertion anywhere on three cells reports at 0 for any positive number of omitted items. In the [split example](#an-insertion-creates-a-clean-interior), inserting X at 1 or −1 gives the same position 0 over gaps {0,2,3} or {0,1,3}. The front and rear slices give opposite answers. Use the captured Array for exact selection and repair. Keep the fragments private.

**Independent progress.** Derive the requested position from the captured structural group in each outcome. Allow a pending Number or a pending choice between a Number and `undefined`. A requested field takes no extra credit or pull and never gates a binding. Keep only its remaining dependencies. Check a second reader and retain the field across cursor close, owner replacement, reversal and repair.

- **Moving group.** On `b = ["B"]` issue `b.splice!(badE,0,"lost")`. In `[0].slice(0,K).concat(b)` credit `[0,2)` admits E immediately. Its position and rank wait for 0 or 1. Let receipt of the binding release K.
- **Fixed group.** On `b = ["A","B"]` issue `b.splice!(badE,0,"lost")`, then `b.splice!(1,K)`. Gap 0 always survives. E and `errorPosition = 0` are ready even while the remaining support and indexed length can change. In [`u.flat(K)`](#flattening-and-depth) the report E, position 0, count and repair are all ready.
- **Conditional role.** In the [zero-cell D30 control](array-scatter-assignment.md#iteration), one binding at rank 0 is certain while its position still depends on whether it includes a structural contribution. The answer can be `undefined` or 0. A logical rank, length or diagnostic alone cannot decide it.
- **Late overflow.** In `u.concat(K,["X"])` the first binding, rank 0 and `errorPosition = 0` are ready. A healthy one-cell K gives `loop.length = 3` and `loop.revindex0 = 2` on that report. A full K proves overflow. On a fresh run prepend a held zero- or one-cell slice with `[0].slice(0,J).concat(u,K,["X"])`. Two credits admit the first report with its position pending on J. Close after requesting it, then let a full K prove overflow while J is still held. The pending field must fulfill with the producer poison.

Apply [D12](array-rewrite-plan-claude.md#52-nodes) separately to every requested numeric or Boolean field, including `loop.source.present` and `loop.source.errorPosition`. Propagate the normalized `ArrayCapacityExceeded` poison through still-dependent fields before arithmetic or comparison. Test a pending flag too. Delivered fields, including established `undefined`, stand. A binding alone commits no pending field. Proof available in the same transition takes precedence.

### Repair and capacity

**Input to D3.** Clear [D30 rejections](array-scatter-assignment.md#repair) before applying the count and rank invariant below. Use the current indexed slots and structural groups. A rejection can disappear even at capacity. A structural group previously reported with it still has exactly its own structural causes.

In one shallow publication retain all n indexed positions. Let `t = min(k, M − n)`. Store the first t groups as independent payloads in logical order using the original coordinates once. For the j-th stored group (zero-based) at g, write at `g + j`. Shift each old cell i by the number of stored starts at or before i. Keep holes, statuses, structural roles and captured children. Each new payload owes just its group’s evidence, with no placement flag or active ranges. Publish a determined slot with a pending payload when necessary. Never rescan the cells for Errors.

For `x = u.concat(["X"],v)`, repair gives `[E,"X",F]`. Replacing slot 0 restores the first contribution alone. F at 2 survives until separately corrected. Repairing the reversed original gives `[F,"X",E]`. For one broad omission on `[A,B]`, reversing before repair gives `[E,B,A]` and reversing after repair gives `[B,A,E]`. Preserve previous captures throughout.

**D12.** Remove every fragment of each stored occurrence. Keep every other occurrence unplaced. Its first gap is strictly after all stored starts, so **all** its gaps move by t. Translate `[lo,hi]` to `[lo+t,hi+t]` once, preserving the structural references and local causes. Drop only spent uses. Never clip away just the prefix, merge groups to fit or discard evidence. If E covers 0–1 and F occupies 1 on `["X"]` with M = 2, store E and keep only F at 2. Clipping would report E again with F.

**Invariant for `ordered`.** After this structural step the counts are `n + t` indexed and `k − t` unplaced groups. Logical items, order, ranks, `loopLength()` and whole diagnostic membership agree with the accessible baseline, including when `n + k > M`. Stored payloads lose report metadata and gain indexed coordinates and true presence. Derive `loop.source` on the repaired capture. Its length increases by t and each old cell shifts by the number of stored groups that precede it. For each remaining group `loop.source.errorPosition` and all covered gaps increase by t and the number of earlier reports decreases by t, leaving each rank unchanged. Earlier captures keep the original metadata. An unplaced group still refuses Complete, participates in selection, search misses and prefix interruption, and contributes to whole queries and export. [Prefix progression and Complete admission](array-iteration-views.md#first-loss-and-admission) can change as reports become payloads. A real loop copy has ordinary output capacity.

**Publication.** A successful repair acknowledges with `undefined` under [D3](array-rewrite-plan-claude.md#repair-of-a-pending-value). The D26 insertion write occurs exactly when `t > 0`, equivalently an accessible baseline has unplaced evidence and `n < M`. No exact k or diagnostic is needed for that proof. At n = M, insert nothing. Removing surviving D30 rejections still writes even at M. Clearing the selected placement’s own status is a separate write in the same publication. Apply this rule to a failed sort’s baseline and to repair-and-call. Every remaining group implies a full indexed Array. An immediate repeat therefore writes nothing. A later edit uses the ordinary maps. Only another explicit repair can materialize the remaining groups on that owner. A successful static `length = 0` or whole replacement keeps its own clearing rule.

**Why keep local causes and partial repair.** At M = 2 let E cover {0,1} on `["A"]` and fail `splice!(1,badF)`. Repair stores the one compound before A. Treating F as an independent occurrence would leave it unplaced at 2. That would add a second ordered report, refuse Complete again and allow a subsequent removal and repair to store F twice. A D30 rejection cannot substitute for a structural use that follows selections. Conversely, retaining every group whenever one fails to fit would lose the progress below. Even a compact input can reach this boundary. Double `u.concat(["X"],u)` by self-concatenation 31 times. There are 2³¹ cells and 2³¹ + 1 starts. At native M all but two reports fit.

**Capacity controls.** Use reduced M = 3 and repeat sparsely at native M. Put E and F at opposite ends of n healthy cells. At `n = M − 2` both fit. At `M − 1` store E and retain F at M. At M retain both unchanged. Reverse the original to exchange priority. Keep a pending diagnostic on the later group and check old and new captures, release after exclusion and independent status clearing on a full Array.

With M = 2, repair `x = u.concat(["X"],v)` to indexed `[E,"X"]` with F at 2. Replacing E leaves F. Sparse deletion frees no room. On a fresh repaired copy remove E with `splice!(0,1)` to leave indexed X and F at 1. A second repair gives `["X",F]`. Correcting that last slot restores health. On another copy replace E, then `pop!()` returns X and frees room for F. Never retry repair automatically.

**Reversal after partial repair.** Let `tail = v.concat(["Y"])` and issue `tail.splice!(badG,0,"lost")`. On `a = u.concat(["X"],tail)` E covers 0, F covers 1 and G covers 1–2. With M = 3 repair stores E, keeps X and Y, and leaves F at 2 and G at 2–3. The surviving report at rank 2 now has `loop.source.errorPosition = 2`. The old report had position 1 at that same rank. `reverse!()` moves the stored cell and reflects the remaining supports. Their starts separate. Expect G,Y,F,X,E and count 5. At M = 4 repair stores both groups. Reversal gives Y,compound(F,G),X,E and count 4.

**Conditional identity.** With M = 2 take `a = u.concat(["A"],["B"].slice(0,K))` and `old = a`, then repair a. Acknowledgement and indexed length 2 are due now. K = 0 gives `[E,"A"]` and separates a from old. K = 1 gives indexed `["A","B"]` with E still at 0 and preserves identity. A rejected K leaves an indexed loss in the second cell and also fills capacity. `[old].includes(a)` and `a[0]` must wait. Check the same decision through a parent with and without an independent status clear.

**Held grouping control.** Take `b = [0].slice(0,K).concat(v)`, issue `b.growTo!(1)` then `b[0] = "X"` and form `x = u.concat(b)`. Indexed length 1 and X are ready. At K = 0 growth past F leaves both starts at 0. At K = 1 the starts are 0 and 1. A failed bound leaves a marker that the assignment replaces, also giving separate starts. The whole recovered Array owes E and F in every case. Its `loopLength()` and repaired length wait for 2 versus 3. A repaired first slot waits for compound(E,F) versus E. With v omitted there is only one start at 0 in every case. Both counts are then 2 immediately. Let that answer release K.

Run the same program at M = 2. The repaired indexed length is 2 immediately for every outcome. The structural write is certain, even while the payload waits. Leaving all groups unplaced when one cannot fit would lose both early proofs. At K = 1 or rejected bound the repaired Array retains F at gap 2. At K = 0 it stores compound(E,F) and retains no gap. Even after repair the exact whole collection owes E and F immediately. Replacing the first slot can now leave F or restore health. Both `hasError` and Complete admission on that new owner must wait. Keep a query on the earlier version.

**A deletion can also end the guarantee.** On fresh `x = u.concat(["X"],v)` issue `r = x.splice!(0,K)` then issue `x.growTo!(1)` and `x[0] = "X"`. Zero leaves E,X,F, one transfers E and leaves F,X after regrowth, and two transfers both and leaves healthy X. A failed count gives direct failure and a marker replaced by the assignment, leaving E,X,F. The point is ready, but even the first synthesized binding, `hasError(x)` and the repair write can now depend on K. Do not use the held grouping proof here.

**An unfinished seam.** In `u.concat(K)` let K be held. If K supplies the empty v the first report owes E and F. With `["X"]` it owes E alone. `hasError` is true now, but an exact first diagnostic waits. In `u.concat(["X"],K)` the first group owes E alone immediately. The intervening X places any later start at 1 or beyond. Check that with one credit the first Error can release K, that a ready later group cannot decide a logical break first and that a whole report still waits when K can add F.

### Scheduling with held inputs

Use the [early-answer rules](array-rewrite-plan-claude.md#516-early-answers-and-implementation-cost) before every handoff. Here “ready” means required in the current transition on demand. Run each case with ready, synchronous, held, invalid and rejected inputs. Let receipt of the step or an independent metadata answer release the held input. Order-dependent work cannot supply that release.

- **Unknown order.** Issue `a = [0].slice(0,K).concat(u)`, then `a.growTo!(1)` and `a[0] = "X"`. K = 0 grows past the gap and orders E,X. K = 1 orders X,E. A failed K leaves a marker that the assignment replaces, also giving X,E. Count 2 is ready independently of credit. Both bindings are ready with credit `[0,2)`. Neither named item is safe in `[0,1)` until its rank fits. E’s `loop.source.errorPosition` and both items’ logical indexes, reverse indexes, first and last flags wait. Both source lengths are 1. X already has `loop.source.index0 = 0` and true `first`, `last` and `present` under `loop.source`. The corresponding fields on E are `undefined`. Let a ready source field release K. Test both delivery orders. A break on the first logical item suppresses the other effect. A copy follows logical order.
- **Unknown group composition.** In the [held grouping control](#repair-and-capacity) one credit already admits the report at rank 0. Its `first` is true and `loop.source.errorPosition` is 0. The exact payload waits for E versus compound(E,F). With two credits X at rank 1 is also ready. Its logical `last` waits. Bind the second report only once it is guaranteed to exist within credit. Also run [the choice between E and F](#repair-before-selecting-the-cause). A guaranteed report at 0 has a binding even when no particular leaf is guaranteed.
- **Closure and open appends.** Close one of two independent readers after delivery, replace the live owner and settle K. Keep issued fields and payloads on their own captured versions. Advance the other reader’s credit and check every rank exactly once. On a stable E,X,F prefix with a healthy-only push issuer still able to append zero or one cell, all three ranks fit `[0,3)` now. F’s `last` and the count wait for append or seal. A possible whole-scope failure still gates access.

#### Ordinal delivery

**D13, D26, D27.** Number the synthesized reports of the captured sequence from zero in increasing order of first gap. Bind them in this order, even when the contributors to an earlier group are still unknown. Report j means the group with j earlier reports in each outcome. Its gap `g_j`, logical rank `h_j = g_j + j`, exact diagnostic and requested fields come from that group in the same outcome. The ordinal is private. `step.index` and `metadata.index0` still give the logical rank. An issued step keeps its captured ordinal in each outcome that remains possible.

Only synthesized report **bindings** follow this order. Indexed cells, including holes, positioned Errors, stored reports and loss markers, retain ordinary Scatter scheduling by guaranteed occurrence. Apply the [fixed-slot and survivor rules](array-iteration-views.md#fixed-slots-and-moving-occurrences) independently of report availability, including after crossing out delivered items and certified skips. Deliver eligible cells even if a report is undecided and vice versa. One pull delivers one eligible binding. When both kinds are eligible, either may go first. Keep making progress on subsequent pulls. Neither a pending payload nor a pending field consumes an extra credit or gates another eligible pull. Conflicting effects, copies and exit use full logical order. Direct observations, whole collections, `loopLength()` and structural repair use the captured Array independently of cursor progress.

**Credit.** A cursor starts at the front. In one outcome let `C(r)` be the number of reports with logical rank strictly below r in the full captured sequence. This differs from counting starts below indexed gap r. Use the [ordered projection](#one-ordered-projection) to count or test a threshold. Let d be the first report ordinal still owed, initially 0.

1. For `[first,end)` advance d to `max(d,C(first))` to respect the certified prefix. Widening end alone changes no binding. During ordinary trimming every rank below first has already been issued, so `C(first) ≤ d` throughout. Keep one integer for issued reports. Only an actual jump over unissued ranks can require a conditional offset. If a certified jump bypasses unissued items, preserve the offset in each outcome even when `C(first)` is unresolved.
2. On demand bind the next report as soon as `d < C(end)` is proved in every live outcome under [§5.16](array-rewrite-plan-claude.md#516-early-answers-and-implementation-cost). Capture `group(d)` in each outcome and advance d by one **on delivery**, independently of body completion, rank settlement and payload access. A change of credit never reissues an item. Finalization still grants credit once under the [pacing rules](../iterate-plan.md#bounded-window-iteration).
3. The guaranteed number of further reports in that grant is the minimum of `C(end) − d` across outcomes after prefix trimming. Each report step consumes one report from every list in order. This attains the smallest available count without relying on any particular contributor. Keep the subtraction correlated. A lower bound can establish the next binding without an exact total, position, diagnostic or enumeration of completions. If some outcome has no next report in credit, keep that report pending. Continue eligible indexed work. Exhaustion needs the ordinary source-end and remaining-item proofs.

An earlier issued step keeps its captured payload and field dependencies through trimming, owner replacement and closure. An outstanding pull retains the dependencies it needs and still responds to a later grant after close. Release spent cursor state independently. Never trim indexed storage by passing a report ordinal or logical rank as a cell offset.

**Two reports behind an uncertain prefix.** Use the [empty fixtures](#why-splits-are-necessary) and make w like u with cause G.

```text
s = [0].slice(0,K).concat(u,["A"],v,["B"],w,["C"]).slice(1,3)
s.fill!("X")
t = ["p"].slice(0,J).concat(s)
```

For s, K = 0 gives F,X,G,X. K = 1 or rejection gives E,X,F,X. With `[0,1)` the first report is due. Widen to `[0,3)` before K settles. Both reports at ranks 0 and 2 and the cell at 1 are then eligible, with the first binding preserved. The two reports have `loop.source.errorPosition` values 0 and 1 respectively. The exact payloads wait for F versus E and G versus F. F has no additional binding.

For t, the prefix has zero or one indexed item and introduces no report. The two report ranks are 0 and 2 or 1 and 3. With **both J and K held**, `[0,2)` admits the first report, `[0,3)` still admits only that report and `[0,4)` admits both. Neither report needs its absolute rank or its exact cause to bind. Let the second binding release K. At J = 0 the original ranks become fixed. Starting wide, widening and receiving J = 0 before or after the first pull must all give the two bindings once. Choosing F first because it survives both K outcomes would consume a different ordinal in each. That could prevent the second delivery forever.

Repeat with `s.fill!(P)` in place of `s.fill!("X")`, two independent readers and each input held in turn. Close one reader after its first report. Check the retained fields and causes, a full copy with sufficient credit and a break at the first report. In the [optional G example](#only-selected-members-can-delay-exact-reporting) bind the first report then F under full credit with K still held. F’s payload can finish first. A break at that first report suppresses F’s effects.

**Coalescing reports.** Use the [held grouping control](#repair-and-capacity). At K = 0 the order is compound(E,F),X. At K = 1 or rejected bound it is E,X,F. The first report binds even in `[0,1)`. Its payload waits. Even full credit cannot guarantee a second report. For the deletion control above with `x.splice!(0,K)` and **without** the later assignment, a failed count gives E,marker,F by [compression](#look-up-source-gaps-from-a-requested-result). The indexed marker never takes an ordinal. K = 2 can now leave no reports at all.

**Cost of stable bindings.** Start `p = ["A"]`, issue `p.splice!(K,0,"X")`, then take `a = p.concat(v)`. Success gives X,A,F or A,X,F. Rejection with E gives E,A,F. The count is 3 and F is always last at rank 2. Under `[0,3)` the first report is due now. Its payload (F or E), rank and `last` wait. A second report is due only on rejection. A caller that needs F specifically to release K can stall. On a fresh cursor with the prefix below 2 already certified, `[2,3)` binds F immediately in both outcomes. `C(2)` is 0 or 1, so the same first remaining report uses different absolute ordinals. A simple issue count alone would miss this case.

**Why rank priority cannot be restored on settlement.** Let `a = u.concat(["A"].slice(0,J),["B"].slice(0,K),v,["X"]).slice(-3,3)`. With both controls held one report is guaranteed in `[0,3)`. At length 3 the rear start falls after gap 0 and excludes E. At shorter lengths it falls before the front.

| J | K | Logical sequence | Report ranks |
| --- | --- | --- | --- |
| 0 | 0 | compound(E,F),X | 0 |
| 0 | 1 | E,B,F,X | 0, 2 |
| 1 | 0 | E,A,F,X | 0, 2 |
| 1 | 1 | A,B,F,X | 2 |

If J = 1 arrives first, rank 2 is certainly F. If K = 0 arrives first, rank 0 certainly carries a report. At the shared outcome J = 1 and K = 0 the first delivery cannot stand for both. Preserve its ordinal through either order. It resolves to E there. Test rejected slice controls too. Each failed one-cell slice supplies an indexed loss in place of its one successful cell.

**Independent oracle.** In L0 walk each completion’s explicit list. Remove already issued reports and certified positions, then choose the next remaining synthesized report in order. Check every binding and its individual fields across refinements and grants. Compare the ordinary indexed deliveries separately. Detect a skipped first report, a duplicate after widening, an earlier claim reassigned on settlement and a later report blocked on the first payload. Production uses scalar progress and shared Shape dependencies. No contributor matching, per-outcome lists, extra report index or scheduling pass over healthy Arrays.

### Rejoining selections and repeated inputs

Apply the independent expansion rule (D26). A split **inside one projection** keeps one occurrence. Combining separately expanded parts, including two slices of a common source, counts each input occurrence independently. There is no ancestry test to recognize complementary copies. No earlier capture changes. No storage split, run traversal, cache hit or call to a query creates a new occurrence.

[D30](array-scatter-assignment.md#positions-and-consumers) leaves no hypothetical target for expansion to choose. Transfer surviving slot state with the selected data. Retain actual pending selectors under their original delivery dependencies. A separate expansion of the contents never duplicates an operation rejected on the container.

Use `a = ["A"].concat(u,["B"])` with the [empty Scatter fixture](#why-splits-are-necessary) carrying E at the sole seam. For each pair issue `left.concat(right)`. The two inputs cover the indexed cells once. The four combinations differ in which cuts also take the seam.

| Left | Right | Selections including the seam | Whole report and shallow repair |
| --- | --- | ---: | --- |
| `a.slice(0,1)` | `a.slice(-1)` | 0 | Healthy, unchanged `["A","B"]` |
| `a.slice(0,1)` | `a.slice(1)` | 1 | E once, `["A",E,"B"]` |
| `a.slice(0,-1)` | `a.slice(-1)` | 1 | E once, `["A",E,"B"]` |
| `a.slice(0,-1)` | `a.slice(1)` | 2 | E once, `["A",E,"B"]` |

Start instead with `["A","B"]` and omit one insertion at a failed start. The first cut of `a.slice(0,1).concat(a.slice(1))` retains gap 0 and the second retains 1 and 2. The union of occupied gaps, indexed values and whole diagnostic E agree with a. The **two expanded occurrences** have starts 0 and 1. Their loop and repair give `[E,"A",E,"B"]` instead of the original `[E,"A","B"]`. A correction of the first stored Error leaves the second. This revises v98. By contrast the two seam hits in the last table row start together and give one E. With identical support and evidence, the result requires no record of their multiplicity. Do not fuse the issued selections into an identity operation.

**Outer boundary control.** For `a = ["X"].concat(u)` compare `a.slice(0,K).concat(a.slice(K))` at K = 0, 1 and 2. The indexed result is always X. Each of these valid partitions orders X,E with one report. At 1 only the zero-cell right slice takes the trailing gap. At 2 only the left takes it. A zero-cell `slice(1,1)` would exclude it. Compare these decided calls separately. Two held argument positions cannot assume the other position’s conversion or success.

**Why complementary cuts stay independent.** Two consecutive slices of the same version meeting on the same side of a gap partition that segment’s tokens exactly. An operation projecting that segment once may split and reunite its fragments privately. Recognizing two separately issued slices as one projection would change observable behavior.

- With a broad E on `["X","X"]`, pair `L = a.slice(0,1)` with either `a.slice(1)` or `a.slice(0,-1)`. Both right inputs have X, the same E and local gaps 0–1. Their original gaps are 1–2 and 0–1 respectively. Only the latter can repeat L’s original gap 0. Current supports and cause identities cannot distinguish them. Both pairs issue two expansions.
- With a broad E on `["A","B"]`, capture L as above, issue `a.fill!("B",1,K)`, then form `L.concat(a.slice(1))`. K = 1 writes nothing and K = 2 writes the same B. Matching by captured source identity would give different loop counts. Require count 4 while K is held, including the failed-fill outcome. A payload change at B has its own dependency.
- Even a partition within one splice can split an occurrence. Compare the first and last rows of [the partition table](#partition-before-contraction). An occurrence selected on both sides of a broad support yields two independently usable versions. Their later expansion counts each one. A singleton selected on just one side cannot be duplicated by contraction. The runtime needs no record of how the two inputs were once related.
- In the [split insertion](#an-insertion-creates-a-clean-interior), join the three slices at cuts 1 and 2. The middle X is healthy and needs no record of the excluded interruption. Substituting `["X"]` leaves the same reports before A and B. Test both associations, direct expansion and expansion through `flat(1)`. Preserve each method’s ordinary identity, hole and effect rules. Never retain a source token, parent graph or cut ancestry for this recognition.

**Equivalence criterion.** Ordinary values and effects follow the supported sequential JavaScript operations. JavaScript has no unplaced interruption or structural repair. For a failed step the independent sequential execution first applies Cascada’s specified recovery. Every observation and subsequent edit uses that version. Run this same program with deferred inputs. Compare against its own all-ready execution, including the same issued cuts and multiplicities. A rewrite into a different sequence of commands is a separate claim requiring its own proof.

## Encapsulation in the Array engine

### Private interface

Keep one private, pure range container behind `scatter.js`, for example `array-error-ranges.js`. Its data consists of immutable ranges with opaque occurrence and evidence references, including any compressed sharing needed to represent them. Keep [D30](array-scatter-assignment.md#implementation-and-acceptance) with indexed spans and the captured Array. Overlay a terminal diagnostic only in traversal. The table gives the D26 operations. Healthy versions need no container. The common Scatter evaluator serves every view. Names are illustrative.

| Operation | Responsibility |
| --- | --- |
| `add(set, lo, hi, contribution)` | Introduce one new logical contribution covering the closed interval. Fresh producers supply `[0,n]` or a singleton `[g,g]`. Interior fragments arise by projection. A gap-only control failure updates evidence through `project`. |
| `project(set, map)` | Apply one existing cut or other ordered transformation to one structural occurrence. Return an immutable set. Preserve the occurrence across every split and contraction. A selection restricts and rebases. Static resize restricts without shifting. Reuse identity only when both locations and obligations agree. A [failed slice start](#failed-slice-selection) in either form takes the union of rebased images per local use. Restrict by the good end before mapping and cap only for a count. A splice successor removes exactly the selected tokens before contraction. Repair excludes whole stored occurrences before translation. Identity can return the same set. |
| `combine(parts)` | Combine actual expanded occurrences at their output offsets, including zero-width parts and a mapped outer `flat` set overlapping the child parts. Union starts at every coincidence. Use the seam shortcut only on consecutive parts. Represent repeated expansions compactly. A single receiver’s fragments are never combined as independent expansions. |
| `summarize(set, interval, demand)` | Spatial facts for a closed interval, possibly the whole domain. Ask independently for existence, extremes or structural causes. An empty interval has no matches. Return opaque references. A search constructs no Array. |
| `reports(set, demand)` | Ordered facts on the **whole captured version**. Ask for `count`, `countBeforeGap(g)`, `countBeforeRank(r)`, `locate(r,t)` or `group(j)` with just the needed group facts. Counts can stop at a requested cap, returning the lesser of the answer and the cap. Range lookup can request an original span. No spatial clipping parameter. |

Keep intersection and fragment visitation private. No production client needs a list of matching fragments. A Boolean can stop at a witness. A repaired position can use a first gap and its preceding report count before anyone knows its diagnostic. A request for complete evidence can share a union without resolving its future leaves. Both queries are pure projections on a decided alternative. A structural selection can pass its projected set to `reports`. A cursor always uses its original set. The evaluator combines alternatives for the same bound ordinal through `Shape`. Preserve [confirmed contributions and remaining choices](array-recovery.md#error-delivery-across-phases) for that selected report. The kernel can consume those references without learning the fragment layout or repeating the selection. A whole-version summary is a projection of the same set, never a second source of truth.

### One ordered projection

Inside `reports`, ask only for the needed count, prefix count, rank lookup or group facts. A structural group can supply its position and opaque evidence independently. Keep the structural group selectable when overlaying a terminal rejection. The traversal can know the terminal rank before it knows whether a structural group contributes there. `countBeforeGap(g)` counts distinct starts strictly below indexed gap g. `countBeforeRank(r)` counts synthesized reports strictly below logical rank r. For `C(r)` in [ordinal delivery](#ordinal-delivery) use the same strict rank comparison as `locate(r,k)` below, with 0 before the sequence and k at or beyond its end. No additional public methods, persisted view or list of report positions. A rank interval restricts **starts already chosen on this version**. A structural selection first clips and rebases the set, then chooses fresh starts. In the split example a cursor starting after gap 0 on the original never sees a second E. The new slice does. Do not project a slice to implement a credit grant.

For a decided alternative let `g_j` be the ordered distinct starts, `0 ≤ j < k`. Conceptually interleave just the first t groups with **all** n indexed positions. `t = 0` is the ordinary indexed path, `t = k` is the logical traversal and `t = min(k,M − n)` selects the repaired indexed layout on an accessible baseline. Repair gives indexed cells priority. Taking the first M traversal items would drop cells. For example at M = 2 a report before `[A,B]` stays unplaced and both cells survive.

- Original cell i moves to `i + min(t,countBeforeGap(i + 1))`. The interleaved group positions `h_j = g_j + j` for `j < t` are strictly increasing.
- To locate `0 ≤ r < n + t`, find `p = count of j < t with h_j < r`. If `p < t` and `h_p = r`, return the opaque group p. Otherwise return the original indexed position `r − p`. A traversal delivers the group as a report. Repair stores its payload. Ordinary indexing bypasses this work. For a span request return the original half-open run starting at `r − p` through the next stored group boundary (exclusive `g_p` if p < t, otherwise n), clipped to the request. Use bounds and shared runs without expanding preceding items or emitting one answer per cell.
- After repair indexed length is `min(M,n + k)` and the remaining group count is `max(0,n + k − M)`. The ordered count is unchanged and at most `2n + 1`. Since `n ≤ M`, all these counts fit exactly in a Number even above M. Never clip the logical count to M. A threshold, a known suffix or the [write test](#repair-and-capacity) can settle without an exact count. Never demand k, all starts, a payload or metadata just to answer a weaker question.

At gap g the starts are the structural occurrences present there that have no earlier surviving gap. Test this before reducing to leaves. An ordered reference walk can mark the first appearance of each occurrence. Production can reuse equal-support groups, orientation, ordered runs and prefix summaries. Derive on demand. Keep repeated expansions compact and never enumerate numeric gaps, multiplicities or every occurrence–fragment pair just to count starts. An indexed read bypasses the current Array’s unplaced groups. Looking through an earlier repair can still require its mapping of stored cells. Repair and the cursor share that calculation. Avoid a second authoritative index of reports, per-reader full scans and retained references to excluded groups.

**Counting across expansions.** For two consecutive independent expansions A and B, compute each part’s starts in its own output coordinates. Add their group counts and subtract one exactly when some occurrence in A **starts** at A’s final gap and another in B starts at 0. A support merely reaching the seam is insufficient. Join a one-cell Array with E covering 0–1 to v. The result orders E,cell,F. With E only at 1 it orders cell,compound(E,F). Include zero-width parts and repeated inputs. This law applies to independent expansions. Within one projection choose starts across all fragments together.

**Overlapping expansions.** Form an outer Array with a distinct singleton before each of k stored children. Each child has two present cells and its own leading singleton. `flat(1)` maps both sets of starts to 0,2,…,2(k−1). There are k reports, each owing both local sources, even when k > 1. Counting just one seam fails. Also compare `u.flat(1).slice()` with `u.concat().slice()` and an old capture of u. All three have the same report and location.

**Preserve a clean interior.** Give w the same empty shape as u and v with cause G. In `r = u.concat([w.concat(["A"]),"B"],v).flat(1)` the outer contributions have gaps 0 and 2. The child adds G only at 0. Expect `compound(E,G),A,B,F` and a clean `r.slice(1,2)` containing B. Replacing the outer gaps by their enclosing interval creates a false interruption before B. With an extra copy of u between the two outer cells, that same selection must instead owe E.

**Partial repair.** For each decided repair use `project` once on the captured baseline to [remove stored occurrences and translate survivors](#repair-and-capacity). Subsequent requests use that persistent residual set. The projection may share whole runs or remain lazy. Keep any deferred [occurrence filter](#look-up-source-gaps-from-a-requested-result) private and scoped to its own pre-repair set. Keep a group’s payload evidence live independently of any remaining structural reader. No extra question kind, retry queue or scan of indexed cells is needed.

**One implementation of splitting.** Internally `split(set,h)` partitions gaps below h from gaps at or above h. A range crossing h becomes two with the same reference. Use h = i for insertion before a tie and h = i + 1 for insertion after it, then shift the right part by k. Restriction to `[a,b]` takes the middle between splits at a and b + 1. For the successor of a successful splice cut out the same middle of **gaps** as for selection, then contract the surviving part of `[i,j]` to i. A zero-cell splice can still cut out a singleton. A scalar removal contracts `[i,j]` without a cutout. A static length assignment keeps the left part of a split at m. For failed-count compression insert first at the original tie. Compress the displaced run, keeping its two edges and projecting the strict interior to both. Rejoin fragments without counting an expansion. Use exact derived coordinates even at n + 1. Translation, reflection, coalescing and the index stay private. No requirement to allocate both halves for a read.

**Ownership of decisions.**

- Lower once. Coordinates and Edit supply the same normalized cuts, original anchors and occurrence boundaries used for indexed work. Scatter selects its recovery, applies the original tie rule, supplies the gap interval and output duty and returns the structural write decision. Pass existing maps, offsets and expansion prefix counts. Avoid a second method dispatcher or stored edit language in the container.
- The evaluator handles each outcome using the same Scatter rules. Keep one opaque spatial representation across view selection and later edits. Neither indexed spans nor the adapter inspect fragments. Never reconstruct ranges from the coalesced indexed rope or attach them to every cell.
- Keep the existing node kinds and four [questions](array-rewrite-plan-claude.md#55-questions-and-evaluation). Shape combines indexed facts, the first interruption and the ordered projection as demanded per alternative for logical counts, rank and credit bounds, prefix progress and admission. The cursor owns requests, indexed coverage, ordinal progress and delivery. The existing command buffers own ordered effects and exit. Range and Members describe indexed occurrences. A consuming ErrorBound adds one obstruction for surviving unplaced evidence, independently of report count. Whole-version queries separately include a D30 rejection. Use `evidence.js` for shared unions by role and the kernel for final deduplication. Evidence and placement references stay opaque to the index. No range-specific scheduler, host action, publication path or second Error collector.
- The adapter publishes structural state and prescribed writes from the same issued version, including when there are no indexed spans. Keep source uses releasable separately for the receiver, successful removal, direct result, outer scope and historical captures. An ordinary handoff keeps the version. A visible lookup stored as data transfers no repair authority. Reuse the existing ownership and copy-on-write rules.

### Pending selections and release

Evaluate the requested interval, support, width, selected evidence and effects **together in each live outcome**. Do not union possible endpoints and then ask who must be present. A result can be guaranteed to contain some interruption with no particular cause guaranteed. A Boolean, the whole exact failure, the number of reports, the causes of one report and permission to run a body are separate decisions. Apply [§5.16](array-rewrite-plan-claude.md#516-early-answers-and-implementation-cost) to each. For the named immediate cases let only the answer release the held input.

Keep the existing extreme tests as cheap sufficient proofs. A known protected end or an empty gap interval needs no interior lookup. Reuse indexed spans even when structural selections differ. Share the structural answer only for equivalent projections and duties on the same issued version. Test the one-cell table in both orders, with cold and warm caches, after collapse and through the ready descriptor path. Keep a needed rear distance usable before total length settles.

The [incremental layer](array-rewrite-plan-claude.md#57-work-l2-indexes-and-collapse) owns blockers and wakeups. Preserve undecided scalar cuts or map inputs until their last use. A sorting write can forget older locations while retaining their causes. A covered value run cannot generally forget the gaps underneath it. Retain a new choice before releasing the old one. End excluded uses promptly, including pending member evidence, summary references and subscriptions. A reader’s lease, a retained graph dependency, an older capture and a pending host duty have different lifetimes. A tiny retained selection must not keep a discarded history alive through a parent pointer, a cached union or a sequence prefix.

**Pending repair coordinates.** A group count is a Shape input to the [indexed coordinate calculation](array-rewrite-plan-claude.md#54-coordinates). Work on that same outcome throughout. Take `z = u.concat(["A","B"])` and double with `z = z.concat(z)` twice. Starts are 0, 2, 4, 6. For `a = z.slice(0,K)` followed by `repair(a)` with room, integer K from 0 to 8 gives indexed lengths `0,2,3,5,6,8,9,11,12` (`K + ceil(K/2)`). K = 0 selects no gap. This count changes slope repeatedly. Use the existing structural count demand without adding a breakpoint per start to the indexed map. Length waits. After `a.push!("T")`, `a.at(-1)` gives T now. Check the next selection and reversal, K rejection and both delivery orders with a held cell, before and after collapse. Keep a pending count or lookup on the shared dependency path. Never widen a settled result or replay its history to reconstruct the count.

A clean gap query cannot discharge [D12 after capture](array-rewrite-plan-claude.md#59-kernel-adapter). On late proof abandon the failed branch’s candidate-only work, keep independent uses of the same input and honor committed effects. Test the two §5.6 exports and queued versus started native calls through a finer selection. Check [shadow parity](array-rewrite-plan-claude.md#shadow-checkpoints) before synchronous delivery, partial spans, final closure and every dependent effect, then check parked progress. Compare public facts and effects independently of fragment layout.

## One storage design

Use a **persistent ordered sequence of disjoint gap runs** in the [private container](#private-interface). Each run describes consecutive gaps with the same group of structural occurrences and applicable evidence. Each occurrence can belong to several runs. Its logical ranges are the union of those gaps. Preserve each occurrence’s support and local evidence even when two occurrences report the same Error. Share storage under the grouping rule below. Use no container for a clean version. One run fits in one record. A gap-only failure can reference just the group at its tied gap. Keep its diagnostic as evidence for the affected uses. It creates no extra structural occurrence.

After the [interior insertion](#an-insertion-creates-a-clean-interior) and the later failure F, only three runs are needed.

| Closed gaps | Contributions |
| --- | --- |
| 0 through 0 | E and F |
| 1 through 1 | F |
| 2 through 3 | E and F |

The outer runs can share one group. A full range query returns E on `[0,0]` and `[2,3]`, and F on **one** continuous `[0,3]` despite the changes in group. A query for gap 1 returns only F.

### Grouping contributions safely

Two contributions proved to occupy **exactly the same set of gaps on this version** can be represented together. Every subsequent cut intersects both with the same interval. Every movement applies the same image to both sets. Thus they survive, split, contract or disappear together and always choose the same first gap. Keep [gap-local causes](#when-only-a-gap-can-change) on the affected portion of their support even in a combined group. An expansion duplicates the combined contribution once per actual use. This argument applies independently on each decided branch. It cannot merge pending alternatives, versions or uses with separate remaining duties.

Keep D10 references by role. Combine identical uses only where their remaining obligations agree. A common Error leaf does not imply common support. Equal extreme gaps, overlapping supports or matching at a single run boundary do not suffice. In the three-run table E and F coexist twice but the middle still needs F alone.

Group when equality is already cheap to establish. A sorting write gives every contribution full support, contraction to zero cells gives all survivors one gap, and two zero-cell expansions can meet at a single seam. Absorb a repeated addition with identical support without retaining an append log. No equality scan, global registry or per-origin record is required. Older captures keep their own representation. The independent oracle can keep every occurrence distinct.

**One ordering suffices.** With disjoint runs, starts and ends have the same order. For `[a,b]`, find the last run starting at or before a, include it if its end reaches a, then visit subsequent runs starting through b. Skip absent gaps. Stop on a sufficient proof or fold covered subtrees. Separate sorted endpoints for overlapping fragments can count matches but cannot supply the selected occurrences from that count.

### Sharing through edits and captures

Use the [shared cut](array-rewrite-plan-claude.md#shared-edit-description) to split only affected runs. Reuse untouched ranges across versions. Translate or reverse subtrees by their offsets and orientation. Coalesce adjacent runs only when the underlying occurrence groups and local evidence agree. A later full-range failure covers **every** current gap, including previously empty gaps. An insertion creates fresh gaps outside the old groups. Represent common additions once across a region. Expanding each group on every edit would recreate the history cost inside the index.

**One history.** For a sequence of h whole-range additions numbered 0 through h − 1, each gap inherits a suffix of the sequence. Store the first applicable offset. Offset h means no current contribution. Appending a new failure extends the sequence once. Fresh gaps take the new end offset. Within that sequence the smallest offset in a selected interval gives the union. Contraction takes the minimum over the **retained** gaps. Cutting an interior out of a splice successor removes its offsets before that minimum. Restrict local evidence by the same cut. Compression takes two minima, excluding the old right edge for the new left and the old left edge for the new right. A sorting write gives every gap the overall minimum and folds the surviving local uses by owner over that image. Clip spent prefixes so that a small capture cannot retain an excluded history. Combine adjacent additions that no surviving offset, evidence use or duty distinguishes on this version.

**First gaps in one history.** Start with minimum h and visit the offsets in order. A strict decrease from m to d reports exactly the additions in `[d,m)`. Earlier offsets already accounted for the suffix starting at m. Count these decreases, or fold equivalent run summaries. Reverse the walk for reversal. A structural selection starts a fresh walk on the surviving runs. Credit leaves the previous prefix in force. To materialize a prefix of reports, remove the corresponding suffix of additions in that history and cap its remaining offsets at the new end. Preserve older captures. Independent histories may start groups at the same gap, so combine their starts before counting reports.

**Local causes within a history.** Bind a cause to the affected occurrences at the time of failure and the affected gaps. A compact choice at one gap is the immutable interval `[lo,hi)` from its then-current offset through the then-current end h. Keep that interval with the affected images. A later addition cannot extend hi. A smaller offset after contraction cannot lower lo. For report `[d,m)` test `max(d,lo) < min(m,hi)` on surviving uses of that history, intersecting with any intervening restrictions first. Clip each interval to the surviving history on repair, discard empty uses and preserve earlier captures. Never fill a hole between distinct owner intervals. An equivalent reference to the selected group suffices. Group and release uses by role without expanding them into occurrence–gap pairs.

- Start with `["X"]`. Fail `splice!(badE0,0,"a")`, then `splice!(1,badF)`. Prepend H and fail `splice!(badE1,0,"b")`. The report at 0 owes E1 alone. The report at 1 owes E0 and F. At M = 3 repair stores only E1, leaving E0 and F on the remaining occurrence. Move the failed count to 2 **after** adding E1 on a fresh run and both reports owe F. Sort the original one-cell version just after F on a separate branch. Now `slice(0,1)` owes E0 and F.
- For the other endpoint, fail the first insertion on `["X"]`, prepend H, append T and fail the second insertion. E0 covers {1,2}, E1 covers {0,1,2,3}. Fail `splice!(3,badF)`, then `pop!()`. Gaps 2 and 3 meet. Only E1 owned F. The group at 0 owes E1 and F, the group at 1 owes E0 alone. The merged minimum plus a saved upper endpoint would charge F twice.
- Across independent histories, start with `["A","B"]`, fail an insertion over both cells with E, fail `splice!(2,badF)`, append C, concatenate an empty contribution G and pop C. At M = 3 repair stores the E,F group before A. Only G remains at gap 3, even after the stored compound is overwritten. Repeat with common diagnostic identities.

**Optional shortcut within one history.** For frequent prefix counts a subtree can cache its fresh count C of strict drops starting at h. For an incoming minimum m, skip the subtree if its minimum is at least m. Otherwise, if the left child’s minimum is below m, descend left with m and add `C(parent) − C(left)` for the right. The right receives the same minimum as in a fresh walk. Otherwise descend right with m. Count a qualifying leaf once. Respect orientation, cuts and the captured end of the history. Derive these summaries only where needed to meet the work bounds. Never compare offsets across independent histories.

**Independent histories.** Offsets are comparable only within one sequence. Keep independent groups at a join, including multiple expansions of one source. Use shared references with compact multiplicities. An outer `flat` contribution can span an expanded child without covering its interior gaps. Keep later common additions shared across both histories. An indexed overwrite can collapse all value spans while the gap runs remain distinct.

**Check the join.** Start from `a = u.concat(["X"],v)` and fail `a.splice!(badH,0,"lost")` with a distinct H. The two gaps carry {E,H} and {F,H}. Capture `right = a.slice(-1)`. Then `removed = a.splice!(0,1)` selects {E,H}. The empty receiver now has only {F,H}, as does right on its trailing gap. In a separate run `pop!()` returns X and contracts **both** gaps into {E,F,H}. Repeat with [optional G](#only-selected-members-can-delay-exact-reporting) at the front. Only the removed output needs K for its exact report. Repeat with u on both ends. The two u expansions choose different starts before contraction and one common start afterwards. Drop one use at a time.

**Why sharing matters.** Start with N positions. At steps s = 1…N add a distinct full-range failure, then insert one cell before the tied interruption at `2s − 1`. Failure s ends with N − s + 2 fragments, for `N(N + 3)/2` logical fragments. At N = 1,024 these are 525,824 fragments on 2,048 distinct endpoint pairs. A prior scan of grouped records still visited 1,048,576 records across those edits. Check that full-range additions, shifts and reversal avoid rebuilding all runs, and that repeated expansion of an empty source stays compact.

**Fixed indexed size.** Make empty Scatter u and v carrying one omitted item each, with causes E and F. Start with `a = ["X"]`. At each step take `a = u.concat(a,v)` and issue `a.splice!(badH,0,"lost")` with the same H. At step N there is one cell and only three supports, {0}, {1} and {0,1}. The front and rear one-cell selections retain E,H and F,H respectively. The whole has three leaves. It has only two reports, {E,H} at 0 and F at 1. At N = 1,024, enumerating the matching occurrences of all three queries after every edit would take 3,673,600 visits. Check N and 2N. With fixed leaves and dropped captures require compact live groups, no rescanning accumulated occurrences for these summaries, repeated counts, credit and individual report lookups and no history retained solely by spent offsets. Retain one earlier version, verify it separately and release it before repeating.

**Many distinct starts.** Start with `z = u.concat(["X"],u)` and repeat `z = z.concat(z)`. For n indexed cells every gap is a first gap. There are n + 1 reports, one distinct diagnostic E and `loopLength() = 2n + 1`. After 31 doublings the indexed length is 2³¹ and the logical count is M + 2. The final report is at gap n, rank 2n and reverse rank 0. At that scale use symbolic repetition for count, first credit then close, terminal rank and the repair boundary. Repair stores n − 1 reports and leaves two unplaced. An actual full Array copy would overflow. At smaller N and 2N also drain the loop and repair. Measure each demand separately. Reject work proportional to logical extent for a compact count or one credit, and retained history after closure. Contrast repeated zero-cell expansion at one start.

**Growing distinct starts.** From `a = []`, repeat `a.unshift!("X")`, `a.splice!(badE,0,"lost")` and `a.loopLength()` N times using the same E. At step N the supports are `[j,N]` for j = 0…N − 1. Expect N reports with `loop.source.errorPosition = j` at rank 2j and count 2N. Reversal gives one group at 0, count N + 1 and still just E. At N = 1,024 and 2,048 the N logical intervals cover 525,824 and 2,100,224 occurrence–gap pairs respectively. Do not enumerate those pairs or revisit every earlier start for each count. Measure counts at each step, one credit then close, all requested scalars on the final traversal, reversal and release with a retained then dropped capture. Separate work for issued edits and delivered items from history overhead.

**Mixed histories.** Build independent a and b by the growing-start sequence with distinct causes. Join `c = a.concat(b)`. Repeat an insertion before an interior tie, a fresh full-range omission and `c.loopLength()` N times. Vary the cut across the seam and both interiors. Also join two copies of c after a full-range omission and add another omission over both. Alternate reversal, clipping, a successful interior splice and its two successors, then partial repair with a reduced capacity. Keep and drop an older capture. Compare small prefixes to the explicit token walk. At N and 2N measure run visits, allocation, evidence references, wakeups and release for counts, both prefix queries, a single `locate`, `loop.source.errorPosition`, one credit then close, full traversal and repair separately. Reject replay of either history per query, expansion to individual occurrence–gap pairs or growth with numeric extent for compact input.

**Containment after projection.** A later addition H over every gap contains the support of each older occurrence on that version. Restriction and the image of a set under the same gap map preserve inclusion, even when one gap maps to several. Apply this per successor, per expansion and to the occurrences still present after repair. If H survives, its first gap cannot exceed the least surviving older start. Count the distinct older starts, adding one exactly when H starts strictly earlier or no older start survives. At introduction the starts are `{0} ∪ Starts(child)`. Fold equal starts once and retain H at every supported gap for future cuts. Removing the first group can remove H while leaving older occurrences. Never compare offsets of independent histories.

This law covers only the older inputs wrapped by H. A later append, terminal growth failure or newly expanded child can introduce independent supports outside it. Do not move such inputs under an earlier addition. Exercise alternating `concat` with a fresh independent part, full failures, reversal, cutouts and partial repair, as well as [coincident outer and child starts](#one-ordered-projection). Phase 2 must show how the summaries compose and measure them on the mixed workload before freezing storage. A logical count law alone gives no bound on depth, query work or release.

Phase 2 may share balancing primitives with the indexed rope if their invariants and measured healthy cost permit it. Keep coalescing, capacity, gap coordinates and occurrence ownership local. Move the chosen storage details into the design document when it exists, retaining the interface, work bounds and discriminating cases here.

### Local causes away from the first gap

**Phase 2 workload.** Start with empty Scatter `a`. For i from 1 through N use an ordinary failed start with cause Eᵢ and an ordinary failed count with cause Fᵢ. All Eᵢ are distinct. Run once with distinct Fᵢ and once with one shared F, separate from the Eᵢ.

```text
a.unshift!("X")
a.splice!(badE_i, 0, "lost")
a.splice!(i, badF_i)
```

The last edit can remove only the terminal gap. Its failure adds Fᵢ there to every occurrence then present. Each prepend moves that gap to the new end. Eᵢ first reports at gap N − i. Its group owes Eᵢ and all F causes from step i through N. For N = 2 the first group owes {E₂, F₂} and the second {E₁, F₁, F₂}. On `a.slice(0,N)` the explicit front end excludes gap N. Both groups keep just their own E. In general all N starts survive that cut and all F uses disappear. `a.slice()` retains them.

Compare small cases with the [explicit token walk](#one-ordinary-array-as-a-reference), attaching the cause only to tokens at the affected gap. At N = 1,024 and 2,048 measure construction, count, one report, full binding delivery and forcing every diagnostic separately. Counting F leaves across all completed group diagnostics gives `N(N+1)/2` with distinct causes and N with a shared cause. Whole `getErrors` counts a leaf once across reports. Charge actual output to its consumer. Reject quadratic scans on the shared run or for counts alone. Keep the clipped version, drop the original and any full copies or reports, and check release of the excluded evidence. Repeat with one earlier capture held and then released.

### Patterned starts through flat and repair

**Phase 2 workload.** Even when all indexed values agree, successive expansions can make the starts expensive to represent. Use the [singleton u](#why-splits-are-necessary) with an ordinary ready P. Let `X = "X"`, `zero = [X]` and `one = u.concat([X])`. Each mask is an Array of L **stored children** built by joining `[zero]` and `[one]`. Start `a` with L copies of X. For each mask in order run

```text
a = a.concat(mask)
a.copyWithin!(0,L,2*L)
a = a.slice(0,L).flat(1)
```

The overwrite preserves receiver gaps. Each child emits exactly one X, so old starts keep their coordinates. Every `one` adds an independent leading occurrence. Group coincident starts once, preserving the contributing uses. At L = 4 place `one` at {0,1,3}, then repeat that mask or use {0,2,3}. Both give four Xs and just E through `getErrors`. The first gives three groups and the second four. Expect `loopLength()` to give 7 and 8 respectively. Full repair gives `[E,X,E,X,X,E,X]` and `[E,X,E,X,E,X,E,X]`. With only `zero` children both lengths are 4.

For scale use `L = d × 2^d`. Number the blocks of d cells from 0. Mask j puts `one` at column j of block b exactly when bit j of b is set (low bit first), and `zero` everywhere else. For each j from 0 through d − 1, double an all-zero block and a block marked only at j to make `2^j` copies of each. Join them in that order and double the period to fill L. Build `a` by doubling too. This takes O(d²) shared joins across all inputs. The starts are disjoint, so `k = L/2`. Full repair leaves no gaps and stores E immediately before each marked X.

At d = 2, 4, 8 and 12 compare with an explicit gap walk. On a separate copy set `t = k/2` and append a clean sparse suffix of `M − L − t` holes. Repair stores t groups and leaves the others unplaced. Set `a.length = L + t` to drop the suffix and repair again. Compare every position with one full repair.

Use **symbolic** repetition and sampled ranks at d = 26. The largest intermediate length `2L = 3,489,660,928` and the repaired length `L + k = 2,617,245,696` both fit. This case needs no overflow rule. Count input joins, visits, allocations and live references separately for each `flat`, a count, one credit then close, repair, collapse and publication. Compare cold and repeated reads of a stored E and its adjacent X, a slice, reversal and another overwrite with an earlier capture held and then released. Charge a requested full traversal separately. Check for expansion during construction even when the final span stays compact. See the [scope of the storage bound](array-rewrite-history.md#patterned-scatter-starts-in-plan-v115).

#### Overlapping starts

The disjoint scale case permits adding counts. Use the **same edits** with L = 2^d and one mask per clause of a Boolean formula in conjunctive normal form. Index b encodes a truth assignment. Put `one` exactly where the clause is false. Build each mask from low bit to high. Start with `[one]`. Double the current block for a free bit. For a required bit, pair the block with an equally long all-zero block, placing the current block in the required half. Share the all-zero doublings. Use clauses with distinct variables.

A gap starts at b exactly when at least one clause fails. If S assignments satisfy the formula, the distinct count is L − S. Both the ordered count and the fully repaired length are 2L − S. All inputs are ready and share one E. For even d, require each high bit to equal its paired low bit using the two opposite mismatch masks. Then S = 2^(d/2). Compare with a mask for each individual set bit, where only b = 0 survives. Check explicit small and irregular overlaps, then the paired case symbolically at d = 30. The largest intermediate has 2^31 positions. Expect 2,147,450,880 items after repair.

**Irregular overlaps at scale.** Repeat at d = 14, 18, 22, 26 and 30 with 3d masks, each fixing three distinct bits. For each d reset `s = 23`. Each draw updates `s = (Math.imul(s,1664525) + 1013904223) >>> 0` and returns s. For each pair use `Math.floor(d * draw() / 2**32)` for the bit index and `draw() >>> 31` for its required value. Discard both draws if the index was already used in this mask. Mark exactly those assignments matching all three pairs. Preserve mask order. Count the assignments matching **none** independently by branching on bits and discarding inconsistent masks. Compare small cases with an explicit walk.

| d | 14 | 18 | 22 | 26 | 30 |
| --- | --- | --- | --- | --- | --- |
| Unmarked assignments S | 100 | 194 | 722 | 1,422 | 10,434 |
| `ordered` count and fully repaired length | 32,668 | 524,094 | 8,387,886 | 134,216,306 | 2,147,473,214 |

Before freezing `reports`, measure the work of exact union separately from construction, one credit then close, source metadata, first loss and structural admission. Compare sharing equivalent subproblems with deriving the requested counts on demand. Charge the proof of equivalence, overlapping parts visited, peak storage and release. An exact count can require solving the counting problem above even for a small description. This example establishes no general time lower bound at fixed capacity. Do not impose a full count on a weaker demand or relax grouping. Apply the [Phase 2 stop rule](array-rewrite-plan-claude.md#prompt-2-engine-design-and-pilot-evaluator) if both representations miss the bounds.

**If the Phase 2 comparison fails**, price one combined report at the earliest gap as a possible contract change under §9. It would remove distinct-start counting and materialization by group. It would still require exact support for cuts and cause selection. Compare `u.concat(["X"],v)` giving E,X,F with compound(E,F),X. Check a break at X and an overwrite of the first repaired slot. Separate groups preserve F after that overwrite. A global compound loses F. Streaming can change when E is readable under either rule. It cannot restore the lost position or independent correction. Keep distinct starts unless the contract is explicitly revised.

### Look up source gaps from a requested result

For a query on a known projection, the same index can be searched through the issued edit before materializing output runs. This can answer a selection without creating every output fragment. In particular a query spanning both sides of a split can request the original occurrence’s width once. First apply the directional selection to obtain the included integer gaps. A zero-cell selection can still supply one. For one primitive, orient its applicable source interval so that old gap g maps to a **contiguous** interval `[L(g), R(g)]` with both endpoints nondecreasing. A requested closed output interval `[a,b]` then reaches exactly the source interval from the first g with `R(g) ≥ a` to the last g with `L(g) ≤ b`. Missing or crossed bounds give the empty set. Both inequalities are necessary and together sufficient for intersection. Search the thresholds in existing summaries where possible, then request the needed summary.

**Restrict the domain first.** On a contiguous domain, the inverse of one contiguous request under such a primitive is contiguous or empty. A successful splice successor has removed Q. Intersect the inverse contraction with `[0,n] ∖ Q` before reducing to evidence. This can produce **two** intervals even for one contiguous request. For example `splice!(1,1)` on three indexed cells removes gap 1. A query for all successor gaps reaches {0,2,3}. A contribution on gap 1 alone must disappear. Pull the removed Array back through Q independently. A zero-count insertion leaves Q empty. Never fill in a discarded gap between surviving pieces.

A composition can yield more pieces. Split or project at the existing run boundaries and share decided results. Reduce one occurrence across all its surviving pieces once, carrying only matching local evidence. Do not sum widths of independent interval queries or turn a fragmented inverse into its enclosing interval. The same restriction applies to a forward split. No per-reader replay, history-sized list of composed breakpoints or fragment interface for consumers.

- Reflect the query for reversal. For concatenation or expansion handle each contributing occurrence separately, translating to its coordinates. Outer `flat` gaps use prefix counts, including repeated counts at skipped holes. A sorting write maps every contributing gap to the full output range. Use identity for an unchanged order with no sorting write.
- For failed-count recovery insert at the original cut, then compress the displaced run. Pull a query back through compression first and insertion second. Interior source gaps reach both consecutive marker edges. The tied source gap stays on the original side of the supplied block. This combined map still has contiguous images with monotone endpoints. It does not require constructing an intermediate Array or checking a transient insertion length for capacity. A static length inverse intersects the source with `g < m`.
- **Stop at the nearest projected repair.** For a deferred projection the following rule is internal to `project`. For `t > 0` exclude every occurrence whose first gap on the **full pre-repair version** was at or before `g_(t−1)`. For surviving occurrences pull `[a,b]` back to `[a−t,b−t]` intersected with `[0,n]`. For `t = 0` use identity. Filtering only source coordinates can revive a later fragment of a stored occurrence. Subtracting its diagnostic can erase another occurrence of the same Error. Filter before reducing to evidence. A query for indexed cells uses [rank lookup](#one-ordered-projection) separately.
- At M = 2 start with `x = ["X"].concat(v)` and issue `x.splice!(badE,0,"lost")`. E covers 0–1 and F covers 1. After repair `[E,"X"]` has only F at 2. `x.slice(-1)` gives X with F alone, `x.slice(1,2)` gives healthy X. Old gap 1 contained both. Repeat with u in place of v. The rear still owes one E, even after overwriting the stored E. Check search misses with matching cuts, removal, another repair and agreement of cold and cached queries through pending selection and collapse.

- **Two repairs.** At M = 3 take `u.concat(["A"],v,["B"],w)` with singleton causes E, F and G in order. Repair gives indexed `[E,A,B]` with F at 2 and G at 3. `splice!(0,1)` takes the stored E and leaves F at 1 and G at 2 on `[A,B]`. A second repair gives `[A,F,B]` with G at 3. `slice(-1)` takes B with G and `slice(2,3)` takes B alone. Reverse just before the second repair on a fresh copy. Now G starts at 0 and F at 1. Expect `[G,B,A]` with F at 2. `slice(2,3)` takes A with F, `slice(-1)` takes A alone. Use each intermediate version’s own starts. Retain older captures and repeat with equal leaves, held controls, cold queries and collapsed structure.
- [Insertion before compression](array-rewrite-plan-claude.md#scatter-deletion-recovery). Start with `a = [A].concat(u,[B])` where u has no cells and has E at its only gap. Issue `r = a.splice!(-2,K,"M")`. For every valid count the inserted "M" precedes E whenever E survives. On failure F insert M after the original gap 0. Gap 1 moves to 2 inside the displaced [1,3) run, so E reaches {1,2}. Indexed data is `["M",marker(F)]` and r reports F. `slice(0,1)` is healthy and admits Complete even while K is held. On failure `slice(-2,-1)` takes M with E at gap 1. Repair with room gives `["M",E,marker(F)]`. Repeat at start 0 with the same results on failure. For the opposite control use `u.concat([A,B])`. With start −2 E stays before M and the front slice owes E immediately. With start 0 the front slice excludes E. Check the dense copy and the unchanged earlier capture.

Use this calculation only within the [composition bounds](array-rewrite-plan-claude.md#54-coordinates). Share remaining dependencies between readers. Do not retain an edit log to answer a later query or replay a chain per reader.

## Sequential equivalence through recovery

**Compare the program after each issued change.** A failure leaves the version on which the next edit acts. A correction can make a later observation independent of the failed input while the first call and an older capture still need it. Late settlement must neither undo the correction nor erase the failure from its original readers. A successful retry has exactly the effects of the new command. It clears only what that command actually replaces or repairs.

### One ordinary Array as a reference

Use the existing [catalogue and harness](array-rewrite-plan-claude.md#harness) and [L0](array-rewrite-plan-claude.md#verification-layers). For each short program fix all input outcomes first. Run the commands in issuance order on an ordinary JavaScript Array. Use native operations for the indexed work. Save copies at capture points, preserving holes and distinguishing equal occurrences. Track prescribed writes separately, since native mutation keeps the same object. Spell out exceptional steps independently with labeled Error cells, placement status and explicit sets of gap tokens as needed. Never pass a rejected Promise to native `fill` or reuse the engine’s recovery or range helpers. A healthy run with the bad step omitted is an additional check only where the correction should restore that result.

**Independent missing-item check.** Separately insert one unique tagged item into an ordinary Array at each possible gap in turn. For a single successful `slice`, forward or backward search for the tag, or splice, compare native inclusion of the tag with whether that gap was selected. Check whether it remains in the splice receiver too. Enumerate n = 0…4, omissions, explicit undefined, mixed anchors, both infinities, negative zero, fractions and integers just inside and outside each edge. Check the order of a surviving tag relative to inserted items. Include the zero-cell source without an exception. For a successful explicit length write compare whether the tag survives, including m = n. Do not use the native tag to determine the recovered indexed length. Compare supported healthy cells independently on the actual indexed Array. For failed selection enumerate ordinary requests first. Rebase each included tag by the untagged normalized start. Compare the union per occurrence and per local use against [both slice forms](#failed-slice-selection), then apply a second cut on the recovered output.

This check tests membership for one missing item and one operation. For example, `["A",tag].slice(-1)` contains only the tag while a recovered `["A"]` with E at 1 retains A and E in its rear slice. Two omitted items after A can leave a hypothetical item in `slice(2)` even though that cut misses gap 1. No command addresses hypothetical successful indexes after recovery. Use the token walk and the sequential recovered execution for repeated edits, multiple omissions, repair and observations.

Issue the same program through the public API without awaiting unrelated results. Include ready, synchronous, held, invalid and rejected inputs, both settlement orders and a permanently held input. If the program retries **only on failure**, keep that dependency in both runs. On success the retry issues zero calls. Compare each direct result, the captured and current versions, presence, identity changes, Error membership, export and the next edit. Check prescribed loop effects and host calls in logical order using recorded outcomes, with each action performed once. Compare timing separately against all still possible completions under [§5.16](array-rewrite-plan-claude.md#516-early-answers-and-implementation-cost) and the D12 proof boundary.

### A covering write can finish before the failure

```text
a = [1,2,3]
first = a.fill!(9,K)
old = a
a.fill!(9,0)
fixed = a
a.push!(P)
a.reverse!()
```

On failure E of the first start, use `a.fill(E)` in the reference. Every original position could have been overwritten. `first` reports E, `old` has three Error cells and its collection reports E once. On success use `a.fill(9,K)`. Either way, `fixed` exports `[9,9,9]` while K is held. Deliver P = 4 and require `[4,9,9,9]` before releasing K. With K = 0 even the equal second fill writes, so `[old].includes(fixed)` is false.

Change the correction to `fill!(9,1)`. With P = 4 the first three positions are available. Export must wait for K. A start of 2 leaves `[4,9,9,1]` and failure leaves `[4,9,9,E]`, so export reports E on that branch. These are the rewrite’s fixed-slot rules in all views ([D8](array-recovery.md#ordinary-failures)).

### A repeated insertion can recover a selection

Repeat the [split example](#an-insertion-creates-a-clean-interior) with the same item twice. Issue the second insertion unconditionally.

```text
a = ["A","B"]
first = a.splice!(K,0,"X")
old = a
a.splice!(1,0,"X")
s = a.slice(1,2)
before = s
repair(s)
same = [before].includes(s)
s.push!("T")
```

- With K = 1 there are two X occurrences. The slice selects the second command’s X. With failure E, `first` reports E and `old` retains E at possible gaps 0, 1 and 2. After the second command E can occur at 0, 2 and 3 on `a`. It cannot reach the selected gap 1.
- **Exact selection** owes `same = true` and export of `["X","T"]` while K is held. The known insertion excludes earlier interruptions at its front cut. Let this export release K. **v97** on failure carries E into the slice, so repair writes `["X",E]`, identity changes and the later export reports E. The approximation changes the next Array.
- Change the second start to −1 on the failed branch. The same indexed cells now have E at 0, 1 and 3. Exact selection retains E at local gap 0. Repair writes `[E,"X"]` and the append leaves `[E,"X","T"]`.
- On two copies of the failed receiver after the front insertion, prepend T using `a.splice!(0,1,"T")` after repair versus `a.unshift!("T")` without repair. Both give indexed `["T","A","X","B"]`. Repair puts E at index 0, so the splice removes it and export succeeds. Without repair the prepend shifts the interruption and export still reports E. Neither path changes `old` or `first`.

### Repair before selecting the cause

Use empty Scatter u and v with E and F from the [singleton fixture](#why-splits-are-necessary). Issue these commands while K is held.

```text
s = [0].slice(0,K).concat(u,["A"],v,["B"]).slice(1,2)
s.fill!("X")
old = s
repair(s)
fixed = s
s[0] = "T"
```

K = 0 selects F at gap 0. K = 1 selects E there. A failed K leaves an indexed loss in the prefix outside the selection and selects E. All other valid bounds choose one of the two prefix lengths. The single requested gap lands on occupied evidence in every outcome, even though no particular cause is guaranteed. Require `hasError(old)` true, `old.loopLength()` 2, the repair write, `fixed.length` 2, `[old].includes(fixed)` false and export of `s` as `["T","X"]` before K settles. Let that export release K. `getErrors(old)` and `fixed[0]` wait for E or F. Preserve those uses only while still needed. Use the two prefix alternatives or a proof of coverage, never just the outermost gaps.

Omit v. K = 0 now gives no interruption, repair preserves identity and the final result is `["T"]`. K = 1 still gives `["T","X"]`. The final export and the write decision must wait. In both programs try an invalid K, a synchronous rejection and late delivery after the owner has been replaced. Check older captures before and after collapse.

### Scatter observations and Arrays as arguments

The argument’s **use** determines what the call consumes. Capture at issuance even when the receiver, an earlier edit or a sibling argument is pending. Never export a whole Array just to inspect a point, compare identity or retain it as one child. A retained child is an independent version. A later write through another owner must leave earlier arguments and results intact.

Use `x = u.concat(["X"],v)` with E before X and F after X. Make fresh captures for each mutation. Compare each direct answer with the sequential reference and check the result again after an edit. For each range, use the source’s actual cuts before any indexed storage coalesces.

| Route | Required Scatter observation and opposite control |
| --- | --- |
| Indexed access and status | `x.length` is 1, `x[0]` and `x.at(-1)` give X, and the outer gaps alone do not poison that path. `hasError(x)` is true and `getErrors(x)` and export owe E and F. A selected child can have Errors of its own. An out-of-range point adds none. |
| Scalar removals and subarrays | `pop!()` and `shift!()` each return X. Their empty receivers retain both causes at gap 0. `splice!(0,1)` returns X in an Array with E and leaves only F. `splice!(-1,1)` returns X in an Array with F and leaves only E. A whole capture and `slice()` of each receiver keep its remaining evidence. `slice(0,0)` excludes it. |
| Searches | Use the [directional table](#cuts-select-cells-and-gaps-separately). A match on X succeeds independently of the gaps. On `u.concat([marker(G),"X"],v)`, `indexOf("X")` stops at G, `lastIndexOf("X")` gives 1, `includes("X")` is true and `includes("Z")` owes E, F and G. Repeat with a rejected indexed payload under D18. A native Error stored as ordinary data remains comparable. |
| Sparse searches | Let h be u followed by one clean hole. `h.indexOf(P)` gives E now and `h.indexOf(P,-1)` gives −1 now, even if P never arrives. The nonempty indexed scan can select a gap although no present cell needs comparison. `h.indexOf("Z",K)` must wait. K = 0 gives E and K = −1 gives −1. A required failed start gives its own failure. `h.includes(undefined)` is true. On `[,].concat(u)`, `lastIndexOf("Z")` gives E and `lastIndexOf("Z",0)` gives −1. On the same input `indexOf(P,1)` gives E without a comparison and `indexOf(P,2)` gives −1. |
| Receiver-shaped results | `x.with(0,"Y")`, `fill!` and `copyWithin!` retain the gaps independently of overwritten cells. `x.toSpliced(0,1,"Y")` transfers only the complement F and puts Y before it. The point agrees with `with`. A front one-cell slice now excludes both and a rear one sees F. `x.toSpliced(0)` is healthy and empty. `reverse!` and `toReversed` exchange E and F. Check holes, present undefined, equal writes, the direct result and the old identity. |
| Expansion and nesting | `["H"].concat(x,["T"])` spreads X and puts E and F at 1 and 2. `["H"].concat([x],["T"])` keeps one child. `[x].flat(0)` retains it and `[x].flat(1)` expands it. Compare repeated x, a zero-cell argument and `x.slice(0,1)` as the argument. Only actually expanded occurrences contribute outer gaps. |
| Stored payloads and comparisons | `push!`, `unshift!`, inserted items of either splice, assignment, `fill!` and `with` store x as one value per destination. `[x].includes(x)` is true and `[x].indexOf(x.slice())` is −1. Neither needs the child’s diagnostic. Deep export still owes E and F. Shallow parent repair leaves the child alone. Replacing its last occurrence releases this parent’s use. |
| Text and scalar arguments | `x.toString()`, `x.join(P)` and `[x].join()` owe E and F. P is unused at length one. `["A","B"].join(x)` fails converting its required separator. `["A"].join(x)` gives "A". A needed Array-valued bound, index, count or depth uses intrinsic joining once. Apply the receiving method’s rule to [one converted argument](array-typed-thenables.md#one-converted-argument). A gap adds an ordinary contribution even alongside a skippable payload failure. Compare `["A","B"].at(x)` with `[].at(x)` and `["A","B"].splice!(x,0)`. The latter two need no conversion. |
| Ranking and host calls | `x.toSorted()` ranks the one present item without comparison and resets both supports. `[x].toSorted(cmp)` retains one child without calling cmp. `[x,"A"].toSorted(cmp)` requires argument export, so E and F prevent every comparator call. Default key conversion also fails there. Compare `sort!` and its repair baseline. For a native call with x as argument require zero calls on export failure. With a healthy selection require one call on the issued copy and preserve aliasing within the argument batch. |
| Logical delivery | `x.loopLength()` is 3. The [two reports](#reporting-at-the-first-surviving-gap) order E,X,F. A break at X suppresses only the later F effects. Bind E before F. Check indexed X arriving before or after either binding, a pending first diagnostic, [report metadata](#report-metadata), a copy and independent correction of each stored Error. Structural selection still uses the original gaps. |

**Same ordered loop, different indexed observations.** At M = 2 retain the x above before and after `repair(x)`. Both ordered loops traverse E,X,F, count 3, and owe E and F to `getErrors` and deep export. The second version stores E and leaves F at gap 2. Check the observations together.

| Request | Before repair | After repair |
| --- | --- | --- |
| `length`, `at(0)` | 1, X | 2, E |
| `includes("X")`, `indexOf("X")`, `lastIndexOf("X")` | true, 0, 0 | true, E (D18), 1 |
| `complete` loop | Refuses with E and F | Refuses with F alone |
| `prefix` loop | One terminal compound(E,F) | Stored E, X, terminal F |
| `join(P)` with P held | E and F now | Wait for P. A successful separator gives E and F. A failed separator gives its own failure alone. |
| First and final `ordered` items | Reports at gaps 0 and 1 | Stored E has `errorPosition` equal to `undefined`. F still has rank 2 and now starts at 2. |

Retain both versions through a nested handoff. Issue a native call with each version as an argument. Both exports fail and neither invokes the host. Correct each owner independently and require one call per fresh healthy argument.

Run the table of routes again with the original `x` in a held parent, a captured old version and a fresh receiver. Use [optional G](#only-selected-members-can-delay-exact-reporting) at gap 0. A right selection excludes it, a whole report still needs K and a definite identity hit ignores it. Then use F itself in place of G. Sharing a leaf across roles cannot make a discarded occurrence survive. Check the [native argument boundary](run.md) separately from controlled method consumption. Test both directions of the handoff with and without a subsequent correction. Only declared effects, observable writes, membership and answer deadlines matter. Physical inspection order is not an observable.

The [earlier model and incumbent evidence](array-rewrite-history.md#scatter-evidence-through-v102) records the policies in force during those checks. Run the current selection and recovery cases independently.

## Decision and acceptance

Apply the [D30 acceptance cases](array-scatter-assignment.md#implementation-and-acceptance) beside these checks. Pair an ordinary interior F with a failed key E. Pair an ordinary terminal F with a bounds rejection R. Repeat with a shared leaf, before and after append, reversal, transfer, shallow repair and reset. Run [D31](array-method-additions.md#required-checkpoints) over the same tagged gaps, including count zero, exact fit from each side, overrun, a failed growth before an append, a trim to zero and a rear search miss. Compare [failed ordinary and counted selections](#failed-slice-selection) over all front and rear cuts, omitted controls, infinities, mixed local causes and a second cut. Verify failure certainty separately from exact evidence.

**D26 uses exact intersection with independently anchored cuts, the [structural write rule](#writes-and-identity) and [one report per distinct first gap](#reporting-at-the-first-surviving-gap).** Keep D11 markers, the explicit length cut and [D33 views](array-iteration-views.md). There is no requirement to build competing indexes or run a storage comparison.

1. **Prove membership in both directions.** Start with the [native tagged-item check](#one-ordinary-array-as-a-reference). Use the independent token oracle for small programs. For each required unplaced contribution, identify a selected source gap. For each retained gap, verify its occurrence, rebased location, role and local causes after the next edit. Reject any missing or additional contribution even when the Boolean and final diagnostic leaves agree. Include zero-cell selections in each direction, gap-only failures, partition before contraction, repeated drains and a retained local cause. Include the equal-endpoint histories, mixed anchors after sorting, contraction at a join and a split followed by another selection. For delivery, mark only the first surviving token per structural occurrence, then combine at each marked gap. Check that each contribution appears once, each group has a common witness and each selected leaf keeps its identity. Mutate the model to group by overlap, by leaf, by fragment and at the final gap. Also inject a lost singleton at equal cuts, a gap copied to both outputs, a failure spread to an unaffected fragment, widening a local interval at either end, losing a local cause on sort, compressing before insertion, ignoring an empty-source start, contracting through a static cut, an ancestry-based rejoin across issued copies, a residual fragment of a stored group, a discarded group at capacity and diagnostic subtraction in place of whole-occurrence exclusion.
2. **Check determinism and waits.** Use the same issued examples under ready, synchronous, held, never-settling, invalid and rejected inputs and both delivery orders. Compare fresh evaluation, incremental answers and live kernel operations at the applicable phase. Check [pending scheduling](#scheduling-with-held-inputs), the grouped and partial-capacity repairs, [ordinal delivery](#ordinal-delivery) through moving, coalescing and skipped reports, increasing grants and certified jumps, independently requested scalar fields after closure, the independent tail, the necessary wait and [recovery against a sequential Array](#sequential-equivalence-through-recovery). Distinguish failure certainty, exact reporting, permission to run a body, identity and effects. Inject a lost split, a duplicated report, a dropped singleton, a duplicated ordinal after widening, a rank mistaken for a gap, a position inferred from a standalone rejection and a wrong answer closed before the batch check.
3. **Verify the chosen storage under the existing work bounds.** Focus on the fragment-growth sequence, the independent join above, both distinct-start workloads, [remote local causes](#local-causes-away-from-the-first-gap), [patterned starts](#patterned-starts-through-flat-and-repair), mixed histories, the two-repair case, repeated zero-cell expansions and [pending cuts after a full overwrite](array-rewrite-plan-claude.md#57-work-l2-indexes-and-collapse). Check visits, allocations, subscriptions, wakeups and release after dropping old captures. Measure count-only, a single credit then close, a full loop, each requested scalar field and repair separately. Reject avoidable quadratic history, work proportional to numeric extent, additional traversal of healthy Arrays or retention of excluded evidence. If a bound fails, revise the private representation where expansion begins, including the decided span if necessary. Preserve exact membership.

Use the [existing phases](array-rewrite-plan-claude.md#7-phases). Phase 0 catalogues these witnesses and old outcomes. Once the catalogue has stable case identifiers, move redundant permutations there and keep the defining controls here. Phase 1 supplies the independent list model and timing verdicts. Phase 2 fixes the pure interface and its work argument. Gate A exercises one real split in its existing two-output group and a held two-group cursor in its recovery group. In the existing collapse group publish `r = u.splice!(0)`. Both indexed lengths stay zero. Only r and the retained old capture owe E. The current owner and its second drain are healthy. Phases 4 and 5 complete the transfers and verify incremental work, respectively. Phase 6 verifies host use, graph publication, capture and release through public operations. Carry the agreed examples into the method, iteration and integration contracts at their assigned migration points. Ship one Scatter policy. The v97 aggregate and v98 report placement are comparison evidence only.
