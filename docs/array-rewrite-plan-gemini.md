# Array Architecture Redesign & Rewrite Action Plan (Gemini Unified Plan)

> **Baseline:** Commit `12d6ef46926fe7c8d61454c6a71da090fa8515a6` (clean tracked tree; `src/array-length.js` is present, ordinary suite passes 7,723 tests).
> **Synthesis provenance:** This revision supersedes the earlier standalone Gemini plan and incorporates the strongest empirical evidence, design corrections, and verification machinery from the Codex audits/plans (`docs/array-architecture-audit.md`, `docs/array-architecture-action-plan.md`, `docs/array-redesign-plan-12d6ef4.md`, `docs/array-redesign-plan-4f2bdd6.md`) and Claude's rewrite plan (`array-rewrite-action-plan.md`), plus five new architectural syntheses.

---

## 1. Executive Verdict & Diagnosis

### Why patching and in-place consolidation will not converge

The standalone Array subsystem (`src/array-*.js` + `src/iterate.js`) has grown from **2,499 lines** (Nov 10) to **9,460 lines** (Nov 28 structural rewrite `45d3c01`) to **13,728 lines** (~58% of all production `src/` JS, vs. 9,201 lines for the entire rest of the runtime). Forty-five percent of its size was added *after* the rewrite meant to consolidate it, and 11 fix commits introduced regressions found by later audits.

The root cause is four compounding structural defects:

1. **One semantic fact, many disconnected interpreters.** Sequence selection (`array-sequence.js`), published membership (`array-region.js`), pre-receiver evidence (`array-failure-observer.js` + `error-evidence.js`), occurrence discovery (`array-occurrences.js`), search (`array-search.js`), and flat discovery (`array-flat-stream.js` in the audited revision) independently interpret which predecessor occurrences survive, where they land, and which failures block them. Codex's live probes on `12d6ef4` directly expose this: on Complete `a = [].concat(held, [E])`, `hasError(a.at(-1))` returns `true` while `hasError(a.toReversed().at(0))` stalls — across the audit's edge-selection matrix, **648 of 1,116 required early answers are missed**, along with **174/294** slot-role checkpoints and **39/87** unpublished-`with` checkpoints.
2. **Zero encapsulation & untyped ~35-field duck-typed bags.** `ArraySequence` nodes are plain objects carrying ~30–35 optional fields (`parts`, `capacityInput`, `mappedInput`, `crop`, `origins`, `awaitSelection`, `rearSource`, `rearCandidates`, `rightAt`, `cappedEnd`, `mirror`, etc.) inspected by up to 12 modules. Even the "immutable" layout rope is mutated from outside (`array-sequence-layout.js` writes `uses`/`readUses`; `array-flat.js` writes `flatSymbols`/`flatTerms` and fabricates lazy `{ left, right }` nodes). Any wrapper that forgets to forward one field silently drops that fact for every downstream reader.
3. **Ad-hoc signal subscriptions & per-walker history traversals.** Each reader subscribes to its own guess of relevant signals (causing early-reader stalls while fresh readers succeed), walks history independently (causing N² work / OOM / stack overflows), and decides retention inside ad-hoc closures.
4. **Circular module coupling & storage-tier leakage.** `array-methods.js` participates in circular import cycles with `array-layout-methods.js`, `array-interval.js`, and `array-splice.js`; `array-region.js` and `array-sequence.js` form another cycle. Ready and pending routes split across 104 `isPending` branches and 86 method-name comparisons across 8 files.

### Recommendation

**Replace the Array evaluation core with ONE pure, encapsulated, 3-channel evaluation engine on branch `array-engine`, built oracle-first (`L0 → L1 → L2` with continuous `CASCADA_ARRAY_SHADOW=1` parity), de-risked early by a throwaway Phase 2 vertical-slice kernel spike (including a two-output mutator), and cut over all methods at once.**

Keep what is genuinely sound and measured: the runtime kernel boundaries (`run`, `property-versions`, `ownership`, `parent-placements`, `refcounts`, `operation-lifecycle`, `managed-capture`), the `ArrayView` / `ArrayBacking` physical COW contract, ready physical fast-paths (executing the same `Edit` piece-list directly on native storage so dense copies never regress 20×), and proven algorithmic engines (`Width` block-tree + `WidthQuestions`, `array-insertion-ranks.js`, `array-ancestry.js`, `copyWithin` geometry, sort preparation, and the finite-flat D0L cycle solver isolated as a pure zero-import module).

---

## 2. Architectural Synthesis: Core Design Principles

### 2.1 Separate the Pure Semantic IR (`L1`) from Asymptotic Indexes (`L2`)

This resolves the core tension between a small uniform symbolic algebra and hard-won O(log N) / sub-quadratic runtime bounds:

- **`L1` (Stateless Semantic Reference, ≤ 1,500 lines):** Defines the exact meaning of all 22 Array methods, indexed writes/deletes, length writes, modes, and queries using **7 pure, sealed node kinds** and a uniform symbolic `Edit(pred, pieces, controls)` representation. Zero caching, zero incremental state.
- **`L2` (Incremental Production Engine):** Implements the **exact same 7-node semantics**, attaching proven asymptotic acceleration indexes underneath — unified `Width` block-tree + `WidthQuestions` power-of-two runs, `array-insertion-ranks.js` for Scatter splice ranks, encapsulated AVL `RopeNode` with repeated-span compaction and `FixedDelivery`, `copyWithin` coupled-interval geometry, and ready physical execution.
- **Shadow Parity Invariant (`CASCADA_ARRAY_SHADOW=1`):** At every delivery checkpoint under every test run, `L2`'s answers **and** blocker sets must match `L1`'s fresh recomputation. Any stall, missed wakeup, issuance-time route lock, or cache bug becomes an immediate mechanical diff.

### 2.2 Three Orthogonal Channels on Every Node: `(Validity, Shape, Content)`

Every engine node exposes three independently settleable channels:

1. **`validity`:** `CLEAR | PENDING(guards) | FAILED(cause)` — tracks Complete-mode root gates, failed required controls, and ancestor/scope blockers.
2. **`shape`:** Unified `Width` (`number` fast-path or block-tree bounds `[min, max]`, exact readiness projection, threshold questions). Releases payload references as soon as classification completes (e.g., `[p].flat(1)` drops `p`'s payload once classified as scalar or empty Array).
3. **`content`:** Piece-list slot semantics over orthogonal slot facts (§2.3).

**Why this separation is load-bearing:**
- **Validity vs. Content Retention (from Codex):** On Complete `a = [].concat(held, [E])`, `a.at(-1)` drops `held`'s *contents* immediately while keeping `held`'s *validity* live for value reads and `getErrors`. `hasError(a.at(-1))` sees that `validity = FAILED` produces a root Error and `validity = CLEAR` selects `E`, proving `true` immediately and closing its wait.
- **Zero-Line Pre-Receiver Dispatch:** An execution-local `WeakMap<Promise, EngineNode>` maps every pending Array-result Promise returned by the kernel directly to its `EngineNode`. When `r = a.toReversed()` is issued while `a` is unpublished, dispatch immediately builds `rNode = Edit(aNode, rev(...))`. `r.at(0)` queries `rNode` through the exact same evaluator as a published Array — eliminating `array-failure-observer.js` and `observeArrayCallInput` completely.

### 2.3 Orthogonal Independent Slot Facts (Replacing the Flawed 6-State Enum)

> **Correction from Codex & Claude reviews:** Collapsing slot facts into a single 6-state enum is unsound. Per `docs/array-method-specification.md` (§10, line 308), a repairable positional `ownFlag` can cover a permanent `STRUCTURAL_ERROR` (and repairing that flag must reveal the underlying `STRUCTURAL_ERROR`), and presence, status, role, and payload can settle independently.

Every logical slot resolves to **four independent fields**:

| Field | Domain | Semantics |
|---|---|---|
| `presence` | `ABSENT \| PRESENT \| PENDING(guard)` | Underlying structural presence (holes vs. defined elements). `densify` maps `ABSENT → PRESENT(undefined)` *only* when `inRange`; `flat(>=1)` drops `ABSENT` regardless of `ownFlag`. |
| `role` | `ORDINARY \| STRUCTURAL_ERROR(cause \| pendingCause) \| PENDING(guard)` | Structural obstruction vs. ordinary payload. Permanent (unrepairable), survives `flat` at any depth, and is **never overwritten** when crossing `MAX_ARRAY_LENGTH`. |
| `ownFlag` | `NONE \| FLAGGED(cause \| pendingCause) \| PENDING(guard)` | Independent repairable positional status (e.g., Stream displaced slot or failed path write). Can sit on `ABSENT` (flagged hole), `PRESENT(v)`, **or `STRUCTURAL_ERROR(S)`**. Repairing `ownFlag` restores the underlying `(presence, role, payload)` — revealing `S` if `role` is `STRUCTURAL_ERROR(S)`. |
| `payload` | `NONE \| READY(val) \| PENDING(producer)` | Captured placement value/producer (meaningful when `presence = PRESENT` and `role = ORDINARY`). |

**Generated Observer Projection Table:** Each consumer (`point`/`at`, `shallowStatus`, `deepStatus`/`hasError`, `getErrors`, `flat`, `text`/`join`, `includes`, `directionalSearch` (`indexOf`/`lastIndexOf`), `cursor`, `export`, `repair`, `prescribedWrite`) is defined as ONE pure function over `(presence, role, ownFlag, payload)`. All combinations of the 4 fields × all 12 observers are verified exhaustively against `L0` (automatically covering the `flagged hole → sparse reverse vs. dense toReversed → flat(0) / includes(undefined) / indexOf(undefined)` discriminators and `ownFlag` over `STRUCTURAL_ERROR`).

### 2.4 Unified `hasError` Rule: `defectCountBounds(range, observer, cap)`

> **Synthesis replacing both Gemini's closed 4-rule list and Claude's incomplete 3-bullet rule:** Neither "guaranteed survivors only" nor "every candidate for some single position obstructed" handles `[child, child].with(pendingIndex, 0)` or `[E1, E2].toSpliced(pendingIndex, 1, 0)`.

Every `ErrorProof` query evaluates a single compositional fold returning **capped lower and upper bounds on the number of distinct obstructed positions** visible to `observer` in `range`, `[minBad, maxBad]` capped at a small threshold `cap` (typically `1`, or `1 + maxRemovable`):

- **`hasError === true`** iff across **every** still-admissible outcome (including failure branches):
  - `minBad >= 1` for that `observer`.
- **`hasError === false`** iff `maxBad === 0` AND `validity === CLEAR` AND no unresolved open contribution or pending control can introduce a relevant failure.

**Exact Compositional Rules (all sound, zero per-method pre-receiver hacks):**
1. **Leaf / `RopeNode`:** O(1) summary counting distinct obstructed **positions** (not distinct causes — `[child, child]` counts as `2`; `[child, 0]` with two inner causes counts as `1`; repeated spans multiply by span length capped at `cap`).
2. **Concatenation / Piece Sum:** `minBad = min(cap, sum(piece.minBad))`, `maxBad = min(cap, sum(piece.maxBad))` (sound because `min(A + B) >= min(A) + min(B)`).
3. **Orientation / Slice / Densify:** Translates coordinates (`len - 1 - r` for reversal) and propagates `cap` unchanged (applying `observer`'s slot projection for `dense` vs. sparse).
4. **Bounded Overwrite / Deletion (`with`, `toSpliced`, `splice`, `fill`, `pop`, `shift`):** If an edit can remove or overwrite at most `k` predecessor positions in the queried window:
   - `minBad' = min(cap, max(0, pred.minBad(affected, obs, cap + k) - k) + inserted.minBad)`
   - Example: `[child, child].with(i, 0)` has `k = 1`, `pred.minBad(cap=2) = 2` → `2 - 1 = 1` → `hasError === true`.
   - Example: `[child, 0].with(i, 0)` (two causes in one child) has `k = 1`, `pred.minBad(cap=2) = 1` → `1 - 1 = 0` → waits.
   - Example: `concat(held, [child, child]).toReversed().with(i, 0)` propagates `cap = 2` through reversal and concat automatically!
5. **Exact Single-Edit Breakpoints:** Within one `Edit` over a small queried window/interval, evaluate `minBad` across the symbolic control breakpoints (e.g., `[A, E, F, Z].copyWithin(1, 0, p)` yields counts `2, 1, 1, 2` → `minBad = 1` → `true`).
6. **Failure Branches (Validity & Capacity):** Any branch where `validity = FAILED` or capacity overflows into `range` contributes `minBad = cap` for every observer blocked by that failure. Thus Complete `concat(held, [E]).toReversed().at(0)` gets `minBad >= 1` on both `held` failing (root Error) and `held` succeeding (`E` at index 0), proving `true` while `getErrors` waits on `validity`.

### 2.5 Closed 7-Node Engine Algebra & Expression-Size Cap

Every Array version is represented by **7 sealed `SeqNode` kinds** (identified by numeric `kind` constants, `Object.seal`-enforced in test mode):

| # | Node Kind | Represents | L2 Acceleration / Index |
|---|---|---|---|
| **1** | **`Rope`** | Determined arrays, imports, and collapsed decided subtrees | Encapsulated AVL rope (`array-rope.js`): RLE spans, DAG `placementCounts`, `compactLayout`, `individualFixedSlots`/`FixedDelivery`. **No external field mutation; no cyclic `.mirror` pointers** (orientation is an O(1) view flag). |
| **2** | **`Edit(pred, pieces, controls)`** | All 13 structural methods (`push`, `unshift`, `pop`, `shift`, `reverse`, `toReversed`, `slice`, `splice`, `toSpliced`, `with`, `fill`, `copyWithin`, `at`-slice), length writes, indexed writes/deletes, and removed results (`splice!`, `pop!`, `shift!`) | Pieces are `Pred(from, to, orientation)`, `Insert(rope)`, `Repeat(slot, count)`, `Holes(count)` with `dense` flag, mode-specific fallback overlays, and prescribed-write expression. L2 attaches `Width` block-tree (`CutBounds`), `array-insertion-ranks.js` for correlated splice cuts, and `copyWithin` coupled-interval geometry. |
| **3** | **`Concat(parts)`** | `concat` (each part carries a classification control: Array / scalar / failed root) | Balanced binary-counter `Width` prefix tree + `MAX_COUNT` saturation guard (never awaits right layout at `MAX_COUNT`, preserves `right.widthFailure`). |
| **4** | **`Open(pred, issuer)`** | Push-only entered Chains (`enter`) with optional bound budget | Single signal owner through wrapping and orientation; publishes each appended contribution incrementally. |
| **5** | **`Capacity(pred, maxLen)`** | Logical-count clipping at `maxLen` (injectable `MAX = 2..6` in L0/L1/L2 tests; `0xffffffff` in production) | Virtual tail projection: maps non-`STRUCTURAL_ERROR` slots at `>= maxLen` to `STRUCTURAL_ERROR(capacityCause)`, preserving existing `STRUCTURAL_ERROR` causes. |
| **6** | **`Flat(pred, depth)`** | `flat` (incremental discovery + ancestry) | Reuses `array-ancestry.js` for unlimited logical cycles and delegates finite huge-depth physical cycles to pure, zero-import `array-flat-cycle.js`. |
| **7** | **`Sort(pred, comparator)`** | `sort` / `toSorted` (whole-Array failure boundary in all modes) | Keeps single unified placement classifier, `< 2` defined fast-path, detached `ManagedCapture` comparator snapshot, stable sort, and early owner-repair settlement. |

**Coordinates & Expression-Size Cap (Addressing Codex's `slice(-3).slice(0,2).slice(-1)` Counterexample):**
- Within a single `Edit`, piece boundaries are integer linear forms over `(predecessorLength, normalizedControls)` with `min`/`max`/`clamp`. Single-edit cancellation is exact (e.g., correlated `prefix + deleted + suffix === L`, and `len - 1 - r` for reversal — eliminating `back`, `rightAt`, `cappedEnd`, `rearSource`, `rearCandidates`, `rearMasks`, `rearWindow`).
- Across edits, settled relative edits fuse into a single piece list **up to an explicit expression-size cap `MAX_EXPR_NODES`** (e.g., 16 affine/clamp terms). When fusion would exceed `MAX_EXPR_NODES` (as in deeply nested non-compressible signed slices like `slice(-3).slice(0,2).slice(-1)` repeated 5,000 times), composition stops cleanly at a node boundary and falls back to the iterative worklist + `Width` threshold index — guaranteeing **O(1) per-node expression size** and linear/O(N log N) work at depth 5,000–10,000.

### 2.6 Pure Evaluation Contract, Derived Retention & Decoupled Ownership

- **Evaluation API:** `evaluate(question) → { status: ANSWERED, value } | { status: WAITING, blockers, retained }`
  - **Questions:** `Extent/InRange`, `Point(edge, offset)` (tested in Phase 2 whether it collapses into 1-slot `Window`/`Visit` or justifies a fast path), `Window(a, b)`, `Visit/Members`, `ErrorProof(obs, cap)` (`defectCountBounds`), `ErrorCollect`, `Search(needle, from, dir)`, `Text(sep)`, `CursorStep(mode, window)`.
  - Parked questions subscribe *only* to their exact returned `blockers` (via FIFO continuations and `WidthQuestions` power-of-two runs so shared thresholds amortize wakes) and resume from their parked frontier.
- **Retention Split (Derived, Never Hand-Coded Per Closure):**
  - `retained` returns two distinct sets: **`validityDeps`** (controls/roots that can still fail the result) and **`contentRanges`** (source intervals still inside the live `may-set`).
  - **Ownership belongs to the Kernel Adapter (`array-adapter.js`), NOT inside `SeqNode`:** The adapter translates `contentRanges` + active publications into `ArrayView` preservation leases, parent edges, COW protection, and cycle-safe acquire-before-release switching (`new` retained before `old` released with a shared `retained` `Set`), and closes waits when `OperationOwner.close()` fires.

### 2.7 Per-Operation Specification Template & Mode × Failure Truth Table

Every method lowering in Phase 2 MUST complete Codex's 5-column specification row for both its success path and each applicable failure alternative:

| Input capture | Spatial effect | Occurrence effect | Failure and control | Publication and completion |
|---|---|---|---|---|
| Predecessor version, separately captured controls, primitive-first conversions, issuer & authority | Symbolic piece list, orientation, shared cut, width expression, or dynamic contribution | Fresh vs. transferred placement, `(presence, role, ownFlag, payload)` transform, multiplicity & rank | `validity` vs. regional footprint, Complete/Stream/Scatter fallback, capacity per output, consulted controls | Receiver successor, direct result (twice for `splice!`), prescribed write/identity, required effects, exact cause frontier, last reader/use |

**Centralized Mode × Failure Truth Table (ONE `finalizeOutcome` Envelope):**

| Failure Kind | `Complete` Mode | `Stream` Stream | `Scatter` Stream |
|---|---|---|---|
| **Relevant control failure** (`slice`, `fill`, `copyWithin`, `splice`) | Whole-Array `validity = FAILED` (copy) / poisoned owner preserving old data for repair (mutator). Release unused payloads immediately. | Publish fallback immediately: `STRUCTURAL_ERROR` at uncertain/deleted slots + `ownFlag` on shifted guaranteed survivors (preserving underlying `role`!). Direct result reports failure. | Publish fallback immediately: `STRUCTURAL_ERROR` at uncertain/deleted slots; **no** positional `ownFlag` on guaranteed survivors (exposes ranks). Direct result reports failure. |
| **Exceeds `MAX_ARRAY_LENGTH` (`0xffffffff`)** | Whole-Array `InvalidArrayLength` (unless `writes = false` no-op like self-copy/all-holes). | Publish immediately via `Capacity(pred, MAX)`. Virtual tail `>= MAX` maps non-`STRUCTURAL_ERROR` slots to `STRUCTURAL_ERROR(capacityCause)` (preserving existing markers). Direct mutator reports loss iff an unmarked slot crossed `MAX`. | Same as Stream. |
| **Exceeds `MAX_COUNT` (`2^53 - 1`)** | Already caught by `MAX_ARRAY_LENGTH`. | `Concat` saturates at `MAX_COUNT` (does not await right layout, preserves `widthFailure`); `push!` at `MAX_COUNT` sets `writes = false` + `capacityError`. | Same as Stream. |
| **Ordinary payload rejection** | Stored payload poison only (`role = ORDINARY`, never blocks root handoff). | Same. | Same. |
| **`sort` / `toSorted` failure** | Whole-Array `validity = FAILED` (comparator/key/capacity); mutating `sort!` settles owner status early for repair while exact causes finish. | **Same whole-Array exception** in all modes. | **Same whole-Array exception** in all modes. |

---

## 3. Target Acyclic Module Architecture & Budgets

### Strict Layer 0 → Layer 4 DAG (Zero Circular Imports — Enforced in CI)

```mermaid
flowchart TD
    subgraph L0["Layer 0: Pure Primitives & Physical Storage Boundary"]
        AW["array-width.js<br/>(Unified Width, BlockTree, WidthQuestions;<br/>absorbs array-length.js; defines MAX_COUNT)"]
        AR["array-rope.js<br/>(Sealed encapsulated AVL Rope, orthogonal Slot<br/>facts, compaction, FixedDelivery; no .mirror)"]
        AA["array-ancestry.js<br/>(Persistent cycle trie — keep)"]
        AFC["array-flat-cycle.js<br/>(Pure zero-import D0L finite-cycle solver)"]
        AV["array-view.js<br/>(ArrayView, ArrayBacking, physical COW — keep contract)"]
        AS["array-storage.js<br/>(Physical Edit fast-path executor; deletes legacy remap)"]
    end

    subgraph L1["Layer 1: Pure Array Evaluation Engine (No Kernel Imports)"]
        AE["src/array/engine.js + nodes/expr/eval/collapse<br/>(7 sealed SeqNode kinds, linear forms + size cap,<br/>evaluate → Answer|Blockers, defectCountBounds,<br/>may-sets, worklists, counters)"]
        AIR["array-insertion-ranks.js<br/>(L2 order-statistic rank index for Edit splice cuts)"]
        AREF["src/array/reference.js<br/>(L1 stateless reference ≤1,500L — shadow-mode parity)"]
    end

    subgraph L2["Layer 2: Single Kernel Adapter & Ownership Bridge"]
        AAD["src/array/adapter.js<br/>(Promise→SeqNode WeakMap, validity/content retention,<br/>leases/COW, publication, Complete gates, ready fast-path)"]
        AINV["array-invocation.js<br/>(Uniform invocation envelope + finalizeOutcome)"]
    end

    subgraph L3["Layer 3: Method Lowering & Consumers (Zero Private Node Reads)"]
        AD["src/array/lowering.js<br/>(Single method table: all 13 structural ops +<br/>concat + length/index writes → Edit/Concat/Capacity)"]
        ASRT["array-sort.js<br/>(Sort node producer: 1 classifier, stable sort)"]
        AFLT["array-flat.js<br/>(Flat node producer: incremental discovery + ancestry)"]
        ASRC["array-search.js<br/>(2 paths: physical fast-path + Engine Search client)"]
        IT["iterate.js<br/>(Stream + Scatter cursors as Engine client)"]
    end

    AW --> AR
    AW --> AE
    AR --> AE
    AIR --> AE
    AE -.shadow parity.-> AREF
    AV --> AS
    AV --> AAD
    AS --> AAD
    AE --> AAD
    AAD --> AINV
    AD --> AAD
    ASRT --> AAD
    AFLT --> AAD
    AA --> AFLT
    AFC --> AFLT
    AAD --> ASRC
    AAD --> IT
```

### Module Disposition, Budgets & Primary Success Metrics

**Delete at cutover (13 legacy modules, ~10,400 lines):**
`array-sequence.js`, `array-sequence-layout.js`, `array-region.js`, `array-occurrences.js`, `array-failure-observer.js`, `array-append.js`, `array-interval.js`, `array-splice.js`, `array-layout-methods.js`, `array-methods.js`, `array-remap.js`, `array-length.js`, `array-layout.js` (replaced by encapsulated `array-rope.js`), plus Array-specific projections in `error-evidence.js`.

**Component line budgets (ceiling, not primary KPI):**
- Pure evaluation engine (`src/array/engine*` + `array-width.js` + `array-rope.js` + `array-insertion-ranks.js`): **≤ 3,500 lines**
- Method lowering (`lowering.js` — all 13 structural ops + `concat` + fallbacks): **≤ 1,000 lines**
- `Flat` node (`array-flat.js` + isolated `array-flat-cycle.js`): **≤ 950 lines**
- `Sort` node (`array-sort.js`): **≤ 600 lines**
- Kernel adapter + physical fast-path (`adapter.js` + `array-storage.js` + `array-invocation.js`): **≤ 1,700 lines**
- Clients (`array-search.js`, `iterate.js`, query/text hooks): **≤ 900 lines**
- Kept `array-view.js` + `array-ancestry.js`: **~750 lines**
- **Total production Array footprint:** **~9,000–9,500 lines** (vs. 13,728 today; `src/array/reference.js` ≤ 1,500 lines is test/shadow-only).

**Primary Architecture KPIs (from Codex — what actually decides success):**
1. **Duplicate decision sites:** **0** (every coordinate projection, slot-role projection, and failure-certainty proof has exactly 1 owner).
2. **Consumer reads of private node fields:** **0** (enforced by sealed nodes + closed query API).
3. **Method-name branches outside `lowering.js` / dispatch table:** **0** (enforced by CI lint check).
4. **Circular imports in `src/array-*.js`:** **0** (enforced by CI import-graph test).
5. **Measured work & retention:** Must match or beat baseline on every canonical workload (dense copy speed, 120/240/480 shrinking-history lookup, depth 5,000/10,000, GC heap oracle).

---

## 4. Hard-Learned Invariants Transfer Checklist (MUST NOT BE LOST)

Every item below enters Phase 0's `test/array-cases/INVARIANTS.md` with a public witness and must pass before cutover:

1. **Dual Cap Distinction (`MAX_ARRAY_LENGTH = 0xffffffff` vs. `MAX_COUNT = 2^53 - 1`):** Virtual tail preserves existing `STRUCTURAL_ERROR` causes; direct capacity failure fires iff an *unmarked* slot crosses `MAX_ARRAY_LENGTH`; `Concat` saturation at `MAX_COUNT` never awaits right layout yet preserves `right.widthFailure`; `push!` at `MAX_COUNT` sets `writes = false` + `capacityError`.
2. **Repeated-Span Compaction & Disjoint-Slot Proof:** Repeating a managed/pending object `1e9` times never registers `1e9` backing entries or parent edges (`compactLayout` + `visitChildKeys`); `individualFixedSlots`/`inheritSpliceSlots` unlock sibling-independent `FixedDelivery`.
3. **Cycle-Safe Ownership Switching & Reader-Lease Separation:** Switching an active choice from `old` to `new` retains `new` *before* releasing `old` with a shared `retained` `Set` so shared descendants never transiently hit 0 refs and retire. Active caches evict on settle/suspend so caches never pin dead subtrees.
4. **History-Depth Stack Safety (Zero Unbounded Recursion):** Every history walk (`evaluate`, `collapse`, `materialize`, width drain, ownership retain/release, cut path compression) uses explicit worklists/loops — passes depth **10,000** in forward, reverse, shuffled, and interleaved settlement.
5. **Sub-Quadratic Work Bounds & Past Representation Lessons:** `WidthQuestions` power-of-two runs with compaction (`2 * live < length`); binary-counter `Width` block tree + `thresholdAllowance`; expression-size cap `MAX_EXPR_NODES`; `sliceOutput` compaction when `overrides > 64`; `tryExtendEnd` refusing `range.start > logicalLength`; `sharesScalarBacking` avoiding reuse when `outgoingPlacements.size > 0`; DAG-sharing `WeakSet` preventing exponential blowup on `s = s.concat(s)`; physical ready fast-paths preserving dense copy performance (no 20× slowdown, no unconditional span-sharing doubling parent additions).
6. **Retirement vs. Independent Consumer Lifetime:** Region/adapter suspends publication and releases preservation leases when it has no live owners/gates/readers/counters, resuming cleanly on re-entry without resubscribing Promises. Delivered points, cursor metadata (`index`/`revindex`/`first`/`last`), and `relativeSearchBound` outlive backing/cursor closure.
7. **Exact Write-Presence (`writes = false`) & Identity Publication:** `copyWithin` self-copy (`t === s`) and clean hole-to-hole copy, `reverse!` on `< 2` or all clean holes, and `sort!` on empty/all-clean-hole arrays report `writes = false`. Moving/clearing a flagged hole (e.g., clean hole copied over flagged hole, or reversing `[flagged hole, clean hole]`) **IS** a prescribed write (`writes = true`). `push!`/`unshift!`/`pop!`/`shift!`/`splice!` prescribe a length write even when length is unchanged. `RETURN_RECEIVER` with pending `directFailure` retains output before suspending.
8. **Lazy Error-Stack GC Hygiene:** Clear spent `args`, `receiver`, `inputs`, `records`, `exported`, `comparator` bindings in `finally` blocks around fallible host reflection; never use `args.map(...)` where synchronous reflection can throw.
9. **Decoupled Control Lifetime (`OperationOwner`) & Primitive-First Ordering:** Controls run under a child `OperationOwner` so unused never-settling controls release once another bound proves the range empty, while `PendingNumericError.retainDiagnostic()` keeps required diagnostics alive. Evaluate primitive bounds before pending/object bounds (`fill(v, pendingObj, 0)` never observes `pendingObj`).
10. **Subtle Semantic & Repair Edge Cases:**
    - `ownFlag` over `STRUCTURAL_ERROR(S)`: lookup/iteration sees `ownFlag`; repairing `ownFlag` reveals permanent `S`.
    - `dense` fills holes only inside `inRange`; clean `ABSENT` at an uncertain cut settles without awaiting `inRange`.
    - `FLAGGED` + `ABSENT` disappears under `flat(>=0)` and directional `indexOf`/`lastIndexOf`, whereas `includes(undefined)`, `at`, `join`, and `toReversed` (which densifies it to `PRESENT`) encounter its flag.
    - `ArrayView.clipBacking` (`retainedEnd`) prevents sparse regrowth after `pop`/`slice` from resurrecting truncated backing slots.
    - `pop!`/`shift!`/`at` reject registered mutable external identities (`ExternalCapabilityEscape`); `splice!` removed Array retains inert identity until export.
    - Contiguous `onSkip` cursor credits never cross a pending splice cut or `MAX_ARRAY_LENGTH`.
    - `sort` `< 2` defined fast-path never validates/calls comparator; preserves original hole order & `ownFlag`; `compareExported` rejects thenables/non-numbers; `sortRecords` catches only exact `comparatorFailure`.
    - `flat` finite depth counts *physical* cycles (exact low bits for `Number > 2^53`); unlimited depth detects *logical* identity cycles.
    - `search`: `includes` queues pending candidates so ready matches short-circuit first; Proxy throw on sparse prefix checks key absence and narrows against late `bound`; `join` demands separator only when `length >= 2`.
    - `receiverCapture`: argument preparation runs *before* `assembleExternalSnapshot`; evidence checks guard `!work.receiverCapture`.

### Concrete Repo Coupling Points for Cutover (Phase 5)
- **Upward `MAX_COUNT` import:** Define `MAX_COUNT = Number.MAX_SAFE_INTEGER` in `src/array-width.js` (breaking its upward import of `array-layout.js`); remove `meta.arrayRange?.lengthState?.retain/release` in `src/parent-placements.js` when absorbing `array-length.js`.
- **External `.left`/`.right` rope walkers (6 sites in `12d6ef4`):** Migrate `src/language-conversion.js` (`captureJoinParts`), `src/array-flat-stream.js`, `src/array-methods.js` (`sortCapturedEntries`, `tiedSortRuns`), `src/array-interval.js`, `src/array-occurrences.js`, and `src/array-region.js` to use the encapsulated `ropeChildren(node)` accessor.
- **Source-anchored test files to migrate cleanly at cutover:** `test/support.js`, `test/trace-runtime.js`, `test/fixtures/internal-stage-failure.js`, `test/fixtures/length-fork-work.js` (preserving `test/runtime-loaders.test.js` check on `__countLengthNode`), `test/fixtures/completed-work-retention.js`, `test/fixtures/ownership-work.js`, `test/fixtures/array-*.{js,mjs}`, `test/experiments/array-*.mjs`, and `test/safeguards/registry.mjs` (rebuilt cleanly around the new engine's invariants, 1 removable line per invariant with a failing public witness).

---

## 5. Mandatory Hard-Case Gauntlet & Verification Architecture

### Verification Stack (`L0 → L1 → L2` + Mechanical Guardrails)

| Layer | Role | Acceptance Bar |
|---|---|---|
| **`L0` Possible-Worlds Oracle** (`test/reference/array-worlds/`) | Enumerates every admissible world of still-pending inputs over finite domains with **injectable `MAX = 2..6`**. | Healthy worlds match native Arrays (≥ 1M mappings, sparse & aliased); all-ready runs match incumbent runtime (≥ 10k programs); 10-rule mutation power-check passes. |
| **`L1` Stateless Engine Reference** (`src/array/reference.js`, ≤ 1,500L) | Recomputes every question's answer, `blockers`, and `(validityDeps, contentRanges)` from scratch at every checkpoint. | **0** soundness violations vs. `L0` (exhaustive depth 3 × all methods × modes × pending kinds × settlement orders); 100% of required progress cases pass. |
| **`L2` Production Incremental Engine** (`src/array/`) | Work-bounded, iterative, indexed engine. | **0** diffs vs. `L1` (answers AND blocker sets) under `CASCADA_ARRAY_SHADOW=1` on ≥ 100k generated programs + entire test suite; depth 10,000 stack-safe; heap retention oracle clean. |
| **CI Architectural Guardrails** | Mechanical anti-rot checks in test suite. | (1) Acyclic `src/array-*.js` import graph; (2) `Object.seal` on every `SeqNode` and `RopeNode` in test mode; (3) zero method-name switches outside `lowering.js`/dispatch table. |

### The 8 Hard Cases Every Phase 2 Design & Spike Must Pass (No Special-Case Hacks)
1. **Unpublished reversal + validity/content split:** Complete `a = [].concat(held, [E])` → `hasError(a.toReversed().at(0)) === true`, `getErrors` waits, adjacent healthy slot waits, plus healthy negative control.
2. **Two-output mutator + early `false`:** `splice!(pendingStart, 0, 9)` on `[7, 8]` in Complete / Stream / Scatter (Scatter receiver `hasError === false`, length `3`, direct result waits on start failure, old snapshot stays `[7, 8]`, all 27 schedules).
3. **Cross-position overwrite counting:** `[child, child].with(pendingIdx, 0)` (unpublished & ready → `true`), `[child, 0]` with 2 inner causes (waits → `false` at `0`), `[0, 0].with(pendingIdx, E)` (`true`), plus `toSpliced(pendingIdx, 1, 0)`.
4. **Sparse vs. dense flagged-hole asymmetry:** Complete `concat(held, [flaggedHole])` → `reverse` vs. `toReversed` → `flat(0)`, `includes(undefined)`, `indexOf(undefined)`, `join()`.
5. **Layered `ownFlag` over `STRUCTURAL_ERROR`:** Stream displaced slot covering a permanent structural Error; repairing the positional flag reveals the original `STRUCTURAL_ERROR`.
6. **Non-compressible chained signed slices:** `slice(-3).slice(0, 2).slice(-1)` repeated to depth 5,000 (tests exact single-edit math AND `MAX_EXPR_NODES` work bound).
7. **Coupled `copyWithin` disjunction:** `[A, E, F, Z].copyWithin(1, 0, p)` (breakpoint defect count `2, 1, 1, 2 → min 1 → true` before `p` settles) + self-copy / clean-over-flagged-hole write-presence controls.
8. **Exponential-DAG guard:** `s = s.concat(s)` repeated 30+ times (no exponential walk or OOM) + `flat` physical vs. logical cycles.

---

## 6. Key Decisions & Stop Rules

### Decisions for You
1. **Freeze policy:** Freeze `main` (fix only crashes/data loss); record all other findings in `test/array-cases/`. Work on branch `array-engine`.
2. **Adjudicate `L0` disputes (Phase 1):** Any ambiguity `L0` exposes between spec documents is brought to you as the smallest program and logged in `docs/array-engine-decisions.md`.
3. **Contract-cost table (Phase 2):** Price any rule the uniform engine cannot meet cleanly — specifically reviewing: (a) cross-operation pre-receiver `hasError` (expected to be nearly free via `WeakMap<Promise, EngineNode>`), (b) per-slot capacity causes in Stream and Scatter, (c) early Scatter membership under pending structural controls, (d) Stream positional flags, and (e) `flat(1e300)` D0L grammar retention vs. bounded simplification.
4. **Cutover scope:** Validate the kernel port via the Phase 2 throwaway vertical spike, then perform an **all-at-once cutover** in Phase 5 so two engines never share production publication.

### Stop & Re-Plan Rules
- **Stop after Phase 2 Spike** if the kernel adapter (`Promise → EngineNode`, validity/content retention, two-output mutator publication) cannot retire `observeArrayCallInput` and `capturedConcatRanges` without duplicating semantic logic.
- **Stop after Phase 3 (`L1`)** if `L1` cannot meet a required reduction without a method-specific special case outside the contract-cost table.
- **Stop after Phase 4 (`L2`)** if `L2` cannot match `L1` within work/stack/GC budgets on any canonical workload.

---

## 7. Phased Roadmap & Ready-to-Use `/goal` Prompts

| Phase | Deliverable | Gate |
|---|---|---|
| **0. Freeze & Harvest** | `test/array-cases/` catalogue + runner + `INVARIANTS.md` (importing Codex's 3 experiment scripts, Gemini §4 checklist, 78 retrospective families, 344 safeguard `guards`) | Zero `src/` edits; every spec example, safeguard, and audit witness mapped; incumbent baseline recorded. |
| **1. `L0` Possible-Worlds Oracle** | `test/reference/array-worlds/` with injectable `MAX = 2..6` | ≥1M native checks (0 diffs), ≥10k all-ready runtime checks (0 unexplained diffs), 10-mutation power-check, disputes adjudicated. |
| **2. Design, Cost Table & Throwaway Kernel Spike** | `docs/array-engine-design.md`, single-edit prototype, contract-cost table, **throwaway vertical-slice kernel spike** (`concat → toReversed/slice/with → at/hasError/getErrors/flat(0)/join` + two-output mutator `splice!`) | All 8 gauntlet cases pass; 0 unsound prototype results; spike proves kernel port + validity/content retention + retires duplicate projections; independent review passes; cost decisions recorded. |
| **3. `L1` Stateless Reference** | `src/array/reference.js` (≤ 1,500 lines) | 0 soundness violations vs. `L0` (depth 3 exhaustive); 100% required progress cases pass; precision report reviewed. |
| **4. `L2` Incremental Production Engine** | `src/array/` engine + unified `array-width.js` + encapsulated `array-rope.js` + `array-insertion-ranks.js` | 0 shadow parity diffs vs. `L1` (answers + blockers) across ≥100k generated programs; depth 10,000 stack-safe; work exponents & heap retention oracle green; CI guardrails pass. |
| **5. All-at-Once Cutover on `array-engine`** | `adapter.js`, `lowering.js`, `array-storage.js`, `array-search.js`, `array-sort.js`, `array-flat.js`, `array-flat-cycle.js`, `iterate.js`; delete 13 legacy modules; rebuild `test/safeguards` | Full ordinary + instrumented suites, `CASCADA_ARRAY_SHADOW=1`, 1,600-seed campaigns, 8/8 conflict shards, publication pairs, all GC/depth/work fixtures, `test/array-cases/` vs. `L0`, 0 duplicate decision sites, 0 circular imports. |
| **6. Class-Driven Audit (Repeatable)** | Exhaustive per-class generator runs with opposite-case duals | Two consecutive clean passes on one unchanged revision close the rewrite. |

> **Shared rules for every prompt below:** Read `AGENTS.md`, `docs/array-method-specification.md`, `iterate-plan.md`, `poison-policy-plan.md`, and `docs/array-rewrite-plan-gemini.md` first. Work on branch `array-engine`. Never weaken or delete an existing test to make progress. Bring contract ambiguities to the user as the smallest program + competing clauses and log decisions in `docs/array-engine-decisions.md`. Report exact commit, commands, seeds, and counts for every claim.

---

### Phase 0 `/goal` Prompt — Freeze & Harvest
```text
/goal Capture every hard-learned Array invariant, audit witness, and contract rule as implementation-independent programs under test/array-cases/ without changing src/.

Requirements:
1. Define a clean program format under test/array-cases/ covering:
   - initial Arrays with labeled payloads, holes, present undefined, ownFlags (including ownFlag over STRUCTURAL_ERROR), structural markers, and aliases;
   - producer and receiver Chain modes (Complete, Stream, Scatter);
   - ordered commands (all 22 methods, indexed writes/deletes, length writes, repair) with literal or pending control arguments;
   - settlement schedules including "never";
   - checkpoints asserting values with holes, length, hasError, getErrors kinds/causes, post-repair data, write-based identity change, host effects, and settled vs. pending (must-progress / must-wait / may-wait).
2. Harvest cases from:
   (a) every example in docs/array-method-specification.md, iterate-plan.md, poison-policy-plan.md, docs/array-view.md, and docs/work-bounds.md;
   (b) all 3 committed Codex audit probes (test/experiments/array-architecture-audit.mjs, array-selection-model.mjs, array-sparse-selection-audit.mjs) and all 8 Hard-Case Gauntlet scenarios in docs/array-rewrite-plan-gemini.md §5;
   (c) all 10 categories in docs/array-rewrite-plan-gemini.md §4 (Hard-Learned Invariants Transfer Checklist), checking each against src/ and attaching a public witness;
   (d) the 78 families in docs/array-iteration-retrospective.md, docs/array-interaction-audit.md, docs/array-structural-*.md, and all 344 guards sentences in test/safeguards/registry.mjs (keeping guards text and witness test names).
3. Build a runner executing every case through the public kernel API on the incumbent 12d6ef4 runtime; record failures as known baseline gaps (do not fix src/).
4. Write test/array-cases/INVARIANTS.md organizing deduplicated invariants by fact kind x producer x consumer.

Done when: every spec example, safeguard, gauntlet case, and §4 invariant maps to a case or written rationale; runner outputs baseline checkpoint results; src/ is untouched.
```

### Phase 1 `/goal` Prompt — `L0` Possible-Worlds Contract Oracle
```text
/goal Implement the Array specification as a pure, standalone possible-worlds oracle (L0) under test/reference/array-worlds/ with injectable MAX = 2..6.

Requirements:
1. Model completely independently of src/:
   - orthogonal 4-field slots: presence (ABSENT|PRESENT), role (ORDINARY|STRUCTURAL_ERROR), ownFlag (NONE|FLAGGED — allowed over ABSENT, PRESENT, or STRUCTURAL_ERROR), and payload;
   - all 22 controlled methods, indexed writes/deletes, length writes, exact repair (including ownFlag revealing underlying STRUCTURAL_ERROR), and all 3 Chain modes;
   - mode-specific failure fallbacks, Complete root gates, injectable MAX capacity & virtual tail, write-based identity, removed results, scalar results, search, at, join, sort, and flat (including cycles and failed depth).
2. Represent pending controls over finite domains (every normalized value reachable from captured lengths plus failure). Enumerate worlds with pruning; parameterize settlement order and verify order-independence.
3. For any small program and checkpoint, output per observation either the unanimous value across all admissible worlds or "undetermined".
4. Validate:
   (a) healthy worlds against native JS Arrays on >= 1,000,000 random mappings (sparse, aliased, repeated);
   (b) all-ready programs against the current runtime on >= 10,000 generated programs;
   (c) every case in test/array-cases/.
   List every contract disagreement with smallest repro and competing clauses for user adjudication.
5. Run a 10-rule mutation power-check: break 10 distinct L0 rules one at a time and prove the validation suite catches each.

Done when: (a) and (b) have 0 unexplained diffs; all catalogue disputes are logged/adjudicated; mutation power-check passes; depth-3 exhaustive worlds run in < 1s.
```

### Phase 2 `/goal` Prompt — Engine Design, Cost Table & Throwaway Vertical Kernel Spike
```text
/goal Author docs/array-engine-design.md, validate the single-edit coordinate/defectCountBounds prototype against L0, deliver the contract-cost table, and run a throwaway vertical-slice kernel spike (including a two-output mutator) before building full L2.

Requirements:
1. Complete docs/array-engine-design.md covering:
   - Exact 7-node algebra (Rope, Edit, Concat, Open, Capacity, Flat, Sort) with 3 explicit channels (Validity, Shape, Content) and Codex's 5-column specification row for every method (success + failure alternatives);
   - Orthogonal 4-field slot model and the complete generated Observer Projection Table across all 12 observers;
   - Coordinate linear forms, exact single-edit cancellation, and the MAX_EXPR_NODES composition cap with work proof for chained signed slices (slice(-3).slice(0,2).slice(-1) at depth 5,000);
   - Unified defectCountBounds(range, observer, cap) fold and proof that it solves all 8 Hard-Case Gauntlet scenarios without method-specific pre-receiver code;
   - Pure evaluate(question) -> Answer | Blockers contract, parking/waking/resuming, FIFO/re-entry ordering, and derived retention split into (validityDeps, contentRanges);
   - L2 index & collapse design (unified Width absorbing array-length.js, encapsulated RopeNode without .mirror or external mutation, array-insertion-ranks.js, copyWithin geometry, DAG WeakSet) with expected work counters for all canonical workloads (depth 5,000/10,000, historical point readers, shrinking histories, s = s.concat(s), sparse 2**32-1, dense copy fast-path);
   - Kernel adapter port (WeakMap<Promise, EngineNode>, ArrayView leases/COW, Complete gates, publication, ready physical Edit executor) and pure zero-import array-flat-cycle.js interface;
   - Contract-cost table pricing any rule that requires a non-uniform mechanism.
2. Standalone Prototype: evaluate Edit + Concat + Capacity for Point, InRange, Members, and defectCountBounds against L0 across all 13 structural methods (N <= 5, front/rear, all failures). Unsound count MUST be 0.
3. Throwaway Vertical-Slice Kernel Spike (on a separate spike branch/scratch checkout):
   - Wire concat, reverse/toReversed, slice, with, and two-output mutator splice! through the real kernel port (WeakMap<Promise, EngineNode>, ArrayView publication, validity/content retention, OperationOwner) for at, [0], hasError, getErrors, flat(0), and join.
   - Delete observeArrayCallInput and capturedConcatRanges for the ported routes inside the spike.
   - Verify Gauntlet cases 1, 2, 3, 4, 5, and 7 (including Scatter splice!(pendingStart, 0, 9) early false + direct result failure + preserved old snapshot, and GC release of dropped content while validity stays live).
   - Measure duplicated decision sites removed, private field reads, and work/retention counters.

Done when: design answers every section; prototype has 0 unsound diffs; spike passes all 6 gauntlet cases and proves the kernel adapter boundary without dual authorities; an independent review-only pass finds no blocking issues; user decisions on the contract-cost table are recorded.
```

### Phase 3 `/goal` Prompt — `L1` Stateless Reference Engine
```text
/goal Implement src/array/reference.js (<= 1,500 lines), the zero-cache stateless reference implementation of docs/array-engine-design.md.

Requirements:
1. Implement all 7 node kinds, 3 channels (Validity, Shape, Content), orthogonal 4-field slot projections across all 12 observers, symbolic single-edit coordinates + MAX_EXPR_NODES cap, defectCountBounds(cap), and every question kind returning exact { answer } or { blockers, validityDeps, contentRanges }.
2. Soundness against L0: run exhaustive small programs to depth 3 across all methods x modes x pending kinds x settlement orders (including "never") with injectable MAX = 2..6. Zero soundness violations allowed (L1 never answers when L0 says undetermined, and always agrees on value).
3. Required progress: run every must-progress case in test/array-cases/ (including all 8 Hard-Case Gauntlet scenarios) on L1.
4. Deliver a precision report (fraction of L0-unanimous facts answered by L1, grouped by method x question x mode) listing all conservative waits.

Done when: 0 soundness violations; 100% of required progress witnesses pass; <= 1,500 lines; precision report reviewed. Any missed required reduction is fixed in docs/array-engine-design.md first, then code.
```

### Phase 4 `/goal` Prompt — `L2` Incremental Production Engine
```text
/goal Build the standalone incremental Array engine (src/array/ + unified src/array-width.js + encapsulated src/array-rope.js + adapted src/array-insertion-ranks.js) matching L1 under CASCADA_ARRAY_SHADOW=1 and meeting all work, stack, GC, and encapsulation budgets.

Requirements:
1. Unified src/array-width.js: absorb LengthState (eliminating array-length.js), define MAX_COUNT locally, unify CutBounds/ConcatWidths into one binary-counter block tree with thresholdAllowance, power-of-two WidthQuestions runs with compaction, and iterative drainWidthUpdates.
2. Encapsulated src/array-rope.js: orthogonal 4-field slot spans, AVL balancing, RLE coalescing, DAG placementCounts, compactLayout, individualFixedSlots/FixedDelivery, O(1) lazy orientation views (NO cyclic .mirror pointers, NO external field mutation; Object.seal enforced in test mode).
3. Pure incremental engine in src/array/: all 7 sealed SeqNode kinds, iterative worklist traversal, settled-edit fusion up to MAX_EXPR_NODES, parked/shared question tables, defectCountBounds(cap), derived (validityDeps, contentRanges) retention, and built-in engine work counters.
4. Shadow parity: run CASCADA_ARRAY_SHADOW=1 against L1 after every delivery batch across >= 100,000 generated programs (all node kinds, modes, failures, injectable MAX, settlement orders). Zero diffs on answers AND blocker sets.
5. Stress & guardrails:
   - Depth 10,000 stack safety across forward, reverse, shuffled, and interleaved settlement;
   - Canonical workloads (shrinking histories, historical point readers, concat/splice/copyWithin/reverse chains, s = s.concat(s), sparse 2**32-1) within asymptotic exponents and counter budgets;
   - Standalone heap retention oracle proving sources become GC-collectable immediately upon leaving all live contentRanges (even while validityDeps stay live);
   - Acyclic import check + Object.seal check passing.

Done when: 0 shadow parity diffs; all work/stack/heap/line budgets green; guardrails pass.
```

### Phase 5 `/goal` Prompt — All-at-Once Cutover on Branch `array-engine`
```text
/goal Integrate the verified L2 engine behind the unchanged public kernel API across all 22 Array methods, writes, queries, and cursors on branch array-engine, deleting all 13 legacy modules in the same cutover.

Requirements:
1. Build src/array/adapter.js (single kernel bridge: execution-local WeakMap<Promise, EngineNode>, ArrayView publication, validity/content lease & COW management with cycle-safe acquire-before-release, Complete gates, OperationOwner closure, retirement/re-entry) and src/array-storage.js (physical Edit fast-path executor tested for exact equivalence with Rope execution, deleting legacy sparse remap carriers).
2. Build src/array/lowering.js (all 13 structural methods, concat, indexed writes/deletes, length writes), clean src/array-sort.js (1 classifier), src/array-flat.js + zero-import src/array-flat-cycle.js, 2-path src/array-search.js, and engine-backed src/iterate.js + src/array-invocation.js.
3. Trim src/array-view.js (remove denseStorage reverse hack, obsolete lengthState hooks in src/parent-placements.js, and dead legacy paths while preserving its public contract). Migrate all 6 external .left/.right walkers to ropeChildren(node).
4. Delete superseded modules: array-sequence.js, array-sequence-layout.js, array-region.js, array-occurrences.js, array-failure-observer.js, array-append.js, array-interval.js, array-splice.js, array-layout-methods.js, array-methods.js, array-remap.js, array-length.js, array-layout.js, and Array-specific projections in error-evidence.js.
5. Migrate source-anchored fixtures/tracers (test/support.js, test/trace-runtime.js, test/fixtures/*, test/experiments/*) and rebuild test/safeguards/registry.mjs around the new engine's invariants (1 removable line per invariant + failing public witness).
6. Add permanent CI architectural guardrail tests: acyclic src/array-*.js imports, Object.seal on engine/rope nodes in test mode, and 0 method-name switches outside lowering.js/dispatch.
7. Run full verification WITH and WITHOUT CASCADA_ARRAY_SHADOW=1:
   - Ordinary and instrumented Mocha suites (zero skips);
   - All 8/8 shards of CASCADA_CONFLICT_MATRIX=full and CASCADA_SEQUENCE_SEEDS=1600 campaigns;
   - Publication pairs, ownership model, all GC/depth-5000/pending-history/shrinking-history/range-work/cursor-release/region-memory fixtures;
   - test/array-cases/ through the public API against L0 at every checkpoint + all 3 Codex audit probes;
   - Safeguard fault runner (node test/safeguards/run.mjs) + dense copy performance check vs. 12d6ef4 baseline.

Done when: every suite passes with 0 shadow diffs; all 13 legacy modules deleted; 0 duplicate decision sites, 0 circular imports, 0 private-field consumer reads; within line and performance budgets.
```

### Phase 6 `/goal` Prompt — Class-Driven Audit with Opposite-Case Duals (Repeatable)
```text
/goal Audit the frozen integrated candidate one invariant class at a time with opposite-case duals (review-only; no edits outside a scratch copy).

Classes: (1) soundness, (2) required progress & defectCountBounds, (3) shadow parity (stalls/wakeups), (4) orthogonal 4-field slot roles & repair (including ownFlag over STRUCTURAL_ERROR), (5) work & expression-size cap, (6) stack safety (depth 10,000), (7) validity vs. content retention & GC, (8) mode fallbacks & two-output mutators, (9) dual capacity caps & virtual tails, (10) write-based identity, effects & kernel lifetime.

For each class:
1. Run a generator over node kinds x question kinds x modes x pending kinds x settlement orders, pairing every positive witness with its opposite-case dual (front/back, sparse/dense, retained/removed, early/fresh/both readers, direct/receiver output, observed/unobserved predecessor).
2. Run a mutation power-check proving the generator catches injected faults in that class.
3. Reduce any finding to its exact matrix cell, sweep the entire row AND column across all routes, and record before moving on.

Done when: every class has recorded scale, seeds, dual coverage, power-check, and clean results. Two consecutive clean passes on one unchanged revision close the rewrite for merge to main.
```
