# Lazy Array iteration views

**D33, plan v121, 18 December 2026.** [Delivery clarified 27 December](#fixed-slots-and-moving-occurrences). The [Array rewrite](array-rewrite-plan-claude.md#517-scatter-recovery-and-iteration-views) uses [Scatter recovery](array-scatter.md) for every logical Array. An edit, a repair and a structural copy each have one meaning. An iteration view selects which items a loop receives and when it can start. Current Chain modes remain the [incumbent kernel API](integration.md#array-modes) until cutover.

> [!IMPORTANT]
> **A binding can arrive before its Error payload.** In this rewrite keep every cause the item owes and deliver its completed diagnostic. [Streaming compound Errors](streaming-compound-error-causes-plan.md#reports-in-prefix-and-ordered) will allow earlier inspection of confirmed children. Both phases use the same [report membership and independent deadlines](array-recovery.md#error-delivery-across-phases).

## What the caller selects

```js
for item in items
    process(item)
endfor

var p = items | prefix
var c = items | complete
var o = items | ordered

for item in p of 5
    process(item)
endfor

each item in c
    display(item)
endeach
```

| View | Sequence and admission | When work may start |
| --- | --- | --- |
| `ordered` (default) | All indexed occurrences and [first-gap reports](array-scatter.md#reporting-at-the-first-surviving-gap) in logical order. | Keep full Scatter progress. A guaranteed occurrence can start independent work with its rank still pending when all its possible ranks fit the grant. |
| `prefix` | Consecutive structurally established positions from the front. At the first structural loss deliver one final Error item and end normally. | Bind each successive established indexed slot. Its payload may be pending. Later loss cannot retract a binding. |
| `complete` | Require structural integrity of the entire selected outer sequence before any body or successful empty exhaustion. Refuse on structural loss. | On admission use the same Scatter scheduler and logical order as `ordered`, including delivery with a pending rank. |

Indexed payloads may remain pending in all three views. Visit every index. A clean hole binds `undefined` and stays absent. A flag on a hole supplies the indexed Error and retains absence for repair. The indexed binding receives its captured placement status and repair baseline. A synthetic diagnostic binds ordinary Error data, with no slot to repair and no D32 veto permission. Treat a whole-Array failure or a blocking ancestor as an access failure before applying this table.

`for` permits concurrency, `of N` limits it and `each` sequences bodies. The view does not change those controls. Protect conflicting effects, copies, metadata, `break` and `return` in logical order even when discovery, independent work and payload resolution run ahead. Keep the [bounded grant of logical ranks](../iterate-plan.md#bounded-window-iteration). The retired uncertainty window described recovery and had no pacing function.

**Deferred.** A possible `unordered` filter would iterate values in resolution order. It is outside this rewrite and can be dropped. Do not reserve its name, add a mode, record settlement order, implement replay or relax determinism for it. The historical kernel name `Unordered` meant Scatter scheduling.

## Capture and composition

A trusted `| ordered`, `| prefix` or `| complete` selects the logical Array captured at issuance. Return the view as soon as the root is available, preserving the producer, ordinary access checks and [D12](array-rewrite-plan-claude.md#52-nodes) dependencies. Request neither enumeration nor admission. Never inspect a hidden baseline or change its owner.

**Filter inputs.** Propagate an existing failure with its original [D32 use](array-typed-thenables.md#error-identity-and-transport). For example, `(badE | int) | prefix` still carries the same skippable Number failure. A successful input outside the managed Array domain gives an ordinary recoverable `InvalidArrayOperation` at the filter. This includes a String, Record, async generator or Array classified as external. Never coerce, enumerate, pull or acquire external authority to make a view. Ordinary access and authority failures keep their precedence. An unfiltered loop over another iterable and a custom filter of the same name keep their existing dispatch.

- A literal or a fresh Array import starts `ordered`. An unfiltered loop honors the selected policy. An explicit filter selects its policy on the **full captured Array**. The last explicit choice wins. `a | prefix | complete` checks all of a at traversal, including any suffix. `a | complete | ordered` requests no admission along the way.
- Preserve logical identity when selecting the current policy. A real change creates a fresh logical Array with a shared captured layout. In `p = a | prefix`, `q = a | prefix` on fresh a, `[a].includes(p)` and `[p].includes(q)` are false. `[p].includes(p | prefix)` is true. A later write isolates its owner. A view change on one reference cannot retag an alias or redirect a captured back-edge.
- Select persistently with `a = a | complete`. This uses ordinary assignment authority, publication and acknowledgement. Remove the proposed checked conversions and mutating switches. Selecting a policy never replaces the source with a refusal Error. The loop owns admission.
- A variable, path, record, argument, return, compiler temporary or held result preserves the policy. A retained nested Array keeps its own policy at every depth. Apply the [capture and extraction](array-rewrite-plan-claude.md#capture-and-extraction) rules separately to the containing placement. Preserve the selected [D32 use](array-typed-thenables.md#error-identity-and-transport) through each trusted transfer.
- New Arrays constructed by methods inherit the receiver's policy at issuance, including a successful splice's removed Array. Mutations and shallow repair keep it. `concat` and positive-depth `flat` expand the actual selected data, regardless of a child's policy. Neither operation executes the child's loop, checks admission or translates structural loss. `flat(0)` retains present children. A terminal receiver rejection stays on its owner. Only an actual loop copy materializes the items the loop received.
- Indexed reads, `length`, searches, text, exact Error queries and native export use the underlying captured value with their usual demands. A view neither truncates nor validates it. Only iteration and `loopLength()` consult the policy. A native argument gets its ordinary detached export. Returning that detached Array as fresh data starts `ordered`. A prepared managed reference keeps its policy.

```js
a = ["H"].concat(K, ["T"])
p = a | prefix
c = a | complete
a.push!("later")
```

With K held, both views can read `"T"` from the rear and p can issue `"H"`. The missing part could still prevent c from admitting. If K supplies two positions, both views include them. If it rejects ordinarily with E, both contain indexed `["H", E, "T"]` with a loss marker at 1. A loop over p receives H then E. A loop over c refuses with E. Both keep T, neither includes `"later"`, and `p | ordered` traverses H, E, T. An append covered by a producer reservation **already captured** can still extend the sequence. A later command on the owner cannot. Open two readers, close one, replace the owner and resolve K. Each issued field and the remaining reader retain their own captured obligations.

## First loss and admission

Use the selected version **after the preceding recoveries**. Structural integrity means that no surviving evidence of lost membership or placement interrupts the requested positions of that version. Earlier successful corrections can remove the evidence. It makes no claim about the index an item would have had under a different, successful history.

| Evidence on this Array | `prefix` | `complete` | `ordered` |
| --- | --- | --- | --- |
| Payload Error, ordinary flag over an accounted-for slot or failed fixed-slot write | Bind the slot and continue | Admit | Bind the slot |
| Indexed loss marker, including D11, uncertain splice deletion or other lost membership | End at this index with the terminal item | Refuse while its role survives | Bind this indexed slot and continue |
| Unplaced contribution, including a singleton on zero cells | End at its earliest surviving gap with the terminal item | Refuse while any fragment survives | Report at the first gap of each occurrence, grouping equal starts |
| [D30 rejection](array-scatter-assignment.md#iteration) only | One extra item at the end | Admit and include that item | Combine only at the terminal gap |

A flag over a loss marker preserves its underlying role. A nested child's loss belongs to that child until actual expansion or other consumption. Preserve the role on selection, moving and copying an indexed position. A possible overwrite retains the role and its own structural causes if the marker can survive. A certain overwrite, deletion or exclusion removes that occurrence. Storing a projected Error as a new value creates an ordinary payload. Selecting a different view preserves all these distinctions.

**Per decided outcome**, let n be the indexed count and G the distinct first gaps of the surviving structural occurrences. Find the earliest position f among G and the indexed loss markers. Distinguish no loss from a loss at gap n. A gap precedes the cell there. A tie with a marker contributes to just one prefix terminal item. Let R mean a surviving receiver rejection.

- With no structural loss, all views give n indexed items plus one final diagnostic if R. A rejection never supplies an indexed position.
- With loss, `prefix` gives the first f indexed positions followed by **one synthetic Error at rank f**. A loop copy can retain this item as its only record of the omitted remainder. Include every cause owed there, including markers, unplaced evidence, member Errors anywhere in the suffix and R. Include no Error solely from a delivered position. Capture the omitted range directly. Apply [member visibility, demand and reflection](array-recovery.md#collecting-member-errors) to that capture. A flag contributes its own cause and hides its repair baseline. Independently include structural evidence owed by the omitted positions. Subtracting leaves of the prefix from a whole report can erase a shared leaf that is also owed in the suffix. End normally after delivery. A leading obstruction supplies a body and excludes `else`.
- `complete` runs zero bodies on refusal and follows the ordinary loop failure route, including failure targets. The refusal and its targets owe just the structural causes that prevented traversal. An independent failed write, member failure, nested Error or R adds no refusal cause. Certainty of refusal can precede its exact Error. Only healthy natural empty exhaustion runs `else`.
- `ordered` uses the [ordered projection](array-scatter.md#one-ordered-projection) on G with n added for traversal only if R. Deliver one report per distinct start and every indexed slot. A gap report and a marker at that index are separate items. Honor [report ordinal delivery](array-scatter.md#ordinal-delivery), independent credit and metadata. A later discovered earlier item can suppress effects from a branch scheduled first.

**D28.** `loopLength()` asks how many items a full traversal of this capture would deliver. Use it before a loop to choose a batch or emit its total. Inside the loop, `loop.length` gives that same count. The Array’s own `length` counts indexed positions. Ignore pacing and early exit. The observer opens no cursor, pulls no items and publishes no loop effects.

| View | Result of `loopLength()` on structural loss |
| --- | --- |
| `ordered` | n plus the number of distinct gaps in G after adding n if R. |
| `prefix` | f + 1, including the terminal item. |
| `complete` | The refusal Error with exactly the structural causes. No sequence is admitted. |

Without loss use n plus one if R in every view. An admitted empty traversal gives 0. Once the number of items is fixed and traversal is admitted, their payloads and exact diagnostics add no wait. A Complete count depends on the same structural decision as a traversal. Failure can be certain before its exact causes are known. Only starting the loop can trigger its [failure targets](integration.md#array-view-integration).

On `a = [7,8]` issue `a.splice!(K,0,9)` with ordinary held K. A caller can use `a.loopLength() === 3` to release K before a loop with `of 1` obtains its first item. Both success and omission give three items, while `a.length` still depends on K. The indexed lengths are 3 and 2 respectively. The prefix counts are 3 and 1. The Complete result is 3 or the refusal Error. Repeat with two inserted items and the ordered count also needs K.

Count a terminal item for `loop.length`, `last`, reverse fields and credit. Only an `ordered` report with an unplaced structural contribution has a [source Error position](#captured-source-metadata). A prefix terminal can summarize several groups and indexed slots.

**Pending facts.** Evaluate each still-possible outcome before combining bounds. Use the [early-answer rules](array-rewrite-plan-claude.md#516-early-answers-and-implementation-cost). For each `prefix` step establish the preceding positions, the captured output slot and that no earlier or tied loss can intervene. Release an established terminal binding even with its exact Error pending. For `complete`, prove admission as soon as no outcome can refuse, including under an open issuer with no remaining permission to omit output. A certain loss rules out all bodies before its location or causes need be known. Wait for exact structural causes only on a refusal that owes them. No reader drains a sibling or a source to answer metadata.

Use `Shape` and the selected indexed spans for loss roles, the private gap summary for the first interruption and the appropriate evidence requests for exact causes. A range or subtree free of loss can be skipped as a whole. Reuse the same facts for admission, prefix cuts and counts. A bounded pull needs no eager list of gaps, scan of a clean suffix, per-view copy or completed Error collection. Keep structural and member evidence separately selectable through collapse, retirement and re-entry.

## Scheduling after admission

Use one cursor implementation for `ordered` and admitted `complete`. Each reader has its own traversal and grant. Complete requires one structural admission decision on this capture before exposing any item or successful exhaustion. It adds no front-to-back delivery requirement. An admitted traversal can still include a terminal D30 report. Keep its logical position, credit and metadata under the selected view. Only `prefix` requires successive delivery. Every view respects the caller’s pacing, control flow and ordered effects.

```js
a = ["A"].slice(0,K)
before = a
delete a[0]
a.push!("B")
```

With K held, the saved slice can still contain a loss marker on ordinary rejection. Its Complete reader must wait. Deletion on a removes that possibility. K = 0 gives `["B"]`, K = 1 or rejection gives `[hole,"B"]`. The deletion misses on an empty slice and leaves a hole on a one-cell slice. Both outcomes admit immediately.

- With credit `[0,2)`, `ordered` and `complete` must offer B now. Both possible ranks fit. Its two `last` fields are true, both zero-based reverse indexes are 0 and `loop.source.present` is true. Both forward indexes and lengths can wait for K. Let receipt of B release K. On rejection the older Complete reader refuses and the new loop still visits the hole before B in logical order.
- With `[0,1)`, B can fall outside the grant. A `prefix` reader needs the first established position. Neither can issue B ahead of that decision. Run independent work early only where the body’s guards and accesses permit it. An earlier exit can still suppress later effects.

**Refusal.** Once an enabled Complete traversal certainly refuses, close body and `else` issuance and make its [declared target effects](integration.md#array-view-integration) available at their ordered turns. The exact failure can remain pending. Keep one refusal and one set of causes on the captured traversal. A consumer asking for the exact Error still gets the completed collection.

### Fixed slots and moving occurrences

**Fixed indexed slots.** Offer each established slot in credit as soon as the view permits. Its occupant, presence and status can still vary. For `ordered` and admitted `complete`, a slot is fixed when every live alternative has that indexed position and none of its possible occupants can occur at a different index in another alternative. Test movement on the entire selection, including positions outside credit. A write to a slot and a choice between different sources for the slot use the same test. A single indexed item at rank 0 with no other items always qualifies. Index 0, length 1 and both `last` fields are then known.

- For `g = [1].slice(0,K)`, `g.fill!(undefined)`, `g.concat(['Z']).slice(0,1)`, K = 0 gives `['Z']` and K = 1 gives `[undefined]`. The binding can release K. Replacing Z with a hole keeps the binding and makes presence depend on K.
- For `['A','C'].slice(I,I+1)` with I constrained to 0 or 1, the result’s only item can bind while the choice of A or C waits. Replacing A with a flagged hole or installing C through a prior assignment preserves that deadline.
- For `[P,Q]` with two credits, offer both positions while their payloads are pending. With an ordinary host depth K, `[[7],3].flat(K)` gives `[[7],3]`, `[7,3]` or a structural Error followed by 3. In `ordered` offer both positions. The first value waits, 3 is available. The possible loss stops `prefix` at the first item and gates `complete` admission. In `[[[7]],3].flat(K)` the [two-level depth allowance](array-scatter.md#flattening-and-depth) still applies. An unbounded ordered reader can take 3 with its rank pending.

**Moving occurrences.** In `ordered` and admitted `complete`, offer every guaranteed occurrence as soon as all its possible logical ranks fit the grant. This applies at any position and with any number of other items still pending. Match occurrences independently, even when they have equal payloads. Deliver once per occurrence on successive pulls. Rank, value, presence and other fields settle independently. Keep the next [synthetic report](array-scatter.md#ordinal-delivery) separate from indexed bindings.

For example, in `[].concat(K, ['C','D'], J)` let K and J be ordinary host inputs of unknown width. An unbounded `ordered` reader must offer C and D with their values ready even though neither a forward nor a reverse index is known. C already has `last = false` because D follows it. D has `first = false` because C precedes it. Both conclusions hold for `loop` and `loop.source`. A short grant can exclude both. A possible earlier structural loss can stop `prefix` and a possible loss anywhere gates `complete`.

**Other unissued slots.** If no indexed binding is available, apply the same fixed-slot test to the unissued indexed cells in each alternative. An eligible report can go before, between or after these bindings. Cross out prior deliveries and certified skips, keeping cells outside credit in the test. An established slot in those lists can bind even if both its value and original rank vary. Use original ranks for credit and keep all metadata on the captured traversal. Offer each binding established by this shared rule. A count alone imposes no search for a pairing.

- For `['A','B','C'].slice(I,I+2)` with I constrained to 0 or 1, the outcomes are `[A,B]` and `[B,C]`. With two credits, deliver B now with its rank pending. The next pull gets A at rank 0 or C at rank 1. Its presence and the length are known. With one credit B can fall outside the grant. A prefix reader can bind position 0 immediately.
- For `[A,B,C,D,E]` or `[C,D,E,F,G]` and five credits, C, D and E are all available immediately. Deliver them in any order. That leaves `[A,B]` or `[F,G]`. Both slots can bind, A or F with original rank 0 or 3 and B or G with rank 1 or 4. With only four credits, offer C and D. E can fall outside credit. After C and D, the unissued lists are `[A,B,E]` or `[E,F,G]`. B or F can bind while E waits for wider credit or a known rank.
- For `['A','B','C'].splice!(I,1)` with I constrained to 0, 1 or 2, the receiver can be `[B,C]`, `[A,C]` or `[A,B]`. Length 2 cannot pick two bindings that preserve every possible survivor. Each pair of outcomes shares a different occurrence. Two bindings cannot give each of those three occurrences a consistent binding across its pair. As soon as one deletion is ruled out, the corresponding survivor is guaranteed. With two credits offer it, then bind the remainder. A prefix reader can start by position.

**Pending edits.** A pending key can cover the entire Array. For `ordered` and admitted `complete`, consider the outcomes in which the edit leaves a given slot untouched. If different predecessors can move through it, keep their survival and rank bounds. The pending edit alone cannot fix their order.

On `["A","B"]`, issue `a[J] = 1` or `delete a[J]` with J held. Every outcome that leaves slot 0 untouched keeps A there. All three views can deliver slot 0 with one credit. Its occupant, presence or status can still depend on J. Bind the captured output slot once when membership, admission and credit permit. Preserve its pending selection through close or a later overwrite. Never expose a replaceable old occupant. The same rule applies to fixed destinations under `fill!` and `copyWithin!`. A possible surviving loss still gates Complete and can stop a prefix.

```js
a = ["A"]
a.splice!(I | int(0), 0, "X")
delete a[J]                     // on a fresh run use a[J] = 1 instead
```

The [guaranteed insertion](array-typed-thenables.md#required-progress) gives two indexed positions even if I fails. Start 0 gives `["X","A"]` and start 1 gives `["A","X"]`. Complete admits immediately. While both controls are held, J can affect either position. Neither A nor X is guaranteed to survive. For `ordered` and admitted `complete`, committing to rank 0 now would prevent delivery of both moving values if J misses. Their delivery may be the only way to release I. Apply the following rules even to a pull already waiting on both inputs.

| First fact learned | Required progress before the other input settles |
| --- | --- |
| J = 0 | With one credit bind slot 0 immediately. Deletion gives a hole (`undefined`, `present = false`). Assignment gives 1 (`present = true`). With two credits bind both slots. The value in slot 1 still depends on I. |
| J = 2 | Both A and X survive. With `[0,1)` either could fall outside the grant. With `[0,2)` deliver both on successive pulls with their values ready and their ranks pending. Deletion misses. Assignment adds one [D30 rejection](array-scatter-assignment.md#iteration) at logical rank 2, outside both grants. |
| I settles first | The two positions now have fixed correspondence. Bind slot 0 with one credit or both slots with two while J still selects their occupants or presence. Settling J must never issue that slot again. |

`prefix` binds successive positions. With one credit, bind slot 0 immediately on captures both before and after the final edit. Every outcome establishes that position without an earlier or tied loss. Its payload can wait. Copies, effects and exit follow logical order in every view.

Repeat with **bare I**. An ordinary failure omits X and contributes a report at gap 0. If J settles to 0 first, the corrected cell (1 or the hole) survives in every outcome. Its source index is 0, but its logical rank is 0 on success and 1 on omission. If J settles to 2 first, A survives with rank 0 or 1. In either case `ordered` must offer that survivor with two credits and must wait with one. Neither X nor the report is guaranteed. Closing the reader before I settles preserves only the delivered item and its outstanding metadata. The possible loss still gates `complete` and interrupts the start of `prefix`.

## Captured source metadata

`loop` describes the full logical sequence selected for this traversal. Count every synthetic diagnostic, even when credit or an early exit limits delivery. **`loop.source` describes the indexed Array captured at loop issuance**, after earlier edits and recovery. It covers the entire Array, including a suffix omitted by `prefix`. For a slice or a reversed Array use that result’s own coordinates. The metadata is read-only and grants no access to the Array itself.

The seven [loop fields](../iterate-plan.md#metadata-and-value-ready-batching) describe logical iteration. Read the corresponding fields under `loop.source` for indexed positions, plus `present` and `errorPosition`. Let n be the indexed length and i the indexed position of a binding. Synthetic reports occupy a logical rank without occupying an index.

| Field under `loop.source` | Indexed item | `ordered` report with structural loss | Standalone rejection in any view or `prefix` terminal |
| --- | --- | --- | --- |
| `length` | n | n | n |
| `index0`, `index` | i, i + 1 | `undefined` | `undefined` |
| `revindex0`, `revindex` | n − i − 1, n − i | `undefined` | `undefined` |
| `first`, `last` | `i === 0`, `i === n - 1` | `undefined` | `undefined` |
| `present` | Captured data presence at i, including under a flag | `undefined` | `undefined` |
| `errorPosition` | `undefined` | Number of indexed positions before the earliest possible interruption represented by this report | `undefined` |

- A hole consumes one credit and has `present = false`. Explicit `undefined`, a stored Error and an indexed loss marker have `present = true`. An Array of two clean holes runs two bodies and excludes `else`. Reading or binding a hole never fills it. Pushing that binding into another Array stores present `undefined`.
- [`loop.source.errorPosition`](array-scatter.md#report-metadata) describes the whole structural group. Count holes and skip synthetic items. Zero means before the first indexed position and n means after the last. The number identifies where the warning is placed. It gives no missing count, exact set of affected positions or safe write destination.
- A [rejected write](array-scatter-assignment.md#iteration) alone has no structural position. In `ordered` a rejection combined with a structural report at n keeps that report’s `errorPosition = n`. An indexed Error, including a loss marker or a report stored by repair, has ordinary indexed fields. A prefix terminal has only the source length even when a gap or marker triggered it.
- Return each requested field as soon as proved, otherwise as its own guarded Promise. A pending index retains its numeric dependency. Reserve `undefined` for proved inapplicability. When [the report’s role is pending](array-scatter-assignment.md#iteration), `errorPosition` can be a Promise for a Number or `undefined` even with a known logical rank. No separate `hasIndex` field. Use an established rear offset directly. Presence can be known before either index, or can wait even with both indexes known. Apply D12 independently to each outstanding field after close. Metadata consumes no payload, pull or credit.

**Distinguishing cases.** In the [two-report sequence](array-scatter.md#reporting-at-the-first-surviving-gap) E, X, F, the captured Array contains only X. All three bindings have `loop.length = 3` and `loop.source.length = 1`.

| Binding | `loop.index0` | `loop.source.index0` | `loop.source.errorPosition` |
| --- | --- | --- | --- |
| E | 0 | `undefined` | 0 |
| X | 1 | 0 | `undefined` |
| F | 2 | `undefined` | 1 |

After full repair the same sequence has source length 3. F is present at index 2 with `loop.source.errorPosition` equal to `undefined`. Earlier captures keep their fields. In `["H"].concat(badE,["T"]) | prefix` the terminal has `loop.last = true`, `loop.length = 2`, `loop.source.length = 3` and no source position. Compare [a moving report](array-scatter.md#scheduling-with-held-inputs) where X’s source index is known first, and the held insertion in E6 where the footer’s logical rank is known first.

**Body writes.** On `["A","B","C"]`, let the first `each` body call `a.shift!()`. The second receives B, with source index 1 and source length 3. The live `a[1]` is C. Writing `a[loop.source.index0] = "X"` there replaces C, so the final owner holds `["B","X"]`. The third binding still delivers the captured C. Repeat with C pending through the write. Use ordinary [self-modifying iteration](../iterate-plan.md#self-modifying-iteration) for saved views, aliases and concurrent bodies. A source coordinate never follows a moved element.

## Recovery controls

Use ordinary failures unless explicitly typed. Run each on fresh captures, with ready, synchronously delivered and held inputs.

| Program | Required distinction |
| --- | --- |
| `["H"].concat(badE, ["T"])` vs `["H"].concat([badE], ["T"])` | Both give H, E, T in `ordered`. The unclassified missing part stops `prefix` at E and refuses `complete`. The payload gives all three items in every view. A failed established scalar `badE \| int` as the part also contributes one payload. |
| `["H"].concat(badE,[P])` | The prefix count is 2 and both bindings are available while P is held. Both Complete traversal and its count refuse with E now. Only the traversal has failure targets. The terminal payload waits for E alone or E with F on rejection of P. With `[badF]` in place of the header, owe F on the terminal only if the omitted part independently owes it. |
| `a = ["A","B"]` then `a.splice!(badE,0,"lost")`, `a.unshift!("H")`, `a.push!("T")` | Indexed H, A, B, T. Prefix H, E. Complete refuses. Ordered H, E, A, B, T. On that ordered report `loop.source.errorPosition = 1`. An independent rear `slice(-1)` selects T cleanly. Repair stores exactly that logical sequence. All views on the repaired owner can traverse it. Replacing its new slot 1 clears E there. Earlier views retain the unplaced loss. Two omitted items still give one stored report. |
| `["A","B"]` after `splice!(badE \| int,0,"lost")` | A D32 veto leaves A, B and a rejection. All views yield A, B, E. Repair removes only the rejection. Contrast an ordinary failed start or an indexed marker with the same leaf. |
| `a = [1,2,3]`, `a.splice!(1,K)`, `a.length = 2` | Prefix can deliver 1 and count 2. Complete count waits for 2 or refusal E. Rejection leaves `[1,E]` with its deletion marker intact. Shallow repair preserves that marker. On a fresh run add `a[1] = "X"`. All outcomes now admit `[1,"X"]` and count 2 even before K settles. The earlier capture and direct splice result retain their own dependencies. |
| `a = ["A"].slice(0,K).concat(["T"])`, `a[0] = "X"` | All outcomes now admit X at 0. A failed bound's sole marker has been overwritten. Repeat with a two-cell slice source. A second marker can survive and prevent admission. A gap instead survives an indexed overwrite. |
| `a = ["A"]`, `a.splice!(K,0,"X")`, `a.push!("T")`, `old = a.slice(-1)`, `a[1] = "R"`, `tail = a.slice(-1)` | Every successful start leaves T last. On rejection the insertion was omitted, so R replaces T. The rear cut excludes the tied gap. Both selections admit, old contains T and tail contains R. While K is held old can supply T and tail must wait for its value. Use `setAt!(-2,"R")` as a control preserving T. |

Apply [shallow repair](array-scatter.md#repair-and-capacity) to every view. Clear D30 first, materialize structural groups as ordinary payloads while space permits and keep the remaining groups. No repair silently consumes a suffix or reclassifies an indexed marker. The logical-sequence invariant across materialization belongs to `ordered` after setting R aside. Prefix and Complete can gain positions or admission. A full replacement, static reset, deletion, valid retry and repair retain their separate effects.

See [Cascada integration](integration.md#array-view-integration) for managed filter lowering, pacing, deferred metadata and the companion-engine checks.
