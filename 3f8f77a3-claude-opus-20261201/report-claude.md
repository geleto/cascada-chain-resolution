# Claude Array-kernel audit of 3f8f77a3

- **Reviewer:** Claude Opus 5.5 (`claude-opus-5-5`), single independent pass, review-only.
- **Revision:** `3f8f77a3cd022b0cb2e660addcc241556423d3ad`, frozen at 2026-12-01T15:33Z. Detached clone at `C:/Users/Gele/AppData/Local/Temp/cascada-array-audits/3f8f77a3-claude-opus-20261201/src-clone`. Clean before and after; `node_modules` was copied in and is ignored. The shared checkout moved to `47b24df` during the pass. I did not re-snapshot.
- **Environment:** Node v24.14.1 on Windows.
- **Verdict:** **finding pass.** One new wrong-data regression in HEAD. Two work regressions from 9242834. One pre-existing out-of-memory work blow-up. Three pre-existing early-reader stalls. Two pre-existing retention cases.
- **Folders:** probes in `…/probes`, logs in `…/logs`, receipts in `…/receipts`. Fresh notes were saved before reading anything else, in `…/notes-fresh.saved-before-reconcile.md`.
- **Replay:** every probe takes `SRC=<checkout>` (bash) or `$env:SRC='<checkout>'` (PowerShell) and runs from the `probes` folder. The checkout needs `src/` and `test/ordered-thenable.js`.

## Findings by impact

### 1. Complete `splice` drops a pending inserted payload. Regression in 3f8f77a. High.

**Program (Complete):**

```js
a = new Chain(["Z","A"], ctx, CHAIN_MODE.Complete)
removed = new Chain(run(a, [], "splice", [S, 0, Y], ctx, {mutationScopeDepth: 0}), ctx)
Y.resolve("Y")    // payload settles first
S.resolve(2)      // then start = length
```

- **First divergence:** an early `lookupPath(a,[2])` gives `undefined`. Export gives `["Z","A",<hole>]`. The all-ready result and native both give `["Z","A","Y"]`. Length 3 and `removed=[]` are correct.
- **Opposite:** start settles first, or the payload is ready, or the start is ready. Each gives `"Y"`.
- **Scope:**
  - Fails whenever the normalized start is at or past the length and the payload settles before the start: 42 of 320 cases in `st11.mjs`.
  - Affects Complete `splice!` and the observational `splice` copy (14/60 each in `st12.mjs`).
  - `toSpliced`, Sequential and Unordered are unaffected.
  - Found by oracle v3 seeds 165 (`splice` then `sort` gives `["A",_,_]` instead of `["A","Y",_]`) and 2203 (start 5 on length 4).
- **Regression evidence:** 0/320 on 939afc2, 9242834, 5c340cc and c35b001e. 42/320 on HEAD (`receipts/FG-st11-*.txt`).
- **Decision site:** 3f8f77a moved `arrayInput(...)` from `spliceArray` into `prepareSpliceArguments` (`src/array-splice.js:120`). It did this to feed the new Complete Error evidence (`inspectInsertions`). The end-insertion route in `spliceArray` (`:347-364`) later consumes that early placement after its payload has settled, and the payload disappears.
- **Bisect inside the commit** (disposable copies):
  - Restoring the old `arrayInput` location fixes all 42 cases (`exp-arrayinput`).
  - It also fails the two new tests: "recognizes old and inserted Errors before a Complete insertion has a position" and "uses both unchanged ranges and the insertion while a Complete prefix replacement waits for capacity".
  - Reverting the new Complete `movable` condition alone changes nothing (`exp-movable`).
- **Needed repair:** keep evidence-time placements, but have publication consume the settled payload.
- **Replay:** `node fg-min.mjs`, `node st11.mjs` (pass is `bad 0 of 320`), `node st12.mjs`.

### 2. `hasError` over a `reverse!` + `splice!` history is super-quadratic and runs out of memory. Pre-existing. High.

**Program:** start with `["A","B","C"]` in a streaming mode. N times issue `reverse!()` and then `splice!(pending start = 1, 1, "s"+i)`. Issue one early `hasError`. Deliver the controls newest-first.

**Measurements:**

| Delivery / mode | N=100 | N=200 | N=300 | N=400 | N=500 |
| --- | --- | --- | --- | --- | --- |
| Unordered, newest-first | 0.45 s | 3.0 s | 14.5 s, peak heap 2.1 GB | 55 s, peak heap 3.8 GB | out of memory at 4 GB |

- **Controls:**
  - Zero readers: 0.20 s at N=200.
  - Forward or shuffled delivery: linear.
  - Complete: linear (45 ms at 300).
  - `reverse; splice; reverse`, a pending-start insertion without deletion, and a splice without insertion are all fast.
  - `reverse!` + `splice!(1, pendingCount, x)` has the same shape and runs out of memory at 4,000.
- **Pre-existing:** same shape on 939afc2, 9242834, 5c340cc, f9b1aa7, fa659b0 and c35b001e.
- **Hot path:**
  - `ArrayRegion.observeMembership` follow/resume/scan (`src/array-region.js:234-366`), through `splitSequence`/`rangeSteps`.
  - Width questions in `array-width.js` (`select`/`drainWidthUpdates`/`attachReader`), from the `selectedExtent` callback (`src/array-sequence.js:989`).
- **Relation to the ledger:** same family as `membership-selection-width-fanout` (fixed at 939afc2) and my earlier `concat-haserror-width-fanout`. This reversal shape fails on those fixing commits, so it is a distinct remaining case, not a regression.
- **Replay:** `node --expose-gc --max-old-space-size=4096 peak.mjs revsplice Unordered rev has 100 200 300`. Receipt: `receipts/FA-*.txt`.

### 3. `includes` and the unordered cursor rewalk point history over pending-start `fill!`/`copyWithin!`. Regression in 9242834. Medium-high.

**Program:** N times `push!(q)` then `fill!(f, pendingStart, -1)` (or `copyWithin!(pending, 0, 1)`). Issue one early `includes("C")` or a full unordered cursor. Settle newest-first.

**Logical work** (graph transitions; PointReference hops), counted with an in-memory hook:

| Revision | Reader | N=250 | N=500 | N=1000 |
| --- | --- | --- | --- | --- |
| HEAD | includes | 96k; 95k hops | 382k; 378k hops | 1.52M; 1.51M hops |
| HEAD | none (control) | 23k | 46k | 92k |
| 5c340cc | includes | 23k; 0 hops | 47k; 0 hops | 94k; 0 hops |

- Cursor: 5.2 s at 1000 on HEAD versus 0.2 s on 5c340cc.
- Sequential mode is the same. Complete is linear.
- **Bisect:** 9242834 is quadratic; its parent 5c340cc is linear.
- **Decision site:** `pointSelection.read` PointReference loop and pending-only `sharePoint` (`src/array-sequence.js:31-62`), reached through `array-interval.js:733-783`. 9242834 started routing these consumers through point forwarding.
- **Replay:** `node --import=./count-hook.mjs --expose-gc scale.mjs fill Unordered rev inc 250 500 1000`. Receipt: `receipts/FC-FD-work-*.txt`.

### 4. Zero-reader `slice` chains settle quadratically. Regression in 9242834. Medium.

**Program:** N times `push!(q,r)` then `a = a.slice(pending 1)`. No readers. Settle newest-first.

| Revision | N=250 | N=500 | N=1000 |
| --- | --- | --- | --- |
| HEAD | 34k transitions | 136k | 552k (8.8 s) |
| 5c340cc | 21k | 42k | 85k |

- Complete is linear.
- **Hot path:** `array-sequence-layout.js` deliver/wake/activate/current/build, then `select` (`array-sequence.js:1117`), then `rangeSteps`/`finishRange`/`concatSequence`. Also `array-interval.js` consider/updateBounds.
- **Pre-existing aspect:** under shuffled settlement, heap retained after everything settles and after GC is 52 MB at N=1000 on HEAD. It was 34 MB on 5c340cc and c35b001e.
- **Replay:** `scale.mjs slice Unordered rev none 250 500 1000` with the counting hook.

### 5. Early readers miss facts that a fresh reader sees. Pre-existing on c35b001e through HEAD. Medium.

In each case the early reader waits on a held control that has become irrelevant; a fresh reader issued after the same delivery answers. All three cases are streaming-mode only.

**F-B, `hasError` after a point write masks the only uncertain slot.**

```js
b = new Chain(run(new Chain(["A"]), [], "concat", [T]))
run(b, [], "splice", [-1, C, "Y"], ctx, {mutationScopeDepth: 0})
assignPath(b, [2], "X")
early = hasError(b, [])
T.resolve(["X"])        // C held forever
```

- Early `hasError` stays pending. Fresh `hasError` gives `false`.
- Early `getErrors` gives `null`, and early export, join, `includes` and `at` all deliver. These differ from `hasError` because `getErrors` defers its scan behind `consumeArrayValue`'s capacity question.
- **Opposites:** with `T` ready, the early query gives `false`. Without the write, both wait, which is correct: a failed `C` leaves a structural Error.
- **Decision site (traced):**
  - The open wait is `observations.js:290`, reaching `ArrayRegion.visit` (`src/array-region.js:149-215`).
  - The observed window is built once from issue-time intervals, here `[0,2)` and `[3,MAX)`. Only `first` is watched.
  - The later drop of the maximum width to 3, which empties `[3,MAX)`, is never observed.
  - Disabling `observeMembership` does not change the result.
- **Repair experiment (`exp-fixb`):** watch the trailing interval's start and re-observe the clipped window.
  - Early `hasError` then gives `false` in all four rows.
  - 598 focused tests pass: has-error, partial-captures, length, partial-splice, structural-work, argument-demand, search, iteration.
  - Oracle v2 over seeds 1–300 (253 programs, no stall analysis) is clean.

**F-E, end-relative `fill` exclusion.**

```js
c = [E].concat(T, ["Z"])
c!.fill(V, -2)          // V held forever
early = hasError(c)
T.resolve(["Q"])        // or T rejects
```

- The early query stays pending. Fresh gives `true`.
- **Opposite:** `T=[]` overwrites E, so both wait.
- Same open wait site, but the F-B experiment does not fix it, so it is a separate decision.

**F-F, `includes` behind end removals over nested open concats.**

```js
h0 = ["C","A","P1"].concat(T1)
h1 = h0.concat(T2, ["Z"])
h1!.splice(-1, 1); h1!.pop()
early = h1.includes("A")
T1.resolve([])          // T2 held forever
```

- Early stays pending. Fresh gives `true`.
- Without the first open concat, or without either removal, the early query gives `true` immediately. Not traced.

**Relation to the ledger:** same family as `mapped-edge-error-wakeup`, `fill-fixed-width-error-wakeup` and `indexed-drop-take-push-wakeup`. These witnesses fail on their fixing commit 9242834 too, so they are distinct remaining instances.

**Replay:** `node st7.mjs`, `node st8.mjs`, `node st9.mjs`; a STALL line marks the failure. Receipts: `receipts/FB-FE-FF-*.txt` and `receipts/FB-repair-experiment.txt`.

### 6. An excluded child stays alive while an unrelated concat tail is pending. Pre-existing. Low-medium.

**Setup:** imported data, so the allowed backing retention does not apply. Index 0 holds `child`.

**Retains `child`** while the tail is held:
- mutating `fill!("X",0,1)` on the open concat holder. The first read already gives `"X"`.
- `reverse!()` then `slice(0,-1)`, or `toReversed().slice(0,-1)`. The child is the dropped last element under every tail outcome.

**Releases `child`** under the same setup:
- the observational `fill` copy, `with`, `toSpliced`, `slice(1,P)` and `copyWithin` copies;
- every case once the tail settles.

**Paired controls:** an identical live snapshot retains the child, as does an include variant.

**History:** fails on c35b001e, 5c340cc and 939afc2. On 5c340cc and earlier, the open `copyWithin` case also failed; 9242834 fixed it.

**Relation:** related to Codex `selected-interval-retains-source`, but a different route. That report's trial covers observational deferred selections and leaves mutation obligations alone.

**Replay:** `node --expose-gc own3.mjs`. Ignore its `splice!` row: the harness keeps the removed-result holder. Receipt: `receipts/R1-retention-HEAD.txt`.

### Lower-priority observations

- **O-1, bounded unordered cursor without `onSkip`.**
  - Setup: `windowEnd:1`, no `onSkip`, over streaming `slice(0,E)` of an open concat.
  - A ready tail rejects the pull with E. A deferred non-empty tail leaves it pending forever: the kernel batches the whole structural run beyond the window only when it is ready.
  - A consumer that credits skips through `setWindow` converges in every shape (`st3.mjs`, `st4.mjs`); only callback grouping differs.
  - Contract choice: forbid `windowEnd` without `onSkip`, or batch consistently.
- **O-2, issuance is quadratic in the number of open mutable entries.** `push!(pending)` with an open `enter(a,[i])` every 50 pushes takes 0.33/1.27/6.5 s to issue at 500/1000/2000. 5c340cc is the same.
- **Re-check from my previous report:** the old `splice!` + open-entry fatal stack-overflow shape now runs to 2,000 edits under forward, reverse and batched delivery without a fatal.

## Simplification result

- **S-1, rejected:** send `hasError`'s Array consumption through the same `consumeArrayValue` route as `getErrors`. This would delete the separate Boolean route and the competing interpretations behind F-B.
  - The one-line trial (`exp-simp`) fixes F-B.
  - It breaks required early `true`: `[E,"A"].concat(held T)` and a Sequential open `splice!(failedStart, held count, X)` both stay pending, while HEAD gives `true` (`receipts/S1-simplification.txt`). This counterexample is why the separate route exists: a Boolean certainty must not wait for the capacity decision.
  - has-error, array-partial-splice and array-argument-demand (195 tests) still pass under the change, so those tests do not pin it.
  - The full suite fails 16 of 7,218: 11 in partial captures, structural work and failure repair, 1 open-append and 4 worker-loader evidence. The loader failures are likely an artifact of the copied tree.
- **Repair experiments:** the F-B trailing-interval watch (`exp-fixb`) and the F-G `arrayInput` bisect are recorded under their findings.

## Reconciliation

I read the ledger (`C:/Projects/cascada-code-review/FINDINGS.md`) and the two pending Codex reports only after saving fresh notes. I modified nothing in the controller.

| Finding | Classification |
| --- | --- |
| F-G | New. Claimed regression: the same witness passes on 939afc2 and fails on HEAD. Introduced by the 3f8f77a fix for `complete-splice-retained-error-evidence`. |
| F-C | Independent corroboration of the mechanism in Codex `answered-point-history-rewalk` (report dd1472c6, on 47b24df), which also names `pointSelection.read`/`sharePoint`. Adds new callers (`includes` and the unordered cursor) and a regression claim: linear with zero point hops on 5c340cc, quadratic from 9242834. Codex claimed no regression because they compared against 9242834. Codex `ready-point-whole-layout-lease` is a separate cost that I did not reproduce. |
| F-D | New. Claimed regression with the same witness: 9242834 is quadratic, 5c340cc is linear. |
| F-A | New, pre-existing. Same family as the fixed `membership-selection-width-fanout` and `concat-haserror-width-fanout`; fails on their fixing commits. |
| F-B, F-E, F-F | New, pre-existing. Early-wakeup family; fail on the fixing commits of earlier rows. |
| Finding 6 (retention) | Independently observed. The literal-data confound was learned from Codex `selected-interval-retains-source` (report 4b5eca4b). Different route; pre-existing. |
| O-1, O-2 | New observations. |

## Coverage

**Randomized oracles** (`gx.mjs`, `gx2.mjs`, `gx3.mjs`), 2,940 programs in total:
- Reference: all-ready replay per held completion, including failure outcomes.
- Deferred settlement: random order with native Promise and ordered-thenable delivery, sometimes batched.
- Checks: premature and final answers, item and cursor prefixes, and stalls (early alone, fresh alone, and both together).
- Dimensions:
  - modes and cross-mode copy receivers;
  - mutation and copy forms of all 22 methods, including sort with valid, invalid, throwing and failed comparators;
  - point writes, length and delete;
  - repair, ancestor and root scopes, sibling writes, root repair;
  - mutable entries and push-only entries with `appendMissingOutput`, plus `poisonPath`;
  - open sources, pending base payloads, holes, payload Errors, Symbols;
  - irrelevant poisoned reader arguments;
  - cursors: full, early exit, bound one with credits, metadata.
- Batches: `gx` 483, `gx2` 1,258, `gx3` 509 plus 690 Complete-only.

**Focused probes:**
- extended checked handoff: 8 producers × 9 mode pairs × 2 tails × 2 deliveries × 3 readers = 864 cases;
- capacity witnesses at MAX with compact inputs;
- Complete splice evidence with unusual starts;
- flat cycles with imported host cycles, ready versus deferred depth;
- bounded windows;
- retention pairs and moving-queue bounds;
- history work and depth at 250–4,000 with forward, reverse, shuffled and newest-first batch delivery, plus zero-reader controls.

**Oracle power:**
- It found F-B, F-E, F-F and F-G.
- Against the repo's 71 Array safeguard faults with stall analysis off, it detected 4 (`logs/power-array.log`). Most entries guard retention or work, which that check cannot see.

**Gaps:**
- nested entries inside entries;
- external and native boundaries;
- write-based identity outcomes;
- unordered cursor metadata;
- `setWindow` trimming with a lower bound above zero;
- capacity mixed into the generators;
- mechanisms for F-E, F-F and finding 6 not traced;
- release-scale campaigns and the full suite on HEAD are left to the implementer.
