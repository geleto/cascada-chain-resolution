# Thirteen additional logical Array methods

**D31, revised 31 December 2026.** Part of [plan v122](array-rewrite-plan-claude.md#additional-array-methods). This is a rewrite target. The incumbent kernel keeps its current method table until integration.

## Public surface

Each row is a separate controlled method with positional arguments. The example spelling `a.growTo!(n)` abbreviates `a!.growTo(n)`. The method name passed to dispatch is `growTo`. The bang selects mutation authority.

| Call | Successful result or edit |
| --- | --- |
| `a.resize!(n)` | Set the indexed length to n, even when it already equals n. |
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

- The nine mutators return the published receiver version on success, including the unchanged version on a no-op. The four observers leave it alone. Apply [principle 13](array-rewrite-plan-claude.md#51-principles) and the `MutationCalledAsObservation` and `ObservationCalledAsMutation` checks to every name. Keep ordinary dispatch, selected authority and [broader scope recovery](array-rewrite-plan-claude.md#explicit-scope-and-receiver-recovery).
- A required mutator control failure or definite rejected write fails the direct call with its own causes. Publish the receiver's specified recovery independently. The `undefined` acknowledgment of path assignment and deletion stays specific to those commands. A stored payload is data. Its pending delivery or poison alone never fails a successful call. Keep the captured result, earlier aliases and later edits on their own versions.
- Capture receiver view and control positions at issuance. Use [D17](array-rewrite-plan-claude.md#51-principles) per result, position, gap and prescribed effect before consuming an argument. Convert a needed input once at its own context. Use [one disposition per converted argument](array-typed-thenables.md#one-converted-argument). A newly invalid amount fails ordinarily. Retain no unused payload. An omitted position supplies `undefined` under the rules below. Ignore extras. Preserve independent evaluation effects.
- [D32](array-typed-thenables.md#decision-order) applies before ordinary recovery in every row. Any required skippable control failure prevents the entire operation, even with other ordinary failures. A [mixed direct failure](array-typed-thenables.md#skippability-of-a-result) is ordinary on subsequent use. On a mutation publish one D30 rejection and return the required failure. A pure result fails at its root. A stored payload keeps its Error. `growBy!(K | int)` on nonempty input adds no gap on a veto. A delivered negative amount still fails validation. `lastOffsetOf` uses [typed comparison](array-typed-thenables.md#search-by-type) in its existing scan. Its Number result, like the Boolean results of `hasOwnAt` and `lengthAtLeast`, establishes one scalar contribution even on ordinary failure after signature selection.
- Use one captured predecessor. Apply [D12](array-rewrite-plan-claude.md#52-nodes) to full logical widths and exact derived coordinates. Let M = `0xffffffff`, the maximum native length. Check the actual produced layout and inherited producer duties. A possible overflow alone adds no wait. An actual proof uses the ordinary local failure and publication rules. Never enumerate a logical width to compute a bound.
- Evaluate live outcomes separately, including rejection. Each outcome has a definite recovered indexed length L. Apply D23 and answer each agreed fact at its required checkpoint. A live input that still decides whether a write occurs can delay identity alone.

## Exact resize

Array `length` is read-only. To keep the first n positions, call `a.resize!(n)`. It uses the same numeric conversion and range as [directional resize](#directional-resize). Shrink by dropping the suffix or grow with clean holes. Even equal length prescribes a write. Keep only [gaps strictly below n](array-scatter.md#explicit-length-writes). Only zero clears earlier rejections. Return the published receiver on success. A held amount can delay this result while `a.slice(0,0)` is already available.

An ordinary failed amount fails the call and keeps the old indexed length. On nonempty input apply failed truncation to all old positions, including holes. On empty input add a gap at zero. Preserve previous gaps and rejections. A D32 veto instead adds only its rejection and fails the call. Omitted n supplies `undefined`, which fails validation. Extra arguments have no role.

## Directional resize

After Cascada's numeric conversion require an integer in `[0,M]`, accepting −0 as 0. Preserve a conversion failure. An invalid converted amount gives `InvalidArrayLength`. A valid `growBy!` that produces too many positions gives `ArrayCapacityExceeded`. On a full Array `growTo!(M)` does nothing and `growBy!(1)` overflows.

For each input length L compute T from the public table. Forward `[0,min(L,T))`, discard the clipped tail and extend with clean **holes**. Complete any work still owed for discarded entries. Preserve sparsity, owner isolation and status on retained cells. Never read a discarded payload to compute length. A later growth cannot revive a discarded placement. Preserve the uncapped addition for D12. A held grow cannot shrink the prefix. A held trim cannot increase the upper bound. Observe those facts even while the direct result still owes the control's success.

- Prescribe a length write exactly where T differs from L. A no-op keeps identity and every report. `resize!(n)` and `splice!` retain their prescribed writes.
- Extend **after** the old terminal gap. On trim map every old gap g to `min(g,T)`, including when T is zero. Keep each occurrence and its local causes. Neither trim returns a removed Array. D30 rejections remain on the receiver. A successful [`resize!(m)`](array-scatter.md#explicit-length-writes) keeps only gaps below m, even at equal length. Only m = 0 resets D30 rejections too. Whole replacement still takes the replacement's state.

### Failed resize

Use the direction of the request. First exclude irrelevant amounts. On a certainly empty Array both trims succeed unchanged even with a held or rejected n. On a full Array `growTo!` does likewise. `growBy!` on a full Array still distinguishes zero and positive amounts. Compare ordinary edits before D12. A failed amount never proves an overflow. Apply these rules per live predecessor before joining results.

| Effective failure E | Recovery on the receiver in every view |
| --- | --- |
| `growTo!`, `growBy!` | Keep all L slots. Add one D26 occurrence at gap L. |
| `trimTo!`, `trimBy!` | Keep L. Apply failed truncation to the candidates below. |

A failed growth creates no indexed cell. A failed truncation keeps the old count and marks every old position that could be discarded, including holes, with structural loss. On a nonempty ordinary Array that is every position. Each marker owes E and its own possible survivor's D9 evidence. Keep old gaps at their recovered coordinates. Use the same recovery as a failed `resize!` for these marked cells. They remain loss markers through shallow repair. No extra gap, removed output or splice compression follows. Overwriting or dropping a marker removes that use. A growth gap follows ordinary [D26 selection and repair](array-scatter.md#repair-and-capacity). Keep independent receiver diagnostics.

For example, on Scatter `["A","B"]` after `growBy!(badE)`, both reads are healthy and the terminal gap reports E. After `push!("T")` the gap stays before T and the terminal report follows T. The rear selection `sliceCount(-1,1)` takes T alone. On a fresh copy after `trimBy!(badE)` both positions are loss markers. Overwrite slot 0 and trim to one to remove both uses. The original direct failure and earlier capture still owe E.

## Signed points and scalar observations

Use `at` conversion for i (the ordinary Cascada integer-or-infinity control). After conversion −0 is front zero. Test a front i in `[0,M)` or a rear distance `t = −i` in `[1,M]`. A valid address selects only if `i < L` at the front or `t ≤ L` at the rear. Every other converted address misses. Keep the chosen anchor. A rear point never clamps onto the first cell of a short Array. On `[7]`, `setAt!(-2,9)` rejects and `deleteAt!(-2)` does nothing. The counted fill `fillCount!(9,-2,1)` clamps to the start and replaces 7. This leaves bracket-key validation unchanged.

| Method | Selected | Miss | Required ordinary failure without a D32 veto |
| --- | --- | --- | --- |
| `setAt!` | Apply [D30](array-scatter-assignment.md#decide-the-write-once) at that point, even over an old Error or a hole. | Record the same receiver rejection as a bounds miss with `PropertyValidation` at the call. Give the attempted signed address. Discard the unplaced payload. | Use the D30 Error cells and record the same cause once on the receiver. |
| `deleteAt!` | Use ordinary deletion, clearing the selected occupant and status. Deleting a clean hole prescribes no write. | Leave the receiver unchanged. | Use the [failed deletion rule](array-recovery.md#ordinary-failures). Keep clean holes. Mark only reachable candidates with data or status. |
| `hasOwnAt` | Read effective presence only. | Return `false`. | Return the required conversion or input Error. |

Apply the [same bounds test](array-scatter-assignment.md#live-bounds) after restricting to legal addresses. A front i below L or a rear distance t at most L selects a point. A live selector keeps the real success and rejection alternatives until decided. A gap never provides an address. For `deleteAt!` both hitting and missing succeed, so return the recovered receiver.

On ordinary failure of a signed input cover the union of reachable front and rear positions once. The [copying replacement](array-scatter-assignment.md#the-with-method) shares the signed edit. A singleton distinguishes hit from miss for both methods. An ordinary signed deletion or range failure has no rejection to record. A D32 veto skips the requested mutation and records one rejection. `deleteAt!` ignores a failed index on all clean holes, but a flag over a hole can be cleared and matters. `hasOwnAt` ignores the index whenever every candidate is absent, including an Array consisting entirely of plain or flagged holes.

**Presence.** A pending or poisoned payload and an indexed Error cell are present, including a failed write into a former hole. A plain hole or a kernel flag over a definite hole is absent. An in-range hole still counts for length. Inspect neither an old payload nor its child graph. If every candidate has the same Boolean answer, return it now. Preserve a live difference even if all point reads give `undefined`. Presence consumes no member payload. A positional failure already represented by a definite Error slot has a decided presence.

Project effective presence from sparse transfer independently of D5 value agreement. Include absence beyond the end separately. A run supplied solely by growth is all holes. A covering fill establishes all present even for `undefined`. A partial deletion can lose that proof. A definite clean hole reads as `undefined`. Keep any independently required status separate. Uniform absence alone cannot establish a clean read.

**Threshold.** `lengthAtLeast(n)` compares the full indexed length with the scalar after ordinary Cascada numeric conversion. Use `L >= n`, including fractional thresholds. `NaN` and thresholds above the native Array length limit, including positive infinity, give false on an accessible Array. A nonpositive threshold gives true. Count holes and indexed markers. Exclude loop reports, D26 gaps and receiver rejections. Return true at or below the least length and false above the greatest. Otherwise wait only until the comparison is settled. Neither exact length nor member diagnostics are prerequisites for an established answer. A failed required threshold supplies its own failure.

**Rear search.** `lastOffsetOf(v)` has one argument. Use the full `lastIndexOf(v)` search with its start omitted. Reuse strict comparison and captured identities, sparse skips, candidate pruning, the first directional obstruction and D19. A hit at j gives `L−1−j`. Ask for that rear distance directly. A miss gives −1 after resolving all eligible evidence, including every selected D26 gap. A certain hit needs no earlier front positions. Never densify to reverse the search. For `[undefined, ,]` the offset of `undefined` is 1. A caller with a hit d can use `at(-1-d)`.

## Counted ranges

Take the existing signed start and target conversions and normalize each to `[0,L]`. Write S and T for the resulting front coordinates. Convert count by the same rule as an **explicit** splice deletion count, `C = max(0, ToIntegerOrInfinity(count))` using Cascada conversions. Omission and `undefined` give zero here. Infinity reaches the end. Retain the requested C and the original side of each anchor before clipping.

Compute `D = min(C,L−S)`. For copying use `K = min(D,L−T)`. Clip before adding and apply these formulas independently at each possible L. An end computed from the raw start can select the wrong cells. On `["A","B"]`, `sliceCount(-3,1)` gives `["A"]` and `slice(-3,-2)` gives `[]`.

**Range clipping.** The count is an upper bound. A partial fit writes the available range and an empty fit does nothing. Both succeed without a terminal Error, including when the start or target lies beyond the end. On fresh `["A","B"]`, `fillCount!("X",1,10)` gives `["A","X"]` and `fillCount!("X",5,1)` changes nothing. `setAt!(5,"X")` rejects. `deleteAt!(5)` succeeds without a write. Keep these distinctions even for count one. An ordinarily failed required range control can still produce indexed Errors and a direct failure.

Compare `a.fillCount!("X",1,badE | int)` on two cells, which rejects the attempt and keeps both cells, with start 2, where count is irrelevant and the call succeeds unchanged. On that clean source `a.sliceCount(1,badE | int)` fails at its root. Even an empty projection of its result encounters E. With start 2 the count is irrelevant and the result is a clean empty Array. Use the actual cuts to establish relevance on a source with gaps.

| Operation | Mapping and effects |
| --- | --- |
| `sliceCount` | Select `[S,S+D)` from the captured source. Transfer sparse slots, roles and overlays. Select the source gaps below. Keep the receiver unchanged. The new Array takes its source view and leaves behind source-container rejections. |
| `fillCount!` | Fill `[S,S+D)` with the captured v. Use `fill!` replacement, identity and payload rules. |
| `copyWithinCount!` | At destination `i ≥ T` with `i−T < K` read predecessor `S+(i−T)`. Preserve sparse deletion, selected status and the [copy write rules](array-method-specification.md#copywithins-coupled-coordinates). Overlap uses the same pre-edit version. |

Both overwrites preserve receiver length and gap support. Zero count selects no cell and no gap. Ignore unused start, target and payload inputs, including failures. A proved self-copy prescribes no writes and ignores the count. A copy between clean hole runs also preserves identity. A pending or failed source start can affect only destinations with `0 ≤ i−T < C` when T and C are known. Continue to exclude self-only and other nonwriting choices. For an eligible i with fixed T and failed start, possible copied sources run from `i−T` through `L−1`. Discard the self case as a write and keep the old destination as a possible survivor. Intersect the source set with the other live guards before collecting causes. For a failed control use the ordinary conditional fill or copy rule at each reachable destination. Include the relevant control causes, old and possible supplied data under D9. An unaffected position keeps its own state and no related wait. Use the counted guard for source survival, deep queries and write proofs too.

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

For `[badF,"B",badG].sliceCount(badE,2)` the two markers owe `{E,F,G}` and `{E,G}` respectively. With count 1 the only marker still owes all three. On a fresh source carrying just a gap cause U at 2, the failed-start selection of count 1 carries U at gaps 0 and 1 as one occurrence. A subsequent front or rear cut can take U. Simply taking `slice(0,1)` of the unbounded failed selection would discard the image at gap 1. Counted selection includes that tie because a rear start can reach it. Earlier captures keep their original support.

## Progress and verification

Apply the stated conversion, selection and write rules to each original argument position. A counted range never issues an intermediate call visible to the user. A failed start can affect many suffixes. Avoid work for every pair of source and destination positions. Release excluded inputs on clipping, replacement or owner release. See the [design for positional methods](array-engine-architecture.md#positional-methods).

### Required checkpoints

Run fresh programs with all three views unless a view is explicit. Each `badE` supplies poison with cause E. K and P are held inputs. Hold each control through the specified answers, then test success, invalid conversion, rejection and synchronous delivery. Use only relevant alternatives. Distinguish a pending result from an independent receiver read. Repeat with old captures, unused results and narrower and broader authority.

| Program | Expected behavior |
| --- | --- |
| On `["A"]` call `x = a.resize!(K)`, then `a.push!("T")` | The rear gives T while K is held. K = 1 gives a fresh receiver in x, K = 0 gives an empty Array in x and K = −1 fails x with `InvalidArrayLength`. A never-settling extra argument cannot withhold x. |
| On `["A","B"]` call `growTo!(K)` or `growBy!(K)` and save the direct result | Position 0 gives A immediately. The direct result can still fail. On rejection the old cells survive. Compare a held trim, which can remove either position. |
| On `["A","B"]` fail a growth with G and an out-of-bounds assignment with R. Capture old, then `trimTo!(0)` | Indexed length 0 and one combined report at 0. The old report remains at 2. On independent copies, shallow repair gives `[G]` and `resize!(0)` gives healthy `[]`. |
| Compare `resize!(1)`, `trimTo!(1)` and `growTo!(1)` on fresh one-cell Arrays with G only at 1 | The explicit write publishes and removes G. Both directional calls are no-ops, preserving G and identity. After `["A","B"].growTo!(badG)` compare shortening to 1 by `resize!(1)` (clean) and by `trimBy!(1)` (G at 1). |
| `a = ["A","B","C","D"]`, `a.splice!(1,K)`, `a.growTo!(3)`, `a[2] = "X"` | Slot 2 is X now. K = 0 keeps D. On a fresh version `trimTo!(3)` instead proves index 3 absent. |
| `a = ["A"].concat(["X","Y","Z"].slice(0,K),["B","C","D"])` | Length is 4 to 7. `lengthAtLeast(4)` is true, `lengthAtLeast(8)` false, `lengthAtLeast(5)` waits. `lastOffsetOf("C")` gives 1 now. `lastIndexOf("C")` needs the middle width. |
| On separate copies of that a apply `growBy!(2)`, `trimBy!(2)`, `setAt!(-2,"W")` or `deleteAt!(-2)` | Immediately read D at −3 and two trailing holes, B at −1, W at −2 or `hasOwnAt(-2)` false respectively. The old −2 still gives C. |
| `[P, ,undefined]` with P held | Presence at 0, 1, 2 and −4 gives true, false, true and false now. A flagged hole is absent. `hasOwnAt(badE)` on only flagged holes gives false. A D30 failed write over a hole is present before and after repair. |
| On `["A"]` issue `setAt!(-2,P)`, then append | Definite rejection. P stays unused. The later append cannot rescue the attempt. A fresh `deleteAt!(-2)` on the singleton preserves identity. |
| `a = ["A","B"].concat(["C"].slice(0,K))`, `r = a.setAt!(2,"Z")` | `a[0]` gives A now. `r[0]` waits. K = 0 gives a bounds rejection and direct failure. K = 1 gives a successful receiver with Z at 2. Ordinary failure E in the slice supplies a marker that the successful write replaces. All three branches admit Complete on a. Mirror at −3, where a hit replaces A and can leave the marker, and compare `deleteAt!`. |
| On the same original input, instead call `a.fillCount!("X",1,2)` | Position 1 gives X before K. Both lengths 2 and 3 succeed. Clipping adds no rejection. Check `copyWithinCount!(5,0,2)` on the same short inputs as an identity-preserving miss. |
| `a = ["A","B"].concat(["C","D"].slice(0,K))`, `a.fillCount!("X",-3,2)` | Position 1 is X for lengths 2, 3 and 4, available before K. `fill!("X",-3,-1)` misses it at length 2. |
| `a = ["A","B","C","D"]`, `a.copyWithinCount!(0,K,1)` | Positions 1–3 stay readable now, even on rejection. Only 0 can be damaged. Compare zero count, self-copy, both overlap directions and a sparse source over a flagged destination. |
| `b = ["A","B","C"].sliceCount(K,1)` | `b[1]` is absent now. Rejection gives one loss marker. Verify each candidate's cause and the gap-only controls above. |
| `a = [1]`, `a.growTo!(badE)`, `old = a`, `a.fill!(undefined,1)` | Both versions read `undefined` at 1, give false for `lengthAtLeast(2)` and `hasOwnAt(1)`, and retain E at gap 1. Repair a and slot 1 is now a present E. Contrast successful growth to 2 followed by the same fill. The old hole becomes present `undefined`. |
| Use an indexed-empty source with G at gap 0, then `sliceCount(K,1)` | Indexed length 0 now. A start of 0 takes G. A start of 1 excludes it. A failed start E yields one report with G and E, on the existing occurrence. `lastOffsetOf(P)` on that result owes the obstruction without consuming P. A second `slice(-1,1)` retains the report. Compare a requested count of zero, which never selects a gap. |
| Empty, sparse M−1 and full M Arrays | Pair each zero adjustment with a real change. Check D17, D23, direct-result identity, retained terminal gaps, exact reset and actual versus possible D12 overflow. Use signed controls beyond 2⁵³ to check clipping before addition. |
| Use `lengthAtLeast(2.5)` on two and three slots. Compare `growBy!(2.5)` and `sliceCount(0,2.5)` | The predicate gives false and true. The resize amount is invalid. The count truncates to two. Check omitted count, `undefined`, −0, negative values, infinities, poisoned conversions and excess arguments. |

### Verification routes

1. L0 uses ordinary JavaScript sparse Arrays with explicit length assignment for successful resizes, a bounds test before indexed mutation, `Object.hasOwn` on the resolved index and native `lastIndexOf` followed by subtraction only on a hit. Use the assigned indexed length for the native model while moving gap tokens by the issued operation. Independently normalize count and enumerate selections over small layouts. Use explicit gap tokens and source labels for failed selections. Test whether a tagged gap is selected using the augmented Array, then rebase by the normalized start on the original length. Compare `sliceCount(K,Infinity)` with `slice(K)` even on rejection. Compare all localized causes after a second cut, retry, overwrite, trim, repair and view changes. Check both orders of two held controls. Keep failure models separate from the production mapping.
2. In the design and L1 specify every input, placement, effect, role, result and release for the thirteen rows. Pin the checkpoints above. At L2 compare before delivery and after collapse. Test large sparse fills, overlapping copies, N pending resizes and N successive failed counted selections on shared storage. Count retained ranges, suffix evidence, threshold wakeups, visits and released versions separately from returned output. Double N to detect quadratic history or candidate products.
3. At integration update dispatch, authority checks, public documentation, compiler-facing examples, generated sequences, conflict cases and publication pairs together. Exercise managed and native handoff, late failure, external scope preflight, export, iteration, Complete admission and actual repair. Check excluded arguments with never-settling and poisoned controls. Keep controls for ordinary `slice`, `fill!`, `copyWithin!`, searches and variadic splice calls. The incumbent is a comparison for existing behavior only.
