# Twelve additional logical Array methods

**D31, 15 December 2026.** Part of [plan v108](array-rewrite-plan-claude.md#additional-array-methods). This is a rewrite target. The incumbent kernel keeps its current method table until integration.

## Public surface

Each row is a separate controlled method with positional arguments. The example spelling `a.growTo!(n)` abbreviates `a!.growTo(n)`. The method name passed to dispatch is `growTo`. The bang selects mutation authority.

| Call | Successful result or edit |
| --- | --- |
| `a.growTo!(n)` | Raise indexed length L to `max(L,n)`. |
| `a.trimTo!(n)` | Lower it to `min(L,n)`. |
| `a.growBy!(n)` | Extend it to `L+n`. |
| `a.trimBy!(n)` | Shorten it to `max(0,L−n)`. |
| `a.setAt!(i,v)` | Replace the selected slot, including a hole. |
| `a.deleteAt!(i)` | Clear that slot to a hole. |
| `a.hasOwnAt(i)` | Return a Boolean for effective indexed presence. |
| `a.lengthAtLeast(n)` | Return whether the indexed length is at least n. |
| `a.lastOffsetOf(v)` | Return the zero-based distance of the last match from the rear, or −1 on a miss. |
| `a.sliceCount(start,count)` | Return a fresh sparse selection of at most count positions. |
| `a.fillCount!(v,start,count)` | Overwrite at most count positions with v. |
| `a.copyWithinCount!(target,start,count)` | Copy at most count positions within the same Array. |

Keep all existing signatures, omission rules and ignored extra arguments. In particular `splice!` and `toSpliced` still treat every argument after `deleteCount` as an item. Add no options records, named arguments, search limits or trailing `maxCount`. Native JavaScript Arrays and external methods keep their own contracts.

### Issuance and results

- The eight mutators return the published receiver version on success, including the unchanged version on a no-op. The four observers leave it alone. Apply [principle 13](array-rewrite-plan-claude.md#51-principles) and the `MutationCalledAsObservation` and `ObservationCalledAsMutation` checks to every name. Keep ordinary dispatch, selected authority and [broader scope recovery](array-rewrite-plan-claude.md#explicit-scope-and-receiver-recovery).
- A required mutator control failure or definite rejected write fails the direct call with its own causes. If a settled window alone makes success of `setAt!` undecidable, its width causes fail the direct call. Publish the receiver's specified recovery independently. The `undefined` acknowledgment of path assignment and deletion stays specific to those commands. A stored payload is data. Its pending delivery or poison alone never fails a successful call. Keep the captured result, earlier aliases and later edits on their own versions.
- Capture receiver mode and control positions at issuance. Use [D17](array-rewrite-plan-claude.md#51-principles) per result, position, gap and prescribed effect before consuming an argument. Convert a needed input once at its own context. Retain no unused payload. An omitted position supplies `undefined` under the rules below. Ignore extras. Preserve independent evaluation effects.
- Use one captured predecessor. Apply [D1 and D12](array-rewrite-plan-claude.md#52-nodes) to full logical widths and exact derived coordinates. Let M = `0xffffffff`, the maximum native length. Check the actual produced layout and inherited producer duties. A possible overflow alone adds no wait. An actual proof uses the ordinary local failure and publication rules. Never enumerate a logical width to compute a bound.
- Evaluate live outcomes separately, including rejection. Answer each agreed fact at its required checkpoint. For a settled Stream or Complete window let f and b count prefix and suffix positions, and let m be its maximum width. Length ranges from `N = f+b` to `H = N+m`, possibly without a finite upper bound. On a fixed length take `N = H = L`. Apply [E11](array-uncertainty-window.md#4-operations) to those widths. Do not feed a public `length` Error into the next edit as a failed argument. D23 publishes a write taken at any settled width. A live input that still decides whether a write occurs can delay identity alone.

## Directional resize

Use the static length conversion for n. After Cascada's numeric conversion require an integer in `[0,M]`, accepting −0 as 0. Preserve a conversion failure. An invalid converted amount gives `InvalidArrayLength`. A valid `growBy!` that produces too many positions gives `ArrayCapacityExceeded`. On a full Array `growTo!(M)` does nothing and `growBy!(1)` overflows.

For each input length L compute T from the public table. Forward `[0,min(L,T))`, discard the clipped tail and extend with clean **holes**. Use the existing resize transition, including required completion of discarded entries, sparse storage, ownership and overlay maintenance. Never read a discarded payload to compute length. A later growth cannot revive a discarded placement. The four length projections share `clamp(L + offset, floor, ceiling)` with an open upper end where applicable. Preserve the uncapped addition for D12. A held grow cannot shrink the prefix. A held trim cannot increase the upper bound. Observe those facts even while the direct result still owes the control's success.

- Prescribe a length write exactly where T differs from L. A no-op keeps identity and every report. Static `length = n` and `splice!` retain their prescribed writes.
- In Scatter extend **after** the old terminal gap. On trim map every old gap g to `min(g,T)`, including when T is zero. Keep each occurrence, its local causes and its allowance. Recompute groups at coincident starts. Neither trim returns a removed Array. D30 rejections remain on the receiver. A successful [explicit `length = m`](array-scatter.md#explicit-length-writes) keeps only gaps below m, even at equal length. Only m = 0 resets D30 rejections too. Whole replacement still takes the replacement's state.
- For Stream and Complete, map the old length endpoints through T. Use fixed slots when the endpoints agree. Otherwise apply E11 to the surviving prefix and possible holes. A fixed `growBy!` appends its holes to the suffix. `trimBy!` retains precisely the prefix left after dropping up to n rear positions. For `growTo!` raising the minimum, establish the first n positions from the front, using the old occupant where present and a hole where short. For `trimTo!` use the retained front range as for `slice(0,n)`. Preserve the original split on a no-op. Resolve any surviving window and fixed-slot disagreements by the [window rules](array-uncertainty-window.md#fixed-output-slots).

### Failed resize

Use the direction of the request. First exclude irrelevant amounts. On a certainly empty Array both trims succeed unchanged even with a held or rejected n. On a full Array `growTo!` does likewise. `growBy!` on a full Array still distinguishes zero and positive amounts. Compare ordinary edits before D12. A failed amount never proves an overflow. In the table L is the captured indexed length in Scatter. In the other modes N and H describe the old layout. Apply the bounds per live predecessor before joining results.

| Effective failure E | Scatter | Stream and Complete |
| --- | --- | --- |
| `growTo!` | Keep all L slots. Add one D26 occurrence at gap L with allowance `M−L`. | Allow lengths `[N,max(H,M)]`. |
| `growBy!` | Keep all L slots. Add one D26 occurrence at gap L with allowance M. | Allow lengths `[N,H+M]`. |
| `trimTo!` | Apply failed truncation below. | Allow lengths `[0,min(H,M)]`. |
| `trimBy!` | Apply failed truncation below. | Allow lengths `[max(0,N−M),H]`. |

**Scatter.** A failed growth loses one possible extension at the old end. Its allowance is the largest requested addition before the capacity test. It creates no indexed cell. A failed truncation keeps the old count and marks every old position that could be discarded, including holes, with structural loss. On a nonempty ordinary Array that is every position. Each marker owes E and its own possible survivor's D9 evidence. Keep old gaps at their recovered coordinates. Use the static length failure rule for these marked cells. They remain loss markers through shallow repair. No extra gap, removed output or splice compression follows. Overwriting or dropping a marker removes that use. A growth gap follows ordinary [D26 selection and repair](array-scatter.md#repair-and-capacity). Keep independent receiver diagnostics.

**Stream and Complete.** Map each old width and each permitted n before merging. The table gives the extrema, with unbounded H handled symbolically. Keep E among the causes of uncertain width and only the old causes and members that can contribute. A failed growth on a fixed Array keeps the entire prefix followed by one window of possible clean holes. On a prior window keep the original prefix and resolve the other guaranteed front positions from the old layout. The possible extension supplies only holes. A failed trim on a fixed nonempty Array leaves a window of maximum L containing the possible survivors. Keep independent member Errors out of the length result. Apply D3 on repair. No edit retries the failed request.

For example, on Scatter `["A","B"]` after `growBy!(badE)`, both reads are healthy and the terminal gap reports E. After `push!("T")` the report precedes T. The rear selection `sliceCount(-1,1)` takes T alone. On a fresh copy after `trimBy!(badE)` both positions are loss markers. Overwrite slot 0 and trim to one to remove both uses. The original direct failure and earlier capture still owe E.

## Signed points and scalar observations

Use `at` conversion for i (the ordinary Cascada integer-or-infinity control). After conversion −0 is front zero. Test a front i in `[0,M)` or a rear distance `t = −i` in `[1,M]`. A valid address selects only if `i < L` at the front or `t ≤ L` at the rear. Every other converted address misses. Keep the chosen anchor. A rear point never clamps onto the first cell of a short Array. On `[7]`, `setAt!(-2,9)` rejects and `deleteAt!(-2)` does nothing. The counted fill `fillCount!(9,-2,1)` clamps to the start and replaces 7. This leaves bracket-key validation unchanged.

| Method | Selected | Miss | Required control failure |
| --- | --- | --- | --- |
| `setAt!` | Apply [D30](array-scatter-assignment.md#decide-the-write-once) at that point, even over an old Error or a hole. | Record the same receiver rejection as a bounds miss with `PropertyValidation` at the call. Give the attempted signed address. Discard the unplaced payload. | Use the D30 Error cells and record the same cause once on the receiver. |
| `deleteAt!` | Use ordinary deletion, clearing the selected occupant and status. Deleting a clean hole prescribes no write. | Leave the receiver unchanged. | Use the [failed deletion rule](array-uncertainty-window.md#7-whole-array-failure). Keep clean holes. Mark only reachable candidates with data or status. |
| `hasOwnAt` | Read effective presence only. | Return `false`. | Return the required conversion or input Error. |

Apply the mirrored [window bounds test](array-scatter-assignment.md#existing-windows-and-live-bounds) after restricting to legal addresses. A front i below N or a rear distance t at most N guarantees a point. Honor D15 on its own side for an effective guaranteed write. A front i at least H or t above H proves a miss. For `N ≤ i < H` or `N < t ≤ H` apply E11 to the conditional edit. With a settled window, fail the **direct** `setAt!` result with the existing width causes. Keep the published receiver usable with no new rejection or invented bounds cause. For `deleteAt!` both hitting and missing succeed, so return the recovered receiver. A live selector keeps the real success and rejection alternatives until decided.

On failed signed input cover the union of reachable front and rear positions once. The [copying replacement](array-scatter-assignment.md#the-with-method) shares the signed edit. A singleton distinguishes hit from miss for both methods. A failed deletion or range control has no rejection to record. `deleteAt!` ignores a failed index on all clean holes, but a flag over a hole can be cleared and matters. `hasOwnAt` ignores the index whenever every candidate is absent, including an Array consisting entirely of plain or flagged holes.

**Presence.** A pending or poisoned payload and an indexed Error cell are present, including a failed write into a former hole. A plain hole or a kernel flag over a definite hole is absent. An in-range hole still counts for length. Inspect neither an old payload nor its child graph. If every candidate has the same Boolean answer, return it now. Preserve a live difference even if all point reads give `undefined`. For an irreversible window disagreement return the width causes (D2). Presence consumes no member payload. A positional failure already represented by a definite Error slot has a decided presence.

Use the window's uniform presence proof where available, independently of D5 value agreement. When building or changing a window, project the possible **effective** presence bits of its cells from the same candidates as the sparse transfer. All holes, all present and no uniform proof suffice. Include absence beyond the end separately at query time. A fresh unknown contribution permits both. A run supplied solely by growth is all holes. A covering fill establishes all present even for `undefined`. A partial deletion can lose that proof. Carry the projection through transfers and drop it with the window. A definite clean hole reads as `undefined`. Keep any independently required status separate. Uniform absence alone cannot establish a clean read. No per-index exception table or second walk is needed. Ordinary fixed slots keep [their existing resolution](array-uncertainty-window.md#fixed-output-slots).

**Threshold.** `lengthAtLeast(n)` compares the full indexed length with the scalar after ordinary Cascada numeric conversion. Use `L >= n`, including fractional thresholds. `NaN` and positive infinity give false. A nonpositive threshold gives true. An unbounded maximum still represents only finite lengths. For a finite positive threshold ask Shape's `InRange(ceil(n)−1)` in logical width arithmetic. Count holes and indexed markers. Exclude loop reports, D26 allowances and receiver rejections. Return true at or below the least length and false above the greatest. Otherwise follow the live threshold until decided or return the settled width causes. Do not read the exact length or subscribe to member diagnostics. A failed required threshold supplies its own failure.

**Rear search.** `lastOffsetOf(v)` has one argument. Use the full `lastIndexOf(v)` search with its start omitted. Reuse strict comparison and captured identities, sparse skips, candidate pruning, the first directional obstruction and D19. A hit at j gives `L−1−j`. Ask for that rear distance directly. A settled window costs its width causes only when the winning distance still varies, subject to the ordinary earlier obstruction and comparison rules. A miss gives −1 after resolving all eligible evidence, including every selected D26 gap. A certain hit needs no earlier front positions. Never densify to reverse the search. For `[undefined, ,]` the offset of `undefined` is 1. A caller with a hit d can use `at(-1-d)`.

## Counted ranges

Take the existing signed start and target conversions and normalize each to `[0,L]`. Write S and T for the resulting front coordinates. Convert count by the same rule as an **explicit** splice deletion count, `C = max(0, ToIntegerOrInfinity(count))` using Cascada conversions. Omission and `undefined` give zero here. Infinity reaches the end. Retain the requested C and the original side of each anchor before clipping.

Compute `D = min(C,L−S)`. For copying use `K = min(D,L−T)`. Clip before adding and apply these formulas independently at each possible L. Never lower to a second raw end argument. On `["A","B"]`, `sliceCount(-3,1)` gives `["A"]` and `slice(-3,-2)` gives `[]`.

**Range clipping.** The count is an upper bound. A partial fit writes the available range and an empty fit does nothing. Both succeed without a terminal Error, including when the start or target lies beyond the end. On fresh `["A","B"]`, `fillCount!("X",1,10)` gives `["A","X"]` and `fillCount!("X",5,1)` changes nothing. `setAt!(5,"X")` rejects. `deleteAt!(5)` succeeds without a write. Keep these distinctions even for count one. A failed required range control can still produce indexed Errors and a direct failure.

| Operation | Mapping and effects |
| --- | --- |
| `sliceCount` | Select `[S,S+D)` from the captured source. Transfer sparse slots, roles and overlays. Select the source gaps below. Keep the receiver unchanged. The new Array takes its source mode and leaves behind source-container rejections. |
| `fillCount!` | Fill `[S,S+D)` with the captured v. Use `fill!` replacement, identity and payload rules. |
| `copyWithinCount!` | At destination `i ≥ T` with `i−T < K` read predecessor `S+(i−T)`. Preserve sparse deletion, selected status and the [copy write rules](array-method-specification.md#copywithins-coupled-coordinates). Overlap uses the same pre-edit version. |

Both overwrites preserve receiver length and gap support. Zero count selects no cell and no gap. Ignore unused start, target and payload inputs, including failures. A proved self-copy prescribes no writes and ignores the count. A copy between clean hole runs also preserves identity. A pending or failed source start can affect only destinations with `0 ≤ i−T < C` when T and C are known. Continue to exclude self-only and other nonwriting choices. For an eligible i with fixed T and failed start, possible copied sources run from `i−T` through `L−1`. Discard the self case as a write and keep the old destination as a possible survivor. Intersect the source set with the other live guards before collecting causes. For a failed control use the ordinary conditional fill or copy rule at each reachable destination. Include the relevant control causes, old and possible supplied data under D9. An unaffected position keeps its own state and no related wait. Use the counted guard for source survival, deep queries and write proofs too.

**Existing windows.** Apply E11 to these mappings. For a counted fill with front start, extend the front under D15 through the guaranteed nonempty written interval up to `min(N,S+C)`, using S at N. For a rear start `−t` with `t ≤ N` and positive count, extend the rear through distance t. Require a forced extension only beyond the existing end on that side. Use E11 without a forced split for an uncertain clamp or no guaranteed write. Copying has no forced split. A failed slice control uses the possible widths of the **counted output**. A failed start ranges from zero to L and a failed count from zero through the end. The minimum is zero and the maximum is the largest possible D. Keep the failure as a width cause if the width varies. Include only possible members. A live control keeps its own alternatives until settlement.

### Counted cuts in Scatter

Use the [slice start side](array-scatter.md#cuts-select-cells-and-gaps-separately), including on an indexed-empty source. Advance by C, retaining that side on an exact fit and ending after the last gap on strict overrun. Select only gaps enclosed between the cuts and rebase by S. The removed result of a successful `splice!(start,C)` uses the same cuts, including [on zero indexed cells](array-scatter.md#splice-on-zero-indexed-cells). On `["X"]` with G before X and H after it, `sliceCount(0,1)` takes G, `sliceCount(-1,1)` takes H, `sliceCount(0,2)` takes both and count zero takes neither. On an indexed-empty source with G at gap 0, `sliceCount(0,1)` takes G and `sliceCount(1,1)` excludes it.

### Failed counted selection

Use [the common Scatter selection rule](array-scatter.md#failed-slice-selection) on a fixed source of length L. Recover in **output coordinates**. For each possible output position j make one indexed structural loss marker if membership or origin depends on the failed control. Attach the relevant failed controls and the D9 Errors of exactly the source slots able to supply j. Include their retained obligations. No source slot gets guessed or replayed. Before merging results apply D17 to the selection of each cell and occupied gap.

| Required failure | Indexed length | Possible source indexes for output j |
| --- | --- | --- |
| Count only, established S | `L−S` | `S+j` |
| Start only, established C | `min(L,C)` | `[j,L)` |
| Both | L | `[j,L)` |

An old gap g contributes once per original occurrence, at the union of its rebased locations over requests selecting it. Keep distinct local evidence separate. With fixed S and failed count use the through-end cut from S. With failed start and positive C each g maps to the closed interval `[0,min(g,C)]`. For both failures use `[0,g]`. A front start at g can put the gap at zero. For a positive distance d through the count, start at `g−d`, choosing the rear spelling when d equals the count to include the right tie. Larger distances cannot qualify. A known zero count ignores the failed start. Where only gap selection can change, [attach the failure locally](array-scatter.md#when-only-a-gap-can-change) without adding a marker or an occurrence. Keep ordinary indexed recovery where cells can change. The cap bounds indexed width, independently of report count or future repair.

For `[badF,"B",badG].sliceCount(badE,2)` the two markers owe `{E,F,G}` and `{E,G}` respectively. With count 1 the only marker still owes all three. On a fresh source carrying just a gap cause U at 2, the failed-start selection of count 1 carries U at gaps 0 and 1 under one allowance. A subsequent front or rear cut can take U. Simply taking `slice(0,1)` of the unbounded failed selection would discard the image at gap 1. Counted selection includes that tie because a rear start can reach it. Earlier captures keep their original support.

## Implementation and acceptance

Use the existing Shape threshold, Range, Members, ErrorBound and issued Edit. Give the rear search client its result coordinate and the three interval methods a counted cut. Share conversions, predecessor selection, the D30 bounds decision, publication and last-use release. No execution of user-visible intermediate methods, synthetic Promise for an end or second edit history. Keep a failed ordinary or counted start as a mapping from j to a suffix range. Share suffix diagnostics and gap images. Do not enumerate every pair of source and output positions. Over repeated failures compose the surviving ranges, keeping each distinct cause once per required use. Check loss of the last use under clipping, replacement and owner release. The ordinary [composition bounds](array-rewrite-plan-claude.md#54-coordinates) and [copy proofs](array-rewrite-plan-claude.md#56-when-an-error-is-certain-one-counting-rule) apply to these forms. Keep each single operation exact.

### Required checkpoints

Run fresh programs in all three modes unless a mode is explicit. Each `badE` supplies poison with cause E. K and P are held inputs. Hold each control through the specified answers, then test success, invalid conversion, rejection and synchronous delivery. Use only relevant alternatives. Distinguish a pending result from an independent receiver read. Repeat with old captures, unused results and narrower and broader authority.

| Program | Expected behavior |
| --- | --- |
| On `["A","B"]` call `growTo!(K)` or `growBy!(K)` and save the direct result | Position 0 gives A immediately. The direct result can still fail. On rejection the old cells survive. Compare a held trim, which can remove either position. |
| On Scatter `["A","B"]` fail a growth with G and an out-of-bounds assignment with R. Capture old, then `trimTo!(0)` | Indexed length 0 and one combined report at 0. The old report remains at 2. On independent copies, shallow repair gives `[G]` and static `length = 0` gives healthy `[]`. |
| Compare `length = 1`, `trimTo!(1)` and `growTo!(1)` on fresh one-cell Scatter Arrays with G only at 1 | The explicit write publishes and removes G. Both directional calls are no-ops, preserving G and identity. After `["A","B"].growTo!(badG)` compare shortening to 1 by assignment (clean) and by `trimBy!(1)` (G at 1). |
| `a = ["A","B","C","D"]`, `a.splice!(1,K)`, `a.growTo!(3)`, `a[2] = "X"` | Slot 2 is X now. K = 0 keeps D. On a fresh version `trimTo!(3)` instead proves index 3 absent. |
| `a = ["A"].concat(["X","Y","Z"].slice(0,K),["B","C","D"])` | Length is 4 to 7. `lengthAtLeast(4)` is true, `lengthAtLeast(8)` false, `lengthAtLeast(5)` waits. `lastOffsetOf("C")` gives 1 now. `lastIndexOf("C")` needs the middle width. |
| On separate copies of that a apply `growBy!(2)`, `trimBy!(2)`, `setAt!(-2,"W")` or `deleteAt!(-2)` | Immediately read D at −3 and two trailing holes, B at −1, W at −2 or `hasOwnAt(-2)` false respectively. The old −2 still gives C. |
| `[P, ,undefined]` with P held | Presence at 0, 1, 2 and −4 gives true, false, true and false now. A flagged hole is absent. `hasOwnAt(badE)` on only flagged holes gives false. A D30 failed write over a hole is present before and after repair. |
| On `["A"]` issue `setAt!(-2,P)`, then append | Definite rejection. P stays unused. The later append cannot rescue the attempt. A fresh `deleteAt!(-2)` on the singleton preserves identity. |
| `a = ["A","B"].asStream().concat(["C"].asStream().slice(0,K))`, `r = a.setAt!(2,"Z")` | `a[0]` gives A now. `r[0]` waits. K = 0 gives a bounds rejection and direct failure. K = 1 gives a successful receiver with Z at 2. Failure E leaves the conditional write in the window with no rejection, and r fails at its root with E. Mirror at −3 and compare `deleteAt!`. |
| Repeat with the literal `["C"].slice(0,K)` as the child | On failure the Scatter child supplies one fixed loss marker. The successful write replaces it. Check the returned receiver separately from the held-control alternatives. |
| On the first Stream input, instead call `a.fillCount!("X",1,2)` | Position 1 gives X before K. Both lengths 2 and 3 succeed. Neither clipping nor a settled width adds a rejection. Check `copyWithinCount!(5,0,2)` on the same short inputs as an identity-preserving miss. |
| `a = ["A","B"].concat(["C","D"].slice(0,K))`, `a.fillCount!("X",-3,2)` | Position 1 is X for lengths 2, 3 and 4, available before K. `fill!("X",-3,-1)` misses it at length 2. |
| `a = ["A","B","C","D"]`, `a.copyWithinCount!(0,K,1)` | Positions 1–3 stay readable now, even on rejection. Only 0 can be damaged. Compare zero count, self-copy, both overlap directions and a sparse source over a flagged destination. |
| `b = ["A","B","C"].sliceCount(K,1)` | `b[1]` is absent now. Rejection gives one loss marker in Scatter and a window of maximum one in Stream and Complete. Verify each candidate's cause and the gap-only controls above. |
| `a = [1].asStream()`, `a.growTo!(badE)`, `old = a`, `a.fill!(undefined,1)` | Both versions read `undefined` at 1 and owe E for `lengthAtLeast(2)`. `old.hasOwnAt(1)` is false. `a.hasOwnAt(1)` owes E because the position could be present or past the end. |
| In Scatter use an indexed-empty source with G at gap 0, then `sliceCount(K,1)` | Indexed length 0 now. A start of 0 takes G. A start of 1 excludes it. A failed start E yields one report with G and E, with no new allowance. `lastOffsetOf(P)` on that result owes the obstruction without consuming P. A second `slice(-1,1)` retains the report. Compare a requested count of zero, which never selects a gap. |
| Empty, sparse M−1 and full M Arrays | Pair each zero adjustment with a real change. Check D17, D23, direct-result identity, retained terminal groups, exact reset and actual versus possible D12 overflow. Exercise a window extending past M and the derived-coordinate cases beyond 2⁵³. |
| Use `lengthAtLeast(2.5)` on two and three slots. Compare `growBy!(2.5)` and `sliceCount(0,2.5)` | The predicate gives false and true. The resize amount is invalid. The count truncates to two. Check omitted count, `undefined`, −0, negative values, infinities, poisoned conversions and excess arguments. |

### Verification routes

1. L0 uses ordinary JavaScript sparse Arrays with explicit length assignment for successful resizes, a bounds test before indexed mutation, `Object.hasOwn` on the resolved index and native `lastIndexOf` followed by subtraction only on a hit. Use the assigned indexed length for the native model while moving gap tokens by the issued operation. Independently normalize count and enumerate selections over small layouts. Use explicit gap tokens and source labels for failed selections. Test whether a tagged gap is selected using the augmented Array, then rebase by the normalized start on the original length. Compare `sliceCount(K,Infinity)` with `slice(K)` even on rejection. Compare all localized causes after a second cut, retry, overwrite, trim, repair and conversion. Check both orders of two held controls. Keep failure models separate from the production mapping.
2. In the design and L1 specify every input, placement, effect, role, result and release for the twelve rows. Pin the checkpoints above. At L2 compare before delivery and after collapse. Test large sparse fills, overlapping copies, N pending resizes and N successive failed counted selections on shared storage. Count retained ranges, suffix evidence, threshold wakeups, visits and released versions separately from returned output. Double N to detect quadratic history or candidate products.
3. At integration update dispatch, authority checks, public documentation, compiler-facing examples, generated sequences, conflict cases and publication pairs together. Exercise managed and native handoff, late failure, external scope preflight, export, iteration, Complete admission and actual repair. Check excluded arguments with never-settling and poisoned controls. Keep controls for ordinary `slice`, `fill!`, `copyWithin!`, searches and variadic splice calls. The incumbent is a comparison for existing behavior only.
