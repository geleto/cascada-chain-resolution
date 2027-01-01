# Array engine architecture

**Implementation reference.** Describe each edit once. Its outputs can become available at different times. Use the same mapping to answer a reader, publish a write and release inputs that can no longer contribute.

The [functional specification](array-method-specification.md), [boundary contract](data-limitations.md#logical-arrays) and [work bounds](work-bounds.md#controlled-array-work) govern every row. Use the [coverage map](../test/array-pilot/README.md#coverage-map) for the independent expectations and the [decision record](array-engine-decisions.md#phase-2-design-and-pilot) for reproducible measurements. Links to code describe the [pure pilot](../src/array/evaluate.js) or identify an existing kernel boundary. Remaining implementation and public checks belong to the [handoff](array-engine-handoff.md). Until each route migrates the [incumbent API](integration.md#array-modes) and tests apply there.

The engine has five node kinds and four question kinds. A point is a one-slot Range and concatenation uses Edit. The [decisions](#open-design-questions) specify where a later measurement can force a redesign. For a first reading, follow the insertion and the [executable path](#executable-path-through-the-pilot). The method, proof and workload tables serve as lookup references.

| If you want to | Start here |
| --- | --- |
| Check what runs today | [Pilot entry points](#executable-path-through-the-pilot) → [projection invariants](#projection-invariants) → [review checks](#checks-on-composed-operations) |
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
| `a.loopLength()` | `3` | Success gives three cells. Failure gives two cells and one terminal. |
| `removed` | Wait | Success returns an empty Array. Failure returns the Error. |

Run the edit on fresh owners. A ready 1 and a thenable supplying 1 synchronously take the first row before return. A later 1 takes it on delivery. The last row filters the start. E identifies the [original diagnostic](#typed-handoff) in both failure cases. The returned values differ when reused as controls.

| Start | Indexed cells | Items in `ordered` | `removed` | Receiver writes | After shallow repair |
| --- | --- | --- | --- | --- | --- |
| `1` | `[7, 9, 8]` | `7, 9, 8` | `[]` | Length and insertion | `[7, 9, 8]` |
| Ordinary failure E | `[7, 8]` | `7, 8, E` | Ordinary failure (E) | Length and structural evidence | `[7, 8, E]` |
| Failure through `K \| int` | `[7, 8]` | `7, 8, E` | Skippable failure (E) | Rejection only | `[7, 8]` |

On ordinary failure the insertion could have gone before 7, between 7 and 8 or after 8. These are **gaps** 0, 1 and 2. [Scatter](array-scatter.md) is the recovery rule that keeps the surviving cells and records this one loss at all three possible gaps. An ordered loop reports E once after 8 with source position 0. The [skippable control](array-typed-thenables.md#decision-order) instead vetoes the edit and leaves a [rejected write](array-scatter-assignment.md#rejected-writes) at the terminal boundary for traversal.

For the original, unfiltered K, keep the indexed length and reports tied to the same outcome until after computing the requested fact.

- For indexed length, `Shape` gets 3 on success and 2 on failure. The bounds are `[2, 3]`.
- For the loop count, add one to the indexed count for any unplaced loss or rejection **within each alternative**. The totals are `3 + 0` and `2 + 1`. Both bounds are 3. Adding independent bounds for the cells and reports would give `[2, 4]`. A caller relying on the count to release K would wait forever.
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
- **Shape** includes indexed bounds, the first structural loss, terminal presence and the earliest occupied gap. It can answer a threshold, an admission test or a count without supplying a value.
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

### Representing access

Use **one output root** for validity. The kernel can deliver a value, hold a transition open, or install an own failure with a retained baseline and pending cause. A direct failure can be supplied without a placement. [The pilot](../src/array/transfer.js) returns each decision on the appropriate output (`root`, with `baseline` on a blocked mutation). A missing root restriction means ordinary access. It does not mean the contents are clean. No second validity index is needed. [Probes](../test/array-pilot/status.mjs) confirm the existing placement representation, [transport](../test/array-pilot/transport.mjs) the independent direct-result boundary. Real dual publication and pending dispatch remain [Gate A checks](array-engine-handoff.md).

- **Inputs and pieces.** Import, a visible result, a path or whole handoff selects the root, the consumed ancestors and any ordered scope before exposing the corresponding output. A broken prefix or unavailable authority follows [scope transitions](error-handling.md#scope-transitions). If those hold, a Rope can expose any valid point, even outside its bounds. A source span and a repeated supplied slot each depend on their own selected placement. Repeating an Error, a poisoned conditional destination or a marker never creates a blocked Array. An absent slot can retain a flag. A received child is data until selected for expansion.
- **Edit, Open and Flat.** An ordinary pending key, length or depth controls particular shape or content facts. A broader scope can still block the path. An Open issuer able to poison its scope keeps that access gate. An already failed unclassified operand to join or discovery is one missing part. A selected spread inherits the producer even when it emits no positions. Use the separate [success dependency](#late-capacity-proof). A possible overflow alone imposes no validity wait.
- **Methods and outputs.** On a veto prevent the copying result at its root. Preserve that decision through a subsequent empty selection, lookup, filter, alias or collapse, even when shape would decide the question. On a mutation publish the reached receiver's rejection and the required direct failure independently. An ordinary failed selection can return a damaged but accessible Array. A failed splice batch is a direct failure. Repair sees only a retained **placement** baseline. Required [sort](#method-sort) failure can block the entire owner and independently fail the direct result. Refusal of a Complete loop or count leaves the input accessible for other questions. A failure provable on both sides of a root choice can already establish a whole positive Boolean, never an accessible copy.
- **Publication.** Combine the version's own write decision with any outer flag under the original authority. A broader ordinary failure can block access to a recovered child. A selected Error returned by successful removal or an independent later result failure cannot do that. Assignment to a different owner adds a placement with the captured policy and value. Repeating the same filter adds no identity. Neither restores missing data. Resolve writes separately from value agreement.

[Signed replacement checks](../test/array-pilot/validity.mjs) cover 0, [0,1] and 1 positions. On `[].with(K,P)` a miss is certain for successful K, an ordinary failure still leaves a rejection, and P is unused. Deliver the copy and positive Boolean. Its exact cause may wait. On a singleton, 0 and −1 replace the old slot, a miss densifies it unchanged with a rejection, and ordinary failure writes an Error and rejects. While membership is open retain both choices. For `K | int` the veto branch has **no copy**, even on empty. There a positive Boolean still holds, but length and `slice(0,0)` must wait on validity. `setAt!` publishes a usable receiver on a miss and gives a separate failed result.

### Evaluation order in use

Read the [decision table](#how-decisions-depend-on-each-other) as precedence within a projection. Each rule takes the facts available on this visit and returns all relevant implications together.

| Request on an accessible predecessor | D17, ordinary alternatives and veto | Writes, blockers and delivery |
| --- | --- | --- |
| Full clean Array, `splice!(K,0)` | No selected cells or gaps. K irrelevant. No veto or growth. | Mandatory length write, new identity, immediate sparse empty batch. |
| Same, `splice!(K,0,X)` | Start determines placement **before** considering overflow. Success produces M+1. Ordinary start failure omits X and keeps M plus one gap occurrence. A veto keeps M with a rejection. | K can decide status versus recovery. On success publish capacity status over the old owner and fail the outstanding result. No cause from X. Ordinary failure gives the direct cause and recovered data, with M+1 ordered items. |
| Full, `splice!(M−1,1,X)` versus failed count | One removed cell pays for X. On count failure the retained insertion plus one compressed marker instead needs M+1. | Fit gives a one-cell batch and M positions. Overflow combines count and capacity causes, excludes discarded occupants. A veto prevented both edits. |
| `[1].fill!(1)` versus `copyWithin!(0,0,K)` | Equal payload still writes on fill. Self-copy cannot write for any end. | First changes identity. Second preserves it, consumes no K. |
| `x=["A"].concat(P)`, `t=x.slice(0,1)` | Known front and bounded local result. x can still exceed M. | Return A now. Keep only x's success edge on t, through collapse. A later proof reaches a fresh query on t, leaving the delivered answer intact. |

The [capacity controls](../test/array-pilot/capacity-work.mjs), [write checks](../test/array-pilot/writes.mjs) and [oracle](../test/reference/array-worlds/README.md) exercise these distinctions.

## Method definitions

Only [lowering](../src/array/lower.js) dispatches controlled Array behavior by name. This table covers the full target. Its first 22 method rows correspond to the [audited families](array-architecture-audit.md#trace-by-operation-family). The next thirteen are [D31](array-method-additions.md#issuance-and-results). Count, repair and the three lazy filters complete the table. The [case map](../test/array-pilot/README.md#coverage-map) separates pilot decisions, focused probes and remaining checks. A row describes the required transfer even where the pilot exercises only one of its branches.

Apply the following common clauses to **every** row.

1. Capture the receiver version, positions and view. Check [authority and access](array-method-specification.md#1-one-operation-separate-outcomes) before dispatch. A missing bang on any of the 18 mutators gives `MutationCalledAsObservation` without argument consumption, gate or status. An observer used as a mutation gives `ObservationCalledAsMutation` at its selected scope. No implicit copying overload remains.
2. Compare ordinary legal choices for every output and prescribed effect before D12. Ignore extras and irrelevant arguments. Convert each required control once. Signed positions use integer-or-infinity, thresholds use Number and resize amounts require integers in [0,M]. Omissions follow the [definitions](#what-a-definition-should-express). L is issued length, S and T are normalized start and target and C is nonnegative count.
3. Apply [D32](array-typed-thenables.md#decision-order) before the ordinary failures below. A required veto fails the direct result and prevents any copy. For a reached mutation publish one nonblocking rejection instead of the attempted data edit. The direct diagnostic includes every required contributor and is skippable only if all permit it. Stored payloads never veto. [Ordinary mutation failure](array-recovery.md#ordinary-failures) fails the call and publishes the indicated recovery. Preserve any separate enclosing failure.
4. Keep source rejections only on the same receiver or a retained value. Fresh method Arrays inherit the receiver's policy. Preserve flags on transferred positions, distinguish copying a placement from storing a value, and apply [D23](array-scatter.md#writes-and-identity) once per effective publication. Apply [capacity](#late-capacity-proof) separately to each actual Array. Complete each result as soon as its own promised obligations hold. Scalar failures retain the selected domain after signature selection.

| Operation and authority | Issued inputs and spatial transfer | Control, exclusion and ordinary failure | Publication and completion |
| --- | --- | --- | --- |
| <a id="method-at"></a>[`at(i)`](array-method-specification.md#9-searches-and-scalar-producers) | Signed point, default 0. Retain the chosen visible placement only. | A miss gives `undefined`. A flag can obstruct absence. Propagate a failed required index. | Range from either end. Deliver the value, with its child view or failed use. Apply extraction checks. |
| <a id="method-push"></a>[`push!(…xs)`](array-method-specification.md#5-endpoint-and-copying-families) | Capture payloads. Append k positions after gap L. Include Open reservations. | Retain failed items as payloads. A missing output is a separately issued marker. Check L+k. | Always write length. Return L+k independently of payload delivery. |
| <a id="method-unshift"></a>[`unshift!(…xs)`](array-method-specification.md#5-endpoint-and-copying-families) | Insert the k payloads before gap 0. Shift old slots and gaps by k. | As for push, check L+k on actual production. Preserve a footer at its rear distance. | Always write length. Return L+k. |
| <a id="method-pop"></a>[`pop!()`](array-method-specification.md#5-endpoint-and-copying-families) | Capture the last placement when present in the extent. Contract both final gaps together. | Empty returns `undefined`. Extract a visible flag or payload failure without failing the edit. | Always write length. Release the successor independently of the scalar. |
| <a id="method-shift"></a>[`shift!()`](array-method-specification.md#5-endpoint-and-copying-families) | Split off front slot 0. Translate each gap g to max(0,g−1). | Empty, holes and selected Errors follow pop. Leave gap causes in the receiver. | Always write length. Deliver the visible scalar independently. |
| <a id="method-concat"></a>[`concat(…parts)`](array-recovery.md#open-producers) | Edit joins one-level sparse Array occurrences and scalar slots in order. Translate every gap by emitted width. | An unclassified failed part gives one missing-part marker. A proved scalar failure stays payload. Selected spread owes D12 even at zero width. | Fresh copy. Publish independent spans while opposite ends or part classification wait. |
| <a id="method-slice"></a>[`slice(s,e)`](array-scatter.md#failed-slice-selection) | Select sparse cells [S,E) and enclosed gaps by original cuts. Omitted or undefined end reaches through the last gap. | Lost start marks output j from suppliers [j,E). Lost end uses S+j. Both use [j,L). Rebase possible gaps once and attach gap-only failures locally. | Fresh copy. Empty is decisive only after checking ties, validity and inherited producer. |
| <a id="method-with"></a>[`with(i,v)`](array-scatter-assignment.md#the-with-method) | Signed hit replaces without inspecting the old value. Densify retained holes, carrying flags and gaps. | Miss drops v and adds the bounds rejection. Ordinary failed index marks every reachable slot and adds its rejection. A veto prevents this copy. | Fresh dense copy even on an ordinary empty miss. Leave all source rejections behind. |
| <a id="method-splice"></a>[`splice!(s,c,…xs)`](array-scatter.md#partition-before-contraction) | Counted partition. Subtract selected gaps first. Contract, then insert using the original side. Capture batch and successor separately. | Recover deletion and insertion independently. Compress jointly erasable candidates, otherwise mark each. Lose unplaced xs on a failed start. Check actual successor width. | Always write length on ordinary execution. Return a fresh sparse batch or direct failure. Batch slots need no payload settlement. |
| <a id="method-tospliced"></a>[`toSpliced(s,c,…xs)`](array-scatter.md#partition-before-contraction) | Same request, keep and densify the successor only. No consumer of discarded slots on success. | Same ordinary recovery on the copy, including tied gap-only causes. A lost insertion holds no unused payload. | Fresh dense copy with only its own capacity test plus inherited obligations. |
| <a id="method-reverse"></a>[`reverse!()`](array-method-specification.md#5-endpoint-and-copying-families) | Reflect sparse slots about L−1 and gap g to L−g. Preserve each occurrence. | Move a flag with its occupant. A central gap alone stays fixed. Payload poison is data. | Return receiver. Write for moved data, status or occupied gaps even at equal values or symmetric support. |
| <a id="method-toreversed"></a>[`toReversed()`](array-method-specification.md#5-endpoint-and-copying-families) | Ask from the opposite end. Densify holes with status intact. Reflect gaps. | Retain markers and payloads. No controls. Reject only on independent access or production failure. | Fresh dense copy. Its front can precede exact length. |
| <a id="method-fill"></a>[`fill!(v,s,e)`](array-method-specification.md#fill) | Use one captured v for every selected destination. Preserve extent and gaps. | Ordinary failed bounds affect only conditional destinations. Collect their relevant controls and possible prior and supplied causes. Covering writes drop prior roles. | Return receiver. Every selected slot writes, including equal values. Empty writes nothing. |
| <a id="method-copywithin"></a>[`copyWithin!(t,s,e)`](array-method-specification.md#copywithins-coupled-coordinates) | Use target, source and end together. Transfer predecessor slots with presence, status and roles through overlap. | Ordinary failure marks just reachable, non-self writing choices. Keep D9 possible survivors and suppliers. Gaps stay put. | Return receiver. Self and clean hole over clean hole do nothing. Clearing a flag writes. |
| <a id="method-includes"></a>[`includes(v,from)`](array-recovery.md#searches) | Front-oriented anchored range. SameValueZero. Compare holes as undefined. Test surviving members anywhere. | Any hit wins. A miss needs eligible comparisons and selected gap causes. A gap alone consumes no needle. | Boolean on a hit or clean miss. Otherwise return required failure. Close remaining comparisons at proof. |
| <a id="method-indexof"></a>[`indexOf(v,from)`](array-recovery.md#searches) | Forward strict equality, skip absence. Use original starting anchor. | First decisive present comparison or obstruction wins. A surviving gap matters on miss only. | Return winning front index, −1 or failure. A surviving value without a rank need not decide the answer. |
| <a id="method-lastindexof"></a>[`lastIndexOf(v,from)`](array-recovery.md#searches) | Reverse strict scan, skip absence. Omitted start includes the rear boundary. Explicit undefined converts to zero. | Same first obstruction rule in reverse, including the selected gap range on miss. | Return winning front index, −1 or failure. Rear hit alone may still need length. |
| <a id="method-join"></a>[`join(sep)`](array-method-specification.md#9-searches-and-scalar-producers) | Use intrinsic string conversion in indexed order. Default comma. Demand sep at L≥2 only. | Required separator failure precedes element work. Otherwise collect consumed conversion and gap failures. Check text size. | One String or direct failure after required work. Gaps emit no separators. |
| <a id="method-tostring"></a>[`toString()`](array-method-specification.md#9-searches-and-scalar-producers) | Use join's traversal and comma. Ignore extra arguments. | Same nested conversions, cycle rule, Symbols, repeated causes and size limit. No separator failure. | One String or direct failure. No deep walk of unused Record members. |
| <a id="method-sort"></a>[`sort!(cmp)`](array-method-specification.md#7-sort-and-tosorted) | Capture sortable roots, undefined and sparse holes. Partition stably. Demand keys or a single callback batch for ≥2 sortable occurrences. | Ordinary required failure flags the pre-sort baseline. A veto preserves access. No speculative comparator, even for an ignored result. | Return receiver after required actions. A present position prescribes sorting writes and spreads gaps. All holes write nothing. |
| <a id="method-tosorted"></a>[`toSorted(cmp)`](array-method-specification.md#7-sort-and-tosorted) | Same demand and permutation. Densify after partition, preserving hole flags. | Whole-copy failure on required failure. Discard unused work. Comparisons never consume reports as slots. | Fresh dense copy behind the whole-sort barrier. Positive width spreads gaps even for all holes. |
| <a id="method-flat"></a>[`flat(depth)`](array-method-specification.md#8-flat) | Default 1. Skip holes at every consumed level. At zero retain present children. Expand actual occurrences, projecting gaps at emitted prefixes. | Lost depth uses depth-zero skeleton and marks uncertain expansions with D9. Missing discovery or unlimited active back edge gives one marker. Keep finite cycles symbolic. | Fresh copy with D12 on actual emission. A retained child owns its failures. A selected expansion carries its producer. |
| <a id="method-resize"></a>[`resize!(n)`](array-method-additions.md#exact-resize) | Capture the target once. Retain positions below n and add holes on growth. Keep only gaps strictly below n, clear rejections at zero. | Ordinary failure preserves L, marks possible losses including holes, or adds one gap on empty. A veto preserves data and records one rejection. | Always write length on success, even on equality. Return the published receiver or the required failure. Complete discarded entry work. |
| <a id="method-growto"></a>[`growTo!(n)`](array-method-additions.md#directional-resize) | Extend to max(L,n) with holes after the old terminal gap. | At M ignore n. Effective failure leaves one interruption at L. | Return receiver. Write length only on change, or publish the interruption. |
| <a id="method-trimto"></a>[`trimTo!(n)`](array-method-additions.md#directional-resize) | Keep min(L,n) positions and contract gaps to that end. | Ignore n on empty. Failure marks every possible loss without shortening or moving gaps. | Return receiver. Write length iff changed. Preserve rejections even at zero. Complete discarded entry work. |
| <a id="method-growby"></a>[`growBy!(n)`](array-method-additions.md#directional-resize) | Append n holes after the terminal gap. Keep L+n uncapped. | Failure as growTo. At M zero and positive n still differ. Test overflow on valid growth only. | Return receiver. Write length iff changed. A failed amount and overflow have different recovery. |
| <a id="method-trimby"></a>[`trimBy!(n)`](array-method-additions.md#directional-resize) | Remove min(L,n) positions. Contract all gaps by clipping. | Empty, failure and discard as trimTo. No deletion compression. | Return receiver. Write length iff changed. Keep rejections. |
| <a id="method-setat"></a>[`setAt!(i,v)`](array-method-additions.md#signed-points-and-scalar-observations) | Replace one in-range signed point, including a hole. | Miss records PropertyValidation. Ordinary failed i marks possible destinations and records rejection. Neither consumes v. | Write even on equality. Return receiver on success or direct failure despite accessible data. |
| <a id="method-deleteat"></a>[`deleteAt!(i)`](array-method-additions.md#signed-points-and-scalar-observations) | Clear one signed placement and status to absence. Leave extent unchanged. | Miss or clean hole does nothing. Failed i marks present/status candidates, keeping flagged absence. Ignore i if all clean holes. | Return receiver or direct failure. No rejection for ordinary miss or failure. |
| <a id="method-hasownat"></a>[`hasOwnAt(i)`](array-method-additions.md#signed-points-and-scalar-observations) | Project underlying signed presence only. Flagged holes remain absent. Pending occupants can be present. | Miss gives false. Ignore i on uniform absence. Propagate a required conversion failure. | Boolean once presence agrees. No value, child or flag-cause read. |
| <a id="method-lengthatleast"></a>[`lengthAtLeast(n)`](array-method-additions.md#signed-points-and-scalar-observations) | Ask Shape for L≥n after Number conversion. Include indexed markers and holes only. | NaN and +∞ give false, n≤0 true. Required conversion failure propagates. | Boolean as soon as interval proves the threshold. No exact count demand. |
| <a id="method-lastoffsetof"></a>[`lastOffsetOf(v)`](array-method-additions.md#signed-points-and-scalar-observations) | Full reverse strict scan with a rear rank and no start argument. | Use lastIndexOf's sparse and obstruction rules. Include all gaps on miss. | Return winning distance from rear, −1 or failure. No independent length prerequisite. |
| <a id="method-slicecount"></a>[`sliceCount(s,c)`](array-method-additions.md#counted-ranges) | Take min(C,L−S) sparse cells. Keep the start side on exact fit and include the terminal gap on overrun. | Failed count uses S+j. Failed start uses [j,L) up to min(C,L) output positions. Both lose up to L. Rebase g to [0,min(g,C)] on start loss. | Fresh sparse copy. Zero count ignores s and takes no gap. A failed effective gap-only selection annotates its use. |
| <a id="method-fillcount"></a>[`fillCount!(v,s,c)`](array-method-additions.md#counted-ranges) | Fill the clipped counted interval with repeated v. Keep gaps. | As fill under the counted guard. No rejection on clipping. Zero count ignores v and s. | Return receiver. Every actual destination writes. |
| <a id="method-copywithincount"></a>[`copyWithinCount!(t,s,c)`](array-method-additions.md#counted-ranges) | Transfer K=min(C,L−S,L−T) slots from the predecessor. | As copyWithin under the counted guard. For failed start and offset h<C, intersect [h,L) with remaining guards. Exclude self as a write. | Return receiver. Same write rules. Proved self ignores c. Zero c ignores t and s. |
| <a id="method-looplength"></a>[`loopLength()`](array-scatter.md#consumers-of-the-selected-version) | Ask Shape for the selected policy count. Include a rejection at the terminal boundary. Resolve co-location once. | Complete refusal owes exactly structural causes. Prefix counts one terminal on loss. Access failure takes precedence. | Return a Number or refusal Error. No pull, payload delivery, body, failure target or status write. |
| <a id="method-repair"></a>[`repair(a)`](array-scatter.md#repair-and-capacity) | Edit the captured baseline. Clear own status and rejections. Append one ordinary payload with all unplaced causes when there is room. | Preserve indexed Errors, markers, slot flags and child status. Failed preflight leaves both stores intact. Full capacity preserves all supports. | One ordered publication iff effective. Give own outcome. No restoration of replaced data or implicit retry. |
| <a id="method-ordered"></a>[`ordered / prefix / complete`](array-iteration-views.md#capture-and-composition) | Select a view on the same captured version. Keep every role, child and unresolved producer. | Forward an access failure. Selection never tests admission. Use the filter contract on an invalid input. | Same policy preserves identity. A change yields fresh identity, no data writes, inspection or traversal. |

[Indexed assignment and deletion](#bounded-assignment-and-deletion) call the same bounded Edit with canonical key eligibility and issuance acknowledgment. `length` is read-only. Assignment to a known non-index name (including any method) records a single `PropertyValidation` rejection. Deletion also rejects `length` and method names. Other non-index deletions have no effect. [Open](#where-the-rules-differ), status, capture and the [clients](#consumer-policies) cover the remaining non-method audit rows.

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

#### Exact replacement and the compression threshold

The [reference partition](../test/reference/array-worlds/selection.mjs) observes source occurrences, item destinations, and both gap images separately. The [pilot](../src/array/recovery.js) projects the following without enumerating starts.

* In `[A,B,C,D].splice!(1,2,X)` the length write and X at 1 are established. B and C go to batch indices 0 and 1. D goes to 2. Inverse queries for successor 0–2 address old 0, item 0 and old 3. Batch slot 1 addresses old 2. Source gaps 1,2 go to batch 0,1. Receiver 0,2,3 come from old 0,3,4. An inverted or empty batch does not authorize a second transfer.
* With ordinary failed count F, use [deletion recovery](array-rewrite-plan-claude.md#scatter-deletion-recovery) instead. Compute the candidate run on the **old** input. For `[A].concat(u,[B])`, u with E at its only gap, `splice!(-2,K,"M")` uses the tie **after** gap 0. M is fixed at 0 even while K is held. F displaces [0,2) to [1,3) and compresses it to marker 1. Old gap 0 stays at 0, gap 1 reaches {1,2}, and gap 2 reaches 2. In reverse, new gap 1 can only see old gap 1. New gap 2 sees 1 and 2. Both images together still supply **one** E. The marker owes F and surviving candidate evidence, the direct failure F. The front `slice(0,1)` is healthy now. On failure `slice(-2,-1)` takes M with E. With room repair yields M,marker(F),E. Moving u before A distinguishes start −2 (gap before M) from 0 (gap after M). All these maps include the original insertion side. There is one final write decision and capacity proof. No intermediate receiver escapes.
* On `[].concat(P)`, failed start F and count 2, partition at zero and project the two endpoints of the **positive** width interval through `deletion`. At widths 1 and 2 one legal deletion can take all candidates together. At larger widths none can. The width function jumps from 1 to 3 and is monotone on positive widths. At zero decide gap duties separately. A bare lower bound of zero cannot choose this recovery or make the failed start relevant. [Counting rule and inverse witnesses](array-scatter.md#look-up-source-gaps-from-a-requested-result)

| Delivered P length | 0 | 1 | 2 | 3 | 4 |
| --- | --- | --- | --- | --- | --- |
| Recovered indexed length, no items | 0 | 1 | 1 | 3 | 4 |
| With X | 1 | 1 | 1 | 3 | 4 |
| Where X went | index 0 | omitted | omitted | omitted | omitted |

On each nonempty input add **one** F occurrence over all final gaps if X was omitted. Do not inspect it. On clean empty, ignore F, return the clean empty batch and publish X. With E at the only gap and the positive count, retain E with F at 0, fail the direct result and still publish X. The dense copy keeps the same recovery independently of its source. A [zero count](array-scatter.md#splice-on-zero-indexed-cells) instead permits {0,k} for a failed start. For held start these are two distinct retained sides. The indexed answer and ordered count are already known. The direct result, first loss, directional cuts and exact stored diagnostic can disagree. The repaired position is fixed with room. Count failure adds its evidence only to the after-items side when the two differ.

The [comparison](../test/array-pilot/replacement.mjs) includes the omitted count, both failed controls, signed zero, infinities, strictly past-end ties and both incoming orders. A converted 2 on `[].concat(P,u)` followed by `splice!(2,0,"X")` puts X **before** E at length two, **after** E at one. Keep the converted anchor on the unresolved structural use until that distinction closes. The saved settled result holds no control. [Incremental release through the adapter](array-engine-handoff.md) remains an integrated check.

### Positional methods

The [additional methods](array-method-additions.md#public-surface) use the same `Edit`, threshold questions, `Range`, `Members` and `ErrorBound`. Give the rear search its result coordinate and the three counted methods their own form of cut. Reuse conversion, predecessor selection, the [bounded write decision](#bounded-assignment-and-deletion), publication and release. A counted cut can normalize its start and clip its count directly. It needs no synthetic Promise for the end or intermediate method execution.

Use the existing resize transition for sparse storage, discarded entry completion, ownership and overlays. Express the four resize results as `clamp(L + offset, floor, ceiling)` with an open upper end where applicable. Keep the uncapped addition for capacity. For a finite positive `lengthAtLeast(n)`, the [threshold question](#reading-a-version) reduces to `InRange(ceil(n)−1)` in logical width arithmetic. Avoid requesting an exact count or subscribing to member diagnostics. An upper bound used to track a possible overflow cannot create an extra address. The [special threshold cases](array-method-additions.md#signed-points-and-scalar-observations) need no range lookup.

For a failed ordinary or counted start, map result position j to its candidate suffix. Share suffix diagnostics up to the applicable end and share gap images across positions. Avoid work for every source and output pair. Compose the surviving ranges through repeated failures and release clipped uses. Apply the [composition bounds](array-rewrite-plan-claude.md#54-coordinates) and [copy proofs](array-rewrite-plan-claude.md#56-when-an-error-is-certain-one-counting-rule) to these forms.

### Where the rules differ

Use five [node kinds](array-rewrite-plan-claude.md#52-nodes). A node describes a version that may survive the call. The kinds distinguish how new facts are produced. A decided layout is a `Rope`, even with pending payloads or surviving gaps. An `Edit` can draw from several predecessors, so `concat` starts here. It spreads an Array's actual cells and gaps once per operand, stores a known scalar and accounts for a missing unclassified part with one indexed loss marker (D11). A typed scalar that fails still occupies one **payload** slot. [E3](#reusing-work-after-a-bound-changes) kept this as an Edit.

**Repair** is an Edit with a different transfer. Use the [selected evidence](#counts-and-rank-lookup) on the baseline. With room append a single ordinary payload for all unplaced losses and drop their supports. At capacity retain all supports. The adapter clears any receiver rejection and the placement's own failure in that same publication. This can write even with no spare cells.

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

For `c = [,7]`, `[c,c].flat(1)` emits two 7s. With the gap-only u in place of c it emits no cells, yet both contributions reach gap 0. An intervening X would separate their gaps and still give one terminal. Share captured presence, payload references and width proofs. Carry offsets, active ancestry and depth per occurrence. A visited set for the whole walk would suppress aliases. An unlimited back edge gives a marker. A finite singleton cycle can retain a child even at `2**54`, where repeated Number decrement can stall. Reuse [cycle arithmetic](array-method-specification.md#discovery-and-payload-retention) and prove capacity on the produced count before clipping.

While depth is held, compare zero with positive depth at one common depth across siblings. `[[1,2],[]]` has width two either way. Beyond the [required frontier](array-method-specification.md#failed-depth) width can stay open. On ordinary depth failure use the depth-zero skeleton, mark lost expansions, retain independent leaves and include represented child Errors. Only actual expansions promote inner gaps. A source containing just a gap needs no depth at all.

**Sort** can owe an action with no reader. The evaluator establishes demand and consumes preparation and comparison outcomes as facts. The kernel operation drives required work at its ordered turn even if nobody asks for a result. It prepares default keys or one alias-preserving comparator snapshot and runs the stable algorithm once. Its private permutation can place clean hole runs compactly and retain flagged holes in order. Every actual sorting write spreads the surviving structural evidence over all gaps. Sparse sort of holes alone writes nothing.

| Program on a fresh owner | Action and publication boundary |
| --- | --- |
| `[1,1].sort!(cmp)`, result ignored | Two sortable occurrences still require the comparison. No partial permutation can escape, even at a known equal value. |
| `[,1].sort!(42)` | One sortable occurrence skips comparator validation. Still move 1 and its following hole into order. |
| `[1,P].toSorted(42)` | Wait. An `undefined` P can remove comparator demand. A second number makes selection fail. |
| `[2,1,P].sort!(42)` | Report invalid comparator without waiting for P or doing callback-only export. Retain P in the blocked repair baseline. |
| `[E,1].sort!(cmp)`, ordinary pending comparator | Invalid selection or consumption of E blocks the same owner. Publish that status with pending cause. Exact repair can finish before the cause. A possible veto would keep the owner decision open. |

The [whole-sort barrier](array-method-specification.md#whole-array-failure) protects even an established suffix. Keep action progress on the operation, separately from the permutation and from read dependencies. A second reader or a cache miss cannot repeat a comparison. While the sort can still succeed or fail, dependent commands including repair wait for that decision. The pilot forwards a single pending dependency along the issued chain. No success permutation or recovery alternative is constructed for a later edit. Once failure is certain, repair can consume the pre-sort baseline without the final diagnostic.

### Flat expansion and cycle counts

Use the [same expansion roles](array-scatter.md#flattening-and-depth) on fixed and pending inputs. At depth zero retain a present child by reference, including a failed payload. A hole under status still contributes no cell. At positive depth classification failure leaves a **missing part**. Uncertain selection on depth failure leaves a **lost placement** on each affected skeleton position. If only the represented child's Errors are required, include them in the marker's members, without giving them structural standing. Copying or handing on a retained child preserves its own policy. Expanding it uses the containing result's policy and offset. A captured `[X]` used by its owner's later append contributes X again. A native self-edge discovered on the active ancestry at infinite depth contributes a marker. [Role and presence probes](../test/array-pilot/expand.mjs)

A descent may reuse the expansion of the same captured input at the same remaining depth **within this traversal**. Each occurrence still contributes its own length, placements and offsets. Check active ancestry before reuse. A back edge makes that expansion and its callers path-dependent, so the pilot skips caching those results. The [shared descent check](../test/array-pilot/expand.mjs) doubles the references at each of 38 levels above an empty input. Zero output must take work proportional to the captured graph. Repeat with a nonempty child and with structural evidence to check multiplicity. Acyclic memoization leaves the finite-cycle calculation below unchanged.

For `[P].flat(1)` a single unclassified P can supply at most M positions. At depth two P could resolve to `[full, 2]` with M present slots in `full`. Track the possibility of local overflow until depth or P excludes that expansion. The same rule applies while the depth itself is pending. Prove overflow only from the actual produced count.

For [finite cycles](array-method-specification.md#discovery-and-payload-retention), compile the reachable captured identities into substitution rows. One row represents a single descent, one boundary row the emission at depth zero. Terminals persist. Repeated symbols have multiplicity. Multiply the current vector by each selected binary power and square the rows between bits. Use `floor(d/2)` on the actual Number. For each nonnegative additive count, saturate at M+1 after multiplication and addition. Products below the cap remain exact. Saturation preserves zero and a later zero multiplier. Only the **output** vector after boundary emission proves overflow. Keep different symbols separate until then. A transient count can disappear. Width, missing roles and known lower/upper projections share this pure [algorithm](../src/array/cycles.js). On h reachable symbols sparse rows cost at most O(h³ log(d+1)) products and O(h²) current space. Ordinary shallow acyclic discovery needs no power table.

For `A=[B], B=[A,A]` the boundary after 53 descents has 2²⁷ positions. With `A=[A,B], B=[B,P]` the full count is `1+(d+1)(d+2)/2`, including `d(d−1)/2` missing markers for poisoned P. A boundary P is a payload. Held P gives lower bound 2d+2 and can still expand earlier in the word for d ≥ 2. At d=92,680 the delivered scalar or poison gives 4,294,930,222 cells. At 92,681 it gives 4,295,022,904 and overflow. At d=10³⁰⁰ the [isolated pilot](../test/array-pilot/cycles.mjs) needed 997 bits and 7,084 products. Its 198 settled and 66 partial checks use actual imported graph captures, including the COW and reduced-limit controls. A native single self-edge can occupy just one position. Doubling it grows exponentially.

Counts do not determine order. For an ordered Range retain the ordered substitution as shared blocks. Compose half powers by substituting references, coalescing repeated terminals and indexing symbol-weighted lengths, with boundary rows supplying the weights at the requested depth. Skip whole blocks by their additive counts. Eliminate deterministic unary chains by binary jumps. Seek by subtracting the emitted widths of skipped prefixes only where the unsaturated answer is in range. Project outer gaps by the same prefix sums and preserve occurrence paths through repeated blocks. A decided small selection need not retain the full power table. **Still due** in Phase 4 are full ordered selection and role proofs against L0, in Phase 5 the live refinement and descent bounds, and in Phase 6 integrated COW, policy and capacity publication. The [E10 comparison](array-rewrite-plan-claude.md#514-experiments) follows Gate A.

Feedback can revisit a captured result that already carries U. In a fixed expansion, a gap between runs is a persistent symbol of zero indexed width. Skipped holes coalesce gap evidence at the same prefix. Inside a repeated run, keep the support in the original coordinates until the repeated unit has an emitted width, then apply the ordinary [gap projection](../src/array/scatter.js) at that stride. [Feedback checks](../test/array-pilot/expand.mjs) cover both ends of a unary cycle and a repeated child with a gap between copies. A narrow cut can exclude the gap.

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

### Projection invariants

An [issued link](../src/array/describe.js) describes a computation. A version returned by [transfer](../src/array/transfer.js) describes the facts proved at **one checkpoint**. Its root controls access. A pending root can guard an otherwise known projection. The producer names a different obligation, success under D12. A retained baseline gives the receiver its own repair authority.

The pilot calls one alternative of the projection a frame. Four facts must survive any composition. The private fields below implement them.

| Fact | Decided representation | While the answer can change |
| --- | --- | --- |
| Indexed extent | Equal `lo` and `hi` | Bounds before capacity clipping, with the input that can narrow them. Equal bounds alone say nothing about the suppliers. |
| Indexed suppliers | `data` is an oriented rope, including zero width. A deferred map or projection on it can supply a restricted interval. | Without a fixed rope, `terms` group regions with their own bounds. A region can have a uniform supplier or guaranteed presence throughout (`packed`). A moving band bounds a surviving occurrence from both ends. Clipping can leave only possible membership. A marker can be possible even when its cause is unknown. |
| Unplaced loss U | `gaps` holds fixed supports. | A `frontier` locates moving supports. `surviving` proves membership without a fixed coordinate. `gapChoice` keeps a possible contribution. Use [the same folds](../src/array/scatter.js) for existence, selected evidence and position. |
| Receiver rejections R | One `rejection` record holds the evidence and its `required` presence bound. | `required` can be true while blockers still obscure the exact leaves. A possible rejection alone leaves `required` false. [Copies and receiver updates](../src/array/layout.js) drop or carry the record as a unit. |

An omitted support or rejection is the empty set on a proved clean input. A missing indexed projection on an open region is **unknown**. A transfer that loses positional precision must preserve any possible U separately from possible indexed markers. A later fill can clear all indexed markers and still owe U. Repair clears R and converts U only when there is room.

Width zero establishes an empty indexed span even when a selection still controls its gaps. Drop any old movement on a cut to zero. When several operands have unresolved layouts, prefer an indexed choice over a choice confined to the gaps of an empty operand. Combine the other operands' bounds and preserve their evidence. This keeps a later guaranteed member available after joining an empty prefix. The pilot retains one correlated choice. [Longer histories](../test/array-pilot/long-histories.mjs) test this approximation against independent completions.

A rope supplies the point even if a separate band proves a member. Replacing an interval rebuilds the affected projections from the new suppliers. A full overwrite drops the old bands. An erasure bound, retained source or cut proof can sharpen a particular question only for the region and edit that established it. Label each actual destination by issue and original index. A copy of a clean hole over another keeps the destination's old occurrence. A possible write cannot take either name until it decides. Retain each alternative's own offset and direction through clipping and reflection, including inside one repeated span. When a reversal might make no write, a hole can still be at its original rank. Bound the run in both orientations. A settled coordinate and an agreed payload are independent facts.

Materializing a possible marker keeps the role choice on the placement itself. A second write of the same length cannot turn an undecided Complete admission into an unconditional one. For a moving U, retain the controls for each distance that can change. A fixed front distance can have a variable rear distance after growth. An omitted insertion can prove a constant ordered count only when every shorter alternative adds the compensating terminal. An independently shorter predecessor breaks that implication.

Compute the distance of a suffix from the independent term bounds. A contraction may already have tightened the successful upper bound for the whole. Intersect a member's possible ranks with the space left by its opposite end. For example, the last position must fit even if an earlier term has an upper bound larger than the whole. Carry the contracted bound through `flat(0)` and failed depth. Neither can add a position.

A rejected write has a separate presence proof. For `a = [1,2]` followed by `a.splice!(0,K)` and `a[0] = E`, every outcome stores an Error or records a rejection. The positive query can finish. A later edit can overwrite the stored Error, and a copy can drop the rejection. Carry the rejection itself through a receiver edit and retire the disjunction once its suppliers change.

For a new unresolved selector, project its local alternatives before combining with an earlier one. Keep the same choice for repeated uses of one capture. Never form a Cartesian product of control values. Meet direct validity, receiver validity, required action, write identity, destinations, endpoint value and evidence independently. A known failure can select ordinary damage or veto. A conditional sparse destination can still make either irrelevant. The uncollapsed link retains the original inputs for the next checkpoint.

Evaluate subsequent edits on the accessible projection of a conditional root. Guard its actions, writes and results until access is decided. For `[1].slice(0,K).slice(J | int)`, K = 0 makes the second control irrelevant even if its failure is already known. Both deliveries must be able to wake the reader. [The slice calculation](../src/array/recovery.js) uses the same extrema to decide whether a selection can be empty and how many indexed slots it can keep. A rear start and front end can attain maximum width inside the interval. Check the turning point as well as its ends.

### Leaf fields and observer table

Use the [captured placement version](../AGENTS.md#property-versions) directly for a stored leaf. A run holds a count and one descriptor. A synthesized leaf describes its recovery duty, including an Error repeated over an interval. The [pilot provider](../src/array/facts.js) represents supplied facts as values. In storage, presence, value, producer and own status come from the placement. Do not snapshot those again. Preserve the underlying absence or payload, any missing-part or lost-placement role and its structural causes, the masking status, and a reference for each outstanding use. Placement and occurrence identities differ. One captured placement used twice has two occurrence paths.

A candidate binds **all** these facts to the same selection. Its successful domain and failure alternatives include exact diagnostic identity, contributing origins, disposition and producer success. Fold the requested projection over candidates, retaining only the selectors that can still change that field. [D5](array-recovery.md#agreement-on-a-failed-use) is equality of the entire returned use, including `Object.is` for values, when the returned use itself escapes. It is stronger than agreement for an individual Boolean, weaker than agreement of all publication duties. E.g. the same payload in a hole-or-undefined choice can answer a read. Presence still waits. Reversing two present NaNs still writes. A partial delete can change identity even when the resulting reads agree.

The [generator](../test/array-pilot/leaves.mjs) emits the complete finite observer table with `--table`. It uses the [independent grammar and observer checks](../test/reference/array-worlds/checks/leaves.mjs). Each of 18 leaves appears alone and in every pair and triple under three policies. Fold larger choices by the same associative rule, agreement or remaining choice. The table has 2,961 rows × 19 fields, 23,861 required answers and 32,398 required waits. The following is its interpretation, including the [separate D30 controls](../test/array-pilot/writes.mjs).

| Observation | Read from the selected alternative | Consequence |
| --- | --- | --- |
| Direct, signed point, body value | Access first, then own status, then occupant use | A flagged hole gives the flag. A hole and a present undefined both read undefined. A miss has no occurrence. |
| Presence, sparse transfer, body source | Underlying placement, even under status | False on a flagged hole. Move its status. Delete writes on presence **or** status. Dense transfer creates present undefined beneath the flag. |
| Directional searches, `flat(0)` | Skip absent before reading the effective use | Skip the flagged hole. A failed assignment that could fill it creates a present Error. Present undefined matches a directional search. |
| `includes`, direct text, joined text | Include holes, consume status, then compare or request a conversion | A hole matches undefined. The flagged hole obstructs. A Symbol can obstruct text while passing the deep query. A record with an Error can have healthy text. |
| Deep Boolean and exact query | Visible Error or reachable members plus independent structural and rejection obligations | A cover hides the baseline. An underlying marker E under F still owes E structurally. Keeping a covering status differs from replacing the occupant under [D9](array-recovery.md#collecting-member-errors). |
| Ordered binding and report | Indexed use in its position. One terminal for all unplaced causes and receiver rejections | Report just the selected contributions. A covered marker delivers F as the indexed use. No extra indexed placement for a gap or rejection. |
| Prefix terminal | Visible omitted range plus structural causes and any outstanding rejection | Include hidden structural E and visible F. Bind before inspecting omitted members. Preserve a pending captured member for later collection. |
| Complete refusal and loop count | Structural roles and surviving gap evidence only | Refuse for E. Neither F nor a represented member failure joins that refusal by itself. Repaired reports are ordinary stored Errors. |

A known flag can have a pending cause. A required Error cell can still owe a selected baseline's members. A guaranteed scalar can still fail. Reuse the [same underlying references](#shared-error-evidence) in all three cases. A status is cleared by exact repair. A marker is removed by replacing or dropping its position. An ordinary payload Error is neither. [Live status probe](../test/array-pilot/status.mjs) · [target recovery](array-recovery.md#ordinary-failures) · [traversal](array-iteration-views.md)

### When equal answers hide different versions

Let `badE` be an ordinary failed start with cause E. The attempted insertion fails. Its position could have been on either side of 7.

```text
a = [7]
a.splice!(badE, 0, 9)
b = a.slice(0, 1)
```

Both versions have indexed contents `[7]`, report only E and traverse as `7, E` in `ordered`. Now take one more slice.

| Capture | Gaps that can carry E | Ordered traversal of its `slice(-1)` | Indexed cells after repairing that slice |
| --- | --- | --- | --- |
| `a` | 0 and 1 | `7, E` | `[7, E]` |
| `b` | 0 | `7` | `[7]` |

The [front cut](array-scatter.md#cuts-select-cells-and-gaps-separately) kept the leading gap and excluded the trailing one. The rear cut selects the opposite side. The engine can share the indexed span of 7. It must preserve each version’s selected gaps through later edits. Caching only the earliest occupied gap would make the two rear reads indistinguishable.

## One evaluator in two modes

One pure evaluator reads facts through a small provider interface. The [selected design](array-rewrite-plan-claude.md#511-guardrails) has five node kinds (`Rope`, `Edit`, `Open`, `Flat`, `Sort`) and four [questions](#reading-a-version). A point is a one-slot `Range` and `concat` lowers to `Edit`. [E1 and E3](#reusing-work-after-a-bound-changes) kept both choices.

**L1** follows the original descriptions and uses linear scans. **L2** supplies the same facts from live versions, compressed layouts and indexes. Only the incremental layer parks questions, shares wakeups and resumes from a relevant change. Ready work completes synchronously. Long chains of dependencies use iterative worklists.

An immutable output names its predecessors through **links**. In shadow mode a link keeps its original `issued` target for L1. L2 alone can redirect the `live` target to an equivalent restricted or collapsed representation. Production keeps only what live uses need. In [shadow comparisons](array-rewrite-plan-claude.md#shadow-checkpoints) freeze issued descriptions and rope nodes. Compare at the same checkpoint, including part selection, proofs and completed replacements. A replay given just the final values could change which producer failed.

### Executable path through the pilot

The [adapter](../src/array/adapter.js) exposes one captured output through `handle(link, view, provider, work)`. This example uses the actual pilot API. The caller supplies the captured input rope and the converted start use K. Both handles below refer to the issued edit even after a later write.

```js
const input = handle(E.literal(data), F.ORDERED)
const {output, result} = input.issue(L.lower("splice", 3), [K, F.payload(0), F.payload(9)])
const traversal = output.traversal()
const first = output.ask({kind: D.RANGE, from: 0})
const removed = result.width()
```

1. [Lowering](../src/array/lower.js) caps the operand roles before any provider read. [Issue](../src/array/evaluate.js) binds the predecessor and the two ports. A removed output keeps the inserted width and shares the capacity decision without owning the payload.
2. `evaluate(link, q, provider, work, take)` carries a plain width request past edits that preserve both access and width on that port. This does not discharge the operation's independent write duties. For example, a failed `fill!` has a readable receiver length and a failed direct result. A policy count must still check the structural consequences.
3. For the remaining dependency graph, L1 visits predecessor and argument links in postorder with a worklist. If a linked argument and the receiver reach the same predecessor, evaluate it once. Drop each spent intermediate reference after consuming it. `transfer` produces [checkpoint projections](#projection-invariants) for the selected ports. The pure `read` entry also exposes the write and required action to an issuer. It never dispatches that action.
4. All questions use the same lazy placement substitution. A single read shares projected captures across aliases, including nested Arrays and cycles. Each new read sees its provider's current checkpoint. The supplier for a positional edit can be a restricted rope map. A one-cell demand need not build the other destinations. A whole membership or diagnostic fold can require much more. L1 can still walk a whole history or scan a required input region. It has no persistent incremental scheduler.
5. The handle serves [scalar observations](../src/array/readers.js), traversal fields and [cursor offers](../src/array/traversal.js) from those questions. For a streamed Range the pilot returns the blocked intervals and their inputs. An ordered request keeps the suffix from its first block. Stopping drops the residual for that request. A later request can resolve the same link against a new provider checkpoint.

[Expansion tests](../test/array-pilot/compact.mjs) use the evaluator for compressed supports and finite cycles. The [capacity graph](../src/array/capacity.js), [refinement worklist](../src/array/refine.js), [rank index](../src/array/ranks.js), composed coordinate and width experiments have separate controls. A cursor currently scans its receipts.

#### Retaining the same question

Use [`live` and `subscriptions`](../src/array/incremental.js) with the same handle. In this example `data` has two cells. The end is a held successful Number from a single [contribution](../src/array/evidence.js). The initial length is undecided. The one delivery completes the reader with 1 before `wake` returns.

```js
const signal = contribution(1, "end")
const end = F.held(signal, F.NUMBER, F.OK)
let delivered = end
const provider = live({
    use: x => x === end ? delivered : x,
    settled: () => delivered !== end
})
const source = handle(E.literal(data), F.ORDERED, provider)
const cut = source.issue(L.lower("slice", 2), [F.payload(0), end]).output
const index = subscriptions()
let length
index.watch(cut.ask, {kind: D.SHAPE}, {
    ready: exactWidth,
    done: x => { length = x.length }
})
delivered = F.payload(1)
index.wake(signal)
```

The owner supplies a changed primitive **before** signalling its identity. Outside the shared scalar index, each blocked field or interval registers with each distinct input that can narrow it. A wake unlinks the old use before asking again. During a visit, queue new signals locally until coverage is recorded. A stop or `index.close(owner)` removes that reader's other intervals and references immediately. A range can supply an occupied placement with an unsettled **value**. An unsettled choice of **placement** still blocks the grant even when every choice is occupied. Supply the value separately without a duplicate grant.

A parked length reader can use `ask.retain(q)` to drop a width-preserving tail. On a fixed cut source keep the extent, fixed gaps and producer, omit item bindings and rerun the original transfer. A range reader can still need the placements. For `[A,B].splice!(1,K,X)` the removed result has no use for X. Its live predecessor can release A before K settles, replacing that prefix with a span of the same width. Keep B until the cut excludes it or the last holder releases it. Fall back to the original capture on an unresolved source, moving loss or uninstalled capacity obligation.

A residual range owns its remaining selection independently of the source handle. A fixed rope can discard the unrequested and delivered positions, keeping empty spans at their original coordinates. An ordered request keeps later unread positions. An unordered request can release them as soon as they are delivered. Preserve the original graph while unresolved membership, moving suppliers or a capacity decision still need it. [Weak reachability checks](../test/array-pilot/suppliers.mjs) exercise both orientations.

The scan follows `issued`. The standalone supplier follows `live` and uses `provider.link` on new issues to omit the shadow. Its `project` rechecks selected capacity inputs, preserving receiver repair authority only on the receiver. Its `adopt` can forward an identical rope or retain a settled projection including its write, action, returned item and plan. A proved no-op can shed unused operands. A dynamic supplier must certify the final bindings and context with `settled`. A lazy `slot` substitution belongs to the current checkpoint. A dynamic supplier with `slot` can certify all captured placements independently with `placementsSettled(node, value)`. Without that proof keep the edit on the issued path. A cut can still release a discarded prefix on the raw predecessor without preserving any checkpoint substitution. A later read can encounter a different role or nested capture. A fixed length alone cannot establish that. Do not collapse across an unresolved predecessor or an uninstalled local or joint capacity obligation.

During one delivery the [standalone supplier](../src/array/incremental.js) can reuse the preceding Array projection for an adjacent Shape or ErrorBound reader on the same provider. Each question still applies its own observer and readiness predicate. Never project a later reader before its turn. Retain at most one such result, only inside the delivery. A new watch, closure, nested delivery or visitor breaks reuse. Exclude lazy slot substitutions and results with producer obligations. [Reader work](../test/array-pilot/observer-work.mjs) counts edit evaluations separately from visiting positions and attaching dependencies. The saving depends on reader order. The general cost remains open.

[Installed exact lengths](../test/array-pilot/live-widths.mjs) opt in with [`exactWidth`](../src/array/incremental.js). A different readiness predicate runs on every relevant wake through the ordinary evaluator. From a fixed accessible base, the [shared index](../src/array/width-index.js) can compose ordinary prefix selections, single-operand concatenations without an attached join producer, appends, prepends, removals from either end, exact and directional resizes, and width-preserving tails. [The evaluator](../src/array/evaluate.js) selects eligible operands, follows even newly delivered links, uses the supplied context and projects the effective input through the [width transfer](../src/array/transfer.js). For an eligible linked part, fold the disjoint child blocks once into a scalar input. The child supplies subsequent changes through that edge. Newly disclosed links use the same explicit work stack. A copy with a possible veto or a linked operation outside the supported algebra can still require the full evaluator. Each active operand registers once for its current unresolved facts, independently of how many readers share it.

A weak cache key identifies a prefix without keeping its subscriptions open. Associate each skipped fill, reversal or other width-preserving link with that same scalar capture. A later reader can borrow the same blocks from a longer active prefix, even if the newest reader installed first. Reuse a block only while every unresolved supplier still has an active use. After cancellation, rebuild from the nearest live prefix.

Each block composes lower and upper [clamped translations](../src/array/width.js). Also carry the greatest incoming length that fits **every** intermediate producer at the current lower bound. Combine adjacent blocks by pulling the right allowance back through the left lower map and intersecting with the left allowance. Keep the incoming upper bound when a failed resize or slice can preserve the previous width. An append past M followed by a cut to zero still fails. Possible excess adds no wait. Compare the lower bound with the smaller of the upper bound and M for the public length. Once the lower bound reaches M, every successful length is M. Retain the raw upper bound for capacity checks. A separate rejection can still give an ordered count of M + 1. Descend to the first proved excess or failed producer only for its diagnostic. A successful contraction from M by one gives an upper bound of M − 1 even when an earlier producer can still fail. Remove layouts that exceed capacity at their lower bound only after recording that outstanding producer.

For a pending answer choose an integer separating the two bounds. Work backwards through the blocks to find which offsets, clamps and capacity allowances could invalidate that separation. Share power-of-two threshold buckets, so successive smaller positive cuts need not wake all the readers. Release only the closing reader’s uses. A throwing listener cannot strand another listener or queued wake. Install all affected shared facts before invoking any reader, even on a nested delivery. A reader installed in a completion callback must see every already established capacity failure.

A supplied Array can carry a producer ticket. Retain its selection dependencies even when all alternatives have equal width. Share a single ticket where possible and combine distinct tickets through the ordinary producer edges. A block tests validity without walking its leaves. An observed block holds one removable signal key on its open producer. A change of producer replaces that key even if both bounds stay fixed. A failure proof returns the affected keys after propagation, and the standalone owner delivers them via `index.wake(C.prove(ticket, reason))` in the same transition. Closing the final reader drops the key. An unrelated input need never wake. A received Error contributes one marker. Later failure never revokes a delivered length. [Producer comparisons](../test/array-pilot/live-widths.mjs) cover those orders.

[Demand](../test/array-pilot/demand.mjs) checks automatic collapse and last use without an issued shadow. [Supply](../test/array-pilot/supply.mjs) keeps the shadow for parity and tests release separately. Threshold questions, unsupported edits such as general splices, and other projections can still revisit the unresolved path per reader. This index consumes explicit input deliveries. Kernel notification, producer adoption, retirement and general shared threshold maintenance remain [integration work](array-engine-handoff.md#executable-scope).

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

For `a = [1].concat(P,[9])` with P unclassified, `at(-1)` gets 9 now and can release P. `at(-2)` waits because P can supply `[]` or `[8]`. Length followed by subtraction would strand the first caller. [E1](array-rewrite-plan-claude.md#514-experiments) uses the very same builder for historical readers. The caller need not know the answering node.

| [Question](array-rewrite-plan-claude.md#55-questions-and-evaluation) | Supplies | Example use |
| --- | --- | --- |
| `Shape` for width | Length bounds, thresholds and indexed extent | Is position 1 in range? |
| `Shape` for traversal | First interruption, admission, count or refusal, report position and logical rank bounds | Can a `complete` traversal start? |
| `Range` | A point or compressed spans in the requested orientation | Read the last cell without resolving the prefix. |
| `Members` | Guaranteed and possible occurrences, multiplicities and indexed rank bounds | Find the surviving 7 in the opening example. |
| `ErrorBound` | Capped lower and upper bounds on relevant obstructions | Prove an Error is unavoidable while the diagnostic is open. |

Use one Shape projection of the captured indexed roles and topology for all views. `Members` can supply a surviving occurrence before `Range` can place it. Shape translates indexed to logical ranks **within the same outcome**. Neither a loop nor a compiler has to count reports. `ErrorBound` consumes the selected version, range, observer and cap. Its [client fold](#consumer-policies) can finish before a diagnostic does.

### Node × question matrix

The [four questions](array-rewrite-plan-claude.md#55-questions-and-evaluation) use one evaluation over the [five node kinds](../src/array/describe.js). Apply [access and producer rules](#representing-access) to **each port**, including a failed direct result. Each table cell describes the transfer and what can still refine it. A supplier can settle just one field. Waiting on that field gives no authority to hold a different one.

| Node | Shape | Range | Members | ErrorBound |
| --- | --- | --- | --- | --- |
| Rope including zero length and Repeat | Indexed extent, first marked position, unplaced loss and earliest gap, separate rejection. Ask only the required counts or status. Keep residual guards for unresolved roles. | Restrict by position and orientation, seek one or visit runs. Expose known placement, presence and role before the pending use or overlay settles. A structural-only cut can select gaps even on a miss for a point. | Project occurrences with multiplicity and both rank intervals. Presence can exclude a hole without forcing a payload. Keep distinct occurrence paths into shared spans. | Fold the requested leaf observer with multiplicity and cap. Add selected version evidence. Pending members can still change the upper bound or exact causes. |
| Edit including expansion and repair | Apply the [immediate cut](#one-cut-two-outputs), projected width and structural map to each effective choice. Add producer counts before clipping. Preserve correlated ranks. | Invert selected spans into predecessor, insertion, virtual run or appended Error. Forward decided alternatives on field agreement. Release excluded positions even with an open control. | Map each supplier interval forward, intersect the request, keep only unconditional survivors for positive proofs. Preserve possible lost baselines separately. | Use the same ranges, control outcomes, status changes and [survival and erasure proofs](#error-bounds). A failure consuming D9 members needs their own exact references. |
| Open | Sum issued pieces plus **one** shared remaining budget. Seal, missing-output eligibility or scope can refine the projection. A bound can disprove membership now. | Keep a fixed prefix or suffix. Unissued positions depend on reserved contributions and seal. Known failure at a reserved position supplies a marker. | Retain committed occurrences and possible ranges of unfinished issuers. A missing future item is never a guaranteed witness. | Lower bound from unavoidable issued contributions. Charge potential additions only over eligible ranks. A healthy-only tail cannot introduce a structural refusal. |
| Flat | Use presence first, actual or candidate depth, logical ancestry and [cycle counts](#flat-expansion-and-cycle-counts). Sum selected child widths with rank offsets. | Seek by cumulative emitted counts. Invert only the required contributions. Preserve an outer gap at its emission offset. A selected unknown needs classification, a scalar payload does not. | Map kept leaves per expansion path, skipping absent cells. Separate repeated aliases from active back-edges. Compare depth alternatives before granting a guarantee. | Combine only emitted roles and surviving projected gaps. Include D9 members of the affected fallback skeleton. Classifying one part can delimit another's diagnostic range. |
| Sort | Same private width. Determine comparator need and outcome, actual writes, hole handling and gap spread. Hold **all** public reads behind unresolved whole-output access. | Use stable permutation and untouched or dense hole tail. A point whose supplier still varies keeps that permutation dependency. | Preserve successful multiplicity including repeated identities, bound sortable ranks as a block, append undefined and hole groups in their specified stable order. | Fold surviving member evidence and structural projection on success. On whole failure use its own causes. Keep baseline members for repair only. An eligible veto and blocking failure can have different owners. |

**Repair inside Edit.** On the status-cleared baseline clear rejections. Let t be 1 when [unplaced loss survives](#counts-and-rank-lookup) and the indexed width n is below M, otherwise 0. Shape gives n+t and preserves structural evidence at capacity. Indexed loss still blocks Complete. Range shares the old positions and, for t = 1, maps n to the captured unplaced diagnostic. Members keeps presence, flags, children and multiplicity intact and supplies that Error once as a payload. ErrorBound counts selected obstructing original positions plus the selected appended Error or one for any selected unplaced evidence left at capacity. Cap per outcome. For a held cut this width is an input to [coordinate composition](#coordinate-arithmetic). A guaranteed write and position can precede the exact diagnostic. [Executable checks](../test/array-pilot/stored.mjs)

| Channel | May-set for this demand | Completion and release |
| --- | --- | --- |
| Access | Selected root, ancestor, scope, veto or blocking outcome and required evidence. Producer success remains a separate delivery condition. | Drop after each access decision is delivered, failed or discarded. Never inspect a hypothetical payload to manufacture a root failure. |
| Shape | Only control projections, extent and presence summaries, role and terminal guards, outstanding proof inputs, requested rank or threshold. | Finish each field on equality or a sufficient inequality. Drop width, placement and cause uses that cannot affect it. |
| Content | Inverse images in live alternatives, overlays, supplies and possible D9 members, restricted supports, selected rejection and causes. | Range stops at complete requested coverage, or the consumer's stop. Members stops on sufficient witnesses or exhaustion for that fold. ErrorBound stops on proof, exclusion, or full membership agreement for exact delivery. Retain only what the remaining duty can still select. |

A separate **effect** demand keeps inputs for outstanding actions and writes regardless of readership. The issuer owns it. Readers keep separate roots over the union of unresolved uses. A deposited span passes ownership to publication or an independent capture before its evaluating use ends. A Boolean decision confers no right to discard another operation's pending proof or diagnostic.

### What does a provider supply?

**Choose data access below the rules.** The evaluator owns the dependency on each predecessor. A provider supplies the primitive facts and reusable pure aggregates the rule reads. It may use the same aggregate by scan or by lookup. Giving providers their own predecessor query engines would require a second definition of where recovery, agreement and correlation apply.

```text
evaluate(link, question, provider, work, take)
    node = provider.resolve(link)
    use = provider.use(input, role)
    placement = provider.slot(captured)
    context = provider.context(issuedContext)
    aggregate = provider.summary(restrictedRope, measure)
```

These are possible provider reads. The L1 worklist follows links. The caller restricts a span before asking for a summary. Local rope folds can also scan directly. Each read gives the facts available now and identifies which inputs can refine the requested fields. The lowered role and current relevance tell the issuing work when to perform a conversion. A dependency can name that result before the conversion finishes. The provider cannot initiate it.

| Read | L1 source | L2 source | Example result at this checkpoint |
| --- | --- | --- | --- |
| `resolve` | Issued link | Live link | The selected output of the edit, or its equivalent decided span |
| `use` | Captured input at issue plus supplied outcomes | The same use, narrowed on delivery | Number and E known, permission still dependent on the selector |
| `context` | Supplied outcome and occurrence keys | Facts owned by the issuing work | A completed comparator batch or a capacity diagnostic |
| `slot` | Captured placement including status | The same placement through a run or a retained restriction | Underlying absence certain, status present, diagnostic still pending |
| `summary` | Fold the issued contributions | Fold matching subtrees, scanning on a miss | Width in [2,3], enough for threshold 2, exact value still tied to K |

Evidence is a field of the relevant use, placement or structural contribution. A diagnostic request can take its reference. A Boolean can stop at certainty. Neither supply path inspects a host object.

A measure has a pure base case, combination and restriction law, for example the width of a concatenation or presence in an oriented subspan. L1 folds the issued pieces. L2 can use subtree summaries, skip a proved exterior or seek a threshold crossing. A cache hit must establish the same bound, applicable input range and dependency on unsettled facts. On a miss use the same fold. Correlated alternatives need the [common transfer](#two-pending-edits) before combining bounds. A generic sum of summaries cannot decide that step.

Take the held insertion. The rule asks for the predecessor width 2, absence of prior loss, the start possibilities and one inserted occurrence. On the count request it uses the two totals of 3 and releases its use of K. For a first-cell read it maps back to old 7 or inserted 9 and keeps K. For whole `hasError` it combines a clean success with a failed start giving structural evidence. Bounds `[0,1]` keep K too. No provider gets to return the method's result. The [full trace](#the-splice-from-issue-to-release) adds the publication checks.

### What crosses the evaluation boundary?

Return **decided parts and restricted residuals**. The following is the target algebra of results, with a direct return for the common ready case. The [standalone supplier](#retaining-the-same-question) can park a scalar field or the residual intervals of a Range. Clients that drive a scan themselves consume answers and blockers directly. Member predicates and the full indexed protocol below remain integration work.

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

#### From a pure result to a wakeup

The [pilot](../src/array/evaluate.js) uses an iterative postorder through `issued` predecessors. The supplied input, placement and context providers return only captured facts. A scan can fold a shared immutable subtree once locally. No previous question, ready mask, proof from a later checkpoint, observer answer or host operation enters lowering. A late receiver selects its own captured version. Both outputs use the very same lowered role list. The batch binding omits item references. L1 remains available in shadow builds. Follow `live` alone for L2. The replacement of an edge must preserve the selected fields **and** outstanding effects, eligibility, failure origins, delivery gates and last-use obligations of that port.

The [incremental scalar trial](../src/array/refine.js) exercises Shape dependencies on both widths and structural cuts. An unresolved scalar has a bounded projection of its inputs, reverse users and just its parked readers. Map a cut, sum a pair of ranges, or ask the ordered projection for the selected count. An identity can retain its input and a constant loses it. Narrow changed edges on a synchronous worklist, with a single outstanding entry for a dirty projection. Clear each entry when consumed. On discharge disconnect its suppliers. On early detach prune the last unused path to the next live fork. A fork cannot otherwise pin a sibling's old source. Propagate to a fixed point in this transition before exposing scalar answers. This queue maintains derived facts. It never owns semantic continuation order.

In Phase 5 extend the [parked reader tests](../test/array-pilot/supply.mjs) to shared indexed residuals on the **same** evaluator. Keep the undecided intervals or group predicates and the coverage the consumer has accepted. A false visitor result consumes that part and ends that request. A re-entrant close releases remaining destinations in the same transition. Freeze only the comparison graph. On the live path an exact reader parks for finality, a threshold for the next crossing, and a partial reader for the next fact that can extend its usable frontier. Merge equal-rank threshold blocks with their current slack to either bound. On a child change skip a block whose slack covers the change. Split only the affected block, deliver crossed thresholds once, remove them and rebuild the path. Rebase relative ranks at a join. A second open reader can retain the same proof without inheriting a first reader's completion or stop decision.

Observe [Promise continuations](../AGENTS.md#promise-continuations) at the original program position. First capture precedence, owner and current residual. Register only the actual consumption through the guarded helper. The newly registered callback can run inline. Commit any resulting coverage and changed dependencies before returning a pending result or installing another use. Check whether this registration is still current on return. An older queued callback cannot run inside this registration. A transition that hands required work to another input still holds its conflict until that work finishes. Never multiplex operation continuations on a synthetic settlement Promise. Shared publication can update many placement destinations. Each operation then resumes in its own ordered turn. Recheck failure before shared work, local closure after shared settlement, and the current coverage before any delivery.

[Phase 2 scope](../test/array-pilot/README.md#coverage-map) covers pure returns, partial parts, explicit wakes and collapse, plus focused scalar, lifetime, publication and re-entry probes. The full parking protocol, cache invalidation and per-delivery shadow comparison remain due in Phases 5 and 6. Use the stalled left half, closed reader, late capacity, re-entrant withdrawal and crossed threshold cases as negative controls.

## The splice from issue to release

Follow the [insertion](#one-edit-several-answers) with one decision at each boundary.

1. **Issue.** The kernel captures the receiver location and argument positions. It establishes conflict order and requests the receiver, direct and applicable scope projections before suspension. The Array route uses `lower("splice", arity)`. Selection establishes mutation authority. The earlier `before` is a different use of the predecessor.
2. **Bind.** `bind(work, description, captures)` associates one numeric start use, count zero and one inserted payload. The start can change a placement and a required effect, so the operation owes its conversion. In the ready case K = 1, `select(source, cut)` is empty and `replace(source, cut, [9])` gives `[7,9,8]`. The kernel publishes the length and insertion and delivers the empty batch in this transition.
3. **Expose the held receiver.** Ordinary start failure cannot block this receiver. Issue its successor through the adapter with the shared selection and prescribed length write. Leave unplaced keys with the shape handle. Success can put the insertion at 0, 1 or 2. Failure can omit it and cause an interruption. Slot 0 and exact length can vary. Even though every successful batch is empty, the direct result still owes the required start outcome.
4. **Ask about the successor.** The search binds `ask = reader(successor, search)`. Both originals survive every deletion. `ask(Members.whole(), compare)` can stop on 7 and `includes(7)` returns true. `Shape.loopCount()` gives 3 from the [correlated totals](#one-edit-several-answers). For 7, success gives indexed rank 0 or 1. Failure gives indexed rank 0. Logical rank is in `[0,1]`. A first pull with two credits can bind that 7 once. With just position 0 it must wait.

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
    V-->>A: Two cells, a terminal report and rank 0 for 7
    A-->>M: Deliver the captured index 0
```

5. **Resume.** A later 1 gives the same result as the ready call and logical rank 0 for 7. A later 0 gives rank 1. A rejected start publishes the [ordinary failure](array-method-specification.md#5-endpoint-and-copying-families), retaining the two old cells with E over gaps 0 through 2. Publish the structural state and prescribed length write even though no cell moved. The direct result fails with E. The requested rank and source index are both 0. Repair appends E after 8. `before` still sees `[7,8]`.
6. **Change the input contract.** With `K | int`, failure instead vetoes. The only write is a receiver rejection. The report still follows 8, with no structural position. The direct failure still owes E and can itself veto a later edit. Its collected diagnostic alone cannot. Repair clears the rejection and inserts nothing. The original capture and the pre-repair successor retain their own answers.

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

#### Owner and counter changes

For a selected holder install its root placement. For shared backing use the existing [logical owner projection](../src/array-view.js) with that holder's bounds and overrides. A policy change registers a new logical owner once on that backing. It neither traverses the child graph nor adds one independent lease per child. A reader with independent lifetime uses [`retainPlacement`](../src/property-versions.js). A pending node or backing links its dependencies to their retention parent. Reaching a real key transfers the relationship and index contribution before clearing the pending destination. Neither a synthetic report nor a withheld possible key introduces a guessed parent. For an underlying managed child masked by status keep its actual edge. A flagged hole has no child.

| Captured fact | Deep counter and exact consumption | Removal or restoration |
| --- | --- | --- |
| Zero cells, E at the only gap | One unplaced obstruction and its pending contribution if still open. Exact query and failing export visit E through the Array's owner even when there is no key to visit. | Restriction drops a use only when excluded. Movement can change the group without a zero crossing. |
| Same E also serves a failed write or a terminal rejection | One indexed contribution per obstructed destination plus one version rejection term. Preserve role and source before deduplication. | Repair of the rejection leaves every independent use. Do not decrement a parent while its child summary remains nonzero. |
| D11 marker E under flag F | Visible lookup F. Deep collection includes F and the independent structural E. Complete refusal owes E alone. | Repair clears F. A visible extraction and ordinary store creates a payload. An actual selection or move preserves structural role. Certain replacement removes it on the successor. |
| Repair | With room one appended payload replaces the unplaced contribution. At capacity that contribution survives. | Publish the successor and required watches once. Release consumed supports and cleared rejections independently of a retained capture. |
| Pending member in `[1].concat(badE,[{x:P}])` | A containing record already answers true. Exact collection waits for P, reporting E or E plus F. | Update [optional counters](../src/refcounts.js) on delivery even after local Boolean closure. Exact [fenced traversal](../src/observations.js) uses the same versions. |
| Retired cycle, an older capture and re-entry | Remove owner registrations, destinations, projections and optional reverse counts at disconnection. A retained source with a surviving independent holder stays active. | Restore from live forward spans, overlays, structural evidence and child versions only through inactive regions. Stop at active nodes. Do not repeat import, host inspection or subscription. Rebuild optional counters only on demand. |

A record containing a shared Array can move before child access. Each push isolates the path actually edited. Repair on one branch produces an indexed diagnostic there, leaving the other branch's suffix and original gap. Reversing that branch and partially repairing cannot redirect a captured self-edge. For repeated managed values use the backing occurrence and live owner projection. In the [kernel probe](../test/array-pilot/ownership.mjs) a cyclic child repeated N times had N + 1 incoming placements with its self-field. After one isolated child write and a retained older capture the count was 2N + 1. Clearing both holders left one. Ending the read lease still left the retention parent. Removing that last parent retired the cycle and re-entry restored two links including the fresh holder.

At N = 10,000, the managed fill and capture took 11 and 22 placement captures. Repeated zero took 5 and 10. Independent zero writes took 10,003 and 20,010. On each layout 10,000 pilot selections plus reads caused zero new kernel parent, version, backing, lease or capture operations. This isolates the policy overhead. Actual holder adoption still has its own cost. The live delivery controls covered overwrite and retirement with and without an older pending capture. The two saved values survived until that capture ended. [External and Symbol inputs](data-limitations.md) keep their ordinary authority, equality, exported representation and actual conversion failures. A selected view cannot turn a registered external Array into a managed one.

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

#### From kernel entry to commit

The [pure handle](../src/array/adapter.js) binds a link and view, exposing `ask`, `width`, `traversal`, `select` and `issue`. It contains no coordinates or copy policy of its own. In the pilot the link names a captured output in the scan provider. At integration use the provider for that output. Retire the link's spent inputs on collapse. The handle can point at compact current storage without retaining the previous invocation. A never-observed output still owes its prescribed effects.

| Turn and existing kernel point | Information produced and read | End of use |
| --- | --- | --- |
| [`runOperation` or `runManagedOperation`](../src/operation-result.js), receiving command, `run`, `PathOperation` and `InvocationWork` construction | Capture the operation's execution-local choice once **before** argument evidence and receiver inspection. A designated mixed test can override this one issuance. Use that immutable choice for any controlled dispatch, derived preparation, property/cursor reader and publication. | End at actual completion of the operation's work. The output keeps its producer binding independently. |
| `ArgumentInput.prepare`, `prepareArgumentFrontier`, `leaseArgumentsUntilReceiverReached` and `PathOperation` path capture | Capture exact producer evidence before normalization. Reserve possible input roles while receiver, mutation scope or entry selection can still change the route. A held receiver gets the lowered output identities immediately. Preserve the dynamic path boundary. | Narrow scope at selection. Release unused leases and arguments on exclusion. A host alternative never executes a controlled Edit. |
| [`runMutation`](../src/run.js), [`walkMutationPath` and `transformProperty`](../src/mutations.js), `publicationEvidence(depth)` | Install the selected authority and actual placement transitions before suspension. The predispatch gate references the receiver or enclosing output, with conditional access. The direct output has its own bound question. | Keep the destination while publication is owed. Supersession can drop this destination while an older version remains selectable. |
| `selectMethodDescription`, `selectArrayMethodDescription` and [`invokeMethod`](../src/invocation.js) | After dispatch prove the target and method context. Keep receiver-first preparation, `receiverToLease`, `leaseInputsThroughResult`, `prepareArguments` and `invoke`. Select method facts from the one description. Narrow required inputs, claim host actions and supply outcomes to the existing bindings. Failure and an incomplete implementation cannot change the selected engine. | Release receiver after the last required placement capture or native action. A rejected preparation can discharge work but cannot erase other required conversions or collection. |
| `createMutationOutcome`, [`IdentityPublication`](../src/captured-identity.js), [`beginPlacementStructure` and `preparePlacementStructure`](../src/placement-structure.js) | Install changed keys, roles and status on the captured successor, including empty outputs. Publish structural evidence, width and ordered identity before exposing dependent callbacks. Publish the receiver and the selected outer status together when both are required. | Discharge each key or span once. Commit the logical write once. An empty batch and an ignored return have no say in that write. |
| [`returnOperationResult`, `returnExpressionResult` and `returnIteratorResult`](../src/operation-result.js) | Preserve the result's existing readiness, capture and fatal responsibilities. A graph failure can fulfill. An expression failure rejects with the selected diagnostic and use. | End result protection at the documented immediate handoff. Keep separate stored holders and still-owed effects alive. |

[During coexistence](array-rewrite-plan-claude.md#mixed-handoff), take an incumbent Complete `[].concat(held,[7,E])` Promise and issue a candidate rear lookup. During the wait run the incumbent point at 0 on [2]. It returns 2. On resumed dispatch the consumer still computes the rear projection. The incumbent can supply failure certainty for −1 before the receiver settles. A fresh `then` cannot. At −2 both wait on possible root failure. The [handoff](array-engine-handoff.md) names the reverse crossing, real Array control and actual route receipts. These are checks for the later live adapter. No execution switch exists on the public surface.

#### Replacing evidence sites

| Retiring site | Bound question and surviving duty |
| --- | --- |
| [`error-evidence.js`](../src/error-evidence.js) whole, range, window, flat, text and root facets | Give each result one `ask`. Use a constant Boolean proof for `certainPoison`, including ordinary path, placement and `requiredFailureEvidence` producers. Preserve the owner-scoped `supplyErrorEvidence` and `followErrorEvidence` latch for genuinely later evidence with its queued order. Expose an engine binding once. |
| [`InvocationWork.scopeEvidence`, `receiverOwnsFailure` and `publicationEvidence`](../src/invocation.js) | Lower the output assignment once. A consumer of enclosing validity asks only for an applicable scope failure. A failed direct result of splice does not block access to its recovered receiver. Preserve the push-only entry check after proving actual dispatch. |
| [`finalArrayIndex`](../src/path-operation.js) and [`arrayIndexEvidence` handoff](../src/property-versions.js) | Restrict to a one-slot Range and its own obstruction plus root validity on a final ready managed index. A certainly bad selected slot can answer now. A healthy neighbour still needs root access and gains nothing from the bad slot. Stop narrowing at an unresolved observation key or a native crossing. |
| [`inspectArrayRange` and `collectFencedErrors`](../src/observations.js) | Query captured Members and ErrorBound. Reuse the same placed and structural references at exact settlement. A Boolean proof ends only the Boolean reader. |
| [`supplyJoinEvidence`](../src/language-conversion.js) and [Array preparation](../src/array-invocation.js) | Text consumer uses the issued separator threshold, required conversions and selected structural evidence. A possible element Error alone cannot decide an unused separator. |
| [`supplyArrayPrefixEvidence` in entry](../src/enter.js) | Bind the active issuer's Open output including shared remaining count. It owns later accepted appends, seal and missing-output roles. Holder mirroring ends before removal. The old prefix shortcut cannot select a new receiver. |

`publishResultEvidence` uses the existing execution registry, with forwarding at `ArgumentInput.prepare` and `forwardResultEvidence`. Capture the producer *there*. Clearing a transient result entry releases its forwarding fields. Captured selectors belong to the consumer or the failed value. No array of listeners on the execution, second Promise map or new outward guard is needed.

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

#### One publication for a repair

The target of [D3](array-rewrite-plan-claude.md#repair-of-a-pending-value) is the reached **placement**. Pass its selected pre-repair baseline to [`repairPlacement`](../src/array/evaluate.js). A broken prefix reports failure there without writing the prefix. A flag over a hole clears to absence. An ordinary indexed payload Error stays a payload. A captured Array, including one delivered later, keeps its own view. Do not descend into an ordinary record to repair its child.

1. At the path turn capture the input placement, its own status and the ordinary identity baseline. For an Array use Edit to clear receiver rejections, append all unplaced causes together with room and leave indexed markers intact. Use [all four projections](array-rewrite-plan-claude.md#component-boundaries), including the residual on a full Array. No receiver mutation or traversal can renew a cleared rejection.
2. Publish the combined placement once. Its prescribed change is the disjunction of clearing status and the Array edit's write. Clearing status advances identity even if the baseline is still pending or the Array repair is a no-op. With no status, a possible Array keeps one conditional identity decision until that duty resolves. An already known scalar needs none. [Status is independent of use and validity](array-recovery.md).
3. For a held occupant with a possible Array, a repeated repair of that unchanged projected placement reuses the pending selection. The marker of the still-pending repair belongs to that version. End it on selection or supersession. A capture between writes protects the corresponding version. A new occupant with its own damage requires a new decision. A later delivery on the old one cannot write the replacement.
4. A combined repair-and-call uses the repaired selection at the call's ordered turn. For `[2,1]` with a failed insertion E and required sort failure F, repair exposes `[2,1,E]`. The next push of 3 gives `[2,1,E,3]`. A capture between sort and repair sees F, one before sort keeps the gap and the earlier order. An outer scope failure keeps the actual captured child recovery for its own later repair. Preserve preflight, failure ownership and any independently committed work.

[Publication experiment](../test/array-pilot/repair.mjs) used the real `IdentityPublication` with the pilot's independent Edit decisions. At both 5,000 and 10,000 repeats, each of 64 variants across the two sizes used one deferred projection. There were N visits before delivery and one at delivery. Unflagged cases used one pending identity decision and status clearing used none. The old status-only kernel used three version creations by issuance and five through settlement, with one counted ordered subscription. Include the [status fixture](../test/fixtures/status-repair-work.mjs) and independent writer/capture lifetimes on the live paths. The experiment does not install a new kernel repair route.

#### Physical capture from a decided span

[`destinations`](../src/array/transfer.js) consumes the direction, cut, insertion width and output duties of the one description. [`capturePlan`](../src/array/edit.js) intersects the source extents and supplies disjoint input spans, their destination uses, input piece uses and the index projection. The [copier](../src/array-remap.js) can group adjacent reads while retaining the split destinations.

* Choose the dense path from the required facts only. Use `ArrayView.denseStorage` and `enumerableLanguageKeyCandidates` over the selected intervals. For each key take the owner version, then the backing producer or captured slot, then its descriptor if needed. Preserve own status, pending presence, source version and role where the method keeps them. Only methods asking for dense positions initialize holes as present undefined. Use `copyPlacement` or `transferPlacement` with private output buffers. End physical access when the last selected key has been captured. Preserve the same supported reflection failure and its context.
* In `sliceOutput` take the same span in the high-override compaction and private fallback. The first installs its versions on the compact backing with `CACHE_WRITE`. The second supplies them directly for private construction. The sharing case takes bounds and just the relevant owner overlays. Do not rebuild a remap or copy an excluded tail. For sparse concat, overlapping assignments and the length-write fallback in [`mutate-property.js`](../src/mutate-property.js), preserve the issuer, placement overrides and physical precedence when retiring the last remap readers.
* `[7,8].splice!(1,1,9)` gives [7,9] and [8] while retaining [7,8] on the old owner. Key 1 feeds only the batch. A held item leaves that selection intact. `splice!(K,0,9)` can use both keys for the receiver and none for the batch. The batch still owes effective start failure. With no supplied item and no gap or control effect, the empty batch is immediate and the length write remains. On `[P]` removing one supplies the captured P version to batch slot 0 now. The empty receiver needs no P, whereas a scalar pop still awaits P.
* At 128 cells `splice!(32,64,X)` takes the outside keys for the receiver and middle keys for the batch. `toSpliced` never takes the middle. Holding X makes no new key selectable. With only the count held the suffix from 32 can feed either result. With only the start held all destinations still depend on it. Capture each candidate still needed for success, selected recovery or physical access before a conflicting write. Release the final exclusions separately on each port.

[Per-key comparison](../test/array-pilot/physical.mjs) checked 51 observations using the [in-memory destination substitution](../test/array-pilot/descriptor.mjs) and existing kernel copier. The standalone plans used 128 descriptors for splice, 64 for toSpliced, 127 for `with(40,33)`, 128 for toReversed and 127 for `copyWithin!(1,0,127)`. No key was read twice in a capture. The two overlapping targets can share one captured placement. A ready and a held `at(0)` caused zero length reads on the throwing Proxy. At 1,000, 5,000 and 10,000 physical inputs a complete Range consumed N descriptors and no key lists or length reads after import. A second pure pass added no probes. These checks settle the mapping. Phase 6 verifies both `sliceOutput` paths, every method and full publication on real routes.

### What does a settled call cost?

Predict the following on separate fresh, admitted `[1,2,3]` owners with settled producers. Start at issuance, excluding input admission and later export. Assume plain numeric data, no aliases, default view and a single compact source extent. These predictions define the [matched healthy controls](#healthy-path-budget).

| | `a.push!(9)` | `a.slice(1,3)` |
| --- | --- | --- |
| Decide | One length read from the captured extent, one appended payload, fit at 4 | Two ready numeric controls, one cut and one forward span of length two |
| Access | Reuse the prefix as a unit. No old numeric descriptor for the edit itself. | A retained range can share storage. On the descriptor-copy path visit only keys 1 and 2, once each. |
| Publish | Set key 3, write length, publish one successor identity, return 4 | Install keys 0 and 1 or one matching shared span on a fresh owner, return `[2,3]` |
| Keep | Ordinary updated storage and shape | Output storage and shape, only the selected placements |
| Transient | Existing invocation, capture and publication work plus the length and insertion coordinates | Existing invocation and capture, two controls, the cut coordinates, a destination span and ordinary ready-result protection |

Use static roles and local numbers for decided projections. A ready rule can feed a span to the executor directly. Target **zero retained Edit or predecessor links** for these calls and no separate heap description per decided span when the callee can consume its arguments directly. Ordinary backing, ownership, overlays, actual materialization, capture and any required copy-on-write still cost work. Neither example needs pending registration, a gap set, failure-only view state, capacity-specific storage, type records for successes, a result Promise or a failure walk. Account for temporary objects too in the [healthy comparison](array-rewrite-plan-claude.md#healthy-path-checks).

Use a handle backed by the already maintained extent and selected view, with optional dependencies only where needed. Eliding the handle would require proving ordinary bounds are available without inspecting host length and distinguishing every case that still needs a projection. A held payload needs a pending placement, even with fixed extent. A different view, a gap or a rejection can change traversal at unchanged width. A short selection can inherit an unresolved producer. Keep the handle on these paths and on the pilot. Reconsider absence only for a demonstrable healthy saving without another set of read rules.

### Bounded assignment and deletion

Once authority and the Array are established, route [assignment](../src/mutate-property.js#L70) and [deletion](../src/mutate-property.js#L194) to the bounded Edit **before** [generic key suspension](../src/mutations.js#L394-L425). Capture the predecessor bounds, selector and any payload once. Acknowledge with `undefined`. A held final key needs neither a whole-Array gate nor a wait per candidate. It can still leave [moving occurrences](array-iteration-views.md#fixed-slots-and-moving-occurrences).

Keep normal ordering if the prefix, authority or whole receiver can still fail. `a.length`, `a["length"]` and `a[k]` with k equal to `"length"` have the same rules. No assignment resizes the Array or shadows a method. Use [`resize!`](#method-resize) to change the exact length. Preserve [callable `then` validation](../src/mutate-property.js#L23-L30) where ordinary properties can be created.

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
| `"push"` or `"length"` | `[7,"B","T"]` | A single `PropertyValidation` rejection. The method and indexed data survive. |
| Ordinary rejection E | `[7,E,"T"]` | The second failed position and a receiver rejection. Correcting both slots would still leave the rejection. |

At full width M all canonical bracket keys fit, while a [signed point](array-scatter-assignment.md#decide-the-write-once) can still miss. The [lowering table](../src/array/lower.js) also identifies the read-only names for deletion. A pending string key can still deliver one of them. Neither a validation rejection nor that possibility creates an access gate. Only a failure before revealing any name can mark all possible destinations. Preserve that key's cause even when it serves both roles.

On a fresh owner use `delete a[K]` and append T. Export of `a.slice(-1)` can release K. A late 0 leaves a hole. A late 2 misses without a write. Ordinary failure marks the old deletion candidates. If the key could name a read-only property, record its original cause once as a rejection too. A required skippable failure of either command vetoes and records a rejection alone. With two clean holes, D17 excludes an integer-only key. An unrestricted K can still deliver `"length"` or `"push"`. In that case `hasError` becomes true, `getErrors` includes `PropertyValidation` and T remains readable.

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
r.resize!(0)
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

#### The success graph

[Transfer](../src/array/transfer.js) checks each produced lower bound against M. Count holes, positioned markers, a stored terminal and inserted payloads. Gaps and unmaterialized reports cost zero slots. On proof add the producing operation’s `ArrayCapacityExceeded` and any independently owed [D9 contributions](array-recovery.md#collecting-member-errors), excluding a discarded payload's optional inspections. A full receiver plus a failed insertion anchor can stay at M, unlike a successful insertion. A failed delete count with a one-cell suffix can leave a one-cell marker **and** add an item. The excess then counts. For `a.resize!(M+1)` use the invalid-length rule. Open charges its one remaining allowance once. A view charges nothing. At M, removing a rejection can still write without materializing a group.

[Capacity](../src/array/capacity.js) consumes direct selected input references. Bind each once. A sole upstream reference without local risk travels unchanged. A fresh group holds an outstanding local-fit count for each unresolved producing count and sets of distinct direct inputs and dependents. A proven bound clears one local obligation. A join without local risk starts with that obligation discharged. The kernel retains outward uses separately. A watched outward use can supply an opaque signal key. Union moves the keys, and failure returns them to the caller after settling the whole affected region. The index alone associates keys with pending work. There is no pointer from the success graph to the data candidate. Conditional selection retains a branch's reference with its existing choice until selected or excluded. Only selected unconditional dependencies enter a group, so a later branch change does not require splitting a group. A failed producer closes further layout decisions. If several proofs suffice together, propagate the same selected representative through all aliases. Worklist propagation removes both ends of each edge on discharge or last use.

**[Fixed feedback](array-rewrite-plan-claude.md#52-nodes).** In `x = ["A"].concat(p)` supply the captured `x.slice(0,1)` as p. Shape and Range establish one A and hence two As without first asking for success. The selection forwards x’s ticket and a self-edge adds nothing. With a further part q, empty q permits closure and M − 1 positions prove overflow. Supplying `[x]` instead forms a data cycle. Requiring the entire x to resolve its own spread length is outside the resolver contract.

Only a late edge that could point back needs discovery. For g requiring s, alternate an edge from s through inputs and one from g through users, stopping each walk at the other endpoint. Finish the smaller cone. If it contains the other endpoint, walk the opposite relation restricted to that cone. Exactly those nodes are both on a path from s to g and reachable back over the new edge. Coalesce them, keeping the larger representative, rewiring incident edges of the smaller, dropping internal edges and merging direct duplicates. A moved endpoint's group at least doubles. Charge discovery to the two searches and incident-edge filtering, separately from those moves. This is a local reachability algorithm, with no claim of constant work for arbitrary overlapping cones. Close when both the local count and outside input set are empty. A remaining outside input can fail the entire group. With neither outward uses nor users release the group and its outside edges immediately.

#### Commitment points

| Use | Keep the success dependency until | At proof before commitment |
| --- | --- | --- |
| Read, comparison, scalar, guard or metadata | Value handed to its immediate recipient or independent fact established | Replace the affected branch with whole failure. Keep independent queries and previously delivered fields. A fresh dispatch tests the root first. |
| Copy, selected spread, removed Array, published span | Output fit and all selected producer successes, exclusion, independent replacement or last holder | Propagate even through zero cells or a collapsed span. A retained child instead changes at its placement. Drop candidate-only waits, causes, copies and leases. |
| Export, query, detached argument or receiver | Final answer, exclusion or handoff to a started action | Replace provisional data even during Error-only collection. Discard output shells. Finish other required collection. Test again at the ordered action turn. |
| Body, native call, mutation | Body launch, entry to external action, actual commit respectively | Stop new dependent work. Finish each started action once. Preserve independent effects already committed. An outstanding result can still fail. |
| Receiver, path, enclosing scope | Independent publication or end of dependence in **each** captured placement | Only the matching growth ticket grants authority to recover that baseline. Put status over that Array, retaining its view. Update maintained counters before waking readers. Enclose it with the later siblings committed on **that** branch. A completed independent reset drops the edge. |

A late proof is shared settlement. Execute the producer’s publication, D9 updates and counter deltas before any dependent continuation or next commit in that transition. A success removes obsolete repair inputs along with the dependency. Retirement detaches inactive destinations. Retained versions can still settle, and [re-entry](#owner-and-counter-changes) reads their current outcome. `receiver` and `current` model this selection separately from the outward ownership protocol. Live destinations must replace the binding at settlement. Polling on the next read alone would leave stale indexed answers and retain spent baselines.

[Small ordered replays](../test/array-pilot/capacity.mjs) and [capacity-work](../test/array-pilot/capacity-work.mjs) cover sparse M, Open, fixed feedback, reset, repair, 54 two-slot routes and 18 supplied comparator results. In `[0].concat(t,[9]).slice(2,3)` a two-cell t selected before proof supplies 2. Selecting an already failed t inserts one marker so the cut supplies 9. A retained child in `flat(0)` cannot fail the parent’s width. With K held, replacing 9 by an object leaves it collectible even with the slice live. The selected footer and recoverable baseline survive only while owed. At 5,000 and 10,000 forks the two-node cycle took two discovery edges, one merge, N + 1 removals on fit, failure or release. The long chain plus N short possibly returning branches took 25,000 and 50,000 discovery edges and N merges. Ten thousand bounded selections shared one local decision with zero searches. Keep these checks separate from pending native commits at [Gate A](array-engine-handoff.md).

#### Cost limit for late overflow

**User decision, 31 December 2026.** Keep full D12 through the kernel spike. Preserve the single native limit, recoverable whole-result failure in every mode, immediate progress while overflow is merely possible, and finality of prior deliveries and committed effects. Do not create a virtual tail, roll back or replay. The [incumbent freeze](array-engine-decisions.md#incumbent-freeze-candidate) has a separate compatibility policy.

Take `x = ["A"].concat(P)` and `y = x.slice(0,1)`. Reading y's first cell can return A while P is held. When P then supplies M cells, x and a **fresh** read of y must both fail under D12. The earlier A stands. This is the distinction that requires a dependency after all of y's positions are known.

Charge the local fit test and the cost of passing that dependency separately. [Group 7](array-engine-handoff.md#7--capacity) must identify where successful operations still pay for possible late failure. With every producer known to fit, keep the [healthy controls](#healthy-path-budget) free of capacity-only allocations and subscriptions. With one unresolved producer, share its decision across bounded selections. Count retained links and actual work on proof, delivery and release.

If integration requires special cases throughout ordinary reads, exports, mutations and iteration, or substantially slows successful calls, stop and bring the evidence to the user. First reconsider whether an already captured, locally fitting derived result like y could remain readable after x overflows. That would weaken transitive failure propagation. It is an alternative for review only. Continue to require the original D12 outcome until a separate decision changes the rule and its independent expectations.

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

The receiving and result helpers use [guarded composition](integration.md#public-surface) and one outward fatal boundary. Publish the producer’s proof in the [existing registry](../src/error-evidence.js#L146-L150) before exposing R. At issuance the receiver captures the underlying decision independently of the transient registry entry. Forward the chosen value or finish T before settling R. [Cleanup](../src/operation-result.js#L45-L77) removes the entry before direct reactions. The delivered graph Error or expression rejection still carries any unresolved decision.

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

#### Choosing the use at delivery

The [three uses](array-typed-thenables.md#one-error-three-uses) occupy three ordinary slots. Store E, T for `badE | int` and 1 from its defaulted form. Capture their uses before replacing the original. A computed key on a fresh `["A","B"]` respectively produces two E cells and a rejection, the original cells and a rejection, or `["A","X"]`. Repair clears only the rejections. The same E survives in the assigned cells, with ordinary disposition. All three commands acknowledge immediately. Collecting T gives E. Using that **report** as a control takes the first path. A validation error on a new, successful but invalid argument likewise has ordinary disposition. A typed failed selector can veto even a direct copy. A vetoed mutator publishes a D23 rejection, including on an empty receiver if the control matters. It adds no new gap, preserves the traversal members and gives the rejection terminal credit. That publication can commit on failure certainty and established permission while its direct Error and report still need other causes.

Carry overlapping use alternatives as selected references ([facts](../src/array/facts.js) and [agreement](#when-equal-answers-hide-different-versions)). For `Number(E)` versus `String(E)` with equal permission, a Boolean needle misses in either direction and a spread has one scalar slot. A String comparison needs selection. Replacing one candidate by an absent copy still gives one position but can change admission. Never multiply independent sets of domains and permissions. A common diagnostic can travel alone with a live selector only when its **representative** agrees. A common whole use can drop that selector. A fresh search applies its own domain and failure rules.

A pending Number length from `[].concat(P,["footer"])` likewise excludes String while its producer can overflow. A compatible search still needs P. Ordinary rejection gives length 2 and a marker. A committed mismatch stands through proof, while fresh access after overflow fails before establishing the Number signature. Expression extraction of a still-accessible Array gives `InvalidExpressionValue` before a String filter. After proof it gives the capacity leaf. The default can give its fallback in either case. Keep the dependency wherever a use still needs the producer ([typed progress](array-typed-thenables.md#capacity-and-typed-progress)).

**Transport experiment.** [Test-only substitutions](../test/array-pilot/typed-factory.mjs) exercise the private constructor, execution-local identity `proofScope`, receiving factory, combiner, exact observations and transient proof cleanup in an isolated load of the kernel. The production kernel on disk retains its incumbent contracts. [Transport](../test/array-pilot/transport.mjs) checks the following boundaries.

- `runManagedOperation` fulfills with graph T. A pending expression rejects with T. A ready `PoisonedValue` assimilates to the same rejection. Both paths register one outward pending result and clean it once, including direct reception of a foreign thenable settling synchronously where applicable. An immediate receiver captures the use before the Promise proof disappears. A later receiver gets the selected use from T. A different execution receives the attributed diagnostic without the decision.
- A direct reaction, immediate `await` and identity-preserving `Promise.resolve` on pending `fill!` all capture `[1,1]` before the queued write to `[2,1]`. The delegating-thenable fault loses that snapshot on the latter two paths. Keeping the native Promise is a correctness requirement. A derived Promise has no implicit proof. Its eventual T, thrown T, `[T]` and `[T,E]` still take the [outside-read rules](array-typed-thenables.md#pending-controls). A proven ordinary result such as `[0,1,badE].indexOf(P | int(9))` excludes veto at issue, so an outside read can release P.
- Sixteen orders over graph or expression delivery, L = 0 or 2, P successful or failed and either decision first preserve the diagnostic and selected use. The proof can say `certainPoison` while its use is pending. Both a retained field and T continue to refine after cleanup. Local attribution of missing leaves can reduce a compound to E without dropping the live choice. With 5,000 or 10,000 already attributed mixed-source leaves the constructor visits each once for the summary. N subsequent changes of use require zero further leaf, combiner or attribution visits. The raw singleton and multi-leaf lists stay frozen. Dropping a retained intermediate frees the last sampled spent result.
- The [Record](array-typed-thenables.md#record-re-entry-in-group-6) carries T, E and the failed splice result r with disposition still depending on L. Opposite field orders, root replacement, actual retirement and re-entry of the host input give one initial inspection, none on re-entry and one original subscription. On a new `["B"]` the first two controls repair to `["B"]` and `["B",E]` respectively. With r, L = 0 picks the former and L = 2 the latter. Plain E in all three fields gives ordinary behavior throughout. The field transport here is real. The controlled consumers are the pilot.

[Use costs](../test/array-pilot/typing-work.mjs) at 5,000 and 10,000 distinguish a plain success with no typing record, N independent Strings with no deferred comparison, one possible Number with one, and N unclassified inputs with N. A repeated Number span can owe N comparisons on one wake registration. An excluded run needs one visit and zero registrations. For N two-reader combinations, closing N readers leaves N wakes with one shared or N distinct decisions in either completion order. N vetoes cost N publications, with one shared leaf or N distinct leaves. Holding one old report pins just those required references. Releasing it after repair leaves no sampled causes. These are isolated projections and worklists. Recheck integrated subscriptions and wakeups in Phase 5.

**Host actions.** Passing T to `service!.save` takes [ordinary blocking failure](array-typed-thenables.md#host-methods), including after a selected Array index. Failure of the final Array key itself goes through Edit. A reached managed service, its selected enclosing Record and a registered external service use their own authority. Project to the diagnostic at the action boundary. Block the selected scope or ordered external metadata even with the result discarded. Preserve the earlier query, permit an unrelated sibling write, suppress a retry through the blocker and run exactly once after repair. A guaranteed 0 really calls the host. An observational call returns the Error without installing status. [Blocking](../test/array-pilot/blocking.mjs) exercises 30 real sequences, three alias controls and both preflight timings with the test factory. Invalid-path preflight leaves F installed. A valid repair-and-call can replace F by E without invoking the method.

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

#### Who performs a host action

Use [E8’s producer-owned actions](array-rewrite-plan-claude.md#514-experiments). A parked observer can ask for evidence but cannot call a getter, invoke a comparator or repeat an inspection. The kernel owns source context, ordering, `runExternalAction`, recovery and fatal-on-escape boundaries. A synchronous delivery can advance work now. Establish authority, the captured input and the action's in-progress state first. After a wait apply fatal, shared-settlement, owner, reservation and late-registration checks at their existing boundaries.

| Required action | Owner and kernel location | Single-use result, bound and release |
| --- | --- | --- |
| Classification, thenable lookup, admission, key list and initial descriptors including Proxy traps | Receiving command in [`receiveValue`, `prepareInput`](../src/input-preparations.js) and [thenable subscription](../src/thenable-subscription.js) | Use the original preparation's choices and versions, one inspection per required identity in that preparation. Pending delivery keeps its own publication obligations. No reclassification for a question, alias or re-entry. |
| Receiver lookup, inherited method or external getter, prototype and descriptor reflection | Path or invocation work in [language properties](../src/language-properties.js), [managed invocation](../src/managed-invocation.js) and [external operation](../src/external-operation.js) | Select the target and method at their ordered turn. Ignore graph accessors. Supply outcomes only from reached boundaries. Preserve the reservation and required failure scope until last access. |
| Lazy key list, descriptor or length of imported storage | Operation actually demanding the backing through `enumerableLanguageKeyCandidates`, `getLanguagePropertyDescriptor`, `readObservedPlacement`, [versions](../src/property-versions.js) and [physical capture](#physical-capture-from-a-decided-span) | Return the version, absence or contextual failure. Reuse it across the same capture. A one-slot reader need not obtain length. Stop on a certified hit or close. A subsequent independent operation can owe a new read. |
| Required control conversion, intrinsic join, separator or default sort key | Invocation and its existing [conversion work](../src/language-conversion.js), including `numericControl`, `toPrimitiveValue` and `joinLogicalArray` | Demand by position and conversion rule. Capture any nested obligations under that work. Keep a result across dependent questions. Release the argument once no further host read or required cause needs it. A Symbol can fail an otherwise numeric conversion. |
| Sort comparison and result inspection | Sort invocation at [`sortCapturedEntries`, `sortRecords`, `compareExported`](../src/array-methods.js), after necessary detached argument preparation | At least two sortable occurrences demand the chosen comparator. Run the stable procedure once at the ordered turn even when its direct result is unused. Validate each required return synchronously. Supply one ordered result or failure. Finish started work, then release the detached graph. |
| Search, text, managed argument or native export, Error inspection and traversal | Respective operation work in [search](../src/array-search.js), conversion, [managed capture](../src/managed-capture.js), [export](../src/export.js), [observations](../src/observations.js) and [iteration](../src/iterate.js) | Stop unnecessary probes on a hit or close. Keep required collection separate from discarded output. Inspect omitted fields only if demanded. Share a capture's actual host outcomes across all shadow readers. |

A ready Range requests its next physical batch from the current frontier. N distinct descriptors take O(N) probes and progress steps, plus an independently required key list and output. A parked range retains only unsettled intervals and bindings, so a read cannot restart the prefix. At 1,000, 5,000 and 10,000 keys the [Proxy experiment](../test/array-pilot/physical.mjs) checks the linear descriptor count separately from supplied projections. A decisive search hit closes before a later throwing slot. A required read of that slot owes one causal failure. The caller's obligation to sort, in contrast, survives abandoned readers and a later owner replacement. The pilot supplies the host outcome. The [two pairs and held comparator](array-engine-handoff.md#host-action-checks) decide the integration path in Phase 3. A missed necessary trigger would require a synchronous resume loop at that obligation and a repeat of the same checks.

### Module boundaries

The [guardrails](array-rewrite-plan-claude.md#511-guardrails) apply before wiring the first live route. The [source graph check](../test/fixtures/array-dependencies.mjs) records each role, rejects new cycles including paths through the kernel and checks storage and client access. Keep historical storage cycles on the incumbent edge list only. A new edge inside an existing component also fails. The [browser test](../test/browser-loading.test.js) loads nested modules.

| Landed direction under [`src/array/`](../src/array/) | Responsibility |
| --- | --- |
| `adapter → lower, describe, evaluate, readers` and `lower → describe` | Bind the opaque storage handle and construction roles. Interpret method strings in lowering. A reader has a question, an editor has a description. The pilot supports its selected routes only. An unsupported lowering throws before any fallback. |
| `evaluate → describe, transfer` and pure modules | Execute one projection with supplied facts. The actual binding and issued description live in `describe`. `transfer` uses the same description and pure cut, indexed, recovery, width, Flat and Sort rules. No imports from lowering or incremental evaluation. |
| `recovery → edit, layout, scatter` and `flat → cycles, layout, scatter` | Derive failed deletion compression and split sides at one cut. Supply the coordinate pieces to the structural projection. For expansion feed the same child extents to layout and gap mapping. Cycle arithmetic knows neither placements nor owners. |
| `traversal → observe, layout, scatter, ranks` and `observe, layout → scatter` | Expose the three policies from one version. Share the ordered count, certified jumps and evidence. Use free indexed ranks to cross out receipts for residual credit. |
| `scatter → container` and private container modules | Own fresh domains, support, local membership, ordered projection and physical compression. Use `gap-points`, `gap-runs` and `gap-blocks` privately. Reuse `rope` and `evidence` without reverse imports. Indexed projection knows nothing about Scatter. |
| `incremental → evaluate, describe, transfer, capacity, evidence, width-index` | [Resolve and collapse](#retaining-the-same-question) live links, recheck selected producers and index residual uses by the input supplied. An explicit wake comes from the test owner. The kernel must supply its real ordered counterpart. |
| `refine → width, scatter, coordinates` and `capacity → transfer` | Maintain scalar propagation and success dependencies. Shared thresholds, propagation of real tickets and adoption of the indexed provider remain due. |
| `width-index → refine, width, evaluate, transfer, capacity` and scalar facts | Connect eligible issued lengths to the shared blocks. Operand eligibility and projection rules belong to the pure evaluator. |

**Live integration direction.** `run` supplies the search client to controlled dispatch. Invocation owns conversion. Path, entry, conversion, search, iteration, observations and export call the adapter, which consumes the existing kernel services. Storage receives a handle and the ready executor receives decided projections. Neither storage nor the evaluator imports a client. A conversion returns facts through the already bound operation. Importing conversion from the adapter would introduce a cycle. Moving search under invocation would close `invocation → array-search → array-methods → invocation` during coexistence. The [graph rehearsal](../test/array-worlds/architecture.mjs) includes opposing edges.

Keep the one outward result boundary and ordinary passing of values. A producer can give a reader its outcome without either importing the other's implementation. All pilot instrumentation, foreign route selection, independent walkers and receipt recording stay under tests.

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

#### Error bounds

For a requested observer, extent and positive cap c, bound its number of obstructed positions, with the [separate nonpositional terms](array-rewrite-plan-claude.md#56-when-an-error-is-certain-one-counting-rule). Use the appropriate **effective** leaf for each obligation. An ancestor blocking this observer gives [c,c]. An unresolved access decision can raise hi to c. Fold a known obstructing run by its selected width. An undecided position contributes 0–1 unless all or none of its complete alternatives obstruct. Sum disjoint pieces, cap both sums and combine success and every applicable recovery by minimum lower and maximum upper. This is sound under shared selectors because the sum of minima never exceeds the minimum sum, and dually for maxima. A joint bound on one immediate edit can be stronger.

* For a restricted request push both boundaries back through the same cut or displacement. Lower counts use **unavoidable** selected occurrences. Upper counts cover every possible entrant, including a piece that can be empty. A miss or absent supplier is a real possibility. Never derive obstruction by vacuous universal comparison. Count overlapping copies by destination, never add two candidate counts for one destination to lo. Count selected residual gap presence once and a whole receiver rejection once, even when both form the same last report. Count the appended payload after repair as a cell. On a point neither version term applies.
* On status-preserving erasure, at most k old obstructions can disappear. Add `lo(insertions,c)` to `max(0,lo(old,c+k)−k)` and cap. The upper bound can use the old upper plus the new upper, clipped to the request. Keep the selected status in the recovery pieces when failure itself damages slots. `[child,child]` with one failing child has two positions. `[child,0]` has just one even with two causes. `[0,0].with(i,E)` obstructs by placement, rejection or recovery without a common failing slot.
* For fixed destinations use the [coupled source interval](../src/array/overwrite.js) at offset i. Include the untouched possibility. Bound the supplier by the intersection of the source with offsets allowed by the target and end or count. Check all covering spans once until the old run, moving source front or rear, or self-copy exclusion changes. A common obstruction proves `[A,E,F,Z].copyWithin!(1,0,P)` at 2. `[A,E,Z]` can lose E. A prefix of N Errors then B under `copyWithin!(0,P,N)` keeps position 0 obstructed. B cannot enter the source interval. The [bulk trial](../test/array-pilot/overwrite.mjs) includes repeated markers and N up to 10⁹.
* Also project each original interval forward. With fixed t < s, overwriting an old j ≥ s requires copying that origin earlier at `t+j−s`. Its old position survives or a copy does. In `[A,E,B].copyWithin!(0,1,P)` whole presence is true with no proved single position. Test the failure layout independently. Preservation of an obstruction does not guarantee survival of a healthy search payload on ordinary failure. Use erasure when survival of one origin cannot be shown.

The [L0 diagnostic](../test/array-pilot/overwrite.mjs) on `[E,A,F].copyWithin!(K,1,3)` has a positive minimum. K=0 can drop E and K=2 can drop F. None of the point, span, copy or erasure proofs proves the joint result. This is the existing [permitted wait](declined-optimizations.md). The 69,786 single-control comparisons and the owed answers supplied no new requirement for a breakpoint counter. Omit it. Record any further counting-only answer as a diagnostic with its witness. A **required** miss must change the transfer or go through the contract decision process.

See the [case-by-case proof index](#obligations-by-program) for the remaining witnesses, including their negative controls.

### Cursor and view selection

Keep the policy on the logical Array view. With an ordered p, `a = p | prefix` leaves p as `(ordered, v)` and creates a as `(prefix, v)`. Here v is one captured layout shared by two [distinct logical Arrays](array-iteration-views.md#capture-and-composition). If p already uses `prefix`, return the same logical Array. A later write isolates its owner by copy-on-write. No cell inspection, admission or per-variable flag is needed. New method Arrays inherit the receiver's view. A stored child keeps its own. Only traversal and its count consult the policy.

| Consumer | Demand and completion |
| --- | --- |
| `ordered` | Ask for indexed bindings and one possible terminal within this reader's grant. Keep their original logical ranks for effects, copies and exit. |
| `prefix` | Ask for successive positions up to the first loss. Bind one terminal Error for the omitted remainder. Capture the evidence range for collection on demand. With no loss include an owed terminal rejection. |
| `complete` | Ask for structural admission before any body or successful exhaustion. On certain refusal, release declared missing-output effects at their turns, even with cause pending. On admission use ordered scheduling. |
| `loopLength()` | Ask for the full count or refusal. No cursor, grant, body, payload wait or implicit repair. |

On the opening ordinary failure these give three ordered items, a single prefix terminal and Complete refusal. Only a traversal consumer experiences the refusal. A later overwrite of an indexed marker can admit on a new version. Binding a clean hole yields `undefined` with `loop.source.present` false. Pushing the bound value stores present `undefined`.

For a pull request these facts through `ask`. A binding can carry fields which refine later.

- **Indexed coverage.** Use `Range` for a [fixed output slot](array-iteration-views.md#fixed-slots-and-moving-occurrences), even if its occupant is pending. Use `Members` for a surviving moving occurrence. Test movement across the whole selection, including outside credit. When neither is available, repeat the fixed-slot test on the **unissued** lists after crossing out previous bindings and certified skips. Check original logical ranks against credit. Given `[A,B]` or `[B,C]` and two credits, first bind B. Then bind A or C in the sole remaining slot. A common length alone gives no pairing.
- **Terminal coverage.** For an admitted full traversal, ask `Shape` about [one terminal](array-scatter.md#terminal-delivery) at n. Issue it once every live outcome has a terminal inside `[first,end)`. A certified jump past n skips it in that outcome. Record delivery once on binding. Neither a widening grant nor a later diagnostic can reissue it. For X,X,compound(F,G) or X,X,compound(E,F), credit through rank 2 binds the same terminal with F certain, even though its exact diagnostic waits.
- **Independent fields.** A pull takes one eligible binding. Indexed deliveries and the terminal can pass one another. Request [logical and source metadata](array-iteration-views.md#captured-source-metadata) on the captured version. A report can have known rank and pending `errorPosition`. Keep issued fields and any outstanding pull through close, including a later grant that pull needs. Release the rest. The existing command buffers order effects. Exhaustion needs a proof of the source end and no remaining item.

The rank calculation can be simpler than a general insertion index when the caller asks for one field. Append T to the [opening insertion](#one-edit-several-answers). T has rank 3 on success and rank 2 on failure. It is the last indexed member either way. Only failure adds a terminal, so `loop.last` waits. Offer T in `[0,4)` and exclude it in `[0,3)`. A saved source index still waits after close. Insert two items instead and T may have logical rank 4. Now even the wider grant cannot guarantee it. The [E6 comparison](#rank-and-member-indexes) separates these interval proofs from the cost of projecting all earlier insertions.

#### Admission, credit and completion

Keep [the independent grants](array-iteration-views.md#scheduling-after-admission) and process entry, cursor and release in the current transition. A pull already enabled on this loop owns its eligibility and access checks. Before its first binding or normal exhaustion:

1. Check root and scope. An earlier selection can leave an accessible Array with a protected suffix. If there is a reached Array, Complete asks Shape for **this** version's structural facts. A certain interruption is enough to rule out all bodies and `else`. Supply the captured refusal to the declared targets in order, including missing-output authority, immediately on that proof. Keep the refusal's exact result pending on all and only the structural causes, through later replacement and closure. A filter, a count and a never-started loop release no targets. [Integration](integration.md#array-view-integration)
2. On admission use the ordered scheduler for indexed positions including holes and for the extra Error when owed. A fixed binding names a position in the captured selection. A moving binding names a surviving occurrence. Give each joined operand its own path before a crop can hide a preceding use. The pilot qualifies names on a shared span and derives them on access. Inside a span preserve the supplier, destination coordinate and ordinal among identical uses. A newly inserted argument has its own token. A repaired loss is an indexed payload. Compare front, rear, member and residual claims before reissuing. A known rank cannot be delivered twice even under a different name.
3. Use Shape to limit the band. Range can bind an established fixed slot before either its presence or occupant. Members maps each guaranteed survivor over both ends of that band. Test the original logical ranks including reports against credit. In the [remaining-slot example](array-iteration-views.md#fixed-slots-and-moving-occurrences) with five inputs or the two-offset alternative, four credits give C and D, then B or F in the second remaining slot. E might still fall outside credit. For deletion of one of A,B,C there is no fixed correspondence until one deletion is excluded. Prefix always takes successive established positions up to its terminal.
4. Advance the issued frontier on binding. A completed body grants pacing credit once. Finish the ordered effects, copy and exit tests at the **logical** command buffer turn. A later ready branch cannot defeat an earlier exit. Respond to widening for an already outstanding pull even after close. New pulls stop. Exhaustion needs both a closed source extent and no remaining binding. Keep independent fields and any selected diagnostic only for their consumers. The cursor's lease and watches end at last unissued access.

Each successful inspection returns the updated `hit.binding`. The accepting reader keeps that receipt for the next inspection. Other pull orders keep their own receipts. Narrow rank bounds and carry proved fields and a decided use without retaining the old layout or a diagnostic closure. **Locate first.** A receipt cannot create a missing occurrence. In `b = [1,2].concat(K)`, the two uses of 2 in `b.slice(1).concat(b)` remain distinct when K resolves to an empty Array. In `[,2]` after a held deletion, a sparse copy and an insertion of 9, the inserted 9 must still get a body even if both old slots end up holes. [Cursor refinement](../test/array-pilot/cursor-refinement.mjs)

[Two credits](../test/array-pilot/credit.mjs) on `[7,8].splice!(K,0,9)` deliver 7. One waits. On failure the sequence is 7,8,E. Only 8 remains to issue below 2. Grant [2,3) and issue E exactly once. Both a and its ordinary alias b lack index 2. Repairing b alone gives `[7,8,E]`. With H prepended and T appended before repair the indexed length is four. Ordered gives H,7,8,T,E, prefix H,E, Complete refuses. Reverse gives T,8,7,H,E, prefix T,E and the same refusal. A view change switches the traversal of the full capture. Each repair gives five indexed cells in that orientation and all three counts are then five. Earlier views retain the old answers.

On `a=["A"].slice(0,K)` keep a copy, delete index 0 on a and push B. The saved Complete reader is pending. The current reader admits, including on rejection. B has indexed and logical ranks in [0,1]. Two credits release B with both last flags and reverse offsets. One credit cannot pick B. Prefix needs the first established slot. A later rejection makes the hole precede B in effects, and the saved reader refuses. This is why the [rear field](../src/array/traversal.js) uses the captured suffix even without a total.

For the [held assignment and deletion controls](../test/array-pilot/movement.mjs) after a guaranteed insertion, the key can still replace either moving member. Do not consume rank 0 as fixed. A hit at 0 binds that destination as a hole or 1 and fixes the remaining correspondence. A miss at 2 preserves both movers. With two credits deliver both. A missed assignment also owes the final rejection. If the insertion settles first, issue the fixed slots with the final version still selecting their occupants. With an ordinary possibly failing insertion, a fixed corrected slot at 0 always has rank 0. A possible terminal affects its reverse rank and last flag.

#### Fields retained after a pull

Use the [metadata contract](array-iteration-views.md#captured-source-metadata) and [report cases](array-scatter.md#report-metadata). Each row applies per captured alternative, returning the field synchronously on agreement. Otherwise save just its locator, remaining scalar blockers and producer dependency until delivery. Access a field independently of the item's payload. Do not allocate per-index metadata ahead of a demand.

| Requested fact | Producer and computation | What can still block it |
| --- | --- | --- |
| `loop.length` | The view's Shape count including every synthetic item, identical to `loopLength()` | A width, prefix cutoff, possible terminal or structural refusal |
| `step.index`, `loop.index0` and `loop.index` | Logical rank r and r + 1. An indexed item uses i, a full terminal n and a prefix interruption its cut f. | Moving index, width or prefix cut |
| `loop.revindex0` and `revindex` | Logical suffix after the item and that suffix plus one. Use an established suffix directly or full count less r + 1. | Only unresolved suffix contributions. Terminal items have zero following. |
| `loop.first`, `loop.last` | Is the respective logical prefix or suffix empty? Prove false from even one necessary item. | A possible neighbour, including a later report or open append |
| `loop.structuralError` | True for the extra Error binding, including a rejection alone. False on every indexed slot, including a stored or repaired Error. | Binding role only. No payload inspection or wait for causes. |
| `loop.source.length` | Full indexed n even for prefix or a diagnostic | Actual remaining indexed widths, independent of loop totals |
| Source `index0`, `index`, `revindex0`, `revindex` | i, i + 1, indexed suffix, suffix + 1. For synthetic items all four are `undefined`. | One selected occurrence's offset at the requested end |
| Source `first`, `last` and `present` | Indexed neighbour thresholds and captured physical data presence under status, or `undefined` for synthetic items | A changing endpoint or effective presence. A clean hole is absent and a marker is present. |
| `loop.source.errorPosition` | The earliest surviving gap g, including holes before it. Only for an ordered report with structural evidence. All other bindings give `undefined`. | The earliest gap can move, or a sure rejection can still acquire a structural role. |

With X at 0 and E moving between gaps 0 and 1, X has both source endpoint flags and logical rank 0. Its logical last flag is false. One credit admits X, two admit X and E. E’s position waits independently of its rank 1. On the held zero-cell rejection the only logical rank is 0 and the structural field waits for 0 versus `undefined`. For `u.concat(K,["X"])`, E’s position is 0 while the terminal rank can still depend on K. Prepend the held optional cell and the position can wait for J. A full K can then settle that outstanding field with producer poison after close. Check D12 before every comparison and increment including flags and one-based indexes. The same proof cannot retract delivered fields.

Widening the [moving-prefix grant](array-scatter.md#terminal-delivery) from 2 to 3 to 4 admits the terminal only at 4 while both controls are held. Behind a held insertion giving X,A,F or A,X,F on success and A,compound(E,F) on failure, a fresh [2,3) must wait. A certified jump below 2 skips the terminal in the failure case. With [0,3) it binds immediately, with rank and diagnostic pending. The [frontier trial](../test/array-pilot/reports.mjs) retains the same binding through both settlement orders.

For a prefix interruption bind once at f. Capture the omitted **version range** at that decision, using remaining selector guards when necessary. Demanding the diagnostic makes the owning kernel member collector inspect that suffix under [effective visibility](array-recovery.md#collecting-member-errors), adding structural causes independently. No subtraction by leaf. A Boolean proof or an earlier exit has no reason to inspect an unused suffix. Discarding the last consumer drops its range and waits. A retained copy still owns the suffix evidence after the reader closes. A cursor copy stores ordinary values including the terminal. A handoff of the Array itself preserves all its original roles at every depth.

#### Rank and member indexes

The [rank comparison](../test/array-pilot/ranks.mjs) tested independent forward intervals first. They preserve the simple grants but on N single-width insertions projecting every requested ordinal forward takes N(N − 1)/2 visits. Keep the [shared free-slot calculation](../src/array/ranks.js) for stacked requests. Start with the final indexed slots. Walk insertions newest first. Reserving the latest legal free positions gives the earlier occurrences their earliest bounds, and reserving the earliest gives their latest. Relative order is preserved. Keep the bounds together through a shared suffix of fixed-width edits. Use a proved contiguous prefix to skip a run. Recompute affected bounds when a controlling interval narrows. The removal-aware width bound remains independently necessary for the held deletion followed by shift. An optional insertion still needs its failure projection and a proof of terminal presence and credit.

The [cursor](../src/array/traversal.js) also uses free slots for fixed alternatives. Cross out deliveries at their original positions in each alternative. Compare the remaining occurrence ranks, including possible occupants outside the grant. Credit and metadata still use the original ranks. Keep the grants and receipts as a shared chain. The free-slot maps are local to the checkpoint. [Residual grants](../test/array-pilot/credit.mjs) compare all offered choices after each pick and after accepting several bindings in one grant. For `ABCDEFG` and `DEFGHIJ`, deliver D through G, then A/H and B/I together. The next offer contains only C/J. Retain all siblings of the grant when following the exclusion history. The two alternatives `ABCDE` and `CDEFG` can offer two residual slots after C, D and E. A common count alone cannot pair the alternatives `BC`, `AC` and `AB`.

At 5,000 and 10,000 the intervals cost 12,497,500 and 49,995,000 visits. Shared suffix projections took 112,080 and 245,390 descents, 155,409 and 341,995 branch constructions. The latter advancing-credit trial included 30,623 steps and 10,623 waits. Zero of 250 sampled payloads survived on behalf of metadata. Keep E6 arithmetic for rank, offsets, eligibility and safe skips. Keep the policy on the reader. Phase 5 must verify sharing through real settlement and both independent readers.

Guaranteed membership needs only the shared edit mapping. With optional one-cell pieces around L,X, X lies at 1 or 2 from the front and at −1 or −2 from the end. It survives the front crop at 1. Swapping L and X removes that proof. The [two-end comparison](../test/array-pilot/members.mjs) checked 6,714 cases and reversals including the unwrapped right input. Changing the ranges around 5,000 and 10,000 members used 20 and 22 splits and no leaf visits. The requested comparisons themselves were 4,998 and 9,998. No second occurrence index earned its cost. Release selected ranges on exclusion and retirement. Re-entry can recreate optional summaries from their retained forward mapping without inspecting the host.

#### Defaults and caller migration

For `r={a:x,b:x}` with the same fresh host Array x, direct and later nested reception look up the same execution-local admitted identity, initially ordered. If b arrives through a held input, selecting prefix on a cannot change that default. Selecting prefix twice from x creates two different Arrays. Applying it to one already selected preserves that identity. A holder or indexed self-edge keeps the version and policy of the operand it actually captured. A literal, fresh native return or independent execution starts ordered. Binding a child, receiving a prepared reference, or assigning a whole view preserves its policy. Access, validation, poison and explicit authority checks still apply. See [D33 capture](array-iteration-views.md#capture-and-composition).

Change constructor declarations in [chain.js](../src/chain.js), export and capture in [index.js](../src/index.js), the entry holder in [enter.js](../src/enter.js), three captures in [observations.js](../src/observations.js) and the binding in [iterate.js](../src/iterate.js) together in Phase 6. Remove `_mode`, `CHAIN_MODE` and `bindingMode` while retaining the mutation tree, dynamic segment and binding context. The [caller list](../test/array-pilot/CALLERS.md) includes 724 explicit Chain argument sites, one ContextChain, five placement holders, 62 path capture calls and 15 separate embedded candidates. Also port the [mode, skip and marker readers](../test/array-cases/SITES.md#private-imports-and-field-readers), generated cases, public export checks and compiler-facing documentation. Preserve the legacy replay interface for its checkout.

## Coordinate arithmetic

Keep a signed request relative to its own end as long as possible. Normalize against the captured length in each applicable outcome. A shared internal selector denotes one choice wherever it occurs. Two argument positions supplied the same Promise need no such equality. Cancel common terms before bounding a difference. In `[A,B].toSpliced(1,K,X).at(-2)` a suffix of length `1 − D` cannot supply the second-last item. The guard `1 − D ≥ 2` excludes B even with the deletion D undecided.

For [coupled copy coordinates](array-method-specification.md#copywithins-coupled-coordinates), establish `i >= t` and `i - t < e - s` before computing `s + (i - t)`. The offset is then nonnegative and the source is below e. Clip before adding where possible. Preserve original anchors and exact coordinates through composition.

At the incumbent limit, take `n = Number.MAX_SAFE_INTEGER`, `s = n - 2`, `e = n`, `t = 3` and `i = 4`. The correct source is `n - 1`. Computing `(s + i) - t` rounds the intermediate sum and gives `n - 2`. The [rewrite capacity](data-limitations.md#array-capacity) is smaller. The same subtraction order works under both limits.

#### Normalization and dependencies

[Converted Number inputs](../src/array/coordinates.js) have already applied the method's truncation, default and validation. Retain omission, signed distances, unclipped count, provenance, flags and permission on the corresponding use. Preserve the Number the caller actually supplied, including rounding before the call. Normalize an ordinary boundary v to `clip(v < 0 ? n+v : v,0,n)`. A negative v falls **after** the tie exactly for −n ≤ v < 0. A nonnegative v falls after only for v > n. Thus −0 uses front zero, strict negative overrun precedes zero and positive infinity follows n. A signed **point** instead tests eligibility at the unclipped position. Never create an index from a miss.

For a count d use `i + min(max(0,d),n−i)`. The right side matches the original side unless d exceeds the remaining length. A through-end omission ends after n. Distinguish no splice arguments from a supplied start and a missing count. For an explicit end keep the original right side even when the indexed extent vanishes. Orient both sides on a reversal using `n−g` for gaps and `n−1−i` for cells. Keep early placement and structural projections independent until their own last uses. [Tie rules](array-scatter.md#cuts-select-cells-and-gaps-separately) · [failed count and supplied items](#exact-replacement-and-the-compression-threshold)

| Required reduction | Exact calculation on one immediate input |
| --- | --- |
| Width, direct and signed read, search, front or rear bound | Preserve the natural coordinate. Subtract consumed fixed widths before testing a part. Cancel repeated selectors in a guard, including a displacement repeated in source and destination. A raw Promise repeated in two argument positions need not have one shared conversion. |
| Slice, deletion, dense copy, insert, overwrite and positional writes | Normalize each original boundary once per shape case. Partition into untouched, replaced and removed intervals. Bound dependent offsets on the same branch. Test sparse presence and real writes separately. Test canonical eligibility against the issued width before later edits. |
| Directional resize, counted cuts, pop and shift | Use clamped addition for resize, a saturating **drop** for removal and uniform signed frontiers for counted forms. On possible emptiness include the empty branch. Width of growth uses remaining capacity before any native clipping. |
| Expansion, sorting, lookup through a captured alias | Share width terms per contribution, preserving multiplicity. Drop fixed exterior spans. A permutation has the old width under its own validity. A new owner of a captured version has no new position map. |
| D26, D30 and structural repair | First project the actual selected support, rejection duty and rank counts within the alternative. Use the returned scalar at the next cut. A fixed-size indexed summary never replaces the open structural restriction. |

One-edit guards compare the **difference** of the integer forms over each active min/max region. Cancel before bounding and keep mutually dependent sides together. Use monotonicity to project the extremal eligible endpoints, or split the constant number of single-edit regions. The cost depends on cuts and returned spans, never on d. Count clamps only when the branch can change over the current box. A strict overrun remains distinguishable from a tie at M. [Method requirements](array-method-specification.md) · [counted controls](array-method-additions.md) · [bounded writes](array-scatter-assignment.md)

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

**Decision.** Keep this exact reduction for blocks that can pay their drops. Keep the canonical fold as the specification on every other input. For blocks a then b the required incoming width is `max(needA,needB−lowDeltaA)`. Add the shifts and drops, take the maximum of the old peak and the shifted new peak in each bound. Test the inequalities on the input to the block. Reuse only proved formulas on the same supplier variables. When the nearest free ancestor changes, discard the affected proof or substitute into a domain-independent translation. On a failed guard descend to the children, never approximate a single Edit or carry a stale interval-mode decision into a newly exact domain. Cache only at the balanced block boundary. Narrowing a part replaces that leaf and logarithmically many ancestor summaries. Retain a separate structural decision where indexed cancellation lost it.

The [early comparison](../test/array-pilot/coordinates.mjs) used the [226 frozen cases](../test/array-cases/COORDINATES.md), including re-rooting, tighter bounds, signed controls, grouping and splice controls. Its bounded model used explicit rows to expose differences from the canonical transfer. 10,170 checks included 1,536 reuse proofs and 192 narrowing checks. Exactly 90 synthetic programs had the **existing** interval concession (810 observations). The signed-slice Boolean remains required. No new concession. Use the one-breakpoint floor on both providers. Counting emitted intervals or replaying only a final delivery would miss the timing difference.

For N=4K edits the second model used **fixed-size** aggregates. It compared every cold checkpoint and active warm request against a fresh ungrouped scan. Cold rechecks all three demands on the maintained tree. Warm removes answered demands. Identical tip demands share structural evaluation. Deliveries below count the corresponding result fan-out. Maxima across forward, reverse and seeded shuffle, 0/1/N readers, all empty or one middle W or missing part follow. These are model operations, not elapsed times or live kernel notifications.

| N | Ungrouped edits | Proofs cold / warm | Folds | Invalidated | Seeks cold / warm | Shared wakes / deliveries | Peak blocks / final |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 500 | 63,000 | 1,624 / 1,499 | 996 | 872 | 1,139 / 257 | 125 / 1,500 | 249 / 0 |
| 1,000 | 251,000 | 3,496 / 3,246 | 2,243 | 1,994 | 2,516 / 508 | 250 / 3,000 | 499 / 0 |
| 2,000 | 1,002,000 | 7,490 / 6,990 | 4,987 | 4,488 | 5,518 / 1,009 | 500 / 6,000 | 999 / 0 |

Each settlement discharged one pending part. Reject the Θ(NK) replay. The selected family costs O(K log K + delivered answers) with fewer than 2K block nodes. A paid-drop proof does not give a general bound on successive failed guards. In Phase 5 repeat through N=10,000, counting rechecks, splits, updates, deliveries and actual retained edges, including alternating guard misses and a new base. Failure to preserve the [canonical timing and work](array-rewrite-plan-claude.md#coordinate-composition-in-phase-2) requires another block proof or representation, never a waived answer.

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
| `add(set, n, ref, lo, hi)` | Introduce one contribution over a closed interval. Fresh producers supply `[0,n]` or `[g,g]`. A gap-only control failure uses `annotate` to attach a point only to an occupied gap. |
| `project(set, n, pieces)` | Apply the supplied spatial relation. A selection restricts and rebases. Exact resize restricts without shifting. A [failed slice start](array-scatter.md#failed-slice-selection) takes the union of rebased images per local use. Restrict by the good end before mapping and cap only for a count. A splice successor removes exactly the selected gaps before contraction. Reuse identity when locations and obligations agree. |
| `combine(parts)` | Combine actual expansions at their output offsets, including zero-width parts and mapped outer `flat` gaps overlapping child parts. Coalesce singleton seams. Retain independent layers on wider overlaps and share repeated expansions. |
| `summarize(set, first, last, exact)` | Existence or opaque evidence for a closed interval. An empty interval has no matches. A search constructs no Array. |
| `first(set)` | Find the earliest occupied gap in the current orientation. An empty set gives infinity internally. |

Scatter uses the whole selected version for the [terminal contribution](array-scatter.md#one-ordered-projection). A grant can skip a binding but never crops its evidence. A slice applies a new projection with its own earliest gap. Repair uses the same unplaced evidence on its baseline. Indexed lookup always uses the ordinary indexed layout.

On the [gap-only example](#what-a-definition-should-express) both cuts have an empty indexed layout. One has no gap container at all. See [storage and projection](#scatter-storage-and-projection) for lookup, sharing and its limits.

The [width and rank indexes](array-rewrite-plan-claude.md#57-work-l2-indexes-and-collapse), finite-depth cycle calculations and [shared Error evidence](array-recovery.md#error-references) have the same boundary. A caller may need a width bound or a reference to causes. It should never need a tree node, a list of fragments or the history of earlier joins.

### Shared Error evidence

Use one shared representation in `evidence.js` for [D9 and D10 obligations](array-recovery.md#error-references). A reference preserves the role, selected member range, confirmed causes and unresolved choices for its use. Indexed cells, structural reports and rejections can share contributions without equating their selections. The kernel performs final collection, attribution and deduplication.

Share overlapping ranges even where neither contains the other. For example, in the [failed counted copy](array-recovery.md#error-references) on 128 positions, each destination from 64 through 127 can keep its own occupant or select from the same first 64. Retain that interval once. Keep a traversal frontier for collection, flatten once per requested completed result and release each spent use. Process deep chains through synchronous worklists. A whole query or failing export can visit the shared evidence directly. Share count and skip proofs for structural regions even when individual causes differ. See [unions and release](array-rewrite-plan-claude.md#58-retention).

Use a persistent set of source references, preserving range inputs. `join(join(A,B),join(B,C))` owes B once in the same role. Reusing a covered subgroup should visit no leaves. Extending an independent group should share the untouched set, and cache eviction must change only cost. Keep selection and remaining choices outside the final diagnostic. A confirmed subset can grow while a choice is open. This permits [later streaming](streaming-compound-error-causes-plan.md#reports-in-prefix-and-ordered) while this rewrite still delivers completed diagnostics.

For [D5 agreement](array-recovery.md#failure-origins-and-reporting) distinguish original failures, the selected [diagnostic](#typed-handoff) and reporting equality. Let `x = e1 | int` and `y = [e1,e2].join(",") | int`, where e1 and e2 arose independently from one host Error. A selection of x or y has Number domain and veto permission now. Even if y displays as the singleton e1, the live origins still differ. Keep the selector for the duties that distinguish them. Repeating e1 itself introduces no second origin. An explicit `getErrors(y)` can return e1 itself. Filtering that leaf is a new use of e1 alone. This does not end the original selection on y.

A singleton diagnostic preserves the original leaf. For two equivalent leaves e and f the joins in opposite order can select different representatives. The diagnostic of a lookup must then follow the selection, even if a veto is already certain. A newly transformed Error can carry its own use without changing either representative. Large compound construction and [diagnostic capacity](array-method-specification.md#native-diagnostic-list-capacity) belong to the kernel. Neither proof of presence nor a repeated reference forces that construction.

#### Capturing a partial diagnostic

Use [immutable source sets](../src/array/evidence.js) keyed by execution-local origin ordinals, represented as compressed binary radix paths over exact nonnegative Number integers. Empty costs no node. A single leaf is its own group. Split on the highest differing bit, reuse identical subtrees, and join overlapping children once per covered path. Full intervals of **identities only** can coalesce after reporting. They cannot supply a diagnostic. A retained hypothesis still needs the original sources for selection, a selected diagnostic for transport and its own live use for disposition. Pending watches need only a DAG of references. Walk it iteratively with a per-attachment visited set. Trie membership on pending prefixes caused quadratic work on overlapping histories. No execution-wide registry is needed for either representation.

An evidence demand receives confirmed contributions, possible further inputs and blockers, with a restricted residual when membership can change. Add independent inputs by union. For a choice, intersect **confirmed** contributions, union the possibilities and retain the common selector and remaining predicates. Possible includes only supplied references. An unknown member can still introduce a new cause. Equal finite sets close the demand only when unresolved choices cannot add or change a representative. A Boolean proof can hold with an empty confirmed set. The [terminal checks](../test/array-pilot/reports.mjs) use the same binding after indexed collapse.

| Captured demand | Confirmed now | Unfinished projection and final result |
| --- | --- | --- |
| `[1,P,3].fill!("V",badE)` | E at all three positions | Only the middle selected baseline can add P's Errors. A whole query can share its watch. Neither neighbour keeps P. |
| Prefix on `["H"].concat(badE,[P])` | E for the terminal | Omitted visible P adds nothing, another E, or F. Bind before collection. Ordered marker and Complete refusal already have E alone. A retained copy owns this pending range after closure. |
| `b=[0].slice(0,K).concat(v)` then `b.growTo!(1)`, `b[0]="X"` and `x=u.concat(b)` | E and F for the terminal, whole query, prefix and refusal. | F moves from gap 0 to 1 without changing membership or count. Repair gives X,compound(E,F). Replacing 1 with Y gives X,Y. |
| `u.concat(["A"].slice(0,J),["B"].slice(0,K),v,["X"]).slice(-3,3)` | Four credits guarantee the terminal. F is certain. | Widths 00, 01 and 10 give {E,F}. Widths 11 give F. Rejected one-cell cuts have width one. Either zero confirms E immediately. |
| `[0].slice(0,K).concat(u,["A"],v,["B"]).slice(1,2)` then fill with X | The terminal is certain at 1. Neither cause is certain. | Width zero selects F and width one selects E. The same binding survives either refinement. |
| `u.concat(K,["T"])` | E survives at gap 0. T is last in the source. | An unclassified K can deliver another managed gap. Preserve E now and wait for K for the completed diagnostic. A typed numeric payload cannot add a gap. |
| `[0].slice(0,K).concat(u,["A"],v,["B"],w,["C"]).slice(1,3)`, fill with X, insert T at 1 | F survives in both selected pairs. | The possible pairs are E,F and F,G. There is no gap loss immediately before T. A whole report retains just the source window and K, independently of an earlier prefix that changes its rank. |

Here u, v and w are gap-only E, F and G. Keep the inclusive bounds of the possible source positions when a cut clips a sliding region. A second restriction can prove that every width retains a gap even when the first restriction left its position open. For example, start with `[0].slice(0,K).concat(u,["X"],v)`. Grow to two, fill with X, set length to two and take `slice(1)`. Width zero selects F. Width one selects E. The result always has one cell and one terminal. The first cell can run with a single credit. The second needs credit for rank one.

In the pilot an affine window takes bounds and a source range. An insertion through it can add a compressed image of the occupied positions. A whole diagnostic can discard that image after capture. Contraction keeps the two outside ties separate from the compressed interior. The [regressions](../test/array-pilot/reports.mjs) also cover repeated causes, refinements with an unrelated moving prefix, variable-width trims and the capacity limit.

A later settlement narrows supplier bounds against the **captured selection**. Discharge predicates as they become constant. No replay of earlier commands or conversion is permitted. The [two held selections](streaming-compound-error-causes-plan.md#reports-in-prefix-and-ordered) have the same possible children. Only the first has F confirmed. Keep the residual through cursor close and release of the former Array and unrelated tail. Release each controlling supplier at last use. The pilot checks references and final answers. Public child Arrays and early delivery of the Error itself belong to the later streaming phase.

For [overlapping ranges](../test/array-pilot/evidence.mjs) use the provider's subtree summaries and a weak containment relation on shared groups only where groups are repeatedly joined. With 64 windows of 65 candidate members the reusable summaries reduced leaf visits from 4,160 to 128, trie work from 8,752 to 1,712 and live nodes from 4,289 to 769. One whole collection read 129 distinct contributions. Requesting every answer read 64 × 66. On the interleaved 4,096-origin control, 100 warm rejoins fell from 1,433,500 trie visits to 100. A cold build still visited 8,191. Both configurations released the unique first cell while the second still held the overlap, then the shared and last-only evidence. Cache neither a rendered Error nor a receiver in the index. Retire a cached summary with its last selected input or owner. Cache loss changes cost only.

The 10,000-node chain used 10,000 reverse wakes and 74,608 live trie nodes. Whole query and export together read 20,000 leaves, once per collection. Ignoring a report flattens nothing. Explicitly requesting every distinct prefix produces **50,005,000** leaf entries. That cost belongs to those requested frozen lists. Each use keeps its own reporting boundary, with attribution and deduplication only after selecting which sources are owed. [Diagnostic law](array-recovery.md#failure-origins-and-reporting) · [D5 and release](../test/array-pilot/agreement.mjs)

## Scatter storage and projection

Indexed pieces describe where cells go. A structural occurrence can have **several surviving gaps**. Every selected gap can contribute a cause. The earliest gap determines ordered source metadata and, with indexed losses, the prefix cut. Ordered ranks depend only on indexed positions and terminal presence. This separates the [private spatial interface](#scatter-range-container) from indexed storage.

### Ownership of decisions

The common edit supplies the pre-edit cut, relative side, expansion offsets, deletion candidates and output duty. Scatter applies the [structural map](array-scatter.md#scatter-selection-and-movement) once per input occurrence and output. The container preserves the selected occurrences and evidence. Shape uses the resulting projection with indexed roles. Only the cursor advances delivery. The kernel alone publishes structural changes, including at width zero.

For example, start with `u = []`, call `u.resize!(badE)` and issue `u.splice!(badF,0,"X","Y")`. The cells X,Y have just one indexed destination each. Before or after the old gap gives its two images `{0,2}`. The direct failure owes F. E and F reach both images. `project` preserves the clean middle. The terminal at 2 has position 0. A new slice selecting only the middle is clean. With a failed **count** G as well, G attaches only to the image at 2. The [inverse calculation](array-engine-scatter-storage.md#one-gap-with-two-images) uses these same pieces.

### Counts and rank lookup

For a decided version let n be indexed width, U the surviving unplaced evidence and R the receiver rejections. Fold within each outcome before combining bounds. An indexed marker is one cell and never enters U.

| Demand | Rule |
| --- | --- |
| Ordered count | n plus one if U or R is present. No diagnostic walk. |
| Indexed rank i | Read the original position i. Its logical reverse distance is its indexed reverse distance plus the terminal bit. |
| Terminal at n | Combine U and R on demand. Use the earliest occupied gap in U as `errorPosition`, undefined for R alone. Rank, position, membership and exact diagnostic can settle independently. |
| Prefix | At the first indexed loss or occupied gap f, bind one terminal at f including omitted members and R. Without loss use the indexed sequence and any standalone R. |
| Complete | Refuse for indexed loss or U. Otherwise use ordered scheduling, including standalone R. |
| Repair | Clear R and own status at their respective scopes. If U and n < M, append a payload containing U alone and consume all its supports. At capacity retain them. |

At M = 2 take `x = u.concat(["X"],v)` with E and F on the two ends. One free slot stores both after X. Overwriting that slot discharges both. On a full two-cell baseline, the ordered count is three, repair retains both contributions and the first actual one-for-one copy would overflow. An earlier capture can still distinguish the two ends. With M − 1 cells and a further optional position, the repaired indexed length is M in either case. Its ordered count waits for M versus M + 1. The unplaced cause survives either as a payload or as structural evidence. See [capacity and identity](array-scatter.md#repair-and-capacity).

Use the [ordinary rope](../src/array/rope.js) for [stored data](../src/array/recovery.js). A structural append joins one new span to the original indexed root. Clipping, reversal, overwrite, publication and later repair use the same operations as for any other indexed payload. No ranked interleaving, per-report cutoff, or start-count index survives. Exact evidence can remain pending without keeping a consumed position map.

### Shifting and reversal

Take three empty Arrays u, v and w with one interruption each. Compare `u.concat([7],v,[7,7],w)` and `u.concat([7,7],v,[7],w)`. The supports are {0,1,3} and {0,2,3}. Each counts four in either direction and three after `shift!`. The shift maps g to `max(0,g−1)` and preserves every surviving cause. A selection of gap 1 after the shift distinguishes these arrangements. Reversal exchanges gap g and n−g. If performed after repair it moves the stored payload with the other cells.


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
| Both | Either | 3 | 3 | 2 |

With both inputs held, all three counts wait. A success of either start fixes the three answers. One ordinary failure leaves the other start relevant to each. Both settlement orders give the same deductions.

With both failures on the append path E covers `{0,1}` and F covers `{0,1,2}`. The sequence is 1,2,compound(E,F). Reversal gives 2,1,compound(E,F) and shift gives 1,compound(E,F). On the prepend path E first lies at 1 and 2. A later cut can distinguish the programs without affecting the whole counts.

### Counts across edits

For an ordinary one-item insertion into a nonempty Array with room, success increases the width by one and preserves terminal presence. Failure keeps the width and establishes a terminal. The ordered count increases by one exactly when the insertion succeeds or no terminal existed. Thus a first held insertion on a clean source gives n+1 in both outcomes. A second held insertion after it gives n+2 unless both fail. The same reasoning applies to a known prior rejection. On empty input the indexed insertion is fixed and [the side or transfer](array-scatter.md#splice-on-zero-indexed-cells) can still vary.

A prepend or append with a fixed amount changes only the width term of this count. Reversal leaves the total unchanged. Scalar shift and pop on positive width reduce it by one. A structural restriction instead tests actual surviving images. Consecutive and overlapping expansions use disjunction for presence. A selected operand contributes its structural evidence and indexed data while its own receiver rejection stays behind. The [bounded checks](array-engine-decisions.md#architecture-checks) use explicit lists as the independent comparison.


### Pending cuts and release

Start with gap-only u. In `z = u.concat(["A","B"])`, double z by self-concatenation twice. Its gaps are 0,2,4,6. Take `a = z.slice(0,K)`, repair a with room and append T. For K from 0 through 8 the front cut keeps K cells and includes evidence exactly when K is positive. Repaired widths before append are `0,2,3,4,5,6,7,8,9`. Keep presence and width correlated while K is held. Exact length and push count wait. An end-relative `Range` takes T immediately. Reversal puts T first. Even [ordinary end failure](array-scatter.md#failed-slice-selection) leaves T available behind the recovered eight positions and one repaired Error.

The structural position can remain variable after the width is fixed. Consider [descending insertions](array-rewrite-plan-claude.md#57-work-l2-indexes-and-collapse) at 3 and 1 after `[1,2,3,4].slice(0,K).concat(u)` has grown to four. A full fill can collapse all indexed data to six zeros. The leading gap still takes positions 0,2,3,5,6 for K = 0…4.

Keep the unresolved **scalar** part of each such projection on the shared dependency path. A front insertion contributes a guard comparing the previous gap to the captured cut, its tie side and its width. Fold ready offsets and constant images. Retain neither inserted payloads nor an old rope to compute those numbers. On settlement advance the affected path once in issue order, share the result across readers and release spent steps on the worklist. Branches with a reset or complete exclusion detach immediately. A single held input to N such steps and R readers of the same answer should cost O(N + R) to settle and release. A proof about an extreme can settle one request while an interior selection still needs the path. Excluding all gap evidence releases that use only. The selected version still forwards [any unresolved producer obligation](#late-capacity-proof), even on a clean empty cut.

### Candidate storage for Scatter

Use [gap runs](../src/array/gap-runs.js) with shared histories for broad supports, [indexed singleton runs](../src/array/gap-points.js) for point occurrences and [aligned blocks](../src/array/gap-blocks.js) for repeated independent expansions. These are parts of one [range container](../src/array/container.js). The [worked derivations](array-engine-scatter-storage.md#sharing-across-versions) explain how to check the representation against the interleaved token walk. No field, index or subscriber is allocated for a clean input solely to serve a possible gap.

#### Within one history

Each broad addition has a position in one [ledger](../src/array/container.js). The live interval of additions is `[base,end)`. Gap g stores a birth d and carries the suffix `[d,end)`. A fresh gap has birth end. A new full addition extends end to cover every current gap, including an earlier clean interior. If the last entry already covered every gap its evidence can be combined with the new reference. Retain the old ledger for an earlier capture.

- The union over a spatial interval is the suffix beginning at its minimum birth. A minimum below end proves presence. Descend toward the first such subtree for the earliest position. Reversal exchanges children with orientation. Restriction, affine shift, contraction and repeated images operate on runs. Project the retained domain before taking a minimum. A deletion can make the [inverse](array-engine-scatter-storage.md#inverse-gap-lookup) disjoint.
- A gap-only cause is relevant at an occupied point. Attach it once to the point rope. Every future image of that point includes an original witness. There is no operation that selects a contributing owner at a shared gap. Spatial projection therefore preserves the local use without recording a range of owners. The [grouping proof](array-engine-scatter-storage.md#grouping-contributions-safely) covers expansion, sorting, contraction, later additions and last-use release.
- Discard ledger entries before the surviving minimum. Drop clipped points and their evidence. A failed left bound turns the selected images into nested prefixes. Ordered suffix minima project the ledger. For independent points, order the right endpoints once, reuse repeated prefixes and share their evidence. Local points follow the same image.
- A whole structural repair either consumes the set while retaining its union in one payload or leaves the set untouched. It never needs a threshold separating stored and unstored contributors.

#### Independent children

Adjacent parts use their indexed offsets. Combine singleton evidence at coincident seams. A positive-width child expanded consecutively can share one block with its multiplicity. Whole interior copies need only one restricted summary. Separate a boundary copy where it meets a cut, including either neighbour sharing the seam. Coalesce identical adjacent blocks. Repeated zero-width expansion uses one point, without forming a numeric expansion count.

A common omission after an independent join can extend an existing covering history. Reusing the common contribution across the region preserves its scope on a later cut. Never compare births belonging to different histories. A one-cell fixed join with two singleton ends and a later broad omission must stay bounded in live size if the inputs repeat. For overlapping independent histories take the minimum selected coordinate, disjunction of presence and union of references under the same restriction. See [seams and local evidence](array-engine-scatter-storage.md#combining-independent-histories).

A moving predecessor can carry a whole set with several gaps. Retain its own width, possible front and rear offsets and the original compact support. Full coverage selects every cause without waiting for the offset. At either edge apply the directional cut. An optional endpoint retains its original cut and numeric bounds. Clip the surviving band to avoid testing the same tie twice. A later append or reversal moves that band. It cannot reinterpret the earlier test. A whole diagnostic can drop later translation dependencies while keeping a pending membership choice. If only selection remains and its possible causes are already confirmed, the diagnostic is complete. Keep the cut for position and repair. A pending contributor with undiscovered causes still needs its own resolution. Reversal reflects the support inside a moving piece and exchanges its offsets. The [terminal tests](../test/array-pilot/reports.mjs) exercise resolution after close, widening, a jump, captured suffixes and repeated selections in both orientations.

#### A shared offset through another cut

Suppose E, F and G occupy three consecutive gaps translated together by an offset in [0,2]. Select the suffix starting at 2, pop its last cell and keep the first cell with its leading gap. The leading gap is always occupied. Its cause can still be G, F or E. [The converse control](array-engine-handoff.md#later-acceptance) inserts a cell and replaces just that cell. All three causes survive even though their positions move.

[Scatter](../src/array/scatter.js) keeps the common offset on a dense window. Each surviving fragment knows its own source interval and orientation. For a window with source ranks 0…w, a source at rank r is present at offset t exactly when `0 ≤ first + r + t ≤ last`. Thus the fragment has at least one source for `−first − w ≤ t ≤ last − first`. Clip to the permitted offsets and reflect into the original orientation. If no single fragment suffices, the union of intervals for **that offset** can establish presence. Equal control names alone do not establish correlation. The fallback orders m fragments in O(m log m) work and O(m) space. Independent or sparse supports keep their individual bounds.

Until relative positions change, use ordinary translation. On insertion or contraction the rope can represent one token per source and one separator per indexed step. Repetition by doubling builds the initial alternating sequence in logarithmic work. Insert or remove separators while preserving every source. Consecutive tokens now occupy the same gap. Both directions use rank lookup. A fully captured diagnostic drops this positional mapping and retains only the original source restriction and offset dependency. The [small independent comparisons](../test/array-pilot/reports.mjs) test both distinct and identical leaves. The [large construction](../test/array-pilot/compact.mjs) exercises both ranks without enumerating the numeric width.

#### Patterned starts

For aligned length-preserving `flat` expansions reuse the input point ropes. For independent interior overlaps retain separate contributions to the [range container](../src/array/container.js). One credit, a refusal, a count and repair all avoid the cardinality of a union of marked positions. A later selection still needs the actual masks.

The [pattern checks](../test/array-pilot/patterns.mjs) exercise regular and irregular overlaps. At d = 30 the indexed width is 1,073,741,824. Both shared and independent irregular masks give one terminal at that rank with earliest gap 0, containing one or 90 distinct causes respectively. Check the [input construction](array-scatter.md#overlapping-starts) separately from the response.

The [span checks](../test/array-pilot/pattern-spans.mjs) reach 1,744,830,464 indexed cells at d = 26. The one appended position uses one new span and one branch. The diagnostic folds 26 selected ranges. Publishing the full repaired version visits two spans. A clipped selection retains two of 26 cause sources, then none when dropped. A kernel still pays for actual new parent keys and each requested physical value.


#### Work checks

The [instrumented trial](../test/array-pilot/structural-work.mjs) counts visits separately from run splits, evidence links and requested leaves. Rows cover settled structures with zero pending subscriptions or wakes. The [pending cut test](../test/array-pilot/cuts.mjs) measures those separately.

| N | Fixed visits | Fragment construction branches | Growing visits | Two histories, then N additions and counts | Alternating joins and edits |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 1,024 | 29,687 | 30,712 | 8,706 | 22,087 | 31,518 |
| 2,048 | 59,383 | 67,575 | 19,458 | 48,235 | 63,054 |
| 5,000 | 144,991 | 185,414 | 54,310 | 132,360 | 153,865 |
| 10,000 | 289,991 | 400,837 | 118,618 | 284,676 | 307,811 |

At 10,000 the growing traversal projection and an independent position request each used 14 visits. A lookup on the decided projection used none. At 2,048 the coincident outer and child case used 18,443 construction visits. For local causes, forcing the terminal read 4,096 distinct leaves with distinct F and 2,049 with shared F. Both used one point fold. A binding alone needed no point fold. A clip released half the local uses immediately and the rest when the earlier capture ended. In the repeated-block test the last selected gap released the remote cause while retaining the whole one.

The pilot measures individual histories, adjacent repeats, two mixed histories and the patterned projection separately. For many disjoint independent regions, use spatial partitions that skip untouched regions. For fragmented overlap, preserve covered subtrees per live input. The pilot charges the layers it visits. Phase 4 connects the full set of Flat projections. Phase 5 must count distinct regions and overlap checks, including under successive selections and earlier captures. Reject rescanning every independent layer per cursor item. [Later checks](array-engine-handoff.md)

## Obligations by program

This is the proof index for the [design-killer programs](array-rewrite-plan-claude.md#56-when-an-error-is-certain-one-counting-rule). Rows refer to the current §5.6 programs. Read each rule with **all** controls and opposing schedules in those rows. The linked [L0 families](../test/reference/array-worlds/README.md) give the independent definitions and discriminating checks. They are not claims of a live pass for each row. For executable IDs, checkpoints, delivery comparisons and work still due, use the [catalogue](../test/array-pilot/README.md#coverage-map). The same proofs apply across ordinary views, a delivered alias, a retained earlier version and after collapse. Check the order of [access and D12](#evaluation-order-in-use) first in each case.

### Indexed answers and selected loss

| §5.6 rows and L0 families | Transfer | Result and deciding fact |
| --- | --- | --- |
| [502–505](array-rewrite-plan-claude.md#L502-L505) · [fixed](../test/reference/array-worlds/checks/fixed.mjs), [protected](../test/reference/array-worlds/checks/protected.mjs) | [representing access](#representing-access) | A reversed head and an original rear invert to the same known Error. Both Boolean and exact answers can close. Zero cuts reach neither cells nor gaps. A failed ordinary index or length leaves the empty result accessible. A possible veto or whole failure holds it. |
| [506–507](array-rewrite-plan-claude.md#L506-L507) · [fixed](../test/reference/array-worlds/checks/fixed.mjs) | [one cut two outputs](#one-cut-two-outputs) | Deletion at 1 can only narrow four cells. Both far points miss, the far slice is empty and both searches exclude all positions. A full fill of at least one cell forces zero at both ends. Writing 7 at the front reopens only the rear choice between lengths one and more. |
| [508–509](array-rewrite-plan-claude.md#L508-L509) · [typing](../test/reference/array-worlds/checks/typing.mjs), [domains](../test/reference/array-worlds/checks/domains.mjs) | [typed handoff](#typed-handoff) | Two inserted uses agree on Number, E, permission and origins, so the moving read forwards them. Even a pending numeric search index is one present scalar on expansion and disjoint from a String. Neither comparison requires its value. |
| [510](array-rewrite-plan-claude.md#L510) · [sort](../test/reference/array-worlds/checks/sort.mjs) | [method sort](#method-sort) | A pending whole sort can block even a later prepended head. Its validity dominates the independent geometry. |
| [511–515](array-rewrite-plan-claude.md#L511-L515) · [counts](../test/reference/array-worlds/checks/counts.mjs) | [error bounds](#error-bounds) | Erase zero for pure insertion. For replacement subtract at most one old occurrence. A repeated child supplies two, either individual point can clear, and an inserted E or the miss rejection separately obstructs. Two causes inside the one removable child give no lower bound. |
| [516–517](array-rewrite-plan-claude.md#L516-L517) · [members](../test/reference/array-worlds/checks/members.mjs), [gaps](../test/reference/array-worlds/checks/gaps.mjs) | [positional methods](#positional-methods) | A failed first selector at output 0 can represent every source member even at count 1. Collect E,F,G. A trailing interruption can rebase to 0 and survive the next front cut. Its use adds U independently. |
| [518–521](array-rewrite-plan-claude.md#L518-L521) · [counts](../test/reference/array-worlds/checks/counts.mjs), [fixed](../test/reference/array-worlds/checks/fixed.mjs) | [error bounds](#error-bounds) | Erase at most one of E1,E2. For the coupled copy the point's candidates E and F both obstruct. Removing F allows a clean result. Across an Error prefix, the source cannot reach B. Use run edges, including for repeated markers. |
| [522–523](array-rewrite-plan-claude.md#L522-L523) · [leaves](../test/reference/array-worlds/checks/leaves.mjs) | [leaf fields and observer table](#leaf-fields-and-observer-table) | A selected absent placement under a flag stays absent in a sparse slice. A dense reverse supplies an underlying present slot. Both preserve the status. Hence flat(0) skips only the sparse one. |
| [524–527](array-rewrite-plan-claude.md#L524-L527) · [views](../test/reference/array-worlds/checks/views.mjs), [credit](../test/reference/array-worlds/checks/credit.mjs), [handoff](../test/reference/array-worlds/checks/handoff.mjs) | [the splice from issue to release](#the-splice-from-issue-to-release) | Grant both original occurrences with unrestricted credit. One success adds a cell, one failure a report. Count three now and obtain repaired length three with room. Whether repair writes, whether the inserted item is last and whether prefix truncates still depend on K. All ordinary copies retain their issued version. |
| [528–529](array-rewrite-plan-claude.md#L528-L529) · [protected](../test/reference/array-worlds/checks/protected.mjs), [membership](../test/reference/array-worlds/checks/membership.mjs) | [cursor and view selection](#cursor-and-view-selection) | The 8 lies at front 1–2 and rear distance 1–2. Start 1, its slice and rear −2 all include it. Start 2 and absolute index remain open. On concat or flat, cut 3 removes even the last possible gap and admits the appended body. Cut 2 can still retain a refusal. |
| [530](array-rewrite-plan-claude.md#L530) · [paths](../test/reference/array-worlds/checks/paths.mjs), [handoff](../test/reference/array-worlds/checks/handoff.mjs) | [child mutation and wider authority](#child-mutation-and-wider-authority) | A sibling read bypasses held child repair. Equality with old waits only for a possible actual write. An appended payload changes it, a healthy child or payload Error alone does not. Clearing existing status decides change immediately. |
| [531–533](array-rewrite-plan-claude.md#L531-L533) · [protected](../test/reference/array-worlds/checks/protected.mjs), [views](../test/reference/array-worlds/checks/views.mjs) | [cursor and view selection](#cursor-and-view-selection) | Indexed zeros bypass an earlier gap. Prefix binds its terminal before inspecting omitted P. Protected H and T stay outside the translated support [1,3]. One failed insertion adds one occurrence whether one or two supplied items are dropped. |
| [534–538](array-rewrite-plan-claude.md#L534-L538) · [protected](../test/reference/array-worlds/checks/protected.mjs) | [when equal answers hide different versions](#when-equal-answers-hide-different-versions) | Rear −1 and the mixed end 4 exclude all loss on the appended T. Use the reflected test at H. Search can prove a hit or miss before it can name T's front index. Front 2 can still include E. Inserting T at 3 can leave F last. This cut and a second failed insertion have their own footprints. The second tail excludes E1, can owe E2. |
| [539–542](array-rewrite-plan-claude.md#L539-L542) · [gaps](../test/reference/array-worlds/checks/gaps.mjs) | [exact replacement and the compression threshold](#exact-replacement-and-the-compression-threshold) | Before versus after at zero changes order or transfer, never X's index. Only a before-to-after deletion takes E. After append, rear −1 excludes E and −2 takes E. A point replacement keeps it. An actual replacement cut transferring gap 0 drops it. |
| [543–546](array-rewrite-plan-claude.md#L543-L546) · [gaps](../test/reference/array-worlds/checks/gaps.mjs), [expansion](../test/reference/array-worlds/checks/expansion.mjs), [sort](../test/reference/array-worlds/checks/sort.mjs) | [one cut two outputs](#one-cut-two-outputs) | Take gaps 1,2 into the batch and contract 3 to 1. Preserve the next tie. Actual sort spreads active support over all gaps, including both endpoints. Expansion translates E1 to 1–3 and E2 to 4–6 independently. A fixed prefix ending at its marker needs no unfinished next part. Ignore child traversal policy for expansion. |
| [547–550](array-rewrite-plan-claude.md#L547-L550) · [projection](../test/reference/array-worlds/checks/projection.mjs), [views](../test/reference/array-worlds/checks/views.mjs) | [two pending edits](#two-pending-edits) | Keep the moving gap through growth, both insertion shifts and fill. Six cells plus one terminal, prefix counts 1,3,4,6,7. A retained child, promoted gap and failed-depth marker all obstruct by different roles. The appended payload excludes unrelated omitted P. Two failed insertions share one terminal, yielding counts 4/4/3 for zero, one or two failures. Starting with unplaced loss gives 4/3 for one successful or failed insertion. |

### Groups, roles and delivery

| §5.6 rows and L0 families | Transfer | Result and deciding fact |
| --- | --- | --- |
| [554–555](array-rewrite-plan-claude.md#L554-L555) · [gaps](../test/reference/array-worlds/checks/gaps.mjs), [counts](../test/reference/array-worlds/checks/counts.mjs) | [counts and rank lookup](#counts-and-rank-lookup) | X between gaps E and F has length one, count two and one compound at rank 1 with position 0. Repair appends it. One replacement can clear both. Two separately repaired inputs can still supply two indexed Errors. |
| [556–559](array-rewrite-plan-claude.md#L556-L559) · [credit](../test/reference/array-worlds/checks/credit.mjs), [projection](../test/reference/array-worlds/checks/projection.mjs) | [capturing a partial diagnostic](#capturing-a-partial-diagnostic) | Bind X then the terminal in logical order. With E at 0 and F moving, both causes and repaired length 2 are certain. With one moving E, both ranks are known while its position waits. An exact resize can drop the terminal gap and reopens admission. |
| [560–562](array-rewrite-plan-claude.md#L560-L562) · [credit](../test/reference/array-worlds/checks/credit.mjs) | [cursor and view selection](#cursor-and-view-selection) | The terminal is at 2 or, with the optional leading p, at 3. Credit 2 or 3 cannot guarantee it. Credit 4 admits it with rank and diagnostic pending. A certified jump can skip it in just one outcome. |
| [563–564](array-rewrite-plan-claude.md#L563-L564) · [projection](../test/reference/array-worlds/checks/projection.mjs), [gaps](../test/reference/array-worlds/checks/gaps.mjs) | [scatter range container](#scatter-range-container) | Reflection exchanges endpoint evidence while F covering both endpoints keeps position 0 occupied. It can write even on one cell. Split support {0,2,3} has earliest gap 0 and no cause at 1. |
| [565–567](array-rewrite-plan-claude.md#L565-L567) · [handoff](../test/reference/array-worlds/checks/handoff.mjs), [membership](../test/reference/array-worlds/checks/membership.mjs) | [when equal answers hide different versions](#when-equal-answers-hide-different-versions) | A handoff keeps indexed 7,8 and the interruption. Repair stores E only on its owner. A preceding D and the original 7 cannot be removed by insertion. A miss past every cell and gap is false. A cut at 2 can keep a cell or only a gap. Count one now. Equal front endpoints select neither. |
| [568–569](array-rewrite-plan-claude.md#L568-L569) · [credit](../test/reference/array-worlds/checks/credit.mjs) | [cursor and view selection](#cursor-and-view-selection) | For one inserted item the total is 4 and X's rank is 3 or 2. Two supplied items permit ranks 4 and 2. Exclude X from the shorter grant until rejection. |
| [570–572](array-rewrite-plan-claude.md#L570-L572) · [members](../test/reference/array-worlds/checks/members.mjs) | [boolean and exact error queries](#boolean-and-exact-error-queries) | Old F survives both outcomes. Inserted F contributes only on success. On omission discard the supplied use, collect E and any independently surviving F. The unplaced failures share a terminal. A fill and scalar removals preserve it, zero reset drops it. |
| [573–575](array-rewrite-plan-claude.md#L573-L575) · [expansion](../test/reference/array-worlds/checks/expansion.mjs), [handoff](../test/reference/array-worlds/checks/handoff.mjs) | [consumer policies](#consumer-policies) | Required separator S precedes all element work on the repaired pair, but has no duty on a singleton. Direct conversion consumes E. Spread the local support in every operand form. Depth zero retains the child and its deep Error. Depth one promotes the gap before Z. |
| [576–578](array-rewrite-plan-claude.md#L576-L578) · [gaps](../test/reference/array-worlds/checks/gaps.mjs), [protected](../test/reference/array-worlds/checks/protected.mjs) | [one cut two outputs](#one-cut-two-outputs) | Subtract the selected gaps first. Count two stops before gap two, through-end takes it and explicit zero clears on reset. A tied count failure annotates the retained gap and fails the direct result. For failed search start F, both a certain miss and E are possible independently of the needle, so return F alone. |
| [579–582](array-rewrite-plan-claude.md#L579-L582) · [members](../test/reference/array-worlds/checks/members.mjs), [gaps](../test/reference/array-worlds/checks/gaps.mjs) | [exact replacement and the compression threshold](#exact-replacement-and-the-compression-threshold) | The established X and its eligible hit precede deletion settlement. A compressed marker occupies one slot. Refuse for the control before inspecting P. An old interior gap reaches both sides of the displaced marker. A protected front with M can admit at once. |
| [583–584](array-rewrite-plan-claude.md#L583-L584) · [protected](../test/reference/array-worlds/checks/protected.mjs), [projection](../test/reference/array-worlds/checks/projection.mjs) | [when equal answers hide different versions](#when-equal-answers-hide-different-versions) | Select the middle X by each orientation against the original side. The clean tie and E-bearing tie exchange on a rear insertion. A fresh F adds independently. A held insertion can fix the point but still change support, access to a body and repair. |
| [585–588](array-rewrite-plan-claude.md#L585-L588) · [expansion](../test/reference/array-worlds/checks/expansion.mjs) | [flat expansion and cycle counts](#flat-expansion-and-cycle-counts) | Depth is irrelevant to a gap-only source even for veto. An effective failed depth marks the affected skeleton and includes represented F only as a member. By contrast failed start with count 1 on two candidates damages both, loses X and adds a gap occurrence. Its search cannot claim X. |
| [589–592](array-rewrite-plan-claude.md#L589-L592) · [sort](../test/reference/array-worlds/checks/sort.mjs), [views](../test/reference/array-worlds/checks/views.mjs) | [where the rules differ](#where-the-rules-differ) | Whole sort failure hides prior E until baseline repair. Successful sort moves cells and spreads E. Child moves preserve the selected policy. Actual expansion keeps 9,10 protected. Prefix terminal combines E,W,F, refusal only E,W and the ordered cursor keeps the separate bindings. |
| [593–596](array-rewrite-plan-claude.md#L593-L596) · [views](../test/reference/array-worlds/checks/views.mjs), [assignment](../test/reference/array-worlds/checks/assignment.mjs) | [cursor and view selection](#cursor-and-view-selection) | A held resize can remove a marker. Fixed overwrites, eligible bounded keys, irrelevant end controls and the protected cuts here cannot introduce a structural loss. Admit the captured slot now. Payload or rejection still obstructs the appropriate deep query. The far write never creates slot 4. |
| [597–599](array-rewrite-plan-claude.md#L597-L599) · [fixed](../test/reference/array-worlds/checks/fixed.mjs), [leaves](../test/reference/array-worlds/checks/leaves.mjs) | [leaf fields and observer table](#leaf-fields-and-observer-table) | The two-cell crop keeps 9 last. The shorter crop selects 9, 1 or E. A hole and a filled undefined agree for a read, body and includes. Occupancy and sparse deletion wait. After bound failure the full fill replaces the marker with present undefined. |
| [600–602](array-rewrite-plan-claude.md#L600-L602) · [protected](../test/reference/array-worlds/checks/protected.mjs), [fixed](../test/reference/array-worlds/checks/fixed.mjs) | [one cut two outputs](#one-cut-two-outputs) | A fill ending two from the rear certainly reaches 0. Replacement at 2 cannot change it. The rear deletion leaves at least the footer untouched and a zero-count splice preserves it. With a failed start on positive width the omitted X already proves presence. The held count can add a cause. |

### Producer, identity and policy controls

| §5.6 rows and L0 families | Transfer | Result and deciding fact |
| --- | --- | --- |
| [603–605](array-rewrite-plan-claude.md#L603-L605) · [late](../test/reference/array-worlds/checks/late.mjs), [capacity](../test/reference/array-worlds/checks/capacity.mjs) | [late capacity proof](#late-capacity-proof) | Deliver a held producer's footer now. Apply actual overflow before fresh reads and propagate it to all dependent captures including the empty copy. Drop a now-inaccessible P from export of the slice. Continue P if also independently reachable. |
| [606–607](array-rewrite-plan-claude.md#L606-L607) · [late](../test/reference/array-worlds/checks/late.mjs), [producers](../test/reference/array-worlds/checks/producers.mjs) | [late capacity proof](#late-capacity-proof) | A possible overflow neither holds a sibling nor prevents a write. Keep committed work. On proof fail outstanding wider obligations. Prior shallow repair of a healthy receiver has no write and does not immunize against later failure. |
| [608–610](array-rewrite-plan-claude.md#L608-L610) · [producers](../test/reference/array-worlds/checks/producers.mjs), [late](../test/reference/array-worlds/checks/late.mjs) | [late capacity proof](#late-capacity-proof) | A committed comparator and scalar stand. Earlier expansion, retained child and delivered versus pending calls follow their captured dependencies. A second producer can already have independent proof from two fixed positions. It closes once. A possible append does not block the first cell at M. |
| [611–613](array-rewrite-plan-claude.md#L611-L613) · [history](../test/reference/array-worlds/checks/history.mjs), [work](../test/reference/array-worlds/checks/work.mjs) | [coordinate arithmetic](#coordinate-arithmetic) | Apply the canonical interval fold at each signed clamp. A moving read can lack agreement while every supplier obstructs. Bound composed maps, retain distinct structural anchors and represent doubled segments by shared children with multiplicity. |
| [614–618](array-rewrite-plan-claude.md#L614-L618) · [huge](../test/reference/array-worlds/checks/huge.mjs), [expansion](../test/reference/array-worlds/checks/expansion.mjs) | [flat expansion and cycle counts](#flat-expansion-and-cycle-counts) | Unlimited active ancestry, finite depth and COW of an earlier captured version have different stopping conditions. Use additive boundary counts. A single-edge native cycle survives, a branching one can overflow. The triangular witness crosses M at 92,681. At limit four the three-cell self-reference emits five. |
| [619–620](array-rewrite-plan-claude.md#L619-L620) · [fixed](../test/reference/array-worlds/checks/fixed.mjs), [comparison](../test/reference/array-worlds/checks/comparison.mjs) | [consumer policies](#consumer-policies) | The two possible suppliers both give 0. P lies outside the inverse interval in either orientation. Respect the first decisive F or X in scan order. An exact rear offset does not prove an absolute index. |
| [621–622](array-rewrite-plan-claude.md#L621-L622) · [methods](../test/reference/array-worlds/checks/methods.mjs), [sort](../test/reference/array-worlds/checks/sort.mjs) | [publishing a version](#publishing-a-version) | Ignore an irrelevant start but keep the length write and new identity. The no-write controls share the old identity. One sortable value ignores failed selection, places 1 before a hole, and densifies the copy. |
| [623–624](array-rewrite-plan-claude.md#L623-L624) · [assignment](../test/reference/array-worlds/checks/assignment.mjs), [views](../test/reference/array-worlds/checks/views.mjs) | [representing access](#representing-access) | Ordinary failure cannot erase the copy. The empty case has one rejection, the variable case can hit. Replacing a sole marker can allow admission. The point and exact evidence may wait but the disjoint zero cut is clear. |
| [625–629](array-rewrite-plan-claude.md#L625-L629) · [assignment](../test/reference/array-worlds/checks/assignment.mjs), [paths](../test/reference/array-worlds/checks/paths.mjs) | [bounded assignment and deletion](#bounded-assignment-and-deletion) | An empty Array ignores indexed deletion. Known non-index assignments reject, as do deletions of `length` or a method, even at full width. A failed resize marks the cell or creates a gap at zero. A rejected empty assignment gives one terminal use, admits Complete and cannot transfer as a gap. |
| [630–634](array-rewrite-plan-claude.md#L630-L634) · [assignment](../test/reference/array-worlds/checks/assignment.mjs) | [bounded assignment and deletion](#bounded-assignment-and-deletion) | At M every legal canonical key fits. At M−1 the final key can miss. Keep earlier captures and decisions over the original length. Later append or retry never retargets them. Repair clears receiver history, leaves actual Error cells and does not change later identity on repetition. |
| [635–637](array-rewrite-plan-claude.md#L635-L637) · [assignment](../test/reference/array-worlds/checks/assignment.mjs), [recovery](../test/reference/array-worlds/checks/recovery.mjs) | [method setat](#method-setat) | The reached receiver exposes A before conditional signed membership. The direct result still depends on the miss. Failed delete marks only possibly occupied slots and also rejects if the key could select a read-only name. At a clean end count failure cannot transfer a gap, so only the splice length write remains. |
| [638–641](array-rewrite-plan-claude.md#L638-L641) · [comparison](../test/reference/array-worlds/checks/comparison.mjs), [veto](../test/reference/array-worlds/checks/veto.mjs) | [typed handoff](#typed-handoff) | A compatible failed payload obstructs a miss. A real hit decides includes. A disjoint type excludes the comparison. A skipped copyWithin retains X, while successful end choices can move it. The skipped insertion still writes a rejection and contributes a terminal instead of the new slot. A vetoable slice or with must establish existence first. |
| [642–646](array-rewrite-plan-claude.md#L642-L646) · [assignment](../test/reference/array-worlds/checks/assignment.mjs), [paths](../test/reference/array-worlds/checks/paths.mjs) | [bounded assignment and deletion](#bounded-assignment-and-deletion) | A key cannot change width, damage a later independent append or force empty projection to wait. Missing assignment rejects, missing delete is inert. A uniform undefined fill agrees with absence. Only the flagged hole can make deletion relevant. Repair the reached receiver after broken-prefix rejection. |
| [647–648](array-rewrite-plan-claude.md#L647-L648) · [expansion](../test/reference/array-worlds/checks/expansion.mjs), [methods](../test/reference/array-worlds/checks/methods.mjs) | [where the rules differ](#where-the-rules-differ) | Failed depth uses the affected skeleton widths 2,2,1,2,1 with structural refusal. A width at most one skips separator preparation, even when an element itself fails. The two-element control demands the separator. |
| [649–650](array-rewrite-plan-claude.md#L649-L650) · [open](../test/reference/array-worlds/checks/open.mjs) | [where the rules differ](#where-the-rules-differ) | Reserve against the whole entry. A head and the miss at its shared bound can be fixed while count is open. Debit real appends and possible missing contributions at their issued positions. Neither a nested issuer nor a trim restores budget. |
| [651–654](array-rewrite-plan-claude.md#L651-L654) · [late](../test/reference/array-worlds/checks/late.mjs), [paths](../test/reference/array-worlds/checks/paths.mjs) | [late capacity proof](#late-capacity-proof) | Popping or shifting the sole optional cell clears the successor before settling the returned item. Publish a subsequent X and independent write before possible overflow. Fail the outstanding length on proof. Only an exact placement capture can repair its status to the pre-push baseline. |
| [655–658](array-rewrite-plan-claude.md#L655-L658) · [capacity](../test/reference/array-worlds/checks/capacity.mjs), [late](../test/reference/array-worlds/checks/late.mjs) | [evaluation order in use](#evaluation-order-in-use) | An empty push at M writes, the next growth fails. At limit one count 1 fits, count 0 fails, and compressed recovery owes capacity plus deletion failure. A failed start can instead omit X. At M store no groups. Indexed M and ordered M+1 can coexist. |
| [662–664](array-rewrite-plan-claude.md#L662-L664) · [projection](../test/reference/array-worlds/checks/projection.mjs), [capacity](../test/reference/array-worlds/checks/capacity.mjs) | [counts and rank lookup](#counts-and-rank-lookup) | Store one combined payload if there is any room. At the held seam the stored count is one with both causes known and no residual. With optional final B, repaired width two need not imply any write. |
| [665–666](array-rewrite-plan-claude.md#L665-L666) · [capacity](../test/reference/array-worlds/checks/capacity.mjs), [expansion](../test/reference/array-worlds/checks/expansion.mjs) | [late capacity proof](#late-capacity-proof) | The missing-part marker uses the last slot before 99, so 99 overflows. A gap consumes none. Compression of two cells saves a place for X. Compressing only one saves none. |
| [667–668](array-rewrite-plan-claude.md#L667-L668) · [expansion](../test/reference/array-worlds/checks/expansion.mjs), [assignment](../test/reference/array-worlds/checks/assignment.mjs) | [method with](#method-with) | At the depth boundary E is an ordinary payload. The next depth requires classification and a structural marker. On signed replacement 0 and −1 hit, a miss keeps old with rejection, effective failure marks and rejects. |
| [669–670](array-rewrite-plan-claude.md#L669-L670) · [sort](../test/reference/array-worlds/checks/sort.mjs) | [method sort](#method-sort) | Two definite sortable values require the action and whole access barrier. Restore the baseline on repair. One pending position needs no comparison. A missing-part marker consumed by required preparation blocks the sort, suppresses all bodies and survives baseline repair. |
| [671–674](array-rewrite-plan-claude.md#L671-L674) · [handoff](../test/reference/array-worlds/checks/handoff.mjs), [methods](../test/reference/array-worlds/checks/methods.mjs) | [typed handoff](#typed-handoff) | Every handoff retains indexed ends, policy and outstanding producer. A reverse changes its selected owner. Popping delivers the same child, independent of the parent. A failed mutator result can differ from the readable receiver. A missing bang fails immediately with method-specific advice and consumes neither comparator nor mutation. |

## Work and acceptance

### Component budgets

Use the [§5.12 responsibilities](array-rewrite-plan-claude.md#component-boundaries). Count physical lines including comments and blanks once. The inventory below measures the pilot. The allowance is for the replacement after integration and deletion, excluding tests, L0 and temporary coexistence work. A passing pilot does not clear a later scale or public comparison. Include the [standalone experiments](../test/array-pilot/README.md#standalone-experiments) in the inventory. Their measurements cover only their stated callers.

| Component | Pilot lines | Allowance | Work still to fit |
| --- | ---: | ---: | --- |
| Core | 3,806 | 3,000 | `describe`, `evaluate`, `transfer`, `coordinates`, `layout`, `facts`, `observe`, `evidence`, `traversal`, `capacity` and the first 64 lines of `incremental` through `live`. Extend the same transfers, release and collapse. |
| Indexes | 1,164 | 1,400 | `width`, `width-index`, `ranks`, `overwrite`, `refine` and the 151 lines from the demand index comment through `subscriptions` in `incremental`. Generalize shared thresholds, complementary selections, reader maintenance and incremental worklists. |
| Private Scatter container | 1,087 | 1,750 | `container`, `gap-runs`, `gap-points`, `gap-blocks` and `scatter` from `moving` onward. Extend guarded restrictions and seams, mixed compressed layers, release and counter hooks. |
| Rope | 424 | 500 | Includes restricted maps, repeated runs, occurrence coordinates and ordinary repaired spans. Connect the private physical span reader. |
| Lowering and shared recovery | 998 | 1,000 | `lower`, `edit`, `recovery` and the first 122 lines of `scatter`. Connect operand normalization and validate D17 and prescribed changes on the real paths. |
| Flat and cycle arithmetic | 699 | 900 | Complete retained-depth indexing, production cycle selection and traversal under E10. |
| Sort | 106 | 600 | Integrate selected preparation, stable ordering, validation and comparison control. |
| Adapter and ready executor | 42 | 1,600 | Issuance, capture, execution, evidence, publication and real storage handoff. |
| Clients | 178 | 900 | `readers` supplies scalar and text decisions. Connect public search, text, cursor, observation and export paths. Pure view projections above stay shared. |
| Kept storage | 0 new | ~950 | Keep views, ancestry and physical helpers. Retire old carriers after their last callers. |
| **Total** | **8,504** | **~12,600** | 10,850 + 1,750 against [13,728 incumbent lines](array-rewrite-plan-claude.md#migration-and-budgets). |

**Integration risk.** The pilot measured 5,451 lines at `f8c1309`, 4,826 with the single terminal at `172f457`, 6,638 at `92ff691`, 7,340 at `14bf1a0` and 7,882 at `844a61a`. The [longer history and reader review](array-engine-decisions.md#longer-histories-and-reader-work) adds 622 lines net, 244 in the core and 161 in the indexes. The core exceeds its 3,000-line target by 806 lines before kernel integration. Review the representation before committing to the next route. Keep the existing budget for comparison.

The extra core work includes retaining accepted bindings across refinement, tracking both bounds and capacity in the evaluator, preserving support through empty or partial cuts and keeping known suppliers through width changes. For example, `a = [1,2].toSpliced(-1,J,6)` followed by `a.pop!()` excludes every possible marker from J. Complete iteration can bind the first position immediately. Reuse the same projection for reads, admission and delivery in the kernel.

The unresolved risk is how much more core work the first public bindings will require. Count the remaining independent decisions and removed paths at each [handoff checkpoint](array-engine-handoff.md#scope-and-checkpoints). A continuing increase without deletion of duplicate rules triggers [review](array-engine-handoff.md#stop-rules). Count by responsibility even if a boundary moves. Keep the existing line and work limits.

The container maintains compressed supports and selects evidence. One terminal removes the count of distinct starts, grouped rank lookup and stored interleaving. Keep the [credit policy](#admission-credit-and-completion) outside. The additional rank index covers movable **indexed** occurrences only. Share the indexed rope for singleton gaps and for occupied positions in a selected window split by insertion. Independent gaps, overlapping support and partial removal require their own augmentation. No structural balancing or cursor allocation belongs on a clean indexed write.

**Acceptance.** Count independent decisions by fact and review the imports and actual callers. The pilot adds no method dispatch outside [lowering](../src/array/lower.js), no external private selection and no incumbent production change. Target one decision per fact, zero private-field reads outside the engine and zero external method dispatch sites. Retain the [incumbent count](../test/array-cases/SITES.md#method-dispatch-count-for-513) separately, 123 comparisons on 91 lines in nine modules and five switch labels, plus the separate missing-output push. The [review map](../test/array-pilot/README.md#coverage-map) identifies which progress, measurement and migration checks remain. Count touched kernel lines separately in Phase 3. Recount additions and deletions, duplicate decisions and coverage at each cutover.

### Healthy path budget

[Reproduction](../test/array-pilot/baseline.json) precedes pilot comparison. Use each method, form and size separately. For 4, 8 and 16 slots take the median of the three incumbent mode medians. Keep at most **1.25×** its time and **1.15×** its sampled allocation per execution ([budget calculation](../test/array-pilot/budgets.mjs)). The [paired measurements](../test/array-pilot/MEASUREMENTS.md#healthy-calls) report sample spread, repeat drift and standalone ratios by matched case. Substantial drift on the unchanged public control makes a standalone time a poor prediction of public performance. Hold the original limits fixed. Reproduce a noisy result in isolation against a paired control and account for both before drawing a cost conclusion. These short controls do not relax any [existing work or ready-copy bound](array-rewrite-plan-claude.md#57-work-l2-indexes-and-collapse).

[Healthy checks](../test/array-pilot/healthy.mjs) use 64 fresh cases per batch, three warmups, five elapsed batches and three separate allocation batches with V8 sampling at 8,192 bytes including collected objects. Timing the pure graph construction and decisions omits the kernel cost of actual admission, retention, protection, host work and publication. A held payload is the first slot. A held producer is an upstream slice end. [Actual D12 forwarding](#the-success-graph) is separate. The [sample record](../test/array-pilot/MEASUREMENTS.md) gives medians, growth, counters and per-case limits.

- An eight-slot source builds eight leaves and seven branches. A point needs one lookup, no shape traversal and no publication. A two-cell slice and dense reversal each need a projection and the requested point and length. Assignment of 9 at zero and append of 9 both write. The first preserves length, the second returns the new length. Count the extra path construction and temporary nodes even on success.
- The settled control requires zero gap sets, markers, failure-only visits, choices, typing or failure references, view or cursor allocations, capacity monitors and subscriptions. A read can encounter an independent held payload without holding width. A pending slice end can hold width even when a footer is fixed. Count unresolved choices and both the open and resolved checkpoint evaluations separately from settled controls. L1 has no subscriptions. Real held input and release counts belong to the focused work probes and L2.
- At integrated scale require the [same minimum observations](../test/array-cases/README.md) and D23 effects. Match policy, arguments, outputs and actual source probes on the same host. Keep [dense descriptor copying](#physical-capture-from-a-decided-span) instead of building a leaf per cell. Time the matched 100,000-slot control outside instrumentation. The isolated destination substitution retains existing physical guards and buffers. Full executor parity and the public thresholds remain due in Phases 5 and 6.

### Historical points and widths

**E1.** Retain a one-slot [Range](#node--question-matrix). On a fixed leaf use the bounded address and orientation directly. On a pending cut, test membership at the captured version and follow only its surviving intervals. A negative anchored request uses rear bounds. Success can make a later point answerable while a historical request still needs an older count. Register the unanswered point with the shared threshold run only until in or out is established. Keep a selected placement independently. Break updates at settled boundaries. Discard the reader's threshold, old offsets and reverse links as soon as they can no longer change its answer.

Use [width arithmetic](../src/array/width.js) for the following cases.

1. Preserve a cut's producer and rejoin complementary pieces to its one original width. Keep the start and end correlated. Adding an independent prefix maximum to a suffix maximum would allow twice the source length. A held delete followed by `shift!` needs `high`, the guaranteed `removed` and the clamping `base`. On `[A,B,C,D].splice!(1,P)` followed by shift, position 3 is absent now. A flat sum of possible widths would wait.
2. Use a clamped translation for deterministic growth or shrinkage. Compose by shifting the offset and projecting both clamps. When saturation gives a constant, drop the offset. In a contiguous run settling backwards, keep two stacks with their partial products in opposite orders. Prepend once, move at most once, release once. Project both input extremes. If an earlier prefix saturates, every later result from that prefix is fixed as well. Remove the fixed suffix, delivering it in issuance order within this transition. An unsaturated prefix still holds its own reader. Apply this run only to fixed transformations. Keep general pending choices in the binary-counter blocks.
3. Merge equal-rank blocks for independently pending widths. Within a block keep the cost of possible and guaranteed removal separate from growth. Divide slack among participating terms. Ignore a term proved smaller than its share, redistribute the remainder, and recalculate only when a threshold can be crossed. Share the answers of identical structural questions. A fixed reader need not listen to each later intermediate snapshot. Each moved question at least doubles the capacity of its run. Charge rebase, compaction, dispatch and release to these same records.
4. A single `push!` between pending concatenations, or a `pop!` before a contraction, used to force a new traversal per retained result. Use the [same pair of maps](#retaining-the-same-question) for mixed installed lengths. Keep the lower map as the upper map when they coincide. The standalone [width trials](../test/array-pilot/width.mjs) still compare additive and clamped projections and exercise the cost of the specialized runs. These experiments do not select a second semantics for an installed length.

[The 120/240/480 controls](../test/array-pilot/MEASUREMENTS.md#historical-one-slot-range) retain every push result with and without separate lengths and points. With one point per version, growing inputs took 664 / 1,495 / 3,336 tree descents, and adding a prepend plus tail trim took 688 / 1,601 / 3,666. At 5,000 those were 47,076 and 54,879. Upper bound `3H` simultaneous modeled scalar results, at most two requests per point and zero unanswered at release. Count structural joins, splits and closure separately. The growing index is bounded by O(H log H) with linear output and no history descent per point. [Deadlines](../test/fixtures/array-pending-history.mjs#L1102) include giving Z before the earlier C, the surviving A from either end and only the fifth length after four trailing deletions. The standalone experiment exercises the actual Range projection and the scalar proof queue. It does not run the live continuation or mutation stack.

**Public comparison.** The incumbent retained lookup check passed the batched forward, reverse and interleaved runs. Spacing reverse settlements on separate turns in the mixed prepend/trim case measured 5,949 / 12,669 / 26,109 peak readers, exceeding the [16H assertion](../test/fixtures/array-pending-history.mjs#L1158). Keep the bound. Track this as an incumbent failure and repeat on L2 and the integrated routes, including the no-length control, through actual release. The pilot's smaller count alone cannot discharge that obligation.

### Extracted structures

**E7.** Keep the rewritten rope, width-with-length arithmetic and threshold strategy. In [paired construction](../test/array-pilot/rope.mjs) with two restrictions and a rejoin, at 100,000 cells both builders use 100,023 joins, 100,022 branches and 40 restrictions. The new one uses 100,000 spans, one fewer. With 10³, 10⁶ or 10⁹ copies of one value each takes two joins, one branch and two restrictions. Four new spans replace five. One orientation bit preserves reverse sharing. Lookups and restrictions cost balanced descent plus the produced fragments. No mirror cache.

[Public width substitution](../test/array-pilot/width-kernel.mjs) keeps the kernel work and compares the extracted cut and slack arithmetic under the incumbent’s counting convention. Require equality of visits, notifications, dispatched updates, live peaks and release. [Standalone wiring](../test/array-pilot/width.mjs) separately pays for mapping, the settled-run stacks, answer checks and constructing and reading the final rope. Here are the reverse shrinking histories with all 2H scalar results and zero retained points.

| H | Incumbent issue / settle + export | Pure width issue / settle + export | Pure joins / cuts / spans / branches | Pure peak / notifications / dispatches |
| ---: | ---: | ---: | ---: | ---: |
| 120 | 36,320 / 26,888 | 481 / 2,371 | 362 / 364 / 243 / 243 | 239 / 239 / 40 |
| 240 | 72,800 / 55,834 | 961 / 4,765 | 722 / 724 / 483 / 483 | 479 / 479 / 80 |
| 480 | 145,760 / 115,775 | 1,921 / 9,565 | 1,442 / 1,444 / 963 / 963 | 959 / 959 / 160 |

Width visits count projections, combinations, shared rejoins, queued questions, probes, moves, release and export visits. Each issued pair has two assigned projections of one cut, one for the unmodified partition and one after deletion. The new notification count includes handing back scalar answers while the public harness counts only internal callbacks. Both have zero live questions at release. Use the [paired rope table](../test/array-pilot/MEASUREMENTS.md#rope-builder-and-rejoin) for timings and fitted growth at the same sizes as the work counts.

[Standalone widths](../test/array-pilot/MEASUREMENTS.md#shrinking-widths) have visit growth of 0.999 and 1.006 against 1.002 and 1.053. For time, keep two comparisons separate.

1. **Standalone E7.** Use the [incumbent numeric path](../test/array-pilot/width-kernel.mjs) with the same initial length, pushes, established prefix, selected suffix, rejoin, reverse deliveries and 2H answers. Both versions must give all the right lengths and finish at one. The incumbent runs `selectedExtent`, `projectedCount`, `sumExtent` and `captureWidth` with their continuations. The [pilot](../test/array-pilot/width.mjs) takes supplied controls, keeps the two scalar reads on one record per version and drops their keys when answered. It also builds the final rope. Check both medians and outlier-inclusive batch means in the [generated table](../test/array-pilot/MEASUREMENTS.md#shrinking-widths). Retain the arithmetic and one-slot Range. These are different delivery mechanisms. Do not extrapolate their ratio to an application.
2. **Additional public substitution.** Change the arithmetic only and require identical work. Compare elapsed ratios at each size as well as growth. Small differences in fitted time vary between runs. Keep the [repeat controls](array-engine-decisions.md#phase-2-verification-and-hold-point) and the existing limits. Repeat with the whole provider at integration.

### Other canonical workloads

The linked counters are focused measurements. Treat the asymptotic claims as rejection criteria on the corresponding L2 paths, including intermediate checkpoints. Repeat [all schedules and fan-outs](array-rewrite-plan-claude.md#prompt-5-l2-production-engine) with separate history, unavoidable input, maintained state, emitted output and delivery costs. A warm cache cannot decide which answer is required.

| Workload | Bound, deciding observation and release |
| --- | --- |
| [E3 and multiple pending parts](../test/array-pilot/histories.mjs) | Keep Concat within Edit. The four transfers in the [matrix](#node--question-matrix) need a classification and a multi-input mapping, no new question. `[].concat(p,[E]).toReversed().at(0)` uses the retained suffix immediately. For N independent widths, O(N) binary-counter merges and O(log N) blocks per prefix. At 10,000, at most 13 blocks, 9,995 joins, 123,456 updates, 64,613 attachments and wakes for all retained prefixes, 10,000 dispatches and 10,002 head releases including forks. A lookup leaves the shared suffix usable by both subsequent appends. All 199 sampled spent widths collect while another remains open. |
| [Open concat, crop and members](../test/array-pilot/members.mjs) | Link a settled end to the shared unsettled interior. On the mixed chain the earlier flattened term list took 3,690,240 visits at 1,920. The chosen grouping takes 9,598 pieces at 1,920 and 49,998 at 10,000. At the latter size the two ends need ten group visits. A whole membership scan can still owe linear work in distinct inputs. The 10,000-member reversal, prepend and crop takes 22 splits and no per-member update. The search can then owe 9,998 comparisons. Drop the excluded ranges without waiting for a selected needle. |
| [Self concat and boundary arithmetic](../test/array-pilot/histories.mjs) | Preserve child sharing. Repeated doubling in the test retains 33 branches to reach 2³¹ on one stored layout. Apply proof on the next oversized output. Distinguish zero-width overlaps after 53 doublings, [separate supports with a separator](#patterned-starts) and clipped endpoints. [Coordinates](#coordinate-arithmetic) use converted Numbers, including both anchors at M. At magnitudes 10³, 10⁶ and 10⁹, charge span visits and allocations independently of the magnitude. |
| [5,000-deep histories](../test/array-pilot/depth.mjs) | Iterate over issuance and evaluation, including reverse with `splice!(-1,K)`, front and rear removals and pending selector and payload pairs. At four checkpoints on each of 20 histories a fresh scan takes at most 3N transfers. A snapshot of the evaluated state takes none at that checkpoint. An older capture retains its independent result. L2 must restrict subsequent work to affected paths. N removals from N pending inputs consume balanced paths plus the N results. Of 100 sampled inputs only the one retained scalar survives either removal order, then none. |
| [Fill and copyWithin](../test/array-pilot/depth.mjs) | A pending alternative links the previous selection and its blocker once. Flattening those blockers anew for every edit made whole-query work grow quadratically on three cells. At 10,000 edits using shared blockers the two variants take 280,006 / 350,006 joins of evidence and blockers at issue and 360,003 / 559,962 on a whole query. The single query visits 279,963 / 469,917 attachment edges and collects 10,000 distinct inputs. With both controls and payloads held, the six point reads plus policy, membership and deep observations at 5,000 fill edits visit 439,971 edges and name 50,000 dependencies across separate requests. Equal values can discharge a position before its selector, so those requests need the payload dependencies too. Count once per requested set. The collapsed answers name the same inputs. Overwriting releases the sample. For [N Errors then B](../test/array-pilot/overwrite.mjs), three sweeps, four spans and thirteen visits at each of 10³, 10⁶ and 10⁹. The extra counting-only diagnostic supplies no required answer. |
| [Signed slices](#reusing-work-after-a-bound-changes) | Keep bounded maps, never a list of breakpoints for `slice(-16,16).slice(-6,6).slice(-2,2).slice(0,1)`. Count every validation and recomposition separately from a shared signal and a reader’s last answer. Preserve the [independent unresolved cut](#pending-cuts-and-release) even when indexed contents collapse. |
| [D26, terminal reporting and repair](#work-checks) | Bound by the touched runs, actual set combinations and requested leaves. Cover alternating failures, healthy insertions, reverse, extraction, contiguous, overlapping and local membership on both sides of a cut. [Growth with credit](#rank-and-member-indexes) differs from [terminal lookup](#counts-and-rank-lookup). Do not count permission to inspect a report as a request to enumerate it. |
| [D30](../test/array-pilot/writes.mjs) | At 10,000 held keys on small data, issuance keeps 10,000 distinct live selectors and allocates no indexed spans. The subsequent reads allocate twelve. A failed key history keeps one live span and the required causes. Repeated misses allocate no indexed spans. Superseding writes leave one live span and no selectors. In the two-capture release check 20 sampled keys become 10 then zero, with no retained discarded payload. Never allocate a restoration cell per target. |
| [D31](../test/array-pilot/directional.mjs) | At 10,000, one fold per composed resize, 19,999 threshold tests and 10,000 wakes for the waiting projections. Ordinary and counted failed selections share suffixes. Width-two counted copies use 20,005 spans and no visits to the stored cells at issue. Drop clipped images at last use. Keep the far rear sparse and protect pending prior occupants only for surviving versions. |
| [D32](#choosing-the-use-at-delivery) and [D5](#when-equal-answers-hide-different-versions) | Count disjointness, conversion and use agreement separately from Error enumeration. Compare repeated, independently constructed, permission, domain, origin, hole and signed-zero controls. Retaining one of 10,000 intermediate singleton reports does not retain a chain of choices. |
| [Views and compressed runs](../test/array-pilot/views.mjs) | At 10,000 selections, retained or discarded and with or without possible loss, one changed-view handle each, zero traversals, spans or projections. Reads of the protected tail traverse 30 links each on a 2³⁰ layout and 31 with a pending contribution. 10,000 push/pop pairs create 20,000 spans. A prefix pull on a late loss takes 60 descents. A billion-cell run can offer one body or terminal or refuse with zero expanded leaves. A full ordered loop owes every item. Keep only the independently retained bindings. Count [parent and COW work](#owner-and-counter-changes) on the kernel side. |
| [Shared evidence](#shared-error-evidence) | In a 10,000-node reverse settlement use 10,000 wakes. Whole collection and failing export together read 20,000 leaves. A body ignoring the diagnostic requests no list. The 10,000 individual lists themselves require 50,005,000 leaf entries. Account separately for the two- and three-way rolling unions, overlapping 65-cell windows, first-group causes and discarded choices. |
| [Ready and held storage](#physical-capture-from-a-decided-span) | Match the 128-cell per-key ceilings and all three physical copying workloads. Preserve borrowed prefix, captured exact length and sparse enumeration thresholds until their [independent controls](array-engine-handoff.md#removal-and-coverage) pass. [Finite cycles](#flat-expansion-and-cycle-counts) use logarithmic depth work apart from demanded cells. E10 decides implementation after Gate A. |

### Contract costs

These are the cases where an ordinary fixed interval, a delivered value or a lower and upper count cannot do the whole job. Apply [§10.5](array-rewrite-plan-claude.md#10-decisions-for-you), [§5.16](array-rewrite-plan-claude.md#516-early-answers-and-implementation-cost) and the [existing concessions](declined-optimizations.md). Retain the listed semantics. No new permitted wait or loss of progress is part of this design. The [line inventory](#component-budgets) counts shared code once. Measurements below price marginal work and retained inputs. A contrast is a rejected alternative unless marked for a later comparison.

| Obligation and smallest distinguishing case | Cost beyond a simple interval or final value | Decision and consequence of simplifying |
| --- | --- | --- |
| §10.5.1. A pending receiver with a certain Error at the selected position versus its healthy neighbour | One bound question on the existing result registry. Preserve path narrowing, optional relevance and the later-evidence latch. No second registry or per-slot Promise. | [Keep early Boolean answers](#replacing-evidence-sites). Waiting for delivery can block the very reader that would release the remaining input. Treating whole evidence as local would poison the neighbour. |
| §10.5.2. `[E,F].with(K,0)` versus `[E,1]` | Cap obstruction counts at the possible erasure plus one. Reuse known summary and clipping for `with`, fill, splice, toSpliced, pop and shift. One test per affected span. | [Keep the bound](#error-bounds). A named-survivor-only rule misses the first proof. Counting control breakpoints to force `copyWithin!(K,1,3)` on `[E,A,F]` remains diagnostic only. |
| §10.5.3. A one-cell suffix from a possible oversized concat | No local monitor for the suffix. One shared upstream success obligation and explicit ownership for the live branch. A possible back edge pays [local discovery](#the-success-graph). No capacity-only traversal of healthy data. | Keep D12. Dropping the obligation would publish provisional copies after proof. Requiring final fit before answering T would block the fixed-selection feedback. No virtual tail. |
| §10.5.4. `[A,B].splice!(K,0,X)` at credits 1 and 2, and a footer after two inserted items | Simple intervals suffice for a single grant. Repeated projections take 49,995,000 visits at 10,000. Keep the [shared free-slot arithmetic](#rank-and-member-indexes), using 245,390 descents, only where needed. | Deliver A at two, hold at one. A length barrier can prevent K ever arriving. Use range mapping without a second index for unrestricted membership. |
| §10.5.5. D1–4, D8, D13–16, D21–22 and D27–28. An empty Array with E, its full handoff and a prefix selection | One captured policy and the existing handle per changed selection. No new owner on a same-policy filter. No traversal or subscription just to move an alias. Only a traversal requests first loss, logical counts and independent terminal evidence. | [Keep the three policies](#cursor-and-view-selection). Replacing first-loss projection by mode-specific data recovery loses a readable tail and requires a second layout. Waiting for all payloads would delay refusal targets. |
| D3 and D23. Repeated repair of one pending child, an equal-value fill and a self-copy | One retained baseline per affected placement, one conditional publication if the write is unknown. At 10,000 repairs one deferred selection. Clearing status or a rejection already proves a write. | [Keep the write projection](#one-publication-for-a-repair). Value comparison would lose a real identity change. Issuing a fresh command history per repair would keep spent decisions. |
| D5, D9 and D10. Two independently failed uses of the same host Error and two partially overlapping slices | Compare origin identities before reporting equality. Use an origin set and a diagnostic representative for live hypotheses, shared blocker references and an optional weak summary on rejoin. At 10,000 singleton steps the [rolling control](../test/array-pilot/agreement.mjs) holds 11 proof nodes and no sampled spent inputs. | [Keep selection separate from rendering](#shared-error-evidence). Deducing use from the displayed singleton chooses the wrong branch. Flattening each intermediate union charges caller-sized lists before any request. |
| D6–7, D11, D24. `[1,P].sort!(42)`, `[1].sort!(42)` and a missing bang | One lower/upper count of sortable occurrences. Keep the captured baseline, conditional direct validity and authority only where needed. Reuse the stable ordering routine and one supplied host outcome. | [Keep comparator demand](#method-definitions). Eager validation fails the singleton. Deleting the unused-result action loses the required call. Generic regional recovery would expose a failed sort. No mutation without authority. |
| D17–20 and D25. `fill!(v,pendingObj,0)`, `[P,"A"].includes("A")` and a computed `"length"` key | Primitive proofs before object conversion, one required input per use, early close, one name check regardless of spelling. Charge mandatory conversions even on a failed sibling. | Keep [relevance per duty](#how-decisions-depend-on-each-other), D18 obstruction and D19's existing coarse miss rule. One argument barrier adds avoidable waits. Reserving `length` for reading removes the need to transport a last-key flag. |
| D29–30. Held assignment or delete then push, or a miss on an empty source | Use one pre-edit width and key decision. The rejection is optional receiver evidence, not an index. A billion possible destinations can share a failed-use span. No tentative growth or saved repair occupants. | [Keep bounded assignment](#bounded-assignment-and-deletion). A whole-Array gate strands the tail. Reinterpreting the key after append can destroy the new value. A status would hide accessible cells. |
| D31. `trimTo!` at n with a trailing gap, `lengthAtLeast(1)` on a variable count | Keep the directional projection and the original converted control until clipping and gap order are fixed. Use existing threshold runs. Counted cuts saturate in the remaining room. | [Keep positional forms](#positional-methods). An exact resize can remove the terminal gap. Requiring exact length misses the threshold. |
| D32. One diagnostic, two domains and two permissions | Store only the selected failed use on T, share its flat list, and forward pending proofs on the original R. Charge conversion by position. One shared deferred decision only where an unresolved comparison, validity or reuse needs it. | [Keep native transport](#typed-handoff). Wrapping R loses immediate reception. A diagnostic-level flag both changes ordinary controls and loses mixed-failure behavior. A permission barrier strands early mismatch. |
| §10.5.6. `A=[A,B]` and `B=[B,1]` at depth 92,681 | [Symbolic substitution](#flat-expansion-and-cycle-counts) costs powers of the finite graph times log depth, separately from delivered positions. No depth-long intermediate word or shallow sentinel. | Keep finite depth. Using the infinite-depth back edge at all positive depths changes `flat(1)`. E10 compares two position schemes before one is retained. |
| §10.5.7. A pending signed slice chain that changes the effective source | Fixed canonical break limit and certified block summaries for reuse, with an exact scalar path when required. A warm hit validates the incoming bounds. | [Keep the canonical timing rule](#reusing-work-after-a-bound-changes). Unchecked regrouping can introduce a delay. A general breakpoint list costs history-sized maps. No new concession in the survey. |

#### D26 compared with indexed Shape

On a clean operation use the ordinary cut, indexed width and member summaries. Only a selected gap needs the private [Scatter container](#scatter-range-container). A clean earlier branch gains no subscriber solely because another output may acquire a structural cause.

| Extra duty | Minimal witness, incremental cost and rejected shortcut |
| --- | --- |
| [Pending cuts after collapse](#pending-cuts-and-release) | The filled result after 1,000 descending odd cuts has 3,000 indexed zeroes and no remaining need for a payload. Indexed Shape alone is constant. The gap function `K + floor((K+1)/2)` needs 1,000 live scalar steps. [Measurement](../test/array-pilot/cuts.mjs) used 1,002 scalar nodes and 2,002 transfer calls at issue. Settlement took exactly 1,000 steps with either 1 or 10,000 wakes. At 10,000 edits, 10,002 nodes, 20,002 calls, 10,000 steps even with forks, zero sampled payloads retained and 10,000 detachments on discard. Replaying per reader costs the product and dropping the path loses the next selection. A subsequent repair feeds its count to Shape on these same worklists. |
| [Pre-clipping ties](#exact-replacement-and-the-compression-threshold) | At n = 2 a start of −2 has front index 0 but puts the insertion after gap 0. −3 and 0 put it before. At n = 0 the difference survives even though the indexed start is certain. Keep a side with the normalized cut, or keep the original converted Number until the moving boundary fixes it. [The tie and threshold sweep](../test/array-pilot/replacement.mjs) varies both infinities, signed zero, both overruns, omission, failure, a held start, fixed insertion and pending width. A gap-free indexed edit needs no extra wake. Clipping first changes cause ownership. Selection releases the held side when fixed. |
| [Selection, admission and expansion](#counts-across-edits) | On the [held-start concat](array-rewrite-plan-claude.md#gate-a-checklist), the protected suffix at 3 admits, while the cut at 2 can still include the loss. Preserve exact interior support even with equal extremes. Use extremes first and a restricted query only on overlap. Repeat on Flat in Phases 4 and 6. Restrict on reversal and removal with the same coordinate map. A second layout or a subscription per policy repeats the work on an ordinary move. |
| [Ordered terminal and metadata](#patterned-starts) | With X between E and F give X,compound(E,F). Check terminal credit against width, with the position and diagnostic independent. [Measured work](#work-checks) separates count, binding, field and repair. A caller can break at X before the terminal takes effect. Replacement after repair clears both. |
| [Local uses and repair](#within-one-history) | Keep a local F only on the occupied spatial image. A whole-layer reference can pollute a clean selection. Repair consumes all such images on that version when it appends the payload and preserves every one at capacity. Repeating repair on an unchanged result preserves identity. |
| [D30 across views](#bounded-assignment-and-deletion) | Keep one optional rejection reference and the same selector across a change of view. Reset and repair at one holder leave earlier reports live. A gap and rejection can share E. Repair clears the rejection and stores E only if there is room. Test interior and terminal gaps. A clean slice or pushed tail can release K. An ordinary Error in a stored position survives repair. Collect all selected roles on export. Representing rejection as a gap would refuse Complete and copy the wrong cause through a signed replacement. |
| [Arithmetic, doubling and contraction](#independent-children) | Reusing an empty E 53 times by doubling needs one first gap, one deduplicated leaf and no indexed growth. A separator distinguishes actual occurrences. Keep strict side tests and clip at the consumed length before translating. Count only actual output for D12 and use the issuer’s shared remaining capacity. A width for omitted cells would corrupt coordinates and comparator or separator demand. Healthy doubling shares the rope. A positioned loss adds the leaf role. Repeated structural copies need only the shared block and its multiplicity until a split. |

**Review rule.** Count the opportunity cost on each common path before introducing a rare-case mechanism. The alternatives above either violate an explicit answer, introduce a liveness cycle or increase work. Keep [approved optional timing](declined-optimizations.md) separate from behavior superseded by D12, D26, D30 or D33. A change to a required deadline, verification, architecture or an uncertain caller impact requires [discussion](../AGENTS.md#design-method) before changing tests.

### Checks on composed operations

Use [generated checkpoints](../test/array-pilot/README.md#composed-edits-and-retained-captures) to check agreement at every delivery and [retained handles](../test/array-pilot/demand.mjs) to check continuity across deliveries. [Installed readers](../test/array-pilot/supply.mjs) compare each notified field and residual to a fresh scan of the same issued graph. A generated checkpoint can expose a wrong early answer. Recomputing it cannot demonstrate release or incremental work. The original 5,542 composed observations include 5,460 reversal checks.

The [longer histories](../test/array-pilot/long-histories.mjs) combine sorting, destructive edits, repair, reused captures, holes, duplicate payloads and multiple held arguments to a single edit. For each schedule compare both directions through every final index and the first miss at either end. Track each accepted binding through later deliveries and check every final rank exactly once in all admitted views. Compare equivalent command spellings on the resulting Array while preserving their different direct results. Minimize failures by dropping commands, cells and held inputs. A matching finite sample supplies no new deadline.

| Distinguishing program | What must survive |
| --- | --- |
| `[7].splice!(K,0,7)` then `fill!(5)` | Both points, every member and both indexed deliveries use 5. A movement proof cannot retain a superseded supplier. |
| A zero-width U selected by `slice(0,K)`, followed by `push!(9)` then self-concat | Both 9s survive. The gap may remain conditional. Repeating the same part preserves its correlation and occurrence multiplicity. |
| Delete at K from one missing marker, then insert at J and clip | A possible marker prevents early Complete admission. Either K or J can settle it. Deleting a possible occupant can still write. |
| A required comparator fails with the same E, ordinary or skippable | The direct result is E. Receiver access waits for permission. Both failures repair to the captured order. |
| `splice!(M−1,K,9)` at M and an empty copy of the removed batch | The ports can have different validity. Both depend on successful production. A second inserted item proves overflow before all its diagnostic causes are known. |

[Equivalent overwrite inputs](../test/array-pilot/overwrite.mjs) cover the same cells stored separately or written by one fill, with and without a sparse boundary. Check both orientations, failed targets, sources and ends, and successful copies. `copyWithin!(0,E,2)` on `[7,7]` damages just the first destination. The second can only copy itself. Both layouts must agree on every write and direct cause.

[Sparse write checks](../test/array-pilot/composition.mjs) compare deletion and reversal destinations including own status on holes. Reversal leaves the middle stationary. [Sort](../test/array-pilot/decisions-l0.mjs) uses the union of present indexes before and after the sort. A failed deletion key matters if it could address a read-only name or some slot carries a value or own status. A rejection alone never creates an indexed occupant.

The [reader comparison](../test/array-pilot/consumers.mjs) covers identity, domain exclusions and signed anchors. A provider can give a captured Array a new projection without changing its logical identity. Distinct views can still share storage. The [compact controls](../test/array-pilot/compact.mjs) exercise repeated geometry through expansion. [Measured work](../test/array-pilot/MEASUREMENTS.md#composed-edits-and-retained-captures) distinguishes a restricted point from visiting all conditional destinations.

[Independent composition checks](../test/array-pilot/composition.mjs) distinguish reversal of an unchanged center from a flagged hole that actually moves. A new frame cannot write rejection or movement state onto an older one. A zero-cell selection can give a subsequent repair either zero or one position while its original indexed length is already fixed. A later selection can exclude the support again. Keep one empty alternative and one selected support through repeated held ends, and preserve a veto relevant on only one of them. After repair and a push of 9, the last point gives 9 but the first can still be E. Carry that conditional support through insertion, exclusion and copying. A child under a flag cannot expand into its hidden members. Destructive recovery consumes confirmed and still-pending contributions of the selected failed use, including a compressed suffix. Exact publication and collection retain their blockers even if failure is certain. On `[1,2,E]` a pending comparator cannot hide a guaranteed failed whole sort result. For `[E,P]` preserve the positive proof without demanding an excluded comparison. Recheck direct versus receiver validity and fresh versus captured data separately.

For `[7].splice!(K,0,J)` with a guaranteed start, both the cut and the new payload can unblock a point. J = 7 can establish the answer before K settles. J = 8 leaves K relevant. The same choice arises for the first cell of `[7,8].fill!(J,K,1)`. Return both blockers for the residual Range. A scalar whose visible use already agrees can wait on that use alone, even though its placement still needs the selector for presence or status. Exercise ordered and independent span delivery and vary one input at a time.

## Architectural laws

These invariants let a caller reason about a component without inspecting its representation. Each has a limit. Generalizing past that limit can lose a write, a cause or a required early answer.

| Invariant | Who maintains it | Limit or counterexample |
| --- | --- | --- |
| Restricting a selection keeps the version it captured. | The adapter binds the input once. The edit maps the restriction to that input. | A later overwrite cannot supply an earlier read. A [narrower selection](#when-equal-answers-hide-different-versions) can exclude gaps even when it retains every cell. |
| Reversing the indexed order twice restores the original order. | The orientation and range operations map the same captured occurrences in either direction. | On `[7,8]` two `reverse!` calls still write twice. Two `toReversed` calls turn an original hole into a [present `undefined`](array-method-specification.md#5-endpoint-and-copying-families). |
| Combining independent occurrences preserves multiplicity. | Expansion assigns an output position to each emitted occurrence. Scatter keeps independent contributions distinct. | For `c = [7]`, `[c,c].flat(1)` gives `[7,7]`. Two [structural occurrences](array-scatter.md#rejoining-selections-and-repeated-inputs) can share a terminal at different gaps or owe the same Error leaf. |
| Ending one use leaves every other live use intact. | The requesting owner releases its bindings. Shared settlement and other consumers keep their own dependencies. | Closing a cursor cannot drop a [requested rank](array-iteration-views.md#captured-source-metadata). Retaining the removed batch need not retain an [insertion payload](#input-lifetimes). |
| Changing representation preserves the answer at the same checkpoint. | [Both evaluator modes](#one-evaluator-in-two-modes) use the same rules. Incremental evaluation preserves them across collapse and wakeup. | Compare the same capture, question, input outcomes and ordered effects. For a cursor, compare eligible deliveries. More than one can be legal. Matching final values alone could hide a missed early answer. |
| Forwarding preserves a failed use. An explicit diagnostic reports only its causes. | The [result boundary](#typed-handoff) preserves the same decision through capture, settlement and delivery. | Using [q](#two-independent-waits) as a control can still require L. Using `getErrors(q)` as that control already requires ordinary recovery. |
| A delivered answer stands. | The adapter checks prerequisites and [current capacity proofs](data-limitations.md#array-capacity) before delivery. | A later overflow can still fail an unfinished use or a fresh read. A decided private span alone has no delivery guarantee. |
| Every change that can unblock a parked demand has a wakeup path. | The evaluator identifies relevant input facts. The incremental layer keeps their dependencies live through narrowing and collapse. | A changed input need not change the answer. A threshold can become ready while an exact count still waits. A capacity proof or ordered effect can independently affect publication. |

### Where a change should land

The [earlier audit](array-architecture-audit.md#what-has-grown) found sequence selection, failure observation and occurrence discovery deciding independently which sources matter. Forcing a single execution route also lost progress and release checks. The dividing line is one **meaning** for a selection, with independent means of executing it. Use these changes to check that boundary.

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

The design decisions below close the [Step 9 questions](array-engine-architecture-plan.md#step-9-validate-the-choices-in-prompt-2). Use the [implementation map](array-engine-handoff.md#removal-and-coverage) for each predecessor and the [independent checks](../test/array-pilot/README.md#coverage-map) for each program. The [core laws](#architectural-laws) apply through the remaining comparisons. If a candidate contradicts a required deadline, first change the implementation. A change to a caller's outcome, wait or work guarantee requires the [decision process](array-rewrite-plan-claude.md#516-early-answers-and-implementation-cost).

| Question | Chosen interface and evidence | Remaining check |
| --- | --- | --- |
| Is access just an owner status? | [Keep validity on each output](#representing-access). Root status projects it at the kernel. A missing copy, a failed removed batch, an outstanding producer and a refused traversal have different consequences even with no slots. | Phase 3 covers both forms of real handoff. Phase 6 checks all access paths, including replacement during a retained call. |
| Do point, concatenation or repair need special kinds? | **E1, E3** keep four [questions](#node--question-matrix) and five nodes. One-slot Range supports the [historical and two-ended reads](#historical-points-and-widths). Edit supports several predecessors and [pending widths](#other-canonical-workloads). Using it for repair makes the count available to later bounds. Open needs a live issuer. | Compare issued and incremental answers including older versions in Phases 4–5. Measure all real wakes, peaks and release in Phases 5–6. |
| Does an overlay require another leaf field? | **E5** use [placement status](#leaf-fields-and-observer-table), including pending cause. In [18 hole runs and three parent checks](../test/array-pilot/status.mjs) repair restores absence, densification alone creates underlying presence and flagging a child preserves its edge. With missing E covered by F the two live indexed modes preserve both fields, yet collect F alone. The old Complete producer fails at the root. Six independent target controls require visible F, structural E where marked, and E after repair only on the marker. Change the observer at migration. Keep pending selection separate. | Recheck both status and underlying role in all clients and through D3 adoption in Phase 6. |
| How can a reader keep progress without replay? | [Restrictions and shared blockers](#partial-answers-and-independent-readers) preserve unresolved choices and decided spans separately. Keep the [canonical coordinate fold and guarded reductions](#reusing-work-after-a-bound-changes). No global cache keyed by settled length. | Phase 5 compares scan, cold, warm and resumed providers, unlisted inputs, unequal reader lifetimes, wakeups and release through 10,000 edits. |
| Can a report counter replace the private container? | [Persistent runs, histories and singleton gaps](#candidate-storage-for-scatter) keep selected causes, ties and independent children. Whole counts alone lose an interior witness. Share the output projection with structural repair. | Phase 5 repeats the [mixed and patterned cases](array-engine-scatter-storage.md#questions-to-resolve-before-choosing-storage) with changing providers, sharing and live retention. |
| Can rank intervals replace the movement index? | **E6** retain [free-slot arithmetic](#rank-and-member-indexes). Intervals meet simple grants but repeat work on stacked requests. Exclude report counts from indexed movement. The [delivery policy](#admission-credit-and-completion) combines both proofs. Guaranteed members share the existing edit mapping. | Phases 5–6 repeat evolving credit with two live readers, after-close fields, producer failure and certified jumps. |
| Are the extracted structures still viable? | **E7** use [balanced spans and persistent widths](#extracted-structures). No common clamp wrapper for additive sums. [Healthy limits](#healthy-path-budget) apply per form. No policy allocation on the clean projection. | Phase 5 checks complete providers, memory, and incremental growth. Phase 6 repeats against the public freeze. |
| Do two outputs or selection require a kernel owner? | Keep [separate bindings](#input-lifetimes) and [producer success edges](#the-success-graph). A held payload, fixed cut and selected membership have different last uses. Keep COW on the kernel side. | Phases 3 and 6 repeat real captures, internal feedback, disposal, preflight and alias isolation on their designated paths. |
| Can diagnostic equality settle a use? | [Typed uses](#typed-handoff) share a decision only where the alternatives still differ. The exact outward Promise carries this evidence. [Conversion](#conversion-and-the-adapter) consumes a selected use once. The diagnostic remains unchanged. | Replay both orders with the real adapter in Phases 3 and 6, including a detached expression, refusal and ordered failure. Public streaming remains separate. |
| Who drives host actions and cycles? | **E8** keep [producer-owned work](#who-performs-a-host-action). **E10** keep the [cycle arithmetic boundary](#flat-expansion-and-cycle-counts). Counting an actual overflow does not require materializing the word. | Run [E8](array-engine-handoff.md#host-action-checks) in Phase 3 and shadow in 5. Run the E10 differential **after Gate A**, before extending Flat in Phase 4. Ship one expander. |

The pilot adds no semantic concession. Keep the [existing limits on inference](declined-optimizations.md) and report diagnostics separately from obligations. Step 9 tests the design and selected computations. It cannot certify the as-yet unconnected public methods, provider parity or final deletion.
