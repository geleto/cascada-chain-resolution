# Array Architecture Diagnosis & Clean-Room Rewrite Action Plan

> [!IMPORTANT]
> **Snapshot Baseline:** All measurements, citations, and architectural findings in this plan are taken from an immutable local snapshot of `c:/Projects/cascada-chain-resolution` at commit `12d6ef46926fe7c8d61454c6a71da090fa8515a6` (clean working tree), archived at `scratch/snapshot`.

---

## 1. Executive Diagnosis: Why Complexity Exploded & Bugs Keep Leaking

Your intuition is quantitatively and structurally confirmed by the snapshot:

- **Scale imbalance:** The 21 `array-*.js` files total **12,719 lines** (~60% of the entire `src/` runtime; the other 41 files total ~8,600 lines). Three files alone (`array-sequence.js` 1,719L, `array-methods.js` 1,449L, `array-interval.js` 1,228L) dwarf the rest of the kernel.
- **Symptom of patching:** The last 25 commits are almost all localized fixes for interaction leaks across layers (search lifetimes, reversed reads, concat error detection, speculative `with` readers, capacity loss on captured suffixes, stalled history traversals).
- **Root cause:** Not missing test cases — the repo already has **7,131+ tests**, differential models, safeguard fault injectors, GC WeakRef probes, and 5,000-depth history stress fixtures. Bugs keep leaking because **four structural defects** compound each other multiplicatively:

1. **Eight competing representations & five parallel trees.** An Array currently exists as: (1) Native JS `Array` + `outgoingPlacements`, (2) `ArrayView` + `ArrayBacking` + `borrowed` prefix, (3) legacy sparse JS `remap` + `[sparseIndex]`, (4) fixed-width `ArrayLayout` AVL rope, (5) `LayoutRegion`/`ArrayRegion`, (6) untyped `ArraySequence` DAG, (7) parallel `layoutSource` + `operands` + `UnreadLayout` DAGs, and (8) two separate length engines (`LengthState` doubly-linked list + `Width` `LinkedWidth`/`CutBounds`/`ConcatWidths`), plus a **5th mutable binary tree** in `JoinedOccurrences`. Every lazy operation builds 4 isomorphic graphs in parallel, and every read translates back and forth across tiers.
2. **Zero encapsulation & untyped duck-typed bags.** `ArraySequence` nodes are plain `{}` objects carrying **~35 optional ad-hoc properties** (`parts`, `mappedInput`, `crop`, `capacityInput`, `capacitySuffix`, `padded`, `padding`, `origins`, `obstructions`, `failureMembers`, `graphMember`, `awaitSelection`, `pointBeforeSelection`, `rearSource`, `rearCandidates`, `prefixData`, `windowInputs`, `decisions`, `trailing`, `cappedEnd`, `rightAt`, `uniform`, `status`, `mirror`, etc.) plus `Object.create(part)` prototype shadowing. Consequently, **6 separate modules** (`array-sequence.js` × 4 walkers, `array-region.js` × 2 walkers, `array-occurrences.js`, `array-flat-stream.js`, `array-search.js`, `array-insertion-ranks.js`) re-implement brittle `if/else if` cascades peeking at those internals. Even `array-layout.js` is unencapsulated: `array-sequence-layout.js` mutates `uses`/`readUses`/`releaseRead`/`releasePlacement` directly onto "immutable" layout nodes, and `array-flat.js` abuses `span()`/`join()` to store non-placement grammar symbols.
3. **Storage-tier leakage & circular imports.** `array-methods.js` has a **3-way circular import cycle** with `array-layout-methods.js`, `array-interval.js`, and `array-splice.js`. Every method (`fixedEdit`, `applyEndpoint`, `intervalMethod`, `spliceArray`, `concatenate`, `OpenAppend`) manually branches over 4 storage tiers (`Physical` / `Remap` / `Layout` / `Sequence`).
4. **Fragmented failure observation (two parallel proof universes).** Eager `hasError === true` proofs are spread across 10+ files via monkey-patched callbacks (`work.discardPreparedOutput`, `work.notePreparationFailure`, `controls.preparationFailed`), custom evidence protocols (`.range`, `.window`, `.flat`, `.text`, `.root`), and a **shadow second sequence algebra** (`array-failure-observer.js` + 155 lines of `capturedConcatRanges`/`inspectConcatRange` in `array-region.js`) that duplicates slice/concat/range coordinate math solely for pre-receiver/in-flight Boolean proofs.

> [!NOTE]
> **Verdict on Rewrite vs. Refactor:** **Favor a clean-room architectural rewrite of the Array engine** (while preserving the existing `ArrayView` runtime-integration contract and copying the proven, self-contained algorithmic gems listed in §4). You cannot incrementally evolve an untyped 35-property bag + 5 parallel trees + 3-way circular imports without rewriting ~80% of the code anyway — and trying to do it in place creates temporary adapters and regressions. Because you already have an extraordinary independent verification suite (7,131+ tests, reference models, GC/work fixtures, safeguard faults), a clean-room rewrite can be built, proved against the reference models, and cut over cleanly with **zero lingering legacy paths**.

---

## 2. Critical Evaluation of Your Proposals

Not every intuition should be adopted blindly; here is an honest verdict on each of your architectural proposals against the actual contracts in [`AGENTS.md`](file:///c:/Projects/cascada-chain-resolution/AGENTS.md) and [`array-method-specification.md`](file:///c:/Projects/cascada-chain-resolution/docs/array-method-specification.md):

| Proposal | Verdict | Concrete Architectural Consequence |
|---|---|---|
| **1. Redesign & encapsulate the Tree from scratch before porting** | **Strongly Agree (Highest ROI)** | Build ONE unified, sealed **Persistent Sequence Tree (`SeqTree`)** covering **both** fixed-width spans and deferred/variable-width nodes — matching what [`remap-structure-variant-B.md`](file:///c:/Projects/cascada-chain-resolution/docs/remap-structure-variant-B.md) actually intended before `ArrayLayout` and `ArraySequence` split into two worlds. No caller ever inspects `.left`/`.right`/`.parts`/`.crop`/`.origins` directly. |
| **2. Move Holes completely into the Tree** | **Strongly Agree** | Eliminate 3 of the 4 competing hole representations (`span(n, undefined)`, frozen `hole`, sparse `remap` gaps, `region.holes` `Set`). Inside `SeqTree`, a hole is simply a `Slot` state in the closed **Slot State Lattice** (§3.1). Only the thin `ArrayView` physical JS-Array adapter maps absent JS properties to/from `Slot.HOLE`. |
| **3. Move Reversal, Densification, Length/Width, and Capacity into the Tree** | **Strongly Agree** | Reversal becomes a lazy orientation combinator (`TransformNode`) instead of eager O(tree size) `reverseLayout` cyclic `mirror` pointers + 5 consumer `if (reversed)` branches. Unify `LengthState` (`array-length.js`) + `Width` (`array-width.js`) and merge `CutBounds` + `ConcatWidths` into ONE block-tree width primitive owned by `SeqTree`. |
| **4. Can one universal splice-like op handle every method (why are special cases needed)?** | **Agree with 3 Crucial Nuances** | **13 of 22 methods** lower cleanly to a small closed algebra, **but** a single uncorrelated `splice` primitive is **not** mathematically sufficient for 3 intrinsic cases:<br>1. **Pending `splice`** has *correlated* widths (`prefix + deleted + suffix === L`); splitting into independent `take`/`drop` widens bounds to `[0, 2L]` and loses `Unordered` insertion-rank independence. Needs a first-class **`SpliceCutNode`**.<br>2. **`copyWithin(t, s, e)`** has *coupled* 3-arg coordinates (`i -> s + (i - t)`) and **self-copy / hole-to-hole no-op semantics** (`writes = false`, never advances identity or overflows). Needs a first-class **`IntervalNode`** (handling both `fill` and `copyWithin`).<br>3. **Consumers/producers** (`sort`/`toSorted`, `flat`, `search`, `join`/`toString`) belong *above* the tree's closed query API, not as tree edit nodes. |
| **5. Failure observation: "Can't we just check if every certain survivor is not an error?"** | **Nuanced No — + Big Simplification Win** | **Checking certain survivors alone is NOT sufficient.** Our audit (§3.3) found **5 genuine disjunctive / branch-exhaustive cases** where *no single fixed slot is guaranteed to survive*, yet *every possible branch produces an error* (e.g., `with(pendingIndex, X)` with >= 2 error positions; `copyWithin` where old slot AND all admissible copied sources are poisoned; Complete control-failure vs. capacity-overflow disjunctions; `search` 2-event `requiredFailureEvidence` latch; `flat` hole-disappearance vs `join` Symbol failure).<br>**HOWEVER**, 80% of today's failure-observer bloat is *accidental*: collapsing the shadow pre-receiver evidence algebra into **ONE tree method `observeFailures(range, predicate, query)`** + **4 explicit, localized disjunctive rules** eliminates 7 scattered bespoke observers! |
| **6. Formal logical audit, state graph, matrices, and exhausting bug classes** | **Strongly Agree** | Replace reactive test-driven patching with: (a) a closed **Slot State Lattice**, (b) a complete **Node × Capability Matrix** (9 nodes × 9 capabilities), (c) an explicit **Mode × Failure Truth Table**, and (d) a **Bug-Class Exhaustion Protocol** (§3.5). |
| **7. Replace other bloated Array modules cleanly (radical rewrite)** | **Strongly Agree** | Delete legacy `array-remap.js` sparse carriers; split the 1,508L `array-methods.js` god-file; collapse `array-search.js`'s 6 scan paths to 2; isolate `array-sort.js` with 1 unified placement classifier; replace `JoinedOccurrences`'s shadow mutable tree with a clean stateless/frontier tree enumerator; evaluate/isolate `array-flat.js`'s 600L D0L-grammar finite-cycle expander. |

---

## 3. Formal Logical Audit & Specification Matrices (Design Before Code)

Every rewrite phase MUST satisfy these four formal tables. No ad-hoc special case may be added outside them.

### 3.1 The Slot State Lattice (Unified Presence, Holes, Status & Errors)

Every logical position in `SeqTree` resolves to one of **6 exact states** (eliminating all hole/flag/marker confusion):

| Slot State | Present? | `ownFailure`? | `role` | `densify` (`toReversed` / `toSpliced` / `with` / `toSorted`) | `flat` (depth >= 1) | `copyWithin` write? | `hasError` (Boolean) | `repair` (exact slot) |
|---|---|---|---|---|---|---|---|---|
| **1. `HOLE`** | `false` | none | normal | `PRESENT(undefined)` *(only if `inRange`!)* | **dropped** | no-op onto `HOLE` | `false` | no-op (`HOLE`) |
| **2. `FLAGGED_HOLE`** | `false` | `cause` | normal | `FLAGGED_PRESENT(undefined, cause)` *(if `inRange`)* | **dropped!** *(crucial asymmetry)* | **yes** (transfers flag) | `true` *(graph/text)*; **`false` for `flat`!** | `HOLE` |
| **3. `PRESENT(v)`** | `true` | none | normal | unchanged | kept if non-Array; expanded if Array | **yes** (unless `t === s`) | `true` iff `v` poisoned / deep error / (`TEXT` & Symbol or non-stringifiable) | unchanged |
| **4. `FLAGGED_PRESENT(v, cause)`** | `true` | `cause` | normal | unchanged | becomes `MARKER(cause)` (or fails Complete) | **yes** | `true` *(without awaiting hidden `v`!)* | `PRESENT(v)` |
| **5. `STRUCTURAL_MARKER(cause)`** | `true` | none | `STRUCTURAL_ERROR` | unchanged | preserved as `MARKER(cause)` *(survives any depth)* | **yes** | `true` *(always, survives `> MAX_ARRAY_LENGTH`)* | **unrepairable** (`MARKER(cause)`) |
| **6. `PENDING_SELECTION(transition)`** | pending | pending | pending | deferred until settled | deferred until settled | deferred (unless known obstruction) | `true` if `transition.structuralError` known; else waits | waits for selection (unless permanent role known) |

> [!TIP]
> **Capacity Projection Rule on this Lattice:** Moving any slot past `MAX_ARRAY_LENGTH` (`0xffffffff`) maps `STRUCTURAL_MARKER(oldCause)` → `STRUCTURAL_MARKER(oldCause)` (**never overwrites earlier cause!**), and maps all other states (states 1–4, and state 6 once proven non-marker) → `STRUCTURAL_MARKER(capacityCause)`. Direct command capacity failure fires iff at least one slot at `>= MAX_ARRAY_LENGTH` is NOT already `STRUCTURAL_MARKER`.

### 3.2 Closed `SeqNode` Taxonomy & Node × Capability Matrix

Replace the untyped 35-property `ArraySequence` bag + separate `ArrayLayout` + separate `layoutSource`/`operands` DAGs with **one closed hierarchy of 9 sealed `SeqNode` classes** (identified by numeric `node.kind` constants per `AGENTS.md`).

Every `SeqNode` natively integrates **4 base contracts** from line 1:
1. **Width/Shape (`node.width`)** — unified `Width` object (exact integer fast-path or block-tree `[min, max]`, exact `length`, `watchIndex`, `watch`).
2. **Ownership (`node.retain(ctx, parent)` / `node.release(ctx, parent)`)** — built-in graph-parent `uses` vs. reader-lease `readUses`, with acquire-before-release cycle-safe switching.
3. **Iterative Stack Safety** — every traversal (`point`, `crop`, `materialize`, `observeFailures`, `enumerate`, `retain`/`release`) uses explicit worklists / trampolines so 5,000-deep edit histories never overflow the JS stack.
4. **Canonical Summaries** — `minLen`, `maxLen`, `hasStored`, `hasShared`, `hasPoison`, `hasErrors`, `hasSkipped`, `hasSymbol`, `isDense`, `isFixedPresence`, `head`/`tail` guaranteed edges.

| # | `SeqNode` Kind | Represents | `width` | `point(i, back)` | `crop(first, end, back)` | `observeFailures(range, pred)` | `enumerate(window)` | `materialize()` |
|---|---|---|---|---|---|---|---|---|
| **1** | **`RopeNode`** | Fixed-width balanced AVL rope of `Span(len, slot)` (holes, scalars, markers, managed/pending placements, RLE repeats) | Exact `n` | O(log B) descent | O(log B) `restrict` | O(1) summary short-circuit + DAG `placementCounts` | Direct `UnreadRope` frontier (no shadow tree) | Self (already a rope; `compactLayout` / `FixedDelivery`) |
| **2** | **`UniformNode`** | Variable-width homogeneous run (`HOLE`, `PRESENT(undefined)`, or `MARKER(cause)`) | `extent` | O(1) constant slot (bounded by `inRange`) | O(1) `projectedCount` | O(1): `false` for clean holes/undef; `true` for marker if `min > 0` | Emits contiguous run (or non-contiguous gap if padded) | `span(n, slot)` once `extent` exact |
| **3** | **`ConcatNode`** | Ordered join `left + right` (auto-coalesces adjacent `RopeNode`s, enforces `MAX_COUNT` cap, preserves `rightAt` anchor) | `sumExtent(L, R)` (balanced block tree for long appends) | Iterative boundary walk (`left.min`, `rightAt`, `cappedEnd`) | Push into `left`/`right`, omit wholly excluded side | Split range across `[L.min, L.max]`; watch crossing index | Push children in order; guard shared DAGs via `WeakSet` | Iterative `join(mat(L), mat(R))`; short-circuit if `L === MAX_COUNT` |
| **4** | **`TransformNode`** | Composed unary transforms: `reversed` flag, `dense` flag, `flaggedBy` cause, `capacityCap(MAX_ARRAY_LENGTH, cause)` | Same as `child.width` | Flip `back` if reversed; apply dense/flag/capacity projection | Commute `take`/`drop` through `reversed`/`dense`; preserve `capacityCap` coordinates | Map range backwards (`[max-end, min-first]` if reversed; clip/watch `MAX_ARRAY_LENGTH`) | Apply orientation/capacity projection uniformly on yielded spans | `mapRope` (lazy mirror / dense / flag / `projectCapacityTail`) |
| **5** | **`CropNode`** | Deferred `take`/`drop` on an indivisible open child (auto-folds consecutive same-end crops & drops) | `projectedCount(child, offset, 0, limit)` | Shift `index + offset` on same end; `inRange`/`length` on opposite end | Fold same-end crops; narrow rear candidates (`maskStoredPrefix`) | Translate front directly; follow `child.width` for rear | Restrict child window; release excluded operands | `restrict(mat(child), ...)` |
| **6** | **`SpliceCutNode`** | Correlated `splice`/`toSpliced` with pending `start` and/or `count` (preserves `prefix + deleted + suffix === L`) | Correlated `CutBounds` (`L - del + ins`) | 3-region coordinate solver (`near` / `inserted` / `far`) with dynamic `count` narrowing | Prefix/suffix drop commutation; release excluded candidates | `Unordered`: guaranteed old window + `added`; `Sequential`: `failureMembers` on whole query; `Complete`: control/capacity gate | Feeds `InsertionRanks` / `InsertionThreshold` directly (no `.origins` duck-typing!) | `concat(prefix, added, suffix)` once cut settles |
| **7** | **`IntervalNode`** | Pending `fill` or `copyWithin` over `[target, start, end]` with coupled `(t, s, e)` coordinates & `writes` proof | Same as `source.width` | Unchanged ends direct; affected interior via `copiedIndexes` / fill payload | Narrow `windowPredecessor` to affected + source ranges | Unchanged prefix/suffix + `selfCopyRange` + **Disjunctive Rule #2** (`hasCopyFailure` / `copySkipEnd`) | Partition unchanged runs vs affected interior cleanly | `overwriteRope` or `uncertainCopy` (streaming failure) |
| **8** | **`ChoiceNode`** | Demand-driven deferred selection (`choice -> SeqNode`) for `slice` opposing bounds, `flat` discovery, `concat` streaming part | `selectedExtent` (narrows before choice!) | Forward via `PointReference` trampoline + active-only `sharePoint` cache | Lazy `restrictChoice` with active-only share cache; `deferCoveredCrop` | Observe known `head`/`tail` + `graphMember` (flat) + `awaitSelection` | Wait on selection unless `head`/`tail` or `pointBeforeSelection` yields | Resolve `choice` iteratively (`SelectedLayout.current` worklist) |
| **9** | **`OpenAppendNode`** | Push-only entered Chain (`array-append.js`) with optional `bound` budget | `LinkedWidth[prefix.min, max]` | `prefix.point` if `< prefix.min` or sealed; else wait | Forward front prefix takes; wait for tail | Observe `prefix` (guaranteed on every successful path) | Yield `prefix` immediately; stream `appendedAfter` delta on updates | Seal to final `prefix` |

### 3.3 Exhaustive Failure-Certainty Matrix (Answering Your Failure-Observer Question)

Every condition that proves `hasError === true` or `hasError === false` falls into **ONE universal tree mechanism** plus **4 narrow, explicit disjunctive rules**:

#### Universal Mechanism (Handled Automatically by `SeqNode.observeFailures(range, pred, query)`)
Parameterized by 4 predicates `PRED`:
- `PRED.GRAPH` (`getErrors` — exact leaf collection, ignores nothing)
- `PRED.ERROR_BOOL` (`hasError` — short-circuits on any obstruction/poison)
- `PRED.TEXT` (`join`/`toString` — treats `Symbol`, non-stringifiable object, and `isKnownOversizedArray` as failure)
- `PRED.FLAT_PRESENT` (`flat` — `presentOnly: true`: **ignores `HOLE` and `FLAGGED_HOLE`**, recurses into logical Arrays, propagates `PRESENT(poison)` / `MARKER` / poisoned non-Array traversables)

Universal certainty conditions:
1. **Direct slot proof:** Any guaranteed member in `range` matching `PRED` (or `counter.errorCount > 0` on an indexed graph, or `node.poison > 0` / `node.errors > 0` on a `RopeNode`).
2. **Whole-scope / root proof:** `certainPoison`, ancestor/scope blocker, failed receiver root, failed preparation.
3. **Capacity proof:** `range` intersects `[MAX_ARRAY_LENGTH, node.minLen)` (for `Complete` whole-Array, `minLen > MAX_ARRAY_LENGTH`).
4. **Universal absence (`hasError === false`):** `maxLen === 0`, empty selected `range`, `UniformNode` of clean holes/undefined, `counter.errorCount === 0 && counter.frontierCount === 0`, or all branches of `observeFailures` complete with zero errors.

#### The ONLY 4 Genuine Disjunctive Rules (Where No Single Fixed Slot Survives)
Each rule lives as ONE small, self-contained, auditable function in its owning module — NOT scattered across 10 files:

| # | Disjunctive Rule | Owning Module | Exact Mathematical Condition |
|---|---|---|---|
| **D1** | **`with(pendingIndex, X)` Pigeonhole-2** | `array-ops.js` (`with`) | `with` overwrites at most 1 slot. `hasError === true` if: (a) replacement `X` fails, OR (b) index fails/out-of-bounds, OR (c) receiver has **>= 2 distinct positions** with errors (`countErrorPositions(2)`). |
| **D2** | **`copyWithin` All-Sources Poisoned** | `IntervalNode` | Even when `t/s/e` are pending, if some in-range destination `i` is poisoned AND **every** admissible source in `copiedIndexes(i, bounds)` is poisoned (`hasCopyFailure`), or every admissible slot obstructs (`copySkipEnd`), then `i` is poisoned on every branch. |
| **D3** | **Complete Control-Failure ∨ Capacity-Overflow** | `CompleteGate` (shared helper for `splice`, `concat`, `interval`, `flat`) | In `Complete` mode, if `controlFailed ∨ minCandidateLen > MAX_ARRAY_LENGTH`, failure is certain (`certainPoison`) even while the winning cause is undecided. Also: for whole Boolean `hasError` on `Complete` `concat` or pending `splice`, inspecting the *entire* fitting-branch input is sound because failure on the other branch still yields `true`. |
| **D4** | **Search 2-Event Discharge Latch** | `array-search.js` | A failed `fromIndex` (`boundFailure`) or failed `needle` (`needleFailure`) poisons the result **iff** BOTH `fail()` AND `require()` fire (i.e., range wasn't proven empty and search didn't short-circuit to `false`). |

> [!TIP]
> **Eliminating the Shadow Pre-Receiver Evidence Algebra:** Today, `array-failure-observer.js` + `array-region.js:26–177` rebuild slice composition, concat window bounds, and prefix projections a *second* time just for when the *receiver* is still pending (`p.slice(1,3).at(0)`). With `SeqTree`, a pending receiver is simply a `ChoiceNode` whose `observeFailures` composes naturally through `CropNode`, `ConcatNode`, `TransformNode`, `SpliceCutNode`, and `IntervalNode` — or through ONE compact `PendingArrayEvidence` wrapper reusing the exact same coordinate-projection rules!

### 3.4 Mode × Failure Truth Table (Centralized in ONE `finalizeSequence` Envelope)

Instead of duplicating Complete vs. Streaming capacity/failure plumbing in 8 places:

| Operation Failure | `Complete` Mode | `Sequential` Stream | `Unordered` Stream |
|---|---|---|---|
| **Relevant control failure** (`slice`, `fill`, `copyWithin`, `splice`) | Whole-Array root Error (copy) / poisoned owner retaining old data (mutator). Release unused payloads immediately. | Publish fallback immediately: `STRUCTURAL_MARKER` at uncertain/deleted slots + **flag (`ownFailure`)** surviving shifted slots (`blocksOld`/`insertFailure`). Direct result reports failure. | Publish fallback immediately: `STRUCTURAL_MARKER` at uncertain/deleted slots; **NO positional flag** on guaranteed survivors (`SpliceCutNode` exposes ranks). Direct result reports failure. |
| **Exceeds `MAX_ARRAY_LENGTH` (`0xffffffff`)** | Whole-Array `InvalidArrayLength` (unless a no-op like `copyWithin` self-copy/all-holes). | Publish immediately with `TransformNode(CAPACITY_CAP)`. Virtual tail `>= MAX` becomes `STRUCTURAL_MARKER` (preserving older markers!). Direct mutator reports loss iff any unmarked slot crossed `MAX`. | Same as Sequential. |
| **Exceeds `MAX_COUNT` (`2^53 - 1`)** | Already caught by `MAX_ARRAY_LENGTH`. | `ConcatNode` saturates at `MAX_COUNT` (does not await right layout, preserves `widthFailure`); `push!` at `MAX_COUNT` sets `writes = false` + `capacityError`. | Same as Sequential. |
| **Ordinary payload rejection** | Stored payload poison only (never blocks root handoff). | Same. | Same. |
| **`sort` / `toSorted` failure** | Whole-Array failure (comparator/key/capacity); mutating `sort!` settles owner status early for repair while `collectSortFailures` finishes exact causes. | **Same whole-Array exception** (explicit sorting requires ordering in ALL modes). | **Same whole-Array exception.** |

### 3.5 Bug-Class Exhaustion Protocol (Stopping Whack-a-Mole)

Whenever any test or audit exposes a bug lead during or after the rewrite, follow this **4-step exhaustion loop** instead of patching the single symptom:
1. **Classify the lead** onto the **Node × Capability Matrix** (§3.2) and **Slot State Lattice** (§3.1) (e.g., *"rear read on `CropNode` missed absence"* → Column: `point(i, back=true)`, Row: `CropNode`).
2. **Sweep the entire column AND row:** Check EVERY other `SeqNode` for that same capability (do `ConcatNode`, `TransformNode`, `SpliceCutNode`, `IntervalNode`, `ChoiceNode`, `OpenAppendNode` all handle `back=true` absence?) AND check every other capability on that node (`crop`, `observeFailures`, `enumerate`, `materialize`).
3. **Cross-check the 5 orthogonal axes:** (a) all 3 Chain modes + cross-mode handoffs, (b) all 6 Slot States (especially `FLAGGED_HOLE` vs `HOLE` vs `STRUCTURAL_MARKER`), (c) early reader vs. fresh reader vs. both together, (d) forward vs. reverse vs. interleaved settlement, (e) GC release (`WeakRef`) + 5,000-depth history stack safety + linear work bound.
4. **Add a safeguard fault witness** to `test/safeguards/registry.mjs` only for the **single unified invariant** in `SeqTree` — never duplicate guards across callers.

---

## 4. Target Acyclic Architecture: Keep, Rewrite, or Delete

### Target Module Dependency DAG (Zero Circular Imports!)

```mermaid
flowchart TD
    subgraph L0["Layer 0: Runtime & Physical Storage Boundary"]
        AV["array-view.js<br/>(ArrayView, ArrayBacking, physical COW)"]
        AS["array-storage.js<br/>(materialize, sliceOutput, appendView, copyPhysical)"]
        AA["array-ancestry.js<br/>(persistent cycle trie)"]
    end

    subgraph L1["Layer 1: Unified Numeric Width & Encapsulated Rope"]
        AW["array-width.js<br/>(Unified Width + BlockTree + WidthQuestions;<br/>absorbs array-length.js)"]
        AR["array-rope.js<br/>(Encapsulated RopeNode, Span, Slot Lattice,<br/>compaction, FixedDelivery)"]
    end

    subgraph L2["Layer 2: Closed Unified Sequence Tree"]
        AT["array-tree.js<br/>(9 Sealed SeqNode classes, unified ownership,<br/>trampolines, observeFailures, finalizeSequence)"]
        AIR["array-insertion-ranks.js<br/>(Order-statistic ranks & thresholds for SpliceCutNode)"]
    end

    subgraph L3["Layer 3: Live Region Bridge & Consumers"]
        AREG["array-region.js<br/>(Thin ArrayBacking <-> SeqTree bridge)"]
        AOCC["array-occurrences.js<br/>(Clean frontier enumerator over SeqTree)"]
        AEV["array-evidence.js<br/>(Thin pre-receiver bridge -> SeqTree.observeFailures)"]
        IT["iterate.js<br/>(Sequential + Unordered cursors)"]
    end

    subgraph L4["Layer 4: Method Implementations (Thin & Isolated)"]
        AD["array-dispatch.js<br/>(Shared helpers + method table; NO cycles)"]
        AOP["array-ops.js<br/>(13 algebra methods lowered to SeqTree)"]
        AINT["array-interval-ops.js<br/>(fill & copyWithin -> IntervalNode)"]
        ASRT["array-sort.js<br/>(Isolated sort/toSorted, 1 classifier)"]
        ASRC["array-search.js<br/>(2 paths: physical fast-path + SeqTree)"]
        AFLT["array-flat.js<br/>(Streaming flat + isolated finite-cycle engine)"]
        AINV["array-invocation.js<br/>(Uniform invocation & publication envelope)"]
    end

    AW --> AR
    AR --> AT
    AW --> AT
    AIR --> AT
    AV --> AS
    AV --> AREG
    AS --> AREG
    AT --> AREG
    AT --> AOCC
    AIR --> AOCC
    AT --> AEV
    AREG --> IT
    AOCC --> IT
    AT --> AD
    AREG --> AD
    AS --> AD
    AD --> AOP
    AD --> AINT
    AD --> ASRT
    AD --> ASRC
    AD --> AFLT
    AA --> AFLT
    AOCC --> ASRC
    AOCC --> ASRT
    AOP --> AINV
    AINT --> AINV
    ASRT --> AINV
    ASRC --> AINV
    AFLT --> AINV
```

### File-by-File Disposition Table (21 Current Files → ~13 Clean Acyclic Modules)

| Current File (Snapshot Lines) | Disposition | Target Module & Rationale |
|---|---|---|
| `array-ancestry.js` (27L) | **KEEP** | Clean 31-line persistent binary trie. Keep as-is. |
| `array-insertion-ranks.js` (310L) | **KEEP & ADAPT** | Clean order-statistic rank & threshold oracle. Wire directly to `SpliceCutNode` instead of duck-typing `.origins`/`.parts`. |
| `array-invocation.js` (193L) | **KEEP & SIMPLIFY** | Clean outer envelope. Move `join`/`toString` hacks into method descriptors; share `finalizeSequence` direct-failure helper. |
| `array-view.js` (727L) | **KEEP CONTRACT, TRIM CRUFT** | Imported by 25+ non-array files — keep its public runtime contract stable! Remove `denseStorage` reverse-specific hack, clean up `borrowed` prefix duplication, delegate length directly to unified `array-width.js`. |
| `array-width.js` (780L) + `array-length.js` (242L) | **REWRITE & MERGE** | **→ `array-width.js` (~500L).** Unify `CutBounds` and `ConcatWidths` into ONE generic binary-counter block tree; absorb `LengthState` (eliminating mid-flight promotion & duplicated `capture`/`floor` logic). |
| `array-layout.js` (763L) | **REWRITE (ENCAPSULATE)** | **→ `array-rope.js` (~550L).** Preserve AVL rope, `LayoutBuilder`, `placementCounts`, `compactLayout`, `individualFixedSlots`, `FixedDelivery`. Make nodes strictly encapsulated (NO external mutation of `uses`/`readUses`/`flatSymbols`, NO cyclic `mirror` pointers — use orientation flag!). |
| `array-sequence.js` (1,719L) + `array-sequence-layout.js` (408L) + `array-append.js` (170L) | **COMPLETE REWRITE** | **→ `array-tree.js` (~1,100L).** Replace 2,297L of untyped bags + 3 parallel DAGs with the **9 sealed `SeqNode` classes** owning width, ownership/retention, iterative trampolines, `point`, `crop`, `observeFailures`, `materialize`, and `finalizeSequence`. |
| `array-remap.js` (275L) | **DELETE LEGACY, EXTRACT FAST PATHS** | **→ `array-storage.js` (~180L).** Delete `createRemap`, `sparseIndex`, `visitRemapRange`, `createRangeOutput`, `patchedRemap`. Keep only `createArrayFromRemap`, `sliceOutput`, `appendView`, `captureRangeBaseline`, `copyPhysicalArray`, `arrayInput`. |
| `array-region.js` (896L) | **REWRITE (SLIM DOWN)** | **→ `array-region.js` (~350L).** Pure live `ArrayBacking` ↔ `SeqTree` bridge (open gates, refcounts, suspend/resume, publish). Move `observeMembership` into `SeqTree.observeFailures` and delete the 155L `capturedConcatRanges`/`inspectConcatRange` shadow algebra! |
| `array-occurrences.js` (744L) | **REWRITE** | **→ `array-occurrences.js` (~350L).** Delete the shadow mutable tree, `PaddingPositions`, and 4-mode overloaded `next()`. Walk `SeqTree` directly via a clean frontier enumerator + `InsertionRanks`. |
| `array-failure-observer.js` (312L) | **REWRITE (SLIM DOWN)** | **→ `array-evidence.js` (~150L).** Thin pre-receiver adapter forwarding into `SeqTree.observeFailures` + `inputWithKnownFailure`. |
| `array-methods.js` (1,449L) + `array-layout-methods.js` (206L) + `array-splice.js` (627L) | **SPLIT & REWRITE** | **→ `array-dispatch.js` (~120L)** + **`array-ops.js` (~550L)** + **`array-sort.js` (~550L).** Kill the 3-way circular import! Lower `push`/`unshift`/`pop`/`shift`/`reverse`/`toReversed`/`slice`/`splice`/`toSpliced`/`with`/`concat`/`at`/`join` cleanly to `SeqTree` + `array-storage.js`. Isolate `sort`/`toSorted` with 1 unified placement classifier. |
| `array-interval.js` (1,228L) | **REWRITE (SLIM DOWN)** | **→ `array-interval-ops.js` (~450L).** Move `slice` into `array-ops.js`. Keep proven `copyWithin` geometry (`copiedIndexes`, `lengthSamples`, `selfCopyRange`, `hasCopyFailure`, `copySkipEnd`, `uncertainCopy`) inside `IntervalNode`, deleting the 260L `intervalMapping` god-method and 3× redundant Complete gates. |
| `array-search.js` (515L) | **REWRITE (SIMPLIFY)** | **→ `array-search.js` (~300L).** Collapse 6 tangled scan paths into 2 clean paths (dense/sparse physical fast-path + unified `SeqTree`/`Occurrences` consumer) while keeping `requiredFailureEvidence` latch & ready-match short-circuit. |
| `array-flat-stream.js` (552L) + `array-flat.js` (576L) | **CONSOLIDATE & ISOLATE** | **→ `array-flat.js` (~450L) + `array-flat-cycle.js` (isolated optional expander).** Unify placement discovery/receipts; remove `array-flat.js`'s abuse of `array-layout.js` node internals (`word.flatSymbols` / fake lazy `{ left, right }` nodes). *(Evaluate in Phase 5 whether the 600L D0L-grammar + bit-array BigInt engine can be simplified by 50% once decoupled from `array-layout.js`.)* |

**Estimated Net Reduction:** **12,719 lines (21 files) → ~6,000–7,000 lines (~14 acyclic files)** — roughly a **45–50% code reduction** with dramatically lower cognitive load and zero architectural leaks.

---

## 5. Hard-Learned Invariants Transfer Checklist (MUST NOT BE LOST)

Every single item below was earned through painful regressions in the existing codebase. **Every phase must verify the applicable items before marking done:**

1. **Dual Cap Distinction (`MAX_ARRAY_LENGTH = 0xffffffff` vs `MAX_COUNT = 2^53 - 1`)**: Virtual tail markers preserve earlier `STRUCTURAL_ERROR` causes; direct capacity failure triggers iff an *unmarked* slot crosses `MAX_ARRAY_LENGTH`; `ConcatNode` saturation at `MAX_COUNT` never awaits right layout yet preserves `right.widthFailure`; `push!` at `MAX_COUNT` sets `writes = false` + `capacityError`.
2. **Repeated-Span Compaction & Disjoint-Slot Proof**: Repeating a managed/pending object `1e9` times must NEVER register `1e9` backing entries or parent edges (`compactLayout` + `layoutChild` + `visitChildKeys`); `individualFixedSlots` + `inheritSpliceSlots` unlock sibling-independent `FixedDelivery`.
3. **Cycle-Safe Ownership Switching & Reader-Lease Separation**: Switching a `ChoiceNode`/`SelectedOperands` from `old` to `new` MUST retain `new` *before* releasing `old` with a shared `retained` `Set` so shared descendants never transiently hit 0 refs and retire. Independent readers hold `readUses` (leases) without creating graph parent edges (`uses`). Active-only caches (`shareSelection`, `sharePoint`) evict on selection/suspend so caches never pin dead subtrees.
4. **History-Depth Stack Safety (Zero Unbounded Recursion)**: Every traversal over command-history depth (`point`, `crop`, `materialize`, `retain`/`release`, `observeFailures`, `enumerate`, width notification drain, cut path compression) MUST be iterative/trampolined and pass `array-history-depth.mjs 5000`.
5. **Sub-Quadratic Work Bounds**: Power-of-two sorted `WidthQuestions` runs with compaction (`2 * live < length`); binary-counter `Width` block tree + `thresholdAllowance` slack splitting; `sliceOutput` compaction when `overrides > 64`; `tryExtendEnd` refusing `range.start > logicalLength`; `sharesScalarBacking` avoiding backing reuse when `outgoingPlacements.size > 0`; DAG-sharing guards (`WeakSet`) preventing exponential blowup on `a = a.concat(a)`.
6. **Backing Retirement vs. Independent Consumer Lifetime**: `ArrayRegion` suspends publication & releases preservation leases when it has no live owners/gates/readers/counters, and resumes cleanly on re-entry. Delivered points, cursor metadata (`index`/`revindex`/`first`/`last`), and `relativeSearchBound` outlive backing/cursor closure.
7. **Exact Write-Presence (`reportWrites`) & Identity Publication**: `copyWithin` self-copy (`t === s`) and hole-to-hole copy, `reverse` on `< 2` or all holes, and `sort!` on empty/all-hole arrays MUST report `writes = false` (no identity advancement, no Complete capacity overflow). Receiver-reusing range writes MUST still record an `IdentityPublication`. `RETURN_RECEIVER` with pending `directFailure` must `retainOutput` + attach `wholeArrayEvidence` before suspending.
8. **Lazy Error Stack GC Hygiene**: Clear spent `args`, `receiver`, `inputs`, `records`, `exported`, `comparator` bindings in `finally` blocks around fallible host reflection; never use `args.map(...)` where synchronous reflection can throw (keeps full array in unformatted lazy Error stack).
9. **Decoupled Control-Argument Lifetime (`OperationOwner`) & Primitive-First Ordering**: Control arguments run under a child `OperationOwner` so unused never-settling controls release when another bound proves the range empty, while `PendingNumericError.retainDiagnostic()` keeps required diagnostics alive. Evaluate primitive bounds before pending/object bounds (`fill(v, pendingObj, 0)` never observes `pendingObj`).
10. **Subtle Semantic Edge Cases**:
    - `dense` only fills holes *inside* `inRange`, never beyond length; clean `HOLE` at an uncertain cut settles immediately without waiting on `inRange`.
    - `FLAGGED_HOLE` disappears under `flat` (`presentOnly: true`), whereas `PRESENT(poison)` and `STRUCTURAL_MARKER` survive any depth.
    - `ArrayView.clipBacking` (`retainedEnd`) prevents sparse regrowth after `pop`/`slice` from resurrecting truncated backing slots.
    - `pop`/`shift`/`at` reject registered mutable external identities (`externalCapabilityEscapeError`).
    - Contiguous `onSkip` credits NEVER cross a pending splice cut or `MAX_ARRAY_LENGTH`.
    - `sort` `< 2` defined fast-path never validates/calls comparator; preserves original hole order & `ownFailure`; `compareExported` rejects thenables/non-numbers; `sortRecords` catches only exact `comparatorFailure` so internal defects stay fatal.
    - `flat` finite depth counts *physical* cycles (preserving exact low bits for `Number` depths `> 2^53`); unlimited depth detects *logical* identity cycles.
    - `search`: `includes` queues pending candidates so ready matches short-circuit first; Proxy throw on sparse prefix checks key absence and narrows against late `bound`; `join` demands separator only when `length >= 2`.
    - `receiverCapture`: argument preparation runs *before* `assembleExternalSnapshot`; evidence observers guard `!work.receiverCapture`.

---

## 6. Key Decisions Before Starting Phase 1

Resolve these three architectural choices before executing the rewrite so every phase follows a settled contract:

### Decision 1: Scope of the 4 Disjunctive `hasError` Rules (§3.3)
Checking guaranteed survivors alone is **not** enough to preserve 100% of current eager `hasError === true` semantics. Four narrow cases prove failure even when no single fixed slot is guaranteed to survive:
1. **`D1` — `with(pendingIndex, X)` pigeonhole-2:** `>= 2` distinct error positions in the receiver guarantee at least one survives the single-slot replacement.
2. **`D2` — `copyWithin` all-sources poisoned:** an in-range poisoned destination whose every admissible source in `copiedIndexes(i, bounds)` is also poisoned (or obstructs).
3. **`D3` — `Complete` mode control-failure ∨ capacity-overflow disjunction:** `controlFailed ∨ minCandidateLen > MAX_ARRAY_LENGTH` proves failure immediately even while the winning cause is undecided.
4. **`D4` — Search 2-event `requiredFailureEvidence` latch:** failed `fromIndex` or failed `needle` poisons only when both `fail()` and `require()` fire.

- **Option A (Recommended Default — Zero Spec Changes):** Preserve 100% of current eager `hasError` semantics by keeping all 4 rules localized in their owning modules (`array-ops.js`, `IntervalNode`, `finalizeSequence`/`CompleteGate`, `array-search.js`), while still eliminating ~80% of today's scattered failure-observer code via the single universal `SeqNode.observeFailures`.
- **Option B (Explicit Contract Narrowing):** Relax one or more of `D1`–`D4` so `hasError` waits for control settlement in those disjunctive cases. Only choose this if you want an intentional semantic revision documented in [`docs/array-method-specification.md`](file:///c:/Projects/cascada-chain-resolution/docs/array-method-specification.md) and [`AGENTS.md`](file:///c:/Projects/cascada-chain-resolution/AGENTS.md), and accept updating the corresponding eager-`hasError` tests.

### Decision 2: Finite-Depth Cyclic `flat(hugeNumber)` (`src/array-flat.js`, 576 lines)
The entire 576-line [`src/array-flat.js`](file:///c:/Projects/cascada-chain-resolution/src/array-flat.js) module has **only one caller** ([`src/array-flat-stream.js`](file:///c:/Projects/cascada-chain-resolution/src/array-flat-stream.js#L275-L278)), invoked exclusively to expand physical Array cycles at finite depths (such as `a.flat(1e300)`) using a D0L grammar + bit-array BigInt emulator. Today it breaks rope encapsulation by mutating `.flatSymbols`/`.flatTerms`/`.flatFuture` and fabricating lazy `{ left, right }` nodes over `array-layout.js`.

- **Option A (Recommended Default — Zero Spec Changes):** Keep full support for huge finite cyclic depths, but isolate it cleanly into `src/array-flat-cycle.js` completely decoupled from `RopeNode` internals (and evaluate simplifying its D0L/bit-array implementation in Phase 5).
- **Option B (Explicit Contract Narrowing):** Narrow the contract for huge finite cyclic depths via an explicit spec revision in [`docs/array-method-specification.md`](file:///c:/Projects/cascada-chain-resolution/docs/array-method-specification.md) so the 576-line D0L engine can be replaced with a much smaller bounded expansion.

### Decision 3: Execution Cadence & Isolation Strategy
- **Option A (Sequential Phase 1 → Phase 7 on a Dedicated Branch — Recommended):** Create a dedicated git branch off `12d6ef4` and execute Phases 1–7 in order, verifying the full suite and deleting superseded legacy modules at each cutover. Phase 1 (`array-width.js` absorbing `array-length.js`) is low-risk and immediately cleans up the numeric foundation that Phase 2 builds on.
- **Option B (Prove Phase 2 in Total Isolation First):** Build and stress-test `src/array-rope.js` and `src/array-tree.js` (plus standalone oracle, 5,000-depth, and GC WeakRef tests) *before* modifying any existing `src/` file, then run Phase 1 and cut over Phases 3–6 once the new tree core is already proven.

---

## 7. Phased Clean-Room Execution Plan & Ready-to-Use `/goal` Prompts

> [!IMPORTANT]
> **Build-Clean-Then-Cutover Strategy:** Build and thoroughly unit/property-test the new foundational modules (`array-width`, `array-rope`, `array-tree`) **from scratch** first (Phases 0–2) against independent reference models and work/GC/depth probes. Then cut over consumers & methods in clean vertical slices (Phases 3–6), **deleting superseded legacy paths in the same phase** so two engines never coexist in production. Finish with a formal Matrix Audit & Full Verification Sweep (Phase 7).

### Concrete Cutover & Integration Notes (For Self-Contained `/goal` Runs)

Keep these four repo-specific coupling points in mind during cutovers:

1. **Upward `MAX_COUNT` import & `LengthState` cleanup (Phase 1):**
   - `src/array-width.js` currently imports `MAX_COUNT` upward from `src/array-layout.js`. Define and export `MAX_COUNT = Number.MAX_SAFE_INTEGER` directly inside `src/array-width.js` to break the upward dependency.
   - `src/parent-placements.js` calls `meta.arrayRange?.lengthState?.retain?.()` / `release?.()` — remove those obsolete hooks once `array-view.js` uses `number | Width` directly on `range.lengthState`.
   - White-box tests/fixtures/safeguards that inspect `LengthState` internals and must be ported to unified `Width` in Phase 1: `test/support.js` (`lengthNotificationCount`), `test/array-length.test.js`, `test/array-search.test.js`, `test/captured-shape.test.js`, `test/entry-structure.test.js`, `test/array-structural-work.test.js`, `test/fixtures/completed-work-retention.js`, `test/fixtures/length-fork-work.js` (note: `test/runtime-loaders.test.js` explicitly tests that muting `globalThis.__countLengthNode` fails with `"Length work instrumentation must count an active refresh"`), `test/fixtures/ownership-work.js`, and `test/safeguards/registry.mjs`.
2. **External `.left`/`.right` readers when eliminating cyclic `.mirror` pointers (Phases 2–4):**
   - Replacing eager O(tree size) `reverseLayout` cyclic `.mirror` pointers with O(1) lazy reversal (`{ reversed: true, base }`) requires every external tree walker to read children via an encapsulated helper (`ropeChildren(node)`) instead of raw `node.left`/`node.right`. The 6 external call sites in `12d6ef4` are:
     1. `src/language-conversion.js` (`captureJoinParts`)
     2. `src/array-flat-stream.js` (`map`)
     3. `src/array-methods.js` (`sortCapturedEntries`, `tiedSortRuns`)
     4. `src/array-interval.js` (`uncertainCopy`, `attachIntervalPartition`)
     5. `src/array-occurrences.js` (`range.left.length` split)
     6. `src/array-region.js` (`observeMembership` `inspect`)
3. **Exact source-line instrumentation & safeguard anchors (Phases 3–5):**
   - Several work/memory fixtures, runtime tracers, and safeguard fault injectors patch exact source lines in `src/array-*.js`. Whenever a legacy module is replaced or deleted, grep `test/` for its filename and migrate its anchors while preserving every semantic assertion and fault witness:
     - `test/trace-runtime.js` (`array-remap.js` traced function list)
     - `test/fixtures/internal-stage-failure.js` (`array-remap.js` anchor)
     - `test/experiments/array-splice-work.mjs`, `test/fixtures/array-enumeration-work.js`, `test/fixtures/array-flat-work.mjs`, `test/fixtures/array-history-depth.mjs`, `test/fixtures/array-pending-history.mjs`, `test/fixtures/array-region-memory.mjs`, `test/fixtures/array-review-work.mjs`, `test/fixtures/ownership-work.js`
     - `test/safeguards/registry.mjs` (all `edit("src/array-...", ...)` fault anchors)
4. **Git branch hygiene:** Run implementation phases on a dedicated branch off `12d6ef4` so `main` stays untouched until Phase 7 passes the full verification gate.

### Phase Overview

| Phase | Goal | Primary Deliverable | Verification Gate |
|---|---|---|---|
| **Phase 0** | Freeze invariants & build independent oracle harness | Formal test harness checking Slot Lattice, Node × Capability contracts, 5,000-depth, GC, and work bounds | Existing 7,131+ suite green as baseline |
| **Phase 1** | Rewrite **Unified `array-width.js`** (absorbing `array-length.js`) | Single block-tree `Width` + `WidthQuestions` + `thresholdAllowance`; delete `array-length.js` | Numeric model (16,800+ graphs), `array-shrinking-history.mjs`, `array-pending-history.mjs`, full suite |
| **Phase 2** | Build **Encapsulated `array-rope.js` + `array-tree.js`** from scratch | Closed 9-node `SeqNode` algebra with built-in ownership, trampolines, `observeFailures`, `finalizeSequence` | Standalone property/model tests (6,400 splice + 5,120 slice + 63,264 `copyWithin` + 5,000-depth + WeakRef GC) |
| **Phase 3** | Cut over **Region, Occurrences, Evidence & Cursors** (`array-region.js`, `array-occurrences.js`, `array-evidence.js`, `iterate.js`) | Delete old `array-sequence.js`, `array-sequence-layout.js`, `array-failure-observer.js`, `array-append.js` | Full Mocha suite + cursor/lifetime/history/retirement fixtures |
| **Phase 4** | Cut over **Storage & 15 Algebra/Interval Methods** (`array-storage.js`, `array-dispatch.js`, `array-ops.js`, `array-interval-ops.js`, `array-invocation.js`) | Delete `array-remap.js`, `array-layout.js`, `array-layout-methods.js`, `array-splice.js`, `array-interval.js`; break all circular imports | Full suite + `array-splice-reference.test.js` + `array-range-work.js` + `array-excluded-point.mjs` + `array-capacity-layout.test.js` |
| **Phase 5** | Cut over **Search, Sort & Flat** (`array-search.js`, `array-sort.js`, `array-flat.js`) | Delete old `array-methods.js` god-file; collapse search to 2 paths; isolate sort & flat cycle expander | Full suite + `array-sort-boundaries.test.js` + `join-failure-boundaries.test.js` + flat/search suites |
| **Phase 6** | **Trim `array-view.js` & Dead-Code Purge** | Remove `denseStorage`, unused hooks, residual adapters; verify acyclic module graph & line count | Full suite + instrumented suite + safeguard registry |
| **Phase 7** | **Matrix Exhaustion Audit & Full Verification Gate** | Complete Node × Capability & Mode × Failure audit; run 1,600-seed campaigns, 8/8 conflict matrix shards, publication pairs, all safeguards | Zero defects, 100% pass across all merge criteria |

---

### Ready-to-Use `/goal` Prompts for Each Phase

You can run each phase sequentially with `/goal` (paste the prompt directly into Antigravity's `/goal` command):

#### Phase 1 `/goal` Prompt — Unified Width & Length Engine
```text
/goal Rewrite src/array-width.js to unify the numeric width engine and absorb src/array-length.js, deleting src/array-length.js in the same change.

Requirements:
1. Read AGENTS.md, docs/array-layout-implementation-findings.md, and the current src/array-width.js and src/array-length.js.
2. Design ONE clean, encapsulated Width algebra supporting:
   - exact fixed widths (zero-allocation fast path),
   - monotonic index growth (replacing LengthState.grow/add/fork without any mid-flight promotion),
   - clamped affine projections clamp(n + offset, low, high) with iterative path compression,
   - ONE shared binary-counter block tree unifying CutBounds (deletions/floors) and ConcatWidths (prefix sums) with thresholdAllowance slack distribution,
   - power-of-two sorted WidthQuestions runs with compaction (2 * live < length),
   - iterative/FIFO drainWidthUpdates (no history-depth recursion),
   - capture(owner, index, limit) -> { read(floor), release } with clean last-use release.
3. Define and export MAX_COUNT = Number.MAX_SAFE_INTEGER locally in src/array-width.js (breaking its upward import of array-layout.js), port src/array-view.js and src/parent-placements.js (removing obsolete lengthState retain/release hooks) to the unified Width API, and delete src/array-length.js.
4. Update white-box LengthState tests/fixtures/safeguards (test/support.js, test/array-length.test.js, test/array-search.test.js, test/captured-shape.test.js, test/entry-structure.test.js, test/array-structural-work.test.js, test/fixtures/completed-work-retention.js, test/fixtures/length-fork-work.js keeping test/runtime-loaders.test.js passing, test/fixtures/ownership-work.js, and test/safeguards/registry.mjs).
5. Preserve all work bounds, MAX_COUNT saturation semantics, and GC release invariants.

Verification gate (all must pass before finishing):
- node --unhandled-rejections=strict ./node_modules/mocha/bin/mocha.js "test/**/*.test.js" --reporter dot --timeout 12000
- node --unhandled-rejections=strict test/experiments/array-shrinking-history.mjs --check-bound
- node --expose-gc --unhandled-rejections=strict test/fixtures/array-pending-history.mjs --check-lookup-bound
- node --expose-gc --unhandled-rejections=strict test/fixtures/array-history-depth.mjs 5000
- node --expose-gc --unhandled-rejections=strict test/fixtures/array-sequence-lifetimes.mjs
```

#### Phase 2 `/goal` Prompt — Clean-Room Encapsulated `array-rope.js` & `array-tree.js`
```text
/goal Design and implement the new encapsulated Persistent Sequence Tree from scratch in two clean, zero-circular-dependency modules: src/array-rope.js and src/array-tree.js, verified by a dedicated standalone unit/property test suite before porting callers.

Requirements:
1. Read AGENTS.md, docs/array-method-specification.md, docs/remap-structure-variant-B.md, and the rewrite plan in our conversation artifact.
2. Implement src/array-rope.js (encapsulated fixed-width AVL rope):
   - Formalize the 6-state Slot Lattice (HOLE, FLAGGED_HOLE, PRESENT, FLAGGED_PRESENT, STRUCTURAL_MARKER, PENDING_SELECTION) so holes live 100% inside the rope.
   - Preserve LayoutBuilder, RLE Span coalescing, DAG placementCounts, compactLayout (layoutChild), individualFixedSlots/inheritSpliceSlots, and FixedDelivery.
   - Strict encapsulation: NO external module mutates fields on rope nodes; NO cyclic .mirror pointers (orientation belongs to TransformNode or lazy views).
3. Implement src/array-tree.js (closed 9-class SeqNode hierarchy using numeric kind constants):
   - RopeNode, UniformNode, ConcatNode, TransformNode (reversed/dense/flag/capacityCap), CropNode, SpliceCutNode (correlated cut + InsertionRanks interface), IntervalNode (fill & copyWithin with copiedIndexes/selfCopyRange/hasCopyFailure/uncertainCopy), ChoiceNode (demand-driven selection), OpenAppendNode.
   - Build ownership (uses vs readUses, cycle-safe acquire-before-release switching with shared retained Set, active-only caches) and iterative/trampolined traversal (5,000-depth safe) directly into the base SeqNode contract.
   - Implement the complete Node x Capability Matrix on every class: width, point(i, back), capturePoint(i, back), crop(first, end, back), observeFailures(range, pred, query), materialize(), retain/release, and finalizeSequence(mode).
   - Respect MAX_ARRAY_LENGTH vs MAX_COUNT, permanent marker cause preservation, and lazy Error stack GC hygiene.
4. Write comprehensive standalone tests exercising all 9 nodes x all capabilities, 5,000-deep histories, shared DAGs (a.concat(a)), GC WeakRef release of excluded regions, and differential comparisons against native Arrays + all 3 Chain modes.

Verification gate:
- New standalone test suite passes 100% (including --expose-gc and 5,000-depth stress).
- Existing full Mocha suite remains 100% green (no regressions introduced).
```

#### Phase 3 `/goal` Prompt — Cut Over Region, Occurrences, Evidence & Cursors
```text
/goal Port src/array-region.js, src/array-occurrences.js, src/array-evidence.js (replacing src/array-failure-observer.js), and src/iterate.js onto the new src/array-tree.js and src/array-rope.js, and delete superseded sequence/observer plumbing.

Requirements:
1. Rewrite src/array-region.js as a thin live bridge between ArrayBacking and SeqTree (open placement gates, refcounts, suspend/resume preservation, terminal publish). Remove the duplicated observeMembership duck-typed walker and the 155-line capturedConcatRanges/inspectConcatRange shadow algebra by routing through SeqTree.observeFailures.
2. Rewrite src/array-occurrences.js to enumerate surviving occurrences directly over SeqTree + src/array-insertion-ranks.js (wired cleanly to SpliceCutNode). Delete the shadow mutable JoinedOccurrences tree, PaddingPositions rope, and 4-mode overloaded next(). Preserve dynamic windowing, contiguous skip-credit boundaries (never crossing splice cuts or MAX_ARRAY_LENGTH), post-close metadata (index/revindex/first/last), and shared-DAG explosion guards.
3. Replace src/array-failure-observer.js with a thin src/array-evidence.js bridging pre-receiver evidence into SeqTree.observeFailures + inputWithKnownFailure.
4. Update src/iterate.js and src/enter.js/src/run.js (using OpenAppendNode) so src/array-append.js is deleted.
5. Update all external .left/.right rope walkers to use the encapsulated ropeChildren(node) accessor, and migrate exact source-line anchors in test/trace-runtime.js, test/fixtures/*, test/experiments/*, and test/safeguards/registry.mjs for any deleted modules.
6. Keep any temporary adapter strictly minimal until Phase 4 completes, OR if all remaining callers are trivial, port them cleanly now.

Verification gate (all must pass):
- node --unhandled-rejections=strict ./node_modules/mocha/bin/mocha.js "test/**/*.test.js" --reporter dot --timeout 12000
- node --expose-gc --unhandled-rejections=strict test/fixtures/array-cursor-release.mjs
- node --expose-gc --unhandled-rejections=strict test/fixtures/array-region-memory.mjs
- node --expose-gc --unhandled-rejections=strict test/fixtures/array-sequence-lifetimes.mjs
- node --expose-gc --unhandled-rejections=strict test/fixtures/array-history-depth.mjs 5000
- node --unhandled-rejections=strict test/experiments/phase2-retirement.mjs
```

#### Phase 4 `/goal` Prompt — Cut Over Storage & All 15 Algebra/Interval Methods
```text
/goal Port push, unshift, pop, shift, reverse, toReversed, slice, splice, toSpliced, with, concat, at, join, toString, fill, and copyWithin onto SeqTree and array-storage.js, breaking all circular imports and deleting legacy array-remap.js, array-layout.js, array-sequence.js, array-sequence-layout.js, array-layout-methods.js, array-splice.js, and array-interval.js.

Requirements:
1. Create src/array-storage.js containing ONLY the load-bearing physical fast-paths (createArrayFromRemap, sliceOutput, appendView, captureRangeBaseline, copyPhysicalArray, arrayInput). Delete legacy createRemap, sparseIndex, createRangeOutput, and patchedRemap.
2. Create src/array-dispatch.js (shared helpers + ARRAY_METHODS registry with ZERO circular imports).
3. Create src/array-ops.js lowering push/unshift/pop/shift/reverse/toReversed/slice/splice/toSpliced/with/concat/at/join/toString declaratively onto SeqTree + finalizeSequence + array-storage.js. Keep the explicit disjunctive rules (with pigeonhole-2, Complete control-vs-capacity gate) clean and localized.
4. Create src/array-interval-ops.js lowering fill and copyWithin cleanly onto IntervalNode + finalizeSequence. Preserve primitive-first bound evaluation, decoupled OperationOwner control lifetime, copyWithin self-copy/hole-to-hole no-op semantics, and lazy Error stack GC hygiene.
5. Update src/array-invocation.js to eliminate hardcoded join/toString branches and share finalizeSequence.
6. Delete all superseded legacy files so only ONE Array engine exists, and update remaining test/trace-runtime.js, test/fixtures/*, test/experiments/*, and test/safeguards/registry.mjs anchors referencing deleted modules.

Verification gate (all must pass):
- node --unhandled-rejections=strict ./node_modules/mocha/bin/mocha.js "test/**/*.test.js" --reporter dot --timeout 12000
- node --unhandled-rejections=strict test/fixtures/array-range-work.js
- node --expose-gc --unhandled-rejections=strict test/fixtures/array-excluded-point.mjs
- node --expose-gc --unhandled-rejections=strict test/fixtures/array-pending-history.mjs --check-lookup-bound
- node --unhandled-rejections=strict test/experiments/array-splice-work.mjs --check-storage
- node --unhandled-rejections=strict test/experiments/array-method-specification-probes.mjs
```

#### Phase 5 `/goal` Prompt — Clean Rewrite of Search, Sort & Flat (Delete `array-methods.js`)
```text
/goal Rewrite src/array-search.js, extract a clean src/array-sort.js, and consolidate src/array-flat.js (plus cleanly isolated finite-cycle expander), deleting the old 1,508-line src/array-methods.js god-file.

Requirements:
1. src/array-search.js: Collapse the 6 tangled scan paths into 2 clean paths: (a) dense/sparse physical fast-path, and (b) unified SeqTree / array-occurrences consumer. Preserve includes ready-match short-circuit, requiredFailureEvidence 2-event latch, Proxy throw absence/narrowing recovery, and identity comparison semantics.
2. src/array-sort.js: Extract sort/toSorted with ONE unified placement classifier (eliminating the 4 duplicated classifiers), preserving < 2 defined fast-path, original hole/ownFailure partitioning, detached ManagedCapture comparator snapshot, synchronous Number comparator validation, early owner-repair status settlement, tiedSortRuns, and lazy Error stack GC hygiene.
3. src/array-flat.js: Consolidate flat onto SeqTree + unified placement receipts. Decouple the finite-depth cyclic expander completely from RopeNode internals (no mutating .flatSymbols/.flatTerms/.flatFuture or fake lazy {left, right} nodes onto rope nodes), simplifying it where possible while preserving physical finite cycles (including Number depths > 2^53) vs logical unlimited cycles and Complete early payload discard.
4. Delete src/array-methods.js and confirm zero circular imports across all src/array-*.js modules.

Verification gate (all must pass):
- node --unhandled-rejections=strict ./node_modules/mocha/bin/mocha.js "test/**/*.test.js" --reporter dot --timeout 12000
- node --unhandled-rejections=strict --import ./test/trace-runtime.js ./node_modules/mocha/bin/mocha.js "test/**/*.test.js" --reporter dot --timeout 12000
- All search, sort, flat, join, and validation-retention tests and fixtures pass.
```

#### Phase 6 & 7 `/goal` Prompt — `array-view.js` Trim, Logical Matrix Audit & Full Release Gate
```text
/goal Perform final cleanup of src/array-view.js, verify the complete Node x Capability and Mode x Failure matrices against every method, and pass the full standalone verification & safeguard gate.

Requirements:
1. Audit src/array-view.js: remove legacy denseStorage/reverse-specific hacks and any dead hooks left from old array-remap/array-layout/array-sequence code, while preserving the exact public runtime contract used by all non-array modules.
2. Verify strict acyclic module imports across all src/array-*.js files and measure final line counts vs the 12d6ef4 baseline (12,719 lines across 21 files).
3. Perform a systematic Matrix Audit (NOT random testing):
   - Walk every cell of the 9-node x 9-capability matrix and 6-state Slot Lattice.
   - Walk all 4 disjunctive failure rules + universal observeFailures across all 3 Chain modes and cross-mode handoffs.
   - Update any stale safeguard fault anchors in test/safeguards/registry.mjs so every fault targets the new unified invariants and trips a named public witness.
4. Run the complete release verification suite from docs/array-structural-rewrite.md:
   - Normal and instrumented Mocha suites (zero skips)
   - All history-depth (5,000), excluded-point, region-memory, sequence-lifetimes, cursor-release, and pending-history (--spaced, --forward, --interleaved) fixtures with --expose-gc
   - Full publication-pairs.js and phase2-retirement.mjs
   - All 8/8 shards of CASCADA_CONFLICT_MATRIX=full
   - CASCADA_SEQUENCE_SEEDS=1600 across array-sequences.js and related differential fixtures
   - Safeguard fault verification (node test/safeguards/run.mjs)
5. Document the new clean architecture in docs/ and summarize all metrics (before vs after line counts, work bounds, memory/GC results, and verification receipts).
```
