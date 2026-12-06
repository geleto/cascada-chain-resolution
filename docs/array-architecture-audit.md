# Architectural audit of the standalone Array

**Decision.** Build a replacement for the shared logic that selects Array occurrences and answers questions about them. Port a vertical slice through the public API before committing to replacing all of Array. The strongest reason is observable today. Two paths to the same captured slot disagree about when its failure is knowable. The code that knows how to reverse a sequence is already present. A second implementation decides which facts can cross a pending receiver and discards the index mapping. Adding the mapping to both places would preserve the cause of the next omission.

**Scope.** I froze the clean working tree at `12d6ef46926fe7c8d61454c6a71da090fa8515a6` on 6 December 2026 with `git archive` and ran the audit against its extracted source on Node v24.14.1. Archive SHA-256 was `18b89f17b66a84b3f1aa47f78e4ef30e5df61131999e4c0f48d59835b2650c67`. The audit covers all 22 controlled methods, all nine mutation forms, iteration and open entries, and their shared graph boundaries. It describes this standalone kernel. The source links name the files as they were on that commit. The plan gives the migration gates and prompts. [Action plan](array-architecture-action-plan.md) · [Language contract](data-limitations.md#logical-arrays) · [Array specification](array-method-specification.md)

## What has grown

Physical lines include comments and blank lines. Counts use tracked `src/*.js` at each revision. The Array column uses the same `array-*.js` predicate at every revision. The separate public cursor, `iterate.js`, adds 402 lines on the audited revision.

| Revision | Array lines | All production JS lines |
| --- | ---: | ---: |
| `45d3c016` earlier structural rewrite | 9,133 | 18,031 |
| `912589bd` earlier review | 12,478 | 21,934 |
| `79ae81ab` | 13,174 | 22,777 |
| `12d6ef46` frozen here | 13,326 | 22,929 |

Array accounts for 58.1% of production JavaScript and 4,193 of the 4,898 lines added since the earlier rewrite. Size alone cannot distinguish necessary semantics from duplication. The architectural warning is that sequence selection, restricted failure observation and occurrence discovery can independently decide which part of a predecessor contributes to an output. Five files inspect the internal `capacityInput` relationship. Four inspect `awaitSelection`. A new sequence form can work for point selection and quietly lose facts for another reader. [Sequence](../src/array-sequence.js) · [Region](../src/array-region.js) · [Occurrences](../src/array-occurrences.js) · [Search](../src/array-search.js) · [Streaming flat](../src/array-flat-stream.js)

The project has already tried several of the proposed simplifications. The method specification already defines a closed fact vocabulary, captures shared cuts, and distinguishes successful results from failure alternatives. The earlier rewrite reduced total production size and tested bounded source retention. Conversely, forcing a single execution route lost 13 progress checks and nine work or lifetime checks. A forced remap also lost a required `fill!` failure. Those outcomes argue for sharing the **meaning of a selection** while permitting several ways to store or consume it. [Method specification §§2–4](array-method-specification.md#2-closed-fact-and-query-vocabulary) · [Previous rewrite](array-structural-rewrite.md) · [Earlier simplification trials](array-iteration-retrospective.md#where-the-design-can-buy-more-correctness)

## What fails, and where

Let `E` be a language Error. Construct a Complete-mode `a = [].concat(held, [E])`, with `held` an unsettled operand. On successful concat, the last slot is E. On a failed concat the root is an Error. This proves the Boolean in either case. The source of the Error, ordinary payload access and successful result publication have different prerequisites.

| Query issued before resolving `held` | Required at this checkpoint | Frozen result |
| --- | --- | --- |
| `hasError(a.at(-1))` | true | true |
| `hasError(a.toReversed().at(0))` | true, same present occurrence | pending |
| `hasError(a.slice(-1).flat(0))` | true, the present Error survives flattening | pending |
| `hasError(a.slice(-1).join())` | true, conversion consumes E | pending |
| `getErrors(a.at(-1))` | wait for the choice between the operand failure and E | pending |

The first divergence can be traced without guessing a schedule. `prepareConcatArguments` captures contributions and their widths. `capturedConcatRanges` can visit a known suffix from the rear before the prefix width is available. `selectedSliceEvidence` uses this for a negative point. An intervening `toReversed` enters `observeArrayCallInput`, where reversal and sort both forward whole-membership evidence. The point restriction is discarded by `projectArrayEvidence(..., wholeOnly)`. Yet the normal sequence evaluator implements the exact reversed mapping in `reversedSequence` and `sequencePoint`. Exact collection rightly waits at both entry points. [Concat preparation](../src/array-methods.js) · [Concat range proof](../src/array-region.js) · [Pending receiver dispatch](../src/array-failure-observer.js) · [Sequence mapping](../src/array-sequence.js) · [Result evidence](../src/error-evidence.js)

The next two leads ask different questions. A one-slot `sliceEvidence` can forward a range and its root decision while dropping flat/text-specific queries. Searches have their own eligibility and obstruction rules. Separately, `inspectWithPositions` already counts distinct erroneous positions on an available receiver. The path through an unpublished receiver forwards prefix/suffix information and loses this count. A fourth lead tested the proposed common point mapping and overwrite rule in a small independent model.

| Public experiment | Programs or route replays | Checkpoints requiring true | Answered early | Still pending | Unexpected early / final disagreement |
| --- | ---: | ---: | ---: | ---: | ---: |
| Known front or rear block through 32 edit/read routes | 5,184 | 1,116 | 468 | 648 | 0 / 0 |
| Eight slot roles through 12 consumers of a one-slot slice | 576 | 294 | 120 | 174 | 0 / 0 |
| One unknown overwrite on a ready or unpublished Array | 96 | 87 | 48 | 39 | 0 / 0 |

A held checkpoint is sampled after runnable microtasks drain and before the unresolved gate is delivered. The last column compares Boolean status and exact final cause as appropriate. These are repeated instances of progress failures. They do not count independent bugs. All programs completed after the supplied inputs arrived. An operand that stays unresolved can make the extra wait unbounded. [Runnable table, schedules and controls](../test/experiments/array-architecture-audit.mjs)

- **Which edits lose position.** Direct points, one-slot slices, slice then point/path, and operand-free concat each proved 36/36 required answers. Each reflected reversal route, including two reversals and both `reverse!` outputs, proved 0/36. Copying into the queried point, growth at either end and the retained neighbor of a splice also gave 0/36 on their corresponding routes. A fixed concat operand, a neighboring `with` or `fill`, and the removed result of `splice!` gave 18/36, with front and back behaving differently. The original error was also moved to each other rank or removed entirely as a negative control. Ordinary and nested Errors, three receiving modes, both ends and three deliveries were covered. The complete per-route table is executable.
- **Which slot role matters.** `at`, whole deep query and each singleton sort answered 30/30 required positives. Each tested flat depth answered 0/24, each string consumer 0/30, `includes(undefined)` 0/18, and each directional search 0/12. A flagged hole is skipped by flat and directional search, yet it can obstruct `join` and `includes`. A record containing E fails a deep query while its intrinsic text conversion can succeed. A Symbol gives the converse for text. The experiment declares each expected role independently and verifies it on the already available receiver before testing the composed path. Sorting a singleton deliberately supplies a non-callable comparator to check that an unused argument stays unused. [Sparse roles](array-method-specification.md#10-sparse-data-occurrence-roles-and-queries)
- **Whether one occurrence must be identifiable.** With two bad positions and one healthy overwrite at an unknown index, at least one position remains bad. This holds if both positions contain the same child. With two causes inside a single removable child, a healthy result is possible. The ready receiver proved every required two-position checkpoint. The unpublished receiver missed 18 of 24 for each of the two-position and aliased-child shapes. It also missed three checkpoints after an index had already excluded the one bad child from replacement. [Existing `with` rule](../src/array-methods.js) · [Query position counting](../src/observations.js)

**Independent design experiment.** A small interpreter answers a point from either end of a span, join, reversal or bounded edge slice. Its unresolved contribution has width `[0, Infinity]`. One rule per constructor answers the same question for every route. Across 1,554 expression histories it decided 16,344 of 21,756 demands correctly against six native completion shapes. The other 5,412 varied across those completions. Sparse reversal and densifying reversal were checked separately. On 5,460 nonempty Arrays of up to six slots, the two-bad-position rule agreed with enumerating every possible single overwrite. These results support the first design step. They leave pending cut arithmetic, capacity, graph ownership, effect ordering and large-history cost to the pilot. [Independent executable model](../test/experiments/array-selection-model.mjs)

## What the tree should know

There are already several structures called on to answer Array questions. The balanced span layout describes **determined geometry** compactly, including repeated placements and holes whose payload/status may still be pending. Its structural counts and density summaries are useful. The sequence composes joins, signed crops, reversals and unresolved choices. Width questions have a dependency index of their own. The occurrence index can enumerate a guaranteed insertion before its exact rank is known. The graph owns the captured placement and its later settlement. A design with one semantic description can retain all these physical indexes. [Span and join](../src/array-layout.js) · [Sequence](../src/array-sequence.js) · [Threshold and cut arithmetic](../src/array-width.js) · [Insertion ranks](../src/array-insertion-ranks.js)

| Fact about one captured version | Who should own it | Question it can answer |
| --- | --- | --- |
| A length expression, its bounds, signed endpoints and shared cuts | Selection geometry, backed by the width index | Is position i in range? Does a cut affect this window? Can a count exceed capacity? |
| Which predecessor occurrences contribute, their multiplicities, possible ranks and orientation | One description of the selection, with a demand-driven occurrence index | Does this member survive? Is it inside this window? Which version supplies the copied slot? |
| Hole or presence, pending presence, structural role, own positional flag, captured payload/version | Captured placement supplies the facts. Selection specifies transfer, densification or fresh insertion | Does the observer skip a hole, see undefined, propagate a marker or visit a child? |
| Successful edit, failing alternatives, affected scope, capacity and open issuers | Producing operation declares the alternatives and affected region once | Could every allowed outcome obstruct this query? Could a later contribution still change a negative answer? |
| Reachable child Error, exact contextualized causes, graph cycles, repair and alias isolation | Existing graph query/version machinery on the selected occurrences | Can deep status finish? Which causes must collection await? What does a historical read see? |
| Writes, authority, direct result, receiver publication, required effects and leases | Invocation, graph publication and operation owner | Did this call publish a fresh identity? Which resource can close now? |

**A useful mathematical test for Error certainty.** Fix an issued operation, its version, an observer and what has settled. Consider the outcomes still allowed by its controls, including failed prerequisites. Boolean `true` is sound if **every** outcome makes that observer encounter an Error. One guaranteed bad occurrence is sufficient. Two other cheap proofs are a lower bound of two bad positions when at most one can be removed, and an exhaustive choice whose branches fail with different causes. The held concat above illustrates the latter. Boolean `false` needs a closed relevant frontier, healthy demanded members and no remaining failure that can affect this query. For example, a healthy, below-capacity Unordered insertion may have unknown order after a failed start yet already give a healthy receiver. Its mutation's direct result can still owe the start failure. Neither the Boolean nor an internal structural count supplies the exact cause, permission to run a body, or evidence that a comparator ran. [Closed reductions and progress](array-method-specification.md#2-closed-fact-and-query-vocabulary) · [Fallback alternatives](array-method-specification.md#4-fallback-preserves-the-semantic-bounds)

The “every outcome” definition is a test oracle for small finite programs. Production can use the declared rules for shared selectors, interval exclusion, exact normalized coordinates, min/max counts, known occurrence membership and method short circuits. General exploration of speculative comparison outcomes would violate the work contract. Track multiplicity in the queried window as needed, capped at the threshold being asked. Counting distinct Error causes instead would fail the aliased-child and single-child controls. A cached deep error bit on a physical backing would also conflate different overlays, captured versions and query roles. [Search completion](data-limitations.md#search-completion) · [Bounds on questions and retention](array-method-specification.md#12-work-and-release-bounds)

### Candidate interface and invariants

Describe a version using a captured span or open contribution, ordered concatenation, an oriented restriction, and a choice guarded by captured controls. A transfer specifies its sparse behavior. A fresh insertion introduces a new placement. A producer supplies its mode-specific failure alternatives and promised outputs. An edit of a fixed range is derived as prefix + replacement + suffix, already implemented by `replaceLayoutRange`. With an unresolved cut those parts share the same normalized decision. A copied source window refers to the immutable predecessor even where it overlaps the destination. Reversal changes orientation. Densification changes presence. Capacity applies to the correct result or region at the command that creates it. [Determined edit](../src/array-layout.js) · [Interval mapping](../src/array-interval.js) · [Correlated splice cut](../src/array-splice.js)

The proposed reader surface has three responsibilities. **Select** an exact point/window or ask about its extent. **Visit** required or possible occurrences under a restriction, with rank bounds, multiplicity, slot role and the still-open frontier. **Observe** a restricted fact, delivering a proved answer synchronously or subscribing to its remaining dependencies under an owner. A Boolean, count threshold or existence question can reuse these without materializing a native Array. Exact cause collection can keep its own traversal frontier. Treat the interface as a candidate. A primitive earns its place only if removing it forces duplicated semantic decisions, loses required progress, or breaks a measured work/lifetime bound.

```mermaid
flowchart TD
    C[Capture predecessor, inputs and scope] --> A[Declare success and relevant failure alternatives]
    A --> Q[Map an observer's demand to captured occurrences and guards]
    Q --> T[All alternatives prove the requested fact]
    Q --> W[A relevant choice or occurrence is unresolved]
    T --> D[Deliver that fact and release its reader]
    W --> R[Subscribe to the relevant decision under its owner]
    R --> Q
    A --> P[Perform prescribed effects and publish each result at its own boundary]
```

A refined decision can narrow a captured fact or choose a branch. It may never recapture a later receiver or apply the edit twice. Width thresholds should wake only questions whose answer changes. A reader dropping its use must preserve every dependency still owned by another reader or by the newly selected child. Current synchronous worklists, guard-first continuations and canonical version publication are required controls for that design. [Selection ownership](../src/array-sequence-layout.js) · [Version publication](../src/property-versions.js) · [Operation lifetime](../src/operation-lifecycle.js)

**Limits of a splice-like instruction.** It describes the spatial effect of many edits. It cannot infer whether a comparator must execute, which contextual Error a conversion creates, whether a splice result owes removed values, or whether a cursor may enter its body. Even geometry has a lower bound. For `slice(-3).slice(0,2).slice(-1)`, input lengths 1, 2, 3, 4 yield original indexes 0, 1, 1, 2. A constant offset or single clamped affine term loses information. Keep irreducible correlations, fuse proven equivalences and bound work to the live demand. [Signed-slice counterexample](array-iteration-retrospective.md) · [Original design alternatives](../array-layout-approaches.md)

## Trace by operation family

Each row starts at issuance. The successful transform and the listed independent obligation must both survive any rewrite. A copying call on one of the nine mutation-capable methods returns the transformed Array. Its `!` form writes the receiver and returns the method's nominal JavaScript result, subject to its own failure/effect boundary. [Method outcomes](array-method-specification.md#1-one-operation-separate-outcomes)

| Surface | Common question or transform | Obligation that distinguishes implementations |
| --- | --- | --- |
| `at` and indexed path | Choose one occurrence from a signed coordinate or normalized key | Out-of-bounds returns undefined. A selected flag can obstruct a hole. Earlier root validity still gates ordinary reads. |
| `push`, `unshift` | Join a captured block at the appropriate end | Fresh placements, returned count for `!`, capacity loss and prescribed length writes. Front and rear membership survive different offsets. |
| `pop`, `shift` | Split off one end and describe both outputs | The direct removed value, receiver length and remaining members have separate dependencies. Include empty and flagged-hole cases. |
| `concat` | Join contributions in order with independent width/validity | A held operand can leave an opposite edge provable. Flatten one input level as specified, preserve inherited roles, distinguish overflow and root failure. |
| `slice`, `with` | Restrict a captured window or replace one position | Sparse slice transfers absence/status. `with` validates its index, densifies holes, and can guarantee an Error without identifying the surviving slot. |
| `splice`, `toSpliced` | One shared cut selects prefix, removed window, insertion and suffix | Correlate removed/retained counts. `splice!` has two results with independent capacity/failure. Densification, fallback positions and flags follow the chosen method and mode. |
| `reverse`, `toReversed` | Reflect the coordinate in the captured extent | Fixed slot orientation is knowable before exact total length for an edge query. Preserve holes for reverse, densify for toReversed. Prescribed writes determine mutation identity. |
| `fill`, `copyWithin` | Overwrite a window with a repeated fresh payload or a captured source window | Sharing a payload differs from transferring positions. Copy reads its predecessor through overlap. Self-copy, hole-over-hole and a flagged-hole overwrite have distinct write effects. |
| `includes`, `indexOf`, `lastIndexOf` | Restrict candidate occurrences, compare eligible payloads | Any proven hit can end includes. Directional results require the winning index and first obstruction in that direction. Absence, undefined and ordinary payload Error comparisons differ. |
| `join`, `toString` | Visit the positions consumed by intrinsic text conversion | Separator demand starts at two positions. Nested Arrays, symbols, cycles, conversion failures and contextual causes belong to conversion. An unrelated deep record Error need not be consumed. |
| `sort`, `toSorted` | Capture sortable, undefined and hole partitions, publish a permutation on success | Required comparator validation/effects and whole-sort failure gate the result in every mode. Singleton comparator elision, stable order, sparse/dense output, and writes belong to sort. |
| `flat` | Discover nested contributions and join their selected occurrences | Pending child shape, finite depth, active-path cycles, repeated aliases, skipped holes and propagated structural markers control discovery. A global visited set would suppress legal duplicates. |
| `iterate`, open entries, path writes/deletion/length, status and export | Reuse rank/occurrence/window, placement version and scope information | Cursor credit, order, exactly-once body admission, exhaustion and seal, historical reads, repair, parent indexing, snapshot capture and complete collection each have their own completion condition. |

## Implementation ownership and deletion candidates

All 21 `src/array-*.js` files are accounted for below. Keeping a source of facts allows replacing its storage later. Source size or the filename alone does not decide that choice.

| Frozen implementation | Current responsibility | Clean-sheet disposition |
| --- | --- | --- |
| [layout](../src/array-layout.js), [view](../src/array-view.js), [remap](../src/array-remap.js), [length](../src/array-length.js) | Balanced spans and summaries, backing/overlays, physical edits, logical length publication | Keep as storage and performance controls. Make them implement determined placement reads and writes. Keep logical length expressions in selection and publish through the canonical length/version boundary. |
| [sequence](../src/array-sequence.js), [sequence layout](../src/array-sequence-layout.js), [width](../src/array-width.js) | Open sequence forms, exact/threshold questions, lazy activation, ownership and selected publication | Replace the exposed representation and positional interpretation together. Reuse correlation, threshold indexing and worklists when they satisfy the new interface. |
| [region](../src/array-region.js), [failure observer](../src/array-failure-observer.js) | Regions, a concat range index, proof propagation across an unpublished call | First deletion targets are the second method dispatch and separate slice/concat coordinate projections. Keep region access, graph visits and exact producer transport until their callers migrate. |
| [interval](../src/array-interval.js), [splice](../src/array-splice.js), [layout methods](../src/array-layout-methods.js) | Normalize controls, partition ranges, select source points and removed outputs, specialize determined writes | Describe each semantic edit once. Preserve distinct successful/failing outputs and optimized physical execution. Remove the corresponding older selectors when both reads and publication use the replacement. |
| [occurrences](../src/array-occurrences.js), [insertion ranks](../src/array-insertion-ranks.js), [append](../src/array-append.js) | Unordered discovery, insertion-rank indexes, open issuance, signal and seal | Derive eligibility from the same selection. Keep indexes for efficient enumeration and rank questions. Give an open contribution one signal owner through wrapping and orientation. |
| [methods](../src/array-methods.js), [invocation](../src/array-invocation.js) | Method definitions, preparation, concat/with/sort/text dispatch, write identity and direct result | Lower a method into its transform, failure alternatives and effects at one boundary. Retain independent invocation and publication lifetimes. Extract sort only when its own obligations stay visible. |
| [search](../src/array-search.js) | Candidate eligibility, equality, result order, failure frontier | Consume public occurrence facts. Preserve directional short circuits, managed identity comparison and search-owned thresholds. |
| [flat](../src/array-flat.js), [flat stream](../src/array-flat-stream.js), [ancestry](../src/array-ancestry.js) | Available and streaming discovery, symbolic repetitions, depth budgets and cycle checks | Unify discovery rules where a child becomes a contribution. Retain finite/infinite ancestry and measured fast paths. Test retention before sharing any memo across occurrences. |

**Shared dependencies.** `run` and Array invocation select authority and the effect boundary. `property-versions`, `captured-identity`, `parent-placements`, `ownership` and `refcounts` hold version identity, COW and reverse relationships. Query work, `error-evidence` and export are different consumers and transports. A proof attached to the exact producer can cross the supported immediate handoff. An arbitrary new host Promise cannot be presumed to carry it. `managed-capture` and native export need the actual snapshot and required Errors. `iterate` and `enter` own delivery and open issuance. `language-conversion` and managed/native invocation own observable conversions and callback sequencing. `internal-step`, operation owners and execution own continuation, release and fatal routing. Deleting or duplicating those contracts inside Array would change the language. [Graph ownership](../src/ownership.js) · [Observation](../src/observations.js) · [Handoff](../src/error-evidence.js) · [Native capture](../src/managed-capture.js) · [Cursor](../src/iterate.js) · [Open entry](../src/enter.js) · [Conversion](../src/language-conversion.js)

## Verification and remaining uncertainty

The frozen checkout passed **1,976 existing Array tests**, all 14 routes of the **5,000-edit history fixture**, the explicit-GC shape/data lifetime fixture and **468 shared-boundary tests** covering ownership, isolation, refcounts, managed capture, repair and query failure/work. The existing layout, contract and method-specification design probes also passed. The new public experiment exits 1 on this snapshot because it detects the held checkpoints above. The independent model exits 0. The release suite also calls for instrumented and scaled runs. This review has no new release verdict for those runs, no compiler integration measurements and no proof for arbitrary histories. [Verification requirements](../test/README.md) · [Release decision](array-testing-and-review.md#independent-reports-and-the-release-decision)

From the checkout containing the two new experiments, run the following with the path to a clean extraction of the revision under examination. The independent model has no dependency on kernel code.

```powershell
node --unhandled-rejections=strict test/experiments/array-architecture-audit.mjs C:/path/to/frozen-source
node test/experiments/array-selection-model.mjs
```

In the frozen source, with the repository dependencies available, the corresponding production checks include:

```powershell
node node_modules/mocha/bin/mocha.js --reporter dot "test/array-*.test.js"
node --unhandled-rejections=strict test/fixtures/array-history-depth.mjs 5000
node --expose-gc test/fixtures/array-sequence-lifetimes.mjs
node test/experiments/array-method-specification-probes.mjs
node test/experiments/array-iteration-contract-probes.mjs
node test/experiments/array-layout-technical-probes.mjs
```
