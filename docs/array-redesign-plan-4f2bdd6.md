# A replacement plan for Array selection

**Build a fresh implementation of occurrence selection and prove it through a public operation before choosing the size of the rewrite.** A known last element can survive a reversal while the pending-call path loses the ability to identify it. Replacing the balanced span tree alone would leave that path in place. I would invest first in giving every reader the same description of which captured occurrences an edit selects. I would favor a full Array rewrite if maintaining the existing publication and consumer interfaces forces two interpretations of that description to survive.

## The baseline

The baseline is the **working tree of 6 December 2026**, saved as commit `4f2bdd64e70987cc1ae926df5f09b4150c5de3b2` under `refs/snapshots/array-design-20261206T141057777Z`. Its parent is `12d6ef46926fe7c8d61454c6a71da090fa8515a6`. It includes the staged runtime and test changes and the then-untracked `docs/array-architecture-audit.md`. The earlier audit in that file describes the parent. Later edits in the live checkout are outside these measurements. Recovery commands and the archive checksum are at the end.

| Revision | Files matching `src/array-*.js` | Their lines | All `src/*.js` lines | Array share |
| --- | ---: | ---: | ---: | ---: |
| `45d3c016`, earlier structural rewrite | 19 | 9,133 | 18,031 | 50.7% |
| `912589bd` | 20 | 12,478 | 21,934 | 56.9% |
| `12d6ef46`, parent | 21 | 13,326 | 22,929 | 58.1% |
| **`4f2bdd64`, frozen working tree** | **20** | **13,083** | **22,684** | **57.7%** |

These are physical lines, including comments and blanks. Shared graph code and the 402-line `iterate.js` count only in the total. The latest change is a concrete example of consolidation worth preserving. `ArrayView.beginIndexTransition` now uses `LinkedWidth.indexGrowth`. Historical length and in-range questions use the width machinery, and the separate 262-line `array-length.js` has gone. Its former retain/release hooks have also gone from parent activation and retirement. A future design should start from this version. [ArrayView](../src/array-view.js) · [Width and threshold questions](../src/array-width.js) · [Length and fork controls](../test/array-length.test.js)

## Trace of the design defect

Let `a` be the **Complete** result of `[].concat(p, [E])`, with `p` held open and `E` a language Error. The notation below means a public call followed by immediate handoff into a Chain. On any fitting success the last slot is E. Failure of the required prefix or Complete capacity validation also makes the result an Error. Exact collection can still distinguish causes.

| Observation while `p` is held | Required | Snapshot |
| --- | --- | --- |
| `hasError(a.at(-1))` | true | true |
| `hasError(a.toReversed().at(0))` | true | pending |
| `getErrors(a.toReversed().at(0))` | pending while the root failure and E are both possible | pending |
| Repeat the Boolean query with a healthy final slot | pending while success and root failure are both possible | pending |

1. `prepareConcatArguments` captures each operand once. `capturedConcatRanges` can answer a rear-relative demand in a known last operand with its prefix still open. The direct negative `at` reaches this fact through `selectedSliceEvidence`. [Concat preparation](../src/array-methods.js) · [Captured ranges](../src/array-region.js) · [Negative point selection](../src/array-failure-observer.js)
2. The regular evaluator can already express this reversal. `copyDense` calls `reversedSequence` on its open-layout route. `mappedSequence` changes orientation and `sequencePoint` walks from the requested end. [Copy evaluator](../src/array-layout-methods.js) · [Sequence mapping](../src/array-sequence.js)
3. A call issued on an unpublished receiver enters `observeArrayCallInput` from `run`. Its method dispatch groups reversal and sorting as permutations and forwards whole-membership evidence. `projectArrayEvidence` drops a restricted query at `wholeOnly`. Reversal has a known coordinate map, while a pending sort can have a genuinely unknown permutation. This is the first lost fact. [Call entry](../src/run.js) · [Pending-receiver dispatch](../src/array-failure-observer.js#L138)

The problem extends beyond that dispatch. `openSearchRange` walks `capacityInput` and `parts` itself. `JoinedOccurrences`, region traversal and streaming flat also look inside the sequence. Five Array modules read or construct `capacityInput` and four use `awaitSelection`. The Array-only import graph has a cycle between region and sequence and a mutually importing group of six method modules. These are places to test a boundary. Actual duplicated *decisions* and observable losses determine what to remove. [Search](../src/array-search.js) · [Occurrence discovery](../src/array-occurrences.js) · [Region](../src/array-region.js) · [Flat stream](../src/array-flat-stream.js)

### Measurements on this snapshot

| Public experiment | Cases | Required positive checkpoints | Answered while held | Still waiting |
| --- | ---: | ---: | ---: | ---: |
| Front/rear selection through 32 edit and read routes | 5,184 | 1,116 | 468 | 648 |
| Eight slot roles through twelve consumers | 576 | 294 | 120 | 174 |
| Single overwrite, ready and unpublished receiver | 96 | 87 | 48 | 39 |
| Additional sparse/dense reversal composition | 270 | 162 | 36 | 126 |

The first three rows rerun the experiment already in the snapshot. A case can have more than one checkpoint. The fourth is a new public-API probe. All four agreed with their final checks after delivery. The counts describe repeated observations of related decisions. The ordinary Array suite also passed **1,973 tests** on this tree. The gap matters to a program whose held input never arrives. [Earlier experiment](../test/experiments/array-architecture-audit.mjs) · [Sparse composition probe](../test/experiments/array-sparse-selection-audit.mjs)

The new probe takes the last slot of a Complete concat, applies `reverse` or `toReversed`, then asks a whole, `at`, `flat(0)`, `includes(undefined)` or `indexOf(undefined)` question. It crosses three receiving modes, a clean hole, a flagged hole and flagged present `undefined` with three prefix deliveries. All 108 genuinely conditional checkpoints waited. All 270 exact queries waited and returned the expected Error identity or null after delivery. The distinguishing pair is a flagged hole followed by `flat(0)`. Sparse reversal lets flat drop the hole on success, so early `true` would be wrong. Dense reversal makes that same slot present and keeps its flag, so either root failure or success proves `true`. The latter stayed pending. Globally forwarding or suppressing an “Array has Error” bit would give one of these programs the wrong behavior. [Sparse roles and queries](array-method-specification.md#10-sparse-data-occurrence-roles-and-queries)

## What the selection algorithm must know

A captured Array can have a known member, unknown rank, known presence, pending payload and unresolved root validity simultaneously. Record the following facts at their natural owners. Derive a particular reader's answer from the facts it consumes.

| Question | Facts available as work settles | Owner |
| --- | --- | --- |
| Can this access proceed? | Clear, pending or failed root/ancestor. A regional failure has a footprint. An open issuer can still contribute. | Operation, mode and graph scope |
| Which occurrences are in this version or window? | Required, possible or excluded membership, multiplicity, front/rear rank bounds, extent bounds and exact count when proved. Related windows share the same normalized cut. | Captured selection and demand-specific indexes |
| What occupies a selected position? | Present, absent or undecided. Ordinary payload or structural marker. An independent own flag can cover either retained data or a hole. Payload delivery and exact cause can each be pending. | Placement version, transferred by the selection |
| What does observing it mean? | Visit, skip, compare, convert or recurse as the consumer specifies. A record containing E can fail deep inspection and pass text conversion. A Symbol reverses those two answers. | Query, search, conversion, cursor or flat |
| What else is owed? | Receiver publication, prescribed writes, direct result, required effects and exact diagnostics can complete at different times. | Invocation, mutation and graph publication |

### When is an Error certain?

For a particular captured version **and a named observation**, consider each outcome its outstanding prerequisites still allow, including failure. A Boolean positive is sound if every outcome exposes an Error to that observer. These examples distinguish four rules that a single “known bad surviving element” check would miss or mishandle.

| Case | Decision while held | Counterexample that must behave differently |
| --- | --- | --- |
| A selected occurrence is certainly bad | Deliver `true` when the particular observer consumes its bad data or status. | A flagged hole is skipped by `flat(0)` and directional search. `includes` and `join` consume its flag on a singleton. |
| A healthy replacement can erase at most one position | Two distinct bad positions guarantee one survives `with(i, 0)`. Two occurrences of the **same child** qualify. Invalid index also fails. | Two causes inside one removable child count as one position. A healthy result is possible. |
| Either prerequisite failure or successful selection is bad | The Complete concat/reversal example proves `true` without choosing the cause. A streaming `copyWithin` can likewise select between a removable flag and a permanent marker, with both alternatives obstructed. | Exact reporting and repair wait when the cause or underlying data differs. An ordinary stored Error payload can still be a valid iterator item. |
| Every member is healthy and every relevant failure is excluded | A below-capacity Unordered insertion of healthy values in a healthy Array can prove `hasError === false` with only its start pending. The mutator can still owe a failed start. | An open contribution that can supply E, a pending payload, a capacity crossing or a Complete root failure keeps the answer open. |

Use finite enumeration of small completions to challenge these rules. In production use the documented reductions for shared cuts, interval exclusion, multiplicity, membership and short circuits. For example, `includes` can finish on one eligible hit and may wait on mutually dependent hypothetical comparisons. Carry a Boolean proof only as far as that observer and captured version warrant. Exact collection finishes when every relevant cause is determined. A proof never authorizes a comparator or cursor body to run. [Required reductions](array-method-specification.md#2-closed-fact-and-query-vocabulary) · [Search completion](data-limitations.md#search-completion) · [Overwrite rule](array-method-specification.md#5-endpoint-and-copying-families)

## Candidate architecture

Make **one immutable description of each output selection** available when the operation is issued, including while its receiver is unpublished. A pending control refines a captured choice. Its successful branches and its mode-specific failure alternatives refer to the same predecessor, arguments and coordinate normalizers. Each reader asks a particular question through that description.

```mermaid
flowchart TD
    A[Capture predecessor, controls and operation context] --> B[Describe each output and its failure alternatives]
    B --> C[Map this reader's window and demand]
    C --> D{Do captured facts decide this demand?}
    D -->|Yes| E[Deliver the answer and release this use]
    D -->|No| F[Register on the determining control, width or placement]
    F -->|New fact| C
    B --> G[Complete required effects and publish through the graph]
```

**Construction.** Start with spans of captured placements, repeated slots or holes, ordered joins, oriented windows and a choice on one captured control. An open contribution provides its extent and discovery/seal events. Put sparse transfer, densification and fresh replacement in the description explicitly. A fixed edit is `prefix + inserted + suffix`. A splice with unresolved start and count must share a single normalized cut between its prefix, removed result and suffix. For `copyWithin` the copied window comes from the pre-write version, including overlaps. Reverse reflects a window from the other end and can answer an edge point before the total length is known. Every producing command applies its own capacity loss before the next command consumes it. [Fixed replacement](../src/array-layout.js) · [Coupled copy coordinates](array-method-specification.md#copywithins-coupled-coordinates) · [Shared controls](array-method-specification.md#3-unknown-lengths-and-shared-controls)

**Reader interface to test in the pilot.** These names describe internal contracts. Each operation should justify every additional exported primitive with two callers or a measured work requirement.

| Proposed operation | Contract to test |
| --- | --- |
| `extent(selection, question)` | Answer a threshold, capped count or exact count. A point can ask whether it is in range without subscribing to every change in exact width. |
| `point(selection, edge, offset, owner)` | Return the captured placement or out-of-range outcome, or wait on the deciding facts. A capture preserves presence, status, role and original value producer. |
| `visit(selection, window, demand, owner)` | Supply required occurrences or runs with multiplicity, rank information and a completion condition for the requested demand. An exhaustive deep query, ordered read and any-match search can share the mapping while applying their own completion rules. |

Test whether a point is an efficient one-slot visit. Delete the extra entry point if it contributes no progress, bounded work or lifetime benefit. Each pending use has a last reader. Narrow its retained source window when a cut resolves. Install shared publication and parents before reader callbacks. Release a finished reader's captures while other users continue. A compressed run can cover many occurrences, and reporting every actual parent key can legitimately cost proportional to that output. [Work and release](array-method-specification.md#12-work-and-release-bounds) · [Operation lifetimes](../AGENTS.md#operation-work-lifetimes)

**The tree's limits.** A splice-like transform can express where data comes from. A callback can throw after all those coordinates are known. A successful `push!()` prescribes a length write even if length stays equal. A normalized self-copy can prescribe none. Sorting needs an actual stable permutation and the required comparator calls. Flattening discovers its output shape from nested values, depth and ancestry. Keep each of those decisions with its producer and feed its resulting geometry into the shared selection. Keep graph poison identity, recursion through managed children, authority and repair at their existing boundaries. The earlier forced single execution route lost 13 progress checks and nine work or lifetime checks. Preserve the fast representations while their distinguishing witnesses hold. [Earlier simplification trials](array-iteration-retrospective.md#where-the-design-can-buy-more-correctness) · [Publication rules](array-method-specification.md#1-one-operation-separate-outcomes)
