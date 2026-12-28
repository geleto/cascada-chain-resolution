# Array engine architecture

**Working proposal for the Array rewrite.** Describe an operation once. Let each reader ask for just the fact it needs about its captured version. The engine decides what follows from the available inputs. The kernel performs the required actions and publishes each result when its own prerequisites are met.

The [functional specification](array-method-specification.md) and [runtime contract](data-limitations.md#logical-arrays) govern behavior. The [live API](integration.md#array-modes) remains in place on unmigrated routes. The names and signatures below are provisional. [Prompt 2](array-rewrite-plan-claude.md#prompt-2-engine-design-and-pilot-evaluator) develops this document into the implementation reference. See the [architecture plan](array-engine-architecture-plan.md) for how we review the design and which choices still need evidence.

**Still to evaluate.** The [open design questions](#open-design-questions) collect alternatives for steps 1–8. The [Scatter storage appendix](array-engine-scatter-storage.md) explores one candidate in detail. These choices remain open.

- **Follow one operation** from [a pending insertion](#one-edit-several-answers) through [the division of responsibilities](#who-makes-each-decision) to [publication, cursor close and repair](#the-splice-from-issue-to-release).
- **Add a method** using the [method families](#method-definitions), [captured facts](#what-a-version-preserves), [architectural laws](#architectural-laws) and [shared operations](#shared-operations).
- **Consume a result** through the [kernel adapter](#kernel-integration), [reader questions](#reading-a-version), [partial answers](#partial-answers-and-independent-readers) and [consumer policies](#consumer-policies).
- **Work inside the engine** on [private structures](#private-structures), [input lifetimes](#input-lifetimes) or [evaluation](#one-evaluator-in-two-modes).
- **Check the detailed implementation choices** for [typed handoff](#typed-handoff), [bounded edits](#bounded-assignment-and-deletion), [shared evidence](#shared-error-evidence), [reader wakeups](#waking-readers) and [Scatter storage](#scatter-storage-and-projection).

## One edit, several answers

Start with a fresh Array in the default `ordered` view. In this Cascada example, `K` is a pending, unfiltered start. The spelling `a.splice!(...)` abbreviates `a!.splice(...)`.

```text
a = [7, 8]
before = a
removed = a.splice!(K, 0, 9)
```

| Question while K is held | Answer | Reason |
| --- | --- | --- |
| `before[0]` | `7` | The earlier capture keeps its own version. |
| `a.includes(7)` | `true` | The original 7 survives every outcome, even when its index moves. |
| `a[0]` | Wait | A start of 0 puts 9 first. A start of 1 leaves 7 first. |
| `a.length` | Wait | Success inserts one cell. Ordinary failure leaves two cells. |
| `a.loopLength()` | `3` | Success gives three cells. Failure gives one report and two cells. |
| `removed` | Wait | Success returns an empty Array. Failure returns the Error. |

The table shows one successful start and two uses of the same failure E. Each row begins with a fresh Array. All successful starts have the same counts, though the position of 9 can differ. The last row uses a different program with a typed start.

| Start | Indexed cells | Items in `ordered` | `removed` | Receiver writes | After shallow repair |
| --- | --- | --- | --- | --- | --- |
| `1` | `[7, 9, 8]` | `7, 9, 8` | `[]` | Length and insertion | `[7, 9, 8]` |
| Ordinary failure E | `[7, 8]` | `E, 7, 8` | E | Length and structural evidence | `[E, 7, 8]` |
| Failure through `K \| int` | `[7, 8]` | `7, 8, E` | E | Rejection only | `[7, 8]` |

On ordinary failure the insertion could have gone before 7, between 7 and 8 or after 8. Scatter preserves all three **gaps** and reports E once at the first one. The [skippable control](array-typed-thenables.md#decision-order) instead vetoes the edit and leaves a [rejected write](array-scatter-assignment.md#rejected-writes) at the terminal boundary for traversal.

For the original, unfiltered K, keep the indexed length and reports tied to the same outcome until after computing the requested fact.

- For indexed length, `Shape` gets 3 on success and 2 on failure. The bounds are `[2, 3]`.
- For the loop count, add the number of distinct first gaps to the indexed count **within each alternative**. The totals are `3 + 0` and `2 + 1`. Both bounds are 3. Adding independent bounds for the cells and reports would give `[2, 4]`. A caller relying on the count to release K would wait forever.
- For publication, both alternatives prescribe a length write. Its value and the other writes still depend on K.

The method definition specifies the roles, requested cut and output duties. Shared rules determine relevance, recovery and veto. This table explains the result on one edit. Only the [independent model](../test/reference/array-worlds/README.md) enumerates complete worlds. [Two pending edits](#two-pending-edits) show why a count alone cannot carry the information forward.

## Who makes each decision

The arrows show a live request through the incremental engine (L2). A ready answer can follow this route synchronously without parking. A check from scratch (L1) calls the same pure evaluator with its own inputs. The [module boundaries](#module-boundaries) describe source imports separately.

```mermaid
flowchart TD
    A["Kernel adapter"] -->|operation and opaque operands| B["Method definitions and lowering"]
    B -->|one description| C["Captured version and output bindings"]
    C -->|version| D["Pure evaluator"]
    R["Reader through the adapter"] -->|bound question| I["Incremental evaluation"]
    I -->|initial or resumed demand| D
    P["Providers"] -->|facts about captured inputs| D
    D -->|decided parts and remaining dependencies| I
    I -->|available progress| F["Adapter delivers or publishes"]
```

**Lowering** translates the operation into one immutable description. It names operand positions without testing readiness or retaining the argument list. The adapter binds those positions to captured versions and controls. Each output can release its own uses. The operation that owes a conversion, comparator call or storage read performs it once at its ordered turn. The evaluator receives the outcome as data.

Three facts about a version can progress independently.

| Fact | What a reader can learn | What can still be pending |
| --- | --- | --- |
| **Validity** | Whether the Array exists and is accessible | A required comparison that could fail the entire sort |
| **Shape** | Width bounds, a stable endpoint, structural admission or a loop count | Exact length, a report's position or its causes |
| **Content** | A selected value, a span or a guaranteed occurrence | Its position, presence or status when alternatives agree only on the requested fact |

A refusal to start a Complete loop leaves indexed access intact. Keep a producer's [capacity dependency](data-limitations.md#array-capacity) separate too. Possible overflow adds no wait. Apply a proof of overflow before the next dependent delivery or publication. A later proof still reaches unfinished dependent work after the layout has been compressed.

### How decisions depend on each other

Follow the [evaluation order](array-rewrite-plan-claude.md#order-of-evaluation) for the facts a question needs. The rows describe dependencies. They can share work, and a reader can finish without visiting every row.

| Decision | Information it needs or supplies |
| --- | --- |
| Access and capture | Bind the issued version, authority and duties. A root, ancestor or scope failure can block access. A veto or a required comparison can still decide whether a copy exists. |
| Relevance (D17) | Compare ordinary legal choices for each result and effect, including occupied gaps and prescribed writes. Exclude irrelevant uses before a veto or a capacity proof can hide the difference. |
| Veto (D32) | Any required skippable control failure prevents the edit. A copying result has no Array. A reached mutation records a rejection. Preserve separately owed causes and host work. |
| Ordinary recovery | Without a veto, project success or [recovery](array-recovery.md#ordinary-failures) on the predecessor. An omitted insertion can leave a gap obligation (D26), a missed write a rejection (D30) and a missing part an indexed marker (D11). Keep the writes with the outcome. |
| Capacity (D12) | Check each actual output count before clipping. Apply available proofs before dependent delivery or commit. Carry unresolved producer obligations through later selections. |
| Answer and publication | Project the requested fact. Only traversal and its count use the view policy. Check validity and effects before releasing each answer. The adapter can owe a structural write even when there is no indexed span. |

### Module boundaries

The [import check](../test/fixtures/array-dependencies.mjs) enforces the [layer rules](array-rewrite-plan-claude.md#511-guardrails). This map shows the direction of new dependencies. Keep them acyclic, including paths through the kernel.

| Responsibility | What it can use |
| --- | --- |
| Pure structures (`pure`, `indexed`, `scatter`, `container`) | Other pure structures. Only Scatter can reach its private container from outside it. |
| Evaluation (`engine`) | Pure structures and facts supplied through the provider interface |
| Incremental evaluation | The evaluator and pure structures |
| Lowering | The engine’s description interface. Only lowering interprets method names. |
| Storage | Pure structures and the kernel support modules listed in the layer rules. ArrayView receives an opaque shape handle. |
| Adapter and ready executor | Lowering, evaluation, incremental evaluation, storage and kernel services |
| Kernel clients of Array questions | The adapter and its opaque span operations |

For example, the kernel performs an ordered descriptor read. The provider exposes its captured outcome to the evaluator. The evaluator needs no storage import. [Conversion of an Array argument](#conversion-and-the-adapter) tests the same distinction when a kernel client also needs to read from the engine.

## Method definitions

Group the definitions by family in one lowering table. Only lowering dispatches controlled Array behavior by method name. It declares authority, argument roles and conversions, omissions, outputs and effects. The kernel checks authority. Readers, copiers and recovery functions need no method switch.

Use the families below to find a definition. The [method specification](array-method-specification.md#publication-by-method-family) and [positional additions](array-method-additions.md#public-surface) give the behavior.

| Family | Methods | Decision to find there |
| --- | --- | --- |
| Points and bounds | `at`, `hasOwnAt`, `lengthAtLeast`, `with`, `setAt!`, `deleteAt!` | Value, presence, threshold, dense replacement or bounded write |
| Endpoints and resize | `pop!`, `shift!`, `push!`, `unshift!`, `growTo!`, `growBy!`, `trimTo!`, `trimBy!` | Which end changes and which result the caller receives |
| Selection and replacement | `slice`, `sliceCount`, `splice!`, `toSpliced` | End versus count, removed batch, insertion and density |
| Overwrite and reversal | `fill!`, `fillCount!`, `copyWithin!`, `copyWithinCount!`, `reverse!`, `toReversed` | Source, destination, orientation and writes |
| Expansion | `concat`, `flat` | Spread, depth, retained payload and repeated occurrence |
| Ordering | `sort!`, `toSorted` | Comparison demand, failure and result ownership |
| Search | `includes`, `indexOf`, `lastIndexOf`, `lastOffsetOf` | Comparison, direction and stopping rule |
| Text | `join`, `toString` | Separator demand and element conversions |
| Traversal count | `loopLength` | Count or refusal under the captured view, without starting a loop |

Indexed assignment, deletion, static length writes and repair enter through their kernel operations. They reuse the relevant edits. View selection shares the captured layout. None needs another method table.

### What a definition should express

The definitions of `slice` and `sliceCount` both create a fresh sparse Array. They differ in how they describe the requested range.

```text
slice(start, end)         → sparseSelection(byEnd(start, end))
sliceCount(start, count)  → sparseSelection(byCount(start, count))
```

Here the arguments name positions, including omissions. These descriptions perform no conversions and read no control state. On `["A","B"]`, `sliceCount(-3,1)` yields `["A"]`. Rewriting it as `slice(-3,-2)` would yield `[]`. The [count normalizer](array-method-additions.md#counted-ranges) clips the start first. The same rule serves `fillCount!` and `copyWithinCount!`. None of these definitions needs to know about pending lengths, tree nodes or cursor delivery.

The opening `splice!` requires mutation authority. Start and deletion count are controls. The inserted 9 is a payload. The receiver and removed batch share a cut, but a required control failure can fail the direct result while leaving the receiver accessible.

The [kind of result](array-method-specification.md#1-one-operation-separate-outcomes) also determines what must wait. On separate copies of `[P]` with P held, both `pop!()` and `splice!(0,1)` leave the receiver empty immediately. The first must deliver P itself. The second can deliver an Array with P still pending in its slot.

## What a version preserves

| Concept | What stays together | What would otherwise go wrong |
| --- | --- | --- |
| Issued description | Operand positions, common decisions, output duties and prescribed effects | An edit returning an empty result could lose its required receiver write. |
| Captured version | The selected input, view and outstanding producer obligations | A later mutation could change an earlier reader's answer. |
| Cut | Original anchor and end or count, normalized against one input | Clipping could erase which side of an interruption an insertion belongs on. |
| Candidate placement | Occupant, presence, status, loss role and the selected use | A hole could silently become present `undefined`. |
| [Typed use](array-typed-thenables.md#one-error-three-uses) | The successful domain and possible failures, including permission to skip | The same E could veto a second use that should have taken ordinary recovery. |
| [Evidence reference](array-recovery.md#error-delivery-across-phases) | Confirmed causes and the choices that can still add causes | A proof that some Error exists could be mistaken for a complete diagnostic. |

Keep the [original request](array-rewrite-plan-claude.md#shared-edit-description) until its last use. On a source of length n with a trailing interruption, starts n and n + 1 both append X. The first puts X before the interruption, the second after it. A clipped index alone has lost the distinction.

When a choice is pending, keep each candidate's facts correlated. Two candidates can agree on the value a reader sees while disagreeing on presence or repair. A point read can finish on the agreement. A sparse copy still needs the distinction. Refer to the captured placement version for facts it already owns.

A [leaf](array-rewrite-plan-claude.md#53-leaf-facts) refers to a captured placement or a synthesized marker. An unresolved selection can have several candidate leaves. Keep the successful domain, disposition, failure origins and diagnostic evidence together for each use. A ready E can still have pending permission. Evaluate [permission on reuse](array-typed-thenables.md#skippability-of-a-result) before deduplicating causes. The kernel handles [transport](#typed-handoff) across storage, temporaries and native Promise boundaries. The pure rules only consume the facts available at the checkpoint.

## Architectural laws

These invariants let a caller reason about a component without inspecting its representation. Each has a limit. Generalizing past that limit can lose a write, a cause or a required early answer.

| Invariant | Who maintains it | Limit or counterexample |
| --- | --- | --- |
| Restricting a selection keeps the version it captured. | The adapter binds the input once. The edit maps the restriction to that input. | A later overwrite cannot supply an earlier read. A [narrower selection](#when-equal-answers-hide-different-versions) can exclude gaps even when it retains every cell. |
| Reversing the indexed order twice restores the original order. | The orientation and range operations map the same captured occurrences in either direction. | On `[7,8]` two `reverse!` calls still write twice. Two `toReversed` calls turn an original hole into a [present `undefined`](array-method-specification.md#5-endpoint-and-copying-families). |
| Combining independent occurrences preserves multiplicity. | Expansion assigns an output position to each emitted occurrence. Scatter keeps independent contributions distinct. | For `c = [7]`, `[c,c].flat(1)` gives `[7,7]`. Two [structural occurrences](array-scatter.md#rejoining-selections-and-repeated-inputs) can still share a report at the same first gap or owe the same Error leaf. |
| Ending one use leaves every other live use intact. | The requesting owner releases its bindings. Shared settlement and other consumers keep their own dependencies. | Closing a cursor cannot drop a [requested rank](array-iteration-views.md#captured-source-metadata). Retaining the removed batch need not retain an [insertion payload](#input-lifetimes). |
| Changing representation preserves the answer at the same checkpoint. | [Both evaluator modes](#one-evaluator-in-two-modes) use the same rules. Incremental evaluation preserves them across collapse and wakeup. | Compare the same capture, question, input outcomes and ordered effects. For a cursor, compare eligible deliveries. More than one can be legal. Matching final values alone could hide a missed early answer. |
| A delivered answer stands. | The adapter checks prerequisites and [current capacity proofs](data-limitations.md#array-capacity) before delivery. | A later overflow can still fail an unfinished use or a fresh read. A decided private span alone has no delivery guarantee. |
| Every change that can unblock a parked demand has a wakeup path. | The evaluator identifies relevant input facts. The incremental layer keeps their dependencies live through narrowing and collapse. | A changed input need not change the answer. A threshold can become ready while an exact count still waits. A capacity proof or ordered effect can independently affect publication. |

### When equal answers hide different versions

Let `badE` be an ordinary failed start with cause E. The attempted insertion fails. Its position could have been on either side of 7.

```text
a = [7]
a.splice!(badE, 0, 9)
b = a.slice(0, 1)
```

Both versions have indexed contents `[7]`, report only E and traverse as `E, 7` in `ordered`. Now take one more slice.

| Capture | Gaps that can carry E | Ordered traversal of its `slice(-1)` | Indexed cells after repairing that slice |
| --- | --- | --- | --- |
| `a` | 0 and 1 | `7, E` | `[7, E]` |
| `b` | 0 | `7` | `[7]` |

The [front cut](array-scatter.md#cuts-select-cells-and-gaps-separately) kept the leading gap and excluded the trailing one. The rear cut selects the opposite side. The engine can share the indexed span of 7. It must preserve each version’s selected gaps through later edits. Caching only the first reported gap would make the two rear reads indistinguishable.

## Shared operations

These five operations describe the geometry shared by the [method families](#method-definitions). Each works on a captured input. Several can participate in the same edit.

| Operation | What it decides once | Where the rules diverge |
| --- | --- | --- |
| Select | Which source positions and gaps belong to a request | `slice`, `sliceCount` and the removed result of `splice!` differ in their request and failure duties. A point read asks only for an indexed position. |
| Replace | Where the retained prefix, inserted items and suffix go | `splice!` and `toSpliced` differ in density and outputs. Endpoint edits supply their own gap rules and prescribed length writes. |
| Overwrite | Which source supplies each destination, preserving width and receiver gaps | `fill!` repeats a payload. `copyWithin!` reads the predecessor even on overlap. Bounded writes first check eligibility. |
| Reorient | How to read the same layout from the other end | A rear read changes the direction of the request. `reverse!` can write. `toReversed` makes a dense copy. |
| Expand | Where each selected occurrence contributes cells and gaps, including an occurrence with zero cells | `concat` decides whether to spread an operand. `flat` also owns depth, discovery and hole skipping. |

A point read, a replacement and a deletion share the calculation for a signed position. Each has its own rule for a miss. Search, text and traversal are [readers](#consumer-policies) of the resulting version. Ordering, open production and recursive discovery retain their [specialized rules](#where-the-rules-differ).

### One cut, two outputs

During evaluation a **cut** is a request normalized against one source layout, with the original anchors and omissions still available. This is the entire mapping for a successful splice. Both calls describe outputs without writing or reading physical storage.

```js
function spliceOutputs(source, request, items) {
    const cut = makeCut(source, request)
    return {
        receiver: replace(cut, items),
        removed: select(cut)
    }
}
```

A slice needs only `select(cut)`. An overlapping copy needs two coupled cuts on the same predecessor.

```text
from, to = coupledCuts(source, request)
receiver = overwrite(to, select(from))
```

Follow [both nonempty splice outputs](#two-nonempty-outputs) through publication and release. On `[A,B,C].copyWithin!(1,0,2)` the result is `[A,A,B]`. Both reads use the predecessor. The receiver keeps its gaps even where the indexed copy overwrites cells.

The shared calculation must work in both directions. A publisher asks where a captured occurrence goes. A point reader asks which occurrence can supply a position. Both use the same cut. Derive the direction requested instead of storing a second map.

The shared rules determine relevance for each result and effect, handle a required veto, apply [ordinary recovery](array-recovery.md#ordinary-failures) where applicable and check actual capacity. These are [dependencies between decisions](array-rewrite-plan-claude.md#order-of-evaluation). A single question need only pursue the decisions that can affect it.

### Positional methods

The [additional methods](array-method-additions.md#public-surface) use the same `Edit`, threshold questions, `Range`, `Members` and `ErrorBound`. Give the rear search its result coordinate and the three counted methods their own form of cut. Reuse conversion, predecessor selection, the [bounded write decision](#bounded-assignment-and-deletion), publication and release. A counted cut can normalize its start and clip its count directly. It needs no synthetic Promise for the end or intermediate method execution.

Use the existing resize transition for sparse storage, discarded entry completion, ownership and overlays. Express the four resize results as `clamp(L + offset, floor, ceiling)` with an open upper end where applicable. Keep the uncapped addition for capacity. For a finite positive `lengthAtLeast(n)`, the [threshold question](#reading-a-version) reduces to `InRange(ceil(n)−1)` in logical width arithmetic. Avoid requesting an exact count or subscribing to member diagnostics. The [special threshold cases](array-method-additions.md#signed-points-and-scalar-observations) need no range lookup.

For a failed ordinary or counted start, map result position j to its candidate suffix. Share suffix diagnostics up to the applicable end and share gap images across positions. Avoid work for every source and output pair. Compose the surviving ranges through repeated failures and release clipped uses. Apply the [composition bounds](array-rewrite-plan-claude.md#54-coordinates) and [copy proofs](array-rewrite-plan-claude.md#56-when-an-error-is-certain-one-counting-rule) to these forms.

### Coordinate arithmetic

Normalize against the captured input in each applicable outcome. Keep the original request for gap selection even when indexed clipping gives the same result. Within one edit, cancel shared terms before bounding a difference. Across edits, apply the [composition rules](array-rewrite-plan-claude.md#54-coordinates). The [Phase 2 comparison](array-rewrite-plan-claude.md#coordinate-composition-in-phase-2) decides how to retain and reuse the resulting map.

For [coupled copy coordinates](array-method-specification.md#copywithins-coupled-coordinates), establish `i >= t` and `i - t < e - s` before computing `s + (i - t)`. The offset is then nonnegative and the source is below e. Clip before adding where possible. Preserve original anchors and exact coordinates through composition.

At the incumbent limit, take `n = Number.MAX_SAFE_INTEGER`, `s = n - 2`, `e = n`, `t = 3` and `i = 4`. The correct source is `n - 1`. Computing `(s + i) - t` rounds the intermediate sum and gives `n - 2`. The [rewrite capacity](data-limitations.md#array-capacity) is smaller. The same subtraction order works under both limits.

### Where the rules differ

Use `Edit` for ordinary structural work, including bounded writes, deletion and repair. The starting design also uses it for `concat`. A `Rope` represents a decided indexed layout. The [experiments](array-rewrite-plan-claude.md#514-experiments) test whether these choices meet the work bounds.

Repair is a specialized transfer within `Edit`. The five shared operations describe common geometry. Repair also needs the [ordered projection](#counts-and-rank-lookup) of the captured structural groups. Clear receiver rejections, determine how many groups fit, then map stored groups and original cells by rank. A cleared rejection can itself constitute a write with no room for another cell. The adapter combines that result with any change to the placement’s own failure status in one publication. See the [per-question rules](array-rewrite-plan-claude.md#component-boundaries).

Keep separate rules for `Open` with a shared append allowance, `Flat` with recursive expansion and `Sort` with comparison demand. For instance, sorting two numbers can owe a comparator call even if nobody reads the result. Asking for a span can never be the only way to trigger that call.

For a successful one-level expansion, the shared projection needs both the cells emitted and the gaps carried by each occurrence.

```text
flat(1)
    skip absent cells, including flagged holes
    keep each established non-Array value as one payload
    expand each selected Array at its offset, skipping absent cells and projecting its gaps
    project outer gaps using the emitted counts
```

A child with zero cells can still contribute a gap. Two uses of the same child can have different offsets. `Flat` owns [discovery](array-method-specification.md#discovery-and-payload-retention) and hands each occurrence to the shared projection. A list of values alone would lose the structural evidence.

For finite cyclic inputs, share established bounds and placements where the same captured leaves apply. Keep remaining depth and active ancestry per unfinished occurrence. Repeated Number decrement can stop progressing at large finite depths such as `2**54`. The [cycle calculation](array-method-specification.md#discovery-and-payload-retention) must account for that case and prove capacity on the produced count before clipping.

For sorting, use the existing stable algorithm after preparation. Count clean holes as runs, retain flagged holes in order and stage the permutation privately. A certain mutating failure can reuse the owner transition for a proved capacity failure. Preserve the [comparison and publication rules](array-method-specification.md#7-sort-and-tosorted).

## Kernel integration

One [kernel adapter](array-rewrite-plan-claude.md#59-kernel-adapter) connects the engine to Cascada. Each caller sees only the part it uses.

| Caller | What crosses the boundary | What stays with the kernel |
| --- | --- | --- |
| Invocation and path operations | The issued operation, its captured inputs and separate receiver, direct result and scope duties | Authority, receiver selection, argument order and host actions |
| Readers and pending Error evidence | The same bound `ask` interface and opaque spans, even before the receiver is ready when its producer is known | Operation context, the existing evidence registry, exact outward Promise and final Error collection |
| ArrayView and storage | An opaque shape handle for the selected version, plus decided placements and structural evidence | Physical backing, parent relationships, ownership and copy-on-write |
| Publication and the ready copier | Decided spans, status, structural changes and prescribed writes for each output | Transition gates, descriptor reads, identity advancement and commit |

### Reading a version

The adapter binds `ask(question)` to a captured version and the requesting operation's existing owner. A caller asks for the smallest fact it needs. For example, these possible call sites express three different demands.

```text
lengthAtLeast(2)    ask(Shape.atLeast(2))
at(-1)              ask(cellFromEnd(0))
loopLength()        ask(Shape.loopCount())
```

The first can finish from a lower bound. The second can select a fixed suffix while the length is pending. The third combines indexed and structural facts under the selected view without opening a cursor.

The helper `cellFromEnd(0)` names a single cell at rear offset zero. Initially it builds `Range.rear(0, 1)`. If [E1](array-rewrite-plan-claude.md#514-experiments) favors a dedicated `Point`, only the request builder and engine rules need to know.

| [Question](array-rewrite-plan-claude.md#55-questions-and-evaluation) | Supplies | Example use |
| --- | --- | --- |
| `Shape` for width | Length bounds, thresholds and indexed extent | Is position 1 in range? |
| `Shape` for traversal | First interruption, admission, count or refusal, report position and logical rank bounds | Can a `complete` traversal start? |
| `Range` | A point or compressed spans in the requested orientation | Read the last cell without resolving the prefix. |
| `Members` | Guaranteed and possible occurrences, multiplicities and rank bounds | Find the surviving 7 in the opening example. |
| `ErrorBound` | Bounds on the relevant obstructions up to a requested cap | Prove an Error is unavoidable while its exact cause remains open. |

Width and traversal are two uses of the same `Shape` question. Show their inputs, completion rules and blockers separately for each node in the [question matrix](#one-evaluator-in-two-modes). A refusal can be certain while its diagnostic is still pending.

A query with [`ErrorBound`](array-rewrite-plan-claude.md#56-when-an-error-is-certain-one-counting-rule) asks for a capped interval. For `hasError`, a lower bound of one proves presence and an upper bound of zero proves absence. A whole-Array query counts surviving unplaced evidence once and a receiver rejection separately. A point consumes its own slot status. Exact collection still needs the selected causes.

The pure evaluator can supply decided facts or spans together with blockers for unfinished demands. The incremental layer shares and resumes live work. The adapter delivers available progress in the current transition. Callers can stop as soon as their answer is complete. They never subscribe to blockers, inspect the rope or replay a method. The [result shape](#what-crosses-the-evaluation-boundary) is open.

### Partial answers and independent readers

A scalar question has one final answer. A range can deliver several decided spans, in any order. The client supplies its demand through the same bound interface. Think of a copy receiving a destination offset and an opaque span for each decided part. The adapter and the requesting owner already know where to put it. The exact JavaScript signature for receiving parts is open for [Phase 2](array-engine-architecture-plan.md#step-9-validate-the-choices-in-prompt-2).

```text
a = [7, 8]
a.fill!(9, K, 1)
enough = a.lengthAtLeast(2)
b = a.slice()
found = b.includes(8)
```

With an ordinary held K, the fill can affect only slot 0. The threshold reader calls `ask(Shape.atLeast(2))`, receives `true` and finishes synchronously. A reader copying both slots calls `ask(Range.front(0, 2))`. The span at offset 1 is already decided. The search can finish on 8 and let the caller release K.

The diagram follows the logical positions of `b`. A shared backing can expose the same answers without allocating a physical copy.

```mermaid
sequenceDiagram
    participant C as Kernel clients
    participant A as Adapter
    participant I as Incremental layer
    participant R as Pure evaluator
    C->>A: Copy both positions into b
    A->>I: Ask for the captured range
    I->>R: Evaluate both positions
    R-->>I: Slot 1 is decided, slot 0 depends on K
    Note over I: Keep only the unfinished demand parked
    I-->>A: Span at offset 1
    A-->>C: Slot 1 is available on b
    Note over C,A: Search finishes and releases its own use
    A->>I: The captured start resolves to 0
    I->>R: Evaluate the remaining demand
    R-->>I: Slot 0 is decided
    I-->>A: Span at offset 0, range complete
    A-->>C: Slot 0 is available on b
```

For K = 0 the copy ends as `[9,8]`. For K = 1 it ends as `[7,8]`. Ordinary failure E gives `[E,8]` and the fill’s direct result fails. None of these paths delivers slot 1 to the copy twice. A ready start can supply the full range in the issuing transition. If K stays pending, the search remains complete.

Record delivered coverage and any outstanding dependencies before exposing progress that could resume another reader. On settlement, update shared facts before checking which local uses are still open. The completed search receives no further work. A fresh read of the same version at this checkpoint must agree with the resumed read. The [publication checks](#publishing-a-version) still apply to each span.

### Publishing a version

**Publication has its own prerequisites.** The evaluator can establish a position while publication still depends on authority or validity. Publish each eligible part once. A shared pending layout alone installs no gate on the whole Array. A structural change can require publication with no spans. On fresh `[7,8]`, dropping 9 from the opening call gives `splice!(K,0)`. It returns `[]` immediately and still prescribes a length write. Comparing the old and new cells would miss that write.

The ready copier uses the same spans. On a known `splice!` cut, one physical capture can supply both outputs. On `toSpliced`, the removed block has no consumer. The copier should skip those discarded positions. The [source probe controls](array-rewrite-plan-claude.md#59-kernel-adapter) check the keys touched as well as both results.

### Bounded assignment and deletion

Route both [final indexed edits](array-scatter-assignment.md#progress-and-verification) before installing a whole-container gate. Once an accessible logical Array and the required authority are established, hand `a[K] = v` and `delete a[K]` to the same Edit dispatch for ready, synchronous and held K. In the incumbent [assignment](../src/mutate-property.js#L70) and [deletion](../src/mutate-property.js#L194) both reach [generic key suspension](../src/mutations.js#L394-L425). Capture the predecessor bounds, selector and any payload once. Publish the determined facts and share the unresolved selection. Preserve [moving occurrences on a miss](array-iteration-views.md#fixed-slots-and-moving-occurrences) even when the predecessor length is known. Both commands acknowledge immediately. Keep their own rules for presence, failed keys, rejection and D23 writes. Retain inputs only for live uses. Never queue one wait per candidate or act against a later Array.

This exception is confined to the bounded edit. Keep the ordinary selection and scope protections when the target itself is undecided, authority is wider, a required publication can still block the receiver or a path must select a child. An earlier shape decision can still affect the push count. Record paths, native external writes and genuine whole-scope transitions keep their existing rules. Keep [callable `then` validation](../src/mutate-property.js#L23-L30) wherever it applies. A computed key on a logical Array cannot select `length` or create an ordinary `then` property.

The same `Edit` owns the predecessor bounds test and write decision. Clip and move compressed Error spans through the existing cuts. A [rejection](array-scatter-assignment.md#rejected-writes) belongs to the captured Array version. Give it a composable D10 cause reference only when needed. The reference supports exact collection and the decision whether clearing it writes. Keep the reference out of external metadata, shared counters and native adoption. It requires no indexed placement, gap, rejected-index map or edit log. Host methods retain their existing blocker, capture and repair paths.

The [deep counters](../AGENTS.md#refcount-indexing) track **presence**. Count unplaced loss once and rejection separately, even at zero length. Keep each pending contribution until its own obligation ends. Each indexed parent key sees one contribution per nonzero child summary. Propagate only changes between zero and nonzero. For example, the [same E can serve both roles](array-scatter.md#splice-on-zero-indexed-cells). Clearing the rejection must leave the other use visible to a parent’s `hasError`. Exact collection follows the surviving references and deduplicates E.

On a veto, `Shape` preserves the old bounds and reports no new gap, `Range` forwards the original spans and `Members` keeps the original occurrences. A whole-Array `ErrorBound` includes the rejection. The cursor adds its separate terminal projection for credit. The adapter publishes the version and evidence as a write even at zero cells. One decision supplies both outputs and effects.

The [incumbent no-write path](../src/array-invocation.js#L133-L150) handles a direct failure with no publication. It cannot publish a rejected Array mutation. Use the existing receiver-successor and separate direct-result path with D30 evidence and [write-based publication](array-rewrite-plan-claude.md#59-kernel-adapter). A bare failure at [mutation normalization](../src/mutations.js#L161-L173) would install blocking status. Do not restore an old ancestor over a committed sibling or add an undo log.

### Typed handoff

A [typed use](array-typed-thenables.md#error-identity-and-transport) belongs to one value occurrence. Both a pending result with known permission and a ready Error with undecided permission can cross this boundary. Keep the original delivery and carry a reference to the use when necessary. The same Error can occur in two positions with different permissions.

- Use a common receiving interface for the trusted families. Recognize them without probing arbitrary host objects. A ready expression failure can carry the reference on its existing `PoisonedValue`. A graph failure stays a bare Error. Bind the reference before unwrapping input or clearing transient evidence.
- Lower one role and conversion per argument position. Each required conversion has its own result use. A shared producer can supply a pending disposition on demand. A comparison or scalar placement can finish before it needs that disposition. Use the existing guarded continuations and release mechanism. A `Promise.all` barrier would delay decisions that depend on only part of the input.
- Carry the reference through ordinary reception, placement capture and copying, `lookupPath`, `capturePath`, `lookupPathForExpression`, `run` and the outward boundary. Return the [same native Promise](array-typed-thenables.md#native-promise-handoff). Reuse the producer’s existing owner and synchronous worklist. Keep one outward fatal obligation. Avoid unconditional Promises, duplicate subscriptions, an extra registry and allocations on healthy ready primitives.

At `9de5ff9` [Boolean evidence](../src/error-evidence.js#L117) stops refining at `certainPoison` and the [outward registration](../src/operation-result.js#L45) can clear before the first consumer reaction. These are appropriate last uses for those duties. Preserve unresolved decisions in the receiving capture. A Promise lookup at settlement, an Error identity map or a single terminal poison bit would lose information.

**Open choice for Phase 2.** Compare a trusted destination supplied at issuance with direct forwarding to a receiving holder. Bind the reference at first handoff using the captured input, version or result. Pass a [ready E with pending permission](array-typed-thenables.md#phase-2-interfaces) through a temporary into two later uses. Both must see the right disposition when it becomes known, even if the original result had no Promise. Keep ordinary reception for literals and computed keys. Reject loss of a live use, mutable last-result state or typing allocations on healthy primitives. Check [numeric conversion](#conversion-and-the-adapter) separately from transport.

## Consumer policies

The engine supplies common facts. The client interprets them. A policy can be a small function or a rule selected by a method definition.

For a clean hole, `includes(undefined)` can match, `indexOf(undefined)` skips the slot, `slice()` preserves the hole and `toReversed()` produces a present `undefined`. All four use the same [placement facts](array-rewrite-plan-claude.md#53-leaf-facts). A point value alone would erase the distinction.

Consider the search client. This sketch describes the decisions for `includes`. It can make progress in any order allowed by those decisions.

```text
includes(needle, start)
    restrict the eligible cells and gaps using the original start
    compare eligible occurrences using SameValueZero and the hole rule
    finish true on a guaranteed eligible match
    while a candidate could still match, keep its question open
    on a proved miss, return false or the failures owed by that search
```

The search owns its needle and stopping rule. `Members` can supply a guaranteed occurrence whose position is unknown. In the opening example a caller can use `includes(7)` to release K. `indexOf(7)` still needs the winning index. `includes(9)` waits because an ordinary failure of the start can lose the insertion and leave an Error. See the [search rules](array-recovery.md#searches).

For [typed searches](array-typed-thenables.md#search-by-type), use the ready values, captured categories and contracts already available. Reuse eligible ranges and keep repeated runs compressed. A type mismatch can rule out a candidate. Avoid per-Array type counters, a type index or another classification pass.

Likewise, the three [iteration views](array-iteration-views.md#first-loss-and-admission) share one recovered layout. On the ordinary failure in the opening example, `ordered` counts three, `prefix` counts one terminal Error and `complete` refuses with E. Selecting a view shares the capture. Only traversal and its count apply the policy.

The same separation applies to Error queries. `hasError` can finish on certainty while `getErrors` still needs distinct causes. The kernel owns attribution and final deduplication. This rewrite delivers completed diagnostics. Its evidence must support [later inspection of confirmed causes](streaming-compound-error-causes-plan.md#reports-in-prefix-and-ordered) without replay.

### Cursor and view selection

Use one cursor for `ordered` and admitted `complete`, with a separate grant for every reader. `Shape` uses loss roles from indexed spans and the first interruption from the gap summary. Reuse those facts for admission, prefix cuts and counts. A loss-free subtree can be skipped as a unit. Keep structural and member evidence independently selectable.

The cursor records indexed coverage separately from [report ordinals](array-scatter.md#ordinal-delivery). Normal trimming needs one scalar for the number already issued. A certified jump over unissued items can require a conditional offset. Use the same projection on the captured version to count earlier reports and locate the next one. Increment the ordinal on delivery. Only L0 needs a list per outcome. Production uses shared `Shape` dependencies without a contributor matching pass, another report index or a scheduling pass over healthy Arrays.

## Private structures

The indexed rope represents cells. The Scatter range container represents structural failures between cells. Both can use balanced trees. Their callers need different operations.

### Indexed rope

The **[indexed rope](array-rewrite-plan-claude.md#component-boundaries)** represents indexed positions as runs of captured placements or holes. Inside the engine, callers construct a span, join sequences, restrict a range, reverse orientation or read a position. The rope owns balancing, compression and subtree summaries. A client reading a range sees an [opaque span](array-rewrite-plan-claude.md#55-questions-and-evaluation).

```text
span.length               logical size, including holes
span.visitRuns(visitor)   traverse in order with early exit
span.fold(visitor)        combine pure summaries, preserving each logical use
```

A repeated value can represent a billion positions. Closing after one item should release the reader's use of the rest. Reusing a pure summary must preserve multiplicity. An actual comparator call still belongs to the operation that owes it.

### Scatter range container

Only `scatter.js` uses this pure container. It holds immutable ranges with opaque occurrence and evidence references. A clean version needs no container. [Rejected writes](array-scatter-assignment.md#rejected-writes) stay with the captured Array. Only traversal overlays a terminal diagnostic. The following operations serve the [same structural rules](array-scatter.md#scatter-selection-and-movement) for all three views.

| Operation | Responsibility |
| --- | --- |
| `add(set, lo, hi, contribution)` | Introduce one new logical contribution covering the closed interval. Fresh producers supply `[0,n]` or a singleton `[g,g]`. Interior fragments arise by projection. A gap-only control failure updates evidence through `project`. |
| `project(set, map)` | Apply one existing cut or other ordered transformation to one structural occurrence. Return an immutable set. Preserve the occurrence across every split and contraction. A selection restricts and rebases. Static resize restricts without shifting. Reuse identity only when both locations and obligations agree. A [failed slice start](array-scatter.md#failed-slice-selection) in either form takes the union of rebased images per local use. Restrict by the good end before mapping and cap only for a count. A splice successor removes exactly the selected tokens before contraction. Repair excludes whole stored occurrences before translation. Identity can return the same set. |
| `combine(parts)` | Combine actual expanded occurrences at their output offsets, including zero-width parts and a mapped outer `flat` set overlapping the child parts. Union starts at every coincidence. Use the seam shortcut only on consecutive parts. Represent repeated expansions compactly. A single receiver’s fragments are never combined as independent expansions. |
| `summarize(set, interval, demand)` | Spatial facts for a closed interval, possibly the whole domain. Ask independently for existence, extremes or structural causes. An empty interval has no matches. Return opaque references. A search constructs no Array. |
| `reports(set, demand)` | Ordered facts on the **whole captured version**. Ask for `count`, `countBeforeGap(g)`, `countBeforeRank(r)`, `locate(r,t)` or `group(j)` with just the needed group facts. Counts can stop at a requested cap, returning the lesser of the answer and the cap. Range lookup can request an original span. No spatial clipping parameter. |

Why two ways to query the same set? For a search, Scatter uses `summarize` to check whether an interruption reaches the search interval. For a cursor, Scatter uses `reports` on the original version. Advancing the cursor window must preserve the group's first gap, or the cursor could report the same interruption twice. For a new slice, Scatter uses `project` to make a selection that can have a different first gap. Traversal and repair share [one ordered projection](array-scatter.md#one-ordered-projection) to locate a single cell or report without expanding preceding items.

Keep both representations independent. If `u` has zero cells and E at its only gap, `u.slice()` retains E and `u.slice(0,0)` excludes it. Both have an empty indexed layout. A healthy Array needs no gap container. Share balancing code only where its invariants and measured costs agree. See [storage and projection](#scatter-storage-and-projection) for the candidate representation, lookup algorithm and limits of sharing.

The [width and rank indexes](array-rewrite-plan-claude.md#57-work-l2-indexes-and-collapse), finite-depth cycle calculations and [shared Error evidence](array-recovery.md#error-references) have the same boundary. A caller may need a width bound or a reference to causes. It should never need a tree node, a list of fragments or the history of earlier joins.

### Shared Error evidence

Use one shared representation in `evidence.js` for [D9 and D10 obligations](array-recovery.md#error-references). A reference preserves the role, selected member range, confirmed causes and unresolved choices for its use. Indexed cells, structural reports and rejections can share contributions without equating their selections. The kernel performs final collection, attribution and deduplication.

Share overlapping ranges even where neither contains the other. For example, after the [failed counted copy](array-recovery.md#error-references), each destination can keep its own occupant or select from the same first 64 positions. Retain that interval once. Keep a traversal frontier for collection, flatten once per requested completed result and release each spent use. Process deep chains through synchronous worklists. A whole query or failing export can visit the shared evidence directly. Share count and skip proofs for structural regions even when individual causes differ. See [unions and release](array-rewrite-plan-claude.md#58-retention).

## Input lifetimes

### Two nonempty outputs

Start with `a = [A,B,C,D]` and issue `removed = a.splice!(1,K,X)` with an ordinary held count. Assume distinct healthy values and no earlier gaps. [Lowering](#one-cut-two-outputs) describes one cut, two outputs and the receiver writes. The adapter binds the predecessor, count and payload once. It can then release the original argument list.

| Checkpoint | Receiver | Removed batch |
| --- | --- | --- |
| K held | A stays at 0 and X goes at 1. Any of B, C and D could survive. | Only B, C and D can be selected. A and X have no use here. |
| K supplies 2 | Publish `[A,X,D]`, including the length write. Receiver position 2 maps to source position 3. | Deliver `[B,C]` from source interval `[1,3)`. Position 0 maps to source position 1. |
| K fails with F on a separate run | Publish A, X and the [loss marker](array-rewrite-plan-claude.md#scatter-deletion-recovery) for the uncertain deletion. | The direct result fails with F. Release the candidates held solely for a successful batch. |

After publication and handoff, keep only the batch on one run and only the receiver on another. The first needs B and C. The second needs A, X and D. [Each output narrows independently](array-method-specification.md#restrict-source-retention-through-the-mapping). For a separate check, retain the original capture and both outputs, then overwrite `a[2]` with Z. The batch still reads `[B,C]` and the original still reads `[A,B,C,D]`.

### Release before the cut settles

The [pilot release case](array-rewrite-plan-claude.md#gate-a-checklist) isolates the payload. On `[1,2,3]` issue `removed = a.splice!(0,K,big)`. Drop the caller’s reference to `big`. Once replacement of the receiver is visible, the pending batch alone must allow `big` to be collected. A surviving capture made after the splice keeps it alive. If K supplies 1, only the first original cell is needed for `[1]`. The choice of cut can then be released.

A cursor and a [requested index](array-iteration-views.md#captured-source-metadata) can also have different lifetimes. Follow [the opening splice through cursor close](#the-splice-from-issue-to-release) and compare the [credit controls](../test/reference/array-worlds/checks/deadlines.mjs).

Keep the immutable description independent of the bindings that retain values. Each binding lasts through its last possible use. An active reader's lease, a stored parent placement and an unfinished producer have different lifetimes. Closing a reader releases its work. Shared settlement and any required comparison continue under their own owners. See [retention](array-rewrite-plan-claude.md#58-retention) and [operation work](../AGENTS.md#operation-work-lifetimes).

### Retaining and publishing captured inputs

Translate each output demand backwards through its issued mapping to find the [required source uses](array-method-specification.md#restrict-source-retention-through-the-mapping). Index live uses so a narrowing choice can release inputs without scanning unrelated consumers. Track a pending input by its property version. For layout values with no established numeric key, extend the kernel’s maintained Array backing and parent projection. A retention or copy-on-write relationship alone proves neither output membership nor a final key. Avoid unconditional lease roots around cycles. The obsolete repair-only preservation parents were removed by D01.

- Transfer an expression result, compiler reference or loop item directly from its captured placement into the receiving holder through the guarded boundary. Carry pending status, ordered transitions, validity and contained roles before extracting a raw value.
- When a destination key becomes known, install its ordinary placement and any active counter contribution before releasing provisional protection or exposing callbacks. Remove the old destination on overwrite or truncation. A retained earlier capture still owns its settlement.
- On retirement, clear reverse links, destinations and optional counter projections. Restore inactive relationships from authoritative forward captures at re-entry, stopping at active descendants. Use captured generation identities for canonical export. Test [aliases, cycles and publication](array-method-specification.md#publish-and-retire) under both successful and failed delivery.

At cutover, audit the Array callers of `placementPresent`. It treats own failure as observable presence. Sparse remapping and parent edges need data presence, status discovery also needs flagged holes, and write detection must account for moving or clearing a flag. A global change to that helper would lose one of the [required projections](array-method-specification.md#10-sparse-data-occurrence-roles-and-queries).

## One evaluator in two modes

One pure evaluator reads facts through a small provider interface. The [starting design](array-rewrite-plan-claude.md#511-guardrails) has five node kinds (`Rope`, `Edit`, `Open`, `Flat`, `Sort`) and four [questions](#reading-a-version). A point is a one-slot `Range` and `concat` lowers to `Edit`. [E1 and E3](array-rewrite-plan-claude.md#514-experiments) test those two choices.

**L1** follows the original descriptions and uses linear scans. **L2** supplies the same facts from live versions, compressed layouts and indexes. Only the incremental layer parks questions, shares wakeups and resumes from a relevant change. Ready work completes synchronously. Long chains of dependencies use iterative worklists.

A node refers to each predecessor through a small cell. In production, collapse can replace the `live` link and drop the previous reference. Shadow mode also keeps an `issued` link for L1. Both runs use the [same checkpoint](array-rewrite-plan-claude.md#shadow-checkpoints), including prior proofs and completed resets. The provider can supply a leaf, control outcome or structural summary without replaying a host action. [Where the provider stops](#what-does-a-provider-supply) is still open.

Consider `s = u.slice(0,K)`, where u has zero cells and E at its only gap. The indexed count is already zero. K = 0 excludes E and K = 1 keeps it. Collapsing the empty indexed layout in L2 must preserve the unresolved structural choice. A fresh reader and one that was already waiting must agree after either delivery.

Use the boundaries to locate a disagreement. Check the evaluation rule against [L0](../test/reference/array-worlds/README.md) for a wrong answer in both modes. If L2 diverges from L1, check the providers, collapse and wakeups. If both give the right answer but the caller observes something else, trace the adapter, including the ready copier, timing of publication and last use.

### Two pending edits

Consider two independent, ordinary starts `K1` and `K2` in the `ordered` view. Let E and F be their respective failures.

```text
a = [1]
a.splice!(K1, 0, "X")
a.push!(2)
a.splice!(K2, 0, "Y")
first = a.loopLength()
a.reverse!()
second = a.loopLength()
```

| Failed starts | Indexed cells | Reports before reversal | First count | Reports after reversal | Second count |
| --- | --- | --- | --- | --- | --- |
| Neither | 4 | 0 | 4 | 0 | 4 |
| Either one alone | 3 | 1 | 4 | 1 | 4 |
| Both | 2 | 1 | 3 | 2 | 4 |

If both starts fail, the first insertion leaves E at gaps 0 and 1. The append puts 2 after those gaps. The second insertion leaves F at gaps 0, 1 and 2. Both first report at 0, so the traversal is `{E,F}, 1, 2` with one combined report. Reversal moves E to gaps 1 and 2, while F still reaches 0. The reversed traversal is `F, 2, E, 1`.

With both starts held, `first` must wait. The result of `second` is 4 immediately under the [loop count rule](array-rewrite-plan-claude.md#iteration-and-structural-repair). Its caller can use that answer to release a start. A successful start then also fixes the earlier count at 4. A summary containing only the earlier bounds `[3, 4]` loses the reason the reversed count is fixed. [How to keep this relationship compact](#counts-across-edits) is open.

### Waking readers

Register each live question against the facts that can change its answer. Share identical questions on the same capture and stop propagation when the projected fact stays unchanged. Recompute optional bounds on demand. An exact sum waiting for its final input can remain pending even as the numeric interval narrows. Its readiness changes once. A threshold reader on the same sum can finish earlier.

This distinction matters on the [retained prefix sums](array-method-specification.md#exact-counts-and-thresholds). Forwarding every bound change would update N(N+1)/2 roots. Projecting readiness gives N final notifications with O(N log N) shared structure work. Keep separate membership, threshold and selection projections. Optional caches must avoid eager invalidation of every historical root.

Share an immutable partition of a capture across readers. Keep join, reverse and restriction on spans and balanced paths. The ready copier can place a determined dense mapping directly into private output storage. Combine endpoint counts only when each producer’s capacity proof, effects and Error obligations survive. Use last-effective-write summaries and fold repeated guards for conditional overwrites. Compact spent forwarding and release chains using synchronous worklists. See [composition and release](array-method-specification.md#composition-and-release).

## The splice from issue to release

Follow the [opening insertion](#one-edit-several-answers) across the boundaries. The kernel checks mutation authority and orders any required conversion. [Lowering](#method-definitions) names the start and deletion count as controls and 9 as payload. The adapter binds those positions and the predecessor once. The earlier capture `before` keeps its original version.

**Ready start.** With K = 1 the [same cut](#one-cut-two-outputs) puts 9 between 7 and 8 and selects an empty removed batch. The adapter can publish the receiver, including the prescribed length write, and deliver `[]` in the issuing transition. The ready copier needs the mapping and output duties. It never decides where the insertion belongs.

**Held start.** The engine can prove that 7 survives through `Members`. `Shape` counts cells and reports together in each outcome. The receiver’s loop count is 3, the direct result still needs K and the logical rank of 7 can be 0 or 1. A cursor with credit for two positions can accept 7 and request its rank. With only the first position in credit it must wait.

```mermaid
sequenceDiagram
    participant C as Ordered cursor
    participant M as Rank reader
    participant A as Adapter
    participant V as Live engine
    C->>A: Pull with two positions in credit
    A->>V: Ask for survivors and rank bounds
    V-->>A: The original 7 fits in both cases
    A-->>C: The occurrence of 7 is eligible
    Note over C: Bind 7 once
    M->>A: Request the logical index of that binding
    A->>V: Keep the exact rank demand
    C->>A: Close the cursor
    Note over A,V: Drop cursor work, retain the rank and splice duties
    A->>V: Ordinary failure E arrives for K
    V-->>A: Two cells, a leading report and rank 1 for 7
    A-->>M: Deliver the captured index 1
```

**Failure and repair.** Scatter preserves E at every possible insertion gap. The adapter publishes that structural change and the [prescribed length write](array-method-specification.md#5-endpoint-and-copying-families) even though both indexed cells stay put. The direct result fails with E. The issued binding keeps logical rank 1 and source index 0. A later repair uses the [ordered projection](#counts-and-rank-lookup) to store E before 7. The earlier capture still reads `[7,8]`.

**Veto.** Run the same program with `K | int` and the same failure. The direct result still fails with E. The only write is a [receiver rejection](array-typed-thenables.md#decision-order). It appears last in the traversal, so 7 has rank 0. Repair clears the rejection and inserts nothing. The cursor and copier consume the selected outcome without interpreting the failed argument again.

Each use ends independently. Here the pull has already returned, so closing the cursor releases its traversal state. If a pull were still outstanding, it would keep its own dependencies. The rank reader releases its dependency when the index is known. A retained version keeps the evidence it still owes. The [payload release example](#release-before-the-cut-settles) shows the complementary case where a result outlives the receiver.

## Scatter storage and projection

The [private interface](#scatter-range-container) separates the questions Scatter answers from the representation it uses. The [rules for gap membership](array-scatter.md#scatter-selection-and-movement) and [ordered reports](array-scatter.md#one-ordered-projection) apply to every implementation.

The [candidate storage](#candidate-storage-for-scatter) can change independently of these responsibilities. Share balancing primitives with the indexed rope only where invariants and measured costs agree. Keep coalescing, capacity, gap coordinates and occurrence ownership local to each structure.

### Ownership of decisions

- Lower once. Coordinates and Edit supply the same normalized cuts, original anchors and occurrence boundaries used for indexed work. Scatter selects its recovery, applies the original tie rule, supplies the gap interval and output duty and returns the structural write decision. Pass existing maps, offsets and expansion prefix counts. Avoid a second method dispatcher or stored edit language in the container.
- The evaluator handles each outcome using the same Scatter rules. Keep one opaque spatial representation across view selection and later edits. Neither indexed spans nor the adapter inspect fragments. Never reconstruct ranges from the coalesced indexed rope or attach them to every cell.
- Keep the existing node kinds and four [questions](array-rewrite-plan-claude.md#55-questions-and-evaluation). Shape combines indexed facts, the first interruption and the ordered projection as demanded per alternative for logical counts, rank and credit bounds, prefix progress and admission. The cursor owns requests, indexed coverage, ordinal progress and delivery. The existing command buffers own ordered effects and exit. Range and Members describe indexed occurrences. A consuming ErrorBound adds one obstruction for surviving unplaced evidence, independently of report count. Whole-version queries separately include a D30 rejection. Use `evidence.js` for shared unions by role and the kernel for final deduplication. Evidence and placement references stay opaque to the index. No range-specific scheduler, host action, publication path or second Error collector.
- The adapter publishes structural state and prescribed writes from the same issued version, including when there are no indexed spans. Keep source uses releasable separately for the receiver, successful removal, direct result, outer scope and historical captures. An ordinary handoff keeps the version. A visible lookup stored as data transfers no repair authority. Reuse the existing ownership and copy-on-write rules.

### Counts and rank lookup

Keep intersection and fragment visitation private. No production client needs a list of matching fragments. A Boolean can stop at a witness. A repaired position can use a first gap and its preceding report count before anyone knows its diagnostic. A request for complete evidence can share a union without resolving its future leaves. Both queries are pure projections on a decided alternative. A structural selection can pass its projected set to `reports`. A cursor always uses its original set. The evaluator combines alternatives for the same bound ordinal through `Shape`. Preserve [confirmed contributions and remaining choices](array-recovery.md#error-delivery-across-phases) for that selected report. The kernel can consume those references without learning the fragment layout or repeating the selection. A whole-version summary is a projection of the same set, never a second source of truth.

Inside `reports`, ask only for the needed count, prefix count, rank lookup or group facts. A structural group can supply its position and opaque evidence independently. Keep the structural group selectable when overlaying a terminal rejection. The traversal can know the terminal rank before it knows whether a structural group contributes there. `countBeforeGap(g)` counts distinct starts strictly below indexed gap g. `countBeforeRank(r)` counts synthesized reports strictly below logical rank r. For `C(r)` in [ordinal delivery](array-scatter.md#ordinal-delivery) use the same strict rank comparison as `locate(r,k)`, with 0 before the sequence and k at or beyond its end. No additional public methods, persisted view or list of report positions. A rank interval restricts **starts already chosen on this version**. A structural selection first clips and rebases the set, then chooses fresh starts. In the [split example](array-scatter.md#an-insertion-creates-a-clean-interior) a cursor starting after gap 0 on the original never sees a second E. The new slice does. Do not project a slice to implement a credit grant.

Use the [same interleaving of n cells with t groups](array-scatter.md#one-ordered-projection) in both directions.

- To place original cell i, compute `i + min(t,countBeforeGap(i + 1))`.
- To read rank r, `locate(r,t)` counts the p group ranks strictly before r. If p < t and the next group has rank r, return that group. Otherwise the original cell is `r − p`.
- For a span, return the original half-open run from that cell to the next stored group boundary (exclusive `g_p` if p < t, otherwise n), clipped to the request. Use shared runs and bounds to avoid expanding preceding items or emitting one answer per cell.

Reuse equal-support groups, orientation, ordered runs and prefix summaries. Derive on demand. Keep repeated expansions compact and never enumerate numeric gaps, multiplicities or every occurrence–fragment pair just to count starts. An indexed read bypasses the current Array’s unplaced groups. Looking through an earlier repair can still require its mapping of stored cells. Repair and the cursor share that calculation. Avoid a second authoritative index of reports, per-reader full scans and retained references to excluded groups.

**Partial repair.** For each decided repair use `project` once on the captured baseline to [remove stored occurrences and translate survivors](array-scatter.md#repair-and-capacity). Subsequent requests use that persistent residual set. The projection may share whole runs or remain lazy. Keep any deferred [occurrence filter](array-engine-scatter-storage.md#inverse-gap-lookup) private and scoped to its own pre-repair set. Keep a group’s payload evidence live independently of any remaining structural reader. No extra question kind, retry queue or scan of indexed cells is needed.

### Counting groups after a shift

Consider three equal cells and three independent interruptions, each confined to one gap. To build the examples, take three empty Arrays u, v and w carrying one interruption each. Move one cell from after v to before it.

| Capture | First gaps | Count in `ordered` | Count after reversal | Count after `shift!` on the original |
| --- | --- | --- | --- | --- |
| `u.concat([7],v,[7,7],w)` | `{0,1,3}` | 6 | 6 | 4 |
| `u.concat([7,7],v,[7],w)` | `{0,2,3}` | 6 | 6 | 5 |

Both outer gaps are occupied in both captures. The counts in both directions and the two endpoint flags therefore cannot predict the next count.

Take one decided layout with n ≥ 1 indexed cells. Then [`shift!`](array-method-specification.md#5-endpoint-and-copying-families) keeps every gap and maps g to `max(0, g − 1)`. This map preserves order, so the first gap of an occurrence maps to its new first gap even if the occurrence has several fragments. Only starts at 0 and 1 can merge. Use the [existing projection](#counts-and-rank-lookup) on the predecessor.

```text
k = number of distinct structural starts
q = countBeforeGap(2)
remainingGroups = k − max(0, q − 1)
```

For n = 1, q equals k. If both gaps have a start, the two groups become one. In the table q is 2 in the first row and 1 in the second. Adding the two remaining cells gives 4 and 5. In general add n − 1 cells and apply any [terminal rejection](array-scatter-assignment.md#iteration) separately, merging it with an existing terminal report. This derives a structural count for one alternative. Group evidence, credit and [counts across pending edits](#counts-across-edits) still need their own facts.

### Pending cuts and release

Keep the existing extreme tests as cheap sufficient proofs. A known protected end or an empty gap interval needs no interior lookup. Reuse indexed spans even when structural selections differ. Share the structural answer only for equivalent projections and duties on the same issued version. Test the [one-cell cases](array-scatter.md#cuts-select-cells-and-gaps-separately) in both orders, with cold and warm caches, after collapse and through the ready descriptor path. Keep a needed rear distance usable before total length settles.

The [incremental layer](array-rewrite-plan-claude.md#57-work-l2-indexes-and-collapse) owns blockers and wakeups. Preserve undecided scalar cuts or map inputs until their last use. A sorting write can forget older locations while retaining their causes. A covered value run cannot generally forget the gaps underneath it. Retain a new choice before releasing the old one. End excluded uses promptly, including pending member evidence, summary references and subscriptions. A reader’s lease, a retained graph dependency, an older capture and a pending host duty have different lifetimes. A tiny retained selection must not keep a discarded history alive through a parent pointer, a cached union or a sequence prefix.

For example, after the [descending insertions](array-rewrite-plan-claude.md#57-work-l2-indexes-and-collapse), a fill collapses the indexed data to one run. The gap still depends on the held cut. The [representation of the remaining scalar work](array-engine-scatter-storage.md#questions-to-resolve-before-choosing-storage) is open.

The number of groups stored by a repair is a `Shape` input to the [indexed coordinate calculation](array-rewrite-plan-claude.md#54-coordinates). Keep the count in the same alternative as the indexed width. The [pending repair example](array-scatter.md#pending-selections-and-release) changes slope repeatedly. Use the existing structural count demand without adding a breakpoint per start to the indexed map. Keep a pending count or lookup on the shared dependency path. Never widen a settled result or replay its history to reconstruct the count.

A clean gap query cannot discharge [D12 after capture](array-rewrite-plan-claude.md#59-kernel-adapter). On late proof abandon the failed branch’s candidate-only work, keep independent uses of the same input and honor committed effects. Test the two §5.6 exports and queued versus started native calls through a finer selection. Check [shadow parity](array-rewrite-plan-claude.md#shadow-checkpoints) before synchronous delivery, partial spans, final closure and every dependent effect, then check parked progress. Compare public facts and effects independently of fragment layout.

### Candidate storage for Scatter

The [technical appendix](array-engine-scatter-storage.md) explores disjoint gap runs with shared occurrence and evidence references. It includes [grouping](array-engine-scatter-storage.md#grouping-contributions-safely), [history sharing](array-engine-scatter-storage.md#sharing-across-versions) and [inverse gap lookup](array-engine-scatter-storage.md#inverse-gap-lookup). One history can use suffix offsets. The proposal still needs a work and release argument for joined histories and causes far from the first gap. [Phase 2](array-engine-decisions.md#cost-checks-before-choosing-a-representation) tests those limits before settling the representation.

## Open design questions

Evaluate these alternatives in [steps 1–8](array-engine-architecture-plan.md#how-well-develop-the-architecture). Keep one [deciding comparison](array-engine-architecture-plan.md#which-risks-to-check-first) per question. Replace resolved proposals with a link to the chosen design. Leave measurements to [Prompt 2](array-rewrite-plan-claude.md#prompt-2-engine-design-and-pilot-evaluator).

### What can each output reach?

**Steps 3–6.** In the [payload release example](#release-before-the-cut-settles), retaining `removed` must let `big` go once all receiver uses end. Could the ownership follow directly from which references an output can reach?

```text
OperationDesc       operand positions, roles, projections and effects, no values
shared inputs       predecessor and control references needed by both outputs
receiver node       description, required inputs and inserted payload bindings
removed node        description and required inputs only
```

Compare sharing the common inputs with binding their existing references directly on each output. Use [both discard orders](#two-nonempty-outputs) and keep K pending during the payload test. Reject a design if either output alone keeps the other’s spent inputs alive or if release loses a required publication, direct failure or earlier capture.

The [current layer rule](#module-boundaries) lets lowering use engine definitions. Can an immutable description live there without pulling evaluation into a method definition? If sharing a small set of pure definitions directly would simplify both callers, identify the specific import required. A change would need the guardrail and the import check to agree.

### What does a provider supply?

**Steps 3–5.** A provider lets the pure evaluator obtain facts about captured inputs. Compare two ways to divide that work.

- The evaluator asks the same four kinds of question about a predecessor through the provider. The provider also exposes captured controls and leaf facts.
- The evaluator derives predecessor questions itself. The provider supplies the underlying facts and reusable summaries, by scan or index.

Use the [held insertion](#one-edit-several-answers) to ask for the first cell, the loop count and Error presence. The count must be 3 while the first value and Error presence still depend on K. Compare scan and index results at each checkpoint. Repeat with [shared histories](array-rewrite-plan-claude.md#57-work-l2-indexes-and-collapse). Reject a missed answer, repeated history walk per reader, duplicated recovery rule or host action inside the provider.

### What crosses the evaluation boundary?

**Steps 4–7.** Compare this internal result sketch with returning decided facts and dependencies for the original question and tracking remaining coverage in the incremental layer.

```text
evaluate(node, question, providers)
    Complete(answer)
    Partial(decided parts, remaining demands with their blockers)
    Failed(access evidence)
```

Can each remaining demand be asked again with the same rules, even when two parts depend on one cut? A scalar can be wholly pending. A range can return a suffix first. Keep runs compressed. Compare both versions on the [partial copy](#partial-answers-and-independent-readers), with two readers, narrowing and early close. At one checkpoint, the parts already decided for a still-valid request plus the new decisions on its remainder must agree with a fresh evaluation of the same request. Check coverage, values, sufficient dependencies and duplicate delivery separately. Equivalent answers can have different span boundaries.

The client calls `ask(question)` on the bound version. How should it learn that there is no accessible Array? Compare the explicit failure above with the [kernel’s root state](array-rewrite-plan-claude.md#prompt-2-engine-design-and-pilot-evaluator). Try a pending comparator, a vetoed copy followed by an empty selection and a healthy empty range. Distinguish failed access from a valid Error cell or traversal refusal. The client needs the applicable answer or failure. Blockers and subscriptions stay internal.

A pure check can expose a missed wakeup before subscription code exists. Hold the reported dependencies fixed and vary other inputs. On the same capture, demand and ordered history, no newly decidable part should appear without a dependency changing. Then refine one dependency and compare resumption with a fresh read. Check [late capacity proofs](data-limitations.md#array-capacity) and publication prerequisites separately. Reject lost wakeups, duplicate deliveries and rescanning completed prefixes for each new span.

### Conversion and the adapter

**Steps 3, 4, 6 and 7.** A numeric start can itself be a logical Array. Follow [one converted argument](array-typed-thenables.md#one-converted-argument) through the kernel with bare P held.

```text
u = [badE | int, P]
b = ["B"]
result = b.splice!(u, 0, "Y")
```

1. Lowering names one start control. At its ordered turn, the invocation owes one [numeric conversion](../src/language-conversion.js#L126). Its implicit join reads the captured u through the adapter’s questions.
2. E proves failure. The conversion supplies that fact separately from the permission to veto and the complete causes. The engine receives **one** converted use. B at index 0 is available while the structural result of `b.slice()` still waits.
3. If P delivers 0, only skippable E remains. The kernel publishes a rejection and the slice is clean. An ordinary failure F gives mixed evidence, so the kernel publishes structural loss carrying E and F through to the slice. With `P | int` instead, the veto can be certain before the complete diagnostic.

**Import direction.** In this sketch `language-conversion.js` asks the adapter about the captured Array. Importing conversion back from the adapter violates the [client boundary](#module-boundaries) and creates a cycle. The following imports pass the [dependency check](../test/fixtures/array-dependencies.mjs) when added to the incumbent graph with an otherwise empty adapter.

```text
invocation.js → language-conversion.js → array/adapter.js
invocation.js → array/adapter.js
```

Compare having [invocation work](../src/invocation.js#L57) supply the converted use with passing a conversion operation bound to that work. Check the full import graph again with the proposed adapter dependencies. Reject any cycle, second join, duplicate conversion or delay of a proved veto until exact collection. The structural check leaves actual delivery, ordering and release to be verified on the [kernel routes](array-rewrite-plan-claude.md#59-kernel-adapter).

### Counts across edits

**Steps 2, 5, 7 and 8.** Start with the existing ordered projection. The [shift example](#counting-groups-after-a-shift) rules out relying on counts in both directions conditioned only on endpoint occupancy. Compare deriving the needed prefix counts on demand with reusing summaries of the same projection. Keep width and reports tied to the same alternative.

In the [two-insertion example](#two-pending-edits) require the first wait and the immediate 4 after reversal. Then issue `shift!` and read the count again. If both starts fail, the two groups merge at 0, giving 2. If either succeeds, the count is 3. Try both delivery orders, then repeat with a prepend in place of the append. Check counts and the first report against L0. Trace the remaining dependencies and release after each edit.

At scale measure shared work and release on [joined histories and overlapping starts](array-engine-scatter-storage.md#questions-to-resolve-before-choosing-storage). Reject extra waits, enumeration of control combinations or a full count for a reader needing only first loss. Add a summary only if the existing projection misses a measured bound.

### What does a settled call cost?

**Steps 3, 6–8.** Start each call on a fresh, clean `[1,2,3]` in `ordered`. The append `a.push!(9)` writes and returns 4. The copy `a.slice(1,3)` returns `[2,3]`. Trace both from lowering to publication. Can the executor consume the same projections without allocating an `Edit` or predecessor cell? Which rules still require evaluation? Where, if anywhere, is the descriptor copier needed?

Compare a minimal opaque handle with an absent handle on a fully settled, healthy default view. What would let the adapter derive the shape from storage in that case? Repeat with a held payload, a non-default view, a gap, a rejection and an unresolved producer. Preserve the real handle on the [pilot routes](array-rewrite-plan-claude.md#511-guardrails), the single method dispatch and the same mapping and write rules. Compare allocations and visits against the [healthy budget](array-rewrite-plan-claude.md#healthy-path-checks). Reject failure-only work on clean inputs, a lost producer dependency or a second mapping rule.
