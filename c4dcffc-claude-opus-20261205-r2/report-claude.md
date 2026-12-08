# Array full sweep, round 2 — Claude Opus 5.5, 2026-12-05

**Verdict: finding pass. Coverage incomplete.** Three new kernel defects that round 1 missed, each with a public witness, opposite controls and a bisected origin:

- **H**: a fatal failure of the whole execution from a valid program.
- **G**: a permanent stall (wrong progress).
- **A**: quadratic issuance work.

H has a scratch repair validated against the Array tests and a gx range.

Of the round-1 kernel findings, F2 and F4 are fixed. F3, F5 and F6 persist unchanged. One review-machinery count from round 1 was wrong: there are 10 stale safeguards, not 2. Remaining gaps are listed under [Coverage](#coverage).

| Item | Value |
| --- | --- |
| Snapshot | `c4dcffc` (stash of the live working tree on `912589b`, including the untracked prompt; private checkout commit `e75de38`). Compare with `git diff 912589b HEAD` in `src-clone/`. |
| Runtime | Node 24.14.1, Windows 11 |
| Audit folder | `C:\Users\Gele\AppData\Local\Temp\cascada-array-audits\c4dcffc-claude-opus-20261205-r2\`, containing: `src-clone/` (the checkout), `witness/`, `probes/`, `receipts/`, `exp/` (scratch repair experiments), `notes/` (the prediction written before the first run) |
| Baseline | `npx mocha --reporter dot --timeout 12000 "test/array-*.test.js"` on the snapshot: 1,936 passing, 0 failing (`receipts/mocha-array.txt`) |

Witnesses select the checkout with the `SRC` environment variable (default: the snapshot). Each exits non-zero while its defect is present:

```sh
cd C:/Users/Gele/AppData/Local/Temp/cascada-array-audits/c4dcffc-claude-opus-20261205-r2
node witness/fG-beforeExit.mjs Sequential          # exit 3 = stalled with an empty event loop (also: Unordered)
node witness/fG-reverse-indexof-stall.mjs          # variants and opposites, all three modes
node probes/g2-witness.mjs                         # 1,056-run schedule matrix
node witness/fA-atlast.mjs [100,200,400]           # exit 1 = superlinear rear-point issuance
node witness/fH-includes-fatal.mjs                 # exit 1 = the execution became fatal
SRC=<other checkout> node witness/fG-beforeExit.mjs Sequential
```

## Findings

New findings come first, ordered by impact. Then the persisting round-1 items, then review machinery.

### H (new) — A bounded `includes` over an Unordered `toSpliced` with a held start and payload fails the whole execution

- **Impact.** The whole execution fails, which is the most severe outcome. An internal `TypeError` ("Cannot read properties of undefined (reading '0')") escapes a valid program. `fatalError` is set, the search rejects with it, and every other pending result of the execution is rejected too. In gx seed 41063 that is a point read, the `push!` result, `indexOf`, export and `hasError`. Seed 57008 hits it through an observational `splice` with three held controls, followed by an `isPoisoned` read and a later `includes`.
- **Governing rule.** AGENTS.md Errors: "Recoverable failure of a requested operation produces poison; internal defects are fatal." A rejected start is ordinary poison. The all-ready reference returns `false` for `includes("k", 4)` and keeps the execution live.
- **Program** (Unordered):

  ```js
  c = Chain(Chain(["a","b","a","b"]).toSpliced(S, 3, P, "x"))   // S, P held
  c.includes("k", 4)
  P <- "q";  S rejects E          // P must settle before S rejects
  ```

- **Expected vs actual.** At the checkpoint after S rejects, the expected result is `false` with the execution live. Actual: the search rejects with the `TypeError`, and `fatalError` is set. This happens for all four delivery-kind pairs (native or OrderedThenable for each control) (`receipts/fH-snapshot.txt`).
- **Opposites, one change each.** Each gives its reference value without a fatal:
  - S rejects before P settles;
  - a ready payload;
  - S resolves to 0;
  - `includes` without `fromIndex`;
  - `indexOf("k", 4)`, `lastIndexOf("k", 4)`, or `includes("k", 1)`;
  - Sequential or Complete mode.
- **Where.** The stack is `InsertionThreshold.edge` ← `answer` ← `test` ([array-insertion-ranks.js:268-293](src-clone/src/array-insertion-ranks.js#L268-L293)) ← `InsertionRanks.eligible` ([array-insertion-ranks.js:171-178](src-clone/src/array-insertion-ranks.js#L171-L178)) ← the occurrence's `eligible` ([array-occurrences.js:89](src-clone/src/array-occurrences.js#L89)) ← the search candidate ([array-search.js:205](src-clone/src/array-search.js#L205), [279](src-clone/src/array-search.js#L279)).
  - `eligible` caches one `InsertionThreshold` on the enumerator's shared `use` object (`searchUse`, [array-occurrences.js:57](src-clone/src/array-occurrences.js#L57)).
  - It registers `threshold.close()` with whichever `work` created it.
  - Since `62da2cd`, the search passes each candidate's short-lived owner (`withSearchOwner`) as that `work`.
  - When the first candidate is decided, its owner closes the shared threshold. `close()` clears `records` and `states`, but `use.threshold` still points at it.
  - The next candidate calls `test` on the closed threshold. `move` and `update` guard against a closed threshold; `test`/`answer`/`edge` do not, so the dereference throws.
- **Responsible decision.** The search-wide threshold is shared across candidates but owned by the first candidate.
- **Smallest repair (validated in scratch, `exp/e19`).** On close, clear `use.threshold` when it still refers to the closed threshold, so a later caller builds one under its own work. Results:
  - the witness passes, and seeds 41063 and 57008 are clean;
  - gx 40,001–44,000 is clean;
  - Array tests: 1,936 passing (`receipts/e19-mocha-array.txt`);
  - `array-review-work.mjs` counts are identical to the snapshot's (`receipts/e19-review-work.txt`);
  - in a 50–200-insertion search scenario, thresholds built and records walked are unchanged (one threshold, N+1 records).

  An alternative with the same effect is to give the threshold the enumerator's lifetime (close it from `InsertionOccurrences.close()`). That keeps one threshold per search even when many candidates are decided early.
- **Origin.** Introduced by `62da2cd` ("Release Array search comparisons and placement readers at their last use"). It is the fixing commit for ledger rows `search-excluded-candidate-keeps-identity-query` and `completed-search-retains-pending-placement-readers`.
  - Recurrence calls: fatal on the fixing commit `62da2cd` and on the snapshot; clean on its parent `733c70b`.
  - The branch merged at `3f9dae8` (`8bb26ce`, `c803153`) is clean. Every tested revision after the merge is fatal: `3f9dae8`, `3b568c5`, `d7c72e2`, `146172c`, `06cafdd`, `912589b`.
  - Round 1's snapshot had it too.
  - Receipt: `receipts/fH-bisect.txt`.
- **Attribution.** Original discovery from gx seeds 41063 and 57008, in the 33,001–63,000 extension. Reduced with the fatal-predicate reducer `probes/gxf.mjs`. Not in FINDINGS.md.

### G (new) — An early front reader of a reversed view strands that view's export, `hasError` and `getErrors` forever

- **Impact.** Missed progress, permanently. After every control settles, the event loop drains with these results still pending and no fatal error. The early reader itself answers. A fresh export issued later gives the correct value `[c,c,b,a]`. Every consumer that captured the view before settlement waits forever. Here that means an export and both Error queries, and in a script it would be the script result.
- **Governing rule.**
  - AGENTS.md Core Contracts: non-blocking issuance does "not justify … withholding results whose required dependencies are complete".
  - Operation Work Lifetimes: `hasError` "stops without waiting for unrelated branches".
  - Sequential equivalence. In the all-ready program, the export follows the reader and answers.
- **Program** (Sequential or Unordered):

  ```js
  b = Chain(Chain(["a","b","c","d"]).toSpliced(-1, P, "b"))   // P held: any count
  b.copyWithin!(-1, 2)                                         // ready arguments
  c = Chain(b.toReversed())                                    // or: b.reverse!() and read b
  c.indexOf("x")                                               // or: c.at(0); issued before settlement
  export(c); hasError(c); getErrors(c)
  P <- 1
  ```

- **Schedule.** P is a native Promise or an OrderedThenable, settled once after issuance. In the matrix variant the copy start `C1` is also held. The stall then needs `C1` to settle before P.
- **Expected vs actual.** The first divergent checkpoint is the drained event loop after P settles.
  - Expected: export `[c,c,b,a]`, `hasError` false, `getErrors` null.
  - Actual: all three pending, `fatalError` none, exit 3 (`receipts/fG-beforeExit.txt`).
  - Schedule matrix (`receipts/g2-witness.txt`): 192 of 1,056 runs stall.
    - With a ready copy start: 64 of 64 stall, in every delivery-kind and order combination.
    - With a held copy start: the stalls are exactly the schedules where the start settles before the count.
- **Opposites, one change each.** Each of these settles in Sequential and Unordered (`receipts/fG-variants-snapshot.txt`, `receipts/g2-witness.txt`):
  - no early reader;
  - an `includes` or `lastIndexOf` reader instead of `indexOf`;
  - no `copyWithin!`;
  - no reversal, or `slice()` instead of `toReversed`;
  - a ready count;
  - a held receiver or an open `concat` instead of the held `toSpliced` count;
  - `fill!("z",-1)` instead of `copyWithin!`;
  - Complete mode.
- **Reach.** A family scan crossed 8 pending producers, 7 mutations, 7 derived views, 10 early observers and 3 modes: 11,760 combinations (`probes/g3-family.mjs`, `receipts/g3-family.txt`).
  - 12 stall, and every one is this route: held `toSpliced(-1,P,…)` count, `copyWithin!(-1,2)`, `toReversed` or `reverse!`, and a front reader (`indexOf` or `at(0)`), in Sequential or Unordered.
  - No value differences were found.
  - The generated program that found it is gx seed 10510. It has the same ingredients plus unrelated steps.
- **Where.** I instrumented scratch copies, in `exp/e8` (pending waits) and `exp/e9`/`exp/e14` (selection states).
  - The stranded wait is the export's region walk. `observeWindow` calls `observeSequenceLayout` ([array-sequence-layout.js:350](src-clone/src/array-sequence-layout.js#L350)), which waits on the forward signal of a `SelectedLayout`.
  - Crops of a pending selection share the selection's `choice` and receipt. `output.restrictChoice` creates them as `selectedSequence(output.operands, …, choice, …)` ([array-sequence.js:1479-1489](src-clone/src/array-sequence.js#L1479-L1489)).
  - A `SelectedLayout` resolves its forward signal only from `activate()` ([array-sequence-layout.js:170](src-clone/src/array-sequence-layout.js#L170)), and activation is driven by read and publication uses.
  - When the enclosing selection's choice settles, its `current()` first builds the nested, already-decided selections. `build()` sets `child` and clears `choice` but does not resolve.
  - It then calls `select(child.operands)` ([array-sequence-layout.js:168](src-clone/src/array-sequence-layout.js#L168)), which releases the previous operands ([line 24](src-clone/src/array-sequence-layout.js#L24)).
  - That drops the nested selections' read uses to zero, so they are suspended and their watchers removed ([line 189](src-clone/src/array-sequence-layout.js#L189)).
  - The new child's layout still waits on their forward signals, and nothing reactivates them.
  - In the held-start schedule, some nested selections are suspended while their choice is still pending, so they also miss its later decision.
- **Responsible decision.** A selection's forward signal is a data-free structural receipt that other layouts await, yet it settles only while some operand tree retains the selection.
  - An enclosing selection can swap its operands to a child whose layout depends on a nested selection outside those operands.
  - The swap therefore strands the nested receipt.
  - 920021a exposed this. It made projected-count lengths lazy ([array-width.js:638-662](src-clone/src/array-width.js#L638-L662)) and made `useExtent`'s `length` a getter ([array-sequence.js:436-441](src-clone/src/array-sequence.js#L436-L441)). That changed when crops of the pending choice are created and selected.
- **Smallest repair (direction).** Make whatever awaits a `SelectedLayout`'s forward signal also drive that selection. Either:
  - `observeSequenceLayout` (and other signal waiters) hold the selection that owns the awaited signal, not only `sequence.operands`; or
  - `build()` keeps every selection reachable from the child's layout source retained until that source settles.

  Scratch evidence:
  - Restoring eager length evaluation clears the whole matrix and seed 10510, via either `exp/e5` (projected count) or `exp/e6` (`useExtent`). However, it fails repository work tests: "releases discarded capped-width readers…" retains 34 readers instead of 0, and e6 also fails the pending-history fixture (`receipts/e5-worktests.txt`, `receipts/e6-worktests.txt`). So the laziness is load-bearing, and reverting it is not the repair.
  - Resolving built-but-unresolved selections at suspension (`exp/e13`) fixes the ready-start route (64 → 0) but leaves the held-start route: 128 stalls remain.
  - Keeping pending-choice watchers as well (`exp/e15`) still leaves 128 stalls.
  - So a local patch to `suspend()` does not cover all routes.
- **Origin.** Introduced by `920021a` ("Preserve Array diagnostics, progress and bounded work across unresolved edits"); its parent `b41e0b3` is clean.
  - Bisect: clean at `ca43a5f`, `4a13fd5`, `fd4233a`, `b82cdf4`, `3d78176`, `b41e0b3`. Stalls at `920021a`, `010fa56`, `1738640`, `8e5526a`, and every later tested revision through `912589b` and the snapshot.
  - File-level reverts on `920021a`: reverting only `src/array-sequence.js` or only `src/array-width.js` removes the stall. Reverting any one of the other 18 changed source files does not.
  - Round 1's snapshot already had this defect, and the same gx file flags seed 10510 on round 1's source today.
  - Round 1's 2,001–32,000 campaign does not flag it. That campaign started on an earlier gx revision (the file was edited at 09:08, during the run), so its seeds are not comparable. Round 1 ran the final gx only on seeds 1–3,000.
- **Attribution.** Original discovery from gx seed 10510 in this round's 30,000-seed campaign. Reduced with the step-deleting reducer `probes/gxr.mjs`. Not in FINDINGS.md: 920021a appears there only as the fixing commit of other rows.

### A (new) — A rear point read after each `push!` behind an open concat walks the whole append history on every issuance

- **Impact.** Excessive work: quadratic in history, at issuance, in Sequential and Unordered. Values are correct.
  - Timing at N = 400: `at(-1)` issuance takes 2.4–3.0 s on the snapshot, against 50–70 ms at `5c340cc`.
  - For N = 100 → 400, read time grows 11.9× (`at(-1)`) and 18× (`at(-2)`) in Unordered. The deliberately quadratic positive control grew 13.4× in the same run.
  - Deterministic count (`receipts/fA-layer-steps.txt`): each read makes one `omitClippedEdge` call, and the total layer steps are 10,300 / 40,600 / 161,200 at N = 100 / 200 / 400.
  - Zero steps for `at(0)`, for no reader, and in Complete mode.
  - Sibling readers (`receipts/fA-siblings-steps.txt`): `slice(-1)` walks exactly as many steps as `at(-1)`, and `at(-2)` twice as many. `with(-1,…)` and `toSpliced(-1,1)` stay linear at 5 steps per read. `lastIndexOf` and `length` take none.
- **Governing rule.** AGENTS.md Work Bounds: "N unfinished selections … must not retain or repeatedly traverse an avoidable N-by-N history."
- **Program** (Unordered or Sequential):

  ```js
  a = Chain(Chain(["a"]).concat(P))        // P held
  repeat N: a.push!("p"+i); a.at(-1)       // each read must answer "p"+i
  P <- ["k"]
  ```

- **Expected vs actual.** The checkpoint is issuance cost. The reads correctly wait for P, because an unbounded prefix prevents proving the item is below the Array limit. Waiting must cost O(1) per read; here it costs O(i).
- **Opposites, one change each.** No reader, `at(0)`, a closed concat and Complete mode each stay linear: about 4× over a 4× size range (`receipts/fA-snapshot.txt`).
- **Where.** The call stack is in `exp/e16-trace.mjs`:
  - `at` → `captureSequencePoint` ([array-methods.js:165](src-clone/src/array-methods.js#L165)) → the capacity layer's rear `capturePoint` ([array-sequence.js:1734-1741](src-clone/src/array-sequence.js#L1734-L1741)).
  - Its input is the capped concat. It reports an empty `tail` although its right operand is a fixed one-element node (`exp/e18`), because the saturating cap could in principle cut that rear.
  - So the capacity layer falls back to `takeSequence(input, index + 1, true)`. That take drops `minimum − count` elements from the front ([array-sequence.js:913](src-clone/src/array-sequence.js#L913)).
  - The front drop runs `omitClippedEdge` ([array-sequence.js:925](src-clone/src/array-sequence.js#L925), [958](src-clone/src/array-sequence.js#L958)), which descends through every earlier capacity, mapped and join layer.
  - This is the same function as F5, reached by a different route. F5's reversal-specific repair direction would not cover it.
- **Responsible decision.** A rear point of a capped join is answered by a front drop over the whole join, rather than from its right operand plus the cap condition.
- **Smallest repair (direction, not validated).** Give the capped concat a rear `capturePoint` that captures the right operand's point and makes it conditional on the joint width staying below the cap. `capturedCapacityPoint` already does this one level up. Or let a back take of `count ≤ right.minimum` take from the right operand.
  - A scratch attempt that used the capacity input's known tail (`exp/e17`) had no effect, because that tail is empty. The fix has to be in the join's own rear capture.
- **Origin.** Introduced by `9242834` ("Fix partial Array reads and sort failures, release excluded data, and bound history work").
  - At N = 400, `at(-1)` issuance takes 1.7 s (Unordered) / 2.0 s (Sequential) at `9242834`, against 70 / 50 ms at its parent `5c340cc` (`receipts/fA-9242834.txt`, `receipts/fA-5c340cc.txt`).
  - Bisect: clean at `d6e668c`, `c35b001`, `e82c6da`, `43d3365`, `5c340cc`. Bad at `9242834`, `939afc2`, `3f8f77a`, `d1e26c7`, `ca43a5f`, `8e5526a`, `733c70b`, `d7c72e2`, `146172c`, `06cafdd` and the snapshot.
- **Attribution.** Original discovery from the round-2 work scan (`probes/wk2.mjs`, pattern "at(-1) interleaved with push! behind open concat").
  - Not in FINDINGS.md. Its `9242834` rows are the point rewalk through `pointSelection.read` and the slice chain, both fixed at `5e911f9`.
  - `interval-crop-stale-partition` concerns a copied rear crop, not a capped join.

### Persisting round-1 kernel findings (unchanged)

Each was rerun on the snapshot with its round-1 witness. Round-1 report: `..\6621710-claude-opus-20261205\report-claude.md`.

- **F3 — A point reader issued first keeps a later `hasError` pending.** Witness exit 1 (`receipts/r1-f3-haserror-after-point-reader.txt`). Both generated reaches recur: px seeds 60 and 1083 fail again on the snapshot (`receipts/px-native-1-1500.txt`, `receipts/px-ordered-1-1500.txt`). Responsible decision and repair experiment as in round 1.
- **F5 — `reverse!` issuance is quadratic behind an open concat.** 625 / 2,454 / 13,015 ms at N = 200 / 400 / 800 in Unordered (20.8× over a 4× size range; positive control 16.4×). Opposites are flat (`receipts/w-f5.txt`).
- **F6 — `copyWithin` settlement is super-quadratic; the depth-5000 check runs out of heap.**
  - 1,688 / 6,750 / 30,172 ms at N = 250 / 500 / 1000 (`receipts/w-f6.txt`).
  - The repository command `node --expose-gc --unhandled-rejections=strict test/fixtures/array-history-depth.mjs 5000` still exits 134 (V8 out of memory) after `tail`, `copies` and `fill` pass, even with `--max-old-space-size=4096` (`receipts/fix-depth5000.txt`).

F2 (windowed `copyWithin` data loss) and F4 (`includes` over two reversals) are fixed. Their round-1 witnesses exit 0 on the snapshot (`receipts/r1-f2-copywithin-window.txt`, `receipts/r1-f4-includes-double-reversal.txt`).

### Review machinery

- **R1 (corrected) — Ten stale safeguards, not two.** I applied `test/safeguards/run.mjs`'s own `staleEdit` rule to all 344 registry entries without running faults (`probes/stale-check.mjs`). On the snapshot, 10 entries no longer match their source text (`receipts/stale-check-snapshot.txt`):

  - `array-capture-follows-masked-spans`
  - `array-copy-observes-surviving-markers`
  - `placement-delivery-releases-version`
  - `array-concat-releases-prepared-parts`
  - `sort-releases-impossible-comparator`
  - `logical-conversion-releases-array`
  - `flat-preserves-large-depth-residue`
  - `flat-counts-expansion-capacity`
  - `pending-cycle-comparison`
  - `second-parent-forces-copy`

  The runner treats `stale` as blocking. Round 1's snapshot gives the same 10, so my round-1 report under-counted. `receipts/stale-check-snapshot.txt` lists each entry's source file, and `receipts/stale-safeguards-history.txt` gives the commit that removed each anchor (`5e911f9`, `ca43a5f`, `62da2cd`, `ba809dd`, `51f2979`, `733c70b`, `9dc76ca`, `b41e0b3`).

  The snapshot updated one registry entry (the splice `isKnownFailure` anchor) but none of these ten.
- **R2 (persists) — The retrospective's depth-5000 claim predates F6.** [array-iteration-retrospective.md:582](src-clone/docs/array-iteration-retrospective.md#L582) still cites a 5,000-edit pass recorded at `9242834`. The check fails at the snapshot.

### Withdrawn or not defects

- **`join` of a Symbol or a healthy native Error gives `ScalarConversionFailed`, where native gives a string or throws.** This is documented. Controlled conversion never invokes coercion hooks on exported objects ([data-limitations.md](src-clone/docs/data-limitations.md), "Controlled numeric and string arguments use Cascada's logical conversion…"). All 21 `j1` differences are of this kind. There are no ready-versus-delayed differences (`receipts/j1-join.txt`).
- **Host-protection probe reporting every host as mutated.** This was a probe error: it passed raw host Arrays as Chain literals instead of going through `r.import`. After the fix: 2,400 runs, 0 problems.
- **Earlier false positives in the `s1`, `ex` and `ox` harnesses.** Causes: speculative-call checks under sync delivery, mutation through a read-only entry (fatal by design), fabricated markers, and a fire-and-register assignment result. All were harness issues, corrected before the counted runs.

## Coverage

Families: `push`, `unshift`, `pop`, `shift`, `splice`/`toSpliced`, `slice`, `concat`, `with`, `flat`, `reverse`/`toReversed`, `sort`/`toSorted`, `fill`, `copyWithin`, `at`, `indexOf`/`lastIndexOf`/`includes`, `join`/`toString`, `length`, `iterate` cursors, `enter` (mutable, read-only, push-only), `appendMissingOutput`, `hasError`/`getErrors`, export, `assignPath`/`deletePath`/`repairPath`/`poisonPath`, `capturePath`. Modes: Complete, Sequential, Unordered. Delivery: ready, sync, native Promise, OrderedThenable.

| Area | Probe (round 2 unless marked) | Runs | Result |
| --- | --- | --- | --- |
| Generated programs, all families × 3 modes × 4 deliveries; final, premature-publication and stall checks | `gx` seeds 1–63,000 | 63,000 | **G** (seed 10510); **H** (seeds 41063, 57008) |
| Interleaved iteration cursors | `ix` seeds 1–6,000 | 6,000 | clean |
| Early-versus-fresh observation differential, native and ordered | `px` seeds 1–4,000 (native), 1–1,500 (ordered) | 4,215 programs, 21,704 fresh checks | F3 reaches only (seeds 60, 1083) |
| Entry plus live cursors | `ex` seeds 1–3,600 | 3,600 | clean |
| Open-append entries, stable labels | `ox` seeds 1–1,500 | 1,500 | clean |
| Sort/toSorted differential (comparators, failures, handoff) | `s1`, `p2` | 1,692 | clean |
| Array-valued and pending numeric controls | `c1` (+ native mapping check) | 20,160 | clean |
| Flat cycles, depth and nesting | `f7` | 576 | clean |
| Join/toString | `j1` | 540 | clean (documented native differences only) |
| Capacity near 2³²−1 with held controls | `k1` | 672 | clean |
| Imported host data never modified (frozen, sealed, sparse, Proxy, read-only index) | `h1` | 2,400 | clean |
| `appendMissingOutput` | `am` | 162 | clean |
| Stall family around G | `g2`, `g3` | 1,056 + 11,760 | G only |
| History work, three sizes, positive control | `wk2` (22 patterns, Unordered), `a1`, `fA`, layer-step counts | — | **A**; F5, F6 persist |
| Repository Array tests | mocha `test/array-*.test.js` | 1,936 | pass |
| Repository fixtures | `array-history-depth.mjs 5000`; `array-region-memory.mjs 450 --report`; `array-sequence-lifetimes.mjs`; `array-cursor-release.mjs`; `array-pending-history.mjs` (± `--check-lookup-bound`); `array-review-work.mjs`; `array-membership-history.mjs` | — | depth: OOM (F6); all others pass |
| Safeguard registry | `staleEdit` rule over 344 entries | — | 10 stale (R1) |
| First experiment (P2: result handed to another Chain, alias write, ordered host effect, sort) | `p2-sort-handoff` | 3 modes × outcomes | matches the prediction in `notes/` |

**Gaps.**

- `wk2` ran all 22 patterns only in Unordered. Sequential and Complete were measured only for the A and F5 routes.
- Finding A's siblings were measured only by `omitClippedEdge` step counts, not wall time. Cursor `return` was not measured.
- The retention of the stranded G waiters was not measured, nor that of round-1 stalled readers.
- The safeguard runner itself was not run; only its stale rule was applied.
- No scaled run of the repository generated models.
- External-authority routes were covered only through host protection and entries.

## Commands and seeds

All commands run in `probes/`. The kernel comes from `SRC` (default `../src-clone`).

```sh
node gx.mjs 1 3000;  node gx.mjs 3001 30000;  node gx.mjs 33001 30000
node gxr.mjs 10510                         # step-deleting reducer for a stalled seed
node gxf.mjs 41063                         # step-deleting reducer for a fatal seed; gxf1.mjs prints fatal stacks only
node h2-fatal.mjs; node g2-witness.mjs
node ix.mjs 1 1500;  node ix.mjs 1501 4500
node px.mjs 1 1500 native;  node px.mjs 1501 2500 native;  node px.mjs 1 1500 ordered
node ex.mjs 1 600;  node ex.mjs 601 3000;  node ox.mjs 1 1500
node s1-sort-diff.mjs; node c1-numeric-controls.mjs; node f7-flat.mjs; node j1-join.mjs
node k1-capacity.mjs; node h1-host-protection.mjs; node am.mjs
node g2-witness.mjs; node g3-family.mjs
node wk2.mjs all Unordered;  node a1-atlast.mjs 100,200,400
node stale-check.mjs <checkout>
```

Generated probes take `<firstSeed> <count>` (px adds the held kind). Receipts are named after the probe and seed range. Repository fixtures were run from `src-clone/` with `--expose-gc`; the depth check also used `--max-old-space-size=4096` and `--unhandled-rejections=strict`.

Bisect checkouts are `src/` + `test/ordered-thenable.js` archives under `..\6621710-claude-opus-20261205\bis\<sha>`.

## Reconciliation

- **FINDINGS.md.**
  - H, G and A are absent from the ledger.
  - H is a regression from the fix of `search-excluded-candidate-keeps-identity-query` / `completed-search-retains-pending-placement-readers` (`62da2cd`). That fix moved candidate work to per-candidate owners, and the cursor-shared threshold moved with it.
  - G's introducing commit, `920021a`, appears only as the fix commit of `nested-push-only-entry-reuses-spent-budget`, `flat-saturation-discards-width-cause` and related rows.
  - A's introducing commit, `9242834`, appears for rows fixed at `5e911f9`, none of which is a capped-join rear point.
  - G and A are not recurrences of fixed rows. All three were introduced by commits whose stated purpose was progress or bounded work. A stall and a quadratic route therefore slipped past the checks those commits added.
- **`docs/array-testing-and-review.md`.**
  - The snapshot changes only the prompt pointer and the release wording ("two complete independent clean passes on the same unchanged revision").
  - This pass is not clean, so the release condition is not met.
  - The document's probe priorities (sparse and whole reads across failure and repair, forked histories) were covered by gx, px, k1, g3 and the work probes.
- **`docs/array-iteration-retrospective.md`.** R2 still applies at line 582, which needs a current depth-5000 result.
- **Round-1 report.**
  - F2 and F4: fixed.
  - F3, F5 and F6: persist.
  - R1: corrected from 2 to 10.
  - R2: persists.
  - H, G and A all existed on round 1's snapshot but were not found then. Round 1 ran its final gx only on seeds 1–3,000; H needed seeds above 41,000.
  - Round 1's "coverage incomplete" gaps that this round closed: sort and numeric controls, flat, entries with cursors, join, near-limit capacity, host protection, open-append entries, and the gx seed range.

## Verdict

**This is a finding pass.** There are three new confirmed actionable kernel defects:

- **H** is a fatal execution failure in Unordered bounded search, introduced by `62da2cd`. Its scratch repair is validated.
- **G** is a permanent stall in streaming modes, introduced by `920021a`.
- **A** is quadratic rear-point issuance, introduced by `9242834`.

Three round-1 defects persist: F3, F5 and F6. The safeguard registry has 10 stale entries.

**Coverage is incomplete** for the gaps listed above. The snapshot therefore does not meet the release condition in `docs/array-testing-and-review.md`.
