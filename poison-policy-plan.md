# Logical Array failures and repair

These are the target rules. The [frozen incumbent](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/poison-policy-plan.md) still selects policy on a Chain, gates Complete access and uses distinct recovery layouts. Keep those controls through migration. The [integration contract](docs/integration.md#array-modes) identifies live interfaces.

## 1. One value and three traversals

<a id="cascada-mode-selection"></a>
### View selection

Every literal or fresh import starts `ordered`. [D33](docs/array-iteration-views.md) gives explicit lazy filters `ordered`, `prefix` and `complete`. Selection preserves all positions, gaps, rights and outstanding duties without testing admission. A change creates a fresh identity. Repeating the current selection preserves identity. Neither recovers data. Apply ordinary receiver validation, including a non-Array, an external Array and a failed typed use. The compiler retires Chain construction and capture modes and `bindingMode` with the [API cutover](docs/integration.md#array-view-integration).

### Expression temporaries

Assignment and whole-value handoff preserve identity and view. A transparent temporary carries the original reference or use, including a pending version. Storing a child preserves its own policy at every depth. A new Array result takes the receiver's view. Expanding a child takes its actual positions and structural occurrences at their real offsets without enumerating its view. A child kept in a native managed receiver preserves its view. A detached exported argument imported as new data starts ordered.

<a id="complete-mode"></a>
<a id="complete-access-gate"></a>
<a id="tracking-complete-mode-validity"></a>
### Complete admission

Only a loop and its `loopLength()` test admission. Scan the selected outer structure for surviving indexed loss and unplaced loss. Any such loss refuses with those structural causes alone. Start no body and no `else`. A receiver rejection, payload failure, overlay or failed fixed write alone cannot refuse. An open issuer can still add loss if it has spare allowance and permission to omit output. Preserve a genuine scope gate. On admission apply ordinary Scatter credit immediately, including to holes.

<a id="stream-mode"></a>
### Prefix and ordered delivery

Prefix binds successive positions up to the first structural interruption. It then binds one terminal Error for the omitted obligations, including members and rejections. A leading interruption therefore runs a body. Without interruption a rejection supplies a terminal item after the cells. Ordered keeps each indexed position at its own logical rank. If any unplaced loss or receiver rejection survives, combine those causes into one terminal Error at the indexed length. A single distinct cause keeps its identity. Preserve the exact occupied gaps for later edits. An actual loop copy stores the delivered Errors as payloads.

An ordered pull can bind any guaranteed occurrence within logical credit. Offer the terminal once when every remaining outcome includes it inside the grant. Its exact rank, position and diagnostic can settle independently. A fixed slot can bind before its value and presence settle. Preserve captured source fields independently of logical rank. A terminal rejection alone has no `errorPosition`. [Delivery and metadata](docs/array-iteration-views.md#scheduling-after-admission)

<a id="whole-array-failure-in-stream-and-scatter"></a>
### Root access and payloads

A broken path, invalid authority, blocking status, ordinary required sort failure or actual [producer overflow](docs/data-limitations.md#array-capacity) can block access. A pending veto can prevent a new copy's existence. Regional recovery instead publishes data and evidence. Neither refusal nor a failed diagnostic collection adds status. The direct result of a mutation has its own completion. `assignPath` and `deletePath` return `undefined` even on recoverable failure. `repairPath` retains its failure result.

### Sorting requires order

Count present non-undefined values. Two establish comparator demand. At most one requires no comparison. Preserve stable permutation and prescribed writes. A sorting write moves each surviving contribution and its local causes to all gaps. A sparse sort with no present cells writes nothing. A required ordinary preparation or comparison failure blocks `sort!` on its pre-sort version. `toSorted` fails at its root. Preserve aliases in the comparator snapshot and never publish a partial permutation. [Sort](docs/array-method-specification.md#7-sort-and-tosorted)

## 2. Failure categories and fallback layouts

Apply [common recovery](docs/array-recovery.md) to one issued operation. Compute relevance under D17 before D12. Use the valid domain of each needed argument. Treat invalid values as contextual failures. Convert once, deriving one use per argument from its required failed uses. Preserve D5 original origins independently of displayed diagnostics. D32 vetoes for **any** required skippable control, records one rejection on a reached Array mutation and prevents a pure result. Reuse permits skipping only for **all** required failed uses. Payload Errors stay data. Fresh validation after success is ordinary. Typed comparison exclusion and scalar contribution can precede permission. A defaulted success supplies ordinary data. Host actions keep their own blocking scope on preparation failure. [D32](docs/array-typed-thenables.md#decision-order)

### Pure insertion with a failed position

On `[7,8].splice!(badE,0,9)` keep both cells and E over gaps 0 through 2. The direct result fails. Before settlement `hasError` and indexed length can depend on the start. Ordered count 3 is certain. On clean empty input the insertion is fixed. With a tied gap the order can still matter. A count at the end can select a trailing gap with no cell. Apply [D26](docs/array-scatter.md#when-only-a-gap-can-change) on both sides before contraction.

### Failed deletion count

On `[A,B,C].splice!(1,badE)` compress the uncertain tail to one loss marker. A failed start with known count one can lose any single cell. Mark each candidate there. Keep independent required evidence under D9. An established insertion precedes compression at its own tie. An uncertain omitted insertion has a distinct unplaced duty. A failed transfer never awards its gaps to a successful removed batch.

### Ordered and irreversible fallback

All views use the same recovered layout on the next operation. Bracket writes and broken prefixes cannot grow the Array. Resize explicitly and fill a hole or use `push!`. A definite miss leaves a D30 rejection. Failed assignment marks candidates and adds a rejection if it could miss. An ordinary failed sparse deletion can mark positions or flagged absence but cannot add a rejection. A veto can. A missed `with` keeps a dense copy with its own rejection. These attempts create no structural gaps.

Rejections survive handoff, moves, ordinary edits, and draining all cells on the receiver. Whole replacement, successful static zero length and exact Array repair clear them. New copies and expansions leave them behind. Full deep export still sees them, including through a retained child. Reversal writes for any moved occupied gap, even with symmetric ranges. [Writes and identity](docs/array-scatter.md#writes-and-identity)


### Whole-Array failure and ordered repair

An operation that can fail the whole Array reserves that scope before it can suspend. Possible capacity overflow alone adds no wait. Until an ordinary blocking outcome is settled or whole-Array failure is ruled out, successor items and all dependent effects, including body effects, writes to retained data and repair, stay ordered behind it. This applies to every producer, including a nested issuer that still has authority to issue such work. Commands may be issued and independent operands prepared. Older snapshots and unrelated scopes retain their ordinary progress.

Finality applies to a reported blocker too. An outside capture following an entry observes the state at the end of its reserved issuance. Suppose the private prefix has failed a sort of `[2,1]` and an open child may still repair the Array and push 3. An inside read at the failed prefix sees the sort Error. An outside first step, including its failure handlers, waits. Closing without recovery gives zero items and the blocker. Repair followed by push gives the outside loop `[2,1,3]`. If that choice never settles, the outside step remains pending while the private prefix and disjoint scopes remain usable according to their own state. A known blocked prefix supplies a final outside failure only when remaining work cannot change the required outcome or its cause.

Consider these commands in issuance order, starting with `a = [2,1]`. A loop between the sort and the indexed assignment captures the sort's successor and observes each item without mutating `a`.

| Issued work | Comparator succeeds with ascending order | Comparator fails validation |
| --- | --- | --- |
| `a!.sort(comparator)`, then iterate `a` | The loop observes `1,2`. | The first step reports the sort failure. Zero bodies run. |
| `a[0] = 9`, before repair | The write commits `[9,2]`. | The Array is blocked. The write commits no change to its retained `[2,1]`. |
| Repair `a` at its root | The data remain `[9,2]`. | Repair clears the flag and exposes `[2,1]`. |
| `a!.push(3)`, then read `a` | `[9,2,3]` | `[2,1,3]` |

These outcomes apply when the comparator is ready, delivered synchronously by a thenable, or deferred while all subsequent commands are issued. A snapshot taken before the sort still observes `[2,1]`. A write blocked before repair never runs again. An earlier committed write remains in the retained data, and a write issued after repair sees the repaired successor. Exact-path repair clears status without consuming unrelated pending payloads. A permitted whole-location replacement can discard a poisoned value at its ordered turn. Neither operation permits a conflicting effect to overtake its predecessor.

With `r={a:[2,1],tag:0}` and `r!.a.sort(cmp)`, a required comparator failure blocks r and the reached child. Repairing r alone restores access to tag. Repairing a then clears its own sort status and applies the Array repair to its unsorted data. Narrow `r.a!.sort(cmp)` never blocks tag. A pre-existing blocker contributes no second failure. A successful result containing Error data adds no new blocker.

#### Publishing a nested mutation at its owner

Keep the required mutation effect and the call's direct result separate through the private path walk. The kernel carries the effect's failure separately from the retained placement. Inferring it from `outcome.placement.value` confused a freshly failed splice with a healthy Array and treated existing Error data as a new failure in the earlier implementation. Reading the child's final status would also misclassify a blocker left by an earlier command. [Placement transition](src/mutations.js) · [Scope coordinator](src/path-operation.js) · [Core scope contract](AGENTS.md#scope-poison-and-repair)

Carry the cause of a **newly failed mutation effect** in the existing operation outcome until the coordinator for its selected owner consumes it. Classify the effect where selection, preparation or publication succeeds, fails or encounters an existing blocker. Apply the same distinction when a pending path walk resumes. Use the selected authority and the reached receiver's own rule. A failure before reaching the owner still belongs to its first failed placement. [Scope transitions](docs/error-handling.md#scope-transitions)

| Outcome at the private receiver | Publication at the selected owner |
| --- | --- |
| New ordinary failure under broader authority | Discard unsuccessful private writes. Publish the prescribed receiver recovery inside the retained outer baseline and the outer blocker together. Account for independent committed siblings on late D12 proof. |
| Scope and receiver coincide | One placement gets the specified status or regional recovery. |
| Required D32 veto at a reached Array | Publish the child rejection through affected ancestors. Neither gains blocking status from that veto. Preserve already committed repair. |
| Earlier blocker or failure before reaching the receiver | Follow path and scope rules. Never manufacture child recovery. |
| Successful mutation with independent Error or pending result | Adopt the published capture and fulfill the result's own obligations. |

Use the existing private holder where scope isolation requires it and the placement transition at the owning location. Release private publication and source protection at their ordinary last use. The operation outcome carries the cause only until its owner consumes it. Queries, readers and repair then use the committed placement. A write through a certainly blocked ancestor commits no data at its turn. Its own result keeps any promised failure, and a later repair of that ancestor can expose the retained data while the earlier result still waits. A state-preserving capture of the owner carries this same status and can be repaired independently. A selection stopped at a strict ancestor carries the visible Error only. Both historical captures keep their original cause dependency after source repair or replacement. [Exact clearing](repair-simplification-plan.md#5-ordered-and-atomic-clearing)

## 3. Access and extraction

Reserve ordinary conflicting access before suspension. Forward earlier blocking status. A gated ancestor can prevent access to an otherwise established slot. Preflight registered external authority before repair, receiver work or a host action, even with a deeper key held. A regional failure leaves unrelated data readable subject to actual scope. A possible D12 overflow alone adds no gate. An actual proof fails dependent access while preserving returned answers and committed effects including independent siblings.

### Containers and contained status

State-preserving references and structural copies transfer a **reached** placement with its own status, ordered transitions and contained roles. A reference formed before path selection completes carries the captured route dependency. If a strict ancestor blocks selection, actual use reports that blocker. There was no selected child whose hidden data or repair authority could be transferred. If selection instead reaches a flagged final placement, a state-preserving holder receives that placement and can repair its own copy. Value extraction gives the visible value or Error. Receiving the extracted Error as fresh payload gives the destination Error data. Preserve the captured view and each nested use. [Captured-state handoff](iterate-plan.md#captured-state-across-handoff)

Deep export and native preparation account for every selected Error, including nested rejections, independently of traversal. A whole-value capture and a visible lookup made before late proof have distinct [producer duties](docs/integration.md#array-view-integration).

## 4. Error queries

| Operation | Meaning |
| --- | --- |
| isPoisoned(chain, path) | Shallow query: the selected value/path itself is poison, including applicable path status. No descendant scan. |
| hasError(chain, path) | Deep query over relevant contents, structural poison, markers, and path status. Cascada's x is error uses this operation. |
| getErrors(chain, path) | Complete captured relevant failure collection, including marker/path causes. |
| isPoisonError(value) | Existing predicate for an available language PoisonError; no path query. |
| isPoisonedValue(value) | Existing predicate for the expression-boundary failure wrapper; no path query. |

A healthy Array root with a marker, visible flag, surviving gap, rejection or failed member has `hasError=true` and `isPoisoned=false`. Collect surviving structural causes independently of the visible occupant. A prefix terminal adds omitted obligations on demand. A member inspection failure at that boundary ends only its branch. A query's own reflection failure replaces its collection. [Member inspection](docs/array-recovery.md#collecting-member-errors)

Healthy native JavaScript Errors remain ordinary data. A clean absent final placement reads as undefined and is not poisoned. An absent slot carrying own status is still observable as poisoned; status does not create a present data property. A poisoned child does not make its healthy parent shallowly poisoned. Registered external metadata retains captured own/ancestor status and native-content opacity. Fatal failures retain their ordinary behavior.

`isPoisoned` uses the Boolean query boundary of `hasError` for the selected path. A recoverable failure in the required selection or reflection gives true and leaves the inspected graph intact. A clean missing final key gives false. Traversing that key to a child produces a path failure and gives true. Internal traversal and bookkeeping defects still fail the execution. Use the existing guarded query traversal and stop at the selected root.

### Earlier open entries

Queries capture logical versions, not physical flags sampled at a convenient time. An earlier open entry may still add data, markers, or status, or repair/replace a current failure. Neither a currently empty Array nor a provisional failure determines its final captured query answer.

hasError can return true from a certain relevant failure; false needs the complete relevant error-producing frontier. getErrors completes required collection. isPoisoned waits for required selected root/status outcomes, without awaiting payloads that can poison only descendants. An irrevocable failure proves both Boolean queries true even while its visible cause is pending. An exact Error read or rejected step still owes the cause. If every remaining alternative retains the same data and blocks the same intervening writes, exact repair can clear that status and release the successor without waiting for the diagnostic. A still-possible data change or conflicting effect keeps its dependency. [Full Array witness](iterate-plan.md#required-capacity-proofs)

Compute the frontier from the visible capture. A selected own blocker ends descent into its hidden baseline. On `a=[pending,E]` followed by failed static length, both old positions lose membership. The D9 marker diagnostics still owe their respective members. A successful zero length instead resets the Array. Neither outcome licenses sampling the physical prefix. [Contextual collection](docs/data-limitations.md#contextual-error-collection)

Use entry publication, not iterator draining, to establish these dependencies. Queries inside an entry consume its private command prefix rather than its own enclosing future. Later repairs and commands do not change earlier query snapshots. An explicit deep no-error guard before a loop still waits for payload health when needed; that is the caller's choice, not the iterator's default.

## 5. Shallow repair

[Repair](repair-simplification-plan.md) binds the ordered placement and commits its transition over that baseline, even if unresolved. A successful repair acknowledges `undefined`. Actual identity can remain conditional. Clear that placement's own status. At an Array remove rejections. With space, append a single ordinary payload containing all surviving unplaced causes, if any, and consume their evidence. At capacity keep the entire unplaced loss. Freeing space permits a later explicit repair. Preserve indexed markers, ordinary Error cells, holes, child status and earlier captures. A failed repair preserves the old failure. Respect existing external authority and preflight repair-and-call before applying the committed repair once.

## 6. Missing-output markers

A required missing contribution of unknown width at a known boundary adds one indexed structural marker (D11). A known scalar supplies a payload even on failure. A previously selected expansion whose producer later overflows follows D12. Keep declared fixed positions. A marker is distinct from a D26 zero-width omission, an ordinary Error payload or a D30 receiver rejection.

### Marker position and ordinary Array behavior

Use the declared output's reserved turn. On `[A,marker(E),B]` pushing each binding yields `[A,E,B]` under ordered and `[A,E]` under prefix for healthy B. Both E items become payloads. Complete instead refuses with E and publishes the declared missing effects with no body or `else`. A failed control inside an enabled body uses that branch's reservation. Break or return disables later logical effects. Keep earlier commands, nested reservations and subsequent parent work in order.

Account for one missing contribution per applicable declared target at its own turn. Apply a refusal as soon as certain, even with its diagnostic held. Never run a body to discover the missing count. An else-only target ceases to be eligible once a body is issued. Distinct owning Chains retain distinct obligations even when their initial Array was shared. Keep target selection, preflight and the caller's own source failure separate. [Loop failure](iterate-plan.md#compiler-ordering-and-loop-failure)

When several remaining terminal publications overlap, keep the compiler’s ordered target list in the coordinated entry. Cascada issues body targets first and then eligible else targets, in declaration-list order within each arm. A repeated logical location keeps its first eligible turn in that terminal event. Combine its remaining declared effects there. For declarations `[r.out, r, r.out]`, the child append precedes the ancestor flag, so parent repair exposes one marker. Moving the merged child publication to its last appearance would lose that marker. An exclusively append contribution uses the target’s missing-append policy. If an eligible arm could replace the same target, its missing effect covers the selected scope. Flag its retained data once. Thus body append and else replacement of the same initially empty Array on failed source selection leave `[]` after repair. A marker already published by an earlier positional contribution stays in that retained data. Discharged arms supply no coverage. Sharing an entry for selection leaves distinct ancestor and descendant operations in their issued order. For example, on failed source selection, if the body target flags r and the else target would append to `r.out`, repair of r reveals its original `out`. With the child append in the body target list and the parent flag in the else list, repair reveals the child marker. Earlier positional contributions already have their own turns. A disjoint target has no wait on these overlaps. [Compiler failure ordering](iterate-plan.md#compiler-ordering-and-loop-failure)

The marker occupies one ordinary Array slot and participates in length, indexing, remapping, slicing, deletion, and replacement. Its cause/source and structural placement role survive remap copies/moves. Use the same named numeric structural loss role as a lost deletion occurrence. The producer determines marker insertion, count and location. Once published, its consumers need only the loss role, its structural causes and separately owed members, with ordinary payload as the default and repairable positional status independent. Explicitly receiving a looked-up Error into a new payload placement keeps the Error value but creates a structurally known occurrence. The [role-transfer rule](docs/array-method-specification.md#10-sparse-data-occurrence-roles-and-queries) distinguishes that from structural copying without a registry or second marker container.

A later pop or slice can remove a marker where the ordinary regional rules permit that operation. The earlier captured Array and any returned Error retain their own outcomes; no sticky Array flag keeps a removed marker alive as history. Repair cannot remove it, while ordinary replacement/deletion can. A required structural selection failure is not ordinary comparable payload data and cannot supply healthy negative search evidence. No pending selection is a marker.

An enabled missing append selects and validates its target at that reserved position, through the same authority and ancestor gates as an ordinary append. If the target resolves to a record, the append reports `InvalidArrayOperation`. Repair reveals the retained record. If an earlier target blocker already prevents access, that blocker propagates. The source cursor still reports its own structural cause. A disabled contribution does no target access. [Public append boundary](docs/integration.md)

### Structure and delivery

Every view visits holes on an admitted full run up to any prefix terminal. A positioned loss still has a source coordinate. A report has no source cell. On an ordered terminal with unplaced loss, `loop.source.errorPosition` gives the earliest surviving gap in the capture. It is `undefined` on every other item. `loopLength()` counts the traversal's logical items without running it. Complete refusal returns the structural Error. Retained metadata survives close and subsequent edits.

### Open append contributions

Preserve every issued command and its required effects. Unissued commands do not become invented application values; their missing contribution is represented only by the one marker when required.

Spend one shared `maximumCount` across a push-only entry and its nested issuers. Count actual positions, including a D11 marker. Do not spend hypothetical capacity twice or reuse it after deletion. If an actual marker would exceed M apply D12, even though a gap at M fits. A later selection or repair cannot expand issuer authority.

Close a contribution only when all relevant issuers, including nested entries, can issue no more commands. Failure of one callback does not close another live issuer. Bound progress using actual contributions and all permitted failure outcomes; a successful-output minimum is not guaranteed when failure can prevent those appends.

The compiler supplies affected targets and required failure information at the reserved command position. Entry itself is not mutation authority or an automatic poison scope. An unrestricted open reference that can still delete/overwrite a region prevents its publication; a push-only declaration can prove earlier occurrences final.

## 7. Compact propagation diagnostics

Preserve existing immutable source contexts, causal Error attribution, poison-by-reference propagation, and collection deduplication. Scatter scheduling creates no extra diagnostic failure. A different consumer or physical representation is not a new cause. Do not add Chain identities to operation contexts, per-hop propagation records, or a reporting history as prerequisites of iteration.

Collection follows captured output membership and structural failure state, not every retained candidate or earlier failed command. Release spent traversal and aggregation state. Any future diagnostic redesign belongs to a separate contract revision; it must not change values, failure presence, context reuse, or settlement-order determinism here.

## 8. Required integration evidence

- Compare ready, synchronous, held and reversed settlements on both sides of selection, assignment, entry and capture. Check views, calls, positions, flags, D9 evidence, receiver rejections, source fields and logical credit separately.
- Exercise narrow and broad comparator failures, veto versus ordinary failure, sort repair, preflight, direct and nested host failures, independent results and late capacity proof.
- Compare a missing part and an expanded child, a marker and a pushed payload, one terminal before repair and one appended payload after repair with space, and separate whole, prefix and Complete collections. Use the [recovery controls](docs/array-iteration-views.md#recovery-controls).
- Self-modifying iteration, COW, aliases/cycles, retirement/re-entry, native isolation, and canonical metadata preserve ordering and last-use release.
- Diagnostic work and retained history remain bounded under propagation, repeated failures, and fan-out.
