# Standalone Array review

Historical report. See the [recovery guide](../../../README.md#standalone-experiments) for the available files and source revisions. Unlinked paths identify original artifacts.

5 December 2026 · Codex · Node.js 24.14.1

**Two confirmed defects in the standalone kernel.** A Boolean Error query can stall an application during numeric argument conversion. A paused streaming cursor can retain every edited item it has already delivered. All 22 dispatched Array methods and the public cursor have observed checkpoints in this review. All 1,927 existing Array tests passed.

The reviewed snapshot is `97af4322a9dd56cb2dccc28daf617876a1341486`. I used a clean private checkout of the shared bundle. Git compared its tree against the project working directory, including the prepared review documents. The comparison and the clean-checkout status were empty at verification. All review files live alongside the checkout. Shared snapshot `../../array-full-sweep-2026-12-05-v2.bundle` · Review prompt `source/docs/prompts/array-full-sweep.md`

## 1. High — a required numeric argument can stall a host callback after failure is certain

Take `[7].at(index)`, where `index` is a managed Array containing an existing language Error followed by a pending input. Converting the index to a number uses the Array's intrinsic join. Once its first item has failed, no value for the second item can make the index valid. A caller can already know `hasError(result) === true`. The second item can still supply another cause, so the exact Error collection must wait. Boolean and exact Error rules `source/poison-policy-plan.md#4-error-queries` · Host-data contract, line 345 `source/docs/data-limitations.md` · Implicit conversion and argument demand, lines 74–76 and 286–292 `source/docs/array-method-specification.md`

**First divergence.** The public witness passes that Boolean to a registered `sink.signal(answer)`. The sink records the answer and resolves the pending input. It is the program's sole producer of that input. When Node reaches event-loop quiescence, the expected host trace is `[true]`. The observed trace is `[]`. After a diagnostic manual release with a second Error, the host receives `true` once and `getErrors` returns both original Error objects. Making both inputs ready at issuance also produces `[true]`. The small witness issues no extra query until after delivery. [Runnable example](probes/at-example.mjs) · Actual console output `receipts/finding-replay.json`

```powershell
node --unhandled-rejections=strict probes/at-example.mjs
```

**Affected calls.** The same first divergence occurred in all three modes for the ten calls below. Here `p` is the failed managed numeric argument. The search fixture has an eligible matching value. The `flat` fixture has a nested Array that requires depth. All calls in this table are observations.

| Calls | Demanded input |
| --- | --- |
| `at(p)`, `includes(7,p)`, `indexOf(7,p)`, `lastIndexOf(7,p)` | Selected index or eligible search range |
| `slice(p)`, `splice(p,1)`, `toSpliced(p,1)` | Start of the copied or edited range |
| `copyWithin(0,p,2)`, `fill(5,p,2)` | Source or destination start |
| `flat(p)` | Expansion depth |

**Opposite controls.** Replacing the first Error with a healthy item makes the wait legitimate. The held tail can then produce healthy output or a second Error. With an empty receiver, the numeric argument is unused and the host receives `false` while the tail is still held. Passing the same failed Array as a required `join` separator gives the early `true` and completes the exact diagnostic later. The expanded matrix crossed native Promises and deferred FIFO thenables with an early observer, an observer added after the first Error arrived, and both together. It reproduced all 180 required-failure cases. All 612 controls passed. [Matrix and schedules](probes/bound-evidence.mjs) · Per-case host traces and causes `receipts/bound-evidence.json`

The marked forms of `splice`, `copyWithin` and `fill` reproduced the same stall. I queried the direct return and the mutated receiver in separate programs, with the held slot ultimately healthy or failed. All 72 comparisons had an immediate `true` in the all-ready execution and no callback before manual release in the held execution. Final host answers, exact causes, root status and post-repair exports agreed. On these failing inputs Complete marked the whole receiver and root repair recovered `[7,8,9]`. Both streaming modes had a healthy root status above regional Errors. [Marked-call witness](probes/marked-conversion.mjs) · Direct-result and receiver traces `receipts/marked-conversion.json`

**Source and repair.** Managed Array numeric conversion reaches `joinLogicalArray`. Its aggregate sees the first failed child and calls `owner.preparationFailed()` while it continues collecting the complete diagnostic. `at`, search, splice and flat use local control owners. Interval methods handle some partial failures locally. The invocation publishes this particular early result evidence for `join` and `toString`. The numeric callers tested here lose that evidence between conversion and the result queried by `hasError`. Carry the certain failure alongside the pending exact conversion, and expose it through the caller's existing Error evidence once that argument is required. For a streaming method, preserve the distinction between an Error in the output and a failure of the whole Array. Empty receivers, ineligible matches and skipped ranges must keep their successful outcomes. Conversion, lines 50–60 and 170–211 `source/src/language-conversion.js` · Aggregate, line 112 `source/src/internal-step.js` · Invocation, lines 159–164 `source/src/invocation.js` · `at`, lines 124–145 `source/src/array-methods.js` · Search, lines 65–79 `source/src/array-search.js` · Splice, line 70 `source/src/array-splice.js` · Intervals, line 1090 `source/src/array-interval.js` · Flat, line 72 `source/src/array-flat-stream.js`

## 2. Medium — a paused streaming cursor retains delivered edits when its concat receiver was empty

Build `[].concat(slots, heldTail)` and assign a distinct external object to each of the first `N` slots through the public Chain. A cursor consumes all `N` objects. Clear each delivered element binding and replace both source Chain roots. Leave the cursor open with only the unsupplied tail left. The cursor still owes the tail and its index. No future item can select one of those objects. Cursor transfer and last use, lines 573–579 `source/iterate-plan.md` · Source retention through Array mappings `source/docs/array-method-specification.md#restrict-source-retention-through-the-mapping`

**First divergence.** With the tail held across repeated GC opportunities, every edited object remained reachable in both Sequential and Unordered. Changing just the construction to `slots.concat(heldTail)` released all of them at the same checkpoint. An independent slower cursor kept all objects alive when it still owed them and delivered their exact identities after the source roots had been cleared. In both layouts, the fast cursor subsequently delivered the tail once at index `N` and every weak reference cleared after exhaustion. [Public reachability witness](probes/cursor-retention.mjs) · Per-size results `receipts/cursor-retention-snapshot.json`

| Edited objects | Paused cursor, slots supplied as argument | Paused cursor, slots supplied as receiver | Second cursor still owes the objects, either layout |
| ---: | ---: | ---: | ---: |
| 1 | 1 live | 0 live | 1 live |
| 8 | 8 live | 0 live | 8 live |
| 32 | 32 live | 0 live | 32 live |

Closing the only cursor released the edited object even with the tail still open. The same happened when no cursor was created. The held tail alone therefore does not explain the difference. A long-lived cursor on such a stream can retain memory in proportion to the consumed edits. These are counts of live identities. Open-tail and closure controls `receipts/gc-source-shapes.json`

```powershell
node --expose-gc --unhandled-rejections=strict probes/cursor-retention.mjs
```

**Source and repair.** `ArrayView.prefixLength` measures borrowed backing. Cursor capture prepares a suffix only for a positive borrowed prefix. `releaseConsumedPrefix` also requires that prefix to be positive before transferring the lease and constructing an independently discardable view of the edits. The two equivalent one-slot layouts reached the same release with first unread index 1. The receiver form had prefix 1 and transferred its lease. The argument form had prefix 0 and kept the Array and its delivered edit. Give a zero-prefix edited layout the same one-time transition to its unread content, with independently held edits for each cursor. The tail's dependency and an unread slower cursor still need their own protection. Cursor capture, line 86, and release, lines 318–349 `source/src/iterate.js` · Physical prefix, line 108 `source/src/array-view.js` · Observed branch trace `receipts/cursor-shape-trace.json`

## Coverage and independent controls

The first model used a four-element Array, a one-for-one splice at a held start and a reversed copy. A point at constant length can be blue or gold depending on the cut. After the cut, the reader of that point can release the unrelated held payload. A reader selecting the held payload must wait. Early, fresh and paired readers agreed in all 432 cases across all nine producer/receiver mode combinations and four delivery forms. The prediction and first probe preceded consultation of the historical ledger for this review. Predictions and corrected test assumptions `predictions.md` · [Independent model](probes/point-model.mjs) · Receipt `receipts/point-model.json`

The public dispatch table has 22 methods. A separate 1,560-case comparison used native Arrays for healthy values, holes and method returns, with the kernel's documented copy behavior for observational calls. It checked the direct result in a different receiving mode, the receiver, an older capture and the imported host. All 1,560 passed. The numbers beside methods below are the case counts from this comparison. Each row exercised Complete, Sequential and Unordered unless qualified. Dispatch, lines 37–80 `source/src/array-methods.js` · [Comparison program](probes/surface.mjs) · Per-method totals `receipts/method-surface.json`

| Methods or public route | Checkpoint, opposite and outcome | Evidence |
| --- | --- | --- |
| Index and length lookup, assignment, deletion, repair, `poisonPath` | Distinguished a hole, present `undefined`, rejected payload and flagged placement. Captured versions survived writes. Growing and truncating varied key and value delivery order. A disjoint sibling published before the held cause. | 84 ownership and status cases `receipts/roles-and-ownership.json` |
| `at` 96, `with` 48 | Signed positions, unused or held inputs and direct result through another Chain. Fixed-length splice and reverse changed the selected value. `at` also exhibited finding 1. | Point model `receipts/point-model.json` · Conversion cases `receipts/bound-evidence.json` |
| `push` 96, `pop` 48, `shift` 48, `unshift` 96 | Endpoint argument preparation, transformed copy, native mutation result and retained predecessor. An open append either fixed the length in time for a host callback or kept it dependent on the issuer. The later parent append landed after the child. | Method totals `receipts/method-surface.json` · Open-entry and cursor cases `receipts/cursor-and-entry.json` |
| `concat` 48, `slice` 72, `splice` 144, `toSpliced` 72 | Fixed and slice-backed sparse sources. Verified direct splice return against changed receiver, no-op edit and downstream point selection. A real capacity boundary separated available stream prefix from uncertain tail. Findings 1 and 2 cover selected routes. | Method totals `receipts/method-surface.json` · Capacity `receipts/capacity.json` · Point model `receipts/point-model.json` |
| `reverse` 48, `toReversed` 24, `fill` 96, `copyWithin` 144 | Sparse versus dense results, clipping, same-source copy, empty interval, mutation and old version. Deferred range history measured at three sizes. Finding 1 covers demanded starts. | Method totals `receipts/method-surface.json` · Work counters `receipts/work-counts.json` |
| `includes` 72, `indexOf` 72, `lastIndexOf` 72 | Checked holes versus present `undefined`, `NaN`, reverse search, missed candidates, signed or omitted bounds and eligibility. An empty range skipped the failed bound. A required range exhibited finding 1. | Method totals `receipts/method-surface.json` · Bound matrix `receipts/bound-evidence.json` |
| `join` 72, `toString` 24 | Scalar output for sparse and nested Arrays. Required two-slot separator delivered certain failure; unused separator did not fail. Repeated and cyclic inputs exercised intrinsic string conversion. | Conversion controls `receipts/bound-evidence.json` · Cycles `receipts/cycles-and-sort.json` |
| `sort` 48, `toSorted` 24 | Comparator-free branch versus required comparator, call count on two values, detached arguments, stable receiver and old snapshot. Nested mutating sort held the cursor. On failure, Complete blocked the broader sibling write; the streams preserved it, and exact repair at the Array restored its old data. | Sorting and cycles `receipts/cycles-and-sort.json` · Wider scope, 12 cases `receipts/sort-scope.json` |
| `flat` 96 | Repeated aliases versus a true cycle at depths 0, 1, 3 and Infinity, deferred depth, permanent cycle positions versus repairable flags. The needed managed depth exhibited finding 1. | Sorting and cycles `receipts/cycles-and-sort.json` · Bound matrix `receipts/bound-evidence.json` |
| `iterate`, window, metadata, skip, `return()`, private append entry | Separate step, binding, payload and metadata. Two cursors, idle versus issued pull, skip credit before terminal diagnostic, exact terminal rejection, independent entry sibling. Two issued host writes sharing one external receiver preserved issuance order. Separate receivers allowed the later write to proceed. Finding 2 concerns the two streaming modes. | Iteration and entry, 30 cases `receipts/cursor-and-entry.json` · Cursor-driven writes, 12 cases `receipts/cursor-host-order.json` · Reachability `receipts/cursor-retention-snapshot.json` |
| Handoff, `hasError`, `isPoisoned`, `getErrors`, export, `appendMissingOutput` | Compared direct results, point reads, status, exact diagnostics, retained captures and first post-repair data. Deterministic seeds 0–119 composed flagged slots, marked writes and a second operation. All 1,440 executions matched their ready reference under the recorded observations. | Differential cases `receipts/error-differential.json` · Error roles `receipts/roles-and-ownership.json` · [Missing-output control](probes/cursor-entry.mjs) |
| Capacity, work, release | An imported sparse Array of length `0xffffffff - 1` had two actual entries. The optional concat contribution led to exact capacity or one beyond it. Complete gated the prefix during that decision. Both streams published the head and anchor and retained capacity Error at the overflowing tail. Source and host survived. | 12 capacity cases `receipts/capacity.json` · Work counters `receipts/work-counts.json` · GC controls `receipts/gc-controls.json` |

### Measured work

On a fixed three-slot Array, 8, 16 or 32 held `copyWithin` calls all resolved to a self-copy. Both settlement orders gave the same values and counts. The counter covers placement reads, placement captures, layout access, rank selection and interval decisions. A separate positive control tripped all five, and every public history case also ran on the ordinary loader. “First read” counts issuance of `at(1)`; subsequent delivery work is counted in settlement. The other counted phases were constant at these sizes. This establishes the cost of these measured paths. [Instrumentation and controls](probes/work.mjs) · Recorded phases and calibration `receipts/work-counts.json` · Ordinary-loader replay `receipts/work-ordinary.json`

| Mode | Issue 8 / 16 / 32 | First read | Settle 8 / 16 / 32 | Drain | Release |
| --- | --- | ---: | --- | ---: | ---: |
| Complete | 40 / 80 / 160 | 2 | 20 / 36 / 68 | 16 | 12 |
| Sequential and Unordered, each | 54 / 102 / 198 | 5 | 6 / 6 / 6 | 13 | 12 |

### Reconciliation and limits

- The independent splice/reverse model, native method surface and schedule comparison produced passing evidence. Existing project guidance had already exposed examples involving Error certainty and released cursor items. The reviewer strategy also proposed a Boolean-dependent host for a numeric `at` argument on an optional append. Finding 1 is a history-informed extension to a fixed, nonempty receiver and the ten witnessed callers. The ledger's `join-omits-known-conversion-failure` repair was `60907114b8eac9e6fd30c535e3c638d7ef0473e7`. The same reduced witness at that revision produced the same ten failures and the same passing `join` control. The earlier search-owner fix addressed a fatal during conversion; this witness finishes with the correct causes once the tail is supplied. Historical replay `receipts/coercion-witness-join-fix.json` · Reviewer ledger, rows 18 and 114 `../../../cascada-code-review/FINDINGS.md` · Reviewer strategy `../../../cascada-code-review/STRATEGY.md`
- Finding 2 extends the ledger's `paused-cursor-retains-consumed-edited-child`. The earlier witness implicated a paused cursor; the new comparison isolates the empty-receiver layout. On the recorded fix `b00598c0869ae44d44801c82ab8f4a49c032d437`, as on this snapshot, all six zero-prefix cases retained their delivered objects while all 18 opposite and owed controls passed. The dated receipt supports a gap in the earlier fix. Neither finding showed a pass-then-fail regression on the revisions tested. Historical replay `receipts/cursor-retention-cursor-fix.json` · Reviewer ledger, row 47 `../../../cascada-code-review/FINDINGS.md`
- Coverage is complete for the requested method and public-route inventory. The fresh schedule and work measurements sample the stated combinations. The GC result concerns streaming cursors with an independently held tail. The Boolean witness covers the ten observational calls and the three supported marked forms among them. Its mode-independent deep Error assertion leaves each mode’s own root-status and regional repair rules intact. This review ends at the standalone kernel; Cascada compiler integration, Casai and other model reviews are outside the measured surface. Project review strategy `source/docs/array-testing-and-review.md` · Iteration retrospective `source/docs/array-iteration-retrospective.md`

## Replay

Run these commands in the directory containing this report. The shared bundle clones into `source` with `git clone <path-to-bundle> source`. The fresh public witnesses use Node built-ins and the supplied checkout. The Mocha run used the matching installed dependencies in the review directory's `node_modules`. The source and lockfile stayed clean.

```powershell
node --unhandled-rejections=strict probes/replay-findings.mjs
```

The wrapper gives each child a 45-second deadline. It records the actual exit status and stdout. The detailed Boolean and cursor probes return status 1 on this snapshot because their expected contract assertions fail. The wrapper returns 0 when it observes the recorded statuses. The stand-alone `at` example prints the public trace. Replay receipt `receipts/finding-replay.json`

The following individual commands were also run. The differential probe uses seeds 0 through 119 inclusive; the other probes enumerate their cases directly. The baseline, synchronous thenable, native Promise and FIFO thenable forms use the same issued program within each differential seed. For the two deferred forms the probe resolves inputs in reverse and issuance order respectively.

```powershell
node --unhandled-rejections=strict probes/point-model.mjs
node --unhandled-rejections=strict probes/surface.mjs
node --unhandled-rejections=strict probes/differential.mjs
node --unhandled-rejections=strict probes/roles.mjs
node --unhandled-rejections=strict probes/cursor-entry.mjs
node --unhandled-rejections=strict probes/cursor-host-order.mjs
node --unhandled-rejections=strict probes/capacity.mjs
node --unhandled-rejections=strict probes/cycles-and-sort.mjs
node --unhandled-rejections=strict probes/sort-scope.mjs
node --unhandled-rejections=strict probes/work.mjs plain
node --unhandled-rejections=strict probes/work.mjs
node --unhandled-rejections=strict probes/coercion-finding.mjs
node --unhandled-rejections=strict probes/bound-evidence.mjs
node --unhandled-rejections=strict probes/marked-conversion.mjs
node --expose-gc --unhandled-rejections=strict probes/lifetime.mjs
node --expose-gc --unhandled-rejections=strict probes/gc-shape.mjs
node --expose-gc --unhandled-rejections=strict probes/cursor-retention.mjs
node --unhandled-rejections=strict probes/cursor-shape-trace.mjs
```

Historical worktrees were placed under `comparisons/join-fix` and `comparisons/cursor-fix` at the recorded repair revisions. The suite command below runs from `source`.

```powershell
$env:ARRAY_REVIEW_SOURCE=(Resolve-Path 'comparisons/join-fix').Path
node --unhandled-rejections=strict probes/coercion-finding.mjs join-fix
$env:ARRAY_REVIEW_SOURCE=(Resolve-Path 'comparisons/cursor-fix').Path
node --expose-gc --unhandled-rejections=strict probes/cursor-retention.mjs cursor-fix
Remove-Item Env:ARRAY_REVIEW_SOURCE
Set-Location source
node --unhandled-rejections=strict ../node_modules/mocha/bin/mocha.js --reporter dot --no-colors "test/array*.test.js"
```

Mocha exited 0 with 1,927 passing in 116.8 seconds. Suite output `receipts/array-mocha.log` · Command and exit status `receipts/array-mocha.json`
