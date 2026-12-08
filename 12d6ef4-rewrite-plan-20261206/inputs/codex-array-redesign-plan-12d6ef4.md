# Array architecture audit and redesign plan

**Recommendation. Prototype a replacement for the code that decides which captured Array placements a reader can observe.** Give an operation one description of its successful mapping, failure outcomes and prescribed writes. Use it from the moment the operation is issued, while its receiver is pending, and after the result has a layout. Keep the current storage and publication machinery as the first integration target. A full Array rewrite is a live option if those layers prevent the replacement from eliminating the old decisions.

The baseline is commit `12d6ef46926fe7c8d61454c6a71da090fa8515a6`, “Fix Array search lifetimes, reversed reads and concat error detection.” I audited an isolated Git snapshot, verified its 420 tracked files against their committed blobs, and replayed the public probes there. Working-tree files were excluded. This is a design audit and proposed work. The two findings below reproduce on the snapshot. Other entries identify code to preserve or questions for a trial. The runtime boundary and existing Array contracts govern the comparison. [Commit][commit] · [Runtime contract][data] · [Array method contract][spec]

## Why change the architecture now?

| Committed revision | `src/array-*.js` | Array files plus `src/iterate.js` | All JavaScript in `src/` |
| --- | ---: | ---: | ---: |
| `45d3c016`, earlier structural rewrite | 9,133 | 9,460 | 18,031 |
| `fed9068` | 12,562 | 12,964 | 22,102 |
| `12d6ef4`, audited revision | 13,326 | 13,728 | 22,929 |

These are physical source lines including comments and blanks. The 21 Array-named files account for 58.1% of production JavaScript. The last two commits alone changed 15 of those files, adding 954 lines and removing 190. Line counts locate the cost. The reason to redesign is visible in the code. A reversal has an orientation in `mappedSequence`. Published range membership translates that orientation again. An operation awaiting its receiver has a third route that groups reversal with sorting and forwards only whole-membership evidence. The choice of route changes whether a positional query can finish while its input is held. [Sequence mapping][mapping] · [Range membership][membership] · [Unpublished calls][precall]

Previous consolidation did buy something. A shared splice cut removed independent calculations for the successor and removed result. One recorded 480-edit shrinking history reduced width work by 96.4%. The same report found that unconditionally sharing spans for physical storage with managed children nearly doubled parent additions on its 160-step workload. Those are historical measurements, worth preserving as controls. A rewrite that makes one-slot copies scan a whole Array or reindexes every child would give back real gains. [Earlier rewrite and measurements][prior] · [Work contract][bounds]

## What the snapshot actually does

### 1. Reversal loses the location of a certain Error before publication

Issue a Complete concat with an unresolved first argument and the final argument `[7, E]`, where E is a Cascada poison. If concat succeeds, E is last for every prefix length. If the held argument rejects or the combined length overflows, access through the concat result encounters the root Error. A deep Boolean query on the last element can already answer `true`. After reversal the same proof applies to the first element. An ordinary value read and an exact Error query can still depend on the prefix.

| Observation while the prefix is held | Required | Observed |
| --- | --- | --- |
| `hasError` on `concatResult.at(-1)` | `true` | `true` |
| `hasError` on the whole reversed copy | `true` | `true` |
| `hasError` on `reversed.at(0)`, indexed path `[0]`, or `reversed.slice(0,1)` | `true` | Pending |
| `hasError` on the adjacent healthy slot | Pending, since concat can fail | Pending |
| `getErrors` on `reversed.at(0)` | Pending, since the cause depends on concat | Pending |

A minimal replay from the snapshot root, with Node 24 in module mode, prints `true pending` and then `true`.

```js
import * as r from "./src/index.js"

const ctx = { execution: new r.Execution(), errorContext: "reversal audit" }
const hold = value => new r.Chain(value, ctx, r.CHAIN_MODE.Complete)
const call = (chain, method, args) => hold(r.run(chain, [], method, args, ctx, {}))
const status = chain => r.hasError(chain, [], ctx)
const checkpoint = value => Promise.race([value, new Promise(ok => setImmediate(ok, "pending"))])

const prefix = Promise.withResolvers()
const error = r.createPoisonError("last slot", ctx)
const joined = call(hold([]), "concat", [prefix.promise, [7, error]])
const reversed = call(joined, "toReversed", [])
const first = status(call(reversed, "at", [0]))
console.log(await checkpoint(status(call(joined, "at", [-1]))), await checkpoint(first))
prefix.resolve([])
console.log(await first)
```

I mirrored the program to put E at the known front, used all three receiving modes, and exercised observational `reverse`, `toReversed`, the direct `reverse!` result and its mutated receiver. I released the held input with an empty prefix/suffix, an overflowing sparse Array, or a rejection. In all **72 combinations** the corresponding point and one-slot slice missed the early answer. All final Boolean answers and selected causes matched the appropriate completion. A permanently open prefix could therefore keep the query pending. The pinpointed loss is in `observeArrayCallInput`, before the normal receiver evaluator can use its orientation. Sort legitimately exposes weaker positional information. [Handoff dispatch][precall] · [Normal reversal][mapping] · [Required reductions][reductions]

### 2. A single overwrite can prove failure without naming a survivor

Use `[child, child]` with one shared child containing poison, pass it through a Complete `concat(pendingTail)`, then call `with(pendingIndex, 0)`. Every successful replacement leaves at least one erroneous **position**. An invalid index, failed concat, or capacity failure gives a root Error. The Boolean is certain even though neither original position individually has to survive. Two Errors inside **one** removable child have different semantics.

| Source prefix and replacement | Both controls held, observed | After the tail delivers `[]`, index still held | After index 0 |
| --- | --- | --- | --- |
| `[child, child]`, replace with `0` | Pending, should be `true` | `true` | `true` |
| `[child, 0]`, two causes inside `child`, replace with `0` | Pending as required | Pending | `false` |
| `[0, 0]`, replace with E | Pending, should be `true` | `true` | `true` |

I checked all three receiving modes and final indexes 0, 1 and 9, giving **27 combinations**. Exact diagnostics remained pending at both held checkpoints. The implementation already counts erroneous positions correctly once it reaches `prepareWithArguments`. Before then its handoff forwards untouched source ranges and misses both the overwrite bound and the replacement. This gives the prototype a second obligation beyond coordinate translation. [Overwrite rule][withspec] · [With preparation and counting][withcode] · [Position counting in the query][count] · [Handoff dispatch][precall]

There are also cases with **no original erroneous element**. I checked `a!.splice(pendingStart, 0, "x")` on a Complete Chain holding a sparse Array of length `0xffffffff`. A valid start makes growth fail. A failed start supplies its own Error. Both the receiver and direct result already answered `hasError = true`. Both exact queries waited, then returned the capacity Error or the original start Error as appropriate. This existing behavior is a positive control for an implementation of the general rule. [Capacity and fallback contract][alternatives] · [Splice decision][splice]

The three committed suites for Error handoff, captured intervals and argument demand also passed on this archive, **132 tests**. They check neighboring obligations. The first two tables report separate public-API probes. This audit establishes the checkpoint discrepancies above. Full release verification belongs to an implementation candidate. [Handoff tests][handofftests] · [Interval tests][intervaltests] · [Argument demand tests][demandtests]

## What the tree should know

The unit of reasoning should be **a question about a captured version**. For a Boolean Error query, ask whether every admissible completion makes that query encounter an Error. The cause, position, or failed branch can differ. An Error in a guaranteed, visible survivor supplies one proof. The overwrite count and the full-Array splice supply two more. An optional or overwritten Error proves nothing until its selection or another sufficient fact is known. A healthy answer needs the whole relevant membership frontier closed, including any control that can introduce failure. Exact collection follows the causes actually selected. Shallow status, reading a value, running a cursor body, and publishing a mutation each ask a different question. [Method facts and progress][reductions] · [Search completion][searchcontract]

Keep these dimensions independent. A single “known / unresolved / failed” tag for an element loses information on even a one-slot Array.

| Fact about the captured operation | States or questions the audit must distinguish |
| --- | --- |
| Access and scope | Valid, conditional whole-Array/ancestor blocker, certain blocker. A deep Boolean can be proved while value access still waits. An earlier holder retains its own version. |
| Width, membership and position | Lower/upper and exact width. Excluded, possible or guaranteed occurrence in the requested window. Count multiplicity. A guaranteed occurrence can have an unknown rank or source index. |
| Selected placement | Outside the Array, hole, present `undefined`, present value, or a selection whose presence or source is pending. Front and rear coordinates refer to the same captured extent. |
| Value and Error role | Ready or pending payload, ordinary payload poison, repairable own flag over retained data or a hole, permanent structural Error. Own status can hide another Error. Deep child failure and root failure have different consumers. |
| Certainty and diagnostics | Failure may be irrelevant, possible, certain with cause pending, or known exactly. A supported query-reflection failure belongs to its observation. Each required cause keeps its producer, kind and source. |
| Effects and lifetime | Prescribed write or proved no-write, pending receiver publication, separate returned value and required effects. Record who last needs a width, range, placement, cause, or callback snapshot. |

**Give every reader the same mapping.** A producer describes runs of captured placements, joins, windows from either end, orientation, sparse-to-dense conversion and contributions selected by a control. It refines this description as inputs arrive. Trial the following three internal operations against real readers before settling their signatures.

| Reader operation | What it must deliver |
| --- | --- |
| Ask for exact extent or membership of an index in that extent | A synchronous answer when the relevant count is known, otherwise a question attached to the captured numeric fact. An exact count needs no repeated notifications for intermediate bounds. |
| Capture a point or window from either end | Its source selection, presence and status as they become available, with independent protection for the surviving input. A singleton window and a point must select the same placement. |
| Visit occurrences within the capture | Guaranteed occurrences or runs with multiplicity, coordinate bounds and rank on demand. Distinguish a temporarily empty pass from a closed membership frontier. A shared range has one geometric meaning for point, Boolean and eventual exact readers. |

The consumer owns its wait and releases it through the existing operation lifetime. A shape-only question retains payload solely while classification can still change its answer. One example is the length of `[p].flat(1)` while p can deliver either a scalar or an empty Array. [Shape and content lifetimes][shapefacts]

For splice with source A, normalized start s, removal d and inserted sequence X, the successor is `A[0:s] ++ X ++ A[s+d:L]` and the removed result is `A[s:s+d]`. Both use the same captured s and d. A reverse flips orientation. A fill replaces a window with a repeated placement. An overlapping `copyWithin` replaces a destination with a window of the **pre-write** source. A resize restricts the old sequence or appends holes. Reusing these transformations for presence, width, points and bounded Error membership is worthwhile. Preserve shared internal normalizers and the relation between the two sides of a cut. Distinct application argument positions keep their documented independence even when they contain the same Promise. [Control identity and normalization][controls] · [Fixed range replacement][fixed]

**Let the method declare validation, fallback and effects.** A splice-like edit describes a finished arrangement. Comparator demand, an irrelevant rejected bound, the fallback for a failed start, and the failure owed by the direct call each come from the issuing operation. Declare those decisions once and expose their consequences through the mapping. For `a!.splice(failedStart, 0, X)` starting from `[A]` below capacity, Complete blocks the receiver and preserves its data for repair. Sequential flags survivors whose intended indexes are uncertain. Unordered can expose healthy `[A, X]`. The mutating result still owes the start failure. One cut serves these outcomes only if the description includes its failure and write rules. [Family semantics][spec] · [Fallback contract][alternatives]

Use bounded proofs required by the contract, including interval exclusion, common selectors, threshold counts and alternatives that cover every outcome, such as failed-start or successful-start overflow. Enumerate possible completions in the small independent oracle. Production can use the documented conservative waits beyond the required reductions. [Common reduction rules][analysis]

**Represent holes centrally and consume them according to the operation.** On a one-slot capture carrying a flagged hole, sparse `slice` preserves absence and the flag. `toReversed` creates a present `undefined` with that flag. `flat(0)` drops the hole. `indexOf(undefined)` skips it, while `includes(undefined)` must account for its blocker. Copying a clean hole over a flagged absence clears status and can change write identity. Centralize the placement transform, multiplicity and transfer of status. The family chooses which of these facts it consumes. [Sparse data and occurrence roles][sparse]

### What the first cutover should retire

| Decision repeated today | Proposed single owner and deletion test |
| --- | --- |
| `sliceEvidence` composes bounds before publication. `mappedSequence` and `ArrayRegion.observeMembership` interpret windows on available sequences. | Put coordinate translation on the captured mapping. Remove the migrated slice/reverse cases from `observeArrayCallInput`. The same endpoint proof must reach a point, an indexed path and a restricted range across the handoff. [Early range projection][earlyrange] · [Sequence mapping][mapping] · [Range membership][membership] |
| `capturedConcatRanges` builds an index of pending operand widths for evidence. `concatenate` later joins the captured contributions for the value. | Trial one set of operand extents and relative windows from preparation through publication. Retain a separate numeric index only if its last-use or work advantage is measured. Reject a design that captures all operand payloads just to locate one range. [Concat preparation and application][concat] · [Pending range index][concatindex] |
| `inspectWithPositions` enumerates different storage forms to answer the same overwrite bound. The earlier handoff can only project source ranges. | Declare “at most one old position removed” at the method. Supply the number of erroneous old positions in the requested window through the occurrence reader. Count aliases by position. Inspect the replacement separately when it is guaranteed to be in that window on success. Retire the storage-specific enumeration in the method when all three overwrite rows and the dense early-stop work control pass. [With proof][withcode] · [Per-position query][count] |

## Module decisions to test

| Area on the snapshot | Recommended disposition and the case that decides it |
| --- | --- |
| `array-layout`, `array-sequence`, `array-region`, `array-failure-observer` and the Array projections in `error-evidence` | **First replacement candidate.** Retain balanced fixed spans, restricted sharing and the generic delivery of pending Error evidence. Move the interpretation of joins, windows, orientation and bounded overwrite into one captured mapping. Retire the corresponding method-name branches, second range compositions and region case analyses as their consumers migrate. The two public findings must pass on either side of receiver publication. [Fixed layouts][fixed] · [Published membership][membership] · [Evidence transport][transport] |
| `array-width`, `array-length`, `array-append` and `enter` | **Keep the numeric machinery provisionally.** A threshold reader, an exact length, and a still-open issuer have distinct completion conditions. Share the count formula of each edit. Test length assignment and index growth, shrinking history, and a nested push-only entry that can still issue work. A shape-only reader releases discarded data as soon as its required classification is complete. [Threshold questions][width] · [Entry producer][append] |
| `array-splice`, `array-interval`, `array-layout-methods` and structural dispatch in `array-methods` | **Rewrite the structural family evaluators against the candidate in groups.** Cover endpoints, `concat`, `slice`, `with`, both splices, both reverses, `fill` and `copyWithin`. Keep one cut or overwrite decision for payload transfer, membership and write reporting. A mutating splice owes removed placements. An observational splice returns the transformed copy. Compare a same-coordinate no-write, a prescribed length write, and a flagged-hole write. [Splice cut][cut] · [Interval selection][interval] · [Ready edit paths][edit] |
| `array-occurrences`, `array-insertion-ranks`, `array-search` and `iterate` | **Share occurrence discovery and window eligibility.** Keep the rank index if history measurements justify it. `includes` can finish on an eligible match before its index is exact. `indexOf` and `lastIndexOf` owe the winning index and directional precedence. An empty discovery pass can leave possible candidates. A shared threshold belongs to the search, each pending comparison owns its use, and an issued pull survives cursor closure. [Search][search] · [Threshold ownership][ranks] · [Cursor capture][cursor] |
| `array-flat-stream`, `array-flat` and `array-ancestry` | **Keep a dedicated discovery producer.** Let it emit common runs, deferred contributions and structural markers. Preserve finite-depth cyclic expansion, active-ancestry checks for unlimited depth, repeated aliases and the point where holes disappear. Compare finite and open paths on the same captured graph and measure huge repeated prefixes before replacing either algorithm. [Finite expansion][finite] · [Streaming discovery][flat] |
| Sort in `array-methods`, `join`/`toString` and `language-conversion` | **Isolate the consumers and reuse their current preparation and effects where justified.** Sort demands a comparator or keys only when needed, stages its permutation and can fail the whole result in every mode. Join demands its separator only at length two or more. A Symbol is healthy data but can fail required text conversion. Share input selection, range capture and early failure delivery. Keep callback execution, cause collection, stable ordering and coercion at their causal boundaries. [Sort preparation][sort] · [Text conversion][text] |
| `array-view`, `array-remap`, `array-sequence-layout` and region publication | **Preserve storage specializations with measured benefits.** Native sparse copying, borrowed backing and symbolic spans must consume the same selected placements. Test descriptor throws, aliases, cycles, parent/key publication, optional counters, retirement and re-entry. A numeric reader, a historical point, and a published child need different protection. Delete a storage path only after measuring its replacement on its original workload. [Storage decisions][prior] · [Operand retention][ownership] · [Publication][publication] |
| `array-invocation` and the Array-facing paths in `run`, property versions, observations, mutations and export | **Keep the kernel boundaries.** Feed each one the appropriate projection. Separate receiver successor, direct result, write identity, diagnostics and native effects. Trace `hasError`, `getErrors`, shallow `isPoisoned`, repair, point writes/deletes, `poisonPath` and `appendMissingOutput` here. Check exact kernel-Promise handoff versus a new native Promise, and preserve execution-local ordering and attribution. [Method completion][invoke] · [Query work][count] · [Pending-result handoff][transport] |

## How to audit a class of bugs to closure

For each special handling, record its operation and reader, the captured version, rule and source location, independent expected result, first divergent checkpoint, opposite control, last owner, and work bound. Mark each entry **share**, **keep specialized**, **remove**, or **open**. Record the semantic or measured reason for a specialization, the superseding rule for a removal, and the missing evidence for an open entry. Make this inventory before adding another production branch.

| Cross these dimensions for each applicable rule | Include |
| --- | --- |
| Producer and consumer | All three producer modes and all three receiving modes where they can differ. Exercise observation, mutation, receiver successor, direct result, temporary/retained holder, nested path and explicit broader scope where applicable. |
| Input and representation | Fixed dense/sparse source, borrowed prefix, symbolic region, open tail, pre-existing and later overrides. Tag equal values at different positions, repeat a child alias, and distinguish holes, `undefined`, flags, markers and ordinary payload poison. |
| Schedule and reader | All ready, synchronously delivering thenable, independently held native inputs, fulfillment or rejection in both orders. Issue a reader before refinement, a fresh reader after it, each alone and both together. Hold one irrelevant input throughout the checkpoint. |
| Public observation | Point from either end, bounded and whole ranges, width, ordered/unordered pull, search, shallow/deep Boolean, exact causes, export, write identity and repair. Check an older holder and an independent sibling after a later write. |
| Scale and release | Small explicit examples, large sparse runs, native limit and logical count cap, tiny graph with growing command history, zero/one/many readers and a held unrelated input during GC. Account for the actual result size. |

For each populated cell answer five questions.

1. What would the all-ready program select, validate, write and return in issuance order, including its failed controls? Which outcomes are genuinely independent?
2. At this checkpoint which facts agree across every admissible completion? Which does the contract require the consumer to use now, and which may it defer? Name a completion that changes each legitimately pending answer, or the precise permitted conservative wait.
3. Can the proof produce a false positive by admitting an overwritten Error, or a false negative by dropping orientation, multiplicity, status or a failing alternative? Check both directions with a neighboring healthy case.
4. Who owns the selection, shared threshold, operand and exact diagnostic after each transition? Can the last reader release it while another branch stays pending? Can an earlier capture still complete after retirement or supersession?
5. Which other producers and consumers ask for the same fact? Replay the reduced witness across that family, and change one condition to make the previous answer wrong. A lead is covered when every applicable cell has evidence or a documented contract exception. Record uncovered cells explicitly, then investigate the next rule.

## Work sequence and future goal prompts

Use a new pinned candidate for each implementation trial and keep this commit as the comparison point. If development has moved, replay the witnesses first and record any changed result. Each quoted prompt is a separate future task. Make the scope decision at the end of step 3, before spending on the remaining migrations. If a full replacement wins, develop the coupled families on an isolated branch and cut over at the proven boundary.

1. **Inventory and independent model.** Produce the special-handling inventory above. Start with the tagged sparse forward model in the splice reference. Extend a small all-ready evaluator independently of production selectors, using native Arrays for matching healthy semantics and explicit Cascada rules for modes, failure, identity and repair. Enumerate bounded completions in the model to distinguish unsound answers, missed required progress and permitted waits. Exit when the model detects a reversed coordinate, a conflated alias/position, a flagged hole treated as clean, and a skipped required write. [Splice reference][reference] · [Existing arithmetic probes][probes]

   > Audit Array rule ownership on the pinned revision. Deliver the per-family matrix, an independent small oracle and paired public witnesses for each confirmed class. Include the two handoffs in this plan, a healthy counterexample for each, and the full-Array splice control. Leave production code untouched.

2. **Prove the proposed interface in isolation.** Compare extracting shared projections from the current sequence against a fresh implementation using the same oracle. Start with concat, orientation, a one-slot window and one overwrite. Add a shared splice cut and an overlapping sparse copy as stress cases. Prove that point and singleton-window results agree, reversal translates endpoints, an overwrite removes exactly its authorized occurrences, and a width-only observer releases unused contents. Exercise failure and fallback before declaring the prototype ready for a public route.

   > Build a standalone trial of the captured mapping interface. Show the smallest interface that serves values, bounded Error questions and occurrence counts through an unpublished predecessor. Compare it with extraction from the existing code. List which branches each design can delete and which questions still need method-specific facts.

3. **Pilot through the real handoff.** Run the preferred design through Complete concat, both reverse forms, `at`, an indexed path, `slice` and `with`, including the mutating receiver and direct result. Link the same facts through pre-dispatch handoff, receiver preparation and published access. Limit speculative inspection to facts whose type, selection and failure scope are established. Keep the existing fatal guards, supported reflection boundaries and cause producers. Run old and candidate builds on separate executions. A live comparator, getter or native effect must execute only as prescribed.

   > Integrate the smallest complete public slice that passes both checkpoint tables. Show which duplicate projections disappeared and compare size, work, retention and independent progress with the baseline. Include an exact collector and a healthy neighboring reader held across the same gate. Return a decision on local extraction, structural replacement or a wider rewrite.

4. **Migrate structural operations and writes.** Move each family with all its readers. Handle splice and endpoints together where they share a cut, then slice/fill/copyWithin, direct writes and length changes, and open append/entry. Integrate capacity at the command that can cause loss, including existing structural tail markers, the native length limit `0xffffffff` and logical cap `Number.MAX_SAFE_INTEGER`. Exercise all mode handoffs, superseding writes and ordered repair. Remove superseded paths in the same change as each cutover.

   > Migrate the named structural families using one mapping per issued operation. Preserve fallback, hole roles, receiver/direct-result distinctions, write identity and the ready physical paths that earn their cost. For each family, supply a deletion list, the observable behavior or measured work bound that each exception protects and measured history bounds.

5. **Migrate the other consumers on their own contracts.** Move occurrence/rank discovery, iteration and searches together if they require the same capture interface. Trial sort/text preparation and flat discovery separately. Fold any duplicate geometry into the mapping. Preserve specialized comparison, native callback, ancestry and exact diagnostic behavior. Close each class with its full set of applicable readers before moving on.

   > Audit and migrate search, iteration, sort, conversion and flat one family at a time. For each, identify the shared selection fact, the earliest legal result, pending effects, and the last consumer of each retained value. Demonstrate a short circuit and an opposite case that must wait. Keep or replace each specialized algorithm on its own evidence.

6. **Choose scope and qualify the candidate.** Count production lines across all of `src/`, independent implementations of each rule, remaining method-name branches outside family evaluators, and surviving fallback paths. Compare physical descriptor visits, range and width work, dispatched callbacks, peak live records and release at issuance, settlement and retirement. Reuse the committed 120/240/480 historical lookup workloads, deep-history fixtures, sparse limits and GC controls. Run ordinary and instrumented suites, affected fault challenges and the repository’s scaled campaigns on the selected stable revision. Record exact revision, settings, seeds, coverage gaps and independent review results. [Work bounds][bounds] · [Scaling instructions][checks] · [Review policy][review]

   > Compare the baseline, the integrated candidate and any remaining alternative against the same semantic, progress, work and lifetime evidence. Recommend the smallest architecture that owns every required rule once. Where the evidence favors replacing the entire Array subsystem, give the joint cutover boundary, deletions and a tested rollback point.

**Decision rule.** Choose local extraction if the existing sequence can serve the two handoffs, a correlated splice and an overlapping sparse overwrite while retiring their duplicate projections. Choose a standalone structural replacement if that proof needs a different representation but it can publish through the existing view, ownership and operation boundaries. Favor a **full Array-subsystem rewrite** if independently migrating families repeatedly requires synchronizing two authorities for the same captured fact, and a wider end-to-end pilot eliminates that duplication while passing the same checks. In that case replace the tightly coupled mapping, region reader and producer integrations together, preserve validated specialized algorithms, and keep the old revision executable for comparison and rollback. A lower line count is a useful result. The acceptance evidence is a rule with one owner, the required public answers at the right checkpoints, and bounded work through the last reader’s release.

[commit]: https://github.com/geleto/cascada-chain-resolution/commit/12d6ef46926fe7c8d61454c6a71da090fa8515a6
[data]: https://github.com/geleto/cascada-chain-resolution/blob/12d6ef46926fe7c8d61454c6a71da090fa8515a6/docs/data-limitations.md
[spec]: https://github.com/geleto/cascada-chain-resolution/blob/12d6ef46926fe7c8d61454c6a71da090fa8515a6/docs/array-method-specification.md
[mapping]: https://github.com/geleto/cascada-chain-resolution/blob/12d6ef46926fe7c8d61454c6a71da090fa8515a6/src/array-sequence.js#L578-L687
[membership]: https://github.com/geleto/cascada-chain-resolution/blob/12d6ef46926fe7c8d61454c6a71da090fa8515a6/src/array-region.js#L525-L750
[precall]: https://github.com/geleto/cascada-chain-resolution/blob/12d6ef46926fe7c8d61454c6a71da090fa8515a6/src/array-failure-observer.js#L138-L203
[prior]: https://github.com/geleto/cascada-chain-resolution/blob/12d6ef46926fe7c8d61454c6a71da090fa8515a6/docs/array-structural-rewrite.md
[bounds]: https://github.com/geleto/cascada-chain-resolution/blob/12d6ef46926fe7c8d61454c6a71da090fa8515a6/docs/work-bounds.md#controlled-array-work
[reductions]: https://github.com/geleto/cascada-chain-resolution/blob/12d6ef46926fe7c8d61454c6a71da090fa8515a6/docs/array-method-specification.md#2-closed-fact-and-query-vocabulary
[withspec]: https://github.com/geleto/cascada-chain-resolution/blob/12d6ef46926fe7c8d61454c6a71da090fa8515a6/docs/array-method-specification.md#5-endpoint-and-copying-families
[withcode]: https://github.com/geleto/cascada-chain-resolution/blob/12d6ef46926fe7c8d61454c6a71da090fa8515a6/src/array-methods.js#L215-L369
[count]: https://github.com/geleto/cascada-chain-resolution/blob/12d6ef46926fe7c8d61454c6a71da090fa8515a6/src/observations.js#L21-L160
[alternatives]: https://github.com/geleto/cascada-chain-resolution/blob/12d6ef46926fe7c8d61454c6a71da090fa8515a6/docs/array-method-specification.md#4-fallback-preserves-the-semantic-bounds
[splice]: https://github.com/geleto/cascada-chain-resolution/blob/12d6ef46926fe7c8d61454c6a71da090fa8515a6/src/array-splice.js#L320-L455
[handofftests]: https://github.com/geleto/cascada-chain-resolution/blob/12d6ef46926fe7c8d61454c6a71da090fa8515a6/test/array-error-handoff.test.js
[intervaltests]: https://github.com/geleto/cascada-chain-resolution/blob/12d6ef46926fe7c8d61454c6a71da090fa8515a6/test/array-interval.test.js
[demandtests]: https://github.com/geleto/cascada-chain-resolution/blob/12d6ef46926fe7c8d61454c6a71da090fa8515a6/test/array-argument-demand.test.js
[searchcontract]: https://github.com/geleto/cascada-chain-resolution/blob/12d6ef46926fe7c8d61454c6a71da090fa8515a6/docs/data-limitations.md#search-completion
[controls]: https://github.com/geleto/cascada-chain-resolution/blob/12d6ef46926fe7c8d61454c6a71da090fa8515a6/docs/array-method-specification.md#3-unknown-lengths-and-shared-controls
[shapefacts]: https://github.com/geleto/cascada-chain-resolution/blob/12d6ef46926fe7c8d61454c6a71da090fa8515a6/docs/array-layout-implementation-findings.md#1-separate-semantic-facts-from-owned-contents
[earlyrange]: https://github.com/geleto/cascada-chain-resolution/blob/12d6ef46926fe7c8d61454c6a71da090fa8515a6/src/array-failure-observer.js#L49-L136
[concat]: https://github.com/geleto/cascada-chain-resolution/blob/12d6ef46926fe7c8d61454c6a71da090fa8515a6/src/array-methods.js#L492-L707
[concatindex]: https://github.com/geleto/cascada-chain-resolution/blob/12d6ef46926fe7c8d61454c6a71da090fa8515a6/src/array-region.js#L26-L59
[fixed]: https://github.com/geleto/cascada-chain-resolution/blob/12d6ef46926fe7c8d61454c6a71da090fa8515a6/src/array-layout.js#L28-L120
[analysis]: https://github.com/geleto/cascada-chain-resolution/blob/12d6ef46926fe7c8d61454c6a71da090fa8515a6/docs/array-iteration-technical-analysis.md#3-small-common-reduction-rules
[sparse]: https://github.com/geleto/cascada-chain-resolution/blob/12d6ef46926fe7c8d61454c6a71da090fa8515a6/docs/array-method-specification.md#10-sparse-data-occurrence-roles-and-queries
[transport]: https://github.com/geleto/cascada-chain-resolution/blob/12d6ef46926fe7c8d61454c6a71da090fa8515a6/src/error-evidence.js#L35-L150
[width]: https://github.com/geleto/cascada-chain-resolution/blob/12d6ef46926fe7c8d61454c6a71da090fa8515a6/src/array-width.js
[append]: https://github.com/geleto/cascada-chain-resolution/blob/12d6ef46926fe7c8d61454c6a71da090fa8515a6/src/array-append.js
[cut]: https://github.com/geleto/cascada-chain-resolution/blob/12d6ef46926fe7c8d61454c6a71da090fa8515a6/src/array-splice.js#L468-L504
[interval]: https://github.com/geleto/cascada-chain-resolution/blob/12d6ef46926fe7c8d61454c6a71da090fa8515a6/src/array-interval.js#L552-L702
[edit]: https://github.com/geleto/cascada-chain-resolution/blob/12d6ef46926fe7c8d61454c6a71da090fa8515a6/src/array-layout-methods.js#L23-L86
[search]: https://github.com/geleto/cascada-chain-resolution/blob/12d6ef46926fe7c8d61454c6a71da090fa8515a6/src/array-search.js#L142-L254
[ranks]: https://github.com/geleto/cascada-chain-resolution/blob/12d6ef46926fe7c8d61454c6a71da090fa8515a6/src/array-insertion-ranks.js#L167-L181
[cursor]: https://github.com/geleto/cascada-chain-resolution/blob/12d6ef46926fe7c8d61454c6a71da090fa8515a6/src/iterate.js#L43-L177
[finite]: https://github.com/geleto/cascada-chain-resolution/blob/12d6ef46926fe7c8d61454c6a71da090fa8515a6/src/array-flat.js#L378-L451
[flat]: https://github.com/geleto/cascada-chain-resolution/blob/12d6ef46926fe7c8d61454c6a71da090fa8515a6/src/array-flat-stream.js
[sort]: https://github.com/geleto/cascada-chain-resolution/blob/12d6ef46926fe7c8d61454c6a71da090fa8515a6/src/array-methods.js#L758-L882
[text]: https://github.com/geleto/cascada-chain-resolution/blob/12d6ef46926fe7c8d61454c6a71da090fa8515a6/src/language-conversion.js#L224-L353
[ownership]: https://github.com/geleto/cascada-chain-resolution/blob/12d6ef46926fe7c8d61454c6a71da090fa8515a6/src/array-sequence-layout.js#L12-L86
[publication]: https://github.com/geleto/cascada-chain-resolution/blob/12d6ef46926fe7c8d61454c6a71da090fa8515a6/src/array-sequence.js#L1413-L1492
[invoke]: https://github.com/geleto/cascada-chain-resolution/blob/12d6ef46926fe7c8d61454c6a71da090fa8515a6/src/array-invocation.js#L133-L198
[reference]: https://github.com/geleto/cascada-chain-resolution/blob/12d6ef46926fe7c8d61454c6a71da090fa8515a6/test/array-splice-reference.test.js
[probes]: https://github.com/geleto/cascada-chain-resolution/blob/12d6ef46926fe7c8d61454c6a71da090fa8515a6/test/experiments/array-method-specification-probes.mjs
[checks]: https://github.com/geleto/cascada-chain-resolution/blob/12d6ef46926fe7c8d61454c6a71da090fa8515a6/test/README.md#scaling-generated-runs
[review]: https://github.com/geleto/cascada-chain-resolution/blob/12d6ef46926fe7c8d61454c6a71da090fa8515a6/docs/array-testing-and-review.md#independent-reports-and-the-release-decision
