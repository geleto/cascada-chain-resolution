# Standalone Array sweep after the Claude repairs

Historical report. See the [recovery guide](../../../README.md#standalone-experiments) for the available files and source revisions. Unlinked paths identify original artifacts.

**The sweep found two kernel failures and eight additional stale review-tool entries.** Both kernel failures have verified repairs. All ten repaired fault injections, including Claude’s two, now make their named regression tests fail. Every method in the standalone Array review prompt has an observed checkpoint.

The review input was private snapshot `705eeb721f499a3701a85da9dfa42212b11c3d42`, built from all 418 unignored working-tree files after the Claude repairs. Node.js was v24.14.1. The ZIP preserves the input bytes. The patch applies to that snapshot and contains the fixes made during the new sweep. Both artifacts are outside the project. Snapshot ZIP `array-review-snapshot.zip` · Manifest details and checksum `snapshot.json` · [Sweep fixes](review-fixes.patch) · Review prompt `source/docs/prompts/array-full-sweep.md`

## Findings from the new sweep

### 1. An actual overflow made repeated reversals walk the history at settlement

**Impact.** A held concat followed by N reversals remained cheap to issue after Claude F5 was fixed. When the concat actually supplied a sparse Array of length 0xffffffff, the loss check walked the older reversals separately for each result. At 8, 16 and 32 reversals the first divergence was **116, 424 and 1,616 clipped-edge visits at delivery**. The direct results and indexed values were correct. The one-input opposite, delivering a single item, required zero such visits. The probe counts layout construction as well as clipped-edge visits at issuance, delivery and final reading. [Witness](probes/overflow-history.mjs) · Snapshot phase counts `receipts/oversized-history.txt`

**Program and rule.** Issue `["a","b"].concat(P)`, reverse the resulting holder N times with mutation authority, then deliver P. At the native limit the concat gives its virtual tail permanent markers. The first reverse can lose previously representable data. The second restores the original tail, and every subsequent plain reversal alternates the same two orientations. Each marker keeps its originating Error. This is a fixed compact input and fixed law of motion for every N. The work-bounds contract permits work proportional to the commands and captured output. Capacity rules `source/docs/array-method-specification.md` · Work bounds `source/AGENTS.md#work-bounds`

**Repair.** In `capacitySequence` a sparse reversal of a clipped reversal of a clipped sequence can share its inverse. The endpoint recognizes when projecting that inverse cannot cause another loss. At all three sizes the final run took **three** clipped-edge visits on overflow and six layout derivations at issuance. A write replacing the front marker forces a fresh loss with the new reverse operation’s source context. Densifying a sparse input preserves the newly present undefined slot. Those controls passed for both streaming modes with ready and deferred concat operands. Final counts `receipts/oversized-history-fixed.txt` · [Sparse, dense and overwrite controls](probes/capacity-controls.mjs) · Observed controls `receipts/capacity-controls-final.txt`

### 2. A one-element crop could overflow the JavaScript stack

**Impact.** With a held splice count, repeat `push!(i); copyWithin!(0,1)`, then export `slice(0,1)` before resolving the count. The snapshot’s public operation raised a `FatalError` caused by `RangeError: Maximum call stack size exceeded` at 1,200 edits. Replacing the crop with a point read of the same slot returned the expected value. An instrumented run at only 16, 32 and 64 edits recorded **17, 33 and 65** nested range evaluations for the early front crop. A middle crop and an end-relative point also grew with the history. [Public witness](probes/copy-crop-history.mjs) · Fatal on the ordinary snapshot `receipts/public-crop-before.txt` · Point control `receipts/public-crop-opposite.txt` · Measured depth `receipts/copy-crop-depth.txt`

**Cause and repair.** The initial F6 repair deferred construction of a moving copy window. On the first crop, `knownInterval` synchronously started a new range walk for the next predecessor. The number of logical steps was linear but those nested walks consumed a native stack frame chain. Interval overwrites, moving copy windows and partition refinement now yield their child ranges to the existing synchronous worklist. The three measured readers stayed at depth **two** and returned native-equivalent values at 1,200 edits. This particular stack regression was introduced by the first F6 repair. Claude’s older source stayed at depth one on the same small crop probes and paid quadratic layout work at settlement instead. Fixed depth `receipts/copy-crop-depth-fixed.txt` · Ordinary fixed replay `receipts/public-crop-fixed.txt` · Older-source control `receipts/copy-crop-before-claude-repairs.txt`

### 3. Eight more safeguard entries had obsolete source targets

The snapshot-wide comparison found eight additional stale entries after Claude’s two were repaired. Their Array witnesses cover captured placement release, failed concat argument release, failed sort comparator release, nested Array conversion release, large finite flat depth residue, flat expansion capacity, pending ancestry comparisons and shared-ancestor copy-on-write. Each now injects a fault at the current decision. All 344 registry entries matched source after the changes. The ten affected entries were also exercised under the official fault runner. Snapshot inventory `receipts/anchors-snapshot.txt` · Final inventory `receipts/anchors-verified.txt` · Per-fault outcomes `receipts/safeguards-final.txt`

For concat, simply removing cleanup of a local parts variable left the old test green. The added regression keeps the last Complete concat operand pending after a different operand fails. A prepared child becomes collectible at that checkpoint. A separate holder keeps the same child readable. Removing the real `discardParts` release retained the child and failed the named test. These eight were review-tool defects. The ordinary kernel passed their positive behavior checks. [Collection probe](probes/concat-lifetime.mjs) · Ordinary control `receipts/concat-release-ordinary.txt` · Fault control `receipts/concat-release-fault.txt`

## Claude and Gemini reconciliation

| Claude item | Intake replay and disposition |
| --- | --- |
| F2, copy applied twice | The earlier interval-partition repair already passed all eight delayed truncation schedules and three opposite controls. Early and settled exports preserve the same slots. Gemini’s original early-export witness also passed. Claude `receipts/final-claude-f2.txt` · Gemini `receipts/gemini-1.txt` |
| F3, point read masking a guaranteed Error | Reproduced with a native Promise and an ordered thenable. A point gate selects from the original region. The Boolean Error query now sees that region even when the counter index accounts for the gate separately. A real owning write still masks its slot. The regression makes the query callback the sole producer of the remaining count. Its earlier point still returns the exact Error. Intake `receipts/claude-f3-before.txt` · Final replay `receipts/final-claude-f3.txt` |
| F4, double-reversal search stall | The earlier capacity-suffix subscription repair already settled the early search. The independent event-loop-drain witness recorded true with a healthy execution. Gemini’s lazy flat and open-append probes also completed. Causal replay `receipts/final-claude-f4-causal.txt` · Other schedules `receipts/final-claude-f4.txt` · Gemini flat `receipts/gemini-2.txt` · Gemini open append `receipts/gemini-3.txt` |
| F5, quadratic reversal issuance | Reproduced. The scalar width decides whether a suffix exists before the operation needs its marker provenance. At 32/64/128 reversals of the small input, the old issuance counts were 2,113/8,321/33,025 clipped-edge visits. The fix takes zero. New finding 1 covers the real-overflow outcome. Intake counts `receipts/history-before.txt` · Final counts `receipts/verified-history-counters.txt` · Claude’s sizes `receipts/final-claude-f5.txt` |
| F6, quadratic copy settlement | Reproduced. Whole-layout consumers apply the copy once at the selected length. A fixed front point can use the candidate source’s width threshold, and bounded readers can still use the moving window. At 32/64/128 commands, 783/3,103/12,351 settlement derivations dropped to zero in the no-reader program. An opposite fill route still tripped the counter. New finding 2 covers cropped readers. Before `receipts/history-before.txt` · After `receipts/verified-history-counters.txt` · Claude’s sizes `receipts/final-claude-f6.txt` |
| R1 and R2 | Restored both named injections on the sparse range and copy-marker paths. The retrospective now dates the older 5,000-edit run and identifies the later regression and its new verification. Fault receipts `receipts/safeguards-final.txt` · Retrospective in the review input `source/docs/array-iteration-retrospective.md` |

Claude’s and Gemini’s earlier findings were visible at intake and are credited as learned replays. The first new model and its observations were saved before historical reconciliation. Its initial host-protection assertion used an ordinary Chain for host-owned input. The corrected program uses ContextChain and checks the original imported sparse Array at the end of every run. Prediction `FIRST-PREDICTION.md` · [Program](probes/first.mjs) · Observations `FIRST-OBSERVATIONS.md`

The testing strategy explicitly calls for checking work shifted between issuance, settlement and observation. Retrospective row 45 describes earlier reversal-wrapper history, and the Cascada reviewer’s `copywithin-refinement-exact-width-wait` entry records the early-output behavior retained here. The two new kernel findings are extensions of F5 and F6 with different first divergences and opposite controls. No separate historical recurrence claim is needed. Testing strategy `source/docs/array-testing-and-review.md` · Retrospective `source/docs/array-iteration-retrospective.md` · Cascada reviewer ledger `../../../cascada-code-review/FINDINGS.md`

## Coverage

| Family and public surface | Observed checkpoint and opposite control |
| --- | --- |
| Indexed access and shape | Public indexed export, assignment, deletion, repair and length truncation distinguished a hole from present undefined. A flag on an absent slot survived in a historical capture while the current owner repaired or overwrote it. An imported frozen child survived a later write in every mode. [Family probe](probes/families.mjs) |
| Endpoints, copies and edits | `at`, `push`, `pop`, `shift`, `unshift`, `concat`, `slice`, `splice`, `toSpliced`, `reverse`, `toReversed`, `with`, `fill` and `copyWithin` were observed through direct results, returned copies and earlier/current holders. Native sparse presence and receiver contents were checked independently. The fixed-length first model covered all nine mode handoffs, all four delivery forms and early/late/paired readers. An empty copy was the independence control. First-model receipt `receipts/first-model.txt` · [Seeded cross-mode model](probes/native-model.mjs) |
| Searches, conversion, ordering and flattening | `includes`, `indexOf`, `lastIndexOf`, `join`, `toString`, `sort`, `toSorted` and `flat` were observed. Checks included NaN versus undefined, signed starts, repeated aliased leaves, a deferred back-edge at finite and unlimited depth, comparator throw versus zero required comparisons, sparse versus dense sorted output and imported Proxy accessors. Family results `receipts/families.txt` · Frozen Proxy results `receipts/skip-and-import.txt` |
| Iteration and open entries | Two cursor speeds over nested append issuers, a bounded window, metadata, a later parent push, natural exhaustion, and close with zero or one issued pull. An issued pull retained its original element across close. An Unordered marker produced one skip credit, its exact Error at natural exhaustion, and a healthy following body. [Family probe](probes/families.mjs) · [Skip witness](probes/skip-import.mjs) |
| Failure, publication and ownership | Historical and current point/whole observations, `poisonPath`, `appendMissingOutput`, `hasError`, `isPoisoned`, `getErrors`, repair, and a recording external mutation checked which owner saw which failure. A retained marker survived repair and a replacement superseded it. The imported Array and historical owner preserved their values. Results `receipts/families.txt` |
| Capacity, work and lifetime | A pending contribution ending below or beyond the real native limit, original and new causes, sparse versus dense fallback, measured work at three sizes, ordinary stack replay, and forced GC with a lagging cursor. The cropped-out child collected while the unrelated tail stayed pending. Every mode’s lagging cursor recovered its old value after a write. Existing capacity tests also cover the safe-integer count boundary. Capacity controls `receipts/capacity-controls-input.txt` · GC receipts `receipts/lifetime.txt` · Capacity suite `source/test/array-capacity-layout.test.js` |

Coverage is complete for the prompt’s inventory and six required families. The generated native differential used healthy scalar values and bounded sparse graphs. Failed inputs, cyclic graphs, pending inspections, capacity limits and GC were checked with targeted schedules and repository fixtures.

Three initial probe expectations required correction. An outstanding pull keeps its original result after `return()`. A failed Sequential flat contribution can flag a surviving sibling whose position varied. A Complete missing-output producer can fail at its root, so the marker handoff probe constructs the marker on an Unordered producer and captures it in each receiving mode. The corrected programs passed these contract-specific expectations. Cursor contract `source/iterate-plan.md` · Mode and failure rules `source/poison-policy-plan.md` · [Corrected family probes](probes/families.mjs)

**Implementation paths checked.** Indexed reads capture an ArrayView placement or regional point before export. A later write installs its own placement; the point holder keeps the earlier version. Endpoints, splice, interval copies and concat publish layouts through ArrayRegion. Direct mutation results separately retain their removed values, write decision or capacity failure. Search consumes occurrences through its selected range. Join converts required placements, sort retains prepared records through comparison, and flat retains the current expansion and ancestry through discovery. Each public cursor separately owns unread occurrences, a delivered element owns its captured placement, and an outstanding pull can outlive cursor close. Boolean Error queries can close on guaranteed region membership while exact collection and retained snapshots still own their inputs. The width projection and clipped layout preserve separate capacity and source-cause facts. Dispatch `source/src/array-methods.js` · Region publication `source/src/array-region.js` · Operand release `source/src/array-sequence-layout.js` · Search `source/src/array-search.js` · Conversion `source/src/language-conversion.js` · Flat `source/src/array-flat-stream.js` · Cursor handoff and close `source/src/iterate.js` · Error queries `source/src/observations.js`

## Replay

Run from this report’s directory with Node 24 or newer. The private input checkout is `source`. Relative commands below exercise it without changing it.

```powershell
node --unhandled-rejections=strict ./probes/first.mjs ./source
node --unhandled-rejections=strict ./probes/native-model.mjs ./source 320 0
node --unhandled-rejections=strict ./probes/families.mjs ./source
node --unhandled-rejections=strict ./probes/skip-import.mjs ./source
node --expose-gc --unhandled-rejections=strict ./probes/lifetime.mjs ./source
node --unhandled-rejections=strict ./probes/overflow-history.mjs ./source 8,16,32
node --unhandled-rejections=strict ./probes/capacity-controls.mjs ./source
node --unhandled-rejections=strict ./probes/copy-crop-history.mjs ./source 16,32,64 crop,mid,back
node --unhandled-rejections=strict ./probes/copy-crop-history.mjs ./source 1200 crop --ordinary
node --unhandled-rejections=strict ./probes/copy-crop-history.mjs ./source 1200 point --ordinary
node ./probes/anchors.mjs ./source
```

The ordinary 1,200-edit crop and the registry check expose their respective defects on the saved input. To replay the fixes, supply the project working directory in place of `./source`, or apply `review-fixes.patch` to a separate copy of the snapshot. Every receipt records its working directory and full command. The independent healthy native model used seeds 0 through 319, three Chain modes and five schedules per seed, for 4,800 executions on each tree. Snapshot differential `receipts/generated-model.txt` · Repaired-tree differential `receipts/final-model.txt`

## Verification

| Run | Result |
| --- | --- |
| Clean private review input, all `test/array-*.test.js` tests | 1,937 passed. Receipt `receipts/snapshot-array.txt` |
| Final project, ordinary full suite | 7,684 passed. Receipt `receipts/verified-ordinary.txt` |
| Final project, full suite with publication instrumentation | 7,684 passed. Receipt `receipts/verified-instrumented.txt` |
| Full 5,000-edit depth fixture with the new overflow and early-crop regressions | Passed all routes, including the original fourteen named histories. Receipt `receipts/verified-depth.txt` |
| All ten repaired safeguard entries | Ten witnessed regressions. The ordinary concat lifetime control collected its child and the injected fault retained it. Official report `receipts/safeguards-final.json` |
| Repository Array generator, 1,600 seeds | All 9,600 programs passed across three Chain modes and three harness configurations, for 86,400 executions and zero skips. Programs 0–2399 `receipts/array-seeds-0.txt` · 2400–4799 `receipts/array-seeds-1.txt` · 4800–7199 `receipts/array-seeds-2.txt` · 7200–9599 `receipts/array-seeds-3.txt` |

The four disjoint ranges used `CASCADA_SEQUENCE_SEEDS` and `CASCADA_SEQUENCE_START` pairs (400, 0), (800, 2400), (1200, 4800) and (1600, 7200), running `node --unhandled-rejections=strict test/fixtures/array-sequences.js` from the repaired project. The test’s per-program seed is `(0x2c1b3c6d + Math.imul(programIndex, 0x9e3779b9)) >>> 0`. The saved patch passed `git apply --check` against the clean private snapshot. Verification driver `probes/verify.py`

**No finding from Claude’s review or this sweep requires an implementation decision.**
