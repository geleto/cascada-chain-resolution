# Array full sweep — Claude Opus 5.5, 2026-12-05

**Verdict: finding pass. Coverage incomplete.** Five kernel defects confirmed on the snapshot, each with a public witness, an opposite control and a bisected origin (one is older than every tested revision). Two review-machinery defects. The gaps are listed under [Coverage](#coverage).

| Item | Value |
| --- | --- |
| Snapshot | `6621710` (tree `c9455a09d53f`; private checkout commit `db4b3155`). `src/` and `test/` are identical to `912589b`. |
| Runtime | Node 24.14.1, Windows 11 |
| Audit folder | `C:\Users\Gele\AppData\Local\Temp\cascada-array-audits\6621710-claude-opus-20261205\` (`src-clone/` is the checkout; `witness/`, `probes/`, `receipts/`, `notes/`) |
| Baseline | `npx mocha --reporter dot --timeout 12000 "test/array-*.test.js"` on the snapshot: 1,927 passing (`receipts/snapshot-array-tests.txt`) |

Every witness takes the checkout path as its only argument and exits 1 while the defect is present:

```sh
cd C:/Users/Gele/AppData/Local/Temp/cascada-array-audits/6621710-claude-opus-20261205
node witness/f2-copywithin-window.mjs <checkout>
node witness/f3-haserror-after-point-reader.mjs <checkout>
node witness/f4-includes-double-reversal.mjs <checkout>    # plus: node witness/f4-causal.mjs <checkout> Unordered 2
node witness/f5-reverse-history-work.mjs <checkout>       # optional sizes: 200,400,800
node witness/f6-copywithin-settlement-work.mjs <checkout> # optional sizes: 250,500,1000
```

## Findings

Ordered by impact. IDs follow my notes. F1 was a lifetime candidate that I withdrew (see [Withdrawn candidates](#withdrawn-candidates)).

### F2 — A windowed reader makes a pending `copyWithin` apply its copy twice and lose data permanently

- **Impact.** Wrong data that persists. A length truncation stores `[a,_]` where the all-ready program gives `[a,x]`. The same wrong values reach a slice result, an export issued before settlement, and a host-call argument export.
- **Governing rule.** Sequential equivalence (AGENTS.md Core Contracts). `copyWithin` reads from its captured predecessor ([array-method-specification.md](src-clone/docs/array-method-specification.md)).
- **Where.** In [array-interval.js:865-878](src-clone/src/array-interval.js#L865-L878), `selected()` sets `source = known` when a windowed mapping has no `effects`. Later, `refine` at [array-interval.js:1026-1038](src-clone/src/array-interval.js#L1026-L1038) runs `windowPredecessor` and `intervalMapping` again on that mapped output. Readers reach this through `seq.captureWindow` at [array-interval.js:1047-1054](src-clone/src/array-interval.js#L1047-L1054). Callers include length truncation, `slice` and region `observeWindow`.
- **Program** (Sequential or Unordered):

  ```js
  a = Chain(["a","b","d","e"])
  fill!("x", 1, E0)
  copyWithin!(1, 2, E1)
  a.length = 2
  // E0 <- 5, E1 <- 4, in either order
  export(a)
  ```

- **Schedule.** Both ends are held as native Promises or OrderedThenables and settled 5 turns apart in either order: 8 schedules.
- **Expected vs actual.** The first divergent checkpoint is the export after both ends settle: expected `[a,x]`, actual `[a,_]` in all 8 schedules.
  - Other reaches: `slice(0,2)` gives `[a,_]`; `a[2]="x"` then an early export gives `[a,_,x,x]` where `[a,x,x,x]` is expected.
  - Generated reach (px seed 435, Unordered): `concat(["K","L"])`, then `fill`, then `copyWithin(0,C)`, then `slice(1,3)` gives `[K,L]` where `[C,K]` is expected.
- **Opposites, one change each.** Length 3 gives `[a,x,x]`. Complete mode gives `[a,x]`. A ready `E1` gives `[a,x]`.
- **Responsible decision.** After `selected()` replaces `source` with the mapped output, `refine` must not treat that output as the predecessor again.
- **Smallest repair.** Make `if (chosen) return chosen` the first statement of `refine`. Validated in scratch:
  - witness 11/11;
  - `probes/f2f.mjs` 21/21 rows;
  - Array tests 1,927 passing.

  An alternative is to keep the original predecessor for `refine`. Fill windows are unaffected because filling twice is idempotent.
- **Origin.** Introduced by `ca43a5f` ("Limit pending Array interval readers to their possible source placements"). That commit is a follow-up to ledger row `pending-interval-window-retains-excluded-source`, which the ledger closes at `5e911f9d`. Witness result: `ca43a5f` 8 FAIL; parent `d1e26c7` 0 FAIL; snapshot 8 FAIL.
- **Attribution.** Original discovery: gx seed 6241 on my earlier generator, then hand-minimized. Also found independently by px seed 435.

### F6 — Settling one held count in a `copyWithin` history costs super-quadratic work; the documented depth-5000 check runs out of heap

- **Impact.** The repository's extended check exits with a fatal V8 OOM (exit 134) after `tail`, `copies` and `fill` pass. The check is `node --expose-gc --unhandled-rejections=strict test/fixtures/array-history-depth.mjs 5000` ([test/README.md:230](src-clone/test/README.md#L230)).
  - The `copyWithin` route alone exhausts a 4 GB heap in 38 s (`receipts/depth5000-copyWithin-snapshot.txt`).
  - The other 13 routes pass at 5,000 (`receipts/depth5000-rest-snapshot.txt`).
- **Governing rule.** Work Bounds: work must stay bounded by captured versions and necessary unfinished work, without N-by-N history work. The retrospective claims that the 5,000-edit depth fixture passed ([array-iteration-retrospective.md:582](src-clone/docs/array-iteration-retrospective.md#L582)). That claim was written at `9242834`, before the regression.
- **Where.**
  - The symbolic `copyWithin` branch of `knownInterval`, [array-interval.js:202-222](src-clone/src/array-interval.js#L202-L222).
  - Its eager use at construction, `let seq = knownRange()`, at [array-interval.js:970](src-clone/src/array-interval.js#L970).
  - For a source whose length is uncertain, each version builds take, window ×2 and drop sequences over its predecessor, then runs `partitionInterval`.
  - On settlement, every version's layout activation (`activate` → `build` → `current` → `rangeSteps`) derives those layouts again.
- **Program** (Unordered; this is the fixture's route):

  ```js
  a = Chain(["A","B","C"])
  splice!(1, P)                    // P held
  repeat N: push!(i); copyWithin!(0, 1)
  P <- 1
  export(a)                        // always correct
  ```

- **Measured.** CPU to settle and export, with a positive control in the same process:

  | N | Snapshot | Quadratic control | `deriveSequenceLayout` calls during settlement |
  | --- | --- | --- | --- |
  | 125 | — | — | 11,781 |
  | 250 | 1,530 ms | 94 ms | 46,999 |
  | 500 | 7,860 ms | 390 ms | 187,749 |
  | 1,000 | 43,266 ms | 1,548 ms | — |

  The derivation count is about 0.75·N² (`receipts/f6-count.txt`, from the `notes/patch-dbg6.cjs` counter). Issuance heap stays linear at about 74 KB per step.
- **Opposites, one change each.** The `fill!(i,-1)` route takes 31 / 46 / 93 ms and derives N layouts. A ready count takes 0 ms.
- **One-change control.** Reverting only this hunk of 939afc2:
  - settles N=1,000 in 141 ms with 0 derivations during settlement;
  - passes the `copyWithin` depth route at 5,000 in 2.2 s;
  - fails only the two tests that hunk added: "releases exactly the copied coordinates proved by an earlier splice" in modes 1 and 2 (1,925 passing).

  So the revert is not a repair.
- **Responsible decision.** Whether the early proof that 939afc2 added (a copied coordinate known after a splice start settles) needs its own derived take, window and drop layouts for each version. The alternative is one shared partition of the predecessor, or a calculation run only for readers that ask for the early answer.
- **Smallest repair (direction).** Keep `knownInterval`'s answer, but derive it from a single partition of the predecessor shared with `partitionInterval`, or compute it lazily for point and crop readers rather than at construction. Acceptance:
  - the two 939afc2 tests pass;
  - the depth-5000 `copyWithin` route passes;
  - settlement layout derivations are O(N).
- **Origin.** Introduced by `939afc2`, the fixing commit for ledger row `copywithin-refinement-exact-width-wait`. Witness at N=250/500:
  - `939afc2`: 1,407 / 4,531 ms;
  - parent `9242834`: 31 / 125 ms;
  - unchanged from `939afc2` through the snapshot.
- **Attribution.** Original discovery, found by running the repository's own documented extended check.

### F4 — An early `includes` over two reversals of an open concat never settles

- **Impact.** A search stays pending forever after every input has settled.
- **Governing rule.** Non-blocking issuance and required progress: never withhold results whose required dependencies are complete. Search completion also applies: `A` is guaranteed present once the operand arrives.
- **Where.** The rear-take capacity branch of `rangeSteps`, [array-sequence.js:795-800](src-clone/src/array-sequence.js#L795-L800), returns `projectSuffixCapacity` ([array-sequence.js:1661-1674](src-clone/src/array-sequence.js#L1661-L1674)). That function selects on `captureSequenceLayout(kept).signal`, the full layout readiness of the rear take. In this composition, instrumentation showed that signal never fires after C settles.
- **Program** (Sequential or Unordered):

  ```js
  a = Chain(Chain(["A"]).concat(C))   // C held
  reverse!; reverse!
  includes("A")                       // issued before C settles
  C <- ["K"]
  ```

  The same stall occurs with `toReversed` ×2, `reverse!` + `toReversed`, and `reverse!` + `with(…)` (needle X).
- **Schedule.** Native or OrderedThenable C, settled after 2 turns.
- **Expected vs actual.** Expected `true`; the result stays pending.
  - Causal proof: `witness/f4-causal.mjs` checks the result at `beforeExit`, which fires only when the event loop has no remaining work. The kernel schedules no timers, so a result still pending then can never settle. It is still pending in both streaming modes, with no fatal.
  - Positive control: the same program with one reversal settles to `true` before exit.
  - `indexOf`, `lastIndexOf`, `join`, `hasError` and export of the same Array all finish.
- **Opposites, one change each.** One reversal; `includes` issued after settlement; Complete mode. All return `true`.
- **Responsible decision.** The rear-suffix capacity projection waits for full layout readiness instead of the numeric overflow question it replaced.
- **Smallest repair (direction).** Decide `widthInRange(size, MAX_ARRAY_LENGTH)` first and return the input once overflow is excluded, but still expose suffix causes when overflow is possible.
  - Two overflow-first sketches (`fix5/`, `fix6/`) cure the witness and the f4b matrix. Each fails the same six capacity tests ("collects the selected suffix cause across the native limit"): `Symbol(pending)` appears where the cause was expected.
  - So a valid repair must keep the projection of known suffix causes.
  - Open question for the implementer: why `kept`'s layout signal never fires. A never-ready layout could also stall other whole-layout consumers.
- **Origin.** Introduced by `146172c` ("Project Array capacity loss onto the captured suffix"), the rear-slice follow-up to `natural-capped-suffix-waits-for-unrelated-prefix`.
  - Witness: `146172c` 4 FAIL; parent `d7c72e2` 0 FAIL; `146172c` with only its `rangeSteps` hunk reverted 0 FAIL; snapshot 4 FAIL.
- **Attribution.** Original discovery from px seeds 1024 (Sequential) and 1111 (Unordered), which stalled after every control settled.

### F5 — `reverse!` issuance is quadratic in history behind an open concat

- **Impact.** On a three-slot Array, 800 reversals take 17 s to issue. The cost grows faster than the quadratic positive control.
- **Governing rule.** Work Bounds: on a fixed small graph, do not repeatedly traverse an avoidable N-by-N history. [work-bounds.md](src-clone/docs/work-bounds.md#L49): "The count-cap growth check needs only widths."
- **Where.** For reverse, `applyEndpoint` computes `lost = hasUnmarkedRange(dropSequence(output, MAX_ARRAY_LENGTH, false, ctx), ctx)` at [array-layout-methods.js:172](src-clone/src/array-layout-methods.js#L172).
  - `omitClippedEdge` ([array-sequence.js:958](src-clone/src/array-sequence.js#L958)) descends through every earlier `mappedInput` and `capacityInput` layer. It rebuilds each one through `mappedSequence`, `capacitySequence` and `useExtent`.
  - Each reversal adds one layer of each, so reversal k walks O(k) layers. A CPU profile attributes 92% of issuance to this path.
- **Program** (Unordered or Sequential):

  ```js
  a = Chain(Chain(["A","B"]).concat(P))   // P held
  repeat N: reverse!()
  P <- ["K"]
  export(a)                               // correct
  ```

- **Measured.** Issue CPU (`receipts/w-f5-*.txt`):

  | Run | N=200 | N=400 | N=800 | Growth |
  | --- | --- | --- | --- | --- |
  | Quadratic control | 62 ms | 281 ms | 1,000 ms | — |
  | Snapshot, Unordered | 657 ms | 2,797 ms | 17,110 ms | ×26 |
  | Snapshot, Sequential | 1,048 ms | 4,188 ms | 16,313 ms | ×16 |
  | `43d3365`, Unordered | 360 ms | 1,500 ms | 6,484 ms | — |
  | Parent `e82c6da`, Unordered | 31 ms | 203 ms | 141 ms | — |

- **Opposites, one change each** (all stay flat):
  - no open concat: 16 / 62 / 47 ms;
  - Complete mode: 16 / 16 / 32 ms;
  - `fill!` steps on the same open concat: 93 / 110 / 125 ms;
  - `unshift+shift` and `push+pop` pairs (`receipts/f6-pairs.txt`).
- **Responsible decision.** The reversal capacity-loss question is answered by rebuilding dropped data through the whole history, not from widths and existing markers.
- **Smallest repair (direction).** Answer the reversal loss question from widths and markers. Alternatively, fold a reversal of a reversed capacity view onto its input at construction, so history depth stays O(1).
- **Origin.** Introduced by `43d3365`; parent `e82c6da` is clean. It grew further by the snapshot.
- **Attribution.** Original discovery (work probe around F4).

### F3 — A point reader issued first keeps a later `hasError` pending after an Error is guaranteed

- **Impact.** Missed progress. `hasError` waits for an unrelated count, although every completion already contains the rejected payload. A `hasError` issued alone, or before the reader, answers `true` at the same checkpoint.
- **Governing rule.**
  - AGENTS.md: "`hasError` consumes any recoverable poison outcome as `true`… and stops without waiting for unrelated branches"; "An unordered consumer can receive a guaranteed occurrence with a pending index".
  - Ledger row `healthy-insertion-boolean-progress-policy`, a user policy: `hasError` finishes as soon as the answer is known.
- **Where.**
  - The point reader installs an open selection gate: `versionAt` → `installPlacementGate`, [array-region.js:157-159](src-clone/src/array-region.js#L157-L159).
  - `pointKeys` ([array-region.js:202-213](src-clone/src/array-region.js#L202-L213)) yields that gate's producer placement. As a result, `implicitRange` masks the index, and the capture visits it as an explicit key.
  - The Error's position is undecided (index 0, 1 or 2). Neither the pending explicit point nor the masked implicit range can prove the occurrence alone.
- **Program** (Sequential or Unordered):

  ```js
  a = Chain(Chain(["A","B"]).slice(0, C0))   // C0 held
  push!(C1)                                  // C1 held
  export(a, [0])                             // issued FIRST
  hasError(a)
  // C1 rejects E1; 40 turns pass; then C0 <- 1
  ```

- **Expected vs actual.** At the checkpoint after C1 rejects: expected `true`, actual pending (6/6 schedules). It becomes `true` only after C0 settles.
  - Generated reaches: px seed 60 (`slice`, `shift`, `push(ERR)`) and seed 1083 (`fill`, `poisonPath`, `slice`).
- **Opposites, one change each.**
  - `hasError` issued before the reader answers `true`.
  - A reader of `a[3]`, outside the possible positions 0..2, answers `true`.
  - With `shift!` before the push, `a[2]` likewise does not block, because the positions become 0..1.
- **Responsible decision.** Whether an open selection gate owned by a point reader is an own placement that masks the region's implicit range.
- **Repair experiment.** In `pointKeys`, skip indexes whose region gate is still open (`gate.owner`). Results in `fix3/` and in `fixcombo/` (F2 + F3 combined):
  - witness 18/18;
  - Array tests 1,927 passing;
  - gx 1–800 and px 1–400 clean, including seed 60.

  This confirms the mechanism. The implementer should choose the representation: for example, keep the gate but treat its coordinate as part of the implicit membership range until it resolves.
- **Origin.** Pre-existing: it fails on `d6e668c` (2026-11-28), the oldest revision tested, and on the snapshot. Not a recurrence of a ledger row.
- **Attribution.** Original discovery (early-vs-fresh differential `probes/px.mjs`).

### Review machinery

- **R1 — Two stale safeguards.** `array-capture-follows-masked-spans` (anchor text in `src/array-region.js`) and `array-copy-observes-surviving-markers` (`src/array-interval.js`) no longer match the source. Both anchors exist at `3f8f77a` and are missing from `8e5526a` onward (`receipts/safeguards-stale.txt`). Their faults never apply, so those regressions are unguarded. Retrospective V4 records an earlier, different pair from November 28.
- **R2 — Retrospective verification claim predates the F6 regression.** Line 582 of [array-iteration-retrospective.md](src-clone/docs/array-iteration-retrospective.md#L582) cites a 5,000-edit depth pass. That pass was recorded at `9242834`. No later depth-5000 result is recorded, and the check fails at the snapshot.

### Withdrawn candidates

- **F1 (lifetime).** An overwritten child is retained while a splice count is held. The retainer is whole-backing retention, which [array-view.md](src-clone/docs/array-view.md) declares intentional. A moving-queue check showed it does not compound (at most 3 live items for N = 100…1,600).
- **`unshift` behind an open concat.** Growing `unshift!` costs 0.30 / 0.66 / 2.3 s at N=100/200/400. Fixed-length `unshift+shift` pairs stay near-linear, so the cost follows the Array's length, not its history. Native `unshift` is O(length) per call. Older revisions (`d6e668c`, `e82c6da`, `43d3365`) ran out of heap on the same probe.

## Coverage

Oracles and what they cover:

| Oracle | What it checks |
| --- | --- |
| **gx** | Generated programs: 1–3 commands on a mixed sparse or nested base. Controls take one of several outcomes, including failure. Every vector is compared against an all-ready reference, with three random delivery trials (sync, native or ordered, in random settle order), plus EARLY / STALL / WRONG checks. |
| **ix** | Iteration oracle: plain, window, `return` and close-with-pull cursors, late writes, Unordered subset rule, and all 9 producer→iteration mode pairs. |
| **px** | Early-vs-fresh progress differential with 15 observers. Native or OrderedThenable delivery is compared with ready delivery. |
| **am** | `appendMissingOutput` differential. |
| **P1** | First experiment: handoff, alias write, ordered host effect and repair, in 3 modes × 4 deliveries × S ∈ {1, 0, E}. |
| **Work** | `wk`, `f5`, `f6-pairs`, the F6 witness and counters. Each runs at three sizes with a positive control. |
| **Repo** | Snapshot fixtures and Array tests. |

### Controlled Array methods (22)

Each row lists observed checkpoints, held inputs and modes. Every oracle ran all three modes; gx and P1 used all four deliveries, px native and ordered.

| Method | Evidence | Result |
| --- | --- | --- |
| `at` | gx; px `atLast` early and fresh | clean |
| `concat` | gx, ix, px (open operand); am; F4/F5 substrates; repo depth `concat` 5000 | clean as method; substrate of F4/F5 |
| `copyWithin` | gx, ix, px, `wk` (pending-end history), F6 witness, repo depth | **F2, F6** |
| `fill` | gx, ix, px, F2 substrate, F6 opposite | clean |
| `flat` | gx (`flat` over a nested base), repo depth `dense` (`flat(0)`) | clean; **gap**: depth > 1, cycles, pending nested Arrays not freshly probed |
| `includes` | gx (with `fromIndex`), px (`X`, `undefined`), am, f4b matrix | **F4** |
| `indexOf` / `lastIndexOf` | gx (`fromIndex`), px, am, f4b | clean; `indexOf` is also an F3 blocking reader |
| `join` | gx, px, f4b | clean |
| `toString` | none in my probes; repository tests only | **gap** |
| `pop` / `shift` / `push` / `unshift` | gx, ix, px, `f6-pairs` (fixed length), unshift scaling, repo depth `front`/`tail` | clean (`unshift` growth withdrawn) |
| `reverse` / `toReversed` | gx, ix, px, f4b, F5 witness, repo depth 5000 | **F4, F5** |
| `slice` | gx, ix, px `slice13`, F2 reach, repo depth `slice` | F2 reach |
| `splice` / `toSpliced` | gx, ix, px, P1, repo depth `cuts`/`splice-start`/`toSpliced(-start)` | clean |
| `sort` / `toSorted` | gx with healthy comparators (asc/desc) | clean; **gap**: comparator throw, rejected or pending comparator results, failed members (repository tests only) |
| `with` | gx, ix, px, f4b (`reverse!` + `with`) | F4 variant |

### Kernel routes

| Family | Route | Evidence | Result |
| --- | --- | --- | --- |
| Indexed access and shape | lookup/export of points, length read and assign, assign, delete | P1, gx, ix, px (`p0`–`p3`, `length`), F2 reaches | F2 reach, F3 reader |
| Failure, publication, ownership | `poisonPath` | gx, ix, px (seed 1083) | F3 reach |
| | `appendMissingOutput` (plain and `onSkip` markers through `toReversed`, `concat`, cursors) | am: 162 delayed cases (3 modes × with/without markers × 3 pipelines × 3 pre-edits × sync/native/ordered) against ready, 0 differing, 36 `onSkip` calls | clean |
| | `repairPath` | P1 (per-owner repair, Complete root flag, Sequential `X` flag), gx, am | clean |
| | `hasError` / `getErrors` / `isPoisoned` | gx, px, am | F3 |
| | ordered host effect and alias write | P1 (external `note` call) | clean |
| Iteration and open entries | `iterate` (`windowEnd`, `setWindow`, `onSkip`, `return`, metadata `index0`) | ix: 1,500 programs, 2,963 items, 9 mode pairs; am | clean |
| | `enter` / push-only and open entries | repo depth extras (`splice-entry`, `bounded-rear` at 5000), Array tests | **gap**: no fresh probe |
| | mode handoff via `capturePath` | P1, gx `capture`, ix (9 pairs) | clean |
| Capacity, work, release | capacity near the native limit | indirect only: open-concat uncertainty in F4/F5; repo capacity tests | **gap**: no fresh near-MAX program |
| | history work | `wk` (3 patterns × 3 modes); F5; F6; `f6-pairs` (8 step kinds × 2 modes × open/closed); repo depth 5000 (14 routes); `pending-history --check-lookup-bound` (passes); `review-work`, `membership-history` | **F5, F6** |
| | release | P1 lifetime E1/E2; moving queue; repo `region-memory`, `sequence-lifetimes`, `cursor-release` | clean; **gap**: retention of the stalled F4 reader and F3 point reader not measured |
| Host data | imported, frozen and Proxy-backed sources | none | **gap** |

### Oracle power, measured against the repository safeguard faults

- gx detected 9 of 30 faults.
- ix detected 2 of 12 after correction (1 of 12 before).
- Most misses are progress faults, which these value oracles do not observe. px was added for progress, but its power against the safeguard registry was not measured.

## Commands and seeds

All runs are on the snapshot unless marked. Receipts are in `receipts/`.

| Run | Command | Result |
| --- | --- | --- |
| Array tests | `npx mocha --reporter dot --timeout 12000 "test/array-*.test.js"` | 1,927 passing |
| gx | `node probes/gx.mjs 1 3000` | 0 problems (`gx-1-3000.txt`) |
| gx, earlier generator | seeds 2001–32,000 | 1 problem: seed 6241, the F2 discovery (`gx-2001-32000.txt`). The current generator maps that seed to a different program. |
| ix | `node probes/ix.mjs 1 1500` | 0 problems |
| px | `node probes/px.mjs 1 1500 native` and `… ordered` | 1,159 programs each; only seeds 60, 1083 (F3), 435 (F2), 1024, 1111 (F4) |
| am | `node probes/am.mjs` | 0 / 162 |
| Repo fixtures | `array-history-depth.mjs 5000` | `copyWithin` OOM (F6); 13 routes pass |
| | `array-region-memory.mjs 450 --report`, `array-sequence-lifetimes.mjs`, `array-cursor-release.mjs`, `array-pending-history.mjs [--check-lookup-bound]`, `array-review-work.mjs`, `array-membership-history.mjs` | pass |
| Bisects | `git archive <sha> src test/ordered-thenable.js` into `bis/<sha>`, then the witness | F2: `d1e26c7`/`ca43a5f`. F4: `d7c72e2`/`146172c`. F5: `e82c6da`/`43d3365`. F6: `5c340cc`/`9242834` clean, `939afc2`… bad. F3: present at `d6e668c`. |
| Combined experiments | `fixcombo/` (F2 + F3 experiments) | 1,927 tests; gx 1–800 and px 1–400 clean |

## Reconciliation

- **docs/array-testing-and-review.md.**
  - First experiment: pending validation and ownership with an alias write and an ordered host effect (P1). All observations matched the saved prediction except the withdrawn F1 lifetime case.
  - Probe priority 2 (sparse and whole reads across failure and repair) was covered by gx and px with holes, `poisonPath` and repair. Priority 3 (forked histories, Complete included) was covered by the work probes and the depth fixture.
  - The checked-handoff calibration cases run inside the Array suite.
  - The strategy says to switch mechanism and observable when the first investigation is clean. That switch (returned values → work and progress) produced F3–F6.
- **docs/array-iteration-retrospective.md.**
  - None of F2–F6 is listed.
  - The documented retained-lookup work-bound violation remains repaired: the strict check passes.
  - R2 records the stale depth-5000 claim; R1 extends V4.
- **FINDINGS.md** (Cascada reviewer's ledger). No row matches F2–F6.
  - F2 regresses the `pending-interval-window-retains-excluded-source` follow-up (`ca43a5f`).
  - F6 regresses the fix of `copywithin-refinement-exact-width-wait` (`939afc2`). That row's "1,600 unresolved copies" probe uses pending copy ends, not a held count in front of ready copies.
  - F4 regresses the rear-slice capacity follow-up (`146172c`).
  - F5 regresses `43d3365`.
  - F3 is older than every revision tested and violates the `healthy-insertion-boolean-progress-policy` rule.
  - No finding is a recurrence of a closed row. For each regression, the witness was run on its introducing commit, the parent and the snapshot.
- **Attribution.** All five kernel findings and both machinery items are original to this sweep. There are no corroborations or learned reproductions: no other reviewer reports on this snapshot were available to me.
