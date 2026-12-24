# Array rewrite · Phase 0 freeze

[Prompt 0](../../docs/array-rewrite-plan-claude.md#prompt-0-freeze-and-harvest) preserves the observations that will be hard to recover after removing the incumbent. Start with the [case format](FORMAT.md), then pick a pair of cases below. **For L0 use the issued program, its opposing control and the approved clause.** The stored trace answers what this particular kernel did. It includes known failures, legal choices between ready items and behavior the rewrite explicitly changes.

| Input | Revision or scope |
| --- | --- |
| Incumbent on `main` | `4699554a4582add923812ea3fd562e1e221cd980`, source tree `63822de2c25177b7e169b36633b953a014e64d15`. Experiment tree `fb8e26d3d80ac47b48659edee02129a190db7aa9`. No runtime edits. |
| Reference for §§5.14–5.15 and 8.2 | `12d6ef46926fe7c8d61454c6a71da090fa8515a6`. Complete, Sequential and Unordered correspond to incumbent Complete, Stream and Scatter. See [the line comparison](SITES.md) and [18 reference probes](evidence/reference.jsonl). |
| Archived audits | [Public branch `archive/array-audits`](https://github.com/geleto/cascada-chain-resolution/tree/archive/array-audits) at preservation commit `59d949b516d024abb826b3c38d45ad07c8b83ff8`. The [file manifest](evidence/audits.tsv) uses its original snapshot `95837f705ce715a9e246b541cb7221aa5fa858af`. |
| Companion | `cascada` at `6c1524d94250b892ece8b63a2c861bc201ba4471`. [Compiled controls and lowering](INTEGRATION.md). |
| Rewrite targets | Plan and recovery v121, D26, D30, D32 and D33 revised 18 December 2026. D31 revised 17 December. [Document blobs](SOURCES.md#documents) identify the exact inputs. |

The old uncertainty window was an earlier **proposal**. The kernel's bounded grant of logical positions remains a useful concurrency control. The default future view is `ordered`. A saved `prefix` or `complete` changes traversal and `loopLength()` on the captured version. It shares recovery with `ordered`. Earlier D7, the empty D26 key rule, D29 alternatives and growth by final assignment are superseded. Resolution-order iteration is deferred. Binding, failure certainty and exact Error delivery have separate deadlines. Inspection of confirmed contributions before completion belongs to the [later streaming phase](../../docs/array-recovery.md#error-delivery-across-phases).

## Read and replay

Use Node 24 from the repository root (recorded on v24.14.1). These commands read the **portable** evidence. They work with only this directory in its original location, without Git, a compiler or the kernel.

```sh
node test/array-cases/run.mjs --check
node test/array-cases/run.mjs --witnesses 609
node test/array-cases/run.mjs --frozen moving-delete-2-1-J Scatter direct
node test/array-cases/run.mjs --frozen guaranteed-moving-delete-2-1-J
node test/array-cases/run.mjs --contrasts key-set-end Scatter direct
node test/array-cases/run.mjs --routes
node test/array-cases/run.mjs --waits
```

- `--check` validates the [manifest](evidence/manifest.json), program bindings, recorded answers, question comparisons, route comparisons, experiment totals, coordinates, witness references and phase map. It detects a changed input paired with stale receipts and checks consistent obligations across indistinguishable histories. It cannot establish that the initial expectation was correct. `--summary`, `--list`, `--programs`, `--phases` and `--stops` show the separate populations.
- `--frozen ID [mode] [route]` displays the program, trace and questions. A future ID returns its contract. An isolated ID shows group status and only that program’s completed runs. Try `--frozen origins-Scatter-A-1` for a boundary observation. `--witnesses [LINE]` reads [the §5.6 ledger](WITNESSES.md).
- `--contrasts` groups differences by program, mode, question and kind. It also retains the full checkpoint counts and fingerprints every differing receipt. Supply `all` or `ID [mode] [route]` to emit the differences as JSON lines with the clause and both sides of the comparison. A pending result, an early result, a different answer and an unissued question are distinct. Repeated deliveries, drains and transports can repeat a contrast. Adjudicate it against the clause and opposing control before using it in L0. `--routes` instead compares incumbent observations with one another.

### Historical inputs and live replay

Run `--check-history` with full history on main and the archive branch. It rebuilds the indexes using the three pinned inputs above and the corrected safeguard registry from `a5cc176`. A full clone can use the objects without a local `refs/snapshots/array-audits`. In a single-branch clone fetch the archive with `git fetch origin refs/heads/archive/array-audits:refs/remotes/origin/archive/array-audits`. A shallow clone may also need its missing ancestors.

The archive commit joins the original audit history to the historical kernels at `6621710`, `c4dcffc`, `4f2bdd6` and `4a1f02a`. The [archive guide](https://github.com/geleto/cascada-chain-resolution/blob/59d949b516d024abb826b3c38d45ad07c8b83ff8/README.md) explains how to restore those checkouts. Run the F3 witness against `6621710` and the G and H witnesses against `c4dcffc`, then repeat on `12d6ef4`. Pass the checkout directory to F3 and set `SRC` for G and H. Inspect the reported outcomes as well as the exit codes. The catalogue retains the original snapshot name in source locators. Use `--source plan:609` to retrieve a frozen block and its comparison cases from the incumbent. `--tests` uses that commit too. `--sites` also needs the earlier code reference. `--sources` and `--audits` include the archive.

The [source index](SOURCES.md) links numbered lines to the frozen text at `4699554`. For offline inspection use `git show 4699554:<path>` with a repository-relative path, including retired documents such as `docs/array-uncertainty-window.md`. This revision also preserves the final Codex and Gemini proposals. The [audit inputs](https://github.com/geleto/cascada-chain-resolution/blob/95837f705ce715a9e246b541cb7221aa5fa858af/12d6ef4-rewrite-plan-20261206/inputs/MANIFEST.md) preserve earlier versions. For the structural baseline use the [public fixture at `45d3c01`](../../docs/array-structural-rewrite.md#reproduction). The [archive supplement at `c4c606d`](https://github.com/geleto/cascada-chain-resolution/blob/c4c606d2f58a420d5b3c6cec0910ca94e5e57ff6/supplement/README.md) preserves the earlier Array review commits, including pilot `c8dd246b`, trial patches and the December 1–3 reports. The evidence manifest still uses `95837f7`.

The live interpreter needs the old public API. To reproduce it after cutover, use a fresh, **empty** scratch directory. From a repository with the incumbent commit, create a tar outside that directory with `git archive --format=tar -o incumbent.tar 4699554a4582add923812ea3fd562e1e221cd980 src package.json test/experiments`. Extract into the scratch directory. Copy this entire reviewed `test/array-cases/` directory, including `evidence/`, to the same relative path there. The incumbent commit predates this directory. Run these commands from the scratch root.

```sh
node test/array-cases/run.mjs --check
node test/array-cases/run.mjs --case rank-2 Scatter move
node test/array-cases/run.mjs --diff
```

`--diff` compares the ordinary matrix, including incidental choices. This scratch replay reproduced every ordinary trace. The default `--run` executes the same matrix without comparing. `--case` on an isolated ID runs its whole group. Read `--stops` before using `--limits [group]` as these jobs can exhaust a **child**.

`--coordinates`, `--host`, `--physical` and `--experiments` have separate workloads. Use `node --expose-gc test/array-cases/run.mjs --release` or `--healthy` for lifetime or measurement jobs. `--companion [path]` needs the sibling checkout with dependencies. `--reference PATH` verifies the extracted `src` and `package.json` against the `12d6ef4` Git blobs before loading that kernel. The reference export distinguishes holes from present `undefined`.

For changes to executed inputs, preserve the previous run separately. Record only the affected jobs in a checkout with the pinned sources and experiments. Changes to the interpreter require both `--run --record` and `--limits --record`. Inspect the changes before updating `--manifest --record`, then repeat both checks.

For a correction confined to expectations, run `--manifest --record` and `--check` in the portable copy. The interpreter and execution inputs must still match each receipt. The manifest separately records the full catalogue, including the proposed checks. The change from `a5cc176` verified the old bindings first. The original 1,221 traces and all 18 isolated batches retained their observations. The isolated children did not need a rerun. [Interchange tests](harvest.test.js) exercise this separation.

## What ran

| Evidence | Count and scope |
| --- | --- |
| [Public programs](catalogue.mjs) | **1,246 issued programs** in three modes. Running each directly, moved and with explicit selection gives 11,214 runs and 40,158 checkpoints. [Saved deltas](evidence/traces.jsonl). |
| [Timing declarations](observations.mjs) | 17,382 must-progress (11,253 timing only), 2,470 must-wait and 279 may-wait before mode and route expansion. [Cursor checks](cursor.mjs) compare eligible occurrences, grant, rank, payload and minimum progress per reader. |
| [Equivalent routes](routes.mjs) | 178 runnable groups across nine mode and reception combinations. **72 differences in 3,564 comparable checkpoints**. Another 23 groups need future entries. Only 44 programs exercise `receive` on a derived Array. |
| [Isolated programs](limits.mjs) | 156 definitions, 1,031 completed runs, seven stopped children, 366 unrun variants. [Evidence](evidence/limits.jsonl) includes sparse and cyclic controls, fitting and oversized producers, both outputs and outstanding effects. |
| [Public boundaries](INTEGRATION.md) | 78 additional kernel probes, [48 weak-reference cases](evidence/release.jsonl), [51 physical capture probes](evidence/physical.json), 80 compiled expressions, 56 compiled loops and 16 compiler ordering controls in the companion. |
| [Proposed entries](targets.mjs) | 325 future records. 16 have command lists, 12 have method-specific setup and 297 describe setup in prose. Some include structured scenarios. 102 have no declared checks even inside scenarios. Phase 1 derives the executable cases. None has an incumbent receipt. |
| [Plan §5.6](WITNESSES.md) | 167 rows with 24 exact incumbent replays, 109 partial, 19 future and 15 retained in source. The notes state the discriminating observation and limits of each claim. |
| [Source mapping](SOURCES.md) | 5,114 blocks from 25 documents, 78 retained retrospective families with their original routes, 609 archive files including four reports, and 66 test and fixture anchors. Broad section references and filename groups are navigation aids. |
| [Safeguards](INVARIANTS.md) | 344 pinned guards with the two corrected entries marked, plus two new [live progress checks](../array-proof-progress.test.js). See [current dependencies and corrections](PRIVATE.md). |

Counts below use **one primary source and clause per program**. Source blocks, individual schedule alternatives inside future records, host probes and archival scripts have their own indexes. A dash means no primary ID in that column. It says nothing about cross-references.

| Source | Public | Isolated | Target only |
| --- | ---: | ---: | ---: |
| `audits` | 40 | — | — |
| `docs/array-iteration-views.md` | 53 | — | 26 |
| `docs/array-method-additions.md` | 12 | — | 29 |
| `docs/array-method-specification.md` | 13 | — | — |
| `docs/array-recovery.md` | 6 | — | 2 |
| `docs/array-rewrite-plan-claude.md` | 1040 | 156 | 47 |
| `docs/array-scatter-assignment.md` | 58 | — | 5 |
| `docs/array-scatter.md` | 7 | — | 3 |
| `docs/array-typed-thenables.md` | 15 | — | 213 |
| `iterate-plan.md` | 2 | — | — |

| Clause | Public | Isolated | Target only |
| --- | ---: | ---: | ---: |
| `§2` | 3 | — | — |
| `§5.4` | 238 | — | — |
| `§5.6` | 18 | — | — |
| `§5.7` | 6 | — | — |
| `§5.8` | — | — | 1 |
| `§5.9` | 12 | — | — |
| `§6.routes` | 375 | — | 41 |
| `§7.1` | 25 | — | 1 |
| `D3` | 34 | — | — |
| `D8` | 19 | — | — |
| `D11` | 32 | — | 1 |
| `D12` | — | 152 | 2 |
| `D13` | 2 | — | — |
| `D17` | 56 | — | — |
| `D21` | 13 | — | — |
| `D23` | 25 | — | — |
| `D24` | 18 | — | — |
| `D25` | 11 | — | — |
| `D26` | 130 | — | 3 |
| `D28` | — | — | 1 |
| `D30` | 89 | 4 | 5 |
| `D31` | 12 | — | 29 |
| `D32` | 15 | — | 214 |
| `D33` | 50 | — | 27 |
| `E5` | 17 | — | — |
| `E6` | 15 | — | — |
| `E8` | 23 | — | — |

## Results to preserve

### Where equivalent incumbent methods disagree

The [saved comparisons](evidence/relations.json) show two differences in early progress, each at issue and after draining. All three reception routes repeat them. For each prefix try later success, rejection and a prefix that stays pending. The programs hand off a **derived version** and replace its original owner before reading.

- In `rear-prefix-{bounded,host}-*` the suffix is `[7,E]`. Complete answers `hasError` on the last item immediately by `at(-1)` and through `slice(-1)`. The route through `toReversed().at(0)` waits. All three still owe the exact diagnostic. Six groups × three routes × two checkpoints give 36 differences.
- In `includes-prefix-bounded-*` the suffix is `["X",7]`. Stream and Scatter wait on `includes("X",-2)` while `slice(-2).includes("X")` gives true. Three groups × two modes × three routes × two checkpoints give the other 36. Compare `eq-includes-prefix-bounded-never-0` with `-1` for an indefinite wait.

A known neighbor and a change of receiver can affect the incumbent’s progress. Keep `one-tail-bounded-never` as a separate control. Appending a sole E directly to a bounded slice leaves Complete waiting even for the Boolean. Stream and Scatter return both true and E at issue. In `one-tail-host-never` the sole E is behind a host part and the reader uses reversal. All three wait.

The 13,386 reception checks found no differences in corresponding observations across direct, move and explicit same-mode selection, excluding move acknowledgements. These include the 44 programs that actually use `receive` on a derived version. Repetition on clean initial values alone provides little evidence about policy capture. D33 still needs the actual saved views.

### Waits and comparisons

`--waits` lists the 32 programs and 62 program/mode pairs with a never-delivered input and a scalar must-progress answer still pending at the last checkpoint. It groups 186 route runs and names the observations and §10.2 disposition. It excludes earlier misses that resolved, cursor membership comparisons, unexplored capacity runs and manual rescues. These are catalogue cases. The earlier producer can have real obligations even where the later projection is independent. For instance, the slice bound in `fill-rear-never` affects membership. The subsequent append and fill nevertheless prove the final 0 under the rewrite. In the direct irrelevant-argument control `ignored-from-index`, every incumbent mode immediately returns −1 for a missing needle and waits on the same start for a possible hit.

Use `--contrasts` for triage. The grouped numbers collapse repeated phases and transports. Here 649 programs have at least one difference, with 5,296 distinct program, mode, question and kind combinations. Raw rows preserve what happened at each checkpoint. A difference does not by itself establish an incumbent defect or an approved semantic change.

### Incumbent failures and limits

- Seven large finite cyclic `flat` groups hit V8's heap limit in isolated processes (128 MiB old space, 12 s timeout). At depth 92,680 the first unfinished run was Complete with a ready Error. At 92,681 and 100,000 it was Stream with a ready value. At 1,000,000, 2,147,483,646, 2,147,483,647 and 1e300 it was Complete with a ready value. These stops describe ordered prefixes of a process. They do not establish that the unfinished case alone exhausts memory. Earlier completed runs are retained. The 366 remaining variants include the omitted moved and explicitly selected repeats on these hazardous depths. No outcome is inferred for them. The cyclic fix in §10.2 remains separate. Use `flat-2` and the other small runs for L0.
- 126 completed isolated runs include a number above the native Array limit. The old kernel also has a distinct logical ceiling. D12 changes this behavior. Check `feedback-empty` against `feedback-overflow` and `started-full-K` against `service-full-K`. Count calls already started separately from queued work. A held feedback read in incumbent Complete can itself prevent the producer from settling.
- [Original experiments](evidence/experiments.jsonl) preserve the **original** labels and exit codes. The architecture audit exited 1. It missed 648 of 1,116 required edge answers, 174 of 294 consumer answers and 39 of 87 overwrite answers. No unexpected early answers or final disagreements in these three tables. The 27 splice schedules passed. The sparse audit exited 1 with 36 early, 126 delayed and 108 conditional results. The selection model exited 0 with 21,756 point demands from 1,554 histories and 5,460 overwrite cases. These are separate workloads. Do not add their rows to catalogue counts or inherit their deadlines automatically.
- The [release controls](release.mjs) distinguish a committed owner replacement from one overwritten slot. With the root replaced and no saved use, the discarded argument can be collected in Stream and Scatter. All 16 Stream and Scatter overwrite rows recorded `live: true` and `after: true`, including after settlement and the final collection attempts. Keep the receiver lifetime distinct from evidence of permanent retention. Complete can still be waiting for the producer. Keep the masked backing and saved-use controls when testing earlier release.
- In all three modes `key-set-syncError` returns E for the assignment, while `key-set-failure` has already returned `undefined` when the key rejects. Both old captures report E. Preserve the difference between the direct acknowledgement and the published failure. D20 requires the same `undefined` acknowledgement under both timings.

### Changes that need an independent answer

| Pair or source | What it distinguishes |
| --- | --- |
| `key-set-end`, `moving-*`, `guaranteed-moving-*` | D30 rejects at the issued end where the old assignment grows. Bare K can omit X on failure. Only the target with `K \| int(0)` guarantees the insertion. Fixed length alone cannot identify a surviving occurrence through a point edit. Check one and two credits, the hit and miss, both orders, and the rank retained through close. |
| `width-*`, `copy-pair-*` and `copy-one-*` | Keep parked and fresh answers together across independent width changes. Preserve the aligned Boolean proof through `copyWithin` when the end is pending. The [live tests](../array-proof-progress.test.js) exercise both fault controls. |
| `audit-flat-fill-*` and `audit-flat-write-*` | Preserve historical copying fill and D24 invalid call syntax separately. The second family edits a fresh capture with `fill!` and tests the indexed obstruction and whole query on both sides of the cut. |
| `rank-1`, `rank-2`, `metadata-close` | With X inserted at a held cut, credit [0,2) admits A before its rank. Credit [0,1) can wait. A requested index survives close. [E6](CHECKS.md) also lists the consumers of relative position, endpoints, safe skips and bounded search. Retain the removal-aware upper bound for `probe40-*`. |
| `flagged-hole-*` and `capture-slot-marker` | [E5](CHECKS.md) confirms installed status is `ownFailure` even with a pending cause. Repair can reveal a hole or an indexed Error. Keep the selection, payload and placement roles distinct. |
| `program-six-*`, `report-demand` and `zero-field` | A prefix terminal can bind while its diagnostic still needs a member’s contribution. Preserve the omitted members, branch-local inspection failure and unrelated successful answers. An ordered terminal may coalesce gap and rejection evidence. Keep its saved source field through close. |
| `coord-loss-frontBad-*` and `coord-many-unreachable-*` | [The finite comparison](COORDINATES.md) found two synthetic families, 90 programs across all three modes, where dropping address correlation can delay a Boolean. The signed multi-clamp control still requires an early Boolean. This finite set leaves other histories open. Compare tightening and composition again at the start of Phase 2. |

### Corrections to the reference lists

[§8.2 item ledger](LEDGER.md) and [§5.15 component inventory](INVENTORY.md) give the locations, opposing checks and last users. The main changes to the short descriptions are these.

- Possible overflow can already delay the incumbent. Local failure and preserved independent progress are targets. Compaction requires more than 64 overrides, no region and either different backing or sufficient density. A scalar backing check applies to one sharing route. The offset restriction applies on positive extension. Equal-rank width runs can compact to lengths other than powers of two.
- The physical copier receives an already normalized splice cut. `sliceOutput` has no method switch. Preserve the length-write and sparse concat clients of the [index carriers](CHECKS.md). Retain transfer before release, borrowed-prefix clipping, missing contributions against the shared issuer budget, the reusable scalar-proof exception, outstanding controls and detached metadata.
- Only part of the insertion-rank file is pure arithmetic. The historical 86 method checks counted **lines**. Including kernel dispatch there are 123 comparisons on 91 lines in nine modules plus five switch labels. [Mixed kernel sites](KERNEL.md), [private tests](PRIVATE.md) and the [line inventory](SITES.md) identify removal dependencies, including the numeric length assumptions and second ceiling.

## Healthy controls

[Raw samples](evidence/healthy.json) cover five public questions in each mode on 4, 8 and 16 elements. Each batch uses 64 fresh executions. Timing takes the median of five batches after three warmup batches. The slowest batch exceeds twice the fastest for 36 of the 135 inputs. Remeasure before setting a performance budget. Allocation uses three separate batches with V8 heap sampling at an 8,192-byte interval, including collected objects. The estimates include the harness and API boundary. They cannot establish retained size or the absence of a particular type of allocation.

The instrumented pass counts subscriptions, indexed descriptors and pending receipts. Prescribed writes describe the workload. A separate untimed pass retains the old version, compares actual identity, checks old and new exports and observes the receiver’s rear. That extra owner can change physical work. The timed append reads index `n` after pushing, which may depend on length. Compare the separate `at(-1)` receipt for rear progress.

Scatter at eight elements on 11th Gen Intel(R) Core(TM) i5-1135G7 @ 2.40GHz, Node v24.14.1. Each cell gives median **µs / sampled bytes per execution**. Payload holds the first cell. Producer holds a slice bound.

| Workload | Ready | Payload | Producer |
| --- | ---: | ---: | ---: |
| point | 140.5 / 39,212 | 183.8 / 53,507 | 788.9 / 150,940 |
| slice | 265.8 / 85,840 | 355.1 / 109,471 | 1263.3 / 243,620 |
| overwrite | 155 / 66,494 | 243.1 / 70,751 | 817.3 / 162,778 |
| append | 248.2 / 87,981 | 313 / 101,920 | 837.9 / 219,885 |
| dense | 200.4 / 74,795 | 586.4 / 103,330 | 834.6 / 220,579 |

## What remains uncovered

[The phase map](phases.mjs) assigns each of the eleven public boundaries a contract, opposing control and required phases. Only the seven §7.1 groups enter the pilot. The six full programs remain later acceptance work. A mapping does not certify that the future observation exists.

The incumbent cannot exercise the new D26 gap algebra, D30 rejection model, D31 API, D32 typed transfer or D33 policies and reports. The companion controls expose current dispatch, rejection and metadata behavior. They cannot establish future compiler transport or command ordering on a saved view. The public probes cannot prove actual retirement and deep counter restoration, allocation categories, bounded wakeups, replay-free contribution evidence or internal proof sharing. Keep those measurements and the private controls for the phases in the plan. Reproduce the healthy workloads on the same host and set budgets before evaluating a candidate.

In feedback cases such as `repeat-cut-1-ok`, `key-set-end` and `release-one-3-flat`, inspect `K.release`. The harness checks the required answer before supplying K and marks a manual rescue if it was unavailable. The final state of a rescued run cannot establish independent progress. L0 still has to test actual causal dependencies.

No oracle, adapter or replacement engine is part of this freeze. Use the [fresh review prompt](../../docs/prompts/array-phase-0-review.md), then the [cleanup and archive verification prompt](../../docs/prompts/array-cleanup-and-private-archive.md) and the separate [implementation-order discussion](../../docs/prompts/array-restructure-after-phase-0.md).
