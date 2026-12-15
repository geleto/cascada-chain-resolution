# Scatter Arrays — unplaced Errors, iteration and repair

**Scatter contract, 15 December 2026.** [Plan v106](array-rewrite-plan-claude.md#protected-ends) and [window contract v88](array-uncertainty-window.md#35-other-modes) use this revision of D26, including the pilot. The [ordered projection](#one-ordered-projection) serves traversal and repair. Synthesized reports bind [by ordinal](#ordinal-delivery) and expose [three optional numbers](#report-metadata). Exact fragments stay private. This file specifies the gap operations and independent acceptance cases. This revision supersedes v102’s empty-selection exception and retention of all gaps after a successful splice. The **v97 aggregate** below is the superseded selection rule at `acd4855`. v98 introduced exact selection. Its single report at the last gap is superseded by [reports at first gaps](#reporting-at-the-first-surviving-gap). [Capacity-limited repair](#repair-and-capacity) now retains groups that do not fit. The kernel at `acd4855` implements none of these revisions of D26.

**Scope.** D26 describes structural gaps. [D30, indexed assignment](array-scatter-assignment.md) preserves length. A failed key marks existing slots. A write with no destination records a rejection on the Array version. The loop can report it at the end. Only the [traversal projection](array-scatter-assignment.md#iteration) combines that evidence with an ordinary terminal group. All gap formulas and invariants below use ordinary D26 inputs unless explicitly extended for traversal. [D31](array-method-additions.md) uses these same gap operations for counted extraction, directional resize and the full backward search.

**Correctness guarantee.** For each unplaced contribution, preserve exactly the gaps where it can interrupt the recovered order. An extraction, including one with zero indexed cells, inherits that contribution if and only if its cuts enclose at least one such gap. Keep only the enclosed possibilities, rebased to the result. A successful splice leaves exactly the complementary gaps on the receiver before contraction. Every reported unplaced cause needs a witness in the selection. Carry the surviving fragments into the next edit and apply its own removal and recovery rules.

**Determinism.** The issued operations and their outcomes determine those gaps. Ready inputs, synchronous delivery and either settlement order give the same membership, subject to the existing [D12 commitment rule](array-rewrite-plan-claude.md#52-nodes). Storage splits, collapse, cached projections, query order and physical sharing cannot change it. v97 also gives deterministic answers. Its aggregate can include a cause at a gap that cause cannot reach.

**Recovery is observable.** A spurious interruption can make `repair` insert an Error into a clean selection. A lost interruption can make a partial correction look complete. Check [sequential equivalence through recovery](#sequential-equivalence-through-recovery) across failures, corrections and subsequent edits.

Use [one private range container](#one-storage-design) behind Scatter. Exact membership is required even where it requires a wait. Derive [reports by first gap](#reporting-at-the-first-surviving-gap), one shallow repair and one window on conversion. Exactness applies to the specified recovery maps. Ranking deliberately resets possible locations and a window conversion can discard distinctions. A clean selection makes no claim about the values a hypothetical successful program would have produced.

## Why splits are necessary

Programs use the plan’s Array notation and distinct failure causes E, F and G unless stated otherwise. `badE` is a failed required input with cause E. Bare Arrays start in Scatter. Use independent captures for mutating controls.

For a Scatter-only singleton fixture, start with `u = ["seed"]`, issue `u.splice!(badE,0,P)`, then `u.pop!()`. The omitted item contributes allowance one without consuming P. Removing the sole indexed cell returns "seed" and leaves E at gap 0. Construct v similarly with F. Neither fixture depends on a conversion.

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

**Why endpoints cannot decide this.** Start a second Array at `["A","X","B"]` and fail the same insertion with the same E **after** X is present. Both histories have the same indexed cells, extreme gaps 0 and 3, one cause and allowance one. In the second history E can occupy gap 1. Its front slice must report E. In the first history E cannot occupy gap 1. Its front slice must be healthy. Even one enclosing interval per cause loses the distinction. This is visible with every input ready.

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

```text
u = [P].asStream().slice(0, badE).asScatter()  // P held, possible member G
v = [0].asStream().slice(0, badF).asScatter()
a = u.concat(["X"], v)                         // gap 0 has E, gap 1 has F
left = a.slice(0, 1)
right = a.slice(-1)
```

The left slice retains E at gap 0 and the right retains F at gap 1 of its result. Both prove failure immediately. P can add member evidence only to the left. Complete refuses left with E and right with F without waiting for P, since the possible member G cannot affect admission.

On the left, `getErrors`, a full miss on `includes("absent")` and export owe E and also G if P rejects with G. Their complete reports still need P. On the right they finish with F immediately, even if P never settles. The original a keeps both contributions. Verify that excluding P from right neither subscribes on its behalf nor cancels a live use on left.

On the whole a the reports are E before X and F after X. Only the first diagnostic depends on P. A full count of 3, the second report and both insertion positions on repair are already determined. With sufficient credit the scheduler can deliver F independently. Ordered effects still honor an earlier exit.

### Capacity can change downstream

Take the clean front slice from the first example. v97 clamps E to both edges of the one-cell result. Converting to Stream absorbs X into a window, with zero indexed cells. Exact selection keeps X healthy and converting retains one indexed cell. Thus `front.asStream().concat(full)` with a sparse Array of length `0xffffffff` fits under v97 with a window and fails with `ArrayCapacityExceeded` under finer selection. At one less position both fit. This follows [D12](array-rewrite-plan-claude.md#52-nodes). No gap itself consumes capacity. A comparison on one selection cannot prove that all later programs have fewer failures.

## Scatter selection and movement

### One range per unplaced contribution, split as needed

On a Scatter version with n indexed positions there are n + 1 gaps, numbered 0 through n. The support of one structural contribution is a set of these integer gaps. Its logical records are closed ranges `[lo,hi]` with a shared contribution reference. Split, trim and coalesce adjacent or overlapping fragments of the **same occurrence**. An omitted insertion of three items has one support and allowance three. A compound failure does not produce one spatial record per child. Contributions can overlap, and two distinct contributions can share their diagnostic.

- **New evidence.** Apply [D17 and recovery](array-rewrite-plan-claude.md#order-of-evaluation) first. An effective failed insertion start with supplied items adds `[0,n]` on the recovered indexed receiver, even when deletion also left markers. Count surviving indexed positions after deletion recovery. Omitted payloads give no independent cause or wait. A failed count at an established start uses deletion recovery, including [a failure affecting only a gap](#when-only-a-gap-can-change). A pure deletion introduces no new occurrence.

- **Directional resize (D31).** A failed effective growth adds one occurrence at the pre-edit terminal gap n. Its allowance is `M−n` for `growTo!` and M for `growBy!`. Apply [D17 before recovery](array-method-additions.md#failed-resize). A failed effective trim marks the existing candidates for loss. It leaves the old gaps and adds no occurrence.
- **Singletons.** `[g,g]` is a real interruption at one gap, occupying zero cells. Create one at the retained prefix length when translating a window and at 0 for an effective failed static length on empty Scatter. Keep an independent allowance, possibly unknown. Splitting, clipping, contraction or combining empty parts can also leave a singleton. A set with no ranges is clean. A gap with no indexed cells can survive in a capture.
- **Indexed Errors.** Keep D11’s one indexed loss marker for a missing part or failed producer first recovered by Scatter at an established boundary. Keep the D26 rules for nonempty static length failures, failed deletes, known-destination writes, flags, payloads and sparse deletion. An indexed marker already occupies one position. It can be overwritten or removed. Replacing it with a singleton would change indexing, capacity, overwrite, delivery and repair. These failures do not add a new kind of gap.

For `a[badE] = v` use [D30](array-scatter-assignment.md#failed-final-key), including on an empty receiver. A direct overwrite clears the covered destination. Replacing positions preserves independent interruptions and cannot acknowledge a rejected operation. Neither failure adds a D26 allowance.

### Cuts select cells and gaps separately

Use the [same issued cut](array-rewrite-plan-claude.md#shared-edit-description) on the **pre-edit** version. Think of the order `gap 0, cell 0, gap 1, …, cell n−1, gap n`. This is an oracle, never a request to allocate a token per position. Where a cut falls relative to its tied gap also determines which side an insertion takes.

1. Use the method’s ordinary conversions and defaults. Keep the two cuts i and j independently, including their original sides. Select indexed cells in `[i,j)` and select gaps separately, even when `i = j`. A full handoff keeps every gap.
2. The left cut includes gap i if it falls **before** the gap. The right cut includes gap j if it falls **after** the gap. All strictly interior gaps qualify. Equivalently query the closed interval `[i + afterLeft, j − beforeRight]` with each flag interpreted as 0 or 1. An interval with lower endpoint above its upper endpoint selects no gap. At equal coordinates only a cut from before to after encloses that one gap. Never move an earlier right cut forward to the left cut.
3. Intersect **each fragment** with that interval. Drop empty intersections and subtract i from each surviving endpoint. Preserve the occurrence’s whole allowance if any fragment survives. Never clamp an excluded gap onto a new edge. A second selection starts from the trimmed version. A direct search just folds the matching evidence.

| Request | Position of the cut before clipping away the anchor |
| --- | --- |
| `slice` start or end | A converted front distance in `[0,n]` is before the gap. A rear start or end in `[−n,0)` is after the gap. Zero includes −0. Strictly before the front falls before gap 0. Strictly past the back falls after gap n. The rule includes infinities. Omitted or undefined start means before gap 0. Omitted or undefined end means after gap n. |
| `sliceCount` | Keep the slice start side even on an indexed-empty source. Advance by the [requested count](array-method-additions.md#counted-cuts-in-scatter), retaining the side on an exact fit. Strict overrun ends after gap n. Zero selects nothing. |
| Successful `splice!` and `toSpliced` | The left side is the insertion side for the original start. Advance the cut by the requested nonnegative count, retaining its side when the count fits, including equality. A finite request greater than the remaining indexed length, a delete-through-end omission or positive infinity ends after gap n. Omitting both arguments removes nothing. An explicit undefined count converts to zero. On an indexed-empty source use the canonical front tie for **every** splice start, including a failed one (D17). A positive or through-end count then encloses gap 0. A zero count never encloses a gap. |
| `includes` and `indexOf` on an otherwise unproved miss | Same gap selection as `slice(fromIndex)`. The right edge is unrestricted. |
| `lastIndexOf` on an otherwise unproved miss | Start before gap 0. For the converted inclusive index b, the last included gap is `min(n,b)` for b ≥ 0 and `n + b + 1` for b < 0. A negative endpoint here selects no gaps. Omission ends after gap n. Explicit undefined converts to zero. Thus `−n−1` includes just gap 0 even though no cell qualifies, and `−n−2` excludes it. |
| `lastOffsetOf` on an otherwise unproved miss | Use the entire `lastIndexOf` selection with start omitted. A winning match returns its rear distance. |

Keep [search completion](array-rewrite-plan-claude.md#protected-ends), including candidate eligibility, holes, known hits, numeric index and the first directional **indexed** obstruction. A guaranteed `includes` hit still wins. A selected unplaced contribution affects the miss and does not create a searchable cell or a new directional stop. Never consume a needle solely for a gap. A required argument failure keeps its own precedence. If the start alone determines whether a gap obstructs the miss, its failure supplies the scalar failure. If every possible start excludes all comparisons and evidence, skip both arguments and return false or −1. Once a start is needed, exclude only the arguments irrelevant to the remaining answer.

**Capacity boundary.** The native limit M excludes indexed candidates at M. A gap there is still structural. On a full Scatter Array with E only at gap M, `at(M)` gives `undefined`, `includes(P,M)` gives E without P, `includes(P,M+1)` gives false, and `slice(M)` takes E alone. `splice!(M,1)` transfers E and preserves all M cells. Check this with reduced M and sparse storage. Keep the ordinary D12 test on each actual output.

**Discriminating cases.** Use the [E/F example](#only-selected-members-can-delay-exact-reporting) with P healthy. Make a fresh selection for each request. Compare only inherited causes. For a successful splice also check which gaps remain on the receiver.

| Selected causes | Requests on `["X"]` with E at 0 and F at 1 |
| --- | --- |
| E and F | `slice()`, `slice(0,2)`, `slice(-2)`, `splice!(0)`, `splice!(0,2)`, `lastIndexOf("Z")`, `lastIndexOf("Z",-1)` |
| E | `slice(0,1)`, `splice!(0,1)`, `splice!(-2,1)`, `lastIndexOf("Z",0)`, `lastIndexOf("Z",-2)`, `slice(0,-1)` |
| F | `slice(-1)`, `splice!(-1,1)`, `includes("Z",-1)`, `indexOf("Z",-1)`, `slice(1)`, `splice!(1,1)`, `includes("Z",1)` |
| Neither | `slice(-1,1)` selects X without a gap. `slice(1,1)`, `slice(2)`, `splice!(0,0)`, `splice!(2,1)`, `includes("Z",2)` and `lastIndexOf("Z",-3)` exclude both. The point `at(0)` reads X independently. |

**Mixed anchors are an observable choice.** On three cells `slice(1,-1)` includes gaps 1 and 2. `slice(-2,2)` takes the same middle cell with neither gap. In particular after a sorting write covering all gaps, the second request admits that cell if otherwise healthy. This follows even by taking `slice(0,2)` and then `slice(-1)`. Protecting every nonempty ranked selection would require an additional rule that survives repeated cuts. Decide the two cuts independently on the recovered order. A caller seeking a guarantee about the entire ranking checks the source. Do not flatten a sequence of selections to the final cell interval alone.

**Zero cells can enclose a gap.** On `a = ["A"].concat(u,["B"])`, `a.slice(1,-1)` selects only gap 1. Its indexed length is 0, the loop gives E, Complete refuses, conversion gives a lone window and repair stores `[E]`. The two equal-side cuts `slice(1,1)` and `slice(-1,-1)` are healthy. On u itself, `slice()`, `slice(0)` and `slice(-1)` keep E. `slice(0,0)` and `slice(1)` exclude E. Unrestricted `includes`, `indexOf` and `lastIndexOf` give E even with a held needle. A forward start of 1 or backward start of −2 excludes it.

**Wait and progress.** Start with `a = ["header"]`, issue `a.splice!(K,0,"row")` and take `rows = a.slice(1)`. Every successful start leaves one selected healthy cell. Failure leaves no selected cell and an interruption at local gap 0. Require `rows.loopLength()` and the length of a repaired copy to give 1 now. The original indexed length, `hasError`, Complete admission and the repair write wait for K. On rejection the unmodified rows report E and repair stores `[E]`. A separate `slice(1,1)` is healthy now. Check both observations before allowing either independent answer to release K.

**Failed and pending controls.** A held control keeps its legal outcomes, including rejection. Apply D17 per duty to the indexed layout, the disposition of occupied gaps and the prescribed effects. For an effective failed ordinary `slice` keep the earliest-start, latest-end skeleton and ordinary indexed loss roles. Include each old gap enclosed by any applicable request, relative to the skeleton start. A raw failed start can reach before gap 0, a failed end after gap n. Keep the good bound’s side. Thus `slice(badG,1)` on the one-cell example retains E and excludes F. `slice(-1,badG)` retains F and excludes E. Both also have indexed loss G. A required splice-control failure fails its direct result. Never partition the input by a hypothetical successful removal. Use the existing deletion and insertion recovery maps when cells are affected.

**[Failed counted selection](array-method-additions.md#failed-counted-selection).** Bound the recovered result by count. Gather the rebased gap images within one structural occurrence. With fixed start and failed count take the through-end selection. With failed start and positive count C, g reaches every gap from 0 through `min(g,C)`. With both failed use 0 through g. Project each local evidence use before coalescing. Keep its allowance once. A zero count ignores the start. Use the gap-only rule below when no cell can change.

### When only a gap can change

**D17, D26.** Compare the ordinary possible outputs before failure. If the control can change only the selection or removal of existing gap evidence, it is still required. On failure keep the possibly selected evidence on a slice, or retain the affected evidence on the receiver-shaped result of either splice. Include the failure as a structural cause of that evidence at the affected gap. Preserve the original members, allowance and occurrence. Add no position, independent occurrence, group or extra width. Do all independently determined work, including insertion at an established start, the splice length write and ordinary densification. `toSpliced` changes only its copy.

For raw slice bounds with no selectable cell the only possible selection is one gap or none. For a count with no deletable cell the only possible removal is the tied terminal gap. If no occupied gap can change, ignore that control, including its failure and conversion. Keep the usual indexed recovery when the control can affect cells. If both slice bounds fail, charge each required cause once at collection. On u, `slice(badF,badG)` keeps E with F and G at 0 under the same allowance. `slice(badF,0)` and `slice(1,badG)` exclude gap 0 for every valid choice and give healthy `[]`. A control changing only a missing-width bound during `flat` keeps [its own rule](#flattening-and-depth).

| On fresh `a = ["A"].concat(u)` with E at 1 | While K is held | Decided outcomes |
| --- | --- | --- |
| `s = a.slice(1,K)` | `s.length` is 0. Its `hasError` and report count wait. | K = 1 excludes E, 2 keeps E. Failure F gives one report with E and F at 0, `span = 0`, `maxMissing = 1`. Complete refuses with both. Repair stores one compound. |
| `r = a.splice!(1,K)` | A and the receiver length 1 are ready. Both owners’ evidence waits. Even the removed length waits for direct success. | K = 0 returns clean `[]` and leaves E. K = 1 returns zero cells carrying E and clears the receiver. Failure F gives direct F and leaves A with E and F at 1. The earlier capture owes E alone. |
| `a.splice!(1,K,"T")` or `a.toSpliced(1,K,"T")` | The receiver-shaped result has A,T at length 2 now. | On failure F the insertion moves the retained evidence to gap 2. The mutator reports F directly. The copy keeps the original source unchanged. |
| `u.includes(P,K)` with P held | The start matters. The needle never does. | K = 0 gives E, 1 gives false and a failed required start gives its own failure. Repeat with `indexOf` and the backward cuts for `lastIndexOf`. On a, a start of 0 can also require comparing A. |
| `a.splice!(2,K)` or `["A"].splice!(1,K)` | Clean removed `[]` now. The length write still publishes. | No count takes a cell or occupied gap. On a the old E survives even if K fails. |

**Local evidence.** For E over {0,1} on `["A"]` issue `a.splice!(1,badF)`. Only gap 1 could leave. Whole reporting and repair owe E and F in the original single group at 0. `slice(0,1)` owes E alone and `slice(1)` owes both. From the same failed baseline, `splice!(1,1)` transfers E and F and leaves E alone. Move this evidence with its affected tokens through later maps. Union the selected structural references within each occurrence before reporting, separately from member evidence. If several occurrences share the affected gap, each keeps its own affected use. A shared leaf still deduplicates within each collection. A later clip or repair must release only the spent uses.

### Apply each edit once

Apply the maps to each contribution of each structural source occurrence. The indexed implementation retains its ordinary density, hole, placement, status and value rules. For an interruption tied at i, “before” means the new cells precede it.

[Failed writes](array-scatter-assignment.md#positions-and-consumers) transfer with their indexed positions. A pop can remove the last such use. Contraction preserves an ordinary interruption. A [bounds rejection](array-scatter-assignment.md#rejected-writes) stays on the receiver even through a full drain. Neither the removed result nor a fresh selection takes that operation record.

| Operation | Exact map or disposition |
| --- | --- |
| Contract cells `[i,j)` | Among surviving gaps, those below i stay. All gaps in `[i,j]` meet at i. Higher gaps move by `i − j`. Shifts, pops, positive truncation and both D31 trims even through zero contract all gaps. A successful splice contracts only the complement below. Scalar results see just their cells. |
| Insert k cells at i | Move g by k for `g ≥ i` for insertion before the tied gap or `g > i` for insertion after it. Leave the skipped gaps uncovered by the old contribution. `unshift!` inserts before. `push!`, open appends, explicit length growth and both D31 growth methods insert after, counting new holes. A D11 marker contributes one indexed cell. |
| Successful `splice!` and `toSpliced` | Use one pre-edit cut. For each support S and enclosed interval Q, the removed Array takes `S ∩ Q`, rebased by −i. The receiver-shaped result keeps `S ∖ Q`, contracts `[i,j]` and inserts at the original start’s side. Apply this to the dense copy even though it returns no removed Array. An absent support contributes nothing. Keep an occurrence once within each output that still has any of its tokens. |
| [Deletion compression](array-rewrite-plan-claude.md#scatter-deletion-recovery) of `[i,j)` | Keep the left edge i. Move the right edge j to i + 1. Map each strictly interior gap to **both** edges. Translate later gaps by `1 − (j − i)`. If recovery instead marks the candidates individually, their old cuts stay. Add the independent omitted-insertion range if owed. |
| In-place index, sparse `delete`, `setAt!`, `deleteAt!`, `with`, `fill!`, `copyWithin!` and their counted overwrites | Preserve receiver gaps, including over a copied or overwritten span. Indexed writes never extend the Array. A retained child keeps its own version. Three spans in `copyWithin!` still use the receiver’s interruptions once. |
| `reverse!`, `toReversed` | Reflect each `[l,r]` to `[n − r,n − l]`. Preserve sparse reversal and densify holes to present `undefined` in the copy. |
| `sort!`, `toSorted` | A prescribed indexed sorting write gives **each** surviving contribution support `[0,n]`, even if values stay tied. Drop obsolete cuts at once. A sparse sort of clean holes has no write. Dense sorting of those holes writes when n > 0. Keep comparator demand, action counts and the original failed-sort baseline. |
| `concat` and ordered expansion | Translate each expanded input to the destination mode, then offset by actual preceding output width. Merge contributions at a seam without dropping either one. Empty parts can contribute. `a.concat(a)` expands twice. A stored Array stays a child. |
| `flat` | For each outer gap g use the output count after the first g positions. Holes contribute zero. Expanding `[A,[X,Y],B]` maps full outer support to `[0,1]` and `[3,4]`. The inner gap between X and Y belongs to the child if covered there. Offset actual child expansions independently. At depth zero keep child structure nested. For a failed depth use the [actual Scatter skeleton](#flattening-and-depth). Project each outer gap by the count emitted before it, including surviving loss markers. No hypothetical child promotion or new inspection. Preserve cycle, depth and entry bounds. |
| Reset and handoff | A successful static `length = 0` clears the set even on an indexed-empty source. Directional trims keep contracted evidence even at zero. Whole replacement takes only the replacement’s state. A capture, ordinary handoff or nested move retains the issued support even on zero cells. Each receiver-shaped copy uses its own row. |

### Partition before contraction

When a splice succeeds, each old gap goes to exactly one side. Decide this before moving either edge. A split occurrence can survive on both sides, each with its own full allowance and only its own surviving evidence. Preserve an older capture unchanged. Read both outputs in either order and drop either one before the other settles. The receiver uses the same complement when the caller discards the removed result. Scalar removals have no structural selection to transfer.

| Original order or support | Operation | Removed Array in loop order | Receiver in loop order |
| --- | --- | --- | --- |
| E,A,B | `splice!(0,1)` | E,A | B |
| A,E,B | `splice!(0,1)` | A | E,B |
| A,E,B | `splice!(1,1)` | E,B | A |
| A,B,E | `splice!(0,2)` | A,B | E |
| A,B,E | `splice!(0)` or `splice!(0,Infinity)` | A,B,E | Empty and healthy |
| E alone | `splice!(0)` or `splice!(K,1)` | E, even with K held | Empty and healthy |
| E alone | `splice!()` or `splice!(K,undefined)` | Empty and healthy | E |
| A,B with E over {0,1,2} | `splice!(0,1)` | E,A from gap 0 | E,B from gaps 1 and 2 |

For the first row, `batch.concat(receiver)` gives E,A,B with one allowance. Keeping E on both would produce E,A,E,B. In the last row both copies have a real witness and the two expansions do give E,A,E,B. A through-end drain from before gap 0 leaves the queue clean. Drain again immediately and after appending another batch. The old cause belongs only to the first batch and earlier captures. Taking exactly n cells from the front can leave gap n behind. A rear start of −n on a nonempty source can leave gap 0 behind.

On u the canonical empty-source tie makes `splice!(1)` take E too, whereas `slice(1)` excludes E. Every splice start on this source places inserted items before the tie. In `u.splice!(K,0,"X")` the start stays irrelevant and the order is X,E. A count in `u.splice!(K,J)` can still decide whether E moves. Keep the dependencies separate.

### Flattening and depth

**Recovery decides relevance.** On a Scatter receiver, depth operates on actual present occurrences. An omitted item has no cell to classify, inspect, expand or replay. A difference confined to the missing-width allowance cannot introduce a depth Error into Scatter. Determine depth demand from actual indexed data, classification, structural roles and effects. Keep each existing unplaced contribution’s own causes. Never attach a failed depth to an earlier gap just because a hypothetical omitted item could itself have been an Array.

For a successful expansion, skip holes and map each outer gap g to the number of positions emitted by the first g source positions. Offset each expanded child’s own support once. When depth actually fails, use the [depth-zero Scatter skeleton](array-method-specification.md#failed-depth), preserving indexed markers and charging the failed control to the affected skeleton positions with D9. Use the count of preceding **emitted skeleton positions** for each outer gap. For `[[1,2]].concat(u,[[3,4]]).flat(badD)` the two affected slots surround E at gap 1. After a covering fill there is still one interruption at 1. Neither outer gap acquired it.

**D1 is a separate demand.** Preserve a captured allowance at zero remaining depth. An additional level that could expand an omitted item without a known bound widens that contribution’s allowance to unbounded. Apply the remaining depth at the actual expansion, so `[u].flat(1)` reaches u with zero remaining levels and `[u].flat(2)` with one. A failed depth uses a bound covering the applicable depths. A pending depth may still be needed for that bound. Reuse its single captured conversion where required. Retain only the necessary scalar dependency, including for a requested [report bound](#report-metadata). This cannot delay indexed cells, gap selection, reports, repair or loop ranks determined without it. After repair the stored payload has no allowance. Release this owner’s use of K when it has no further duty. Any earlier capture retains its own use. Never condition the rule on whether K happened to be ready or anyone asked for the bound. If no duty needs an input, D17 skips it entirely.

**Conversion order.** Use the empty u of bound 1. `u.flat(badD).asStream()[1]` reports E alone. Scatter widens the bound without adding D. `u.asStream().flat(badD)[1]` reports E and D. The existing Stream window can widen from 1 to unbounded when a missing element could expand, so this depth is effective under [D16](array-uncertainty-window.md#43-copies). At depth 0 both reads give `undefined`. A positive depth can give E. Check the issued mode before applying the failure rule.

**Input lifetime.** [Controlled scalar conversion](run.md#cascada-scalar-conversion) ignores `valueOf`, `toString` and `Symbol.toPrimitive` hooks. Test a record with those hooks on a depth-sensitive source and expect zero calls. For u use a deferred depth such as `[P]` whose intrinsic conversion can distinguish 0 and 1. An issued bound or surviving old version keeps its use even after repair. Share one conversion across readers. Once no duty remains, release the unused scalar dependency and skip further conversion-only work. Preserve shared settlement and any independently owed [producer action](array-rewrite-plan-claude.md#59-kernel-adapter) at its ordered turn. Neither a later read nor shadow evaluation may repeat it.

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

This changes identity even for one full `[0,1]` contribution on a singleton with no indexed write. v97 leaves that case unchanged. The alternative is to compare each occurrence’s support with its reflection, preserving identity for symmetric supports. That can require a scan or maintained symmetry facts even when the outer cuts are known. Comparing the aggregate alone fails the E/F control. For a pending control issue `a = [,].slice(0,K).concat(u)` with the empty fixture, then `a.length = 2`. K = 0 puts it at 0 and reversal writes. K = 1 puts it at the center and reversal writes nothing. An identity comparison must wait. A prior capture retains its own gap in either case.

## Consumers of the selected version

Reduce the surviving occurrences to a summary for callers that need one. With no contribution there is no summary. Otherwise use the least and greatest surviving gaps l and r, the [D1 allowance](array-uncertainty-window.md#projecting-unplaced-interruptions) w and the [D10 references](array-rewrite-plan-claude.md#58-retention) by role. The protected lengths are l and n − r. Derive this summary from the authoritative range set. A summary alone cannot answer another selection.

**Separate summaries by question.** U supplies whole diagnostic evidence. The extremes l and r bound conversion and protect the two indexed ends. [Report placement](#reporting-at-the-first-surviving-gap) instead uses the first surviving gap of each occurrence. Equal outer bounds, equal union of all occupied gaps and equal U do not prove equal report groups.

| Caller | What it needs |
| --- | --- |
| Point, indexed length, `lengthAtLeast`, `hasOwnAt`, scalar removal | Use the indexed layout and any [D30 slot status](array-scatter-assignment.md#positions-and-consumers). Neither an ordinary gap nor a rejected operation supplies a position. A stored child, placement flag, indexed Error or whole-result failure keeps its own obligations. |
| `hasError`, `getErrors`, export | A proved selected interruption or a receiver rejection establishes true. Include the latter on whole captures, even inside a parent. Exact reports collect all selected structural and member causes plus independent indexed and child obligations. A hidden pending member may affect an exact report without affecting failure certainty. Preserve deep summaries through retirement and re-entry, including zero cells. |
| Complete loop, `asComplete()`, `useComplete()` switching modes | One selected interruption suffices to deny admission. The refusal owes structural causes only. Independent indexed loss and scope blockers still apply. A clean selection can admit while another part of the source is pending. Keep the existing distinction between a checked copy and a same-mode no-op switch. |
| Scatter loop and `loopLength()` | One report per distinct first gap on the selected version. Merge only co-located reports. Derive logical ranks, credit, [metadata](#report-metadata), effects, exit and copies from that order. Count can settle before individual ranks or diagnostics. |
| Shallow repair | First clear surviving failed-index overlays and rejected operations on the reached Array under [D30](array-scatter-assignment.md#repair). [Materialize the remaining ordinary groups](#repair-and-capacity) as payload while space remains. Preserve every remaining occurrence at its translated gaps. Keep indexed markers, children and slot baselines. Apply D3 to pending versions. In the E/F example with P healthy, left repairs to `[E,"X"]` and right to `["X",F]`. The first slot on left can publish while P is held. |
| Text, sort and host operations | Use indexed positions for separator and comparator demand. Keep conversion order and required host actions. Whole text conversion still owes all retained unplaced causes at its collection boundary. Earlier required argument failure takes its own precedence. |
| Stream or Complete expansion, conversion to Stream | Keep `[0,l)` and `[r,n)`, absorb the middle into **one** window of maximum `r − l + w` (unbounded if w is unbounded). Use [the existing absorption rules](array-rewrite-plan-claude.md#marker-absorption) for indexed markers, D9 members and guaranteed matches. Conversion back creates one singleton at the join. Never restore earlier fragments or carry both representations. |

For [D30 traversal](array-scatter-assignment.md#iteration) add n to the set of starts if the receiver has a rejection. If a structural group starts there, combine the diagnostics for delivery only. Otherwise the extra report has span and allowance zero. Real appends precede this report. Use the original structural starts for selection, translation and repair. On `a = [1]` after `a[4] = 9`, `a.includes(9)` is false and `a.slice()` is clean, while the full loop yields 1 then the rejection. Complete admits it and native export reports the rejection.

**Counting has four units.** A fragment locates a possible interruption. A structural occurrence contributes width once if any fragment survives. A distinct first gap contributes one logical report. A distinct diagnostic leaf is counted once within the requested collection, independently of the other counts. An occurrence carries its own allowance or reference to a shared bound. This replaces the v97 aggregate-only rule. [Window §3.5](array-uncertainty-window.md#projecting-unplaced-interruptions) uses the selected total. Do not attach a width to an Error object, child or indexed marker.

- In the insertion example the two fragments of E together contribute one missing item. `a.slice(0,3)` keeps gaps 0 and 2, with w = 1 and translated maximum 3. Clamping the old extreme 3 would lose the protected B. Counting two fragments as two items would also give the wrong bound. A second `slice(-1)` on this selection is healthy, while `a.slice(-1)` owes E.
- Put the **same** zero-cell u of allowance one and sole cause E at both ends of `a = u.concat(["X"],u)`. A front `slice(0,1)` keeps allowance one. After `a.sort!()` each expanded occurrence covers both gaps because a present singleton prescribes a sorting write. A fresh front slice now keeps allowance **two**. Both front slices report E once. The original whole Array delivers E,X,E and the sorted Array delivers E,X. The corresponding Stream maxima are one and two.
- In `u.concat(u)` both contributions are at gap 0. Starting from u, double 53 times and then append one original u by expansion. Preserve 2⁵³ versus 2⁵³ + 1 with the existing arithmetic and compact multiplicity.
- Preserve the [shared entry ceiling](array-uncertainty-window.md#32-what-creates-or-widens-the-window) within each issued group before combining independent expansions. A selection keeps the captured constraints. It cannot refund spent entry positions. A retained occurrence keeps its allowance through clipping. Dropping the only unbounded occurrence must expose any remaining finite bound. Apply the existing widening for further expansion of unknown missing items.

### Reporting at the first surviving gap

**D13, D26, D28.** For each selected structural occurrence take the least gap of its entire surviving support on this captured version. Group by that number alone. Let G be the ordered set of distinct first gaps and k its size. In the sequential reference walk gaps 0 through n in order. At a gap in G emit the group's Error, then emit the indexed item there if any. Gap n follows the last cell. This describes the logical order. No indexed cell is inserted during traversal. Scatter can still deliver a later indexed occurrence before an earlier item. Synthesized report bindings follow their own ordinal order.

- A group is a warning at the **first possible interruption**. Every contributor actually covers its reporting gap. Overlap later, adjacency, transitive contact, shared leaves and overlapping outer bounds cannot combine distinct starts. A contribution split across several ranges supplies one report at its first surviving gap. A selection can remove that gap and promote a later one. Recompute on the result after each projection, including reversal. Grouping for delivery never edits the underlying supports.
- At g combine only the causes and member evidence of occurrences whose first gap is g. Use [ordinary collection](error-handling.md#compound-errors) within that group. One distinct leaf gives that original Error. Several give one completed compound. A positioned Error, including a loss marker at indexed position g, stays a separate item. The same leaf may occur in different groups. Whole `getErrors`, native export and other exact collections still deduplicate across their own selected inputs.
- With `p(t) = count of g in G with g < t`, the report at g has zero-based rank `g + p(g)` and cell i has rank `i + p(i + 1)`. Full loop count is `n + k`. Count holes as items with value `undefined`. Use those ranks for both directions of metadata, credit, exactly-once delivery, logical body effects, early exit and copies. A break at the first report suppresses later effects, including effects of a physically earlier delivery at a later rank. An ordinary loop copy stores report items as payload. A structural copy uses the captured gaps.
- Evaluate groups, ranks and counts **within each outcome**. Bind [the next synthesized report](#ordinal-delivery) on demand as soon as it is guaranteed within credit. Its exact group, rank and payload can still vary. A pending report payload cannot block the next eligible binding. Each payload collects every cause owed by its own group and can settle independently. Indexed occurrences keep their own eligibility. A decided count needs neither exact diagnostics nor individual report fields.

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

Project three optional numbers, `firstGap`, `span` and `maxMissing`, independently on a synthesized Scatter report. They describe the **group on the captured input**. Measure location and extent in zero-based indexed gap coordinates before reports are inserted. They do not describe individual compound children. For other items, including positioned Errors and reports subsequently read as stored payloads, a requested field gives `undefined`. The original Error, its source context and its children remain unchanged. Do not attach range state to a leaf, an indexed placement or a copied payload.

| Field | Value |
| --- | --- |
| `firstGap` | The common start g. In `[E,"X",F]` the F item has `firstGap = 1` and `index0 = 2`. |
| `span` | Greatest covered gap of **this group** minus g. It measures the outer span in indexed cells. A singleton gives 0. Interior gaps may be absent. |
| `maxMissing` | D1 upper bound for this group alone. Count each structural occurrence once, respecting captured shared ceilings. As a public Number use the exact nonnegative integer through `Number.MAX_SAFE_INTEGER` and `Infinity` when no safe finite upper bound is representable. Keep exact finite arithmetic internally. An unresolved bound stays pending where its public answers can differ. |

For a one-item omission anywhere on three cells, the four possible gaps give `firstGap = 0`, `span = 3` and `maxMissing = 1`. Omitting three items changes only the bound to 3. Three scalar pops contract the latter group to `(0, 0, 3)`. A single `splice!(0)` transfers the original group with `(0, 3, 3)` and leaves no report. In the [split example](#an-insertion-creates-a-clean-interior), inserting X at 1 or −1 gives the same `(0, 3, 1)` over gaps {0,2,3} or {0,1,3}. The front and rear slices still give opposite answers. Use the captured Array for exact selection and repair. The three numbers cannot establish which interior gaps are covered, a deletion count or a safe correction.

**Independent progress.** Compute each requested scalar per possible outcome before combining answers. In particular subtract within the group before combining bounds. A common shift cancels even with both absolute endpoints pending. Do not subtract independently widened endpoints or wait for a global last gap. Use the normal captured metadata path. A requested field can settle before or after other fields and after cursor close. It cannot pull more items, observe a subsequent edit, hold an unrelated group or gate item delivery. Keep just the remaining dependencies of that capture. Expose no fragment list, metadata Array or extra endpoint. No public identity, alias or derived-Array publication is involved.

**Check each wait independently.** Use a second reader and keep issued fields across owner replacement, reversal, repair and cursor close.

- **Moving start.** On `b = ["B"]` issue `b.splice!(badE,0,"lost")`. In `[0].slice(0,K).concat(b)` credit `[0,2)` admits E now. Its `span` and `maxMissing` are both 1 now. Its `firstGap` and rank wait for 0 or 1. Let either size answer release K.
- **Changing span.** On `b = ["A","B"]` issue `b.splice!(badE,0,"lost")`, then issue `b.splice!(1,K)`. Gap 0 always survives. E, `firstGap = 0` and `maxMissing = 1` are ready. Its span is 2 at K = 0, 1 at K = 1 and 0 at K = 2. A failed count replaces the last candidate with a separate marker and preserves span 2. The marker carries the count failure.
- **Changing bound.** In [`u.flat(K)`](#flattening-and-depth) the report E, start 0, span 0, count and repair are ready with K held. Only a requested `maxMissing` distinguishes depth 0 (1) from positive depth (`Infinity`) here. On depth failure use the covering bound (`Infinity`) and still report E alone. Preserve that scalar dependency after repair.
- **Late overflow.** Apply [D12](array-rewrite-plan-claude.md#52-nodes) to each answer. In `u.concat(K,["X"])` the first binding and start 0 are ready. A healthy one-cell K leaves span 0 and bound 1. A one-cell K carrying a broad one-item omission F at gaps 0–1 gives span 1 and bound 2. A full K proves overflow. Delivered scalars stand and still-pending dependent fields and payload follow the producer failure, even after close. A delivered binding alone commits no pending field. With `u.concat(["X"],K)` the first report E and all three numbers `(0, 0, 1)` are ready before K. Proof already available in the same transition takes precedence.

### Repair and capacity

**Input to D3.** Clear [D30 evidence](array-scatter-assignment.md#repair) before applying the count and rank invariant below. Use the current underlying slots and structural groups. A rejection can disappear even at capacity. A structural group previously reported with it still has exactly its own causes and allowance.

In one shallow publication retain all n indexed positions. Let `t = min(k, M − n)`. Store the first t groups as independent payloads in logical order using the original coordinates once. For the j-th stored group (zero-based) at g, write at `g + j`. Shift each old cell i by the number of stored starts at or before i. Keep holes, statuses, structural roles and captured children. Each new payload owes just its group’s evidence, with no placement flag or active ranges. Publish a determined slot with a pending payload when necessary. Never rescan the cells for Errors.

For `x = u.concat(["X"],v)`, repair gives `[E,"X",F]`. Replacing slot 0 restores the first contribution alone. F at 2 survives until separately corrected. Repairing the reversed original gives `[F,"X",E]`. For one broad omission on `[A,B]`, reversing before repair gives `[E,B,A]` and reversing after repair gives `[B,A,E]`. Preserve previous captures throughout.

**D12.** Remove every fragment of each stored occurrence. Keep every other occurrence unplaced. Its first gap is strictly after all stored starts, so **all** its gaps move by t. Translate `[lo,hi]` to `[lo+t,hi+t]` once, keeping the diagnostic, members, allowance and any shared ceiling. Drop only spent uses. Never clip away just the prefix, merge groups to fit or discard evidence. If E covers 0–1 and F occupies 1 on `["X"]` with M = 2, store E and keep only F at 2. Clipping would report E again with F.

**Invariant.** After this structural step the counts are `n + t` indexed and `k − t` unplaced groups. Logical items, order, ranks, `loopLength()` and whole diagnostic membership agree with the accessible baseline, including when `n + k > M`. Stored payloads lose report metadata. The remaining groups keep `span` and `maxMissing`. Their `firstGap` and all covered gaps increase by t and the number of earlier reports decreases by t, leaving each rank unchanged. Earlier captures keep the original metadata. An unplaced group still refuses Complete, participates in selection, search misses and conversion, and contributes to whole queries and export. A real loop copy has ordinary output capacity.

**Publication.** A successful repair acknowledges with `undefined` under [D3](array-rewrite-plan-claude.md#repair-of-a-pending-value). The D26 insertion write occurs exactly when `t > 0`, equivalently an accessible baseline has unplaced evidence and `n < M`. No exact k or diagnostic is needed for that proof. At n = M, insert nothing. Removing surviving D30 evidence still writes even at M. Clearing the selected placement’s own status is a separate write in the same publication. Apply this rule to a failed sort’s baseline and to repair-and-call. Every remaining group implies a full indexed Array. An immediate repeat therefore writes nothing. A later edit uses the ordinary maps. Only another explicit repair can materialize the remaining groups on that owner. A successful static `length = 0` or whole replacement keeps its own clearing rule.

**Capacity controls.** Use reduced M = 3 and repeat sparsely at native M. Put E and F at opposite ends of n healthy cells. At `n = M − 2` both fit. At `M − 1` store E and retain F at M. At M retain both unchanged. Reverse the original to exchange priority. Keep a pending diagnostic on the later group and check old and new captures, release after exclusion and independent status clearing on a full Array.

With M = 2, repair `x = u.concat(["X"],v)` to indexed `[E,"X"]` with F at 2. Replacing E leaves F. Sparse deletion frees no room. On a fresh repaired copy remove E with `splice!(0,1)` to leave indexed X and F at 1. A second repair gives `["X",F]`. Correcting that last slot restores health. On another copy replace E, then `pop!()` returns X and frees room for F. Never retry repair automatically.

**Reversal after partial repair.** Let `tail = v.concat(["Y"])` and issue `tail.splice!(badG,0,"lost")`. On `a = u.concat(["X"],tail)` E covers 0, F covers 1 and G covers 1–2. With M = 3 repair stores E, keeps X and Y, and leaves F at 2 and G at 2–3. The surviving report at rank 2 now has `(firstGap, span, maxMissing) = (2, 1, 2)`. The old report had `(1, 1, 2)` at the same rank. `reverse!()` moves the stored cell and reflects the remaining supports. Their starts separate. Expect G,Y,F,X,E and count 5. At M = 4 repair stores both groups. Reversal gives Y,compound(F,G),X,E and count 4.

**Conditional identity.** With M = 2 take `a = u.concat(["A"],["B"].slice(0,K))` and `old = a`, then repair a. Acknowledgement and indexed length 2 are due now. K = 0 gives `[E,"A"]` and separates a from old. K = 1 gives indexed `["A","B"]` with E still at 0 and preserves identity. A rejected K leaves an indexed loss in the second cell and also fills capacity. `[old].includes(a)` and `a[0]` must wait. Check the same decision through a parent with and without an independent status clear.

**Held grouping control.** Take `b = [0].slice(0,K).concat(v)`, set `b.length = 1` then `b[0] = "X"` and form `x = u.concat(b)`. Indexed length 1 and X are ready. At K = 0 growth past F leaves both starts at 0. At K = 1 the starts are 0 and 1. A failed bound leaves a marker that the assignment replaces, also giving separate starts. The whole recovered Array owes E and F in every case. Its `loopLength()` and repaired length wait for 2 versus 3. A repaired first slot waits for compound(E,F) versus E. With v omitted there is only one start at 0 in every case. Both counts are then 2 immediately. Let that answer release K.

Run the same program at M = 2. The repaired indexed length is 2 immediately for every outcome. The structural write is certain, even while the payload waits. Leaving all groups unplaced when one cannot fit would lose both early proofs. At K = 1 or rejected bound the repaired Array retains F at gap 2. At K = 0 it stores compound(E,F) and retains no gap. Even after repair the exact whole collection owes E and F immediately. Replacing the first slot can now leave F or restore health. Both `hasError` and Complete admission on that new owner must wait. Keep a query on the earlier version.

**A deletion can also end the guarantee.** On fresh `x = u.concat(["X"],v)` issue `r = x.splice!(0,K)` then set `x.length = 1` and `x[0] = "X"`. Zero leaves E,X,F, one transfers E and leaves F,X after regrowth, and two transfers both and leaves healthy X. A failed count gives direct failure and a marker replaced by the assignment, leaving E,X,F. The point is ready, but even the first synthesized binding, `hasError(x)` and the repair write can now depend on K. Do not use the held grouping proof here.

**An unfinished seam.** In `u.concat(K)` let K be held. If K supplies the empty v the first report owes E and F. With `["X"]` it owes E alone. `hasError` is true now, but an exact first diagnostic waits. In `u.concat(["X"],K)` the first group owes E alone immediately. The intervening X places any later start at 1 or beyond. Check that with one credit the first Error can release K, that a ready later group cannot decide a logical break first and that a whole report still waits when K can add F.

### Scheduling with held inputs

Use the [early-answer rules](array-rewrite-plan-claude.md#516-early-answers-and-implementation-cost) before every handoff. Here “ready” means required in the current transition on demand. Run each case with ready, synchronous, held, invalid and rejected inputs. Let receipt of the step or an independent metadata answer release the held input. Order-dependent work cannot supply that release.

- **Unknown order.** Issue `a = [0].slice(0,K).concat(u)`, then `a.length = 1` and `a[0] = "X"`. K = 0 grows past the gap and orders E,X. K = 1 orders X,E. A failed K leaves a marker that the assignment replaces, also giving X,E. Count 2 is ready independently of credit. Both bindings, E’s `span = 0` and `maxMissing = 1` are ready with credit `[0,2)`. Neither named item is safe in `[0,1)` until its rank fits. E’s `firstGap` and both items’ forward and reverse indexes, first and last flags wait. Test both delivery orders. A break on the first logical item suppresses the other effect. A copy follows logical order.
- **Unknown group composition.** In the [held grouping control](#repair-and-capacity) one credit already admits the report at rank 0. Its `first` is true and both `firstGap` and `span` are 0. The exact payload waits for E versus compound(E,F), and `maxMissing` for 1 versus 2. With two credits X at rank 1 is also ready. Its `last` waits. Bind the second report only once it is guaranteed to exist within credit. Also run [the choice between E and F](#repair-before-selecting-the-cause). A guaranteed report at 0 has a binding even when no particular leaf is guaranteed.
- **Closure and open appends.** Close one of two independent readers after delivery, replace the live owner and settle K. Keep issued fields and payloads on their own captured versions. Advance the other reader’s credit and check every rank exactly once. On a stable E,X,F prefix with a healthy-only push issuer still able to append zero or one cell, all three ranks fit `[0,3)` now. F’s `last` and the count wait for append or seal. A possible whole-scope failure still gates access.

#### Ordinal delivery

**D13, D26, D27.** Number the synthesized reports of the captured sequence from zero in increasing order of first gap. Bind them in this order, even when the contributors to an earlier group are still unknown. Report j means the group with j earlier reports in each outcome. Its gap `g_j`, logical rank `h_j = g_j + j`, exact diagnostic and requested fields come from that group in the same outcome. The ordinal is private. `step.index` and `metadata.index0` still give the logical rank. An issued step keeps its captured ordinal in each outcome that remains possible.

Only synthesized report **bindings** follow this order. Indexed cells, including holes, positioned Errors, stored reports and loss markers, retain ordinary Scatter scheduling by guaranteed occurrence. Deliver eligible cells even if a report is undecided and vice versa. One pull delivers one eligible binding. When both kinds are eligible, either may go first. Keep making progress on subsequent pulls. Neither a pending payload nor a pending field consumes an extra credit or gates another eligible pull. Conflicting effects, copies and exit use full logical order. Direct observations, whole collections, `loopLength()` and structural repair use the captured Array independently of cursor progress.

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

For s, K = 0 gives F,X,G,X. K = 1 or rejection gives E,X,F,X. With `[0,1)` the first report is due. Widen to `[0,3)` before K settles. Both reports at ranks 0 and 2 and the cell at 1 are then eligible, with the first binding preserved. Their report fields are `(0, 0, 1)` and `(1, 0, 1)`. The exact payloads wait for F versus E and G versus F. F has no additional binding.

For t, the prefix has zero or one indexed item and introduces no report. The two report ranks are 0 and 2 or 1 and 3. With **both J and K held**, `[0,2)` admits the first report, `[0,3)` still admits only that report and `[0,4)` admits both. Neither report needs its absolute rank or its exact cause to bind. Let the second binding release K. At J = 0 the original ranks become fixed. Starting wide, widening and receiving J = 0 before or after the first pull must all give the two bindings once. Choosing F first because it survives both K outcomes would consume a different ordinal in each. That could prevent the second delivery forever.

Repeat with `s.fill!(P)` in place of `s.fill!("X")`, two independent readers and each input held in turn. Close one reader after its first report. Check the retained fields and causes, a full copy with sufficient credit and a break at the first report. For a fixed sequence E,X,F with E’s member evidence pending, bind E then F under full credit. F’s payload can finish first. A break at E suppresses F’s effects.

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

Apply the independent expansion rule (D1, D26). A split **inside one projection** keeps one occurrence. Combining separately expanded parts, including two slices of a common source, counts each input occurrence independently. There is no ancestry test to recognize complementary copies. Each occurrence keeps its whole allowance when at least one selected gap survives. Apply shared entry constraints within an expansion first. No earlier capture changes. No storage split, run traversal, cache hit or call to a query creates a new occurrence.

[D30](array-scatter-assignment.md#positions-and-consumers) leaves no hypothetical target for expansion to choose. Transfer surviving slot state with the selected data. Retain actual pending selectors under their original delivery dependencies. A separate expansion of the contents never duplicates an operation rejected on the container.

Use `a = ["A"].concat(u,["B"])` with the [empty Scatter fixture](#why-splits-are-necessary) carrying E at the sole seam. For each pair issue `left.concat(right)`. The two inputs cover the indexed cells once. The four combinations differ in which cuts also take the seam.

| Left | Right | Allowance | Whole report and shallow repair |
| --- | --- | ---: | --- |
| `a.slice(0,1)` | `a.slice(-1)` | 0 | Healthy, unchanged `["A","B"]` |
| `a.slice(0,1)` | `a.slice(1)` | 1 | E once, `["A",E,"B"]` |
| `a.slice(0,-1)` | `a.slice(-1)` | 1 | E once, `["A",E,"B"]` |
| `a.slice(0,-1)` | `a.slice(1)` | 2 | E once, `["A",E,"B"]` |

Start instead with `["A","B"]` and omit one insertion at a failed start. The first cut of `a.slice(0,1).concat(a.slice(1))` retains gap 0 and the second retains 1 and 2. The union of occupied gaps, indexed values and whole diagnostic E agree with a. The **two expanded occurrences** have starts 0 and 1. Their loop and repair give `[E,"A",E,"B"]` instead of the original `[E,"A","B"]`. A correction of the first stored Error leaves the second. This revises v98. By contrast the two seam hits in the last table row start together and give one E with `maxMissing = 2`. The total allowance can overestimate the jointly realizable missing positions across separate copies. An allowance alone never adds a report, an indexed position or a capacity charge. Do not fuse the issued selections into an identity operation.

**Outer boundary control.** For `a = ["X"].concat(u)` compare `a.slice(0,K).concat(a.slice(K))` at K = 0, 1 and 2. The indexed result is always X. Each of these valid partitions orders X,E with one allowance. At 1 only the zero-cell right slice takes the trailing gap. At 2 only the left takes it. A zero-cell `slice(1,1)` would exclude it. Compare these decided calls separately. Two held argument positions cannot assume the other position’s conversion or success.

**Why complementary cuts stay independent.** Two consecutive slices of the same version meeting on the same side of a gap partition that segment’s tokens exactly. An operation projecting that segment once may split and reunite its fragments privately. Recognizing two separately issued slices as one projection would change observable behavior.

- With a broad E on `["X","X"]`, pair `L = a.slice(0,1)` with either `a.slice(1)` or `a.slice(0,-1)`. Both right inputs have X, the same E and local gaps 0–1. Their original gaps are 1–2 and 0–1 respectively. Only the latter can repeat L’s original gap 0. Current supports and cause identities cannot distinguish them. Both pairs issue two expansions.
- With a broad E on `["A","B"]`, capture L as above, issue `a.fill!("B",1,K)`, then form `L.concat(a.slice(1))`. K = 1 writes nothing and K = 2 writes the same B. Matching by captured source identity would give different loop counts. Require count 4 while K is held, including the failed-fill outcome. A payload change at B has its own dependency.
- Even a partition within one splice can split an occurrence. Compare the first and last rows of [the partition table](#partition-before-contraction). An occurrence selected on both sides of a broad support yields two independently usable versions. Their later expansion counts each one. A singleton selected on just one side cannot be duplicated by contraction. The runtime needs no record of how the two inputs were once related.
- In the [split insertion](#an-insertion-creates-a-clean-interior), join the three slices at cuts 1 and 2. The middle X is healthy and needs no record of the excluded interruption. Substituting `["X"]` leaves the same reports before A and B. Test both associations, direct expansion and expansion through `flat(1)`. Preserve each method’s ordinary identity, hole and effect rules. Never retain a source token, parent graph or cut ancestry for this recognition.

**Equivalence criterion.** Ordinary values and effects follow the supported sequential JavaScript operations. JavaScript has no unplaced interruption, diagnostic allowance or structural repair. For a failed step the independent sequential execution first applies Cascada’s specified recovery. Every observation and subsequent edit uses that version. Run this same program with deferred inputs. Compare against its own all-ready execution, including the same issued cuts and multiplicities. A rewrite into a different sequence of commands is a separate claim requiring its own proof.

## Encapsulation in the Array engine

### Private interface

Keep one private, pure range container behind `scatter.js`, for example `array-error-ranges.js`. Its data consists of immutable ranges with opaque occurrence and evidence references, including any compressed sharing needed to represent them. Keep [D30](array-scatter-assignment.md#implementation-and-acceptance) with indexed spans and the captured Array. Overlay a terminal diagnostic only in traversal. The table gives the D26 operations. Healthy versions need no container. Only Scatter uses this interface. Names are illustrative.

| Operation | Responsibility |
| --- | --- |
| `add(set, lo, hi, contribution)` | Introduce one new logical contribution covering the closed interval. Fresh producers supply `[0,n]` or a singleton `[g,g]`. Interior fragments arise by projection. A gap-only control failure updates evidence through `project`. |
| `project(set, map)` | Apply one existing cut or other ordered transformation to one structural occurrence. Return an immutable set. Preserve the occurrence across every split and contraction. A selection restricts and rebases. A failed counted start takes the union of rebased images per local use. A splice successor removes exactly the selected tokens before contraction. Repair excludes whole stored occurrences before translation. Identity can return the same set. |
| `combine(parts)` | Combine actual expanded occurrences at their output offsets, including zero-width parts. Represent repeated expansions compactly. A single receiver’s fragments are never combined as independent expansions. |
| `summarize(set, interval, demand)` | Spatial facts for a closed interval, possibly the whole domain. Ask independently for existence, extremes, allowance, structural causes or member evidence. An empty interval has no matches. Return opaque references. A search constructs no Array. |
| `reports(set, demand)` | Ordered facts on the **whole captured version**. Ask for `count`, `countBeforeGap(g)`, `countBeforeRank(r)`, `locate(r,t)` or `group(j)` with just the needed group facts. No clipping parameter. |

Keep intersection and fragment visitation private. No production client needs a list of matching fragments. A Boolean can stop at a witness. A repaired position can use a first gap and its preceding report count before anyone knows its diagnostic. A request for complete evidence can share a union without resolving its future leaves. Both queries are pure projections on a decided alternative. A structural selection can pass its projected set to `reports`. A cursor always uses its original set. The evaluator combines alternatives and reports unresolved demands through the existing questions. A whole-version summary is a projection of the same set, never a second source of truth.

### One ordered projection

Inside `reports`, ask only for the needed count, prefix count, rank lookup or group facts. A group can supply its position, span, allowance and opaque evidence independently. `countBeforeGap(g)` counts distinct starts strictly below indexed gap g. `countBeforeRank(r)` counts synthesized reports strictly below logical rank r. For `C(r)` in [ordinal delivery](#ordinal-delivery) use the same strict rank comparison as `locate(r,k)` below, with 0 before the sequence and k at or beyond its end. No additional public methods, persisted view or list of report positions. A rank interval restricts **starts already chosen on this version**. A structural selection first clips and rebases the set, then chooses fresh starts. In the split example a cursor starting after gap 0 on the original never sees a second E. The new slice does. Do not project a slice to implement a credit grant.

For a decided alternative let `g_j` be the ordered distinct starts, `0 ≤ j < k`. Conceptually interleave just the first t groups with **all** n indexed positions. `t = 0` is the ordinary indexed path, `t = k` is the logical traversal and `t = min(k,M − n)` selects the repaired indexed layout on an accessible baseline. Repair gives indexed cells priority. Taking the first M traversal items would drop cells. For example at M = 2 a report before `[A,B]` stays unplaced and both cells survive.

- Original cell i moves to `i + min(t,countBeforeGap(i + 1))`. The interleaved group positions `h_j = g_j + j` for `j < t` are strictly increasing.
- To locate `0 ≤ r < n + t`, find `p = count of j < t with h_j < r`. If `p < t` and `h_p = r`, return the opaque group p. Otherwise return the original indexed position `r − p`. A traversal delivers the group as a report. Repair stores its payload. Ordinary indexing bypasses this work. Locate a span using bounds and shared runs without expanding all preceding items.
- After repair indexed length is `min(M,n + k)` and the remaining group count is `max(0,n + k − M)`. The logical count is unchanged and at most `2n + 1`. Since `n ≤ M`, all these counts fit exactly in a Number even above M. Never clip the logical count to M. D1 allowances have a separate domain. A threshold, a known suffix or the [write test](#repair-and-capacity) can settle without an exact count. Never demand k, all starts, a payload or metadata just to answer a weaker question.

At gap g the starts are the structural occurrences present there that have no earlier surviving gap. Test this before reducing to leaves or summing allowances. An ordered reference walk can mark the first appearance of each occurrence. Production can reuse equal-support groups, orientation, ordered runs and prefix summaries. Derive on demand. Keep repeated expansions compact and never enumerate numeric gaps, multiplicities or every occurrence–fragment pair just to count starts. An indexed read bypasses the current Array’s unplaced groups. Looking through an earlier repair can still require its mapping of stored cells. Repair and the cursor share that calculation. A requested `span` needs the furthest covered gap of the contributors starting here. Ignore other groups and avoid building even a temporary union of ranges for that field. Avoid a second authoritative index of reports, per-reader full scans and retained references to excluded groups.

**Counting across expansions.** For two consecutive independent expansions A and B, compute each part’s starts in its own output coordinates. Add their group counts and subtract one exactly when some occurrence in A **starts** at A’s final gap and another in B starts at 0. A support merely reaching the seam is insufficient. Join a one-cell Array with E covering 0–1 to v. The result orders E,cell,F. With E only at 1 it orders cell,compound(E,F). Include zero-width parts and repeated inputs. This law applies to independent expansions. Within one projection choose starts across all fragments together.

**Partial repair.** For each decided repair use `project` once on the captured baseline to [remove stored occurrences and translate survivors](#repair-and-capacity). Subsequent requests use that persistent residual set. The projection may share whole runs or remain lazy. Keep any deferred [occurrence filter](#look-up-source-gaps-from-a-requested-result) private and scoped to its own pre-repair set. Keep a group’s payload evidence live independently of any remaining structural reader. No extra question kind, retry queue or scan of indexed cells is needed.

**One implementation of splitting.** Internally `split(set,h)` partitions gaps below h from gaps at or above h. A range crossing h becomes two with the same reference. Use h = i for insertion before a tie and h = i + 1 for insertion after it, then shift the right part by k. Restriction to `[a,b]` takes the middle between splits at a and b + 1. For the successor of a successful splice cut out the same middle of **gaps** as for selection, then contract the surviving part of `[i,j]` to i. A zero-cell splice can still cut out a singleton. A scalar removal contracts `[i,j]` without a cutout. Compression keeps its two edges and projects the strict interior to both. Rejoin fragments without counting an expansion. Use exact derived coordinates even at n + 1. Translation, reflection, coalescing and the index stay private. No requirement to allocate both halves for a read.

**Ownership of decisions.**

- Lower once. Coordinates and Edit supply the same normalized cuts, original anchors and occurrence boundaries used for indexed work. Scatter selects its recovery, applies the original tie rule, supplies the gap interval and output duty and returns the structural write decision. Pass existing maps, offsets and expansion prefix counts. Avoid a second method dispatcher or stored edit language in the container.
- The evaluator handles each outcome and calls the destination mode’s rules. The window and Scatter modules remain acyclic. [E12](array-rewrite-plan-claude.md#e12-shared-structural-storage) may share storage for the common summary. A Scatter value still needs its opaque spatial information for later selections. Neither indexed spans nor the adapter inspect fragments. Never reconstruct ranges from the coalesced indexed rope or attach them to every cell.
- Keep the existing node kinds and four [questions](array-rewrite-plan-claude.md#55-questions-and-evaluation). Shape combines indexed facts with the ordered projection per alternative for logical counts, rank and credit bounds, admission and width. The cursor owns requests, indexed coverage, ordinal progress and delivery. The existing command buffers own ordered effects and exit. Range and Members describe indexed occurrences. A consuming ErrorBound adds one obstruction for any surviving unplaced evidence, independently of the number of reports. Use `evidence.js` for shared unions by role and the kernel for final deduplication. Delegate width arithmetic to D1. Evidence and placement references stay opaque to the index. No range-specific scheduler, host action, publication path or second Error collector.
- The adapter publishes structural state and prescribed writes from the same issued version, including when there are no indexed spans. Keep source uses releasable separately for the receiver, successful removal, direct result, outer scope and historical captures. An ordinary handoff keeps the version. A visible lookup stored as data transfers no repair authority. Reuse the existing ownership and copy-on-write rules.

### Pending selections and release

Evaluate the requested interval, support, width, selected evidence and effects **together in each live outcome**. Do not union possible endpoints and then ask who must be present. A result can be guaranteed to contain some interruption with no particular cause guaranteed. A Boolean, the whole exact failure, the number of reports, the causes of one report and permission to run a body are separate decisions. Apply [§5.16](array-rewrite-plan-claude.md#516-early-answers-and-implementation-cost) to each. For the named immediate cases let only the answer release the held input.

Keep the existing extreme tests as cheap sufficient proofs. A known protected end or an empty gap interval needs no interior lookup. Reuse indexed spans even when structural selections differ. Share the structural answer only for equivalent projections and duties on the same issued version. Test the one-cell table in both orders, with cold and warm caches, after collapse and through the ready descriptor path. Keep a needed rear distance usable before total length settles.

The [incremental layer](array-rewrite-plan-claude.md#57-work-l2-indexes-and-collapse) owns blockers and wakeups. Preserve undecided scalar cuts or map inputs until their last use. A sorting write can forget older locations while retaining their causes. A covered value run cannot generally forget the gaps underneath it. Retain a new choice before releasing the old one. End excluded uses promptly, including pending member evidence, summary references and subscriptions. A reader’s lease, a retained graph dependency, an older capture and a pending host duty have different lifetimes. A tiny retained selection must not keep a discarded history alive through a parent pointer, a cached union or a sequence prefix.

**Pending repair coordinates.** A group count is a Shape input to the [indexed coordinate calculation](array-rewrite-plan-claude.md#54-coordinates). Work on that same outcome throughout. Take `z = u.concat(["A","B"])` and double with `z = z.concat(z)` twice. Starts are 0, 2, 4, 6. For `a = z.slice(0,K)` followed by `repair(a)` with room, integer K from 0 to 8 gives indexed lengths `0,2,3,5,6,8,9,11,12` (`K + ceil(K/2)`). K = 0 selects no gap. This count changes slope repeatedly. Use the existing structural count demand without adding a breakpoint per start to the indexed map. Length waits. After `a.push!("T")`, `a.at(-1)` gives T now. Check the next selection and reversal, K rejection and both delivery orders with a held cell, before and after collapse. Keep a pending count or lookup on the shared dependency path. Never widen a settled result or replay its history to reconstruct the count.

A clean gap query cannot discharge [D12 after capture](array-rewrite-plan-claude.md#59-kernel-adapter). On late proof abandon the failed branch’s candidate-only work, keep independent uses of the same input and honor committed effects. Test the two §5.6 exports and queued versus started native calls through a finer selection. Check [shadow parity](array-rewrite-plan-claude.md#shadow-checkpoints) before synchronous delivery, partial spans, final closure and every dependent effect, then check parked progress. Compare public facts and effects independently of fragment layout.

## One storage design

Use a **persistent ordered sequence of disjoint gap runs** in the [private container](#private-interface). Each run describes consecutive gaps with the same group of structural occurrences and applicable evidence. Each occurrence can belong to several runs. Its logical ranges are the union of those gaps. Preserve each occurrence’s logical allowance and diagnostic roles even when two occurrences report the same Error. Share storage under the grouping rule below. Use no container for a clean version. One run fits in one record. A gap-only failure can reference just the group at its tied gap. Keep its diagnostic as evidence for the affected uses. It never participates in the count of structural occurrences or the sum of allowances.

After the [interior insertion](#an-insertion-creates-a-clean-interior) and the later failure F, only three runs are needed.

| Closed gaps | Contributions |
| --- | --- |
| 0 through 0 | E and F |
| 1 through 1 | F |
| 2 through 3 | E and F |

The outer runs can share one group. A full range query returns E on `[0,0]` and `[2,3]`, and F on **one** continuous `[0,3]` despite the changes in group. Each contributes its allowance once. A query for gap 1 returns only F.

### Grouping contributions safely

Two contributions proved to occupy **exactly the same set of gaps on this version** can be represented together. Every subsequent cut intersects both with the same interval. Every movement applies the same image to both sets. Thus they survive, split, contract or disappear together and always choose the same first gap. Keep [gap-local causes](#when-only-a-gap-can-change) on the affected portion of their support even in a combined group. An expansion duplicates the combined contribution once per actual use. This argument applies independently on each decided branch. It cannot merge pending alternatives, versions, entry constraints or uses with separate remaining duties.

Keep the combined D1 allowance after respecting any shared ceilings, and D10 references by role. Preserve captured bound dependencies until resolved. A common Error leaf does not imply common support. Equal extreme gaps, overlapping supports or matching at a single run boundary do not suffice. In the three-run table E and F coexist twice but the middle still needs F alone.

Group when equality is already cheap to establish. A sorting write gives every contribution full support, contraction to zero cells gives all survivors one gap, and two zero-cell expansions can meet at a single seam. Absorb a repeated addition with identical support without retaining an append log. No equality scan, global registry or per-origin record is required. Older captures keep their own representation. The independent oracle can keep every occurrence distinct.

**One ordering suffices.** With disjoint runs, starts and ends have the same order. For `[a,b]`, find the last run starting at or before a, include it if its end reaches a, then visit subsequent runs starting through b. Skip absent gaps. Stop on a sufficient proof or fold covered subtrees. Separate sorted endpoints for overlapping fragments can count matches but cannot supply the selected occurrences from that count.

### Sharing through edits and captures

Use the [shared cut](array-rewrite-plan-claude.md#shared-edit-description) to split only affected runs. Reuse untouched ranges across versions. Translate or reverse subtrees by their offsets and orientation. Coalesce adjacent runs only when the underlying occurrence groups and local evidence agree. A later full-range failure covers **every** current gap, including previously empty gaps. An insertion creates fresh gaps outside the old groups. Represent common additions once across a region. Expanding each group on every edit would recreate the history cost inside the index.

**One history.** For a sequence of h whole-range additions numbered 0 through h − 1, each gap inherits a suffix of the sequence. Store the first applicable offset. Offset h means no current contribution. Appending a new failure extends the sequence once. Fresh gaps take the new end offset. Within that sequence the smallest offset in a selected interval gives the union. Contraction takes the minimum over the **retained** gaps. Cutting an interior out of a splice successor removes its offsets before that minimum. Restrict local evidence by the same cut. Compression takes two minima, excluding the old right edge for the new left and the old left edge for the new right. A sorting write gives every gap the overall minimum. Clip spent prefixes so that a small capture cannot retain an excluded history. Combine adjacent additions that no surviving offset distinguishes on this version.

**First gaps in one history.** Start with minimum h and visit the offsets in order. A strict decrease from m to d reports exactly the additions in `[d,m)`. Earlier offsets already accounted for the suffix starting at m. Count these decreases, or fold equivalent run summaries. Reverse the walk for reversal. A structural selection starts a fresh walk on the surviving runs. Credit leaves the previous prefix in force. To materialize a prefix of reports, remove the corresponding suffix of additions in that history and cap its remaining offsets at the new end. Preserve older captures. Independent histories may start groups at the same gap, so combine their starts before counting reports.

**Optional shortcut within one history.** At a drop from m to d, a gap with offset x can contain a member of `[d,m)` exactly when `x < m`. Use the last such gap minus the reporting gap for this history’s contribution to `span`. Combine extents at the same reporting gap by maximum in the output coordinates. Subtree minima can skip entire runs when seeking it. For frequent prefix counts a subtree can also cache its fresh count C of strict drops starting at h. For an incoming minimum m, skip the subtree if its minimum is at least m. Otherwise, if the left child’s minimum is below m, descend left with m and add `C(parent) − C(left)` for the right. The right receives the same minimum as in a fresh walk. Otherwise descend right with m. Count a qualifying leaf once. Respect orientation, cuts and the captured end of the history. Derive these summaries only where needed to meet the work bounds. Never compare offsets across independent histories.

**Independent histories.** Offsets are comparable only within one sequence. Keep independent groups at a join, including multiple expansions of one source. Use shared references with compact multiplicities. An outer `flat` contribution can span an expanded child without covering its interior gaps. Keep later common additions shared across both histories. An indexed overwrite can collapse all value spans while the gap runs remain distinct.

**Check the join.** Start from the [E/F example](#only-selected-members-can-delay-exact-reporting). Fail `a.splice!(badH,0,"lost")` with a distinct H. The two gaps carry {E,H} and {F,H}. Capture `right = a.slice(-1)`. Then `removed = a.splice!(0,1)` selects {E,H}. The empty receiver now has only {F,H}, as does right on its trailing gap. Neither needs P. Each output has allowance two. In a separate run `pop!()` returns X and contracts **both** gaps into {E,F,H}, allowance three. Counting H twice gives four. Repeat with u on both ends. The two u expansions still count separately under contraction and both splice outputs now owe P’s member evidence. Drop one use at a time.

**Why sharing matters.** Start with N positions. At steps s = 1…N add a distinct full-range failure, then insert one cell before the tied interruption at `2s − 1`. Failure s ends with N − s + 2 fragments, for `N(N + 3)/2` logical fragments. At N = 1,024 these are 525,824 fragments on 2,048 distinct endpoint pairs. A prior scan of grouped records still visited 1,048,576 records across those edits. Check that full-range additions, shifts and reversal avoid rebuilding all runs, and that repeated expansion of an empty source stays compact.

**Fixed indexed size.** Make empty Scatter u and v carrying one omitted item each, with causes E and F. Start with `a = ["X"]`. At each step take `a = u.concat(a,v)` and issue `a.splice!(badH,0,"lost")` with the same H. At step N there is one cell and only three supports, {0}, {1} and {0,1}. Their weights are N each. The front and rear one-cell selections retain E,H and F,H respectively, with allowance 2N each. The whole has allowance 3N and three leaves. It has only two reports, {E,H} at 0 and F at 1. Their `maxMissing` values are 2N and N. At N = 1,024, enumerating the matching occurrences of all three queries after every edit would take 3,673,600 visits. Check N and 2N. With fixed leaves and dropped captures require compact live groups, no rescanning accumulated occurrences for these summaries, repeated counts, credit and individual report lookups and no history retained solely by spent offsets. Retain one earlier version, verify it separately and release it before repeating.

**Many distinct starts.** Start with `z = u.concat(["X"],u)` and repeat `z = z.concat(z)`. For n indexed cells every gap is a first gap. There are n + 1 reports, one distinct diagnostic E and `loopLength() = 2n + 1`. After 31 doublings the indexed length is 2³¹ and the logical count is M + 2. The final report is at gap n, rank 2n and reverse rank 0. At that scale use symbolic repetition for count, first credit then close, terminal rank and the repair boundary. Repair stores n − 1 reports and leaves two unplaced. An actual full Array copy would overflow. At smaller N and 2N also drain the loop and repair. Measure each demand separately. Reject work proportional to logical extent for a compact count or one credit, and retained history after closure. Contrast repeated zero-cell expansion at one start.

**Growing distinct starts.** From `a = []`, repeat `a.unshift!("X")`, `a.splice!(badE,0,"lost")` and `a.loopLength()` N times using the same E. At step N the supports are `[j,N]` for j = 0…N − 1. Expect N reports, each with `span = N − j` and `maxMissing = 1`, and count 2N. Reversal gives one group at 0, span N, bound N, count N + 1 and still just E. At N = 1,024 and 2,048 the N logical intervals cover 525,824 and 2,100,224 occurrence–gap pairs respectively. Do not enumerate those pairs or revisit every earlier start for each count. Measure counts at each step, one credit then close, all requested scalars on the final traversal, reversal and release with a retained then dropped capture. Separate work for issued edits and delivered items from history overhead.

**Mixed histories.** Build independent a and b by the growing-start sequence with distinct causes. Join `c = a.concat(b)`. Repeat an insertion before an interior tie, a fresh full-range omission and `c.loopLength()` N times. Vary the cut across the seam and both interiors. Also join two copies of c after a full-range omission and add another omission over both. Alternate reversal, clipping, a successful interior splice and its two successors, then partial repair with a reduced capacity. Keep and drop an older capture. Compare small prefixes to the explicit token walk. At N and 2N measure run visits, allocation, evidence references, wakeups and release for counts, both prefix queries, a single `locate`, `span`, one credit then close, full traversal and repair separately. Reject replay of either history per query, expansion to individual occurrence–gap pairs or growth with numeric extent for compact input.

Before a later edit, adding a contribution over all gaps gives exactly `{0} ∪ Starts(child)`. Its contribution joins or creates the first group and storing that group removes it entirely. It still belongs to every gap for subsequent cuts. Once split, use the first surviving gap across both sides. At a join count coincident starts once, regardless of how many histories contribute there. Show how these summaries compose and what they cost, including repeated cutouts. Do not infer a complexity bound for independent histories from the single-history offset shortcut.

Phase 2 may share balancing primitives with the indexed rope if their invariants and measured healthy cost permit it. Keep coalescing, capacity, gap coordinates and occurrence ownership local. Move the chosen storage details into the design document when it exists, retaining the interface, work bounds and discriminating cases here.

### Look up source gaps from a requested result

For a query on a known projection, the same index can be searched through the issued edit before materializing output runs. This can answer a selection without creating every output fragment. In particular a query spanning both sides of a split can request the original occurrence’s width once. First apply the directional selection to obtain the included integer gaps. A zero-cell selection can still supply one. For one primitive, orient its applicable source interval so that old gap g maps to a **contiguous** interval `[L(g), R(g)]` with both endpoints nondecreasing. A requested closed output interval `[a,b]` then reaches exactly the source interval from the first g with `R(g) ≥ a` to the last g with `L(g) ≤ b`. Missing or crossed bounds give the empty set. Both inequalities are necessary and together sufficient for intersection. Search the thresholds in existing summaries where possible, then request the needed summary.

**Restrict the domain first.** On a contiguous domain, the inverse of one contiguous request under such a primitive is contiguous or empty. A successful splice successor has removed Q. Intersect the inverse contraction with `[0,n] ∖ Q` before reducing to evidence. This can produce **two** intervals even for one contiguous request. For example `splice!(1,1)` on three indexed cells removes gap 1. A query for all successor gaps reaches {0,2,3}. A contribution on gap 1 alone must disappear. Pull the removed Array back through Q independently. A zero-count insertion leaves Q empty. Never fill in a discarded gap between surviving pieces.

A composition can yield more pieces. Split or project at the existing run boundaries and share decided results. Reduce one occurrence across all its surviving pieces once, carrying only matching local evidence. Do not sum widths of independent interval queries or turn a fragmented inverse into its enclosing interval. The same restriction applies to a forward split. No per-reader replay, history-sized list of composed breakpoints or fragment interface for consumers.

- Reflect the query for reversal. For concatenation or expansion handle each contributing occurrence separately, translating to its coordinates. Outer `flat` gaps use prefix counts, including repeated counts at skipped holes. A sorting write maps every contributing gap to the full output range. Use identity for an unchanged order with no sorting write.
- A compressed deletion maps every strictly interior old gap to **both** adjacent marker edges. Apply a subsequent insertion separately. Pull the query back through primitives in reverse order. A combined forward image can have holes even when every individual step has the interval property. Never replace that image with its outer bounds for an exact query. Branches or multiple contributing occurrences may need separate queries.
- **Stop at the nearest projected repair.** For a deferred projection the following rule is internal to `project`. For `t > 0` exclude every occurrence whose first gap on the **full pre-repair version** was at or before `g_(t−1)`. For surviving occurrences pull `[a,b]` back to `[a−t,b−t]` intersected with `[0,n]`. For `t = 0` use identity. Filtering only source coordinates can revive a later fragment of a stored occurrence. Subtracting its diagnostic can erase another occurrence of the same Error. Filter before reducing to evidence. A query for indexed cells uses [rank lookup](#one-ordered-projection) separately.
- At M = 2 start with `x = ["X"].concat(v)` and issue `x.splice!(badE,0,"lost")`. E covers 0–1 and F covers 1. After repair `[E,"X"]` has only F at 2. `x.slice(-1)` gives X with F alone, `x.slice(1,2)` gives healthy X. Old gap 1 contained both. Repeat with u in place of v. The rear still owes one E, even after overwriting the stored E. Check search misses with matching cuts, removal, another repair and agreement of cold and cached queries through pending selection and collapse.

- **Two repairs.** At M = 3 take `u.concat(["A"],v,["B"],w)` with singleton causes E, F and G in order. Repair gives indexed `[E,A,B]` with F at 2 and G at 3. `splice!(0,1)` takes the stored E and leaves F at 1 and G at 2 on `[A,B]`. A second repair gives `[A,F,B]` with G at 3. `slice(-1)` takes B with G and `slice(2,3)` takes B alone. Reverse just before the second repair on a fresh copy. Now G starts at 0 and F at 1. Expect `[G,B,A]` with F at 2. `slice(2,3)` takes A with F, `slice(-1)` takes A alone. Use each intermediate version’s own starts. Retain older captures and repeat with equal leaves, held controls, cold queries and collapsed structure.
- Compare with [the compression case](array-rewrite-plan-claude.md#protected-ends). Start with `a = [A].concat(u,[B])` where u has no cells and has E at its only gap. Issue `r = a.splice!(-2,badCount,"M")` with failure F. Compression sends E at 1 to gaps 0 and 1. Inserting after the tie moves those to 0 and 2. Indexed data is `["M",marker(F)]` and r reports F. v97 retains E on both one-item slices. Under finer selection the front `slice(0,1)` includes gap 0 and still owes E. The rear `slice(-2,-1)` asks for `(0,1]`, so it selects only gap 1, has no E and admits Complete. Neither includes the marker. Repeat at start 0. E reaches 1 and 2, so both policies exclude E at the front and retain it at the rear.

Use this calculation only within the [composition bounds](array-rewrite-plan-claude.md#54-coordinates). Share remaining dependencies between readers. Do not retain an edit log to answer a later query or replay a chain per reader.

## Sequential equivalence through recovery

**Compare the program after each issued change.** A failure leaves the version on which the next edit acts. A correction can make a later observation independent of the failed input while the first call and an older capture still need it. Late settlement must neither undo the correction nor erase the failure from its original readers. A successful retry has exactly the effects of the new command. It clears only what that command actually replaces or repairs.

### One ordinary Array as a reference

Use the existing [catalogue and harness](array-rewrite-plan-claude.md#harness) and [L0](array-rewrite-plan-claude.md#verification-layers). For each short program fix all input outcomes first. Run the commands in issuance order on an ordinary JavaScript Array. Use native operations for the indexed work. Save copies at capture points, preserving holes and distinguishing equal occurrences. Track prescribed writes separately, since native mutation keeps the same object. Spell out exceptional steps independently with labeled Error cells, placement status and explicit sets of gap tokens as needed. Never pass a rejected Promise to native `fill` or reuse the engine’s recovery or range helpers. A healthy run with the bad step omitted is an additional check only where the correction should restore that result.

**Independent missing-item check.** Separately insert one unique tagged item into an ordinary Array at each possible gap in turn. For a single successful `slice`, forward or backward search for the tag, or splice, compare native inclusion of the tag with whether that gap was selected. Check whether it remains in the splice receiver too. Enumerate n = 0…4, omissions, explicit undefined, mixed anchors, both infinities, negative zero, fractions and integers just inside and outside each edge. Record the canonical empty-source splice difference separately. A positive start past that empty source can exclude the tag in native code. The Scatter splice still starts before gap 0. Never apply that exception to slice or search. Compare supported healthy cells independently on the actual indexed Array.

This check tests membership for one missing item and one operation. For example, `["A",tag].slice(-1)` contains only the tag while a recovered `["A"]` with E at 1 retains A and E in its rear slice. Two omitted items after A can leave a hypothetical item in `slice(2)` even though that cut misses gap 1. No command addresses hypothetical successful indexes through an allowance. Use the token walk and the sequential recovered execution for repeated edits, multiple omissions, repair and observations.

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

Change the correction to `fill!(9,1)`. With P = 4 the first three positions are available. Export must wait for K. A start of 2 leaves `[4,9,9,1]` and failure leaves `[4,9,9,E]`, so export reports E on that branch. These are the rewrite’s fixed-slot rules in all modes ([D8](array-uncertainty-window.md#35-other-modes)).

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
| Text and scalar arguments | `x.toString()`, `x.join(P)` and `[x].join()` owe E and F. P is unused at length one. `["A","B"].join(x)` fails converting its required separator. `["A"].join(x)` gives "A". A needed Array-valued bound, index, count or depth uses intrinsic joining once and follows the receiving method’s failed-control rule. Compare `["A","B"].at(x)` with `[].at(x)` and `["A","B"].splice!(x,0)`. The latter two need no conversion. |
| Ranking and host calls | `x.toSorted()` ranks the one present item without comparison and resets both supports. `[x].toSorted(cmp)` retains one child without calling cmp. `[x,"A"].toSorted(cmp)` requires argument export, so E and F prevent every comparator call. Default key conversion also fails there. Compare `sort!` and its repair baseline. For a native call with x as argument require zero calls on export failure. With a healthy selection require one call on the issued copy and preserve aliasing within the argument batch. |
| Logical delivery | `x.loopLength()` is 3. The [two reports](#reporting-at-the-first-surviving-gap) order E,X,F. A break at X suppresses only the later F effects. Bind E before F. Check indexed X arriving before or after either binding, a pending first diagnostic, [report metadata](#report-metadata), a copy and independent correction of each stored Error. Structural selection still uses the original gaps. |

**Same loop, different indexed observations.** At M = 2 retain the x above before and after `repair(x)`. Both traverse E,X,F, count 3, and owe E and F to `getErrors` and deep export. The second version stores E and leaves F at gap 2. Check the observations together.

| Request | Before repair | After repair |
| --- | --- | --- |
| `length`, `at(0)` | 1, X | 2, E |
| `includes("X")`, `indexOf("X")`, `lastIndexOf("X")` | true, 0, 0 | true, E (D18), 1 |
| `asComplete()` | Refuses with E and F | Refuses with F alone |
| `join(P)` with P held | E and F now | Wait for P. A successful separator gives E and F. A failed separator gives its own failure alone. |
| First and final loop items | Reports at gaps 0 and 1 | Stored E has no report fields. F still has rank 2 and now starts at 2. |

Retain both versions through a nested handoff. Issue a native call with each version as an argument. Both exports fail and neither invokes the host. Correct each owner independently and require one call per fresh healthy argument.

Run the table of routes again with the original `x` in a held parent, a captured old version and a fresh receiver. Use a held member that can add G to E alone. A right selection excludes it, a whole report still needs it and a definite identity hit ignores it. Then use F itself as that member. Sharing a leaf across roles cannot make a discarded occurrence survive. Check the [native argument boundary](run.md) separately from controlled method consumption. Test both directions of the handoff with and without a subsequent correction. Only declared effects, observable writes, membership and answer deadlines matter. Physical inspection order is not an observable.

The [earlier model and incumbent evidence](array-rewrite-history.md#scatter-evidence-through-v102) records the policies in force during those checks. Run the current selection and recovery cases independently.

## Decision and acceptance

Apply the [D30 acceptance cases](array-scatter-assignment.md#implementation-and-acceptance) beside these checks. Pair an ordinary interior F with a failed key E. Pair an ordinary terminal F with a bounds rejection R. Repeat with a shared leaf, before and after append, reversal, transfer, shallow repair and reset. Run [D31](array-method-additions.md#required-checkpoints) over the same tagged gaps, including count zero, exact fit from each side, overrun, a failed growth before an append, a trim to zero and a rear search miss.

**D26 uses exact intersection with independently anchored cuts, the [structural write rule](#writes-and-identity) and [one report per distinct first gap](#reporting-at-the-first-surviving-gap).** Keep D11 markers, the static zero-length reset and the existing conversion boundary. There is no requirement to build competing indexes or run a storage comparison.

1. **Prove membership in both directions.** Start with the [native tagged-item check](#one-ordinary-array-as-a-reference). Use the independent token oracle for small programs. For each required unplaced contribution, identify a selected source gap. For each retained gap, verify its occurrence, rebased location, role and allowance after the next edit. Reject any missing or additional contribution even when the Boolean and final diagnostic leaves agree. Include zero-cell selections in each direction, gap-only failures, partition before contraction, repeated drains and a retained local cause. Include the equal-endpoint histories, mixed anchors after sorting, contraction at a join and a split followed by another selection. For delivery, mark only the first surviving token per structural occurrence, then combine at each marked gap. Check that each contribution appears once, each group has a common witness and each selected leaf keeps its identity. Mutate the model to group by overlap, by leaf, by fragment and at the final gap. Also inject a lost singleton at equal cuts, a gap copied to both outputs, a failure spread to an unaffected fragment, an ancestry-based rejoin across issued copies, a residual fragment of a stored group, a discarded group at capacity and diagnostic subtraction in place of whole-occurrence exclusion.
2. **Check determinism and waits.** Use the same issued examples under ready, synchronous, held, never-settling, invalid and rejected inputs and both delivery orders. Compare fresh evaluation, incremental answers and live kernel operations at the applicable phase. Check [pending scheduling](#scheduling-with-held-inputs), the grouped and partial-capacity repairs, [ordinal delivery](#ordinal-delivery) through moving, coalescing and skipped reports, increasing grants and certified jumps, independently requested scalar fields after closure, the independent tail, the necessary wait and [recovery against a sequential Array](#sequential-equivalence-through-recovery). Distinguish failure certainty, exact reporting, permission to run a body, identity and effects. Inject a lost split, a duplicated allowance, a dropped singleton, a duplicated ordinal after widening, a rank mistaken for a gap, a span that waits for a common offset and a wrong answer closed before the batch check.
3. **Verify the chosen storage under the existing work bounds.** Focus on the fragment-growth sequence, the independent join above, both distinct-start workloads, mixed histories and the two-repair case and repeated zero-cell expansions and [pending cuts after a full overwrite](array-rewrite-plan-claude.md#57-work-l2-indexes-and-collapse). Check visits, allocations, subscriptions, wakeups and release after dropping old captures. Measure count-only, a single credit then close, a full loop, each requested scalar field and repair separately. Reject avoidable quadratic history, work proportional to numeric extent, additional traversal of healthy Arrays or retention of excluded evidence. A failed bound calls for a change inside the container while preserving exact membership.

Use the [existing phases](array-rewrite-plan-claude.md#7-phases). Phase 0 catalogues these witnesses and old outcomes. Once the catalogue has stable case identifiers, move redundant permutations there and keep the defining controls here. Phase 1 supplies the independent list model and timing verdicts. Phase 2 fixes the pure interface and its work argument. Gate A exercises one real split in its existing two-output group and a held two-group cursor in its recovery group. Phases 4 and 5 complete the transfers and verify incremental work, respectively. Phase 6 verifies host use, graph publication, capture and release through public operations. Carry the agreed examples into the method, iteration and integration contracts at their assigned migration points. Ship one Scatter policy. The v97 aggregate and v98 report placement are comparison evidence only.
