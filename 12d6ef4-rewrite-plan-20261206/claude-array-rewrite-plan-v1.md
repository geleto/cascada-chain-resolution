# Array implementation: rewrite action plan

Snapshot: commit `12d6ef4` (clean tree), cloned to
`C:\Users\Gele\AppData\Local\Temp\cascada-array-audits\12d6ef4-rewrite-plan-20261206\src-clone`.
All counts below come from that snapshot unless dated otherwise. The ordinary suite passes there: 7,723 tests in 5 minutes.

## 1. Verdict

Your diagnosis is correct. The Array implementation has outgrown its architecture. The defects are not random. Most of them come from one fact being interpreted by several independent pieces of code, and each fix adds another interpreter. More patching will not converge, and neither will another incremental consolidation inside the current representation.

**Recommendation: replace the Array evaluation core with one engine. Build it oracle-first and test it standalone before it touches the kernel.** That is your proposed order. Keep the kernel, the determined-layout rope, physical storage and every public test.

1. Freeze the old core: fix only fatal and data-loss defects there, and record every other finding as a catalogue case.
2. Write the Array contract as an executable possible-worlds oracle (L0).
3. Design the engine on paper, with work-bound arguments for every known workload. Bring the contract rules it cannot meet uniformly to you as decisions.
4. Build a naive reference of that design (L1), then the incremental engine (L2). Check L2 against L1 at every checkpoint.
5. Integrate behind the unchanged public API, delete the replaced modules and run the full campaigns.
6. From then on, audit by invariant class, not by random program.

## 2. Evidence from the snapshot

| Measure | Value |
| --- | --- |
| Array source (`src/array-*.js` and `src/iterate.js`) | 13,728 lines in 22 modules, 713 KB. The rest of the runtime is 9,201 lines. |
| Growth | 2,499 lines (Nov 10), 9,460 (Nov 28, structural rewrite `45d3c01`), 13,728 (Dec 6). That is 45% growth since the rewrite meant to consolidate it. |
| Churn since Nov 10 | Array source +16,882 / −5,589 over 72 commits; tests +18,541 / −1,081. |
| Pending representation | A "sequence" is a duck-typed object. About 30 optional variant fields are each read by a different subset of up to 12 modules: `node`, `parts`, `capacityInput`, `mappedInput`, `layoutSource`, `decisions`, `obstructions`, `selectPoint`, `capturePoint`, `rearSource`, `rearCandidates`, `cappedEnd`, `rightAt`, `origins`, `current`, `split`, `padding`, `awaitSelection`, `mirror`, `crop`, `restrictChoice`, and others. Every wrapper must forward every field, for example `mappedSequence` (array-sequence.js:593–688). A fact that one wrapper forgets is lost to every reader behind it. |
| Ready and pending as separate routes | 104 `isPending` branch points. A splice has a ready route (`spliceArray` → `fixedEdit`/`replaceRange`) and a pending route (`spliceSequence`). Point readers use `captureSplicePoint`, which performs its own coordinate case analysis over the same cut (array-splice.js:353–621). |
| Method and mode special cases | 86 method-name comparisons in 8 modules (31 in array-interval.js, 23 in array-failure-observer.js). Mode comparisons appear in 10 modules. |
| A second mapping interpreter | `observeArrayCallInput` (array-failure-observer.js:138–204) and error-evidence.js re-describe, method by method, which predecessor members survive into a result: slice composition, kept prefix and suffix, removed range. This lets `hasError` answer before the receiver resolves. It duplicates what the layout and cut already encode. |
| Fix-induced regressions | Later audits traced regressions to 11 fix commits: `dc515ee`, `a0ab962`, `ac2c07e`, `3f8f77a`, `9242834`, `939afc2`, `ca43a5f`, `146172c`, `43d3365`, `62da2cd`, `920021a`. |
| Defect inflow | 78 repair families by Nov 28 (retrospective). My seven review passes between Nov 29 and Dec 5 alone reported 37 more runtime findings. |
| Source-anchored safeguards | 344 fault hooks in test/safeguards/registry.mjs. Ten had gone stale on the Dec 5 snapshots. |

## 3. Why the defects keep coming

| Defect class (Nov 29 – Dec 5 findings) | Examples | Structural cause |
| --- | --- | --- |
| Stalls and lost wakeups (an early reader waits while a fresh reader answers) | stale `hasError` (`a0ab962`), stale export after a settled hole, three early-reader stalls, reversed-view front reader (`920021a`), `includes` stall (`146172c`), routes chosen at issuance and never re-routed (4 sites) | Each question kind subscribes to the signals its own walker considers relevant: width, selection, layout or region visit. Nothing guarantees that it waits on everything that can change its answer. |
| Quadratic work or OOM through histories | settlement retirement N², reverse! operand spine N², historical point readers N², join-spine rebuild OOM, rear point after push, depth-5000 copyWithin OOM | Each walker traverses history itself. Compression exists separately in each walker (`undecidedCut`, `PointReference`, `mirror`, width runs), not once. |
| Wrong data | windowed copyWithin applied twice (`ca43a5f`), Complete splice loses an inserted payload (`3f8f77a`), shift crop hole, `sort!` undefined result | The same mapping is computed in the layout, the interval selection, the point capture and the evidence, and the copies drift apart. |
| Fatal | stack overflow at about 900 edits (recursive `LinkedWidth` getters), take-split loop, a shared `InsertionThreshold` reused after close | Recursion through history; shared mutable question objects with ad-hoc ownership. |
| Retention | point readers keep excluded operands, interval copies hold their source, Complete crops retain | Each reader closure decides retention itself, rather than deriving it from what the reader can still select. |

The retrospective names the cause: "The weakness is repeated interpretation of one fact" (docs/array-iteration-retrospective.md:91). The Nov 28 structural rewrite tried to fix this inside the existing representation. It removed 97 lines net, but the duck-typed protocol, the ready/pending split, the per-question walkers and the evidence interpreter all stayed. Array code has grown by 4,268 lines since.

## 4. Answers to your questions

**Should we trace the implementation logic rather than find errors with tests?** Yes. Bugs found by random programs say little about how many remain; the retrospective reaches the same conclusion. The alternative is to make each invariant mechanically checkable.
- An executable specification computes, for any small program and checkpoint, what every still-possible outcome gives.
- The engine's own abstract semantics is implemented twice, naively and incrementally, and the two are compared at every checkpoint.

A stall, a premature answer or a wrong value then shows up as a diff instead of waiting to be discovered.

**Has it gone out of hand, or does it just need more work?** It has gone out of hand (sections 2 and 3). More work on this structure adds walkers, and every new walker is another place to lose a fact.

**A checklist, a matrix, a state graph, "what makes an error certain"?** Yes, and that matrix should become the engine's interface. Rows are node kinds (producers), columns are question kinds (consumers), and each cell is one transfer or fold function. Today each cell is implemented ad hoc in some module, and some cells twice: Error proofs exist both as evidence and as region membership. Spec §2 already lists the right fact vocabulary: validity, shape, presence and source selection, guaranteed occurrence, payload availability, status, and prescribed writes.

**Can't we just check whether every value certain to survive is an Error?** That covers most `hasError → true` cases, but the contract has three more shapes:
1. **Disjunctive position.** No single occurrence is certain, but every candidate for one position is obstructed. In spec §6, `[A,E,F,Z].copyWithin(1,0,p)` puts E or F at index 2, so `hasError` is true before p settles. In §10, Sequential `splice!(failedStart, pendingCount, X)` obstructs every old position under every count.
2. **Certain failure with an unknown cause.** Examples are a failed control in Complete mode and certain capacity overflow (§4, §5).
3. **Certain whole-result failure.** An example is failed required sort preparation (§7).

`false` needs the converse: every possibly present member is certainly healthy, and no pending control can add a structural Error (§2). One rule over one engine covers all of these. `hasError` is true when one of these holds:
- every possible candidate for some position is obstructed, failure outcomes included;
- some occurrence is certainly present and certainly poisoned;
- the root certainly fails.

No separate evidence system is needed if the node graph exists from issuance, including when the receiver is itself a pending Array result. Map that pending result Promise to its node.

**Is the tree universal? Errors, holes, length, reverse?** For determined Arrays, the existing rope (array-layout.js:35–121) already is.
- Leaves carry presence, status and role.
- Branches carry error, poison and skip summaries.
- `join` and `restrict` cost O(log n).

The pending side is not universal. Sequences, widths, selected layouts, regions, occurrences, intervals and open appends are eight representations of "a layout that depends on unresolved facts", and each has its own questions.

In the new engine:
- **Holes** are already leaf facts. A flagged hole is status on an absent placement. All hole logic should move into the leaf folds.
- **Length** is the root extent. A length write is an edit.
- **Reverse** is an orientation flag on a piece. A rear coordinate becomes the linear form `len − 1 − r`. That one form replaces the `back` flag and the `rightAt`, `cappedEnd`, `rearSource`, `rearCandidates`, `rearMasks` and `rearWindow` fields.

**Is the universal splice-like operation enough? Why are there special cases?** It is enough for the 13 structural methods, length writes and removed results (section 5.1). Each one's output is a concatenation of pieces: a predecessor range, an inserted rope, a repeated placement, or holes. The piece boundaries are expressions over the method's controls and the predecessor length.

The special cases exist because the universal form currently exists only for determined edits (`replaceLayoutRange`, `fixedEdit`). Every pending form is method-specific (`spliceSequence`, `IntervalSelection`, slice selection, `OpenAppend`), and every question re-derives it. Make the piece form symbolic and the special cases disappear.

Five things do not fit the piece form: flat, whose output depends on element classification and ancestry; sort, a permutation known only after comparisons; concat argument classification; open issuers with an unknown append count; and capacity. These become node kinds with their own internal algorithm that answer the same questions.

**Are your tree ideas sound? Rewrite from scratch with clear definitions, and test it before porting?** Yes, with three amendments:
1. The tree is the easier half. The harder half is answering questions incrementally within work bounds: which facts a question waits on, how it wakes, how decided history collapses, and what it retains. Design those together with the tree, not after it.
2. Build the oracle before the engine.
3. Budget the contract. Some required early answers may cost more than they are worth. Find them during design, with evidence, and decide.

**Should the same thinking apply to the other areas?** Yes.
- The cursor, searches, join, export and Error queries become question kinds.
- Flat and sort become node kinds.
- Physical storage executes determined edits as a fast path of the same mapping.
- The kernel adapter becomes the only publication point.

**Is a full rewrite justified?** Yes for the evaluation core, which is about 11,500 of the 13,700 lines (section 5.4). The better architecture cannot be retrofitted. The current pieces depend on the duck-typed sequence protocol, and that protocol is the problem. Keep what is already sound (section 5.4).

## 5. Target architecture

### 5.1 Engine

The engine is pure. It touches the kernel only through a small port.

**Facts.** The kernel's placements: value or pending producer, presence, own status and role. **Controls** are captured inputs in one of three states: pending, value, or failed(cause). Each control has exactly one subscription point and delivers in FIFO order through the existing continuation helper.

**Node kinds (producers).**

| Kind | Produces |
| --- | --- |
| `Rope` | literals, imports and every decided result (the existing span/branch rope) |
| `Edit(pred, pieces, controls)` | `push pop shift unshift splice toSpliced slice with fill copyWithin reverse toReversed`, length writes, indexed write and delete, removed results |
| `Concat(parts)` | `concat`. Classifying each part as Array, scalar or failed root is a control. |
| `Open(pred, issuer)` | push-only entries and open appends with an unknown count |
| `Capacity(pred)` | logical-count clipping at MAX. MAX is injectable, so the models and tests can use MAX = 2…6. |
| `Flat(pred, depth)` | `flat`. Keep the finite-depth word algorithm. |
| `Sort(pred, comparator)` | `sort`, `toSorted`. Keep preparation and the stable sort. |

A piece is one of `Pred(from, to, orientation)`, `Insert(rope)`, `Repeat(placement, count)` or `Holes(count)`. The `Edit` carries a `dense` flag, an effect expression (prescribed writes and identity) and, for each control, the method's fallback valuation and status overlay by mode.

| Method | Pieces (N is the predecessor length; S, E, T, D, I are normalized controls) |
| --- | --- |
| splice / toSpliced | `P[0,S) ++ Ins ++ P[S+D,N)`; the removed result is `P[S,S+D)` |
| fill | `P[0,S) ++ Repeat(X, max(0,E−S)) ++ P[max(S,E),N)` |
| copyWithin | `P[0,T) ++ P[S,S+K) ++ P[T+K,N)` with `K = max(0, min(E−S, N−T))` |
| with | `P[0,I) ++ X ++ P[I+1,N)`, dense, with index validity as a root condition |
| slice / pop / shift | `P[S,max(S,E))` / `P[0,max(N−1,0))` / `P[min(1,N),N)`, plus a one-slot removed result for pop and shift |
| push / unshift | `P ++ Ins` / `Ins ++ P` |
| reverse / toReversed | `rev(P[0,N))`; toReversed is dense |
| length = n | `P[0,min(n,N)) ++ Holes(max(0,n−N))` |

**Coordinates.** Use integer linear forms over symbols (predecessor length, normalized controls), with min, max and clamp at normalization points. Within one `Edit` the evaluator is exact: a guard is a difference of two boundaries, evaluated after cancellation over the box of possible symbol values, splitting min/max regions where needed. For example, for `[A,B].toSpliced(1,k,X).at(-2)` the suffix guard reduces to `1−D ≥ 2`, which is impossible, so B is never a candidate. Today that correlation is handled by hand-written special cases (`beforeInsertion`, `guaranteedOldWindow`, `selectedExtent`, the rear fields).

Across edits the evaluator may over-approximate; spec §3 permits this outside the required reductions. The design must show that every required reduction is either within one edit or covered by a named composition rule.

**Question kinds (consumers).** `Point(i, front|rear)`, `InRange/Length`, `Window(a,b)` (copies and export), `Members` (must/may occurrences), `ErrorProof` (Boolean), `ErrorCollect`, `Search(key, from, dir)`, `Text(sep)`, `CursorStep(mode, window)`, and `Retention`.

**Evaluation contract.** `evaluate(question)` returns either an answer or the exact set of blockers: the controls and placements whose settlement could change the answer.
- A parked question re-evaluates only when one of its blockers changes, and it resumes from its parked frontier.
- **Invariant:** a parked answer equals a fresh evaluation. Shadow mode checks this in every test run.

**Work.**
- Decided nodes collapse into Ropes.
- Edits that are decided relative to one undecided ancestor compose into one piece list over that ancestor.
- Identical questions on the same (node, coordinate) are shared.
- Threshold questions keep the existing `WidthQuestions` power-of-two runs.
- All history traversal uses explicit worklists.
- Every operation reports engine counters.

**Retention.** A source range is held only while it is in the may-set of a live question or an unfinished publication. Narrowing a may-set releases the rest.

**Modes.** There is one evaluator. The mode is a parameter to the failure fallbacks (flags, survivors or root failure) and to the publication gating. poison-policy-plan.md §1 already says "All modes use one captured-layout engine". The implementation diverged from that.

### 5.2 Kernel adapter

- **Dispatch** builds nodes at issuance, including over a pending receiver that is a known engine result. A registry from pending result to node replaces `_pendingErrorEvidence`.
- **Publication** goes into ArrayView, backing and placement versions, all kept. The Complete gate becomes the question "can the root still fail?".
- **Leases and COW** derive from retention sets. Operation owners close their questions.
- **Fast path.** When every control is ready, execute the `Edit` directly on physical storage. It is the same piece list with two executors (rope and native), tested for equivalence.

### 5.3 Clients

The cursor (`iterate.js`), searches, `join`/`toString`, export, `getErrors` and `hasError` ask engine questions. They own only their completion rules: the ordered obstruction, unordered exactly-once delivery and credit, the directional first match, and terminal reporting.

### 5.4 Fate of each module and line budgets

| Modules | Lines | Fate |
| --- | ---: | --- |
| array-sequence, -sequence-layout, -region, -occurrences, -insertion-ranks, -append, -interval, -splice, -layout-methods, -failure-observer, -width, error-evidence | 7,879 | Delete. Replaced by the engine and adapter. The `WidthQuestions` run structure moves into the engine. |
| array-methods, array-search, iterate, array-flat, array-flat-stream | 3,605 | Rewrite as dispatch and clients. Keep sort preparation and its algorithm, and the finite-flat word algorithm. |
| array-layout, array-view, array-length, array-remap, array-invocation, array-ancestry | 2,394 | Keep. The rope core moves into the engine; storage stays in the adapter. |

| New component | Budget (lines) |
| --- | ---: |
| Engine core: nodes, expressions, evaluator, questions, collapse, retention | ≤ 3,000 |
| Method piece definitions and fallbacks | ≤ 1,000 |
| Flat node | ≤ 900 |
| Sort node | ≤ 600 |
| Kernel adapter, including the ready fast path | ≤ 1,500 |
| Clients: cursor, search, text, queries | ≤ 900 |

Together with kept storage, the target is about 9,500 Array lines, against 13,728 now. The main gain is one interpretation per fact, not the line count. A component that exceeds its budget needs a written justification in the design document. Adding a node kind or question kind needs your decision.

## 6. Verification architecture

| Layer | What it is | Role |
| --- | --- | --- |
| **L0**: executable contract | A concrete model run across every possible world of the still-pending inputs, over small domains (injectable MAX) | Safety oracle. It is also the upper bound on progress: a fact may publish only when every world agrees. |
| **L1**: naive abstract reference | The engine's abstract semantics recomputed from scratch at every checkpoint, with no caching | Defines precision exactly; carries the required-reduction witnesses |
| **L2**: production engine | Incremental and work-bounded | Must equal L1 in answers and blockers at every checkpoint |

| Invariant | Check | Catches |
| --- | --- | --- |
| Soundness: no answer before every world agrees, and the value equals theirs | L1 against L0 on exhaustive small programs; L2 through parity | premature answers, wrong values |
| Required progress | catalogue witnesses on L1, L2 and the runtime | stalls on required facts |
| Parity: L2 answers and blockers equal L1's | shadow mode (`CASCADA_ARRAY_SHADOW=1`) under every suite | stale parked questions, lost wakeups, routes chosen at issuance |
| Work | engine counters against per-workload budgets; growth-exponent fit | quadratic work, OOM |
| Stack | history depth 10,000 in every phase and settlement order | recursion fatals |
| Retention | heap oracle: a source is collectable exactly when it is outside every live may-set | leaks, premature release |

**Class-driven audit method:**
1. Reduce the finding.
2. Name the violated invariant and the matrix cell or cells.
3. Write a generator for that cell across node kinds × question kinds × modes × pending kinds × settlement orders.
4. Fix the cell.
5. Rerun the class generator to exhaustion.
6. Only then continue looking elsewhere.

With one implementation per cell, a fix applies to every route through that cell.

## 7. Phases

| Phase | Output | Exit criteria |
| --- | --- | --- |
| **0. Freeze and harvest** | Freeze policy; `test/array-cases/` catalogue and runner; INVARIANTS.md | Every spec example and every safeguard has a case or a documented reason; audit witnesses are imported; current-runtime results are recorded. No src changes. |
| **1. L0 oracle** | `test/reference/array-worlds/` | Healthy worlds match native Arrays (≥1M mappings, sparse and aliased); all-ready runs match the runtime (≥10k programs); every catalogue disagreement is adjudicated by you. |
| **2. Engine design** | `docs/array-engine-design.md`, a single-edit prototype, the contract-cost table | Answers every design question in prompt 2. Prototype candidate sets match L0 for all 13 structural methods at N ≤ 5. Work arguments cover every canonical workload. Independent review is done and your decisions are recorded. |
| **3. L1 reference** | `src/array/reference.js`, small and readable (≤ 1,500 lines) | Zero soundness violations against L0 (exhaustive to depth 3, all methods × modes × pending kinds × settlement orders); every required witness passes; precision report delivered. |
| **4. L2 engine** | `src/array/` engine, standalone | Zero parity diffs against L1 on ≥100k generated programs; work and stack budgets met at N up to 10,000 in forward, reverse, shuffled and interleaved settlement; line budgets met. |
| **5. Integration and cutover** | Adapter, clients, flat and sort nodes; old modules deleted | Ordinary and instrumented suites, the scaled campaigns at 1,600 seeds, publication pairs, ownership and lifetime fixtures, and the catalogue through the public API against L0 all pass with shadow parity on. Array lines are within budget. |
| **6. Hardening** | Class-driven audits, then two independent clean passes | Two complete clean passes on one unchanged revision |

Phases 3 and 4 can overlap once the design is frozen, and the adapter design can start then too. Do the cutover on a branch; main keeps the frozen old core until phase 5 passes. Cut over all methods at once. A partial cutover would mean two engines sharing publication.

## 8. Knowledge transfer: what must survive

- **Contracts.** AGENTS.md; docs/array-method-specification.md; iterate-plan.md §1–§13; poison-policy-plan.md; docs/array-view.md; docs/work-bounds.md; the Array parts of docs/data-limitations.md.
- **Public tests.** 40 `test/array-*.test.js` files (16,258 lines) and the rest of the suite. These run unchanged.
- **Array fixtures.** 25 files in `test/fixtures` (history depth, pending history, excluded point, region memory, sequence lifetimes, range work and others). These are public and stay.
- **Safeguards.** The 344 `guards` sentences form an invariant catalogue, and their witnesses are public tests. The fault edits are source-anchored and die with the old code. Rebuild the registry from the engine's invariants at cutover.
- **History.** docs/array-iteration-retrospective.md (78 families, regression routes), docs/array-interaction-audit.md, and docs/array-structural-*.md.
- **Audit witnesses.** `C:\Users\Gele\AppData\Local\Temp\cascada-array-audits\*\` (`report-*.md`, `witness/`, `probes/`), including the oracles uo4 (early versus fresh), the checkpoint unanimity oracle, and the retention and scale probes.
- **Design probes.** `test/experiments/` (method-specification, contract and layout probes).

## 9. Risks and stop rules

| Risk | Mitigation |
| --- | --- |
| The contract asks more than a uniform engine can give | Find it in phase 2 with witnesses and decide then, not after implementation. |
| Cascada waits during the rewrite | The public API does not change. Main keeps the frozen core, so Cascada integration can continue against it. |
| Second-system effect | Line budgets; the node and question kinds are fixed in the design; adding one needs your decision. |
| Work bounds harder than expected | Phase 2 work arguments and the prototype come before phase 4; the counters are part of the engine API. |
| Kernel-integration lifetime bugs | The adapter is the only publication point, retention derives from the engine, and the existing lifetime fixtures still apply. |
| Losing hard-won cases | The phase 0 catalogue; the cutover gate requires every case to pass or be adjudicated. |

**Stop and re-plan if:**
- L1 cannot meet a required reduction without a method-specific special case;
- L2 cannot match L1 within budget on a canonical workload;
- the adapter needs more than a handful of route-specific exceptions.

## 10. Decisions for you

1. **Direction.** Rewrite the evaluation core on a branch, oracle-first. Recommended.
2. **Freeze.** Fix only fatal and data-loss defects in the old core; everything else becomes a catalogue case. Recommended.
3. **Spec disputes.** L0 will expose places where the documents disagree or are silent. You adjudicate each one from the smallest program, recorded in `docs/array-engine-decisions.md`.
4. **Contract cost audit (phase 2).** For each rule: keep, demote to "may wait", or drop. The table will carry each rule's measured code and defect cost. Candidates already discussed earlier (re-costed here, not re-proposed) are:
   - Boolean evidence across operations before the receiver resolves;
   - per-slot capacity causes in streaming modes;
   - early Unordered membership under pending structural controls;
   - Sequential positional flags.
5. **Cutover scope.** All methods at once. Recommended.

## 11. Goal prompts

Each prompt is self-contained. Before starting, copy this plan into the repository as `docs/array-rewrite-action-plan.md`. Every prompt assumes the following shared rules.

> **Shared rules.** Read AGENTS.md, docs/array-method-specification.md, iterate-plan.md, poison-policy-plan.md and docs/array-rewrite-action-plan.md first. Work on branch `array-engine`. Never weaken or delete an existing test to make progress. Bring any contract ambiguity to the user as the smallest program, the competing observable outcomes and the clauses involved; do not guess. Record decisions in docs/array-engine-decisions.md. Report the exact commit, the commands run, the seeds and the counts for every claim.

### Prompt 0: freeze and harvest

```text
GOAL: Capture every hard-learned Array behavior as implementation-independent programs, so the rewrite cannot lose them. Do not change src/.

1. Define a program format under test/array-cases/:
   - initial Arrays: labeled payloads, holes, present undefined, own flags, structural markers, aliases;
   - the Chain mode;
   - ordered commands: method, args as literals or control ids, mutation or observation;
   - controls: pending, value or reject(cause); a settlement schedule including "never";
   - checkpoints after given deliveries, each listing observations: value with holes, length, hasError, getErrors kinds and causes, data after repair, identity change, host effects, and pending versus settled with must-progress, must-wait or may-wait.
2. Harvest cases from:
   (a) every example in docs/array-method-specification.md, iterate-plan.md, poison-policy-plan.md, docs/array-view.md and docs/work-bounds.md;
   (b) the 78 families and regression routes in docs/array-iteration-retrospective.md, plus docs/array-interaction-audit.md and docs/array-structural-*.md;
   (c) each entry of test/safeguards/registry.mjs: keep its guards sentence and witness test names;
   (d) the witnesses and report-*.md files under C:\Users\Gele\AppData\Local\Temp\cascada-array-audits\*\.
   Tag each case with its source and the contract clause it exercises.
3. Write a runner that executes cases through the public kernel API on the current runtime. Record failures as known; do not fix them.
4. Write test/array-cases/INVARIANTS.md: the deduplicated guards sentences, grouped by fact kind (spec §2) × producer method × consumer question.

DONE WHEN: every spec example and every safeguard maps to at least one case or has a written reason; audit witnesses are imported; the runner reports per-checkpoint results on the current runtime; INVARIANTS.md exists; src/ is unchanged.
REPORT: case counts by source and clause, current-runtime failures, and clauses that no case covers.
```

### Prompt 1: L0 executable contract

```text
GOAL: Implement the Array contract as a possible-worlds oracle (L0). For any small program and checkpoint it returns, for each observation, either a unanimous value across all still-possible worlds or "undetermined".

1. Pure model under test/reference/array-worlds/, independent of src/:
   - slots with presence, payload label, own status and cause, and role (ordinary, structural, marker); length;
   - all 22 controlled methods; indexed writes, deletes and length writes; repair; the three Chain modes;
   - failure fallbacks (spec §3–§4, poison-policy §2) and Complete root gates;
   - capacity with an injectable MAX; dense versus sparse;
   - write-based identity (spec §5–§6) and prescribed writes;
   - removed results and scalar results;
   - search, at and join results; intrinsic Error sharing (spec §2);
   - sort and flat semantics, including cycles and failed depth.
2. Controls take finite domains: every normalized value reachable from the captured lengths, plus failure. Enumerate worlds with pruning. Make settlement order a parameter, and check that observations do not depend on it.
3. Validate:
   (a) healthy worlds against native Arrays on at least 1M random mappings, sparse and aliased;
   (b) all-ready programs against the current runtime on at least 10k generated programs;
   (c) every case in test/array-cases.
   List each disagreement with the clause and the competing outcomes, for user adjudication.
   Power-check by mutation: break 10 model rules one at a time and show that a check fails for each.

DONE WHEN: (a) and (b) show zero unexplained diffs; every catalogue disagreement is adjudicated and logged; the mutation power check passes; the model runs a depth-3 program over all worlds in under 1 s.
REPORT: model size, coverage per method × mode × failure kind, the adjudication list.
```

### Prompt 2: engine design

```text
GOAL: Write docs/array-engine-design.md, a complete design for one Array evaluation engine as outlined in docs/array-rewrite-action-plan.md §5, and prove it feasible with a prototype and work arguments before any production code.

The design must answer:
1. Node algebra: exact definition of Rope, Edit, Concat, Open, Capacity, Flat and Sort; their controls, fallback per mode, effect and identity facts, and direct results; the piece list for every method; how indexed writes, deletes and length writes enter.
2. Coordinates: the expression language; normalization (spec §3); the exact single-edit procedure; cross-edit composition and its approximation. For every required reduction in spec §2–§10, show which rule delivers it.
3. Leaf facts and summaries: presence, payload or pending producer, own status, role; how holes, flagged holes, markers and dense projection fold.
4. Every question kind: definition, fold, completion rule, blocker set, retained may-set, and mode differences. Derive hasError true and false from the general rule in plan §4.
5. Incremental evaluation: parking, waking, resuming from the frontier, sharing identical questions, ordering against FIFO continuations and synchronous re-entry (AGENTS.md Promise Continuations).
6. Collapse and compression, with a work argument and expected counters for each canonical workload:
   - history depth 5000 in all phases and settlement orders;
   - H historical point readers with reverse settlement, suffix and mixed shapes (docs/array-iteration-robustness.md);
   - concat chains with early hasError;
   - an open concat with crops at both ends;
   - fill and copyWithin histories with pending payloads and selectors;
   - pending-start splice chains at the front and end;
   - reverse! mixed with splice!(-1,k);
   - N shift!/pop! over N pending payloads;
   - s = s.concat(s) repeated;
   - sparse length 2**32-1;
   - each quadratic or fatal found in the audits listed in the plan.
7. Retention: may-sets, release points, and interaction with leases, COW and pending publication.
8. Capacity and the virtual tail; MAX as a parameter.
9. Flat and Sort as node kinds reusing the existing finite-flat word algorithm and sort preparation.
10. Cursors: occurrence identity under sharing, exactly-once Unordered delivery, window credit, terminal status; the Sequential obstruction rule.
11. Kernel port: the exact kernel functions used; publication; gates; leases; the pending-result-to-node registry that replaces error evidence.
12. Ready fast path: executing an Edit on physical storage, and the equivalence test against Rope execution.
13. The deletion list and line budgets (plan §5.4).
14. A contract-cost table: every rule the uniform engine cannot meet without a special case, with its witness, cost, and options for the user.

Prototype: a standalone evaluator for Edit with Point, InRange and Members questions over interval-valued controls. Compare its candidate sets with L0 for all 13 structural methods, N ≤ 5, front and rear indexes, every control domain and failure. Report exact, conservative (sound but weaker) and unsound counts; unsound must be zero.

DONE WHEN: every question above is answered; the prototype report shows zero unsound results and lists every conservative case against the required-reduction list; an independent reviewer (fresh session, review-only) finds no blocking issue; the user's decisions on the contract-cost table are recorded.
```

### Prompt 3: L1 naive reference

```text
GOAL: Implement src/array/reference.js (at most 1,500 lines). It computes every question's answer and blocker set from scratch, from the node graph and the current control and placement states, exactly as docs/array-engine-design.md specifies. No caching and no incrementality.

1. Build node graphs from the public method semantics, without kernel publication. A small harness supplies controls and placements.
2. Soundness against L0: run exhaustive small programs to depth 3 over all methods × modes × pending kinds × settlement orders (including never). L1 must never answer when L0 says undetermined, and its answers must equal L0's.
3. Required progress: run every must-progress case in test/array-cases on L1.
4. Precision report: the fraction of L0-unanimous facts that L1 delivers, by method, question and mode, with the conservative cases listed.

DONE WHEN: zero soundness violations; every required witness passes; the precision report is reviewed with the user. Any required case that L1 misses is a design bug: fix the design document first, then the code.
```

### Prompt 4: L2 production engine

```text
GOAL: Implement the incremental Array engine in src/array/. It must match L1 exactly and meet the work, stack and line budgets. Kernel integration comes in prompt 5.

1. Implement the collapse, composition, parked questions, shared questions, iterative traversal and retention from the design.
2. Engine counters per operation: nodes built, node visits, question evaluations, wakeups, collapses, retained ranges.
3. Shadow parity: after every delivery batch, every parked and answered question must equal L1, answers and blockers alike. Run at least 100k generated programs mixing all node kinds, modes, failures and settlement orders.
4. Work: run every canonical workload from design §6 at N = 500…10,000 with forward, reverse, shuffled and interleaved settlement, with and without readers. Fit growth exponents and compare counters with the design's expected values.
5. Stack: depth 10,000 in every phase.
6. Retention: a standalone heap check that each source is collectable exactly when it leaves every live may-set.

DONE WHEN: zero parity diffs; every workload is within its budget and exponent; no stack overflow; the heap check is clean; line budgets are met or justified in the design document.
```

### Prompt 5: integration and cutover

```text
GOAL: Route every controlled Array method, query and cursor through the new engine behind the unchanged public API, and delete the replaced modules (plan §5.4).

1. Adapter: dispatch at issuance, including over pending receivers via the pending-result-to-node registry; publication into ArrayView, backing and placement versions; Complete gates; leases and COW from retention sets; operation-owner closure.
2. The ready fast path executes Edits on physical storage. Test equivalence with Rope execution on every method.
3. Re-host flat, sort, search, join, export, getErrors, hasError and the cursor as engine clients.
4. Delete array-sequence, -sequence-layout, -region, -occurrences, -insertion-ranks, -append, -interval, -splice, -layout-methods, -failure-observer, -width and error-evidence. Remove their safeguard faults and rebuild test/safeguards for the engine's invariants: one removable line per invariant, each with a failing public witness.
5. Verify with CASCADA_ARRAY_SHADOW=1 as well as without it:
   - ordinary and instrumented suites;
   - all scaled families at 1,600 seeds and all eight conflict shards;
   - publication pairs, the ownership model, and the depth, work and lifetime fixtures;
   - test/array-cases through the public API against L0 at every checkpoint.

DONE WHEN: everything passes with zero shadow diffs; the deleted modules are gone; Array src is within the line budget; a frozen candidate is handed to independent review.
```

### Prompt 6: class-driven audit (repeatable)

```text
GOAL: Audit the integrated engine one invariant class at a time, exhausting each class before moving to the next. Review only: no edits outside a scratch copy.

Classes: soundness, required progress, parity (stalls), work, stack, retention, mode fallback, capacity, identity and effects, kernel lifetime.

For each class:
1. Build or reuse a generator over node kinds × question kinds × modes × pending kinds × settlement orders.
2. Run it to the stated scale, with a power check by mutation.
3. Reduce every finding, name the matrix cell, and check all routes through that cell.
4. Report and stop the class only when a full run finds nothing new.

DONE WHEN: every class has a completed run with its scale, seeds and power check recorded, and either findings with reductions or a clean result. Two complete clean passes on one unchanged revision close the rewrite.
```
