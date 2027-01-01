# Comparing the Array contracts

The [independent interpreter](../reference/array-worlds/README.md) answers a question about an issued program. This directory joins its answers to the [published programs](../array-cases/README.md), proposals and original receipts. [Decisions and measurements](../../docs/array-engine-decisions.md) explain the revisions, verification domain, counts, work review and remaining checks. The production paths still use the incumbent contracts.

## Reproduce the checks

Use Node 24, the installed development dependencies and the Git history from the repository root. The [live replay setup](../array-cases/README.md#historical-inputs-and-live-replay) calls for a separate, detached checkout at `4699554a4582add923812ea3fd562e1e221cd980` with its own modules. Copy `test/array-cases/` from `036764f` there, including the evidence. The branch now shares a stricter reader comparator with the L0 checks. The detached replay keeps the original runner and comparator. Keep the tests and sources from the original checkout intact. Give the harness its absolute path as a single argument.

```sh
npm run test:array-worlds -- --model
npm run test:array-worlds -- --evidence
npm run test:array-worlds -- --incumbent "C:\Projects\cascada-array-incumbent-4699554"
npm test
```

The three selectors run serially in the combined command `npm run test:array-worlds -- "<checkout>"`. Without a path, the combined command runs the first two suites and announces the skipped live replay. The model and comparison suites are substantial. Allow tens of minutes for the full check on a laptop. Run work and GC tests by themselves.

| Suite | Checks and boundaries |
| --- | --- |
| `--model` | Native insertion tags first, the fixed depth-three timing run, import and independence guards, all reference checks including the native million, both grammar products, then fresh-process mutations. No incumbent is loaded into the oracle. |
| `--evidence` | The frozen manifest, all three original experiments, boundary and auxiliary receipts, the test migration review and the full phase reconciliation. The last pass also executes ordinary, isolated, peer and future comparisons. This reads the committed traces without running the old hazardous large cases. |
| `--incumbent` | Checks the detached revision and tracked source, package and tests. Replays ordinary, host, physical, release and experiment controls. Runs the membership-history suite, 10,000 shared ready programs, 12 controls and 768 nested import runs, strict fill probes at both stack depths and [work controls](work/README.md). The direct fill probe includes a live owner through the first collection. Only the exact pair of known Complete conversion failures can satisfy the separate negative probe. |
| `npm test` | Normal project checks including the [import constraints](../array-dependencies.test.js), short [L0 controls](../array-worlds.test.js) and [boundary lifetime regression](../boundary-lifetimes.test.js). The longer independent campaign above has its own command. |

Ordinary verification never rewrites receipts. A successful comparison means the recorded differences and obligations were reproduced. It does **not** make a known failure a pass, validate a future kernel or select a design. The long-lived Complete `fill!` exception must go before retiring that path. Follow the [migration inventory](migrate/README.md) for incumbent assertions that need different setup or claims when implementations change.

For the separate [pre-pilot architecture checks](../../docs/array-engine-decisions.md#architecture-checks), run `node test/array-worlds/architecture.mjs` on the design checkout. It exercises the existing kernel and a proposed import graph. Run its isolated `--retention` checks separately from the suites. Use `node --expose-gc test/array-worlds/architecture.mjs --retention`. The current graph check verifies landed modules against the frozen baseline before overlaying the remaining proposed edges. Compare the [original counts](../../docs/array-engine-decisions.md#architecture-checks) with the [Phase 2 run](../../docs/array-engine-decisions.md#phase-2-design-and-pilot).

For Phase 2 use [the pilot campaign](../array-pilot/README.md) to compare the seven groups and run the focused experiments. Independent model verification stays separate. The [handoff](../../docs/array-engine-handoff.md) lists the exact IDs and remaining live controls.

## Follow one ID

```sh
node test/array-worlds/phases.mjs --case insert-Complete-front
node test/array-worlds/replay.mjs --case insert-Complete-front complete move
node test/array-worlds/future.mjs report-demand prefix
node test/array-worlds/isolated.mjs --case footer-ready-room ordered direct
node test/array-worlds/boundary.mjs --case release-argument-Complete-overwrite-unused-ok
node test/array-worlds/auxiliary.mjs --case append/producer/Complete/4
node test/array-worlds/codex.mjs --row architecture:5877
node test/array-worlds/mutations.mjs --one gap-tie
```

[The phase report](phases.json) aggregates every ID once overall. Use `phases.mjs --rows` for the full JSON Lines index. The three sections overlap. Each row includes the original source or probe, kind, clause, variant count, observed status, checkpoint names, opposing inputs and feedback. `equivalent` lists alternate expressions of the same claim. The [control links](controls.mjs) compare ordered, direct runs. A contrast names a shared question with different timing or values. Invariance, matching on overlapping questions and having no shared question are recorded separately. A peer can agree with a broken answer. Neither an untested link nor equal projections count as a contrast. The two no-insertion splice cases also run with one inserted item to expose the effect of their start. For future and public boundary cases the control names identify checks on independently constructed inputs within the same trial.

The index separates command lists from integration recipes. Ordinary and isolated entries carry issued commands, modes, routes and checkpoints. Mapped future and boundary cases supply explicit steps, observations and opposing controls from the trial. A group description cannot stand in for a missing program. The [future comparisons](future.mjs) require the stated checkpoint even for a result that was already known at issue. The catalogue keeps the historical ID `ordinal` for the widening grant. It now tests one terminal with moving rank and cause selection. The frozen proposals still describe the earlier behavior. See the [adjudicated declarations](../../docs/array-engine-decisions.md#proposed-answers-and-held-decisions) and the [ordinary overrides](ordinary.json) for the v122 changes.

The frozen command lists still describe the incumbent. Replay the original exact length edits as `resize!` at the [ordinary evidence boundary](ordinary.mjs). Actual property assignments and deletions, including those after a dynamic prefix, test the target name rules. Compare the method result separately from the original issuance acknowledgement. Keep the original case IDs, projections and historical outcomes.

`pilot` specifies the limited Gate A observation. `fullPrograms` carries the original full acceptance obligations. `boundaryClaims` references the public boundary map and its controls. An earlier phase for a boundary does not promote every member to Gate A. `kernel` gives steps, checkpoint and opposing control for a separate open probe, including every mapped program. For the other ordinary cases use their original public scripts and the independently derived answers, preserving final integration in Phase 6. `firstLive` identifies the first candidate kernel comparison, distinct from an earlier prototype or a later work check. No candidate execution is credited here.

Each `--case` and `--rows` entry includes [design annotations](port.mjs). `design.expectation` reproduces the independent check. Resolve `design.rules` relative to [docs](../../docs/). `design.pilot` names the limited driver on assigned IDs. `design.due` assigns the remaining execution checks, including any Phase 3 control. These annotations are added after hashing the original reconciliation and do not enter the oracle or change the selection.

The first CLI above provides an index. Use the command for its kind to see values, effects, bad early proposals and timing. For ordinary and isolated variants the optional view is `ordered`, `prefix` or `complete`. The transport is `direct`, `move` or `select`. The matching legacy roots are Scatter, Stream and Complete. Each fresh Array starts ordered in the target. An explicit selection creates the other two comparisons. This alignment does not import the old recovery policy. For future trials the third argument after ID and view is the optional scenario name. All three views run even where a Phase 0 cursor proposal selects only two.

## Audit differences

Start with the `differences` object of each report. Each group requires an actual discrepancy on its named witness. It gives the clause, a control, phase, explanation, IDs and example receipts. Groups overlap by program. For the entire trace of the **control** use its own `--case`. Every ordinary group has a `contrast` that must have different timing or values on its two direct runs. Use `at` on the witness and `controlAt` when present on the control. Both use `ordered` unless the witness specifies `witnessMode` (`Stream` selects `prefix`). For close, policy selection and the cyclic export, the control uses the same script with the other view. For the Codex experiments use the one-based checkpoint index.

| Report | Expanded evidence |
| --- | --- |
| [ordinary](ordinary.json) | `node test/array-worlds/replay.mjs --rows compression` for all differences in that group. Omit the group for all differing checkpoints. `--case` also prints the original trace, stripped input, complete decisions, legal pull histories, proposals, overrides, effects and feedback. |
| [isolated](isolated.json) | `node test/array-worlds/isolated.mjs --rows feedback` for the fixed-selection cycle. `--index` shows every run, including old omissions and stops. A bounded child evaluates only the pure boundary domain. |
| [boundary](boundary.json) | `node test/array-worlds/boundary.mjs --rows origins` for attribution. `--case` includes the exact real steps to repeat. A separate probe has no comparable old observation. |
| [auxiliary](auxiliary.json) | `node test/array-worlds/auxiliary.mjs --rows` for healthy, physical, historical and companion controls. Keep the companion revision distinct from the kernel revision. |
| [Codex](codex.json) | `node test/array-worlds/codex.mjs --rows` for all original checkpoint claims and their current verdicts, including unchanged observations. |
| [Power](power.json) | `node test/array-worlds/mutations.mjs` verifies baseline and control, loads one changed rule per child, counts its executions in the witness and checks the exact bad result and unaffected opposing result. For a subset, it also reruns a named independent suite and requires the intended assertion to fail. Replays require positive hit counts and the same answers. They leave the source files untouched. |

The [coverage rules](../reference/array-worlds/README.md) distinguish a finite comparison from a runtime verdict. `comparisons` in the ordinary ledger covers the declared experiment. Consult `runtime` for claims about an unrestricted input. Two incompatible feasible completions can rule out a delivery. Agreement on examples alone earns no timing claim. `ungraded agreement` and `ungraded delay` require a proof or a closed domain. A value contradicted by a sample still has a counterexample. Every caller-driven release needs an independently proved deadline. Across the ordinary catalogue, `openDeadlines` counts applicable `must-progress` checks while any raw input remains open. The Gate A programs are a subset. Reconciliation requires a runtime proof on every applicable reader history, for each view and route. The catalogue supplies the checkpoints for that audit. It supplies no answers to L0. Match the [closed and public input families](../reference/array-worlds/README.md#finite-language-for-exhaustive-comparison) before comparing timing. A manual rescue supplies the input after the observation failed to release it.

At each checkpoint compare the **same** issued observation. `late` includes new required answers. `early` identifies an old delivery forbidden by surviving worlds or order. `changed` covers a different result. `allowed delay` leaves both legal timings available. A missing receipt is `unissued` for a due answer and `unobserved` for a wait or optional answer. Missing receipts give no evidence of a pending Promise. Keep retired interfaces, measured actions, physical subscriptions and new fields separate.

The harness checks descriptor keys against the inspected input and verifies increasing counters on each recorded change. Exact trap counts belong to the frozen physical replay. A premature binding can cause the old reader to request another item or metadata before the corresponding target pull can finish. Each surplus pending field must trace back to such a binding on the same reader. It cannot count as an independent agreement on waiting.

A [membership proposal](delivery.mjs) needs a proof for each claimed binding and its checked fields. A sample alone cannot prove a particular value or the final order. Only pull keys can identify bindings. An item containing the string `"bound"` is ordinary data. When [comparing old traces](comparisons.mjs), project the managed handles and Symbol descriptions visible on that route. Keep distinct identities inside L0. Preserve exported record fields and key order, including fields named `kind`, `source` or `causes`. Only diagnostic membership is unordered.

Reader path counts include separate legal next bindings. One history must explain the whole sequence on that reader. Summing the points visited over all such histories is useful for detecting lost coverage, but exceeds the number of distinct public observations. The phase report counts both. For each reader the same checkpoint and field count once across alternative histories. Scalar timing totals, path visits, proposed assertions, checks on the old receipts and independently exercised controls use different denominators. A stopped process supplies no later observations. No total extrapolates an old answer for an unavailable route.

Verify without flags after adjudicating a change. To record updated measurements, use `--write` on the affected report. Regenerate isolated and boundary reports before running `phases.mjs --write`, which also refreshes `ordinary.json`. The ordinary and isolated digests use stable rule names for timing decisions. Recheck the exact witnesses and controls when a digest changes. Keep the old manifest and its evidence untouched. The other ledgers are the [method × view × failure matrix](../reference/array-worlds/coverage.json), [word totals](../reference/array-worlds/words.json), [test and safeguard survey](migrate/README.md) and [progress and lifetime map](work/README.md).

Keep the original receipts and their revision as evidence through migration. At each cutover port the surviving claims to direct comparisons with the new implementation. Retire a replay adapter once every supported observation and work control it owns has an independent successor and the [retirement checks](../../docs/array-rewrite-plan-claude.md) are met. Preserve L0 as the independent reference for those comparisons.
