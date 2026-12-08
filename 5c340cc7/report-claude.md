# Claude review of the standalone Array kernel at `5c340cc`: finding pass

**Revision:** `5c340cc71f55b15a0b7c4c1abd872c53bf9993f2`, a detached private clone at `C:\Users\Gele\AppData\Local\Temp\cascada-array-audits\5c340cc7\claude`. `git rev-parse HEAD` and an empty `git status --porcelain` were checked before and after the pass. The shared checkout was not touched. Probes, logs and experiments are in the session scratchpad (`probes/`, `logs/`) and in sibling directories of the clone (`fix1`, `fix2`, `dbg*`, `rev-*`).

**Result: finding pass.** Five confirmed root causes were found, all new discoveries and none a repeat of a supplied example. Four are pre-existing, reproducing identically on `c35b001e`, `e86592e`, `fa659b0` and `f9b1aa7`. F1c is pre-existing in its reported form: this revision repaired the variant without a following push. Three further observations need a policy decision. All language values were correct: 1,500 oracle programs produced zero premature publications and zero wrong final values. The defects are progress, work, retention and one fatal.

Unless noted, programs use the public kernel:

```js
wrap = v => new r.Chain(v, ctx, mode)
call = (s, m, a, f = {}) => r.run(s, [], m, a, ctx, f)
M = { mutationScopeDepth: 0 }
```

In the schedules, "early" means a reader issued before the listed delivery, and "fresh" means the same reader issued after it, each run alone. A reader is *held* if it remains pending after 200 `setImmediate` turns and a 200 ms timer.

---

## F1 (MED, pre-existing): readers commit at issuance to a whole-layout route and are never re-routed

**Contract.** AGENTS §Core Contracts says to release dependencies once path selection permits. §Errors says: "Availability and failure share one contract … once its other prerequisites are ready, a fact independent under those rules must not wait for the irrelevant input." The review strategy's first recurring pattern also applies: derive the answer and its next wakeup from the same captured fact.

**Root cause.** A crop or point reader issued while a width or selection fact is still open chooses its route once, from the current bounds. It then falls back to deriving the whole source layout, or to resolving the exact length. When a later delivery establishes that fact, the early reader is not re-routed. A fresh reader of the *same captured version* takes the cheap route and answers. In every witness the remaining held input cannot change the answer, so the early reader can wait forever.

There are four decision sites. One shared "re-select on the deciding threshold" mechanism would cover them all. The minimal corrections differ per site.

### F1a: rear take through the capacity projection (`src/array-sequence.js` `rangeSteps`, ~line 813, and `projectEdge`, ~line 1023)

```js
T = deferred; K = deferred
a = wrap(call(wrap(["A","B"]), "concat", [T.promise]))
call(a, "splice", [3, K.promise], M)          // or: r.enter(a, [6], ctx, true, c => H.then(...)) left open
X = wrap(call(a, "toReversed", []))           // or: call(a, "reverse", [], M); X = r.capturePath(a, [], ctx, mode)
early = r.export(wrap(call(X, "slice", [-2])), [], ctx)
```

**Schedule.** Issue `early`, then resolve `T` with `["Q","C"]` while `K` stays held.

- **Expected:** `["B","A"]` in every completion. The reversed rear is `a[1], a[0]`. After `T`, the width is `[3,4]`, below `MAX_ARRAY_LENGTH`.
- **First divergence:** `early` stays held. A fresh `slice(-2)`, `slice(-1)` or `slice(-2,-1)` delivers immediately. `early` completes only when `K` settles.
- **Scope:** Sequential and Unordered, with `toReversed()` and `reverse!()`, and an open indexed entry or a held count. Complete waits legitimately.

**Mechanism.** At issuance the capture is a `capacitySequence` wrapper. Its maximum is `2**53-1` because the concat operand is open, and `excluded = minimum - count` is 0. `rangeSteps` bypasses `capacityInput` only for `!back`, so the rear take reaches `projectEdge`'s `deriveSequenceLayout`, which waits for the whole layout. The fresh reader sees minimum 3, takes the `excluded > 0` drop and descends into the reversal.

**Controls.**
- A tail of length `2**32-1` (overflow) must give capacity Errors (`InvalidArrayLength`) for `slice(-2)` and `at(-1)`. All 18 overflow cases were checked in `cap1.mjs`.
- A bounded source, such as `["A","B","Q","C","D"]` with held splices, answers at issuance.
- `X.at(-2)` delivers early, because `sequencePoint` re-reads the live maximum.

**Validated correction (experiment `fix1`).** Just before the final `projectEdge` fallback, for `take && back && source.capacityInput`, ask `inRange(input, MAX_ARRAY_LENGTH)`:
- `false`: continue with `input`.
- Pending: build both the projected crop and `takeSequence(input, count, back)` eagerly, and choose with `selectedSequence(combineOperands(...), sequenceExtent(projected), valueSignal(over), …)`.

Results with this change:
- All F1a witnesses were fixed, and oracle seeds 21, 361, 689, 1108 and 1344 disappeared.
- Overflow outcomes were unchanged.
- `array-excluded-point`, `array-sequence-lifetimes` and `array-pending-history` passed.
- Nine Array test files gave 563/564; the one failure was a subprocess `ETIMEDOUT` under load, and that fixture passes alone.

An earlier version of this experiment intercepted before the `excluded > 0` drop. It retained an excluded concat endpoint, the fixture's own control, so the placement matters. The experiment does **not** cover a wrapper nested under another join: `["A"].concat(T)`, held `splice!(2,k)`, `toReversed().concat(["Z"]).slice(-2)` still stalls (oracle seeds 515 and 873).

### F1b: front take on a pending selection with no `restrictChoice` (the `flat` copy)

```js
a = wrap(call(wrap([]), "concat", [T.promise]))
r.enter(a, [4], ctx, true, c => H.promise.then(() => r.assignPath(c, [], "x4", ctx)))
X = wrap(call(a, "flat", []))
early = r.export(wrap(call(X, "slice", [1, 3])), [], ctx)
```

**Schedule.** Resolve `T` with `["B","C","D","E","F","G","H"]` while `H` stays held.

- **Expected:** `["C","D"]`.
- **Divergence:** `early` is held and fresh delivers. This occurs in both streams.

**Mechanism.** At issuance the flat input is pending (`awaitSelection`, without `restrictChoice`), so `currentPartition` returns nothing and the crop folds into `projectEdge`'s whole-layout derivation. After `T`, the partition has a fixed head, but the early crop never follows it.

**Controls.** `X[1]` delivers `"C"` early. A fixed source with held splices (`flatFixedSplice`) answers. Oracle seeds 788, 158 and 686 belong to this family.

**Correction.** Give the pending flat sequence the same `restrictChoice` and `projectChoice` forwarding that `selectedSequence` provides. Alternatively, make the `projectEdge` fallback re-run `rangeSteps` when `awaitSelection` settles.

### F1c: an outer drop composed over an inner take that later re-selects (entries followed by `push!`)

```js
a = wrap(["A","B","C","D","E"]); call(a, "splice", [1, K.promise], M)
r.enter(a, [5], ctx, true, c => g5.promise.then(() => undefined))
r.enter(a, [6], ctx, true, c => g6.promise.then(() => r.assignPath(c, [], "w6", ctx)))
call(a, "push", ["P"], M)
early = r.export(wrap(call(a, "slice", [5, 6])), [], ctx)
```

**Schedule.** Resolve `g5` (no write), then `g6` (writes); `K` stays held.

- **Expected:** `[<hole>]`. The spliced width is at most 5, entry 5 did not write, entry 6 makes the width exactly 8.
- **Divergence:** `early` is held and fresh delivers `[_]`. This occurs in both streams.

**Mechanism.** The trace shows `early` was built as `drop(take(S,6),5)`. After the entries close, the inner take re-selects through `restrictChoice`, but the outer drop is not re-derived and waits on the full layout, which needs `K`. The fresh reader drops directly into the `padded`/`padding` range.

**Controls.**
- Without the trailing `push!`, the reader delivers on this revision. It stalled on `f9b1aa7` and `c35b001e`, so `5c340cc` repaired that form only.
- `a[5]` and `at(5)` deliver `undefined` early.
- `indexOf(undefined)` and `hasError` legitimately wait, because entry 4 or the count can still add a match or an Error.

Oracle seed 1174 reduces here. Seed 188 was not separately reduced.

### F1d: `at(-k)` commits to the exact length (`src/array-methods.js` `prepareAtIndex`, lines 141–157)

```js
a = wrap(["B","A"]); call(a, "splice", [-1, K.promise], M)
c = wrap(call(a, "concat", [P.promise]))
early = call(c, "at", [-1])
```

**Schedule.** Resolve `P` with `["P","Q"]` while `K` stays held.

- **Expected:** `"Q"`.
- **Divergence:** `early` is held and fresh gives `"Q"`. The same happens for `at(-2)` (`"P"`), in both streams.

**Mechanism.** At issuance, `-index <= sequence.minimum - prefixLength` is `1 <= 1-1`, which is false. The code therefore takes `resolveArrayInRange` → `resolveArrayLength`, which needs `K`. The fresh reader sees minimum 3 and takes `capturePoint`/`sequence.point`.

**Control.** Without the held splice, the reader delivers. This was found by `uo7` seed 6293.

**Correction.** When a sequence exists but its minimum does not yet cover the rank, wait on a width-threshold question at `prefixLength + rank` (`watchWidthIndex`). When it is answered, take the point route instead of the length route.

### Retention consequence (LOW–MED, same decision sites)

```js
child = r.lookupPath(new r.Chain({ n: 1 }, ctx), [], ctx)
a = ["A", child, "B"].concat(T)   // via the public calls above
```

Issue `a.at(-1)`, or any crop of `a.toReversed()`: `at(0)`, `[0]`, `at(-1)`, `slice(-1)`. Clear every holder, write through the original owner, and clear it too. While `T` is held, the excluded `child` stays reachable in both streams.

**Expected.** It is collectible, because no completion can select index 1 there.

**Controls.**
- `a.slice(-1)` on the same source releases the child.
- In producer-first order it is collected.
- A saved whole copy keeps `{n:1}` across the alias write in all 300 saved cases.

The at-point and reversed-crop fallbacks lease or derive the complete source. This was not fixed by `fix1`, because capacity is undecided while `T` is held.

---

## F2 (MED, pre-existing): an early `hasError` misses a structural Error behind a `fill` copy of a streaming `flat` copy

**Contract.** AGENTS §Operation Work Lifetimes: "`hasError` consumes any recoverable poison outcome as `true`, ready or pending, and stops without waiting for unrelated branches." The review strategy's first pattern also applies: Boolean Error certainty can precede the exact cause.

```js
a = new r.Chain(["A"], ctx, r.CHAIN_MODE.Unordered)
call(a, "splice", [S.promise, 2, Pay.promise], M)
c1 = wrap(call(a, "flat", [1]))                                   // Unordered
c2 = new r.Chain(call(c1, "fill", ["X", 1]), ctx, anyMode)
early = r.hasError(c2, [], ctx)
```

**Schedule.** Reject `S`; `Pay` stays held.

- **Expected:** `true`. The failed start makes `"A"`'s survival uncertain, which gives a structural Error at slot 0. `flat` keeps it, and `fill(…,1)` keeps slot 0.
- **Divergence:** `early` is held, while a fresh `hasError(c2)` returns `true`. `early` completes only when `Pay` settles.

**Second trigger.** Pass the `fill` start as a pending `F` and issue the query after `S` fails. Resolving `F` to 1 still leaves it held.

**Scope.** All three receiving modes for `c2`.

**Controls.** Without `flat`, or without the `fill` copy, the early query returns `true`. This was found by `uo7` seed 6247.

**Mechanism (partially traced).** The early query's membership walk subscribes before the start fails. The flat contribution then exposes its structural slot without a width change or a settled selection, so `follow`/`awaitSelection` never fires.

**Correction direction.** Subscribe the Error-certainty observation to the flat contribution's partial publication. The same re-selection as F1b would also serve.

---

## F3 (HIGH, pre-existing): fatal stack overflow, and quadratic settlement below it, when held splice counts interleave with open entries

**Contract.** AGENTS §Work Bounds: "Process history-sized ascent, activation, completion, and release with loops or synchronous worklists". §Errors: a runtime defect escaping a valid operation is fatal.

```js
a = new r.Chain(["A","B","C","D"], ctx, mode)
for (let i = 0; i < N; i++) {
    call(a, "splice", [1, p[i].promise, "s" + i], M)
    r.enter(a, [6], ctx, true, c => g[i].promise.then(() => {}))
}
// resolve every p[i] to 1 and every g[i] (batch, newest-first or oldest-first), then r.export(a, [], ctx)
```

**Expected.** `["A", "s{N-1}", "C", "D"]`.

**Actual, both streams, every settlement order:** `FatalError` (`RangeError: Maximum call stack size exceeded`) from about N = 900 (about 800 on `c35b001e`). The frames are:

- `LinkedWidth.root` (`array-width.js:416`)
- the recursive `get minimum` / `get maximum` getters (`:435–440`)
- `notifyReader` (`:527`) and `LinkedWidth.narrow` (`:506–510`)
- `array-length.js` refine/refresh (`:43, 140, 150, 183, 196`)

**Controls.**
- Complete survives 3,000.
- Held counts alone, entries alone, and ready counts with entries all survive 4,000.
- An entry inside the Array (index 2) also fails.

**Below the threshold.** Settlement takes 302k, 911k and 3.04M instrumented visits at N = 64, 128 and 256 (ratio 3.0 → 3.3, zero readers). Wall time is 4.9 s at 500 and 13.3 s at 1,000 (Unordered, newest-first). Complete stays linear.

**Correction.** Each open entry's length state chains a width over the preceding pending splice. Evaluate `root`, `minimum` and `maximum` along that chain iteratively, or path-compressed. Drain refinements through the existing worklist rather than recursion. Share one threshold subscription per chain instead of re-notifying every entry's length state.

---

## F4 (MED–HIGH, pre-existing): an early `hasError` on a concat chain is Θ(N²) in both streams

**Contract.** AGENTS §Work Bounds: no repeated traversal of an avoidable N-by-N history; bound work to consumed paths, inputs and output.

```js
let b = wrap(["A"])
for (let i = 0; i < N; i++) b = wrap(call(b, "concat", [p[i].promise, ["y" + i]]))
h = r.hasError(b, [], ctx)
// resolve every p[i] to ["x"]
```

**Expected.** `false`, with work linear in N.

**Actual (Unordered, batch, uninstrumented):** 6.9 s, 53.5 s and 209 s at N = 1,000, 2,000 and 4,000. Oldest-first settlement gives 10.2, 43.8 and 189 s. Sequential matches. Complete takes 0.17, 0.49 and 0.82 s. The instrumented ratio is about 4.0 per doubling (2.1M visits at 256, 32.8M at 1,024).

**Controls.**
- With zero readers, and for `getErrors`, `join`, `isPoisoned` and `export`, work is linear.
- An early Unordered cursor drained to the end is also superlinear: 1.3, 7.7 and 24 s.

**Mechanism.** `ArrayRegion.observeMembership` (`array-region.js:234–342`) registers a width `follow` at every join. The whole-coverage test `end - left.maximum >= right.maximum` never holds, for two reasons:
- Each open operand's maximum saturates at `2**53-1`.
- The capacity wrapper clips `end` to `MAX_ARRAY_LENGTH`.

It also registers an obstruction `follow` on each nested capacity projection, because every concat result is its own projection. Each delivery narrows every enclosing width and wakes every level: `resume` calls are 10,102, 40,202 and 160,402 at N = 100, 200 and 400.

**Experiment (`fix2`).** Two changes:
- Treat `end >= part.maximum` as whole coverage, and keep a range to the end whole through the capacity wrapper.
- Replace the capacity obstruction `follow` with one `watchWidthIndex(…, MAX_ARRAY_LENGTH)` question.

This cut 209 s to 66 s at N = 4,000 but stayed quadratic: per-level width notifications still dominate (`notifyReader` about N²/3).

**Correction direction.** Register only at the undecided frontier, in the way `sequencePoint` walks determined joins and resumes at the undecided one. Express capacity and coverage as threshold questions.

---

## Observations needing a policy decision

1. **Complete-mode crops retain excluded data while pending.** Every Complete crop in `own1` kept the excluded child until the tail settled. No completion can return it. Recorded Complete retention rules cover results that *can* still deliver a child.
2. **An open mutable entry retains the whole entered Array.** With an entry open on `a[6]` and all holders cleared, the child at index 1 stayed reachable in both streams, even after an immediate `a.at(0)` delivered. The entry body can reach only `a[6]`. It is unclear whether entry publication must keep the unobservable successor.
3. **Optional progress gaps.** Points at closed indexed entries wait while the concat tail is held, although every completion agrees (for example, entry 4 written while the tail is open). Other cases:
   - `[].concat(T)` plus a held `splice!(5,k)`, then `flat().slice(1,3)` after `T`
   - `toReversed().concat(["Z"]).slice(-2)` with `T = []` and an open entry

   Both early and fresh readers wait in these cases, and no documented rule requires delivery. They are listed for the designers, not as findings.

---

## Coverage

| Area | Fresh probes and settings | Result |
|---|---|---|
| Indexed captures and padding | `idx.mjs`: 1,500 programs, seeds 200–1699, three shards. Sources: concat with an open tail (ready, sync, native, ordered), a moving suffix `concat(T,["R"])`, fixed sparse, and a held splice. 1–3 entries at 1–8, with none, write, `undefined` or delete. Pre-edits: reverse, length 3 or 6, push. 13 capture operations plus an optional second operation. 23 readers plus a cursor. Early-alone and fresh-alone per checkpoint against a native replay of every remaining completion. `px1.mjs`: Proxy-backed empty and non-empty storage, four views, two windowed cursors. Supplied witnesses rerun (`array-length` and `array-range-preparation`, 208 passing). | 448k checks: 0 premature, 0 wrong final, 15 stalls, all F1. Zero traps on an empty physical window; each index delivered once by both cursors. **Calibration:** the stall test caught seed 21, confirmed independently and removed by `fix1`. The supplied `f9b1aa7` defect is invisible to it (both readers waited there); the unanimous-wait counts show this revision's improvement (`lk1` 6→0, `lk3` 33→25, `lk4` 12→10). |
| Failure across boundaries | `p2b.mjs`: 57 replays. An entry-issued `sort!` (none, success or failure), a managed method mutating the parent scope through a pending direct Promise, and a pending computed key at a strict ancestor. Ready, sync, native and ordered delivery; three modes. Checks while held, old snapshot, disjoint and in-scope writes, repair, read-after-repair, and a failed lookup into a fresh Chain followed by its own repair. Prior `p2-whole` (192) and `p1-repair` rerun. | Clean |
| Ownership and work | `own1.mjs`: 600 cases (three modes × five views × five crops × saved × finishing order × entry write) plus no-entry and direct-view variants. `wc.mjs`: an instrumented counter over every Array/placement function. Six shapes × three modes × three orders × 0/1/many readers × N = 64, 128, 256, with phases measured separately. Positive control: the known `c35b001e` F2 issuance quadratic (ratios 2.9–3.2 there, 2.0 here). Uninstrumented wall times in `hasdepth.mjs` and `esplice*.mjs`. | F1 retention, F3, F4, O1, O2 |
| Remaining routes | `uo7` (300 programs, seeds 6001–6300, multi-Chain, all nine producer/receiver mode pairs, every method family) and `uo8` (300, seeds 5001–5300, aliases and cycles). `nested` STRICT (191). Reruns: `p1-handoff` (336), `p4-open`, `p5-unordered`, `p6-native`, `p8-poison`, `p9-external`, `p13-super`. `mk1.mjs`: 12 programs of missing-output markers with directional searches and cursors. `cap1.mjs`: 18 overflow cases. `intr1.mjs`: 6 shared intrinsic Error cases. | `uo7`: 2 seeds, leading to F1d and F2. `uo8`'s native diffs are the known invalid cyclic-mutation model. Rerun diffs are stale harness expectations: `flat` depth irrelevant per spec §Failed depth, the p6 splice expectation, and quoting. Everything else clean. |

**Gaps.**
- Compiler integration is excluded.
- Full ordinary and instrumented suites, and the scaled campaigns, were not run; they belong to the release owner.
- The `fix1` evidence is from nine Array test files and three fixtures, not the full suite.
- F2's mechanism is only partially traced, and seed 188 was not reduced.
- The F3 and F4 corrections are not validated.
- O1 and O2 need a policy decision.
