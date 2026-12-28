# Logical Array methods

This is the rewrite contract. The [incumbent at 4699554](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-method-specification.md) still uses Chain modes, observational mutator copies and oversized tail projection. Consult [integration](integration.md#array-modes) for that live API until the matching routes switch. Preserve historical observations for comparison.

Use [common recovery](array-recovery.md), [gap selection](array-scatter.md), [bounded writes](array-scatter-assignment.md), [iteration views](array-iteration-views.md), [typed uses](array-typed-thenables.md) and the [approved cost rules](declined-optimizations.md) throughout. The spelling `a.fill!(v)` abbreviates `a!.fill(v)`.

## 1. One operation, separate outcomes

An operation captures its predecessor and inputs at issuance. It can have a receiver successor, a direct result, required effects, and retained result-data production. Evaluate their dependencies separately. A completed direct result must include every effect its contract promises complete; receiving a partial value does not complete unrelated producers or native effects.

**Current behavior preserved by the rewrite.** On `[P]` with P held, both `pop!()` and `splice!(0,1)` expose receiver length zero immediately. The `pop!()` result waits for P. The removed Array from `splice!(0,1)` is available with P still pending in its slot. The rewrite’s [shared edit description](array-rewrite-plan-claude.md#shared-edit-description) and [kernel adapter](array-rewrite-plan-claude.md#59-kernel-adapter) use one source capture while keeping each output’s completion and [release](array-rewrite-plan-claude.md#58-retention) independent.

Every accessible version has one indexed layout. Fresh Arrays start `ordered`. Assignment, storing a child, returning an existing Array, whole-value copies and transparent temporaries preserve its view and structural roles. New method Arrays, including a removed batch, take the receiver's view. Expanding an operand selects its actual cells and gaps once per occurrence. Retaining it as a value preserves its own view. Only trusted filters select a different view. They preserve the capture immediately with no admission test. Repeating the current selection preserves identity. Each actual change creates a fresh identity. Neither a filter nor a copy repairs data.

**Authority (D24).** `push!`, `pop!`, `shift!`, `unshift!`, `splice!`, `reverse!`, `sort!`, `fill!`, `copyWithin!` and the eight new mutators require mutation authority. Without it return `MutationCalledAsObservation` as soon as the logical receiver is known. Consume no arguments and install no status or gate. An observer with `!` gives `ObservationCalledAsMutation` and follows scope failure. The compiler requires `!` on every unused result. `InvalidArrayOperation` remains for invalid controlled results. Use the copying methods or assign to another owner before editing.

**Order of decision.** Use the issued predecessor. Test valid controls and prescribed effects for relevance before overflow (D17). Handle invalid inputs as failed controls at the conversion or validation site. For each required intrinsic conversion gather all failed uses, determining one disposition per argument. A required skippable control failure vetoes the entire edit, even alongside ordinary failures. The mutation reports all required failures directly and records one nonblocking rejection at the reached Array. A vetoed pure call has no successful result. A new use of the direct failure permits skipping only if all required failures permit it. Test that separately from a default, early failure certainty and exact diagnostics. Stored payload poison alone never vetoes the operation. [D32](array-typed-thenables.md#decision-order)

**Publication.** An ordinary control failure fails the mutator's direct result and publishes the specified receiver recovery. A successful receiver-returning method hands out its published version. `push!` and `unshift!` give the resulting length. Scalar removals give a visible value. A successful `splice!` gives a sparse Array of removed positions with its own duties. Project validity, indexed facts, diagnostics, identity, retained production and call effects separately. Later settlement refines the same capture without repeating an action. A result Error extracted by a successful mutation does not fail that mutation. Keep the receiver transition and any explicit [broader failure](error-handling.md#scope-transitions) together.

Apply [D12](data-limitations.md#array-capacity) separately to each produced Array and before any clamp. Possibility adds no wait. Actual proof precedes the next dependent access. A removed result, issued selection (even empty), earlier binding and independent replacement can have different duties. A later proof cannot retract a delivered answer or committed effect. Never project a virtual tail or charge a full Array for a zero-width gap.

### Publication by method family

Whole-Array access follows root, placement, scope and producer validity. A possible traversal refusal gates only Complete traversal and its count. A possible whole-sort failure can gate every access.

| Family | Earliest result the kernel can publish |
| --- | --- |
| `push!`, `unshift!`, `pop!`, `shift!`, `reverse!`, `toReversed` | Established endpoints independently of payload delivery. Honor each scalar result and write. |
| `concat`, `flat` | Independent contributions as soon as classified. Test depth, missing parts, typed scalars and producer failure separately. |
| `slice`, `with`, `fill!`, `copyWithin!`, `splice!`, `toSpliced` and counted variants | Independent regions, fixed output slots, surviving occurrences and their selected gaps. The two splice outputs use one partition. |
| `at`, `includes`, `indexOf`, `lastIndexOf` and the D31 observers | Established point or proved scalar answer, including eligible guaranteed members. |
| `loopLength()` | The full traversal count or Complete refusal, without issuing a pull or waiting for payloads. |
| `join`, `toString` | One string or the required conversion Errors, after every contributing part has finished. |
| `sort!`, `toSorted` | Permutation once required preparation and comparisons succeed. A comparison-free permutation can still write. |

### Additional positional methods (D31)

Use the [conversion, omission, failure and clipping rules](array-method-additions.md#public-surface) at every possible length L. Ignore extras. All eight edits return the published receiver, including an unchanged one. All four observers preserve it.

| Call | Rule |
| --- | --- |
| `growTo!(n)`, `growBy!(n)` | Raise length to max(L,n) or L+n with clean holes after the old terminal gap. Failed effective growth adds a terminal interruption. |
| `trimTo!(n)`, `trimBy!(n)` | Contract to min(L,n) or max(0,L−n). Keep old gaps at min(g,new length). Failed trim marks possible losses. |
| `setAt!(i,v)`, `deleteAt!(i)`, `hasOwnAt(i)` | Use signed `at` addressing without clamping. A miss rejects the set, leaves deletion unchanged and gives false for presence. A hit can replace a marker. Ordinary failed set and deletion follow §5. A flagged hole is absent. |
| `lengthAtLeast(n)`, `lastOffsetOf(v)` | Compare width with the converted threshold or return zero-based rear distance to the last strict match (−1 on miss). |
| `sliceCount(s,c)`, `fillCount!(v,s,c)`, `copyWithinCount!(t,s,c)` | Normalize start S and target T independently. Take min(C,L−S), also clipped by L−T for copying. Use explicit deletion count conversion, with omission and `undefined` giving zero. Keep the original anchor and the requested count for gap selection. Apply §§4–6 to each reachable destination. |

After numeric conversion require integer resize amounts in [0,M], M = 0xffffffff. Invalid amounts give `InvalidArrayLength`. Valid additions above M give `ArrayCapacityExceeded`. Directional resize writes exactly when length changes. On two cells `fillCount!("X",1,10)` writes only index 1. `fillCount!("X",5,1)` succeeds unchanged. `setAt!(5,"X")` rejects. A pending signed set can still miss on a singleton. `sliceCount(-3,1)` selects the first cell while `slice(-3,-2)` selects none. A proved self-copy never needs the count.

## 2. Closed fact and query vocabulary

Use captured placement selectors, spans, joins, reversal, restriction, repetition/holes, conditional selection, and method-specific deferred regions. Keep the following facts separate:

- captured placement, receiver and producer validity, with admission determined separately,
- shape: exact count, conservative bounds, and the semantic count producer;
- presence and source selection at a front/end-relative coordinate;
- guaranteed occurrence membership, independent of numeric position;
- payload availability;
- status/structural Error membership;
- prescribed writes and direct-result completion.

The required reductions are exact arithmetic on ready controls, interval exclusion, identical captured selectors, identical normalized coordinates, shared internal guards, endpoint composition, clamped-affine count fusion, empty ranges, complete occurrence membership, and each method's ordinary comparisons/short circuits. Reuse the [common rules](array-iteration-technical-analysis.md#3-small-common-reduction-rules). No combinations of hypothetical comparator outcomes, old-payload equality pass, cross-lookup provenance registry, or general constraint solver are required.

Deep queries use the selected membership including independent structural evidence and receiver rejections. A certain obstruction can prove `hasError` before exact collection. A healthy insertion into `[7,8]` at a pending start can still leave an unplaced cause on rejection. Neither false nor length 3 is safe, though `ordered` count 3 is required now. Release a restricted result once its own membership and other dependencies are decided.

Identical-selector and span-coalescing reductions are fact-specific. Equal payloads or the same Error object cannot merge different presence, own status or structural roles. A flagged hole and a healthy hole are not interchangeable, and a structural Error retains different iteration/search prerequisites from ordinary payload poison. Preserve the full facts needed by each consumer and keep prescribed writes separate.

Every remaining question retains its actual pending prerequisites. On failure, apply the declared footprint after the required reductions; do not make poison unconditional while another fact can prove it irrelevant. More conservative progress is permitted outside those required reductions. Storage layout, settlement timing, and accidental discovery order never select a different rule.

Test each requested fact against all live completions including the relevant failure layouts. An established fixed slot can bind before its presence, role or value is known. A moving insertion can be omitted on failure. Equal payloads or length alone cannot establish that the insertion survives. Under [D33](array-iteration-views.md#fixed-slots-and-moving-occurrences), offer every guaranteed survivor whose possible ranks fit the grant in `ordered` and admitted `complete`. Fixed slots among unissued items can bind even while their values and ranks vary. Use the [progress rules](array-rewrite-plan-claude.md#516-early-answers-and-implementation-cost) separately to classify a safe answer as required or optional. Preserve ordered effects, occurrence multiplicity, aliases and logical credit.

### Failures in repeated occurrences

Evaluate every demanded input under the all-ready rules. Within one source operation, repeated failures of the same intrinsic check use one immutable Error at that operation, across ordinary Arrays, repeated spans, aliases and deferred delivery. The check and its reason identify the failure, such as converting a Symbol to text. An independent host throw or input Error keeps its ordinary causal identity. Unused arguments and skipped branches perform no validation. [Error identity and collection](data-limitations.md#errors)

For `a = new Array(2)`, issue `a!.fill(s, 0, end)` and `a.join()`, with s a Symbol and end delivering 2. Both conversions yield the same `ScalarConversionFailed` leaf. If both positions already carry poison E, joining returns E itself. A default sort of three Symbols and E owes two leaves, the shared conversion failure and E. An implicit join for a separator, index or sort key follows the same rule. A later invocation creates its own diagnostic.

For a native cycle `const c = []; c[0] = c` imported before evaluating `[c,c].flat(Infinity)`, both markers carry the same `InvalidArrayOperation`. Copying an existing marker twice likewise preserves its cause. Both positions count, while Complete refuses for one cause.

If two nested Arrays each exceed the engine's string-size limit on conversion, their enclosing join receives one intrinsic text-size failure. A separately supplied Error with a native RangeError cause remains a distinct leaf, even with the same message.

#### Native diagnostic list capacity

The [native diagnostic-list limit](data-limitations.md#errors) applies after reduction to distinct required leaves. Keep `InvalidArrayLength` there. D12 uses `ArrayCapacityExceeded` at the producing operation. Neither repetition of a single cause nor a virtual expansion of repeated cells requires a list entry per use. A failed required separator wins before element conversion.

## 3. Unknown lengths and shared controls

### Preserve normalizers, not independent intervals

Represent a relative boundary as a view of its captured length and argument:

```text
normalize(L,n) = n < 0 ? max(L+n,0) : min(n,L)
```

The numeric result may be pending; the relationship is already known. Preserve omission, explicit undefined, integer conversion, infinities, and validation under the existing method rules. Bounds are cached projections of this relationship, not a replacement for it.

Repeated projections of one captured control use one choice in each world. A split at S has counts S and L−S. Splice outputs share a normalized deletion. Preserve the [API distinction](../iterate-plan.md#captured-control-identity-at-the-api-boundary) between source delivery, argument positions and internal projections. Do not infer normalized equality, a restricted failure domain or permission from Promise or Error identity.

If the source length is unresolved, keep named count operations and end-relative coordinates. Do not substitute a guessed L. Positive fixed bounds can often be discharged by membership questions; negative bounds retain their source-end relationship. For example, in-range output i of copyWithin(t,s,e) selects a copied source only when i >= t and i-t < e-s. Its exact source is then s+(i-t). Prescribed writes additionally require normalized t!=s and the sparse/status rules below. Exact L is unnecessary when the required predicates are established.

### Correlation and fallback

The rectangular bounds formulas apply only to independent normalized controls at a fixed source length. Preserve relationships derived within the method: source-length normalization, deletion clamping, and repeated uses of one internal fact. If a fallback selects a normalized boundary/count, reuse that selected fact throughout its mapping. It is a failure-layout choice, not a replacement application argument or a retry.

For `splice!(P,P,X)` one delivery still feeds two conversions. On failure test each argument position over its valid domain under its own normalization. Preserve genuine correlations inside one run. D5 uses the original contributions, independently of these selectors and before diagnostic deduplication.

## 4. Fallback preserves the semantic bounds

Apply [ordinary recovery](array-recovery.md#ordinary-failures) to the failed operation itself. A later method sees that recovered version. Keep a pending input pending until its effect is decided. Only actual failure triggers recovery.

- D9 charges each affected cell the failed controls that could change it and the Errors of every occupant it could keep. Include a replaced flag and its former value's owed Errors. Keep an independently surviving marker's structural causes. A surviving flag ordinarily masks its baseline. A failed fixed write is not itself membership loss.
- D11 inserts one indexed loss marker per missing contribution of unknown width at a known boundary. Preserve fixed duties and typed scalar payloads. A failed insertion position can instead omit the insertion and add zero-width evidence. A failed point write never makes a gap.
- Keep occupied gaps independently of cells, including on zero cells. Use [the original directional cuts](array-scatter.md#cuts-select-cells-and-gaps-separately) and retain only the selected local causes on each image. A failed gap-only transfer keeps the evidence on the receiver, adding the responsible cause only where relevant. It can fail the direct call with unchanged indexed data.
- D10 returns the original distinct singleton or a completed compound of distinct leaves. A forwarded compound preserves its identity. Independent collections can construct different wrappers. Preserve failure source and origin before comparison. [D5](array-recovery.md#agreement-on-a-failed-use) can forward the selected representative across different source positions. It cannot infer agreement from displayed leaves alone. A later read must preserve that choice.
- Keep an operation's own capture for the last use of each unsettled duty. Never consult a later owner to reconstruct an earlier answer.

## 5. Endpoint and copying families

| Method | Indexed mapping, gaps and result |
| --- | --- |
| `push!`, `unshift!` | Insert k payloads after the terminal gap or before the leading gap. Length L+k. `Open` uses [one shared ceiling](array-recovery.md#open-producers) across nested issuers. Count actual append positions, including markers, only once. |
| `pop!`, `shift!` | Contract the last or first cell, keeping every gap on the receiver. Return the selected visible value or `undefined` if empty. |
| `reverse!`, `toReversed` | Reverse the whole sequence, including both outer gaps. The copy densifies holes. The mutation writes for any moved present slot, status or occupied gap, even with symmetric support. A central gap alone stays put. |
| `slice`, `sliceCount` | Preserve sparse cells, flags and loss roles. Use [failed selection](array-scatter.md#failed-slice-selection) per output origin and rebased gap. Omission, mixed anchors, explicit bounds and counts can select different evidence over the same cells. |
| `splice!`, `toSpliced` | [Partition before contraction](array-scatter.md#partition-before-contraction). Cut selected gaps out of the successor, contract the remainder and insert at the original tie. A through-end deletion differs from explicit zero. The mutator returns the removed batch, the copy produces the dense successor. |
| `with` | Fresh dense replacement. Signed misses keep the dense data and add a rejection to this copy, even when empty. Discard the unused replacement. A successful hit reads no replaced payload. |
| `concat` | Expand each captured Array once per occurrence at its true offset, including zero-cell parts. Keep scalar payloads. An unclassified failed part produces one D11 marker. |

Length writes for `push!`, `unshift!`, `pop!`, `shift!` and `splice!` are mandatory even at equal length. Keep each publication and its affected ancestors separate from a genuine no-write. A new copy omits the source's receiver rejections, including when it transfers every gap. Retained children keep their own history.

For a relevant failed deletion, follow [deletion recovery](array-rewrite-plan-claude.md#scatter-deletion-recovery). Compress a jointly removable uncertain run to a marker, mapping the strict interior gaps to both edges and retaining each edge on its own side. Otherwise mark individual candidates. Insert established items first, using the original front or rear anchor. Omit an insertion lost to a failed start. Never charge the discarded payload. For `[A,B].splice!(badE,badF,X)` the deletion marker and direct failure owe E and F. The omitted insertion owes only E. On zero cells an occupied gap can still decide transfer or insertion order. Use its actual surviving images.

**Paths.** A final indexed assignment, including one through mutable entry, requires an existing position. `a.length = 2` followed by `a[1] = v` can fill a hole. Append with `push!`. `rows[i].length = 1` resizes. `rows[i][k] = 1` with k equal to `"length"` fails index validation. Preserve the final key's compiler fact. Both static delete spellings forbid deleting length. Computed deletion follows the ordinary index rule. Static length success keeps gaps strictly below the target, with zero also clearing rejections. An effective ordinary failure marks possible lost cells or interrupts empty input at gap zero. Static writes prescribe length even when equal.

A known out-of-bounds index publishes a receiver rejection. A failed key replaces possible destinations with present Error cells under D9 and adds a rejection only if a miss is possible. At length M all canonical bracket indexes fit. A signed selector can still miss. Deletion never grows. Failed deletion marks reachable occupants and preserves flagged absence with its former evidence. All clean holes make the key irrelevant. Neither an ordinary failed deletion nor a deletion miss adds a rejection. Path assignment and deletion acknowledge `undefined` even on recoverable failure. Keep the failing placement, method result and repair result separate.

Use the [issued bounds and scope](enter.md) on a broken prefix, independently of final assignment. A held selector can decide only the child or write while an unrelated sibling, agreed point value or length is already available. Capture the selected placement before later replacement. An actual mutation through it separates just that owner and affected ancestors, including on shared, cyclic and full-length inputs. At a missing out-of-range child there is no position to grow or descend into. Preserve the reached Array's rejection and any explicit broader authority. Never reselect on settlement.

**Handoff.** `at`, `pop!` and `shift!` extract a visible value. A nested Array keeps its identity, view, internal baselines, gaps and rejections. A visible Error does not carry its former placement's repair authority. A removed Array transfers the selected placements. A transparent temporary, a captured location and a visible lookup made before late proof follow [distinct binding rules](integration.md#array-view-integration). A detached native argument must pass deep export. A managed receiver uses [snapshot adoption](managed-invocation.md) and its own authority.

## 6. fill and copyWithin

Zero writes forward the captured shape even with an open count. Fixed-slot edits preserve gaps and receiver rejections. A conditional destination chooses one complete occupant, status and presence from its captured candidates, including the recovery result. Separate eventual writes, identity and binding from value agreement.

### fill

For known L, start bounds [a,b] and end bounds [c,d], [b,c) is definitely overwritten, positions before a or at or after d are unaffected, and the rest of the reachable area is conditional. A failed relevant bound makes a conditional destination an Error cell under D9. It can retain independent structural evidence. A definite overwrite uses only the supplied payload. Keep the counted guard for `fillCount!`.

Retain this predicate over symbolic normalizers when L is pending. The output shape remains exactly the source shape. A later append is outside this captured extent. No Array-wide flag or extra marker is needed for destination-local selection failure.

### copyWithin's coupled coordinates

For an in-range destination i, normalized target t, start s, and end e:

```text
selectCopied = i >= t and (i-t) < (e-s)
selected source = selectCopied ? captured predecessor[s+(i-t)] : captured predecessor[i]
writeRange = t != s and selectCopied
```

Evaluate the guards left to right. The offset is nonnegative and the selected sum is below e, which is at most L. For the incumbent, L ≤ `Number.MAX_SAFE_INTEGER`, so every evaluated coordinate is an exact Number. Forming s+i before subtracting t can round to an adjacent slot. The in-range check i<L already clips the destination. Read from the captured predecessor for overlapping copies. At t=s either branch selects i, end is irrelevant and the method prescribes no writes. A write-range candidate still has the sparse/status rules below.

In the [Array rewrite](array-rewrite-plan-claude.md#52-nodes) apply these integer relations to the recovered indexed length of each live alternative. Clip before addition where possible. Retain original anchors and use exact derived coordinates through composition and overflow checks.

For known L and independent bounds t=[t0,t1], s=[s0,s1], e=[e0,e1]:

```text
tMax = min(t1,i)
possible copied sources are empty if t0 > tMax, e1 == 0, or i-tMax >= e1-s0
otherwise:
    lo = s0 + (i-tMax)
    cap = e1-1
    base = min(s1,cap)
    hi = base + min(i-t0,cap-base)
    possible copied sources = [lo,hi]
always selects copied branch = t1 <= i and (i-t0) < (e0-s1)
```

Include original source i when copied-branch selection is not definite. These bounds describe possible payload sources, not a write proof. A definite write-range proof also excludes t=s across all remaining permitted controls; with independent intervals, disjoint t and s intervals suffice. Preserve shared normalizer relationships rather than applying independent-interval tests to correlated controls. Each candidate names a predecessor position. A single possible position, or a choice entirely among clean holes, is independent of the control. Distinct positions with a present or flagged candidate retain the dependency, including after copying or filling them from the same input. A definite copied branch with one source forwards that position immediately. A relevant failed selector produces a D9 Error cell at that destination; unaffected sources are not poisoned. Do not enumerate every candidate index to represent a range.

The example `["b","b"].copyWithin!(1,0,K)` can write a different occurrence. A relevant rejection gives an Error at 1. Equal payloads do not license an early "b". In contrast a fixed slot always present in the traversal can bind before K. A choice between two ordinary failed occupants can prove a Boolean before its diagnostic. Preserve any surviving loss independently. Test [the approved coarse Boolean rules](declined-optimizations.md) separately from exact membership and binding.

If normalized target and source are provably identical, prescribe no writes and ignore end. Otherwise preserve ordinary same-value writes and sparse semantics: copying a hole deletes a present destination; copying a clean hole onto a clean absent destination publishes no placement change. Status transfer or clearing remains an effect. Write identity follows the method's prescribed effect, separately from content selection.

Test for a **possible non-self write** on the potentially nonempty range, as in the determined-range evaluator. At fixed L with independent normalized bounds, restrict possible starts to `[s0,min(s1,e1-1)]` and targets to `[t0,min(t1,L-1)]`. An empty interval, or two singleton intervals at the same coordinate, excludes every write. At one destination, an empty copied-source range or one containing only i likewise excludes a non-self write there. Preserve captured correlations for variable L. On `[A,B].copyWithin!(0,p,1)`, the only nonempty copy has start zero. The mutation returns its receiver with the original identity for ready, failed or never-settling p. This proof needs neither p nor a payload comparison. [Current range contract](data-limitations.md#logical-arrays)

Witness: after [A,B,C].splice!(2,p), successful p=1 gives length two and copyWithin!(0,-2) is self-copy; p=0 gives length three and the call writes from index one. The same pair with repeated X payloads has equal selected values but different write/identity outcomes. Neither the source-selection formula nor payload equality certifies effectiveness. Sparse own-status transfer also counts as an effect even if both old and new placements are absent.

## 7. sort and toSorted

A copying or mutating sort can establish whole-result failure before it knows every cause. A Boolean Error query may use that certainty while exact diagnostics and the permutation still wait. A guaranteed retained member with an Error also proves deep `hasError` on the whole result, including through a pending push-only receiver or another permutation. Its output position can remain unknown. A query on one index or after an overwrite needs evidence that the Error survives at a position it observes. For a nested mutation, the receiver's Error also establishes deep Error presence in the enclosing scope. For shallow and sibling observations, follow the [selected mutation scope](data-limitations.md#mutation-scopes-and-ownership) and the [common recovery rules](array-recovery.md).

### Successful production

Capture source data presence and occurrence order before consuming sortable roots. A pending value keeps its original payload producer. Both sorts place present non-`undefined` values first, then present `undefined` values, then the captured holes in their original relative order. Carry each hole's own status through that partition. A count suffices for a run of clean holes. Sparse sort preserves absence. `toSorted` makes each hole a present `undefined` with its captured status.

With `a=[, "A"]` and an own flag F on the hole, `a.sort!(42)` and `a.toSorted(42)` put A first without a comparator check. Index 1 carries F. Exact repair exposes a hole in the mutation or present `undefined` in the copy. Prior captures keep F at 0. A sparse sort with no present slots writes nothing even with flagged holes. Dense output writes at positive length. Every sorting write gives each surviving unplaced occurrence all gaps, folding in its local causes, even for one present value or a tied permutation. A receiver rejection takes no comparison slot and stays only on the receiver.

Apply semantic comparison-free proofs first: fewer than two sortable occurrences needs no comparator/default keys. Preserve the ordinary permutation, hole rules, and prescribed writes. Two or more occurrences do not lose comparison obligations because their payloads share a selector or happen to be equal. Otherwise prepare every required default key or one canonical comparator snapshot of all comparator-visible values. Keep aliases within that snapshot. Literal construction, fill, copying, and materialization must preserve the same logical callback/poison requirements.

Once a needed supplied comparator fails selection/validation, callback-only argument export is irrelevant; do not await its nested data or switch to default-key conversion. Such preparation failures remain conditional until comparator selection establishes that they are needed. Keep the original payloads and source-classification/presence work still required by the failure boundary; do not materialize a fallback permutation. Later deep consumers still observe retained payload errors; fatal failures retain their normal boundary.

Apply relevance to the top-level roots as well. In `[2,1,p].sort!(42)` the first two already establish comparator demand. The failure boundary needs no value from p merely to count another sortable item or to build a permutation. Its ready poison, deferred rejection or indefinite wait cannot add a cause to comparator validation. A mutating failure retains p in the receiver for repair. In `[2,p].sort!(42)`, p resolving to undefined can instead remove comparator demand. Keep that decision conditional. Independently required source inspection retains its own boundary.

Run the existing stable sorting algorithm only after required preparation is complete. Comparator execution remains synchronous with the existing Number-result validation. Stage the permutation privately under ordinary captures; publish sort data writes only after preparation and comparison succeed. Do not call the comparator speculatively, sort arrivals in settlement order, invoke it again to recover from failure, or expose a partial native permutation.

Omitting the comparator removes callback failure, not all sort failure. Required source delivery, presence discovery and default-key conversion can still fail. Cascada's intrinsic conversion invokes no user coercion hooks, but a consumed Error, a rejected required value or an unsupported scalar-conversion category remains a failure. Once required source facts and all default string keys are established, intrinsic string comparison adds no recoverable failure dependency. Apply comparison-free proofs where possible; do not add a second health scan. Infallibility alone does not establish the permutation, and does not remove the selected sort publication barrier while ordering is unresolved.

### Whole-Array failure

Apply D32 to a demanded comparator argument. For a veto keep the receiver accessible with a rejection, or fail a pure copy at the root. An ordinary required failure blocks `sort!` under repairable status and fails `toSorted` at its root. Retain the pre-sort baseline with its original holes, flags, gaps and rejections. No partial permutation escapes. Repair at that Array clears its own status and rejections and stores the first groups that fit in a single publication. Broader repair alone need not unblock it.

A known required key failure settles the mutating owner's status once the failed outcome and retained data are fixed. Carry unfinished collection in that flag’s cause. Reuse the same owner transition as a certain capacity failure. Boolean queries and exact repair can finish before the consumers that require the complete Error. A still-conditional key failure retains its demand test. [Ordered repair and captured causes](../poison-policy-plan.md#publishing-a-nested-mutation-at-its-owner)

For `[E,1].sort!(cmp)` with an ordinary untyped pending comparator, successful selection consumes E during preparation. Invalid selection gives its own Error. Both outcomes retain the data and block the same owner, so exact repair can finish while the cause still waits for cmp. An established default-key failure in the stable prefix of an open append has the same publication boundary. If a D32 veto remains possible, the failed owner is conditional. A veto would leave the receiver accessible with a rejection.

If inspecting slot zero of a captured `[0,2,1]` prefix fails, 2 and 1 still establish comparator demand. Sorting with 42 reports both the descriptor failure and `NotAFunction`. An open, append-only suffix can remain pending throughout that report. Closing it before the sort observes the same causes.

An unconsumed Error inside a retained payload remains payload Error. If preparing that payload is required to sort and fails, it contributes to the whole-sort failure; do not invent an unrelated failure or discard its causal identity. Existing source blockers propagate through their normal boundary, and unused comparators still introduce no failure. Any retained data preserves its payload producers, holes, aliases, and existing structural roles.

Fixed undefined/hole partition facts may be calculated privately under the contract's publication barrier. Observations captured before the sort retain their own earlier values. Successful sorting keeps its ordinary prescribed-write and identity rules.

## 8. flat

### Discovery and payload retention

Walk captured present occurrences in source order. At each traversed level, exclude definite holes using data presence before reading status or classifying a value. For `[, "A"].flat(Infinity)` with a flag over the hole, every view yields `["A"]` even while the flag's cause stays pending. The source still carries the flag. A status hiding a present value can affect required expansion. At depth zero, transfer that placement with its status. At positive depth, consume only the root needed to distinguish a logical Array from a retained leaf. Repeated references produce repeated output occurrences.

A nested failure of required discovery produces an indexed loss marker at the established contribution. Preserve independent siblings. A typed scalar supplies one payload even if it fails or its precise type and permission are unsettled. Map each outer gap to its emitted prefix count and give each expanded child occurrence its own offset and support. An unselected child remains intact. A part selected for expansion before its capacity proof retains that producer duty. A failed part selected only after proof follows D11.

At infinite depth a back edge on the current Array ancestry supplies an `InvalidArrayOperation` marker. On `A=['a',B]` and `B=['b',A]`, `[A,B].flat(Infinity)` emits `['a','b',marker,'b','a',marker]`. A repeated alias outside the current ancestry is a new occurrence. A path copy can change the first repeated identity. Keep both the finite and unlimited cases sensitive to that distinction.

Depths that reach the same captured leaves can share their established bounds and placements. Each unfinished occurrence retains its own remaining depth and active ancestry for subsequent discovery. At finite depth an unsettled logical identity comparison alone cannot delay a physically determined result. At unlimited depth it can determine whether a recursive edge takes precedence over a descendant's inspection failure. One delivered root can expose an item while another root in the same shared Array is still pending. An already-issued point read must then deliver the item as soon as its position is proved. [Incremental flat regressions](../test/array-flat-contributions.test.js)

For a native singleton cycle every finite depth retains a cyclic child. Even `2**54` is finite. Avoid repeated Number decrement where it cannot advance. Count repeated branching before clipping and use D12 for actual overflow. Keep independent contributions available while a depth or child is held. Do not preflight hypothetical cycles.

### Failed depth

Use [the two-level rule](array-scatter.md#flattening-and-depth) for held depth. Compare depth zero with positive depth, summing siblings at one common depth. Beyond the boundary reached for `flat(1)`, expandable or unclassified contributions may have unknown width. `[[1,2],[]]` already has width two in all outcomes. `[[[7]]]` can wait. A gap without cells creates no depth duty. On `u.flat(K)` with u carrying only a gap, skip even a failed skippable K.

On effective ordinary failure take the depth-zero skeleton. Replace each lost expansion or uncertain occupant with a loss marker, even when width agrees. `[[A,B],C].flat(badD)` gives `[marker(D),C]` for healthy scalar leaves. Preserve old roles and outer evidence at emitted offsets. Include the represented child's Errors under D9. Only actual expansion promotes its inner structural loss. Depth zero retains the child. Failure of depth with that child as a candidate can owe its members while Complete refuses for D alone.

## 9. Searches and scalar producers

Use [search completion](data-limitations.md#search-completion) and [D18–D19](array-recovery.md#searches). Select the original anchored search range over both cells and gaps. `at` tests signed eligibility before consuming a selected value. For `includes` use SameValueZero, treating holes as `undefined` and accepting a proved match despite independent failures. `indexOf`, `lastIndexOf` and `lastOffsetOf` skip absent cells and take the first decisive present comparison in their direction. A compatible or untyped failure can obstruct a miss. Disjoint types exclude even ordinary failed comparisons before permission. Keep independent blockers and selected gap evidence. A gap alone never defeats a real indexed hit or demands a needle. If a surviving gap proves a failed start required for every needle, report that start alone.

Preserve guaranteed occurrences and their eligible positions even when a numeric index is unavailable. A failed insertion start can omit the proposed match. Compare managed identities on captured versions. A container rejection has no comparison position. No method uses the selected loop as its search range.

`join` needs its separator only for at least two indexed positions. A required separator failure precedes element conversion. Otherwise intrinsic joining, including `toString`, collects required member and selected unplaced Errors, with no text position for a gap or receiver rejection. Convert an Array-valued argument once under that same rule. A native call or required comparator batch instead exports the full graph including rejections.

## 10. Sparse data, occurrence roles, and queries

A proved own flag with a pending cause retains the underlying placement for exact repair. Reading its cause captures an ordinary Error-payload property version. A pending selection known to be obstructed can still choose between a flagged placement and permanent Error data. Repair follows that selection because the two outcomes expose different retained data.

A known Error and a pending cause are different facts. For a selected range count obstructed positions once each, including aliases separately. Add only its selected non-positional evidence and cap. A pending replacement can erase one position without eliminating a certain second obstruction. Keep local causes separate even when their first reports coincide.

Presence is distinct from value. Holes have length but no placement; value iteration yields undefined for a healthy hole. Preserve sparse ranges in slice/splice/concat/reverse/copyWithin, and densify only methods whose contract requires it. Do not walk every hole to update parent relationships or counters.

In the [Array rewrite](array-rewrite-plan-claude.md#53-leaf-facts), agreement on a read of `undefined` leaves presence and write effects separate. A live choice between a clean hole and a present `undefined` still controls a sparse transfer. Densification makes a hole present. Preserve any independently applicable status.

A hole can carry positional own status on its captured absent-slot fact or symbolic span. Status blocks access without creating present undefined data or a managed-child parent edge. Repair clears status while preserving absence; structural transfers preserve it, including when a dense copy creates the prescribed undefined placement. Explicit deletion clears selected status even on a hole and is then an effective publication. Scatter discovery treats repeated holes as distinct occurrences rather than deduplicating their undefined payloads.

Project data presence, observable status and prescribed effects separately from that same capture. Sparse remapping and parent edges use underlying presence; status discovery also visits flagged absent slots; write detection includes moving, clearing or replacing status. Today's placementPresent helper treats own failure as observable presence, so it cannot supply every projection unchanged. Audit its Array consumers at cutover rather than globally changing it and losing status discovery. Reversing [flagged hole, clean hole] preserves two holes but moves the failure to the other index and is effective for identity. A clean hole copied over a flagged absent destination clears status and is likewise effective.

Take an accessible one-slot capture containing a flagged hole. Sparse `slice` preserves its absence and flag. Densifying `toReversed` creates a present `undefined` with that flag. Depth-zero `flat` drops the hole and returns `[]`. Directional search skips the definitely absent candidate, so `indexOf(undefined)` returns −1. `includes(undefined)`, `at(0)`, `join()` and intrinsic `toString()` consume the slot's value and encounter its blocker. When the same Array is a required scalar input, intrinsic joining encounters that same cause. An independent eligible match can still complete `includes`. Undecided presence supplies no definite-hole exclusion. Each method first requires an accessible Array root.

Preserve the indexed occupant, its structural loss role and duties, overlay, own presence and payload availability through each sparse or dense transfer. Whole-value copies retain structural roles at every depth. A fixed slot can bind through a pending overwrite. A moving occurrence needs survival and credit. Storing a visible Error from a lookup, a synthetic report or an ordinary pushed item creates a payload with its selected use. Structural transfer of the source cell preserves its role.

For `[1].concat(badE,[9])`, ordered traversal gives 1,E,9. Prefix gives 1 and terminal E. Complete refuses with E before body or `else`. All can read 9 from the rear. A successful Complete traversal uses Scatter delivery, including holes. `loopLength()` counts the full admitted sequence or returns the structural refusal. Track the full source length, each source index and presence, and conditional report position separately from logical rank. Mark the first surviving gap per occurrence before grouping. Add rejections only at the terminal rank, merging with a group there. [Fields, ordinal delivery and early exit](array-iteration-views.md)

Shallow root/status queries do not scan descendants. Deep queries inspect actual retained output membership, including structural Error slots and flags; input retention is not membership. Conditional membership waits for its deciding facts. A true hasError may short-circuit on a certain retained failure; false and complete getErrors cover the required frontier. Use shared captured query state, never iteration draining or a historical Error log. [Actual structural failure](../iterate-plan.md#search-demand-and-completion) is separate from pending membership; neither can be replaced by comparing a placeholder as negative evidence.

Ordinary point reads, searches, bounded copies and writes through an Array all require access to that captured receiver. An earlier ordinary operation that may block the whole Array gates them even when their index bounds lie inside an unchanged prefix. Once that possibility is excluded, each method uses just its required positions and gaps. A bounded slice may omit failed slots, and a search may finish from an independent match. A captured predecessor remains usable after a later whole-Array failure. [Whole-Array failure and ordered repair](../poison-policy-plan.md#whole-array-failure-and-ordered-repair)

## 11. Lifetime and publication integration

Use property-version capture for pending inputs and a parent-derived source-occurrence relationship for layout-owned values whose keys are not established. The old repair-only preservation-parent mechanism was removed by D01; it is not available for reuse. Generalize the maintained Array backing/source projection, separating retention/COW relationships from proved output membership and numeric placement keys. Do not create unconditional lease roots around layout cycles. A selection use retains its needed source slice and semantic shape facts separately. Validate pending delivery, aliases, cycle retirement, and re-entry before publishing partial layouts.

### Restrict source retention through the mapping

Propagate a consumer's requested output region backwards through the same captured recipe. This is source retention, not enumeration or another mutation interpreter:

| Recipe | Required source use |
| --- | --- |
| Join | Intersect the request with each possible contribution and translate locally. Retain boundary/count facts separately. |
| Reverse | Reflect the requested interval against the captured source end; an end-relative interval need not await exact length. |
| Restrict or splice | Intersect with retained prefix/suffix and translate by the shared normalized cut. Inserted payloads have their own uses. |
| Fill or point replacement | Drop predecessor content definitely overwritten; retain only possible old selections and selected new payloads. |
| copyWithin | Union the possible old/copied source ranges from section 6. Read the predecessor, never the destination under construction. |
| Sort | Ordering may require the complete sortable group even for one requested position. Retain the captured placements and shape facts that sorting still uses. Once an observational sort has captured those inputs, release the former receiver at its last read. A pending comparator alone needs no reference to that container. Mutating failure still needs its retained data for repair. |
| Flat | Retain candidate nested contributions and the inputs still needed for discovery. A pending value can return a previously visited Array, so preserve its captured version across intervening writes. Once discovery ends, a numeric selector at the depth boundary requires only its candidate placements. Clearing the last data holder releases a consumed sibling even while that selector remains pending. |

Pending boundaries retain conservative candidate slices and their deciding facts. Narrow them when those facts settle. Retain a value for a length question only when the count calculation consumes it. In `[p].flat(1)`, a scalar contributes one and an empty Array contributes zero. Classify p when delivered and release that source at last access. In `[D].slice(0,p)` the length needs the cut and the count alone. A live output that can still publish D owns its separate content use. Release and refine through the use index, without scanning all consumers of the producer.

### Publish and retire

Transfer a state-preserving compiler reference, expression result or item directly from its captured placement into an ordinary receiving holder through the guarded integration boundary. Carry pending status, ordered transitions, validity and contained roles before raw value projection. A fresh payload constructed from an extracted Error keeps its Error value. An item binding for a healthy hole installs a present `undefined` root, while a sparse structural copy preserves absence. Preserve the selected source view and owner-isolated repair. [Captured handoff](../iterate-plan.md#captured-state-across-handoff)

When a destination key becomes established, attach its ordinary placement and active counter contribution before releasing provisional preservation or exposing callbacks. Duplicate occurrences have separate keys. A later overwrite/truncation detaches current publication authority immediately; late settlement updates retained historical captures, not the replacement.

Publish only the issued mapping and its obligations. At capacity proof close dependent access, preserving earlier committed effects and released observations. An independent replacement owns its own publication. Keep the issued repair baseline where required. [Capacity and repair](array-scatter.md#repair-and-capacity)

Retirement removes reverse preservation links, destinations, and optional counter projections. Authoritative forward captures remain sufficient for re-entry without source reinspection or resubscription. Re-entry restores inactive relationships only as needed, stopping at active descendants. Canonical export uses captured generation identities, including aliases and cycles, and releases source access before unrelated collection/assembly work completes.

The runtime bridge probe exercises pending fulfillment and rejection, active-index publication before receiving callbacks, historical snapshots, overwrite before delivery, cycle and alias export, retirement, and re-entry without Promise resubscription. The production regressions also query the actual incoming parent keys of a remapped child before its sibling settles and after retirement and re-entry. [Array structural work](../test/array-structural-work.test.js)

## 12. Work and release bounds

### Notify questions, not every intermediate number

An exact-length query over a sum needs readiness and its final value. It does not need notifications for every narrower intermediate bound. Maintain a separate projected readiness outcome; an unknown exact answer stays unknown until a required reduction or dependency completes it. Recompute optional numeric bounds when demanded by a consumer that can use them.

This is stronger than stopping propagation when numeric intervals are unchanged. In the retained-prefix sum probe, those intervals change on every settlement, causing N(N+1)/2 root updates. Projected readiness produces N final notifications with O(N log N) shared structure work. Membership/prefix queries use their own threshold/selection projections; do not assume exact-length readiness is sufficient for them.

Optional caches must not invalidate or wake every historical root eagerly. Register live question projections against their actual facts and stop propagation when that projection is unchanged. Share identical questions on the same captured fact. Error collection keeps a traversal frontier rather than copying growing Error sets through every ancestor.

### Composition and release

Exercise the production kernel at 5,000 commands with a pending middle cut, pending payloads, overlapping copies, reversals, endpoint edits, repeated slices and independently settling concat parts. Issue point reads before settling the inputs and compare the resulting Array with the all-ready program. Count copies, leases and width updates independently of output size. A sparse search and bounded cursor must also be able to wait on a single unresolved cut through MAX−1 holes. Compare independent cursors over the same rejected capture. [Production depth and work fixture](../test/fixtures/array-history-depth.mjs) · [Independent cursor and window cases](../test/array-iteration.test.js)

- In a retained layout, join, reverse and restriction operate on spans and balanced paths. A determined dense mapping can place its selected source slots directly in private output storage. Densification, identity and complete logical parent relationships specify what that output exposes. They require no intermediate tree or replay. Endpoint count transforms can fuse when they preserve every operation's [capacity proof and committed effects](../iterate-plan.md#required-capacity-proofs), Error causes, roles and prescribed effects.
- Conditional overwrites use last-effective-write summaries and shared-guard folding. A newer definite replacement drops older content dependencies while preserving owed results/effects.
- Deferred regions retain the candidate slices needed by live uses. Count producers keep required classification inputs through discovery. A length result retains the numerical dependencies that can still change it. A data capture protects every value its selected range can contain, including insertions whose positions are pending. Narrow that protection as soon as a start, delete count or width bound excludes part of a splice or concat operand. Apply the same rule across later copies and searches. [Controlled Array work](work-bounds.md#controlled-array-work)
- Separate coverage, admission, binding and emission. Close each unused subscription at its own last access. Retained fields and issued work can outlive a closed cursor.
- Compact spent forwarding and release chains with synchronous worklists. Do not recursively traverse history-sized chains, rescan a completed prefix, or queue one microtask per internal node.

A wholly structural region can share a count/skip proof across different causes. Collection visits shared captured subtrees once per relevant restriction, respecting overrides, orientation and pending membership. A positional read or restricted copy retains the cause of exactly its selected slots.

Repeated joins can duplicate one marker or one interrupted child. Count the resulting cells and occurrences through the actual capacity test. Keep shared evidence once per distinct obligation. Charge a consumer for its requested output. A point or Boolean query must not assemble the traversal or every diagnostic.

Count the output the consumer requests. Filling an Array with one managed child and reading its last slot can project that child's logical parents from the shared range. A write through one slot must leave the other occurrences intact. Enumerating all M parent keys or exporting M native slots can take O(M) work. Neither full enumeration is a prerequisite for a point read. Distinct placements that actually move can require individual relationship updates. [Array parents](array-view.md#incoming-placements)

Stress retained versions with all-no-effect controls, exact sums whose bounds narrow before readiness, forward/reverse/shuffled last-write selection, overlapping slices, long ready append/trim histories, a pending middle edit with a long append tail, and repeated aliases/cycles with sources released while unrelated work stays pending.

Measure while N starts are held on zero-delete insertions through a short sequence. Original guaranteed members survive. A proposed insertion can be omitted. Check each eligible position, coverage and bounded pull before and after each delivery, including clipped reads on joined sources. Compare work independently of the size of explicitly requested output.

Behind `splice!(1, pendingCount)`, repeat `push!(i,i); shift!()` or `push!(i); fill!(i,pendingStart,1)`. Exercise point reads, the three views, `includes` hits and misses, positional searches and Error queries. The numeric suffix beyond the last possible replacement stays independent of the earlier controls. Count selection work while pending, then compare values, indexes and failures after forward, reverse and shuffled delivery. Repeated completed searches, suffix slices and closed cursors release their private uses while a source stays live. Share an immutable partition of a capture across readers. For `open.concat([A,B,C]).slice(3)` with an open zero-to-three-item prefix, an earlier search for C and an earlier Scatter pull both release C on the first append. B becomes available on the second append. Neither needs the final length. Apply the same rule at the other edge. A subscription for an individual reader ends at its last use. Measure both reader work and retained references. [Pending-history regressions](../test/array-structural-work.test.js)

## 13. Verification and implementation boundary

The historical design probes compare normalized selectors with native successful operations and exercise sparse writes, sort partitions, flatten occurrences, fallback arithmetic and layout mechanisms. Their artificial control ranges make the arithmetic directly testable. [Method specification probe](../test/experiments/array-method-specification-probes.mjs) · [Bounded fallback and handoff](../test/experiments/array-iteration-contract-probes.mjs) · [Layout mechanisms](../test/experiments/array-layout-technical-probes.mjs)

Exercise each method through the public kernel API with its ordinary input conversion, effects, Error collection and identity reporting. The following incumbent controls need migration under the target clauses for flagged holes through handoff and repair, concat and flat contribution failures, finite-depth cycles, and whole-sort failure before a body or sibling write. [Partial splice](../test/array-partial-splice.test.js) · [Capacity and concat](../test/array-capacity-layout.test.js) · [Incremental flat](../test/array-flat-contributions.test.js) · [Iteration and repair](../test/array-iteration.test.js)

Use the public-operation, generated sequence, conflict, consistency and lifetime suites when changing shared mechanisms. Representation choices must preserve the selected semantics and work bounds. [Verification requirements](../test/README.md) · [Selected decisions](../iterate-plan.md#13-selected-decisions)
