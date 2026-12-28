# Array engine architecture

**Design proposal for Prompt 2.** An edit can have several outputs, each ready at a different time. Describe the edit once. Use the same mapping to answer a reader, publish a write and release inputs that can no longer contribute.

The [functional specification](array-method-specification.md), [boundary contract](data-limitations.md#logical-arrays) and [work bounds](work-bounds.md#controlled-array-work) govern the answers. The [incumbent API](integration.md#array-modes) still applies on unmigrated routes. See the [choices still to test](#open-design-questions), [design process](array-engine-architecture-plan.md) and [implementation work order](array-rewrite-plan-claude.md#prompt-2-engine-design-and-pilot-evaluator).

| If you want to | Start here |
| --- | --- |
| Follow a call | [A held insertion](#one-edit-several-answers) → [responsibilities](#who-makes-each-decision) → [issue to release](#the-splice-from-issue-to-release) |
| Define a method | [Definitions](#method-definitions) → [shared operations](#shared-operations) → [what a version preserves](#what-a-version-preserves) |
| Read an unfinished Array | [Questions](#reading-a-version) → [partial results](#partial-answers-and-independent-readers) → [consumer policies](#consumer-policies) |
| Connect the kernel | [Binding and release](#input-lifetimes) → [publication, typed inputs and host work](#kernel-integration) → [imports](#module-boundaries) |
| Change a representation | [Evaluation](#one-evaluator-in-two-modes) → [coordinates](#coordinate-arithmetic) → [private structures](#private-structures) → [Scatter](#scatter-storage-and-projection) → [laws](#architectural-laws) |

## One edit, several answers

Start with a fresh Array in the default `ordered` view. In this Cascada example, the bang authorizes mutation. `a.splice!(…)` abbreviates `a!.splice(…)`. The start K is a **control**. Its value determines where to edit. The 9 is a **payload**. It is stored as data. Hold K pending. As throughout the examples, an [ordinary control](array-typed-thenables.md#pending-controls) can fail but its conversion cannot veto. An arbitrary Promise without that proof has a wider set of outcomes.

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

Run the edit on fresh owners. A ready 1 and a thenable supplying 1 synchronously take the first row before return. A later 1 takes it on delivery. The last row filters the start. E identifies the [original diagnostic](#typed-handoff) in both failure cases. The returned values differ when reused as controls.

| Start | Indexed cells | Items in `ordered` | `removed` | Receiver writes | After shallow repair |
| --- | --- | --- | --- | --- | --- |
| `1` | `[7, 9, 8]` | `7, 9, 8` | `[]` | Length and insertion | `[7, 9, 8]` |
| Ordinary failure E | `[7, 8]` | `E, 7, 8` | Ordinary failure (E) | Length and structural evidence | `[E, 7, 8]` |
| Failure through `K \| int` | `[7, 8]` | `7, 8, E` | Skippable failure (E) | Rejection only | `[7, 8]` |

On ordinary failure the insertion could have gone before 7, between 7 and 8 or after 8. These are **gaps** 0, 1 and 2. [Scatter](array-scatter.md) is the recovery rule that keeps the surviving cells and records this one loss at all three possible gaps. An ordered loop reports E once at the first such gap. The [skippable control](array-typed-thenables.md#decision-order) instead vetoes the edit and leaves a [rejected write](array-scatter-assignment.md#rejected-writes) at the terminal boundary for traversal.

For the original, unfiltered K, keep the indexed length and reports tied to the same outcome until after computing the requested fact.

- For indexed length, `Shape` gets 3 on success and 2 on failure. The bounds are `[2, 3]`.
- For the loop count, add the number of distinct first gaps to the indexed count **within each alternative**. The totals are `3 + 0` and `2 + 1`. Both bounds are 3. Adding independent bounds for the cells and reports would give `[2, 4]`. A caller relying on the count to release K would wait forever.
- For publication, both alternatives prescribe a length write. Its value and the other writes still depend on K.

Only the [independent model](../test/reference/array-worlds/README.md) enumerates complete worlds. [Two pending edits](#two-pending-edits) show why a count alone cannot carry the information forward.

With no delivery, the first table remains true indefinitely. None of the three edits changes `before` or its identity. Each changes the receiver’s identity, even the rejection alone. Removing the 9 from the program gives `splice!(K,0)`. Now no start can select a cell or a gap. Deliver `[]` and publish the prescribed length write **without using K**. This is why a method needs a description of its effects even when its result is already known.

## Who makes each decision

A **version** fixes the Array a caller selected at a particular point in the program. Its inputs can finish later. A **placement** is one logical location, such as the second slot, including its captured state. An **occurrence** is one use of an input in that version. A slot can still be choosing between occurrences. An occurrence can survive while its final slot is unknown.

The unit of work is a **question about one captured output**. It never follows the current owner to a later version.

| Owner | Decision | Caller can ignore |
| --- | --- | --- |
| Kernel operation | Select the receiver and authority, capture inputs, order and execute required actions, commit effects | How the engine proves a selection |
| Lowering | Interpret the method name once, specifying roles, requests and duties | Whether a control is ready |
| Shared evaluator | Project an output back to its suppliers, or a supplier forward to its uses. Decide relevance, recovery, writes and the requested facts | Storage, host calls, subscriptions and time |
| Incremental evaluation | Share outstanding questions, resume the affected parts and retire spent dependencies | Which method was called |
| Adapter | Bind captures to those rules and deliver the results into existing kernel work | The private layout and how a client decides to stop |
| Search, text, cursor, query or export client | Interpret the requested facts for this reader and end its use | How an edit, an index or a predecessor works |

Three boundaries suffice. This is pseudocode for the rest of the document. Names denote operations and fields. They do not prescribe a heap object for each line.

```text
description = lower(name, positions)          // no values or readiness
bind(work, description, captures)             // supplies the operation's output destinations

ask = reader(capturedOutput, owner)
answer = ask(question, takePart?)            // sync first, progress during the call too

evaluate(output, demand, facts)               // pure, one rule in both modes
    → decided parts (including writes and actions), residual demands or inaccessible output
```

For the opening splice, lowering says which arguments define the cut. Binding gives its start one converted use and gives the inserted value to the receiver alone. An ordered cursor asks whether the original 7 survives and where it might appear in the loop. With credit for the first two logical positions, either rank fits. The cursor can receive 7 now. The [walkthrough](#the-splice-from-issue-to-release) follows the remaining uses.

Consider two simpler engines. An eager editor can copy once and serve cheap reads, but waiting for a finished successor strands the caller that needs the count to release K. Adding a separate early-answer interpreter duplicates the mapping and failure rules. A lazy chain of method calls can avoid the copy, but asking each reader to walk it repeats history, retains discarded operands and has no owner for an unread sort’s comparator. Run decided spans directly and use the *same projections* to retain just the work that remains. A general graph of a future for every fact at every position would also charge a billion holes for a one-cell read. Most projections are ordinary function calls. Only live dependencies need wiring.

### How decisions depend on each other

Keep three logical questions distinct on each output.

- **Validity** asks whether this output exists and can be accessed. A comparison can still fail a whole sort. A veto can prevent even an empty copy.
- **Shape** includes indexed bounds, loss and report positions. It can answer a threshold, an admission test or a count without supplying a value.
- **Content** includes placement, status, value and occurrence facts. A surviving item can be known before its position. A position can be fixed before its item.

The kernel combines the output's existence with access to the selected root, ancestors and scope. Hold only answers requiring that access. For example, `hasError` can already be true on every remaining outcome of a sort, even while a reader cannot see any permutation. Publish a usable version with pending shape or content as soon as access permits. A refused Complete traversal leaves access intact. A [capacity dependency](#late-capacity-proof) follows the version without blocking access on possibility alone.

The [order of evaluation](array-rewrite-plan-claude.md#order-of-evaluation) constrains deductions, without requiring a pass per row.

| Decision | Information it needs or supplies |
| --- | --- |
| Access and capture | Bind the issued version, authority and duties. A root, ancestor or scope failure can block access. A veto or a required comparison can still decide whether a copy exists. |
| Relevance (D17) | Compare ordinary legal choices for each result and effect, including occupied gaps and prescribed writes. Exclude irrelevant uses before a veto or a capacity proof can hide the difference. |
| Veto (D32) | Any required skippable control failure prevents the edit. A copying result has no Array. A reached mutation records a rejection. Preserve separately owed causes and host work. |
| Ordinary recovery | Without a veto, project success or [recovery](array-recovery.md#ordinary-failures) on the predecessor. An omitted insertion can leave a gap obligation (D26), a missed write a rejection (D30) and a missing part an indexed marker (D11). Keep the writes with the outcome. |
| Capacity (D12) | Check each actual output count before clipping. Apply available proofs before dependent delivery or commit. Carry unresolved producer obligations through later selections. |
| Answer and publication | Project the requested fact. Only traversal and its count use the view policy. Check validity and effects before releasing each answer. The adapter can owe a structural write even when there is no indexed span. |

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

A method author names the arguments by **position**, including omissions. A definition describes a cut and says what to do with it. It cannot inspect a Promise, run a conversion or ask for length.

```text
slice(s, e)       → sparseSelection(byEnd(start(s), end(e)))
sliceCount(s, c)  → sparseSelection(byCount(start(s), countOrZero(c)))

splice!(s, c, ...xs)
    request = byCount(start(s), spliceCount(s, c))
    mutate(receiver = replacement(request, payloads(xs)),
           result   = sparseSelection(request),
           writes   = spliceWrites)             // includes length

toSpliced(s, c, ...xs)
    request = byCount(start(s), spliceCount(s, c))
    copy(dense(replacement(request, payloads(xs))))

copyWithin!(t, s, e)
    request = coupled(target(t), byEnd(start(s), end(e)))
    mutate(receiver = overwriteFrom(request), result = receiver, writes = copyWrites)
```

`start`, `end` and the count forms declare the conversion and defaults at the position. The normalizer applies them when needed. For `splice!`, omitting both controls removes nothing. A start alone deletes through the end. Explicit `undefined` for the count means zero. The remaining arguments are stored data. No input becomes a control merely because it fails.

On `["A","B"]`, `sliceCount(-3,1)` gives `["A"]`. Rewriting this as `slice(-3,-2)` gives `[]`. Normalize the start before advancing by the requested count. Reuse [that cut](array-method-additions.md#counted-ranges) for `fillCount!` and `copyWithinCount!`. On an empty Array with only gap E, `slice(0)` retains E while `sliceCount(0)` is clean. The end can be after the last gap even when neither request encloses a cell.

The output duties matter just as much as the cut. On separate copies of `[P]` with P held, `pop!()` and `splice!(0,1)` can both publish length zero immediately. The first must deliver P itself. The second can deliver an Array with P still pending in its slot. A failed required control can fail the removed result and leave the receiver accessible. A successful removal of an Error still succeeds.

Use ordinary functions that build small immutable descriptions. Compare the descriptions of a mutation and a selection below. These are roles and parameters, with named numeric tags in code. The table doubles as the input to [binding](#what-can-each-output-reach). No expression interpreter is needed.

| Field | `splice!(K,0,9)` | `sliceCount(K,0)` |
| --- | --- | --- |
| Authority | Receiver mutation | Observation |
| Input positions | Start at 0, count at 1, payloads from 2 | Start at 0, count at 1 |
| Request | Counted, with splice defaults | Counted, with zero default |
| Outputs | Receiver replacement, sparse batch on success | Fresh sparse selection |
| Effects and completion | Splice writes and required direct failure | Copy validity and regional recovery |

Borrow static parts across calls. Specialize only what must survive, such as the original converted start or a reference to it. A closure over the call could pin both outputs and invite repeated conversions.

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

An issued request becomes a **cut** when the shared edit applies it to one captured layout. `makeCut` supplies cell boundaries i and j, which side of their tied gaps the cuts fall on and the original distances for later refinement. Leave a dependent endpoint relative to that layout while length is unknown. Here is the calculation behind the definitions. Either output may be asked for first.

```text
cut = makeCut(source.shape, request, controls)
removed  = select(source, cut)
receiver = replace(source, cut, items)

from, to = coupledCuts(source.shape, copyRequest, controls)
receiver = overwrite(source, to, select(source, from))
```

For a successful replacement let `d = max(0, j − i)` and k be the insertion width. A selected cell x goes to `x − i` in the batch. A retained cell stays at x before i and goes to `x − d + k` after the deletion. In reverse, receiver slot y asks for source y before i, inserted `y − i` in the next k positions, or source `y − k + d` beyond. The publisher, reader and [release calculation](#two-nonempty-outputs) can apply these translations to spans. They share one description of the pieces, with no separate forward index for each reader.

For gaps the [selection](array-scatter.md#cuts-select-cells-and-gaps-separately) is the closed interval `[i + afterLeft, j − beforeRight]`. The sides count as 0 or 1. An inverted interval is empty. Keep the original right cut even when it lies before i. In `["A"].concat(u,["B"])` with u empty except for E at 0, `slice(1,-1)` takes just E. `slice(1,1)` takes nothing. Scatter takes the intersection for the batch and the complement for the receiver **before** contraction and insertion. The receiver transforms its interruptions once, however many indexed pieces name the predecessor.

For `[A,B,C].copyWithin!(1,0,2)` the source is `[0,2)` and the target `[1,3)`. Reading destination 2 asks for old slot 1. Going forward, old A supplies 0 and 1, B supplies 2 and C supplies nothing. The result is `[A,A,B]` with the old receiver gaps. Implementing this as a splice of the selected cells would move gaps and could drop evidence. `copyWithin!(0,0,K)` proves self-copy before demanding K. Copying A onto a second A at another index can prescribe a real write even though a value comparison sees no difference. Record the write decision separately from the mapping.

### What happens when the request fails

The shared edit first asks which ordinary choices can affect **each duty**. It can ignore a control for a read and still need it for publication. Only a required control can veto. For a veto, publish the reached receiver's rejection and fail the direct result. A vetoed copy has no Array. For ordinary failure, use the [recovery map](array-recovery.md#ordinary-failures) on the captured input. Do not feed a guessed successful cut into either output.

For instance, a failed splice count with established start can keep the inserted items. Compute possible deletion candidates on the old cells. If a run must compress to one loss marker, insert the established items first and then compress the displaced run. Keep individual candidates where the rule requires marking instead. A failed start can independently leave an omitted insertion over possible gaps. The direct failed result needs its causes even when no batch escapes. This separation lets the definition stay the same with a held start, a filtered count, a failed payload or an occupied gap.

### Positional methods

The [additional methods](array-method-additions.md#public-surface) use the same `Edit`, threshold questions, `Range`, `Members` and `ErrorBound`. Give the rear search its result coordinate and the three counted methods their own form of cut. Reuse conversion, predecessor selection, the [bounded write decision](#bounded-assignment-and-deletion), publication and release. A counted cut can normalize its start and clip its count directly. It needs no synthetic Promise for the end or intermediate method execution.

Use the existing resize transition for sparse storage, discarded entry completion, ownership and overlays. Express the four resize results as `clamp(L + offset, floor, ceiling)` with an open upper end where applicable. Keep the uncapped addition for capacity. For a finite positive `lengthAtLeast(n)`, the [threshold question](#reading-a-version) reduces to `InRange(ceil(n)−1)` in logical width arithmetic. Avoid requesting an exact count or subscribing to member diagnostics. The [special threshold cases](array-method-additions.md#signed-points-and-scalar-observations) need no range lookup.

For a failed ordinary or counted start, map result position j to its candidate suffix. Share suffix diagnostics up to the applicable end and share gap images across positions. Avoid work for every source and output pair. Compose the surviving ranges through repeated failures and release clipped uses. Apply the [composition bounds](array-rewrite-plan-claude.md#54-coordinates) and [copy proofs](array-rewrite-plan-claude.md#56-when-an-error-is-certain-one-counting-rule) to these forms.

### Where the rules differ

Start with five [node kinds](array-rewrite-plan-claude.md#52-nodes). A node describes a version that may survive the call. The kinds distinguish how new facts are produced. A decided layout is a `Rope`, even with pending payloads or surviving gaps. An `Edit` can draw from several predecessors, so `concat` starts here. It spreads an Array's actual cells and gaps once per operand, stores a known scalar and accounts for a missing unclassified part with one indexed loss marker (D11). A typed scalar that fails still occupies one **payload** slot. Reconsider a separate Concat only on [E3 evidence](array-rewrite-plan-claude.md#514-experiments).

**Repair** is an Edit with a different transfer. Use the [ordered projection](#counts-and-rank-lookup) to insert exactly the groups that fit. Ordinary concatenation could double a split contribution or keep a stored group alive. The adapter clears any receiver rejection and the placement's own failure in that same publication. This can write even with no spare cells.

**Open** has a live issuer. Capture the reserved contributions and the issuer's [shared remaining allowance](array-recovery.md#open-producers). With a ceiling of two, a nested issuer spending one position on a missing contribution leaves at most one more for the whole entry. A later trim cannot refund it. A sum of independent part maxima loses that proof. Use an endpoint append for a committed contribution. Narrow the allowance, missing-output possibility and seal at the issuer. A healthy-only producer can admit Complete before sealing. The kernel still owns entry order and any scope gate.

**Flat** discovers contributions. Reuse expansion only *after* deciding what an occurrence contributes.

```text
flat(1) over the captured source
    project each outer gap to the count emitted so far
    skip absent cells before reading status
    for a present cell, ask whether expansion is required
        known scalar       → retain the payload
        selected Array     → expand at that offset, skipping absent cells
        unknown            → keep a local pending contribution
        failed discovery   → place a loss marker here
```

For `c = [,7]`, `[c,c].flat(1)` emits two 7s. With the gap-only u in place of c it emits no cells, yet both contributions reach gap 0. An intervening X would separate their reports. Share captured presence, payload references and width proofs. Carry offsets, active ancestry and depth per occurrence. A visited set for the whole walk would suppress aliases. An unlimited back edge gives a marker. A finite singleton cycle can retain a child even at `2**54`, where repeated Number decrement can stall. Reuse [cycle arithmetic](array-method-specification.md#discovery-and-payload-retention) and prove capacity on the produced count before clipping.

While depth is held, compare zero with positive depth at one common depth across siblings. `[[1,2],[]]` has width two either way. Beyond the [required frontier](array-method-specification.md#failed-depth) width can stay open. On ordinary depth failure use the depth-zero skeleton, mark lost expansions, retain independent leaves and include represented child Errors. Only actual expansions promote inner gaps. A source containing just a gap needs no depth at all.

**Sort** can owe an action with no reader. The evaluator establishes demand and consumes preparation and comparison outcomes as facts. The kernel operation drives required work at its ordered turn even if nobody asks for a result. It prepares default keys or one alias-preserving comparator snapshot and runs the stable algorithm once. Its private permutation can place clean hole runs compactly and retain flagged holes in order. Every actual sorting write spreads the surviving structural evidence over all gaps. Sparse sort of holes alone writes nothing.

| Program on a fresh owner | Action and publication boundary |
| --- | --- |
| `[1,1].sort!(cmp)`, result ignored | Two sortable occurrences still require the comparison. No partial permutation can escape, even at a known equal value. |
| `[,1].sort!(42)` | One sortable occurrence skips comparator validation. Still move 1 and its following hole into order. |
| `[1,P].toSorted(42)` | Wait. An `undefined` P can remove comparator demand. A second number makes selection fail. |
| `[2,1,P].sort!(42)` | Report invalid comparator without waiting for P or doing callback-only export. Retain P in the blocked repair baseline. |
| `[E,1].sort!(cmp)`, ordinary pending comparator | Invalid selection or consumption of E blocks the same owner. Publish that status with pending cause. Exact repair can finish before the cause. A possible veto would keep the owner decision open. |

The [whole-sort barrier](array-method-specification.md#whole-array-failure) protects even an established suffix. Keep action progress on the operation, separately from the permutation and from read dependencies. A second reader or a cache miss cannot repeat a comparison.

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

Keep each candidate's facts correlated. Suppose a slot can be A covered by a flag or an indexed loss marker F. Its `hasError` is true now. Separate sets of occupants and flags would invent an unflagged A. Exact repair needs the choice because it can expose A or leave F. A point, a sparse copy and a write can all need different facts from that same choice.

A [leaf](array-rewrite-plan-claude.md#53-leaf-facts) refers to a captured placement or a synthesized marker. An unresolved selection can have several candidate leaves. Keep the successful domain, disposition, failure origins and diagnostic evidence together for each use. A delivered failure can still have pending permission. Evaluate [permission on reuse](array-typed-thenables.md#skippability-of-a-result) before deduplicating causes. The kernel handles [transport](#typed-handoff) across storage, temporaries and native Promise boundaries. The pure rules only consume the facts available at the checkpoint.

Separate three kinds of failure location. A loss marker occupies a slot. A structural occurrence has gap support and local evidence, including on an empty Array. A rejected write stays on this receiver even if the last slot is popped. A fresh selection can take the first two, while only a retained Array value carries its receiver history. The view affects traversal of these facts. Replacing a view does no classification.

Keep the reference as small as its proof allows. Presence can come from a whole hole run. A covered slot can point to the original placement and its own flag. A healthy primitive needs no origin set. For a pending choice the reader may use the common answer early, including the sign of zero. Collapse the actual alternatives only when they agree on **all remaining uses**. A flagged hole contributes no child edge. Moving it can write, and repairing it can restore absence. Densifying it first makes the repair expose present `undefined`.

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

## One evaluator in two modes

One pure evaluator reads facts through a small provider interface. The [starting design](array-rewrite-plan-claude.md#511-guardrails) has five node kinds (`Rope`, `Edit`, `Open`, `Flat`, `Sort`) and four [questions](#reading-a-version). A point is a one-slot `Range` and `concat` lowers to `Edit`. [E1 and E3](array-rewrite-plan-claude.md#514-experiments) test those two choices.

**L1** follows the original descriptions and uses linear scans. **L2** supplies the same facts from live versions, compressed layouts and indexes. Only the incremental layer parks questions, shares wakeups and resumes from a relevant change. Ready work completes synchronously. Long chains of dependencies use iterative worklists.

An immutable output names its predecessors through **links**. In shadow mode a link keeps its original `issued` target for L1. L2 alone can redirect the `live` target to an equivalent restricted or collapsed representation. Production keeps only what live uses need. In [shadow comparisons](array-rewrite-plan-claude.md#shadow-checkpoints) freeze issued descriptions and rope nodes. Compare at the same checkpoint, including part selection, proofs and completed replacements. A replay given just the final values could change which producer failed.

### Reading a version

```text
ask = reader(captured, work)                   // work is the existing owner

enough = ask(Shape.atLeast(2))
last   = ask(cellFromEnd(0))                   // Range.rear(0, 1)
count  = ask(Shape.loopCount())
copy   = ask(Range.front(0, 2), put)           // put(offset, opaqueSpan)
```

An exact scalar or single cell returns its answer now or by guarded continuation. A cell answer distinguishes a miss, a hole and a captured placement with its status. A client asks only for the fields it consumes.

With `takePart`, `ask` streams independently usable answers and returns completion or a pending completion. A range supplies `put(offset, span)` in the request's orientation. An empty range completes without a part. A membership request can supply a compressed group of occurrences with multiplicity, eligibility and indexed rank bounds. A caller needing order can ask for the next prefix or suffix.

Use the same early-stop convention for `takePart` and for a run visitor. Returning false accepts the current part and ends **that demand**. Skip all further reads for it, drop its residuals and finish this request normally. A search can thus stop at a hit before the next Proxy slot. The operation still owns any independent required effects and completion. A cursor with another pull must keep its coverage.

Refer to the kernel's captured access state from each question. A failed root supplies the access failure to the operation. A successful cell answer may carry E. A traversal answer can say that Complete refuses and supply the structural evidence. The latter two leave the Array accessible. Only an unfinished demand needs a callback. No client handles a subscription.

For `a = [1].concat(P,[9])` with P unclassified, `at(-1)` gets 9 now and can release P. `at(-2)` waits because P can supply `[]` or `[8]`. Length followed by subtraction would strand the first caller. If [E1](array-rewrite-plan-claude.md#514-experiments) justifies a separate Point, change the request builder and engine rules. The call above stays the same.

| [Question](array-rewrite-plan-claude.md#55-questions-and-evaluation) | Supplies | Example use |
| --- | --- | --- |
| `Shape` for width | Length bounds, thresholds and indexed extent | Is position 1 in range? |
| `Shape` for traversal | First interruption, admission, count or refusal, report position and logical rank bounds | Can a `complete` traversal start? |
| `Range` | A point or compressed spans in the requested orientation | Read the last cell without resolving the prefix. |
| `Members` | Guaranteed and possible occurrences, multiplicities and indexed rank bounds | Find the surviving 7 in the opening example. |
| `ErrorBound` | Capped lower and upper bounds on relevant obstructions | Prove an Error is unavoidable while the diagnostic is open. |

Use one Shape projection of the captured indexed roles and topology for all views. `Members` can supply a surviving occurrence before `Range` can place it. Shape translates indexed to logical ranks **within the same outcome**. Neither a loop nor a compiler has to count reports. `ErrorBound` consumes the selected version, range, observer and cap. Its [client fold](#consumer-policies) can finish before a diagnostic does.

### What does a provider supply?

**Choose data access below the rules.** The evaluator derives every predecessor question. A provider supplies the primitive facts and reusable pure aggregates the rule reads. It may use the same aggregate by scan or by lookup. Giving providers their own predecessor query engines would require a second definition of where recovery, agreement and correlation apply.

```text
evaluate(output, demand, facts)
    n = facts.resolve(output.link)            // description and output port
    … = facts.use(ref, neededFields)         // one captured or converted use
    … = facts.slot(ref, neededFields)        // captured placement facts
    … = facts.summary(part, interval, direction, measure)
    … = evaluate(predecessor, subdemand, facts)
```

These are possible reads. The last line is a dependency between rules, traversed with a synchronous worklist for history. Each read gives the facts available now and identifies which inputs can refine the requested fields. The lowered role and current relevance tell the issuing work when to perform a conversion. A dependency can name that result before the conversion finishes. The provider cannot initiate it.

| Read | L1 source | L2 source | Example result at this checkpoint |
| --- | --- | --- | --- |
| `resolve` | Issued link | Live link | The selected output of the edit, or its equivalent decided span |
| `use` | Captured input at issue plus supplied outcomes | The same use, narrowed on delivery | Number and E known, permission still dependent on the selector |
| `slot` | Captured placement including status | The same placement through a run or a retained restriction | Underlying absence certain, status present, diagnostic still pending |
| `summary` | Fold the issued contributions | Fold matching subtrees, scanning on a miss | Width in [2,3], enough for threshold 2, exact value still tied to K |

Evidence is a field of the relevant use, placement or structural contribution. A diagnostic request can take its reference. A Boolean can stop at certainty. Neither supply path inspects a host object.

A measure has a pure base case, combination and restriction law, for example the width of a concatenation or presence in an oriented subspan. L1 folds the issued pieces. L2 can use subtree summaries, skip a proved exterior or seek a threshold crossing. A cache hit must establish the same bound, applicable input range and dependency on unsettled facts. On a miss use the same fold. Correlated alternatives need the [common transfer](#two-pending-edits) before combining bounds. A generic sum of summaries cannot decide that step.

Take the held insertion. The rule asks for the predecessor width 2, zero prior reports, the start possibilities and one inserted occurrence. On the count request it uses the two totals of 3 and releases its use of K. For a first-cell read it maps back to old 7 or inserted 9 and keeps K. For whole `hasError` it combines a clean success with a failed start giving structural evidence. Bounds `[0,1]` keep K too. No provider gets to return the method's result. The [full trace](#the-splice-from-issue-to-release) adds the publication checks.

### What crosses the evaluation boundary?

Return **decided parts and restricted residuals**. The following is an algebra of results, with a direct return for the common ready case.

```text
decided(part, answer)       // data, a write decision or a required action
pending(rest, inputs)       // the same demand restricted to what remains
inaccessible(evidence)      // this output failed its access test
```

An issued operation also demands its **prescribed effects**. Lowering names the duties. Binding keeps them live independently of any reader. Use the same returns for effect decisions. Only the adapter sees these additional parts.

```text
decided(write(destination), store(placement) | remove | apply(change) | unchanged)
decided(action(step), required(inputs) | unnecessary)
pending(write(destination), [selector])
pending(action(sort), [secondSortable])
pending(permutation, [outcome(sort)])
```

A destination can be a span, length, status, structural change or rejection. An action names a conversion or ordered host step on this issue. Its inputs are captured references. In `[1,P].toSorted(cmp)` the need for comparison can still depend on P. With two ready numbers and a prepared comparator the action is required even while its outcome is pending. A failed data output can still owe a rejection or scope write. [Publication](#publishing-a-version) consumes those parts once. No effect log or new client question is needed.

One evaluation may give several decided and pending parts. A wholly pending scalar has one residual. A narrower bound can settle a threshold while leaving a residual for an exact number. An inaccessible result ends dependent data access. The evidence can still need work for exact reporting. A possible veto on a copying call holds even `slice(0,0)` of the copy. Ordinary failure with regional recovery allows a proved clean empty cut. A pending comparator can hold the whole sort. Validity can thus block a **public** answer even when its geometric part is decided privately. Store the decided part only while a live user needs it. The adapter orders delivery against the kernel's gate and [capacity checks](#late-capacity-proof).

Each residual names its original capture, question and remaining coverage, including any shared selector. Its inputs are references to refinable facts, such as the bound crossing for a rank, the selected count or the access outcome. For example, a range with known right half and undecided left half emits the right span and a request for just the left half. An answer that is already known never needs a blocker for evaluation. Keep residuals as descriptions, without a continuation per position. Returning only a set of blockers for the original request would leave the incremental layer to rediscover which half of a copy to retry and where two halves use the same cut.

**Law.** For each data field and each effect duty, decided and residual coverage partition the request. At an unchanged access boundary the accumulated parts plus a fresh evaluation of the residuals must agree with a fresh evaluation of the entire demand, up to run boundaries and legal cursor choices. Holding the listed inputs fixed while varying other inputs must never unlock a missing part. Include changes that only narrow a bound, enable a host action or make failure certain. Check delivery prerequisites separately, even when evaluation has no residual. A failure after earlier delivery closes only the uses still subject to it.

### Partial answers and independent readers

```text
a = [7, 8]
a.fill!(9, K, 1)
enough = a.lengthAtLeast(2)
b = a.slice()
found = b.includes(8)
```

An ordinary held K can affect only slot 0. `ask(Shape.atLeast(2))` returns true. `ask(Range.front(0,2), put)` gets a part at offset 1 and a pending completion. Search can finish on 8 and let the caller release K. The diagram follows logical positions. A shared backing can give the same answers without materializing a copy.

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

Give a second reader the same range. Both can use the same mapping and unresolved start. Each gets its own offset 1. Close one reader before K arrives. Detach its destination and pending use, leaving the shared mapping and the other's residual `[0,1)`. A fresh reader after delivery gets both positions. The surviving reader gets only offset 0. Compare their **accumulated** placements and the separate fill outcome. If K stays held, retain no reference to the closed destination from K.

Now replace 9 with a pending P. Resolving P cannot move the right span or decide whether slot 0 is written. Resolving K to 1 releases the use of the fill payload even if P never settles. K = 0 selects the captured P, enough to transfer the placement while a read of its value still waits. On ordinary K failure use [D9](array-recovery.md#ordinary-failures) for the represented occupants. A demand for causes must cover those dependencies too. A dependency list correct for placement selection need not suffice for a diagnostic.

### Waking readers

1. On a live transition, finish shared input settlement and required index maintenance. Apply available producer proofs. Keep FIFO order for conflicting work, including work that suspends again.
2. Install changed dependencies, retire spent ones and record delivery coverage **before** exposing progress. A refinement during registration must be consumed in this transition. A closed local owner gets no more operation work. A fatal execution stops even shared resumption.
3. For affected projections, combine changed children and visit only residuals whose answers can advance. Drain history, propagation and last-use release iteratively. Release at the same transition even if a separate sibling never wakes. No new task queue, polling loop or extra Promise turn is required.

Share by capture, projected facts, restriction, orientation and meaning of the demand. Two cuts with the same cell coordinates may share a span while selecting different gaps. Two cursor grants may share rank bounds while making different decisions. Never cache a client's needle, conversion or graph walk as a structural answer.

Stop propagation when the requested fact stays unchanged. An exact sum can remain pending through many narrower bounds. Its readiness changes once. A threshold on the same sum may finish earlier. Merge like thresholds and wake only the crossed requests. Compute a tighter interval on demand when a new reader needs it.

This distinction matters on the [retained prefix sums](array-method-specification.md#exact-counts-and-thresholds). Forwarding every bound change would update N(N+1)/2 roots. Projecting readiness gives N final notifications with O(N log N) shared structure work. Keep separate membership, threshold and selection projections. Optional caches must avoid eager invalidation of every historical root.

On collapse redirect live links to equivalent projections, transferring unfinished dependencies before dropping old references. For `s = u.slice(0,K)` with u empty except for gap E, indexed layout collapses immediately. K = 0 excludes E and K = 1 keeps it. Preserve that guard without the old data. An L1 and L2 disagreement here points to supply, collapse or wakeup. If both are wrong against [L0](../test/reference/array-worlds/README.md), inspect the common rule. If both are right but the caller misses progress, check binding, ordering and release.

## The splice from issue to release

Follow the [insertion](#one-edit-several-answers) with one decision at each boundary.

1. **Issue.** The kernel captures the receiver location and argument positions. It establishes conflict order and requests the receiver, direct and applicable scope projections before suspension. The Array route uses `lower("splice", positions)`. Selection establishes mutation authority. The earlier `before` is a different use of the predecessor.
2. **Bind.** `bind(work, description, captures)` associates one numeric start use, count zero and one inserted payload. The start can change a placement and a required effect, so the operation owes its conversion. In the ready case K = 1, `select(source, cut)` is empty and `replace(source, cut, [9])` gives `[7,9,8]`. The kernel publishes the length and insertion and delivers the empty batch in this transition.
3. **Expose the held receiver.** Ordinary start failure cannot block this receiver. Issue its successor through the adapter with the shared selection and prescribed length write. Leave unplaced keys with the shape handle. Success can put the insertion at 0, 1 or 2. Failure can omit it and cause an interruption. Slot 0 and exact length can vary. Even though every successful batch is empty, the direct result still owes the required start outcome.
4. **Ask about the successor.** The search binds `ask = reader(successor, search)`. Both originals survive every deletion. `ask(Members.whole(), compare)` can stop on 7 and `includes(7)` returns true. `Shape.loopCount()` gives 3 from the [correlated totals](#one-edit-several-answers). For 7, success gives indexed rank 0 or 1 and no earlier report. Failure gives indexed rank 0 and one earlier report. Logical rank is in `[0,1]`. A first pull with two credits can bind that 7 once. With just position 0 it must wait.

The cursor can use the same occurrence proof as search. Here are the calls for the eligible 7. Its capture identifies the occurrence even before its position is fixed.

```text
ask = reader(successor, pull)
ask(Members.remaining(coverage), consider)       // consider receives the original 7
    ask(Shape.fits(occurrence, grant))           // true for [0,2)
    record coverage and bind once

askRank = reader(successor, requestedField)
rank = askRank(Shape.logicalRank(occurrence))    // still pending
```

An undecided fit for one candidate leaves other eligible candidates available. The engine uses the shared rank bounds to restrict the demand to the grant. A grant of two never requires two exact ranks.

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

5. **Resume.** A later 1 gives the same result as the ready call and logical rank 0 for 7. A later 0 gives rank 1. A rejected start publishes the [ordinary failure](array-method-specification.md#5-endpoint-and-copying-families), retaining the two old cells with E over gaps 0 through 2. Publish the structural state and prescribed length write even though no cell moved. The direct result fails with E. The requested rank gets 1 and the source index is 0. Repair stores E before 7. `before` still sees `[7,8]`.
6. **Change the input contract.** With `K | int`, failure instead vetoes. The only write is a receiver rejection. The report moves to the end, so 7 has rank 0. The direct failure still owes E and can itself veto a later edit. Its collected diagnostic alone cannot. Repair clears the rejection and inserts nothing. The original capture and the pre-repair successor retain their own answers.

On the shown close the pull has returned. An outstanding pull would keep its own dependencies. The separate rank reader releases its use at the exact answer, even if nobody requests a diagnostic. A still-held K retains the rank, unresolved edit, publication and direct result duties. It has no reason to keep the successful search, count reader or closed cursor. A version retained after repair keeps its own evidence.

## Input lifetimes

### What can each output reach?

Bind existing input references **directly on each output** according to its description. Share one captured version per input and one normalization per required position. Give each duty its own releasable restriction. The same two outputs can start with the same requirements and narrow at different times.

```text
bind(work, description, captures)
    for each output named in description
        bind its issued destination to
            description + output role
            restricted links to the captured inputs it can use
            the applicable access and publication prerequisites
    end use of the original argument list after capture

// Resulting references for splice!(1,K,X) on [A,B,C,D]
shared cut       → input shape, original request, converted count use
receiver         → cut, possible old survivors, X, structural and write duties
direct result    → cut, possible selected B through D, required failure evidence
applicable scope → outcome needed for that authority
```

These arrows show reachability. The adapter binds positions and existing destinations. The [shared edit](#one-cut-two-outputs) computes selection, including which input ranges can still contribute. A cut uses shape and controls. It cannot point back to an operand list, an unrestricted data root, a destination or a closure over them. A common bag of captured values would give the batch a path to X.

| Use | Protect while it can change | Drop independently of |
| --- | --- | --- |
| Converted input | Decisions about the cut, failure origins, permission, required writes or direct failure | Payloads and other arguments after their last access |
| Selected data | Surviving spans, discovery inputs, pending placements, repair baseline and values still needed for publication | The source owner after capture, excluded positions, obsolete destinations |
| Evidence | Owed diagnostics and the choices and exact versions that could add to them | Healthy data after selection or capture of the necessary facts |
| Producer success | A remaining capacity decision for this version or an actual dependent | Already consumed data and independent replacements |
| Ordered action | Its preparation, turn and actual outcome, under the issuing work | Readers, copying destinations and interest in the return value |

Project a live request backwards through the same pieces used by `Range`. Keep the union of **possible** sources per still-needed fact. Restrict by splitting at the interval boundaries and sharing interior subtrees. An offset and length pointing at the entire predecessor still pin its excluded branches. Trim boundary leaves or transfer just their selected placements if a backing reference would retain discarded data. Use range endpoints and existing changed-path notifications to narrow a use without scanning every output. Acquire a newly required protection before releasing the old one.

A length reader of `[D].slice(0,P)` keeps a cut and width, with no need for D. For `[P].flat(1)` it still needs P's classification. An observational sort needs sortable inputs, but no receiver container after their capture. The same sort mutating its owner can still owe the pre-sort data for repair. These are [different restrictions](array-method-specification.md#restrict-source-retention-through-the-mapping) of the same capture rule.

### Two nonempty outputs

Start with `a = [A,B,C,D]` and issue `removed = a.splice!(1,K,X)` with an ordinary held count. Assume distinct healthy values and no earlier gaps. [Lowering](#one-cut-two-outputs) describes one cut, two outputs and the receiver writes. The adapter binds the predecessor, count and payload once. It can then release the original argument list.

| Checkpoint | Receiver | Removed batch |
| --- | --- | --- |
| K held | A stays at 0 and X goes at 1. Any of B, C and D could survive. | Only B, C and D can be selected. A and X have no use here. |
| K supplies 2 | Publish `[A,X,D]`, including the length write. Receiver position 2 maps to source position 3. | Deliver `[B,C]` from source interval `[1,3)`. Position 0 maps to source position 1. |
| K fails with F on a separate run | Publish A, X and the [loss marker](array-rewrite-plan-claude.md#scatter-deletion-recovery) for the uncertain deletion. | The direct result fails with F. Release the candidates held solely for a successful batch. |

After publication and handoff, keep only the batch on one run and only the receiver on another. The first needs B and C. The second needs A, X and D. [Each output narrows independently](array-method-specification.md#restrict-source-retention-through-the-mapping). For a separate check, retain the original capture and both outputs, then overwrite `a[2]` with Z. The batch still reads `[B,C]` and the original still reads `[A,B,C,D]`.

At issue the range for the receiver can deliver A and X, including their parent keys if applicable. Width varies from 2 to 5. The batch's selection lies in `[1,4)`. A pending direct result keeps its own selection and control-failure duties. Merely ignoring its JavaScript return does not cancel required work. On K = 2 the adapter installs the surviving D at 2 and the batch keys 0 and 1 from the same pre-edit version. Publication of either output leaves the other's input references intact. The control and superseded destinations end at that transition. A held X can still be pending at receiver position 1 without delaying delivery of the batch.

If an earlier capture stays live, it independently protects all four originals. If there had been gaps, the batch and receiver would also retain their respective sides of the [same partition](array-scatter.md#partition-before-contraction). When K fails the receiver can still owe [the represented Errors](array-recovery.md#ordinary-failures) of B through D. The direct failure does not acquire all three as payloads.

### Release before the cut settles

The [pilot release case](array-rewrite-plan-claude.md#gate-a-checklist) isolates the payload. On `[1,2,3]` issue `removed = a.splice!(0,K,big)`. Drop the caller’s reference to `big`. Once replacement of the receiver is visible, the pending batch alone must allow `big` to be collected. A surviving capture made after the splice keeps it alive. If K supplies 1, only the first original cell is needed for `[1]`. The choice of cut can then be released.

This is also a physical release test. Detach a spent use from its wakeups, release list, pending aggregate, destination and any closure holding the old arguments. A correct logical count with a reference from K to the whole invocation would still leak `big`. Conversely, dropping the last reader must not cancel a comparator or a still-promised result. A synchronous use needs no close registration. Keep receiver publication and direct-result delivery protected independently before the producing graph transition commits. The pending writer's pin ends at publication even when the result still needs a delivery lease. A nested pending resource uses the existing [owner's release hook](../AGENTS.md#operation-work-lifetimes) and unregisters at normal completion.

### Retaining and publishing captured inputs

Use [the kernel’s two kinds of protection](../src/property-versions.js#L301). An independent reader can take a read lease. A dependency of an output names the retaining parent so a cycle with no external holder can retire. Extend the maintained Array backing projection to cover a pending placement without an established numeric key. Protection alone supplies neither membership nor a parent key. Copy-on-write still follows imported state, leases, retention parents and actual incoming placements. No second ownership index is needed.

- Transfer an expression result, compiler reference or loop item directly from its captured placement into the receiving holder through the guarded boundary. Carry pending status, ordered transitions, validity and contained roles before extracting a raw value.
- When a destination key becomes known, install its ordinary placement and any active counter contribution before releasing provisional protection or exposing callbacks. Remove the old destination on overwrite or truncation. A retained earlier capture still owns its settlement.
- On retirement, clear reverse links, destinations and optional counter projections. Restore inactive relationships from authoritative forward captures at re-entry, stopping at active descendants. Use captured generation identities for canonical export. Test [aliases, cycles and publication](array-method-specification.md#publish-and-retire) under both successful and failed delivery.

At cutover, audit the Array callers of `placementPresent`. It treats own failure as observable presence. Sparse remapping and parent edges need data presence, status discovery also needs flagged holes, and write detection must account for moving or clearing a flag. A global change to that helper would lose one of the [required projections](array-method-specification.md#10-sparse-data-occurrence-roles-and-queries).

## Kernel integration

One [kernel adapter](array-rewrite-plan-claude.md#59-kernel-adapter) connects the engine to Cascada. Each caller sees only the part it uses.

| Caller | What crosses the boundary | What stays with the kernel |
| --- | --- | --- |
| Invocation and path operations | The issued operation, its captured inputs and separate receiver, direct result and scope duties | Authority, receiver selection, argument order and host actions |
| Readers and pending Error evidence | The same bound `ask` interface and opaque spans, even before the receiver is ready when its producer is known | Operation context, the existing evidence registry, exact outward Promise and final Error collection |
| ArrayView and storage | An opaque shape handle for the selected version, plus decided placements and structural evidence | Physical backing, parent relationships, ownership and copy-on-write |
| Publication and the ready copier | Decided spans, status, structural changes and prescribed writes for each output | Transition gates, descriptor reads, identity advancement and commit |

### Issue and dispatch

Start at [run](../src/run.js#L16-L45). During coexistence bind the [private engine choice](array-rewrite-plan-claude.md#choosing-the-engine) to the operation before input inspection. Ordinary executions default to the incumbent. Keep the choice through waits and failure. Keep generic [receiver dispatch](../src/run.js#L84-L116). Before a gate or a wait, lower the potential controlled operation and name its receiver, applicable scope and direct result. This can supply distinct publication evidence to [the mutation path](../src/mutations.js#L126) before receiver delivery. A pending known Array result can already answer questions. For an unclassified receiver keep access conditional. A native method with the same name grants no Array authority.

Once receiver and authority are established, bind those same outputs. Keep [argument order and lease duties](../src/array-invocation.js#L25-L65) and the push-only entry check. Before waiting for a receiver, capture inputs still selectable through the existing preparation. Distinguish protection of a possible input from actually consuming a control. Release unused preparations as soon as dispatch or relevance rules them out. A missing bang on a mutator returns validation failure without consuming arguments or installing a gate. A bang on an observer follows mutation scope failure. Keep host methods, managed calls and external reservations with their existing owners. A required typed argument failure of a host mutator can still block the selected authority.

Expose producer evidence through the bound question interface. A final known Array index on a captured managed path restricts the question to that slot. A sibling Error proves nothing there. Use the existing [pending evidence registration](../src/error-evidence.js#L146) and [forwarding](../src/invocation.js#L24-L36). Bind the engine result once. Preserve the listener for evidence that really arrives later. `certainPoison` can end the Boolean question while other facts on the [selected use](#typed-handoff) remain live. Any translation from an incumbent producer belongs at the adapter. A mixed reader asks the producer for captured facts. The consumer's own engine still decides its operation.

### Publishing a version

```text
bind(work, description, captures)
    request the issued duties even if no output has a reader
    for each applicable Array output
        reader(output, publicationWork)(Range.whole(), acceptSpan)

on decided(write(target), change)
    resolve the target's write duty in this publication
    commit a prescribed change once its inputs and ordered turn permit

on decided(action(step), required(inputs))
    if the invocation claims step for the first time
        execute at its ordered turn and supply outcome(step) to the bound inputs
```

An unchanged destination or unnecessary action discharges its duty immediately. The incremental layer parks an undecided duty on its listed inputs like any other residual. A span can supply the placement for a write. It cannot establish **whether** to write. On `a = [7]` followed by `a.fill!(7,K | int(0),1)` the value at 0 is 7 in every case. The write at 0 still depends on K. Zero or fallback prescribes a store and advances identity. One leaves the destination and identity unchanged.

For an ignored [sort](#where-the-rules-differ) of `[1,1]`, the action calls for the stable sort with the prepared comparator. The permutation waits on its outcome. The invocation owns the actual calls. Claim before running or suspending. A synchronous callback, another reader or a replay can revisit the decision but cannot claim the step again. The existing preparation or publication state records progress. Retire the inputs at last use and complete each result only when its own effects and access checks permit.

Start all eligible work in the current transition. An unresolved layout alone puts no gate on the whole Array. The [mutation transition](array-rewrite-plan-claude.md#59-kernel-adapter) uses the issued authority, placement versions and `IdentityPublication`. Install each decided piece once under that publication, including pending payloads with an established destination. Record status, structural evidence, rejection and length effects even with no data span. An acknowledged assignment can still owe publication. Narrow or remove a destination immediately when superseded.

ArrayView receives an opaque shape handle. A question about a still unnamed position goes to that handle. Give it no speculative storage, gate or permanent rear parent key. An actual path transition reaching a particular unresolved front key uses the existing placement gate so later conflicting work follows it. A fixed span can still be private pending a validity or authority decision.

The ready executor consumes the same spans. One physical capture supplies every required use of each source key. With a dense 128-cell source, `splice!(32,64,"x")` can owe all 128 across both outputs. `toSpliced(32,64,"x")` can need at most 64 and none of the discarded middle. With a held cut a key that might survive can be needed earlier. No global descriptor cache or second walk for the batch. Keep [lazy read and copy controls](array-rewrite-plan-claude.md#59-kernel-adapter), including [at(0) with throwing length](../test/array-preparation.test.js#L157).

### What does a settled call cost?

Predict the following on separate fresh, admitted `[1,2,3]` owners with settled producers. Start at issuance, excluding input admission and later export. Assume plain numeric data, no aliases, default view and a single compact source extent. These are design targets, **not measurements**.

| | `a.push!(9)` | `a.slice(1,3)` |
| --- | --- | --- |
| Decide | One length read from the captured extent, one appended payload, fit at 4 | Two ready numeric controls, one cut and one forward span of length two |
| Access | Reuse the prefix as a unit. No old numeric descriptor for the edit itself. | A retained range can share storage. On the descriptor-copy path visit only keys 1 and 2, once each. |
| Publish | Set key 3, write length, publish one successor identity, return 4 | Install keys 0 and 1 or one matching shared span on a fresh owner, return `[2,3]` |
| Keep | Ordinary updated storage and shape | Output storage and shape, only the selected placements |
| Transient | Existing invocation, capture and publication work plus the length and insertion coordinates | Existing invocation and capture, two controls, the cut coordinates, a destination span and ordinary ready-result protection |

Use static roles and local numbers for decided projections. A ready rule can feed a span to the executor directly. Target **zero retained Edit or predecessor links** for these calls and no separate heap description per decided span when the callee can consume its arguments directly. Ordinary backing, ownership, overlays, actual materialization, capture and any required copy-on-write still cost work. Neither example needs pending registration, a gap set, failure-only view state, capacity-specific storage, type records for successes, a result Promise or a failure walk. Account for temporary objects too in the [healthy comparison](array-rewrite-plan-claude.md#healthy-path-checks).

Prefer a real handle backed by the already maintained extent and selected view, with optional dependencies only where needed. Eliding the handle would require proving ordinary bounds are available without inspecting host length and distinguishing every case that still needs a projection. A held payload needs a pending placement, even with fixed extent. A different view, a gap or a rejection can change traversal at unchanged width. A short selection can inherit an unresolved producer. Keep the handle on these paths and on the pilot. Reconsider absence only for a demonstrable healthy saving without another set of read rules.

### Bounded assignment and deletion

Once authority and the Array are established, route [assignment](../src/mutate-property.js#L70) and [deletion](../src/mutate-property.js#L194) to the bounded Edit **before** [generic key suspension](../src/mutations.js#L394-L425). Capture the predecessor bounds, selector and any payload once. Acknowledge with `undefined`. A held final key needs neither a whole-Array gate nor a wait per candidate. It can still leave [moving occurrences](array-iteration-views.md#fixed-slots-and-moving-occurrences).

Keep normal ordering if the prefix, authority or whole receiver can still fail. A computed mutation key on an Array cannot select `length` or create an ordinary `then` property. Preserve [callable `then` validation](../src/mutate-property.js#L23-L30) on the routes where it applies.

```text
a = ["A","B"]
a[K] = 9
old = a
a[0] = 7
count = a.push!("T")
```

The successor keeps width 2. The push returns 3 and the rear read gives T. Export of the corrected `a.slice(0,1)` can release K. The capture `old` has no position 2. Its slot 0 still needs the selector.

| K | Result on a | What survives the correction |
| --- | --- | --- |
| 1 | `[7,9,"T"]` | The replacement at 1 |
| 2 | `[7,"B","T"]` | A rejection at the old end. K cannot overwrite T. |
| Ordinary rejection E | `[7,E,"T"]` | The second failed position and a receiver rejection. Correcting both slots would still leave the rejection. |

At full width M all canonical bracket keys fit, while a [signed point](array-scatter-assignment.md#decide-the-write-once) can still miss. Preserve the failed key's cause even when it serves both roles.

On a fresh owner use `delete a[K]` and append T. Export of `a.slice(-1)` can release K. A late 0 leaves a hole. A late 2 misses without a write. Ordinary failure marks the old deletion candidates without a rejection. A required skippable failure of either command vetoes and records a rejection alone. Two clean holes can make the deletion key irrelevant.

Move the compressed indexed Errors with their slots. Keep the [rejection](array-scatter-assignment.md#rejected-writes) on the captured Array as one optional composable evidence reference. It needs no gap, slot, rejected-index map, external metadata or edit log.

The [deep counters](../AGENTS.md#refcount-indexing) track **presence**. Count unplaced loss once and rejection separately, even at zero length. Keep each pending contribution until its own obligation ends. Each indexed parent key sees one contribution per nonzero child summary. Propagate only changes between zero and nonzero. For example, the [same E can serve both roles](array-scatter.md#splice-on-zero-indexed-cells). Clearing the rejection must leave the other use visible to a parent’s `hasError`. Exact collection follows the surviving references and deduplicates E.

A veto forwards the indexed spans, members and old gaps. Whole `ErrorBound` includes the rejection. Traversal alone overlays the terminal report. Publish the rejection as a write even at zero cells, alongside the distinct direct failure. The [incumbent no-write branch](../src/array-invocation.js#L133-L150) would lose the rejection. A bare failure at [mutation normalization](../src/mutations.js#L161-L173) would install blocking status.

### Child mutation and wider authority

An assignment **through** a slot needs the selected child. Reuse the point request for presence, selected placement, status and identity. Require agreement on logical destination, authority and effect before acting, including for equal values.

```text
v = {n:1}
a = [1].slice(0,K)
a.push!(v)
a.fill!(v)
old = a
a[0].n = 5
```

Every live choice now supplies v at 0 with the same authority. Apply the edit once and isolate that path. `a[0].n` is 5 now. `old[0].n` and `v.n` are 1. A second occurrence still has 1. Deleting its missing field on a fresh healthy child writes nothing. Omit the fill and start instead with `[w].slice(0,K)`, where w is a different record also containing 1. Now slot 0 can be v, w or a blocking failure. The operation must preserve that decision. Neither a matching field value nor two physical references decide an action.

Under ordinary path authority a broken in-range prefix can flag an absent placement. Exact repair restores the hole. A miss records a rejection on the Array. If a broader scope has already been selected and the receiver cannot be reached, follow [scope failure](array-scatter-assignment.md#paths-and-authority) there. No new child failure is authorized.

Preflight the [selected authority](array-rewrite-plan-claude.md#explicit-scope-and-receiver-recovery) before recovery or a host action. On `x = {arr:[2,1], other:7}`, `x!.arr.splice(K,0,9)` can block x. The sibling read waits. With `x.arr!.splice(K,0,9)` it gives 7. On ordinary rejection in the broad case publish the outer failure over the child's regional recovery. Repairing x reveals that recovery. With `K | int`, success inserts and failure only rejects. In this example neither threatens x, so `x.other` is available even under broader authority. Preserve independently committed writes. Never replay the child edit to produce the outer outcome.

### Late capacity proof

Treat [D12](data-limitations.md#array-capacity) as a dependency of the **issued result**, independent of the lifetime of its data. Test produced count before clipping. Where fit is proved locally, forward just the unresolved producer dependence. At a join, refer to the unsettled inputs at the existing node. Share repeated inputs and avoid copying transitive lists. A settled short Array with settled ancestors needs no such field allocated. A possible overflow alone adds no wait.

```text
r = [].concat(K, ["T"])
held = r
t = r.slice(-1)
first = r.at(-1)
r.length = 0
```

For a held unclassified K the fixed suffix supplies T now. The selected t has width one and can share T without keeping the rest of the data for that read. It still depends on the producer. Assume the independent reset completes before proof, with no outstanding entry obligation. Now give K a sparse Array of length M. The new result would have M + 1 positions.

| At proof | Required action |
| --- | --- |
| `first` already delivered | Keep T. Preserve any write committed using that answer. |
| `held` and t | Fail dependent access, including a fresh read of the fixed cell or a pending export. Do this before releasing dependent work in this transition. |
| Current r | Keep the completed empty replacement. Merely issuing the reset would not establish independence. |
| Prepared call still awaiting a sibling or its turn | Suppress an unstarted dependent action. Complete required collection. A started action finishes exactly once. |
| Cursor or wider mutation | Stop new dependent bodies. Keep earlier effects. A growing mutator instead retains its pre-growth baseline under status. In each live dependent outer version preserve independent siblings already committed there. |

For expansion, distinguish an already failed root received as a missing part from an Array selected before its own later proof. The second propagates failure to the expansion. Retaining the Array as a child keeps the failure at its placement. Bind these choices at the original boundaries. Replaying final values or looking up the current owner would conflate them. A repair before proof cannot clear a future failure.

There is a [feedback case](array-rewrite-plan-claude.md#52-nodes). In `x = ["A"].concat(p)` let p supply the captured `x.slice(0,1)`. Use the slice's established shape to prove x has two cells. Waiting for x's success first creates a cycle. For the remaining **success** references alone, try closing a mutually dependent group when every local fit is established and every necessary outside input succeeded. An additional held part q can still cause overflow, so a back edge alone proves nothing. Try group discovery only when a new dependency can close a cycle. Bound discovery, regrouping and release under forks before adopting that mechanism. All propagation, including last-use removal, runs on the synchronous worklist.

### Typed handoff

**Pass the result itself.** [D32](array-typed-thenables.md#error-identity-and-transport) preserves the diagnostic across a transformation. A new failure can carry its own facts. This removes the compiler output parameter and any Chain used solely for typing.

```js
const q = run(sevens, [], "indexOf", [lookupPath(b, [0], ctx)], ctx, {})
run(a, [], "splice", [q, 0, "X"], ctx, { mutationScopeDepth: 0, repair: false })
```

Here `sevens` holds `[7]`. Splice takes q directly as a Number, a failed Number use or a pending result. The usual [managed retention](../AGENTS.md#cascada-value-handoff-and-temporary-chains) rules still apply, including [Record re-entry](array-typed-thenables.md#record-re-entry-in-group-6).

#### Pure pipes

A trusted pipe never modifies its input, its diagnostic or its Promise. Only the result acquires the operator's contract. A [scalar filter](array-typed-thenables.md#filters-and-delivery) yields a primitive or a fresh failed use. A [view change](#cursor-and-view-selection) shares captured data and leaves aliases alone. `P | int` and `P | string` get independent results even when both await P. Assignment in `a = a | prefix` is the only write.

#### Transforming or reporting a failure

Give the kernel's Error factories two operations. D denotes the original diagnostic, T a transformed failure.

```text
diagnostic(T) = D
diagnostic(D) = D

failAs(error, use)
    D = diagnostic(error)
    if the use adds no facts to D, return D
    children = error.errors if error is a compound, otherwise freeze([D])
    return a frozen CompoundPoisonError sharing children, D's summary, D and use
```

For `t = badE | number` and `u = t | string` both children are E. Even `t | number` creates a fresh failure. It can share t’s frozen singleton list without keeping t. For a multi-leaf D, the [current constructor](../src/error.js#L75-L86) scans the children for kind and context. Let the private constructor accept the frozen list and D’s precomputed summary. A change of use alone then costs constant work in leaf count.

**Reception.** Check kernel poison first. Scope the private reference by a shared identity with no back-reference to the execution. In [`createPoisonError`](../src/error.js#L221-L235) project a foreign T to D before the fast returns. For a local T return it intact if the receiver supplies no source or D is fully attributed. Otherwise fill D's missing leaf sources, reduce the result to D′ and return `failAs(D′, use)`. Preserve the domain, original contributions and live decision with the attributed representatives. Recombining the children alone would lose the use.

A mixed-source D can already be fully attributed. Distinguish that case from a missing leaf source when forming D’s summary. Otherwise the [attribution check](../src/error.js#L225-L229) can scan all m leaves on each of N filters even with the new constructor. Charge a genuine change of attribution to the receiving boundary.

**Reporting.** `[t].pop!()` forwards t. `getErrors([t])` gives E. Project to D before the [combiner’s reuse shortcuts](../src/error.js#L289-L307) and at [exact query settlement](../src/observations.js#L135-L143), which also covers a failed prefix. Apply that projection to inspection and reporting on export. Never infer a veto from the deduplicated leaves.

#### Before and after Promise settlement

`["text"].includes(P | int(0))` is false before delivery. A guaranteed primitive needs an early proof even though no Error will carry it. Keep [the exact native result R](array-typed-thenables.md#native-promise-handoff).

```text
operand = capture(input, ctx)                  // before normalization or suspension
… derive this trusted operator's result facts …
return finishExpression(ctx, outcome, use)     // ready primitive, PoisonedValue or R
```

The proposed helpers use [guarded composition](integration.md#public-surface) and one outward fatal boundary. Publish the producer’s proof in the [existing registry](../src/error-evidence.js#L146-L150) before exposing R. At issuance the receiver captures the underlying decision independently of the transient registry entry. Forward the chosen value or finish T before settling R. [Cleanup](../src/operation-result.js#L45-L77) removes the entry before direct reactions. The delivered graph Error or expression rejection still carries any unresolved decision.

Without a separate boundary guarantee, a registry miss leaves the pending input [unclassified](array-typed-thenables.md#pending-controls). A host `.then` can forward T or an Array containing T. The invocation must prove the **converted use** cannot veto before exposing a copy that a veto would suppress. For `["A"].slice(0,K)[1]` the answer can change from `undefined` to E. On the same clean source `slice(1,K)[1]` gives `undefined` immediately because no end matters. Retain the decision only for demands that depend on it.

#### Two independent waits

Use one original E in this [shared copy](array-typed-thenables.md#answers-before-the-exact-type).

```text
b = [badE | number, badE]
b.copyWithin!(0, 1, L | number(0))
q = [7].indexOf(b[0])
a = ["A"]
a.splice!(q, 0, "X")
```

q can deliver its Number failure with E immediately. `["text"].includes(q)` gives false and `[].concat(q).length` gives 1. Only the splice still needs permission. L = 0 means skip with a rejection and a clean `a.slice()`. L = 2 means ordinary recovery with E on the slice. If the latter was known at issue, `b[0]` could forward bare E. An earlier delivery with L held can use T with a pending decision. Compare [the selected diagnostic and use](array-typed-thenables.md#error-identity-and-transport) across schedules.

Now use `j = [q, P | int].join(",")` as the start. Failure and String domain are certain. `[42].includes(j)` is false.

| First settlement | Independent progress |
| --- | --- |
| P gives 1 | Deliver the failed String use of E. Permission still needs L. |
| P rejects with F | Deliver the same completed diagnostic {E,F} through j and `[j].at(0)`. Permission still needs L. |
| L gives 0 | The downstream splice can skip before the join delivers. |
| L gives 2 | The splice takes ordinary recovery while exact causes still need P. |

**Last use.** Keep the shared decision about the normalized copy end exceeding 1. It can outlive the search and replacement of b. T refers to the decision. Only a reader needing a wakeup subscribes. A discarded T leaves no listener. A fresh reader sees a settled choice synchronously. `q | int` and `q | int(0)` can both drop the old choice even if another consumer still needs it. See the [handoff and retention checks](array-engine-decisions.md#architecture-checks).

### Conversion and the adapter

An invocation owns the [numeric conversion](../src/language-conversion.js#L126-L158) of a required argument position. It can need Array facts to perform it. Give the invocation a way to supply the converted use directly to the input of the issued edit.

```text
invocation.prepareArgument(position)             // captured once
invocation.convert(position, conversion)        // owns the demanded action
    ask = reader(capturedArgument, conversionWork)
    … intrinsic conversion consumes the selected input through ask …
    inputs[position].accept(result)             // same receipt as any computed use

evaluate(output, demand, facts)
    facts.use(position, neededFields)           // no callback into conversion
```

Mark conversion in progress before it can answer synchronously. Reuse its result across the edit's duties. Two positions containing the same Promise still have separate normalizations. No conversion thunk on an edit, public join or polling loop is needed.

For `b = ["B"]` and `b.splice!(u,0,"Y")` with `u = [badE | int,P]`, the intrinsic join already proves failure. Release Y and give B at 0. A healthy 0 leaves E skippable. Ordinary F, ordinary E or a text conversion failure makes the result ordinary. The full slice still needs that choice. With `P | int` the edit can be vetoed now. The rejection and direct failure can share the outstanding diagnostic duty.

[One converted argument](array-typed-thenables.md#one-converted-argument) requires **all** its failures to permit a skip. At the edit **any** failed required control with permission vetoes. For `splice!(badE | int,badF,"Y")` the receiver gets a rejection while the direct mixed failure is ordinary on reuse. Flattening the join into separate positions would erase this distinction.

### Module boundaries

The [guardrails](array-rewrite-plan-claude.md#511-guardrails) constrain **imports**. At runtime an invocation can supply the outcome of a conversion to an adapter it already calls. An adapter can supply a shape handle to storage it imports. Neither requires an import in the reverse direction.

Here is one feasible wiring for the sketch, omitting `.js`. Names under `array/` denote proposed responsibilities. A row does not require one new file per name. Keep the existing routes until their responsibilities migrate.

```text
run → invocation, array-search, array/adapter
invocation → language-conversion, array/adapter
mutate-property, path-operation, enter → array/adapter
language-conversion, array-search, iterate, observations, export → array/adapter

array/adapter → lower, describe, evaluate, incremental (inside array/) and kernel services
lower → describe
describe → edit, coordinates
incremental → evaluate
evaluate → describe, coordinates, edit, rope, scatter, evidence
edit → coordinates
scatter → container, evidence, coordinates, edit
```

- Give `describe` the `engine` role. It builds descriptions from the pure modules that define their own numeric constants. For example, `coordinates` owns cut kinds and `edit` owns write roles. Expose the needed names with the constructors. Lowering imports only `describe` and interprets method strings directly. A pure projection imports its constants from their pure owner. Only Scatter reaches the private gap container.
- `run` can supply the search client to controlled dispatch. Lowering chooses the family. The client holds the needle and calls the adapter. The invocation supplies conversion outcomes. Kernel publication can call `operation.publicationEvidence(depth)`. Storage and counters consume opaque facts or handles. None needs to import a client through the adapter.
- Leave generic dispatch, existing mutation order, reception and the [single outward boundary](../src/operation-result.js) in the kernel. Give the ready executor the adapter's projections. A module whose only job is to forward a call adds no boundary.

The [dependency check and its opposing controls](array-engine-decisions.md#architecture-checks) test this graph before implementation. Importing conversion from the adapter would close a cycle through the conversion’s Array reader. Moving search to `invocation` would close `invocation → array-search → array-methods → invocation` while both routes coexist.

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

For `indexOf`, `lastIndexOf` and `lastOffsetOf`, visit compressed eligible runs in the required direction, skipping holes. Use the first decisive strict comparison or indexed obstruction. For the rear offset return the rear coordinate directly. A gap supplies no comparison and obstructs only a miss. With `a = ["A"].concat(u)` and only E at gap 1, `a.includes(P,1)` gives E and `a.includes(P,2)` gives false without P. A failed start F here gives F alone because some valid start excludes everything and another includes the gap. On clean `["A"]` a known mismatch can make that start irrelevant.

Use [domain exclusion](array-typed-thenables.md#search-by-type) on the candidates already visited. A disjoint declared type can exclude even an ordinary failed comparison. It cannot erase independent status or a selected gap. A flagged hole still blocks `includes`, is skipped by `indexOf` and `flat(0)` and gives false for `hasOwnAt`. Keep runs compressed. No type index or classification pass is needed.

**Text** asks the width threshold 2 before demanding a separator. A required separator failure precedes element conversion. Otherwise fold required element conversions and selected unplaced evidence. A gap emits no character or separator. A rejection has no text position. A Symbol can be healthy for `hasError` yet fail conversion. A record with a failed child can join as `"[object Object]"`. Neither answer belongs in a shared structural cache.

### Boolean and exact Error queries

Use [one capped bound](array-rewrite-plan-claude.md#56-when-an-error-is-certain-one-counting-rule) over the obstructions relevant to the observer. A root failure saturates the cap for a blocked observer. For `hasError`, lower bound one proves true, upper bound zero proves false. Compute selected indexed obstruction counts within the alternative. Whole queries include any selected unplaced loss **once**, plus any receiver rejection separately. A point consumes its own status. A slice can select a gap without selecting a cell. These counts need neither a report per first gap nor a flattened list of Errors.

For an alternative erasing at most k positions and preserving survivors' status, ask for the predecessor indexed lower bound at `c + k` before subtracting k, floor at zero, then include the additions and cap at c. On `[E,F].toSpliced(K,1,0)` one erased slot cannot remove both. A request capped at 1 on the predecessor loses the proof. One slot containing a compound E and F counts only once and can be removed. Evaluate recovery and veto separately. For exact copying a whole-result erasure bound alone can miss a duplicated survivor. Use [the coupled source and destination rules](array-method-specification.md#copywithins-coupled-coordinates).

`getErrors` ends when the distinct required causes are established. `[1].concat(badE,[{x:P}])` proves presence now. The record can still add F. The kernel walks required captured members and owns final deduplication. Whole export also needs its canonical identity and output work. Neither traversal may release an unrelated still-needed version. See [evidence](#shared-error-evidence) for the boundary between retained and reported causes.

### Cursor and view selection

Keep the policy on the logical Array view. With an ordered p, `a = p | prefix` leaves p as `(ordered, v)` and creates a as `(prefix, v)`. Here v is one captured layout shared by two [distinct logical Arrays](array-iteration-views.md#capture-and-composition). If p already uses `prefix`, return the same logical Array. A later write isolates its owner by copy-on-write. No cell inspection, admission or per-variable flag is needed. New method Arrays inherit the receiver's view. A stored child keeps its own. Only traversal and its count consult the policy.

| Consumer | Demand and completion |
| --- | --- |
| `ordered` | Ask for indexed bindings and ordinal reports within this reader's grant. Keep their original logical ranks for effects, copies and exit. |
| `prefix` | Ask for successive positions up to the first loss. Bind one terminal Error for the omitted remainder. Capture the evidence range for collection on demand. With no loss include an owed terminal rejection. |
| `complete` | Ask for structural admission before any body or successful exhaustion. On certain refusal, release declared missing-output effects at their turns, even with cause pending. On admission use ordered scheduling. |
| `loopLength()` | Ask for the full count or refusal. No cursor, grant, body, payload wait or implicit repair. |

On the opening ordinary failure these give three ordered items, a single prefix terminal and Complete refusal. Only a traversal consumer experiences the refusal. A later overwrite of an indexed marker can admit on a new version. Binding a clean hole yields `undefined` with `loop.source.present` false. Pushing the bound value stores present `undefined`.

For a pull request these facts through `ask`. A binding can carry fields which refine later.

- **Indexed coverage.** Use `Range` for a [fixed output slot](array-iteration-views.md#fixed-slots-and-moving-occurrences), even if its occupant is pending. Use `Members` for a surviving moving occurrence. Test movement across the whole selection, including outside credit. When neither is available, repeat the fixed-slot test on the **unissued** lists after crossing out previous bindings and certified skips. Check original logical ranks against credit. Given `[A,B]` or `[B,C]` and two credits, first bind B. Then bind A or C in the sole remaining slot. A common length alone gives no pairing.
- **Report coverage.** Use `Shape` and [one ordinal](array-scatter.md#ordinal-delivery) d per cursor. If C(r) counts reports of logical rank below r, trim d to `max(d,C(first))` and issue when `d < C(end)` in every applicable outcome. Keep a conditional d only for a certified jump over unissued items. Increment on binding. For `F,X,G,X` or `E,X,F,X`, bind the first report at 0 then the second at 2 without needing the causes. Choosing F as a known survivor would consume different ordinals. A widening grant cannot issue a step twice.
- **Independent fields.** A pull takes one eligible binding. Indexed deliveries can pass undecided reports and vice versa. Request [logical and source metadata](array-iteration-views.md#captured-source-metadata) on the captured version. A report can have known rank and pending `errorPosition`. Keep issued fields and any outstanding pull through close, including a later grant that pull needs. Release the rest. The existing command buffers order effects. Exhaustion needs a proof of the source end and no remaining item.

The rank calculation can be simpler than a general insertion index when the caller asks for one field. Append T to the [opening insertion](#one-edit-several-answers). Indexed position 3 on success and 2 on failure both give logical rank **3**. Offer T in `[0,4)` and exclude it in `[0,3)`. A saved source index still waits after close. Insert two items instead and T may have logical rank 4. Now even the wider grant cannot guarantee it. This is a deciding comparison for [E6](array-rewrite-plan-claude.md#514-experiments). Start with intervals on the common projection and keep rank arithmetic where needed for progress or cost.

## Coordinate arithmetic

Keep a signed request relative to its own end as long as possible. Normalize against the captured length in each applicable outcome. A shared internal selector denotes one choice wherever it occurs. Two argument positions supplied the same Promise need no such equality. Cancel common terms before bounding a difference. In `[A,B].toSpliced(1,K,X).at(-2)` a suffix of length `1 − D` cannot supply the second-last item. The guard `1 − D ≥ 2` excludes B even with the deletion D undecided.

For [coupled copy coordinates](array-method-specification.md#copywithins-coupled-coordinates), establish `i >= t` and `i - t < e - s` before computing `s + (i - t)`. The offset is then nonnegative and the source is below e. Clip before adding where possible. Preserve original anchors and exact coordinates through composition.

At the incumbent limit, take `n = Number.MAX_SAFE_INTEGER`, `s = n - 2`, `e = n`, `t = 3` and `i = 4`. The correct source is `n - 1`. Computing `(s + i) - t` rounds the intermediate sum and gives `n - 2`. The [rewrite capacity](data-limitations.md#array-capacity) is smaller. The same subtraction order works under both limits.

### Composing indexed maps

Use the [canonical fold](array-rewrite-plan-claude.md#54-coordinates) from the nearest undecided ancestor toward the reader. Keep one Edit exact, even with several internal cases. Across edits compose offsets and orientation exactly through one active breakpoint. At the second use the intervals composed from the individual edits. Keep summaries fixed in size. Apply candidate agreement, status and obstruction proofs to the resulting set. Do not weaken the rule because a shortcut cannot represent a single edit.

| Program | What the projection has to preserve |
| --- | --- |
| `splice!(1,1)` on lengths 0…4 | Remaining widths 0,1,1,2,3. A single clamped translation cannot express the interior plateau. `splice!(0,1)` gives 0,0,1,2,3 and does fit. |
| `a.concat([u,v]).slice(2).slice(0,3)` | Starting from N, get N + 2, N and min(N,3). Grouping the slices first on arbitrary input introduces spurious breakpoints at 2 and 5. |
| `slice(-3).slice(0,2).slice(-1)` on lengths 1…4 | The chosen source positions are 0,1,1,2. Distinct values can require a wait. If every candidate obstructs, the Boolean is due now. |
| After a failed insertion on `[A,B]` and a push of T | `slice(-1).slice(0,1)` has excluded the interruption. `slice(2,3)` can retain it at the leading gap. Indexed fusion cannot rewrite either structural selection. |

### Reusing work after a bound changes

Prefer exact, domain-independent simplifications first. Then try **conditional reuse** on the existing balanced width blocks. A block acts on an incoming coordinate state. The state includes the relevant source and selector references, orientation, bounds and the exact or interval form entering the block. Reuse requires the same transfer as the canonical walk on this input. The implementation needs a cheap sufficient proof, never a potentially unbounded list of guards.

```text
apply(block, incoming)
    if a fixed-size proof covers incoming
        return transfer(block, incoming)
    if block is one edit
        return canonicalStep(block, incoming)
    return apply(right, apply(left, incoming))
```

For example, when a subexpression is proved always linear on a box, the same proof covers a subset **with the same variables**. Reapply the formula to the new bounds. A formerly active clamp may cease to bind. Over L in `[0,4]`, `slice(2).slice(0,1)` contains `max(0,L−2)` then `min(width,1)`. Tighten L to `[2,4]`. Only the latter clamp remains. A saved switch to interval mode would miss the return to one exact breakpoint. Recheck the active guard, split the block if its proof no longer applies and restart at the current ancestor if the base changed. Unconditional relative translations can still be used with a new base by substitution. Equivalence of final widths alone never certifies source, presence, obstruction, selector correlation or write identity.

A useful exact block falls out of the [newest-first workload](array-rewrite-plan-claude.md#coordinate-composition-in-phase-2). Each round appends part P, U and V, then drops two cells. Write B for those appended cells, with `|B| ≥ 2` even when P is empty. On an accessible, in-capacity branch,

```text
T(X)       = drop(2, X ++ B)
T₂(T₁(X)) = drop(4, X ++ B₁ ++ B₂)
width      = width(X) + width(P₁) + width(P₂)
```

The first drop is paid for before the second append. Induction gives a front offset of twice the round count into the combined sequence. Store a drop distance, shared tail spans and their aggregate width on the block. Use the rope to seek the source, including across the old input boundary. Even for empty P, `[0,1,2]` becomes `[2,U,V]` in one round. Erasing a “length identity” would be wrong. A one-cell P or a missing part adds one position with its actual role. Check **each intermediate** producer before using the reduction, forwarding unresolved success. An overflow before the drop still fails. Apply the original gap cuts separately and release excluded tails.

The target for this exact family is shared paths of logarithmic height, one combination per changed ancestor on settlement, plus affected requests and output. A scan of the growing settled suffix per delivery or per reader is unacceptable. Count proof checks, splits, invalidation and release as well as successful reuse. There is no general complexity claim for repeated guard misses. The [frozen coordinate cases](../test/array-cases/COORDINATES.md) already show why comparing final values alone misses delayed Booleans. Measure parity with the canonical fold at tightening, base changes and both settlement orders before committing to this cache.

## Private structures

Why keep two structures? A single sequence of alternating gaps and cells is an excellent reference order. As physical storage it couples two different kinds of change. An overwrite can collapse a billion values to one run without changing a single gap. A zero-cell splice can move evidence without moving a cell. Even in an interleaved tree the implementation would need independent cuts and summaries for both, plus a way to avoid copying gaps with `copyWithin!`.

Use the indexed rope for cells and an optional Scatter container for structural failures between cells. They can share balancing primitives where the costs agree. A caller can change one without walking the other.

### Indexed rope

The **[indexed rope](array-rewrite-plan-claude.md#component-boundaries)** represents indexed positions as runs of captured placements or holes. Inside the engine, callers construct a span, join sequences, restrict a range, reverse orientation or read a position. The rope owns balancing, compression and subtree summaries. A client reading a range sees an [opaque span](array-rewrite-plan-claude.md#55-questions-and-evaluation).

```text
span.length               logical size, including holes
span.visitRuns(visitor)   traverse in order with early exit
span.fold(visitor)        combine pure summaries, preserving each logical use
```

A repeated value can represent a billion positions. Closing after one item should release the reader's use of the rest. Reusing a pure summary must preserve multiplicity. An actual comparator call still belongs to the operation that owes it.

For example, `front(join(reverse(left), right), 0, 2)` can visit two positions from the end of left if its minimum width is two. An overwrite on `[i,j)` splits there, substitutes a span of matching width and rejoins the outside pieces, recomputing only changed ancestors. Do this on balanced paths, reusing untouched subtrees. Use one orientation bit instead of mirror caches. Intersect spans before folding. A fold can reuse a summary only for equivalent bounds, orientation, roles and consumer inputs. A repeated operand can share a summary but contributes separately at both offsets. Early stop must also stop lazy source reads.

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

On the [gap-only example](#what-a-definition-should-express) both cuts have an empty indexed layout. One has no gap container at all. See [storage and projection](#scatter-storage-and-projection) for lookup, sharing and its limits.

The [width and rank indexes](array-rewrite-plan-claude.md#57-work-l2-indexes-and-collapse), finite-depth cycle calculations and [shared Error evidence](array-recovery.md#error-references) have the same boundary. A caller may need a width bound or a reference to causes. It should never need a tree node, a list of fragments or the history of earlier joins.

### Shared Error evidence

Use one shared representation in `evidence.js` for [D9 and D10 obligations](array-recovery.md#error-references). A reference preserves the role, selected member range, confirmed causes and unresolved choices for its use. Indexed cells, structural reports and rejections can share contributions without equating their selections. The kernel performs final collection, attribution and deduplication.

Share overlapping ranges even where neither contains the other. For example, in the [failed counted copy](array-recovery.md#error-references) on 128 positions, each destination from 64 through 127 can keep its own occupant or select from the same first 64. Retain that interval once. Keep a traversal frontier for collection, flatten once per requested completed result and release each spent use. Process deep chains through synchronous worklists. A whole query or failing export can visit the shared evidence directly. Share count and skip proofs for structural regions even when individual causes differ. See [unions and release](array-rewrite-plan-claude.md#58-retention).

Begin with a persistent set of source references, preserving range inputs. `join(join(A,B),join(B,C))` owes B once in the same role. Reusing a covered subgroup should visit no leaves. Extending an independent group should share the untouched set, and cache eviction must change only cost. Keep selection and remaining choices outside the final diagnostic. A confirmed subset can grow while a choice is open. This permits [later streaming](streaming-compound-error-causes-plan.md#reports-in-prefix-and-ordered) while this rewrite still delivers completed diagnostics.

For [D5 agreement](array-recovery.md#failure-origins-and-reporting) distinguish original failures, the selected [diagnostic](#typed-handoff) and reporting equality. Let `x = e1 | int` and `y = [e1,e2].join(",") | int`, where e1 and e2 arose independently from one host Error. A selection of x or y has Number domain and veto permission now. Even if y displays as the singleton e1, the live origins still differ. Keep the selector for the duties that distinguish them. Repeating e1 itself introduces no second origin. An explicit `getErrors(y)` can return e1 itself. Filtering that leaf is a new use of e1 alone. This does not end the original selection on y.

A singleton diagnostic preserves the original leaf. For two equivalent leaves e and f the joins in opposite order can select different representatives. The diagnostic of a lookup must then follow the selection, even if a veto is already certain. A newly transformed Error can carry its own use without changing either representative. Large compound construction and [diagnostic capacity](array-method-specification.md#native-diagnostic-list-capacity) belong to the kernel. Neither proof of presence nor a repeated reference forces that construction.

## Scatter storage and projection

The indexed pieces describe where cells go. A structural occurrence can have **several surviving gaps**. Its first surviving gap determines where it reports on this version. Its other gaps still matter to later selections, to evidence and to repair. This is the reason for a separate [private interface](#scatter-range-container).

### Ownership of decisions

The common edit supplies the pre-edit cut, relative side, expansion offsets, deletion candidates and output duty. Scatter applies the [structural map](array-scatter.md#scatter-selection-and-movement) once per input occurrence and output. The container preserves the selected occurrences and evidence. Shape uses the resulting projection with indexed roles. Only the cursor advances delivery. The kernel alone publishes structural changes, including at width zero.

For example, start with `u = []`, set `u.length = badE` and issue `u.splice!(badF,0,"X","Y")`. The cells X,Y have just one indexed destination each. Before or after the old gap gives its two images `{0,2}`. The direct failure owes F. The occurrence carries E and F at both images. `project` must preserve the clean middle, `reports` must report once, and `summarize` on gap 2 must still see the evidence. A new slice selecting only the middle is clean. With a failed **count** G as well, G attaches only to the image at 2. The [inverse calculation](array-engine-scatter-storage.md#one-gap-with-two-images) uses these same pieces.

### Counts and rank lookup

Choose the projection **before** counting. A slice clips, rebases and chooses fresh first gaps. A cursor restricts the credit on reports already chosen on the full capture. Advancing above gap 0 in the example cannot turn the second image into another report. For traversal alone overlay a terminal D30 rejection, combining it with a report already starting there. This overlay does not give the rejection structural ownership.

For a decided layout let n be the number of cells and `g_j` the increasing distinct starts. Group j appears at logical rank `h_j = g_j + j`. The group can expose its position before its diagnostic. `countBeforeGap(g)` counts starts strictly below g. `countBeforeRank(r)` counts reports with `h_j < r`. Use the [same interleaving](array-scatter.md#one-ordered-projection) of all cells and the first t groups in both directions.

- To place original cell i, compute `i + min(t,countBeforeGap(i + 1))`.
- To read rank r, `locate(r,t)` counts the p group ranks strictly before r. If p < t and the next group has rank r, return that group. Otherwise the original cell is `r − p`.
- For a span, return the original half-open run from that cell to the next stored group boundary (exclusive `g_p` if p < t, otherwise n), clipped to the request. Use shared runs and bounds to avoid expanding preceding items or emitting one answer per cell.

Use t = 0 for ordinary indexed access, all groups for ordered traversal and `min(k, M − n)` for structural repair with k structural groups. Use a capped count for a threshold. Reuse repeated spans and prefix summaries. Looking through an earlier repair can require its rank lookup even for an ordinary point. Never force a total count, collect evidence or enumerate a prefix merely to answer a weaker question.

**Partial repair.** For an [explicit repair example](array-scatter.md#repair-and-capacity), take gap-only u and v carrying E and F. Build `a = u.concat(["A"],v,["B"])`. The independent gaps are at 0 and 1. Issue `a.setAt!(2,5)` for a bounds rejection R, then `a.sort!(42)` to put status S over the retained baseline. At reduced M = 3 only one group fits. From the captured baseline the adapter clears S and R and publishes indexed `[E,A,B]` with F at gap 2 in one transition. A later ordered traversal gives E,A,F,B. At M = 2 no group fits but clearing status and R still writes. At M = 4 repair stores both and leaves no structural group. All three keep B. Repair never consumes the cursor's progress.

Remove **every fragment** of a stored occurrence before translating each survivor by t. Filtering the selected gap numbers alone can revive a later fragment. Subtracting E by diagnostic identity could erase an independent use of E. On deferred repair filter against the full input of *that repair*, then translate. Keep the stored payload's evidence independently. A second repair starts from the first residual.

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
a.shift!()
third = a.loopLength()
```

Compare with `unshift!(2)` instead of `push!(2)` in the middle. On each version ask for the total independently.

| Failed starts | Middle edit | First | After reversal | After shift |
| --- | --- | --- | --- | --- |
| Neither or either one alone | Either | 4 | 4 | 3 |
| Both | Append | 3 | 4 | 2 |
| Both | Prepend | 4 | 3 | 2 |

With both inputs held, the append program must give **the second answer now** and wait on the other two. The prepend program must give **the first answer now**. Either immediate answer can release an input. A success of either start fixes all three counts. One ordinary failure alone leaves the other start relevant to the two uncertain counts. Both settlement orders give those same deductions.

On the append path both failures leave E over `{0,1}` and F over `{0,1,2}`. The traversal is `{E,F},1,2`. Reversal gives `F,2,E,1`. Shift merges both starts at 0. On the prepend path E starts at 1 before reversal. The engine needs these deadlines without a product of input choices.

### Counts across edits

For the program above use this reduction of the existing projection. In each direction take `C = n + k`, indexed width plus distinct structural starts, before terminal rejections. From the rear, use each support's **last** gap measured from that end. Reversing a list of front starts gives the wrong groups.

Consider `splice!(K,0,"X")` for an independent start with every ordinary cut possible and room for X. For each direction derive two ranges of C, one for a clear origin gap and one for an occupied origin. Ignore empty classes. These are bounds on the **total within a class**.

| Outcome | New C | Origin in this direction |
| --- | --- | --- |
| Successful insertion | `C + 1` | Clear if inserted outside that end, otherwise unchanged |
| Ordinary failed start, n ≥ 1 | `C + 1 − occupied(origin)` | Occupied |
| Ordinary failed start, n = 0 | `C + 1` | Unchanged |

Success maps gaps injectively in order. On a nonempty source, failure omits X and adds one occurrence covering every gap. An occupied origin already has a start, so that addition costs no report there. [On zero cells](array-scatter.md#splice-on-zero-indexed-cells) X is always placed. A clean source needs no K. For an occupied gap E, failure F leaves one occurrence with images at 0 and 1. The traversal is `{E,F},X` and the count is 2.

Translate each applicable range, then take the minimum and maximum reaching each new class. With K held, success can clear an occupied origin or keep it. A clear origin stays clear on success. Append adds one to each total and clears the rear origin. Prepend does the same at the front. Reversal exchanges the directional summaries. The translations preserve extrema because each applicable alternative acts by a constant within its class. Split off zero width first if needed. With a restricted K or a cut depending on the same uncertainty, use only feasible transitions, refining from the underlying projection whenever the ranges lose that distinction.

For K1 both totals are 2. Append gives 3 with a clear rear origin. Both K2 outcomes therefore give 4 from the rear. At the front, K2 failure can encounter E at 0 and leave 3. Prepending exchanges the proofs. For the third request, the [shift prefix](#counting-groups-after-a-shift) has two starts only on the append path with both failures. The count ranges alone cannot answer it. See the [bounded checks](array-engine-decisions.md#architecture-checks).

This transfer relies on the particular insertion map. Retain the original gaps and the guards still needed for interior queries. For independent adjacent expansions add counts and subtract one only if a start of each part is at the seam. An occurrence merely **reaching** the seam need not start there. For overlapping expansions use the exact union of starts. Compute a requested prefix from the same projection. Reuse a subtree summary only when it preserves the restriction, offset and remaining correlations. Keep summary storage optional until justified by repeated work.

### Pending cuts and release

Start with the gap-only u. In `z = u.concat(["A","B"])`, double z by self-concatenation twice. Its starts are 0,2,4,6. Take `a = z.slice(0,K)`, repair a with room and append T. For K from 0 through 8 the front cut keeps K cells and exactly `ceil(K/2)` starts. The new widths before append are `0,2,3,5,6,8,9,11,12`. With K held, keep the requested count as a Shape input to the repair, paired with its own indexed width. Exact length and the push count wait. An end-relative `Range` takes T from the new piece immediately. After reversal the same fact is at the front. Even rejection of K leaves the appended T available. The [ordinary failed end](array-scatter.md#failed-slice-selection) keeps the recovered eight positions and four groups here.

The changing slope belongs to the structural projection. Do not add an indexed breakpoint per report. Conversely, consider [descending insertions](array-rewrite-plan-claude.md#57-work-l2-indexes-and-collapse) at 3 and 1 after `[1,2,3,4].slice(0,K).concat(u)` has grown to four. A full fill can collapse all indexed data to six zeros. The leading gap still takes positions 0,2,3,5,6 for K = 0…4.

Keep the unresolved **scalar** part of each such projection on the shared dependency path. A front insertion contributes a guard comparing the previous gap to the captured cut, its tie side and its width. Fold ready offsets and constant images. Retain neither inserted payloads nor an old rope to compute those numbers. On settlement advance the affected path once in issue order, share the result across readers and release spent steps on the worklist. Branches with a reset or complete exclusion detach immediately. A single held input to N such steps and R readers of the same answer should cost O(N + R) to settle and release. A proof about an extreme can settle one request while an interior selection still needs the path. Excluding all gap evidence releases that use only. The selected version still forwards [any unresolved producer obligation](#late-capacity-proof), even on a clean empty cut.

### Candidate storage for Scatter

Propose a persistent sequence of [disjoint gap runs](array-engine-scatter-storage.md#candidate-storage-for-scatter) with shared occurrence and evidence references. Keep a clean version free of gap storage. A run groups adjacent gaps only while membership and local duties agree. Share full-support additions over a region. Restrict and translate by splitting at the actual cuts. Independent expansions use their own offsets. The structure can describe a repeated pattern or overlapping contributions symbolically. This last capability is an **unproved cost assumption**.

Flattening to one interval per occurrence loses clean interiors. Expanding each occurrence over every run loses the [work bound](array-engine-decisions.md#cost-checks-before-choosing-a-representation). For growing starts, 1,024 and 2,048 additions describe 525,824 and 2,100,224 occurrence–gap pairs respectively. A list of first gaps alone fails even with all the interval counts available, as the [splice counterexample](array-engine-scatter-storage.md#what-contiguous-counts-cannot-recover) shows.

Start with [shared suffixes within one history](array-engine-scatter-storage.md#sharing-across-versions), [containment across joins](array-engine-scatter-storage.md#combining-independent-histories) and [restricted inverse lookup](array-engine-scatter-storage.md#inverse-gap-lookup) for sparse reads. Keep exact counts on demand, separately from first loss and capped prefixes. The costs of retaining local causes away from first gaps, of partial repair across histories and especially of [overlapping compressed patterns](array-engine-scatter-storage.md#counting-overlapping-starts) remain to be tested. No contract concession is assumed.

## Architectural laws

These invariants let a caller reason about a component without inspecting its representation. Each has a limit. Generalizing past that limit can lose a write, a cause or a required early answer.

| Invariant | Who maintains it | Limit or counterexample |
| --- | --- | --- |
| Restricting a selection keeps the version it captured. | The adapter binds the input once. The edit maps the restriction to that input. | A later overwrite cannot supply an earlier read. A [narrower selection](#when-equal-answers-hide-different-versions) can exclude gaps even when it retains every cell. |
| Reversing the indexed order twice restores the original order. | The orientation and range operations map the same captured occurrences in either direction. | On `[7,8]` two `reverse!` calls still write twice. Two `toReversed` calls turn an original hole into a [present `undefined`](array-method-specification.md#5-endpoint-and-copying-families). |
| Combining independent occurrences preserves multiplicity. | Expansion assigns an output position to each emitted occurrence. Scatter keeps independent contributions distinct. | For `c = [7]`, `[c,c].flat(1)` gives `[7,7]`. Two [structural occurrences](array-scatter.md#rejoining-selections-and-repeated-inputs) can still share a report at the same first gap or owe the same Error leaf. |
| Ending one use leaves every other live use intact. | The requesting owner releases its bindings. Shared settlement and other consumers keep their own dependencies. | Closing a cursor cannot drop a [requested rank](array-iteration-views.md#captured-source-metadata). Retaining the removed batch need not retain an [insertion payload](#input-lifetimes). |
| Changing representation preserves the answer at the same checkpoint. | [Both evaluator modes](#one-evaluator-in-two-modes) use the same rules. Incremental evaluation preserves them across collapse and wakeup. | Compare the same capture, question, input outcomes and ordered effects. For a cursor, compare eligible deliveries. More than one can be legal. Matching final values alone could hide a missed early answer. |
| Forwarding preserves a failed use. An explicit diagnostic reports only its causes. | The [result boundary](#typed-handoff) preserves the same decision through capture, settlement and delivery. | Using [q](#two-independent-waits) as a control can still require L. Using `getErrors(q)` as that control already requires ordinary recovery. |
| A delivered answer stands. | The adapter checks prerequisites and [current capacity proofs](data-limitations.md#array-capacity) before delivery. | A later overflow can still fail an unfinished use or a fresh read. A decided private span alone has no delivery guarantee. |
| Every change that can unblock a parked demand has a wakeup path. | The evaluator identifies relevant input facts. The incremental layer keeps their dependencies live through narrowing and collapse. | A changed input need not change the answer. A threshold can become ready while an exact count still waits. A capacity proof or ordered effect can independently affect publication. |

### Where a change should land

The [earlier audit](array-architecture-audit.md#what-has-grown) found sequence selection, failure observation and occurrence discovery deciding independently which sources matter. Forcing a single execution route also lost progress and release checks. The proposed dividing line is one **meaning** for a selection, with independent means of executing it. Use these changes to check that boundary.

| Change | Smallest caller change | Cost or invariant to check |
| --- | --- | --- |
| Hide `sliceCount` and derive it again | Change `sparseSelection(byEnd(…))` to `sparseSelection(byCount(…))` in lowering. | No copier, publication or cursor branch. Omitted count, strict overrun and negative starts still matter. |
| Change how a scalar pipe proves its result | Change the trusted operator's rule. The [result boundary](#typed-handoff) carries its proof. | A new failure mode can weaken a guarantee. Search, storage and conversion still consume the resulting domain and permission without recognizing the filter. |
| Replace the rope | Keep `span.visitRuns` and `span.fold`. Change how the runs are built and summarized. | Preserve orientation, holes, occurrence multiplicity, early stop and release of clipped ranges. |
| Change Scatter storage | Keep `project`, `summarize` and `reports`. | Recheck split support, overlapping starts and last-use release. No cursor or adapter needs a fragment. |
| Give points their own rule | Change the construction of `cellFromEnd(0)` and its evaluation and providers. | The caller still requests the same captured cell without length. Splitting adds a rule to every node. |
| Evict a shared calculation | Recompute the same restriction from live inputs. | Active dependencies belong to unfinished uses. Eviction can lose speed, never a wakeup, a host outcome or a required answer. |

Omit a separate owner for the pair of splice outputs. Their common inputs and independent duties already have owners. Omit special point readers in clients. The one-cell request suffices for captured paths and ordinary reads. Removing the **residual restriction** would make another layer reconstruct a partial copy's missing regions. Moving **write detection** to the copier would lose equal-value writes and no-span publications, and force kernel code to infer the selected recovery.

## Open design questions

The obligations above follow the linked contracts. The boundaries and representations are the preferred design going into [Prompt 2](array-rewrite-plan-claude.md#prompt-2-engine-design-and-pilot-evaluator). The worked counterexamples eliminate alternatives. They do not establish production cost, real compiler integration or equivalence of live and replayed evaluation.

| Choice to test | Deciding comparison |
| --- | --- |
| [Shared runs and exact starts](#candidate-storage-for-scatter) | Compare compact updates and on-demand union on the [mixed and patterned cases](array-engine-scatter-storage.md#questions-to-resolve-before-choosing-storage). A cheap whole count that loses a group after a cut, or a single credit that expands the output, fails. Charge retained evidence and release as well as construction. |
| [Coordinate reuse](#reusing-work-after-a-bound-changes) | Compare certified blocks with the canonical fold after tightening and a change of ancestor. Reject either a lost deadline or repeated settled-history walks, including work spent testing reuse. |
| [Failure delivery](#typed-handoff) and [conversion](#conversion-and-the-adapter) | Check disjointness and both join orders through native reception, expression rejection and Record re-entry. Contrast proven ordinary and unclassified controls. Reattribute missing sources without losing a decision. Confirm one conversion, the correct later veto, ordinary diagnostic reuse and release after overwrite. Measure repeated filters and discarded failures with a held choice. |
| [Provider and residual split](#what-crosses-the-evaluation-boundary) | Compare scan, cold indexed, resumed and fresh reads on the two-reader fill and the reversed count. Vary an unlisted input. Reject missed refinements, duplicate spans, repetition per reader or a lost equal-value write or comparator call. |
| [Bindings](#what-can-each-output-reach) and [capacity](#late-capacity-proof) | Check both discard orders with a held count and a large inserted object. Compare a completed reset with one merely issued. A closed success cycle may finish only after local fit and outside dependencies permit it. |
| [Healthy execution](#what-does-a-settled-call-cost) | Count visits, temporaries, subscriptions and retained state against the incumbent on admitted dense and sparse inputs. Require the same selections on the ready path. Price the opaque handle separately. |
| [Remaining representation choices](array-rewrite-plan-claude.md#514-experiments) | Start with Range points, multi-input Edit, existing placement status and simple rank intervals. Preserve historical reads, multiple pending lengths, flag repair, bounded credit and fields after close. Keep specialized arithmetic when the simpler form misses progress or work bounds. Compare the extracted structures separately. Real host delivery and cycle alternatives have their own assigned checks. |

The highest uncertainty is the cost of exact overlapping starts. One combined report would still need gap selection and would change `E,X,F` into `compound(E,F),X`. A break at X and correction of the first stored Error would both change meaning. Keep distinct groups. If the representations fail the [work bounds](work-bounds.md#controlled-array-work), use the [contract decision process](array-rewrite-plan-claude.md#516-early-answers-and-implementation-cost) with that evidence before revising the rule.
