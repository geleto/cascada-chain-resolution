# Phase 2 Array pilot

The [implementation reference](../../docs/array-engine-architecture.md) covers the target contract. This campaign executes the **pure part of the seven groups** and focused interface experiments. The ordinary package still runs the incumbent. [The handoff](../../docs/array-engine-handoff.md) specifies how to repeat those obligations at the first public candidate boundary. Live effects, live publication, scheduling, installed-provider costs and integration remain unproved by this directory.

## Running

Use Node 24 and the development dependencies at the repository root. Run the long suites separately. Timing and heap observations depend on the machine. The runner uses fresh processes, strict rejections and explicit GC, with the old-space option for the ownership trial. It writes ignored JSON summaries and JSON Lines route receipts to `logs/phase2/`. Every gate run under this runner also writes `logs/phase2/pilot-checkpoints.ndjson` with the timing verdicts. Names select **all** variants of a trial. Omitting names runs all 44, including the public and pure healthy repeats. The short `npm test` smoke checks one moving write across nine view and transport combinations with 36 legal reader orders and 18 open deadlines.

~~~sh
npm run test:array-pilot
npm run test:array-pilot -- gate
npm run test:array-pilot -- composition stored credit validity
node test/array-pilot/routes.mjs
node test/array-worlds/phases.mjs --case insert-Scatter-reject
node test/array-pilot/compare.mjs insert-Scatter-reject --ledger
node --expose-gc --unhandled-rejections=strict test/array-pilot/gate.mjs --ledger
node test/array-pilot/leaves.mjs --table
node test/array-pilot/callers.mjs --table
node test/array-pilot/measurements.mjs
~~~

Use the runner for fault and route checks. Direct CLI invocations give diagnostics. The direct `gate.mjs --ledger` form prints the same rows followed by the totals. Pass a filename after `--ledger` to keep the rows in a separate file. The last three commands print the observer rows, [caller table](CALLERS.md) and [measurements](MEASUREMENTS.md). Measurements read completed trials. Never replace the [prior calibration](baseline.json) with a candidate run. [Budget calculations](budgets.mjs) use the same units on both sides. Review any over-budget sample, slopes, absolute cost and the counts alongside the trial status.

### Independent verdicts

[Phase 1](../array-worlds/README.md#follow-one-id) is the source of IDs, schedules, questions, effects, opposing controls, timing and scripts. [Gate](gate.mjs) reconciles each group against its ID count, model variants, question visits, effects and open deadlines. [Port annotations](../array-worlds/port.mjs) are added after the independent digest. They give a command for the expectation, the transfer references, pilot driver when applicable and the remaining phase assignments. The [250 ID list](../../docs/array-engine-handoff.md#executable-scope) includes live-only observations. No receipt here certifies an unimplemented adapter transition.

- [Ordinary](compare.mjs) runs 126 inputs. [The driver](program.mjs) consumes catalogue commands and supplied outcomes. It constructs its own output bindings and [reader histories](readers.mjs) before inspecting L0 answers. A final rank or moving receipt joins histories. Every checkpoint is compared, including before close. A missing, extra or duplicate legal order fails. Open declarations must be graded. [Isolated](capacity.mjs) handles nine sparse and feedback programs symbolically.
- For 51 future, 16 boundary and 48 release IDs the [comparison harness](decisions.mjs) supplies ID, policy and variant to separate drivers. It checks every named observation, control and refinement. [Moving slots](movement.mjs), [successive edits](twice.mjs), [projection](projections.mjs), [typed uses](typed.mjs), [producer evidence](capacity.mjs) and [lifetimes](lifetime.mjs) model the relevant decision. Host response, external authority, producer facts, receipt, failure disposition and actions are input facts or test harness events. Actual input preparation, weak reachability and host effects are separate probes below. Keep the 48 binding checks distinct from kernel GC.
- `exact` means an owed answer was present and encoded identically. `requiredWait` means the answer would be unsafe. `optional` and `conservative` distinguish an allowed answer from an allowed wait. `sampleMatch` and `sampleWait` are diagnostics with no timing credit. An early answer on an unsafe question, a wrong value or effect, missing field or missed required answer fails immediately. The ledger reports verdicts per checkpoint, question, effect field and variant, with counts for repeated reader visits. Compare every ordering before counting. Keep numeric signed zero, holes, unavailable values, identity and exact diagnostics separate.
- [Route checks](routes.mjs) run before the suite. A loader records the lowering stub before its throw, including caught, deferred and child hits. A [deliberate control](trip.mjs) also executes a real incumbent command. A pure trial rejects incumbent imports. The gate and smoke require entry into lowering, transfer, evaluation and cursor projection. Isolated trials require their designated module without changing hot-loop timings. Only [listed kernel experiments](run.mjs) allow incumbent modules. This is a process-level proof for isolated scripts. Phase 3 must prove the live route per issuance, binding, delayed dispatch, producer query and effect and audit every reachable call.

## Coverage map

Use the [case map](../array-worlds/phases.mjs) for individual claims, [obligations by program](../../docs/array-engine-architecture.md#obligations-by-program) for all §5.6 reductions including non-catalogue witnesses, [method rows](../../docs/array-engine-architecture.md#method-definitions) for every operation and [removals](../../docs/array-engine-handoff.md#removal-and-coverage) for the incumbent claim, replacement and matched workload. These trials test a choice or a bound. The authority for the verdict is the specification with [independent expectations](../reference/array-worlds/README.md).

| Prompt 2 items | Executable evidence | What it distinguishes |
| --- | --- | --- |
| 1–2, 6, 18 | [gate](gate.mjs), [validity](validity.mjs), [replacement](replacement.mjs), [composition](composition.mjs), [decisions-l0](decisions-l0.mjs) | Direct access, copy existence, D12 versus D32, Sort, successful replacement, immediate inverse, fixed zero, compression jump, repeated edits, older versions, partial diagnostics and early answers. |
| 2, 4, 9 | [status](status.mjs), [repair](repair.mjs), [stored](stored.mjs) | E5 real old flags and parents versus target roles, captured D3 transitions, repeated held repair, one appended payload, unchanged indexed coordinates, clipping and repeated repairs. |
| 3, 5, 7–8 | [coordinates](coordinates.mjs), [cuts](cuts.mjs), [histories](histories.mjs), [depth](depth.mjs) | Canonical precision, regrouping losses, guarded reuse, held ancestors, collapse, E1 historical points, E3 multiple inputs, small and deep histories. Provider work is focused simulation, pending full L2 parity. |
| 4–6, 8 | [leaves](leaves.mjs), [reports](reports.mjs), [agreement](agreement.mjs), [evidence](evidence.mjs) | Observer roles, agreement, origins, confirmed and possible terminal causes, retained windows through reversal, insertion and successive cuts, managed inputs versus typed scalars, repair at and across the native limit, close, transitive sharing, containment on and off, chain and requested leaf output sizes. |
| 5–6, 8, 13, 18 | [members](members.mjs), [credit](credit.mjs), [ranks](ranks.mjs), [views](views.mjs) | Signed membership and equality, duplicate occurrences, fields and credit through close, E6 interval cost, retained rank arithmetic, policy-only selection. |
| 5, 8, 17 | [runs](runs.mjs), [scatter](scatter.mjs), [structural-work](structural-work.mjs), [shared pattern inputs](pattern-input.mjs), [patterns](patterns.mjs), [pattern-spans](pattern-spans.mjs) | Compression, seam and interior support, point-local evidence and one combined terminal, inverse gaps, mixed histories and independent owners, Number boundaries, spans and first use on repeated patterns. |
| 6, 8, 17 | [overwrite](overwrite.mjs), [writes](writes.mjs), [directional](directional.mjs), [typing-work](typing-work.mjs) | Overlap and erasure, repeated assignments and rejections, bounded sparse arithmetic, counted suffixes, D31 thresholds, D32 work and search. |
| 8–10, 12 | [expand](expand.mjs), [cycles](cycles.mjs), [ownership](ownership.mjs), [capacity-work](capacity-work.mjs) | Open bounds, selected expansion and finite cycles, real managed parents, repeated references, late proof, independent producer and fixed-selection feedback, discard and GC. E10 is later. |
| 4, 9, 14–15 | [transport](transport.mjs), [blocking](blocking.mjs), [physical](physical.mjs) | Kernel handoff probes with exact Promise, retained uses and writer, service blocking and repair, shared descriptor reads on ready, held-cut and held-value controls. |
| 8, 11, 16–18 | [rope](rope.mjs), [width](width.mjs), [width-kernel](width-kernel.mjs), [dense](dense.mjs), [healthy](healthy.mjs), [public-healthy](../array-cases/run.mjs) | E7 paired arithmetic, counts and time, public substitution, descriptor copying, standalone and incumbent calibration, settled and held charges. |
| 11, 16, 19 | [dependency check](../array-dependencies.test.js), [browser loader](../browser-loading.test.js), [receipts](routes.mjs), [inventory](callers.mjs), [case mapping](../array-worlds/port.mjs) | Imports, loader coverage, absent route, actual fallback, phase assignment and constructor migration. See [handoff](../../docs/array-engine-handoff.md) for all live and later checks. |

Read [the decision record](../../docs/array-engine-decisions.md#phase-2-design-and-pilot) for measured counts, scope limits, exceptions and review. Phase 3 is a separate decision.
