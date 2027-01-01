# Scatter recovery for all logical Arrays

**D26, revised 30 December 2026.** [Plan v122](array-rewrite-plan-claude.md#protected-ends) and [D33](array-iteration-views.md) use these rules for every logical Array, including the pilot. Scatter uses `ordered` by default. After structural admission `complete` shares its [scheduling](array-iteration-views.md#scheduling-after-admission). The [ordered projection](#one-ordered-projection) preserves every indexed rank. Unplaced losses and rejected operations supply [one terminal report](#one-terminal-report) with an optional [source position](#report-metadata). The incumbent kernel retains its existing modes until cutover. The v97 aggregate at `acd4855` and the earlier placements of reports are historical comparisons.

**Scope.** D26 describes structural gaps. [D30](array-scatter-assignment.md) distinguishes failed writes at indexed destinations from rejected operations on the receiver. Only [traversal](array-scatter-assignment.md#iteration) combines the latter with the unplaced diagnostic. [D31](array-method-additions.md) uses the same gaps for counted extraction, directional resize and the full backward search.

**Typed controls (D32).** Apply [relevance and veto](array-typed-thenables.md#decision-order) before the ordinary failure rows below. A skipped Array mutation records one [D30 rejection](array-scatter-assignment.md#rejected-writes). It changes identity without editing data, moving gaps or adding structural evidence. A skipped pure call has no result Array. A [mixed direct failure](array-typed-thenables.md#skippability-of-a-result) is ordinary on reuse even though the first mutation was skipped. Neither a synthesized report nor its deduplicated causes grants permission. A stored typed payload keeps its Error even where [type exclusion](array-typed-thenables.md#search-by-type) proves a comparison irrelevant. An ordinary failed Number rules out a String just as a skippable one does. This never excludes an occupied gap on the basis of payload type.

**Correctness guarantee.** For each unplaced contribution, preserve exactly the gaps where it can interrupt the recovered order. An extraction, including one with zero indexed cells, inherits that contribution if and only if its cuts enclose at least one such gap. Keep only the enclosed possibilities, rebased to the result. A successful splice leaves exactly the complementary gaps on the receiver before contraction. Every reported unplaced cause needs a witness in the selection. Carry the surviving fragments into the next edit and apply its own removal and recovery rules.

**Determinism.** The issued operations and their outcomes determine those gaps. Ready inputs, synchronous delivery and either settlement order give the same membership, subject to the existing [D12 commitment rule](array-rewrite-plan-claude.md#52-nodes). Storage splits, collapse, cached projections, query order and physical sharing cannot change it. v97 also gives deterministic answers. Its aggregate can include a cause at a gap that cause cannot reach.

**Recovery is observable.** An extra interruption can make repair append an Error to a clean selection. A lost one can make a partial correction look complete. Check [sequential equivalence through recovery](#sequential-equivalence-through-recovery) across failures, corrections and later edits.

Derive the presence of a terminal, its causes and the first occupied gap independently. A sorting write deliberately resets possible locations. A clean selection makes no claim about values in a hypothetical successful execution. See the [private interface](array-engine-architecture.md#scatter-range-container) and [candidate storage](array-engine-scatter-storage.md).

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

Use u and v from the [singleton fixture](#why-splits-are-necessary) with E and F. Make a third such input g with G. Optional selection of G at 0 can change the terminal payload while preserving its existence.

```js
a = u.concat(g.slice(0,K), ["X"], v)
left = a.slice(0,1)
right = a.slice(-1)
```

Left has E at gap 0 and may also have G there. Right has F at gap 1. Both `hasError` answers and both refusals to run a Complete body are certain. Left’s exact report, full miss, export and structural refusal need K. At 0 they owe E. At 1 they owe E and G. A rejected end J adds J to the selected G at 0. Right owes only F immediately. Excluding K from right cannot drop a live use on left.

The whole ordered sequence has X then one Error. Count 2, the terminal rank 1, its earliest gap 0 and the position of the appended repair payload are decided. E and F are certain. Exact reporting waits for G and any local cause at its selected gap. With one credit X can release K. An exit at X suppresses the terminal effects.

For a **member** control, use `a = [P]`, `a.splice!(0,badE)`, then `a.push!("X")` and expand v at the end. The front marker owes E and any failure of P. Complete refusal on the front selection owes E without P. The rear one-cell selection still owes only F. The whole prefix terminal needs P. Never attach a discarded insertion payload to its gap.

### Capacity can change downstream

From the first example take front and rear selections of X. Both contain one indexed cell. Only rear carries E. Concatenate each with a sparse Array of length M − 1. Both fit. Only rear has more than M ordered items. Repair with no space keeps E unplaced. A full loop copy would overflow. Repeat with M − 2 additional cells and verify the stored report and earlier captures. See [D12](array-rewrite-plan-claude.md#52-nodes).

## Scatter selection and movement

### One range per unplaced contribution, split as needed

On a Scatter version with n indexed positions there are n + 1 gaps, numbered 0 through n. The support of one structural contribution is a set of these integer gaps. Write it as closed ranges `[lo,hi]`. Splitting, trimming or joining ranges preserves the identity of the occurrence. An omitted insertion of three items has one support just like an omission of one item. A compound failure has one support for the whole contribution. Contributions can overlap, and two distinct contributions can share their diagnostic.

- **New evidence.** Apply [D17 and recovery](array-rewrite-plan-claude.md#order-of-evaluation) first. A failed start that loses the indexed placement of supplied items adds `[0,n]` on the recovered indexed receiver, even when deletion also left markers. Count surviving indexed positions after deletion recovery. Omitted payloads give no independent cause or wait. A failed count at an established start uses deletion recovery, including [a failure affecting only a gap](#when-only-a-gap-can-change). A pure deletion introduces no new occurrence. When only the order or transfer of an existing interruption can vary, [preserve the indexed insertion](#splice-on-zero-indexed-cells).

- **Directional resize (D31).** A failed effective growth adds one occurrence at the pre-edit terminal gap n. Apply [D17 before recovery](array-method-additions.md#failed-resize). A failed effective trim marks the existing candidates for loss. It leaves the old gaps and adds no occurrence.
- **Singletons.** `[g,g]` is a real interruption at one gap, occupying zero cells. An ordinary failed `resize!` on an empty Array leaves one at 0. Splitting, clipping, contraction or combining empty parts can also leave a singleton. A set with no ranges is clean. A gap with no indexed cells can survive in a capture.
- **Indexed Errors.** Keep D11’s one indexed loss marker for a missing part or failed producer at an established boundary. Keep the D26 rules for failed `resize!` on nonempty input, uncertain splice deletion, known-destination writes, flags, payloads and sparse deletion. An indexed marker already occupies one position. It can be overwritten or removed. Replacing it with a singleton would change indexing, capacity, overwrite, delivery and repair. These failures do not add a new kind of gap.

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

**Failed and pending controls.** Retain all legal outcomes, including rejection. Apply D17 separately to indexed data, gap movement and prescribed effects. A required splice-control failure fails the direct result. Never partition by a hypothetical successful removal. On an indexed-empty source with G at 0, `splice!(K | int,0,"X")` can leave G at 0 or 1. Either success orders X,G. Filter failure returns E, retains G and adds E only as a rejection. On clean `[]` the start is irrelevant and the insertion proceeds at once.

### Failed slice selection

Use one rule in **output coordinates** for `slice` and [`sliceCount`](array-method-additions.md#failed-counted-selection). Recover the greatest possible indexed extent. Give each position whose membership or origin can change a structural loss marker with the relevant failed controls and the D9 evidence of every source able to supply it. A maximum-length selection gives the extent only. Compute each occupied gap’s possible **rebased** locations separately.

- **Failed start, ordinary end.** Normalize the end to position e and its original side. Omitted, `undefined` or failed end uses e = n after gap n. The result has e cells. Output j in `[0,e)` can come from any source in `[j,e)`. Include g below e, and g = e exactly when the end cut is after that gap. Each included g maps to the closed interval `[0,g]`. A front start at g admits g at zero. Every start from 0 through g supplies the corresponding distance. For any source i in `[j,e)`, start `i−j` supplies i at j. A smaller source would require a negative normalized start.
- **Established start, failed end or count.** Retain the start’s side and position S. Use its through-end selection, with output j supplied only by `S+j`. Rebase selected gaps by S. Apply the [gap-only rule](#when-only-a-gap-can-change) where no indexed choice can change.
- **Failed start, positive count C.** Limit indexed extent to `min(n,C)`. Position j still has origins `[j,n)`. The gap images are `[0,min(g,C)]`, including a possible exact rear tie. Both failed controls use the through-end maximum. A known zero count ignores the start.

Each local cause follows only its own enclosed gaps. Overlapping images of the same occurrence still denote one occurrence. Apply D17 before combining causes. A suffix owes no cause beyond the applicable end. Check the [work bound for overlapping suffixes](array-engine-architecture.md#positional-methods).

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

**Local evidence.** For E over {0,1} on `["A"]` issue `a.splice!(1,badF)`. Only gap 1 could leave. Whole reporting and repair owe E and F after A. `slice(0,1)` owes E alone and `slice(1)` owes both. From the failed baseline, `splice!(1,1)` transfers E and F and leaves E alone. Compare `["A"].concat(u)` with E only at 1. After `splice!(0,badF)`, F belongs to the indexed deletion marker and `slice(1)` owes E alone. After `splice!(1,badF)`, that slice owes E and F. Move each use with its affected gaps through later maps. Deduplicate within each collection. A later clip or repair releases only spent uses.

### Apply each edit once

Apply the maps to each contribution of each structural source occurrence. The indexed result retains its ordinary density, hole, placement, status and value rules. For an interruption tied at i, “before” means the new cells precede it.

[Failed writes](array-scatter-assignment.md#positions-and-consumers) transfer with their indexed positions. A pop can remove the last such use. Contraction preserves an ordinary interruption. A [bounds rejection](array-scatter-assignment.md#rejected-writes) stays on the receiver even through a full drain. Neither the removed result nor a fresh selection takes that operation record.

| Operation | Exact map or disposition |
| --- | --- |
| Contract cells `[i,j)` | Among surviving gaps, those below i stay. All gaps in `[i,j]` meet at i. Higher gaps move by `i − j`. Shifts, pops and both D31 trims even through zero contract all gaps. A successful splice contracts only the complement below. Scalar results see just their cells. |
| Insert k cells at i | Move g by k for `g ≥ i` for insertion before the tied gap or `g > i` for insertion after it. Leave the skipped gaps uncovered by the old contribution. `unshift!` inserts before. `push!`, open appends, explicit length growth and both D31 growth methods insert after, counting new holes. A D11 marker contributes one indexed cell. |
| Successful `resize!(m)` | Restrict every old support to `g < m`, even for m = n. Clip each local cause with its own gaps. No rebasing or contraction. See [explicit length writes](#explicit-length-writes). |
| Successful `splice!` and `toSpliced` | Use one pre-edit cut. For each support S and enclosed interval Q, the removed Array takes `S ∩ Q`, rebased by −i. The receiver-shaped result keeps `S ∖ Q`, contracts `[i,j]` and inserts at the original start’s side. Apply this to the dense copy even though it returns no removed Array. An absent support contributes nothing. Keep an occurrence once within each output that still has any of its tokens. |
| [Deletion compression](array-rewrite-plan-claude.md#scatter-deletion-recovery) of `[i,j)` | First insert the k established items on the original side (k = 0 if none). For the displaced run `[a,b) = [i+k,j+k)` keep gaps through a, move b to a + 1 and map each strictly interior gap to **both** a and a + 1. Translate later gaps by `1 − (b − a)`. If recovery instead marks the candidates individually, their old cuts stay. Add the independent omitted-insertion range if owed. |
| In-place index, sparse `delete`, `setAt!`, `deleteAt!`, `with`, `fill!`, `copyWithin!` and their counted overwrites | Preserve receiver gaps, including over a copied or overwritten span. Indexed writes never extend the Array. A retained child keeps its own version. Three spans in `copyWithin!` still use the receiver’s interruptions once. |
| `reverse!`, `toReversed` | Reflect each `[l,r]` to `[n − r,n − l]`. Preserve sparse reversal and densify holes to present `undefined` in the copy. |
| `sort!`, `toSorted` | A prescribed indexed sorting write gives **each** surviving contribution support `[0,n]`, even if values stay tied. Fold every surviving local cause into its owning occurrences over the full image before dropping obsolete cuts. Sparse `sort!` with no present slots writes nothing, including when holes have flags. Dense `toSorted` writes the densified positions when n > 0. Keep comparator demand, action counts and the original failed-sort baseline. |
| `concat` and ordered expansion | Offset every expanded occurrence by the preceding indexed output width, regardless of its view. Merge contributions at a seam without dropping either one. Empty parts can contribute. `a.concat(a)` expands twice. A stored Array stays a child. |
| `flat` | For each outer gap g use the output count after the first g positions. Holes contribute zero. Expanding `[A,[X,Y],B]` maps full outer support to `[0,1]` and `[3,4]`. The inner gap between X and Y belongs to the child if covered there. Offset actual child expansions independently. At depth zero keep child structure nested. For a failed depth use the [actual Scatter skeleton](#flattening-and-depth). Project each outer gap by the count emitted before it, including surviving loss markers. No hypothetical child promotion or new inspection. Preserve cycle, depth and entry bounds. |
| Reset and handoff | The static cut at 0 clears the set even on an indexed-empty source. Directional trims keep contracted evidence even at zero. Whole replacement takes only the replacement’s state. A capture, ordinary handoff or nested move retains the issued support even on zero cells. Each receiver-shaped copy uses its own row. |

### Explicit length writes

A successful `a.resize!(m)` declares the prefix to keep. Use the gap selection of `slice(0,m)` on the old version. Keep the first `min(n,m)` indexed positions, then grow with clean holes if necessary. At m > n all old gaps survive, including n before the new holes. At m = n the old terminal gap disappears. At m = 0 no gap survives. A split support keeps only fragments below m. Drop excluded local evidence and selection dependencies at last use. A positive m preserves [D30 rejections](array-scatter-assignment.md#rejected-writes). Zero resets them too. Preserve the prescribed write even at equal length, the direct outcome of every earlier operation, required publication duties and older captures.

This cut belongs only to a **successful exact resize**. Never infer it from the final length of another edit or from an internal length write. An ordinary failed [`resize!`](array-method-additions.md#exact-resize) marks the old positions or interrupts empty input at gap zero. A directional growth, including a no-op, preserves all gaps. A directional trim contracts them. A splice uses its own two cuts. For a held m evaluate the successful cuts and relevant failure separately.

- On `["A","B"]` issue `growTo!(K)` then `resize!(1)`. The current owner is healthy `["A"]` even with K held. A failed growth adds E at 2 only on the earlier version. The direct failure and a capture before truncation still owe E. Repeat with `trimTo!(1)`, where that failure survives at 1.
- On `["A"].concat(u)`, `resize!(1)` removes E, `resize!(2)` keeps E at 1 before a new hole, and `growTo!(1)` or `splice!()` keeps E at 1. On `["A"]` with E over {0,1} and F local to 1, `resize!(1)` leaves E alone at 0. Regrowth cannot revive F.
- On `[0].slice(0,K).concat(u)` call `resize!(1)` and overwrite 0 with X. The point is ready. K = 0 leaves X,E. K = 1 or failed K leaves X alone. Count, whole health and admission depend on K. Compare [growth with no cut](#scheduling-with-held-inputs).

### Partition before contraction

When a splice succeeds, each old gap goes to exactly one side. Decide this before moving either edge. A split occurrence can survive on both sides, each with only its own surviving evidence. Preserve an older capture unchanged. Read both outputs in either order and drop either one before the other settles. The receiver uses the same complement when the caller discards the removed result. Scalar removals have no structural selection to transfer.

| Original indexed cells and support | Operation | Removed Array in loop order | Receiver in loop order |
| --- | --- | --- | --- |
| A,B with E at 0 | `splice!(0,1)` | A,E | B |
| A,B with E at 1 | `splice!(0,1)` | A | B,E |
| A,B with E at 1 | `splice!(1,1)` | B,E | A |
| A,B with E at 2 | `splice!(0,2)` | A,B | E |
| A,B with E at 2 | `splice!(0)` or `splice!(0,Infinity)` | A,B,E | Empty and healthy |
| E alone | `splice!(0)`, `splice!(-1,1)` or `splice!(0,1)` | E | Empty and healthy |
| E alone | `splice!()`, `splice!(K,undefined)`, `splice!(1)` or `splice!(Infinity,1)` | Empty and healthy | E |
| A,B with E over {0,1,2} | `splice!(0,1)` | A,E from gap 0 | B,E from gaps 1 and 2 |

In both the first and last rows `batch.concat(receiver)` gives A,B,E. Inspect the receiver separately to detect a wrong transfer. A through-end drain from before gap 0 leaves the queue clean. Drain again immediately and after appending another batch. The old cause belongs only to the first batch and earlier captures. Taking exactly n cells from the front can leave gap n behind. A rear start of −n on a nonempty source can leave gap 0 behind.

### Splice on zero indexed cells

Use the same converted start as `sliceCount`. Negative distances clip before the front, zero (including −0) is before gap 0, and any positive integer or positive infinity is past it. Both splice forms establish indexed start 0 and delete zero cells. With no occupied gap, neither control is needed, even with supplied items. A D30 rejection alone leaves this shortcut intact. Its traversal report follows the new end. On u containing E at 0 the following are the complete ordinary choices for k inserted items.

| Start side | Count | Removed gaps | Receiver or dense copy in source coordinates |
| --- | --- | --- | --- |
| Before | Positive or through end | E at 0 | Items alone |
| Before | Zero | None | Items then E at k |
| After | Any | None | E at 0 then items |

With neither argument supplied take nothing. Explicit undefined count is zero. On success `splice!(1,1)` agrees with `sliceCount(1,1)` and takes nothing. Both `splice!(Infinity,0,"X")` and `splice!(0,0,"X")` order X,E. The first leaves E at gap 0 like `push!`, the second at gap 1 like `unshift!`. Check `toSpliced` and the held prefix `[0].slice(0,J).concat(u)` followed by `splice!(Infinity,1)`. The batch stays clean and E remains on the receiver.

Apply D17 to **each duty** in the table. With an effective ordinary control failure and no D32 veto, fail the direct mutator result and keep the established indexed edit. For the receiver-shaped result keep E at the union of its possible **retained** locations. Charge each failed control only at locations whose membership it can change with the other input fixed to some legal choice. Preserve E once. This is a projection of the original occurrence. No removed result escapes on direct failure. The copy has the same recovery and leaves its source alone.

- `u.splice!(K,0,"X")` gives indexed X, length 1 and ordered count 2 immediately. Repair puts its payload at 1. The direct answer, the directional selections and `errorPosition` can depend on K. K = 0 puts E at 1, K = 1 puts it at 0. Failure F leaves E with F on {0,1}. With k > 1 use {0,k} only. With no items and zero count ignore K.
- `u.splice!(K,1)` can transfer E or leave it. Failure F retains E with F at 0. With items, the only surviving image for this positive count is still 0. In `u.splice!(1,J,"X")` ignore J even on failure, while `u.splice!(0,badG,"X")` retains E with G at 1.
- For `u.splice!(badF,badG,"X")` the direct failure owes F and G. E survives at 0 with F and at 1 with F and G. The count can change only the latter location. Without items both images meet at 0 and both failures apply there. Check both settlement orders, diagnostic deduplication, later clipping and repair.

**A rejection can share a report without becoming structural.** On u with E at 0, `u.splice!(badF | int,0,"X")` leaves zero cells and one terminal combining E and F. `u.slice()` carries E alone, `u.slice(0,0)` neither and Complete refuses for E alone. Repair clears F and stores only E. If F is the same leaf as E, the rejection still writes and must preserve the structural use. Append X before repair and the loop gives X,compound(E,F) with position 0. A previous capture keeps its original rank. A rejection alone leaves the insertion start irrelevant at zero length. A skipped `toSpliced` returns a root Error without changing u.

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

This changes identity even for one full `[0,1]` contribution on a singleton with no indexed write. v97 leaves that case unchanged. The alternative is to compare each occurrence’s support with its reflection, preserving identity for symmetric supports. That can require a scan or maintained symmetry facts even when the outer cuts are known. Comparing the aggregate alone fails the E/F control. For a pending control issue `a = [,].slice(0,K).concat(u)` with the empty fixture, then `a.resize!(2)`. K = 0 puts it at 0 and reversal writes. K = 1 puts it at the center and reversal writes nothing. An identity comparison must wait. A prior capture retains its own gap in either case.

## Consumers of the selected version

If any structural occurrences survive, let l and r be the least and greatest occupied gaps. The protected lengths are l and n − r. Let U be the [causes owed](array-recovery.md#error-references) by the surviving occurrences, preserving each selected use. A further selection can distinguish gaps and causes between the extremes.

**Separate summaries by question.** The presence of U suffices for the extra ordered item. Its causes supply the unplaced part of the diagnostic. The extremes l and r protect the two indexed ends. The report uses l for [metadata](#report-metadata). A cut still needs the actual selected gaps and their local causes.

| Caller | What it needs |
| --- | --- |
| Point, indexed length, `lengthAtLeast`, `hasOwnAt`, scalar removal | Use the indexed layout and any [D30 Error cells](array-scatter-assignment.md#positions-and-consumers). Neither an ordinary gap nor a rejected operation supplies a position. A stored child, placement flag, indexed Error or whole-result failure keeps its own obligations. |
| `hasError`, `getErrors`, export | A proved selected interruption or a receiver rejection establishes true. Include the latter on whole captures, even inside a parent. Exact reports collect all selected structural and member causes plus independent indexed and child obligations. A hidden pending member may affect an exact report without affecting failure certainty. Preserve deep summaries through retirement and re-entry, including zero cells. |
| `complete` loop and count | One selected interruption suffices to deny admission. Traversal refuses on structural loss and the count returns the same structural Error. Only traversal triggers loop failure effects. Independent indexed loss and scope blockers still apply. A clean selection can admit while another part of the source is pending. Selecting the view itself requires no admission. |
| `ordered` loop and `loopLength()` | Every indexed position, followed by one Error if U or the receiver rejection R is present. Count and rank can settle before the exact diagnostic or [position](#report-metadata). |
| Shallow repair | Clear R under [D30](array-scatter-assignment.md#repair). [Append U](#repair-and-capacity) as one payload if space permits. Preserve all indexed Errors, markers, holes, children and flags. In the E/F example with K = 0, left repairs to `["X",E]` and right to `["X",F]`. X stays at 0 even while K is held. |
| Text, sort and host operations | Use indexed positions for separator and comparator demand. Keep conversion order and required host actions. Whole text conversion still owes all retained unplaced causes at its collection boundary. Earlier required argument failure takes its own precedence. |
| `prefix` loop and count | Stop at the earlier of the first occupied gap and the first indexed loss. Include one final item at that cut in the count. Its binding can precede exact delivery of the [omitted causes](array-iteration-views.md#first-loss-and-admission). |
| View selection and actual expansion | Selection preserves every position, support, role and producer. Expansion uses actual indexed widths and the method’s ordinary slot rules. No admission at either boundary. |

On `a = [1]` after `a[4] = 9`, `a.includes(9)` is false and `a.slice()` is clean. The full loop yields 1 then the rejection. Complete admits it and native export reports the rejection.

**What to count.** A fragment locates an interruption. Every occurrence contributes its selected evidence to U. Count a diagnostic leaf once within a collection. Neither the number of omitted values nor the number of distinct occupied gaps changes the ordered count.

- In the split example `a.slice(0,3)` keeps gaps 0 and 2 of E. A second `slice(-1)` on that selection is healthy, while `a.slice(-1)` owes E. Both fragments together still give just one report.
- Put the same zero-cell u at both ends of `a = u.concat(["X"],u)`. The result gives X,E. A prescribed sorting write spreads both occurrences over both gaps. The result still gives X,E. Front and rear selections retain their own witnesses.
- In `u.concat(u)` both contributions are at 0. Double u 53 times, then expand another u. Indexed length remains zero. One terminal carries E. Equal support and evidence permit constant storage. Compare [many occupied gaps](#sharing-through-edits-and-captures).
- Use [one issuer ceiling](array-recovery.md#open-producers) for actual and possible output. A missing producer contribution at an established boundary spends one position for a D11 marker. Preserve the remaining budget across nested issuers. A subsequent selection never refunds it.

### One terminal report

**D13, D26, D28, D30.** On each accessible captured version walk indexed positions 0 through n − 1. Include holes as `undefined`, positioned Errors and loss markers. If U or R is present, deliver one synthetic Error at rank n. Its causes are the union of U and R. A traversal never inserts a cell into its source.

- Apply [ordinary collection](error-handling.md#compound-errors) to this diagnostic. One distinct leaf gives the original Error. Several give one completed compound. Include every selected local cause even when it occurs far from the earliest gap. A shared leaf can also appear independently on an indexed item. Keep its uses for selection, repair and other observers separate.
- A cell has logical rank i and source index i. Count n plus the terminal presence bit. A terminal is always last. Its presence changes the loop length, reverse indexes and last flags on indexed items. It never changes their forward indexes. The logical count can reach M + 1. [`loop.structuralError`](array-iteration-views.md#captured-source-metadata) is true for the extra binding and false for every indexed binding.
- Derive each answer within each outcome. A report binding needs neither its exact causes nor its [source position](#report-metadata). A [future child stream](streaming-compound-error-causes-plan.md#reports-in-prefix-and-ordered) could expose confirmed causes earlier within that same Error. It would take no further outer credit or repair slots.
- Ordered effects, copies and exit follow logical rank. A break at X in `u.concat(["X"],v)` suppresses the entire terminal effect even if a physical reader received the terminal first. The ordinary copy includes each reached report as a payload. A structural capture keeps the original gaps.

| Capture | Ordered result | Selection control |
| --- | --- | --- |
| `x = u.concat(["X"],v)` | `["X",compound(E,F)]` with X at 0 and the report at 1 | `x.slice(0,1)` retains E alone. `x.slice(-1)` retains F alone. Reversing x exchanges those answers. |
| Omit an insertion on each of `[A]` and `[B]`, then concatenate | `[A,B,compound(E,F)]` | E covers 0–1 and F covers 1–2. `[A].concat(u,v,[B])` has the same logical items but both contributions only at 1. |
| Add a broad omission G to x | `["X",compound(E,F,G)]` | A rear `slice(-1)` owes F and G. A prescribed sorting write spreads all three over both gaps. |
| `u.concat(["X"],u)` and `u.concat(u)` | `["X",E]` and `[E]` | The separated copies can survive different cuts. |
| The [split insertion](#an-insertion-creates-a-clean-interior) | `[A,X,B,E]` | `a.slice(1)` gives `[X,B,E]`. Its earliest gap is 1. The original keeps 0. |

**Reversal.** On `a = u.concat(["X"])` fail `a.splice!(badF,0,"lost")`. E at 0 and F over 0–1 give X,compound(E,F). Reversal moves E to 1, leaves F over both gaps and writes under D23. The count and logical items are unchanged. Reversing after repair moves the stored payload before X. Repairing after reversal appends it after X.

### Report metadata

**`loop.source.errorPosition`** gives the least occupied D26 gap l on the captured `ordered` version, including 0 or n. It counts indexed positions before the earliest possible interruption. The diagnostic can contain causes from other gaps and rejections with no position. A rejection sharing a leaf with U cannot remove this field by deduplication. Use `undefined` for a standalone rejection, an indexed item including a stored Error, or a `prefix` terminal. Complete refuses structural loss.

On a synthetic item `loop.source.length` is n. Source indexes, reverse indexes, first, last and present are `undefined`. The terminal on x has `loop.index0 = 1` and `loop.source.errorPosition = 0`. On `x.slice(-1)` both numbers are 1. The field describes the capture, never the Error object or each of its children. The [full source contract](array-iteration-views.md#captured-source-metadata) applies independently to each requested scalar.

- **Moving position.** On `b = ["B"]` issue `b.splice!(badE,0,"lost")`. In `[0].slice(0,K).concat(b)` credit `[0,3)` admits E immediately. Its position waits for 0 or 1 and rank for 1 or 2. Last and reverse index zero are known.
- **Fixed position.** On `["A","B"]` fail an insertion anywhere with E, then issue `splice!(1,K)`. Gap 0 survives. The terminal owes E at position 0 despite a variable length. A failed count supplies its own indexed marker. In [`u.flat(K)`](#flattening-and-depth) E, position 0, count and repair are ready.
- **Conditional role.** In the [zero-cell D30 control](array-scatter-assignment.md#iteration), one binding at rank 0 is certain while its position can be `undefined` or 0. A known rank or leaf cannot decide the field.
- **Late overflow.** In `u.concat(K,["X"])` with an open, potentially full K, the terminal needs a grant covering all possible successful ends. With a one-cell healthy K the terminal has rank 2, length 3, reverse index zero and position 0. With a full K the producer fails. Prepend `[0].slice(0,J)` on another run. Under full credit retain the terminal’s position pending on J, close, then let a full K prove overflow. The pending field fulfills with producer poison.

Apply [D12](array-rewrite-plan-claude.md#52-nodes) to each still-dependent field before arithmetic or comparison. Delivered fields, including established `undefined`, stand. A binding alone commits no pending field. Proof in the current transition precedes dependent work.

### Repair and capacity

**D3.** Reveal the selected baseline and clear the receiver’s D30 rejections. If U is present and n < M, append its Error at n as one ordinary present payload and consume all selected D26 supports. Retain every original index, hole, marker, flag, pending version and child. An indexed loss remains structural until corrected separately. A payload installed by repair carries no structural role. The view and any cursor progress are immaterial.

At n = M keep all supports and local evidence unchanged. No indexed cell moves or disappears. Clearing a rejection or own status can still write. An immediate repeat makes no further change. A later edit can free space, but only a later explicit repair can store remaining evidence. A successful `resize!(0)` and whole replacement keep their clearing rules.

**Publication.** Acknowledge a successful repair with `undefined` under [D3](array-rewrite-plan-claude.md#repair-of-a-pending-value). The structural write is certain when U and room are certain. Exact causes can remain pending in the new slot. Apply the same rule to a failed sort’s baseline and repair-and-call. Separate own-status clearing from a structural write on the underlying Array. Preserve earlier captures and answer the next command against the issued successor.

**Capacity controls.** Put E and F at opposite ends of n healthy cells. At n = M − 2 and M − 1 one slot suffices. At M a traversal still counts M + 1, a full ordinary Array copy would overflow, and repair retains U. Repeat at reduced M = 3 and native M with sparse cells, a pending cause, a rejection and independent status clearing. A gap never spends producer capacity. The stored payload occupies a real slot.

At M = 2, `x = u.concat(["X"],v)` repairs to `["X",compound(E,F)]`. Replacing slot 1 corrects both. To correct only one cause, select the appropriate side before repair. With `u.concat(["X","Y"],v)` the full Array retains E and F on repair. Deleting a slot leaves the width unchanged. Popping Y contracts the trailing gap to 1. The next explicit repair appends both causes after X. Reverse the full version first and repeat.

**Conditional identity.** At M = 2 take `a = u.concat(["A"],["B"].slice(0,K))` and `old = a`, then repair a. Acknowledgment, length 2 and `a[0] === "A"` are due now. K = 0 gives `["A",E]` and separates a from old. K = 1 leaves `["A","B"]` with E still at 0 and preserves identity. Rejection leaves an indexed marker in the second cell and also fills capacity. `[old].includes(a)` and `a[1]` wait. Check a parent with and without a separate status clear.

**Held positions.** Form `b = [0].slice(0,K).concat(v)`, grow to 1, write X at 0 and take `x = u.concat(b)`. F can be at 0 or 1. E stays at 0. Ordered count, repaired length, X at 0, the compound at 1 and Complete admission after repair are all decided immediately, even at M = 2. Replacing the appended slot restores health. Keep a query on the earlier version. A fresh slice of b can still need K.

**Conditional survival.** On fresh x with E at 0 and F at 1 issue `r = x.splice!(0,K)`, grow to 1 and write X at 0. Zero retains both causes, one transfers E and retains F, two transfers both. A failed count leaves the two gaps and a marker replaced by the assignment. X is ready. The terminal’s existence, `hasError(x)` and the repair write can still depend on K.

**An unfinished part.** If K can supply v or a healthy cell, both `u.concat(K)` and `u.concat(["X"],K)` owe E and may owe F. The intervening cell cannot release an exact terminal payload. A caller needing E independently can use the earlier capture of u. See [the feedback tradeoff](declined-optimizations.md).

### Scheduling with held inputs

Use the [early-answer rules](array-rewrite-plan-claude.md#516-early-answers-and-implementation-cost) before every handoff. Compare ready, synchronous, held, invalid and rejected inputs. Let a due answer release each held input. Order-dependent work cannot supply that release.

- **Unknown gap.** Take `a = [0].slice(0,K).concat(u)`, grow to 1 and write X at 0. Every outcome orders X,E. Grant `[0,1)` admits X. Widening to `[0,2)` admits E. Both ranks and last flags are known. Only E’s source position waits for gap 0 or 1. A break at X suppresses E’s effect.
- **Unknown causes.** In [repair before selecting the cause](#repair-before-selecting-the-cause) a guaranteed terminal has a binding even though no leaf is guaranteed. In the [optional G example](#only-selected-members-can-delay-exact-reporting) E and F are confirmed before exact reporting.
- **Open append.** With x and a healthy issuer able to append zero or one cell, X is at 0. Report rank 1 or 2 and total length wait for append or seal. Grant `[0,3)` covers both ranks. A possible whole-scope failure keeps its own gate. Close one of two readers, replace the owner and verify captured fields on both.

#### Terminal delivery

**D13, D26, D33.** For `[first,end)` the outstanding terminal is due when every live outcome has U or R and satisfies `first ≤ n < end`. Run this test in the same outcome as the indexed width. No countdown of preceding gaps is needed. A certified jump past n skips the terminal in that outcome. Ordinary trimming, widening, settlement and closing never reissue a binding. Each eligible binding uses one pull and one credit. An unfinished payload or field uses no extra credit.

Use the [fixed-slot and survivor rules](array-iteration-views.md#fixed-slots-and-moving-occurrences) independently, including after crossing out delivered items and certified skips. When both kinds are eligible either can arrive first. Continue on subsequent pulls. Exhaustion needs source end and no remaining item. Preserve already issued fields and an outstanding pull after close. Apply [body pacing](../iterate-plan.md#bounded-window-iteration) independently of logical effects.

**Moving prefix and evidence.** With empty u, v and w carrying E, F and G respectively, run

```text
s = [0].slice(0,K).concat(u,["A"],v,["B"],w,["C"]).slice(1,3)
s.fill!("X")
t = ["p"].slice(0,J).concat(s)
```

For s, K = 0 gives X,X,compound(F,G). K = 1 or rejection gives X,X,compound(E,F). Count 3 and position 0 are ready. For t, the prefix has zero or one indexed item. While both controls are held, two credits can admit indexed work. Even three cannot guarantee the terminal. Widen to four. Offer one terminal at rank 2 or 3 with position 0 or 1, known last, and F confirmed. Let the binding release K. Repeat with J first, starting wide, a pending fill value, two readers, close, a full copy and early exit. Never rebind the terminal when a cause settles.

**Certified jumps.** Issue `p = ["A"]`, `p.splice!(K,0,"X")` and `a = p.concat(v)`. Success gives X,A,F or A,X,F. Rejection gives A,compound(E,F). Full credit `[0,3)` admits a terminal while K is held. A fresh `[2,3)` cannot guarantee it because rejection puts it below 2. After success it is due in that grant. After rejection the cursor has reached the end.

**Independent causes.** Let `a = u.concat(["A"].slice(0,J),["B"].slice(0,K),v,["X"]).slice(-3,3)`. Grant four credits. F is certain, E conditional. At length 3 the rear start falls after gap 0 and excludes E. At shorter lengths it falls before the front.

| J | K | Logical sequence | Terminal rank | Earliest gap |
| --- | --- | --- | ---: | ---: |
| 0 | 0 | X,compound(E,F) | 1 | 0 |
| 0 | 1 | B,X,compound(E,F) | 2 | 0 |
| 1 | 0 | A,X,compound(E,F) | 2 | 0 |
| 1 | 1 | A,B,X,F | 3 | 2 |

A zero for either control proves both causes immediately. A one leaves the other control relevant. A rejected one-cell cut contributes a separate indexed loss. Retain the report’s remaining membership tests and confirmed causes through close. L0 checks the same binding across all completions, refinements, grants and skips. Reject a duplicate, a premature exact diagnostic, or a wait on the report before an eligible cell.

### Rejoining selections and repeated inputs

Apply the independent expansion rule. Each input brings the support and uses selected on its own capture. A private split can rejoin its fragments. Neither an earlier capture nor its diagnostic changes. No ancestry test is needed for complementary copies.

[D30](array-scatter-assignment.md#positions-and-consumers) leaves no hypothetical target for expansion to choose. Transfer surviving slot state with the selected data. Retain actual pending selectors under their original delivery dependencies. A separate expansion of the contents never duplicates an operation rejected on the container.

Use `a = ["A"].concat(u,["B"])` with the [empty Scatter fixture](#why-splits-are-necessary) carrying E at the sole seam. For each pair issue `left.concat(right)`. The two inputs cover the indexed cells once. The four combinations differ in which cuts also take the seam.

| Left | Right | Selections including the seam | Whole report and shallow repair |
| --- | --- | ---: | --- |
| `a.slice(0,1)` | `a.slice(-1)` | 0 | Healthy, unchanged `["A","B"]` |
| `a.slice(0,1)` | `a.slice(1)` | 1 | E once, `["A","B",E]` |
| `a.slice(0,-1)` | `a.slice(-1)` | 1 | E once, `["A","B",E]` |
| `a.slice(0,-1)` | `a.slice(1)` | 2 | E once, `["A","B",E]` |

Start instead with `["A","B"]` and omit an insertion at a failed start. In `a.slice(0,1).concat(a.slice(1))` the first part retains gap 0 and the second retains 1 and 2. Both the original and the rejoined version order A,B,E and repair to `["A","B",E]`. A fresh cut must still have a witness at each retained location. The last row of the table has E only at 1.

**Outer boundary control.** For `a = ["X"].concat(u)` compare `a.slice(0,K).concat(a.slice(K))` at K = 0, 1 and 2. The indexed result is always X. Each of these valid partitions orders X,E with one report. At 1 only the zero-cell right slice takes the trailing gap. At 2 only the left takes it. A zero-cell `slice(1,1)` would exclude it. Compare these decided calls separately. Two held argument positions cannot assume the other position’s conversion or success.

**Independent cuts.** Two consecutive slices meeting on the same side of a gap partition that segment’s tokens exactly. This does not authorize fusing issued commands. Each selection retains its own input, effects and controls.

- With broad E on `["X","X"]`, pair `L = a.slice(0,1)` with either `a.slice(1)` or `a.slice(0,-1)`. Both right inputs have X and local gaps 0–1. Both joins owe E once. No test of common ancestry changes their answers.
- With broad E on `["A","B"]`, capture L, issue `a.fill!("B",1,K)`, then form `L.concat(a.slice(1))`. K = 1 writes nothing and K = 2 writes the same B. Require count 3 while K is held, including the failed-fill outcome. A payload change has its own dependency.
- Compare both results of [partition before contraction](#partition-before-contraction). A broad support can have witnesses on both versions. A singleton selected on one side cannot be duplicated by contraction.
- In the [split insertion](#an-insertion-creates-a-clean-interior), join the three slices at cuts 1 and 2. The middle X is healthy. Substituting `["X"]` leaves the same terminal E. Test both associations, direct expansion and `flat(1)`. Preserve the method’s identity, hole and effect rules. Never retain cut ancestry for recognition.

**Equivalence criterion.** Ordinary values and effects follow the supported sequential JavaScript operations. JavaScript has no unplaced interruption or structural repair. For a failed step the independent sequential execution first applies Cascada’s specified recovery. Every observation and subsequent edit uses that version. Run this same program with deferred inputs. Compare against its own all-ready execution, including the same issued cuts and multiplicities. A rewrite into a different sequence of commands is a separate claim requiring its own proof.

## Traversal and repair on the same capture

The following laws determine which item occupies a rank, which causes it carries and which observations can finish while boundaries are pending. The [engine’s rank lookup](array-engine-architecture.md#counts-and-rank-lookup) implements these laws.

### One ordered projection

For a decided alternative put `u = Number(U is present)`, `r = Number(R is present)` and `t = Number(u && n < M)`.

- Traversal has length `n + max(u,r)`. Below n use the indexed item at the same rank. At n use the combined terminal if present. A window restricts that fixed sequence. A slice clips and rebases supports on its own result before computing any terminal.
- Shallow repair after baseline selection yields indexed length `n + t`, unplaced presence `u − t` and no rejection. If t is one, address n holds the ordinary U payload. Every earlier address remains unchanged. If t is zero, every gap stays where it was. No partial translation or cause subtraction is involved.
- Relative to the accessible baseline with R cleared, ordered items, ranks and count agree before and after repair. With R present the last item can lose leaves or disappear. The maximum logical length is M + 1 and all counts fit exactly in a Number. Never cap that count at M.

**Expansion.** Add indexed lengths. Union selected structural uses after translation, even for zero-width inputs. An expanded operand contributes no receiver rejection. Joining a one-cell Array with E over 0–1 to v gives cell,compound(E,F). With E only at 1 the values agree but the earliest gap changes. For k two-cell children with leading losses and outer singleton losses before those children, `flat(1)` maps both sets to 0,2,…,2(k−1). One terminal includes every selected cause. A local cut still needs exactly the selected uses.

**Clean interior.** Give w the empty shape of u with cause G. In `r = u.concat([w.concat(["A"]),"B"],v).flat(1)` the outer gaps are 0 and 2. The child adds G at 0. Expect A,B,compound(E,F,G) and a clean `r.slice(1,2)` containing B. An extra copy of u between the two outer cells makes that selection owe E.

### Pending selections and release

Evaluate the requested interval, support, width, evidence and effects together in each live outcome. An interruption can be guaranteed even when no particular cause is guaranteed. Decide Boolean status, exact causes, the terminal binding, each field and permission to run a body independently under [§5.16](array-rewrite-plan-claude.md#516-early-answers-and-implementation-cost). Let each due answer release the held input.

Keep a needed rear distance usable before total length settles. A sorting write can discard older locations while retaining their causes. Covering all indexed values need not eliminate any gaps. A tiny retained selection must release excluded inputs when their last use ends. Test the [one-cell cases](#cuts-select-cells-and-gaps-separately) in both delivery orders.

**Pending repair coordinates.** Take `z = u.concat(["A","B"])` and double with `z = z.concat(z)` twice. Occupied gaps are 0, 2, 4, 6. For `a = z.slice(0,K)` followed by repair with room, integer K from 0 to 8 gives lengths `0,2,3,4,5,6,7,8,9`. Zero selects no gap. Every positive K retains E once. After `a.push!("T")`, `a.at(-1)` gives T now. Check the next selection and reversal, rejection and both delivery orders with a held cell, before and after collapse.

A clean gap query does not discharge a [producer’s capacity obligation](data-limitations.md#array-capacity). On late proof honor committed effects and independent uses of the same input. See [pending cuts and release](array-engine-architecture.md#pending-cuts-and-release) for the engine checks.

## Work and release cases

These examples exercise the same observable rules over short and long edit histories. The [proposed storage](array-engine-scatter-storage.md#questions-to-resolve-before-choosing-storage) must preserve every outcome within the [work bounds](work-bounds.md#controlled-array-work).

### Sharing through edits and captures

**Local causes.** A later addition cannot acquire an earlier local failure. Contraction cannot charge that failure to an occurrence that never owned it. Check both sides of a contraction and independent histories.

- Start with `["X"]`. Fail `splice!(badE0,0,"a")`, then `splice!(1,badF)`. Prepend H and fail `splice!(badE1,0,"b")`. Gap 0 owes E1 alone. Gap 2 owes E0, F and E1. At M = 3 repair appends all three causes after H,X. Sort the one-cell version just after F on a separate branch. Now `slice(0,1)` owes E0 and F.
- Fail the first insertion on `["X"]`, prepend H, append T and fail the second insertion. E0 covers {1,2} and E1 covers {0,1,2,3}. Fail `splice!(3,badF)`, then pop T. Gaps 2 and 3 meet. Only E1 owned F. The front selection through gap 1 excludes F. The rear includes it.
- Start with `["A","B"]`, fail an insertion over both cells with E, fail `splice!(2,badF)`, append C, concatenate an empty contribution G and pop C. At M = 3 repair appends compound(E,F,G). Overwriting that slot discharges all three. Repeat with common diagnostic identities.

**Check the join.** Start from `a = u.concat(["X"],v)` and fail `a.splice!(badH,0,"lost")` with a distinct H. The two gaps carry {E,H} and {F,H}. Capture `right = a.slice(-1)`. Then `removed = a.splice!(0,1)` selects {E,H}. The empty receiver now has only {F,H}, as does right on its trailing gap. In a separate run `pop!()` returns X and contracts **both** gaps into {E,F,H}. Repeat with [optional G](#only-selected-members-can-delay-exact-reporting) at the front. Only the removed output needs K for its exact report. Repeat with u on both ends. The two u expansions choose different starts before contraction and one common start afterwards. Drop one use at a time.

**Why sharing matters.** Start with N positions. At steps s = 1…N add a distinct full-range failure, then insert one cell before the tied interruption at `2s − 1`. Failure s ends with N − s + 2 fragments, for `N(N + 3)/2` logical fragments. At N = 1,024 these are 525,824 fragments on 2,048 distinct endpoint pairs. A prior scan of grouped records still visited 1,048,576 records across those edits. Check that full-range additions, shifts and reversal avoid rebuilding all runs, and that repeated expansion of an empty source stays compact.

**Fixed indexed size.** With empty u and v carrying E and F start with `a = ["X"]`. Repeat `a = u.concat(a,v)` and `a.splice!(badH,0,"lost")` with the same H. The supports are {0}, {1} and {0,1}. Front and rear selections retain E,H and F,H respectively. The whole gives X,compound(E,F,H). At N = 1,024 enumerating all matching occurrences after each edit would take 3,673,600 visits. Check N and 2N. Require compact live evidence with fixed leaves and no rescans of accumulated history. Retain one capture, verify it separately and release it.

**Many occupied gaps.** Repeat `z = z.concat(z)` from `z = u.concat(["X"],u)`. All n + 1 gaps are occupied. One terminal E at rank n has position 0. After 31 doublings n is 2³¹ and count is 2³¹ + 1. Repair appends E. Use symbolic repetition for count, first credit then close, terminal rank and repair. At smaller N and 2N drain and repair too. Reject work proportional to logical extent for compact observations or a single credit. Contrast repeated zero-cell expansion.

**Growing support.** From `a = []` repeat `a.unshift!("X")`, `a.splice!(badE,0,"lost")` and `a.loopLength()` N times with the same E. Supports are `[j,N]` for j = 0…N − 1. Count N + 1, terminal rank N, position 0 and E as the only leaf hold in either orientation. At N = 1,024 and 2,048 the N logical intervals cover 525,824 and 2,100,224 occurrence–gap pairs. Never enumerate those pairs for a count. Measure per-step counts, credit then close, requested fields, reversal and release with a retained then dropped capture.

**Mixed histories.** Build independent a and b by the growing sequence with distinct causes. Join `c = a.concat(b)`. Repeat an insertion before an interior tie, a fresh full-range omission and `c.loopLength()` N times. Vary the cut across the seam and both interiors. Join two copies of c and add another omission over both. Alternate reversal, clipping, splice and its two successors, then repair with one free slot or none. Check small prefixes against the token walk. At N and 2N measure visits, allocations, uses, wakeups and release separately for count, a rank, position, credit, full traversal and repair.

**Containment after projection.** A new H over every gap contains every older support on that version. A common restriction or gap map preserves inclusion even when one gap has several images. If H survives, its earliest gap is no later than any surviving older gap. Retain H wherever it can be selected. A later append, growth failure or expansion can add independent uses outside it. Check alternating `concat`, full failures, reversal and cutouts as well as [coincident outer and child evidence](#one-ordered-projection).

### Local causes away from the first gap

**Phase 2 workload.** Start with empty Scatter `a`. For i from 1 through N use an ordinary failed start with cause Eᵢ and an ordinary failed count with cause Fᵢ. All Eᵢ are distinct. Run once with distinct Fᵢ and once with one shared F, separate from the Eᵢ.

```text
a.unshift!("X")
a.splice!(badE_i, 0, "lost")
a.splice!(i, badF_i)
```

The last edit can remove only the terminal gap. Its failure adds Fᵢ there to each occurrence then present. Each prepend moves that gap to the new end. Eᵢ survives over [N − i,N]. For N = 2 the terminal owes E₁, E₂, F₁ and F₂. The front cut `a.slice(0,N)` excludes gap N. All N E causes survive and all F uses disappear. A full `a.slice()` retains them.

Compare small cases with the [explicit token walk](#one-ordinary-array-as-a-reference). At N = 1,024 and 2,048 measure construction, count, position, one credit, drain and forcing the diagnostic separately. The terminal has 2N distinct leaves with distinct F and N + 1 with shared F. Avoid enumerating N(N+1)/2 local memberships. Keep the clip, drop the original and full copies or reports, and check release. Repeat with an earlier capture held and then released.

### Patterned starts through flat and repair

**Phase 2 workload.** Even when all indexed values agree, successive expansions can make the starts expensive to represent. Use the [singleton u](#why-splits-are-necessary) with an ordinary ready P. Let `X = "X"`, `zero = [X]` and `one = u.concat([X])`. Each mask is an Array of L **stored children** built by joining `[zero]` and `[one]`. Start `a` with L copies of X. For each mask in order run

```text
a = a.concat(mask)
a.copyWithin!(0,L,2*L)
a = a.slice(0,L).flat(1)
```

The overwrite preserves receiver gaps. Each child emits one X. Every `one` adds evidence at its output offset. At L = 4 place `one` at {0,1,3}, then repeat the mask or use {0,2,3}. Both give four Xs, ordered count 5 and repair to `[X,X,X,X,E]`. Only the latter owes E in `slice(2,3)` before repair. With only `zero` children both lengths are 4.

Use `L = d × 2^d`. Mask j puts `one` in column j of block b exactly when bit j of b is set, low bit first. For each j double a clean block and a block marked only at j to make 2^j copies each. Join in that order and double the period to fill L. Build a by doubling too. O(d²) shared joins describe L/2 occupied gaps. A full repair appends one E.

At d = 2, 4, 8 and 12 compare with an explicit walk. On a separate copy add M − L clean holes, verify that repair retains every gap, then shrink to L and repair again. Compare every position with direct repair. The trailing gap L was clean.

At d = 26 use symbolic repetition and sampled ranks. The largest intermediate `2L = 3,489,660,928` and repaired length `L + 1 = 1,744,830,465` fit. Count visits, allocations and references for each `flat`, a count, one credit then close, repair, collapse and publication. Compare cold and repeated reads of the stored Error and its neighbor, a slice, reversal and overwrite. With distinct causes a two-column cut before repair keeps only the selected uses. Taking the stored Error after repair retains its whole diagnostic. Drop earlier captures and check release.

#### Overlapping starts

Run the same edits with L = 2^d and one mask per clause of a Boolean formula. Index b encodes a truth assignment. Put `one` where a clause fails. For each mask start with `[one]`. Double for a free bit. For a required bit pair the current block with an equally long clean block in the indicated order. Share clean doublings. For even d compare paired high and low bits using opposite mismatch masks, then masks for each individual set bit. At d = 30 the largest intermediate has 2³¹ positions and both nonempty patterns give count and repaired length 1,073,741,825.

**Irregular overlaps.** Repeat at d = 14, 18, 22, 26 and 30 with 3d masks each fixing three distinct bits. Reset `s = 23`. Each draw updates `s = (Math.imul(s,1664525) + 1013904223) >>> 0` and returns s. Use `Math.floor(d * draw() / 2**32)` for an index and `draw() >>> 31` for its value. Discard both draws if the index was already used. Preserve mask order. Compare shared E with distinct leaves per mask.

| d | 14 | 18 | 22 | 26 | 30 |
| --- | --- | --- | --- | --- | --- |
| Ordered count and repaired length | 16,385 | 262,145 | 4,194,305 | 67,108,865 | 1,073,741,825 |

Each mask has a witness. Test points directly against the bit conditions, including reversal and cuts. Check every position at small d. At scale derive the earliest gap from the earliest witness in each input. A terminal needs presence and the selected causes. Counting distinct marked positions would also count assignments satisfying the formula by subtraction. That work has no remaining consumer. Check that the [implementation](array-engine-architecture.md#counts-and-rank-lookup) preserves sharing during construction and avoids that count even for full repair.

### Look up source gaps from a requested result

Each selected gap must have a witness in the captured source. Exclude removed gaps before combining the surviving causes. A contiguous request can have disconnected witnesses. A repair append consumes all D26 support on that version. See the [inverse lookup algorithm](array-engine-scatter-storage.md#inverse-gap-lookup).

- **Disjoint selection.** `splice!(1,1)` on three indexed cells removes gap 1. All the successor gaps together reach {0,2,3}. A contribution on gap 1 alone disappears from the receiver and belongs to the removed Array. A zero-count insertion removes no gap.
- At M = 2 start with `x = ["X"].concat(v)` and issue `x.splice!(badE,0,"lost")`. E covers 0–1 and F covers 1. Before repair the rear slice takes both causes and the front takes E. After repair `["X",compound(E,F)]` has no gaps. Both directions see the stored payload at 1. Overwriting it clears both. Repeat with u in place of v and check a single E. Compare cold and cached queries before and after collapse.
- **Two repairs.** At M = 3 take `u.concat(["A"],v,["B"],w,["C"])` with singleton causes E,F,G. First repair retains all three gaps. `splice!(0,1)` transfers E with A and leaves F at 0 and G at 1 on `[B,C]`. A second repair yields `[B,C,compound(F,G)]`. Reverse just before the second repair and expect `[C,B,compound(F,G)]`. Retain the prior captures and repeat with equal leaves and held controls.
- [Insertion before compression](array-rewrite-plan-claude.md#scatter-deletion-recovery). Take `a = [A].concat(u,[B])` and issue `r = a.splice!(-2,K,"M")`. Every valid count puts M before E whenever E survives. On failure F, M follows the original gap 0. Gap 1 moves to 2 inside the displaced [1,3) run, so E reaches {1,2}. Indexed data is `["M",marker(F)]` and r reports F. `slice(0,1)` is healthy and admits Complete even while K is held. On failure `slice(-2,-1)` takes M with E at gap 1. Repair gives `["M",marker(F),E]`. Repeat at start 0. On `u.concat([A,B])` start −2 leaves E before M and the front slice owes E. Start 0 excludes it. Check the dense copy and the unchanged earlier capture.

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
- Change the second start to −1 on the failed branch. The same indexed cells now have E at 0, 1 and 3. Exact selection retains E at local gap 0. Repair gives `["X",E]` and the append leaves `["X",E,"T"]`.
- On two copies after the front insertion, compare `a.splice!(3,1,"T")` after repair with `a.push!("T")` without repair. Both give indexed `["A","X","B","T"]`. The splice replaces the stored E and export succeeds. The push leaves E unplaced and export reports it. Neither changes `old` or `first`.

### Repair before selecting the cause

Use empty Scatter u and v with E and F from the [singleton fixture](#why-splits-are-necessary). Issue these commands while K is held.

```text
s = [0].slice(0,K).concat(u,["A"],v,["B"]).slice(1,2)
s.fill!("X")
old = s
repair(s)
fixed = s
s[1] = "T"
```

K = 0 selects F at gap 0. K = 1 or failure selects E there. A failed prefix marker lies outside the selection. One interruption is certain yet neither cause is certain. Require `hasError(old)` true, `old.loopLength()` 2, the repair write, `fixed.length` 2, `[old].includes(fixed)` false and export of s as `["X","T"]` while K is held. Let that export release K. `getErrors(old)` and `fixed[1]` wait. Use the actual prefix alternatives or a coverage proof.

Omit v. K = 0 gives no interruption and repair preserves identity. The assignment at 1 now misses, leaving `["X"]` with a rejection. K = 1 gives `["X","T"]`. The export and write decision wait. Check invalid K, synchronous rejection and late delivery after owner replacement. Compare old captures before and after collapse.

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
| Logical delivery | `x.loopLength()` is 2. Expect X then [one terminal](#one-terminal-report) combining E and F. A break at X suppresses its effects. Check either physical order under full credit, a pending diagnostic, [metadata](#report-metadata), a copy and correction of the appended payload. |

**Same ordered loop, different indexed observations.** At M = 2 retain x before and after `repair(x)`. Both loops traverse X,compound(E,F) and both versions owe E and F to `getErrors` and deep export.

| Request | Before repair | After repair |
| --- | --- | --- |
| `length`, `at(0)` | 1, X | 2, X |
| `includes("X")`, `indexOf("X")`, `lastIndexOf("X")` | true, 0, 0 | true, 0, compound(E,F) under D18 |
| `complete` loop | Refuses with E and F | Admits X and the payload |
| `prefix` loop | One terminal compound(E,F) | X, stored compound(E,F) |
| `join(P)` with P held | E and F now | Wait for P. A successful separator gives E and F. A failed separator gives its own failure alone. |
| Final `ordered` item | `errorPosition` 0, no source index | `errorPosition` undefined, source index 1, present |

Retain both versions through a nested handoff. Issue a native call with each version as an argument. Both exports fail and neither invokes the host. Correct each owner independently and require one call per fresh healthy argument.

Run the table of routes again with the original `x` in a held parent, a captured old version and a fresh receiver. Use [optional G](#only-selected-members-can-delay-exact-reporting) at gap 0. A right selection excludes it, a whole report still needs K and a definite identity hit ignores it. Then use F itself in place of G. Sharing a leaf across roles cannot make a discarded occurrence survive. Check the [native argument boundary](run.md) separately from controlled method consumption. Test both directions of the handoff with and without a subsequent correction. Only declared effects, observable writes, membership and answer deadlines matter. Physical inspection order is not an observable.

The [earlier model and incumbent evidence](array-rewrite-history.md#scatter-evidence-through-v102) records the policies in force during those checks. Run the current selection and recovery cases independently.

## Decision and acceptance

Apply the [D30 acceptance cases](array-scatter-assignment.md#progress-and-verification) beside these checks. Pair an ordinary interior F with a failed key E. Pair an ordinary terminal F with a bounds rejection R. Repeat with a shared leaf, before and after append, reversal, transfer, shallow repair and reset. Run [D31](array-method-additions.md#required-checkpoints) over the same tagged gaps, including count zero, exact fit from each side, overrun, a failed growth before an append, a trim to zero and a rear search miss. Compare [failed ordinary and counted selections](#failed-slice-selection) over all front and rear cuts, omitted controls, infinities, mixed local causes and a second cut. Verify failure certainty separately from exact evidence.

**D26 uses exact intersection with independently anchored cuts, the [structural write rule](#writes-and-identity) and [one terminal report](#one-terminal-report).** Keep D11 markers, the explicit length cut and [D33 views](array-iteration-views.md).

1. **Prove membership both ways.** Use the [native tag check](#one-ordinary-array-as-a-reference) and small independent token walks. Check every selected contribution’s witness and every retained gap’s rebased location, role and causes after the next edit. Include zero-cell choices, gap-only failures, repeated drains, both anchors, sorting, contraction, splits and a second cut. Mutate the model to lose a singleton, duplicate a transferred gap, spread a local cause, contract through a static cut, prepend the repair payload, retain a spent gap, drop evidence at capacity or count a terminal per gap.
2. **Check determinism and waits.** Compare ready, synchronous, held, never-settling, invalid and rejected inputs in either order. Check [scheduling](#scheduling-with-held-inputs), [terminal delivery](#terminal-delivery), conditional repair, increasing grants, jumps, closure, the independent tail and [sequential equivalence](#sequential-equivalence-through-recovery). Separate failure certainty, causes, permission to run a body, identity and effects. Detect duplicate delivery on widening, a rank mistaken for a gap, a position inferred from R alone and missing or premature effects.
3. **Verify work bounds.** Exercise [fragmentation and independent joins](#sharing-through-edits-and-captures), [local causes](#local-causes-away-from-the-first-gap), [patterned supports](#patterned-starts-through-flat-and-repair), two repairs, repeated zero-cell expansion and [pending cuts after overwrite](array-rewrite-plan-claude.md#57-work-l2-indexes-and-collapse). Charge visits, allocations, subscriptions, wakeups and release separately for counting, one credit then close, a full loop, each field and repair. Reject avoidable quadratic history, expansion by numeric extent, extra traversal of healthy Arrays or retention of excluded evidence.

Use the [existing phases](array-rewrite-plan-claude.md#7-phases) and original cases. Gate A retains the two-output split, the held cursor with moving terminal rank and the collapse check `r = u.splice!(0)`. Both lengths stay zero. Only r and the old capture owe E. The current owner and second drain are healthy. Later phases check live transfer, incremental work, public effects and release. Ship one Scatter policy.
