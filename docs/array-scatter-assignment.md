# Indexed assignment on logical Arrays

**D30, revised 31 December 2026, [rewrite plan](array-rewrite-plan-claude.md#indexed-assignment).** Use this rule for every [iteration view](array-iteration-views.md). It replaces earlier growth and failed-key rules. A [structural interruption](array-scatter.md) and a rejected bounds check have separate lifetimes.

## Decision

An indexed assignment can replace an element or fill a hole **within the issued length**. Only explicit structural operations can grow a logical Array. To write index 100 on two cells, use [`a.resize!(101)`](array-method-additions.md#exact-resize) or [`a.growTo!(101)`](array-method-additions.md#directional-resize) first. Use `a.push!(v)` to append. Resizing preserves the JavaScript distinction between a hole and present `undefined`. Imports, sparse copies, deletion and native export keep that distinction. Native code operating on its own ordinary Arrays keeps JavaScript semantics.

```js
a = ["A", "B"]
a[100] = 9                 // rejected, length 2
old = a
a.resize!(101)             // holes at 2 through 100
a[100] = 9                 // successful, earlier rejection still reported
repair(a)                  // length 101, slot 100 is 9, no bounds Error
```

The failed operation happened on a particular version. A later resize or write cannot retroactively make it valid. `old` still has two positions and the rejection. No user code has to manufacture an index to acknowledge it.

Use **[scope poison](error-handling.md#managed-rollback-and-scope-poison)** for a blocking failure owned by a selected placement. It blocks ordinary access through that scope until cleared or superseded. An accessible Array can instead contain **non-blocking Errors**. An indexed Error affects consumers of that position. A Scatter gap affects operations that depend on the lost structure. A rejected write has no indexed or structural effect. It contributes only to [whole-version reporting](#rejected-writes) and [iteration](#iteration). Keep these responsibilities distinct even when they share a cause. A direct method failure is a separate result.

### Decide the write once

First apply [D32](array-typed-thenables.md#consumption-and-publication). On `a[K | int] = v` a required skippable key failure yields the usual `undefined` acknowledgment and publishes only a rejection on a. A successfully converted key still undergoes the checks below. In `a[i] = K | int`, a hit stores the selected payload including any skippable Error. The table and ordinary failed-key rows apply once a veto is excluded.

After ordinary path selection, authority and key preparation, use the predecessor at this operation’s program position. Let M = `0xffffffff`. Distinguish a canonical index i in `[0,M)`, a known non-index name and a failed key with no known address. Use the same rule for dot, literal and computed keys, including after an earlier dynamic segment. The compiler supplies no final-key spelling flag.

**D25.** Array `length` is read-only. The assignment `a.length = 2` reports `PropertyValidation` with advice to use `a.resize!(2)`. Assigning `a.push = 7`, `a["resize"] = v` or another non-index name reports the same Error kind. Deleting `length` or a supported Array method under any spelling records the same rejection, even on `[]`. The placement and method tables are unchanged. Both `hasError(a)` and `getErrors(a)` include it. `a.push!("T")` can still append T and `repair(a)` clears the rejection. A record with those keys keeps its ordinary property rules.

| Outcome on a fixed length n | Indexed effect | Failure visible on this version |
| --- | --- | --- |
| `0 ≤ i < n` | Replace that placement, including a hole, even for an equal value. Clear the replaced status and occupant. | A failed payload belongs only at i. Preserve the ordinary validation and pending-publication rules. |
| `n ≤ i < M`, including `i = n` | Leave all positions, presence and length unchanged. Never allocate a tail. | One [rejection](#rejected-writes) with a contextual `PropertyValidation` at the attempted write. Identify i and advise explicit growth. Do not include the current length, which need not be known. |
| Known non-index string or number, including `length`, `push`, `"01"`, −1 or M | Leave cells, holes, gaps and indexed length unchanged. Never install a named property. | One contextual `PropertyValidation` rejection, including on an empty or full Array. |
| Failed final key E, n > 0 | Publish [present Error cells](#failed-final-key) at every possible destination, including holes. | E and each position’s own D9 obligations. Also record E once on the Array if a possible address would miss. |
| Failed final key E, n = 0 | Nothing can be written. | One rejection carrying E. Do not invent a second bounds cause. |

A rejected or poisoned key preserves its cause. A value that fails path-segment validation before identifying a name (`InvalidPathSegment`) also uses the failed-key row. A disclosed non-index name rules out every slot, so the payload is irrelevant. For D17 compare canonical indexes **before** the receiver check. On `["A"]`, 0 writes and 1 rejects, so a failed key cannot silently select 0. On `[]` every assignment must be reported, even though its exact cause may vary. A deletion of a non-index name other than `length` or a method has no effect. On `[]` or clean holes alone a numeric deletion key is irrelevant. A pending string can still select a read-only name. Failure before disclosure in a domain admitting such a name records a rejection with the key's own cause, even at zero or M. Apply this same hit versus miss test to signed point replacements.

**Which writes can miss?** For an ordinarily failed bracket key compare all canonical addresses in `[0,M)`. A rejection is possible exactly when `n < M`. At full length every canonical address fits, so only the indexed Errors remain on ordinary key failure. A still-pending key can disclose a non-index name even at M. Keep that possible rejection until classification. A failed signed index for `setAt!` or `with` can always miss, even at M, since a successfully converted infinity misses. Use the original failure E for both duties. Never manufacture a bounds leaf for a failed input. A skippable failure rejects the attempt even at M because the operation itself was prevented. It never marks the possible destinations. A **known** converted miss instead reports the actual bounds failure. No operation selects an imaginary tail.

The command acknowledges with `undefined` under D20. The rejected write and the failed key never place v. Drop the payload use as soon as it cannot be selected. An independent rejection of v contributes nothing. Preserve the key's own causes and any independent evaluation, effects, earlier captures and shared settlement. Replacing slots with Errors, adding a rejection and clearing a rejection are logical writes under D23. Use one ordered publication, including for a repeated rejected command that shares a diagnostic leaf. D10 deduplication affects reporting, never the prescribed write. On a known accessible receiver where this rule decides every outcome, even a pending ordinary K already guarantees a write. With `before = a` captured just before assignment, `[before].includes(a)` is false immediately, independently of the diagnostic and payload. The same assignment proof holds for `K | int` because even a skip publishes a rejection. In contrast, `delete a[K]` can miss without writing. Even on `[]`, `[before].includes(a)` can depend on whether K names a read-only property. Keep that dependency off ordinary point reads, length, append and selections.

**[Signed point operations](array-method-additions.md#signed-points-and-scalar-observations).** `setAt!` and `with` count negative indexes from the end. Use one signed bounds decision. A guaranteed hit replaces that position. A definite miss records `PropertyValidation` at the call and ignores v. A required index failure follows the failed-key row. `setAt!` publishes on the receiver and separately fails its direct result on a [miss or failed control](#live-bounds). Only the path command has the D20 acknowledgment.

### The `with` method

`a.with(i,v)` applies the same point edit in a **fresh dense result** with the captured view. It requires no mutation authority. Leave the source untouched. Preserve its indexed length and every gap in the result. A definite hit clears any prior loss role at the replaced slot. Densify retained holes to present `undefined` with their ordinary transferred flags. Leave earlier receiver rejections on the source. Attach any new rejection only to the result. A selected overwrite consumes no former occupant. Once a D32 veto is excluded the copy exists even for an empty source or a pending, invalid or ordinarily rejected index. Independent receiver, authority and capacity failures still apply. Do not run a public mutation or construct an intermediate copy.

| Expression | Indexed result | Rejection on result |
| --- | --- | --- |
| `[, "B"].with(-1,"Z")` | `[undefined,"Z"]` with both positions present | None |
| `["A","B"].with(5,P)` | `["A","B"]`, P unused | Bounds Error |
| `["A"].with(5,"Z")` | `["A"]` | Bounds Error |
| `[].with(K,P)` | `[]` now, P unused | Certain, with cause possibly waiting for K |
| `["A","B"].with(badE,P)` | `[E,E]`, P unused | E |

For `["A"].with(K,"Z")` the length is 1 immediately. At 0 or −1 get Z. At 5 get A with a terminal rejection. On failure E get an indexed E and a terminal E. The point and loop count can wait for K. Test `hasError`, `getErrors`, `isPoisoned`, membership and repair separately. A missed `with` on a sparse source densifies even where an in-place miss would leave holes. Native JavaScript `with` still throws on a miss.

**Conditional root.** With `K | int` in either `with` example a failed filter returns skippable E, with no result Array or rejection on the source. Keep dependent reads and iteration conditional on the copy existing. A successfully delivered miss creates the dense copy with a rejection. For `[].with(K | int,P)` an Error somewhere in the result is certain but root failure versus an accessible empty Array still differs. P is unused in both cases. With `int(0)` on this clean source, the empty Array and its rejection are certain immediately.

Compare `a = [, "B"]` after `a[100] = 9`. On one branch `b = a` followed by `b.setAt!(-1,"Z")` keeps the hole and the old rejection. On another, `c = a.with(-1,"Z")` gives a clean dense copy. `c.hasOwnAt(0)` is true, `b.hasOwnAt(0)` is false and a still holds B. Check the source’s rejection separately from any new rejection of a missed `with`.

**Ranges and deletion.** An exact replacement requires a destination. A [counted range](array-method-additions.md#counted-ranges) selects up to its count. Extend no range beyond the indexed length. Deletion of an absent, unflagged position succeeds. Clipping, an indexed deletion miss and an ordinary numeric deletion or range failure create no D30 rejection. Deleting a disclosed read-only name reports `PropertyValidation`. A failed deletion key that could have named one records its original cause as a rejection in addition to ordinary damage at reachable occupants. A [D32 veto](array-typed-thenables.md#decision-order) of a required mutating control records only a rejection. Apply D17, the affected-cell rules and the method's own direct-result rule.

### Paths and authority

Apply the same bound wherever an ordinary managed path would otherwise create an out-of-range Array placement, including a broken prefix, publication of its failure and a contained command through an entry. On `a = []`, `a[5].x = 1` records the reached failure on a, creates no slot and never accesses x. With `a.resize!(6)` first, a broken prefix at the in-range hole still installs its ordinary local status. Exact repair restores that hole. Entering a reference by itself issues no write. On an empty `a`, `delete a[5]` is a no-op. Both `delete a[5].x` and `a[5]!.push(1)` need the child. Under default authority each records a bounds rejection on `a`. When an explicitly selected broader scope has already been reached, failure to reach the child blocks that scope alone. Repair of the scope exposes the unchanged Array without a new rejection.

Preserve failures before reaching the Array, failed intermediate selection, explicit broader scopes, authority denial, repair preflight and failed dispatch at their existing boundaries. A method requiring an absent receiver cannot run. The default bounds rule grants no ability to bypass a blocked ancestor. A known final overwrite needs no read of the former payload. Mutating through a child still needs a successful selected path. Internal assembly, append and insertion establish their own extents before publishing their new slots.

A [skippable computed key](array-typed-thenables.md#paths-repair-and-host-actions) is consumed only after its prefix and authority permit it. When it prevents a mutation at this reached Array, publish the rejection here without selecting a child or poisoning an ancestor. This includes an intermediate key. Keep earlier failures, preflight denial and committed repair separate. No observation adds a rejection to its source.

## Rejected writes

Keep the diagnostic on the **captured Array version**. It records a definite miss, the possible miss of an ordinarily failed point selector or the [required failures of a skipped Array mutation](array-typed-thenables.md#publication-and-repair). The latter is a rejected attempt even where every possible point would fit. The three cases share one reporting and repair rule. The rejection carries its [D10 causes](array-recovery.md#error-references). It has no index, structural gap, loss role, path flag or stored payload.

A skip is one rejection-only publication, even for several failed controls. A mixed failure inside [one converted start](array-typed-thenables.md#one-converted-argument) takes ordinary recovery unless another required control vetoes. Share its cause reference with the direct failure when they owe the same set. Keep [the direct result’s disposition](array-typed-thenables.md#skippability-of-a-result) separate. An ordinary contributing failure makes the result ordinary on reuse without reviving the edit. A known rejection can advance identity and establish terminal credit before its exact causes settle. A repeated attempt sharing the same leaf still writes. Never construct an empty removed Array, prescribe a length write, or tag the underlying positions to represent a veto.

- `isPoisoned(a)` is false from this fact alone. Whole `hasError` and `getErrors` include it, also through a record or an indexed child holding this version. A selected point, including the rejected address, has its ordinary value and Error status. Presence, `length`, capacity, positional edits, search misses, intrinsic text, comparator demand and Complete admission ignore it. Actual pre-existing failures keep their own effects.
- Full native export, including host argument preparation, still collects the captured Errors and prevents the call. A clean point or independently selected clean Array can cross. Do not bypass the [native boundary](data-limitations.md#observation-and-effects). An intrinsic consuming just indexed data must not accidentally request a whole export.
- Retain the diagnostic on receiver successors, receiver-returning results, ordinary captures, handoffs and explicit view changes that keep the Array. It stays there through append, sort, reverse, fill, deletion, a successful retry and even `batch = a.splice!(0)`. The batch takes only the removed data and selected structural evidence. A fresh data projection such as `slice()`, `concat`, `flat`, `with` or a copying permutation does not inherit rejected operations on the source container. Retained nested Arrays keep their own evidence. A loop that stores a delivered Error stores ordinary payload.
- `repair(a)` clears the rejections on that version. A directional trim to zero keeps them. A positive [exact resize](array-scatter.md#explicit-length-writes) can remove a trailing structural interruption and still keeps every rejection. A successful `resize!(0)` resets them even when already empty. Whole replacement uses only the replacement's state. Other owners and snapshots retain their evidence. A point repair cannot acknowledge an operation that had no point.
- On `["A"]` with E at gap 1 and a separate out-of-bounds rejection R, `resize!(1)` removes E and leaves the terminal rejection R. Its `loop.source.errorPosition` is `undefined` in every view. Complete admits. Shallow repair clears R without storing a cell. On the original version `growTo!(1)` leaves the combined terminal with `loop.source.errorPosition = 1` in `ordered` and Complete refuses for E. Repeat with one shared leaf and a retained old capture.

**Consumption checks.** On `a = ["A"]` after `a[100] = 9`, `a.join()` and `a.toString()` give `"A"`. The default `[a,"B"].sort!()` can use that key. The retained child still carries the rejection. A required host comparator on a fresh `[a,"B"]` receives no call because exporting a fails. Apply ordinary failed-sort recovery. `a | prefix` keeps the rejection, while `a.slice()` and `a.concat(["D"])` omit it. Repeat with `a[a.length] = "C"` and verify that the diagnostic recommends explicit growth or `push!`.

### Iteration

Project the rejection **at the end of the logical loop**. It follows later appends and stays last on reversal. Combine distinct causes into one Error at that boundary. Apply ordinary credit, [terminal delivery](array-scatter.md#terminal-delivery), ordered effects and early exit. A break before the report leaves the source unchanged. The extra binding has [`loop.structuralError = true`](array-iteration-views.md#captured-source-metadata) even when a rejection is its sole cause.

- In `ordered`, a surviving rejection guarantees exactly one terminal at n and a count of n + 1. Include all selected D26 causes in the same diagnostic. Derive `loop.source.errorPosition` from the earliest occupied structural gap before deduplication. Use `undefined` if no gap survives. Rejections never create a gap or enter selection, search or D3 materialization.
- In `prefix` and `complete` with no structural loss, include one terminal Error after n positions if a rejection survives. Both counts then give `n + 1`. On structural loss at f, [prefix counts `f + 1`](array-iteration-views.md#first-loss-and-admission) and includes the rejection with all causes owed by the omitted remainder. Complete traversal and `loopLength()` both fail with only the structural causes. Only the traversal publishes loop failure effects. Actual loop copies check D12.
- A known report can bind before its payload. A possible report can delay exhaustion, count, last or reverse metadata and other answers that depend on its presence. It cannot shift the forward position of an earlier indexed item. The report alone never gates an indexed read or write. On `["A","B"] | complete` after a bounds miss, admit and use [Scatter scheduling](array-iteration-views.md#scheduling-after-admission) for the logical sequence A, B, R. B has `loop.source.last = true` and `loop.last = false`. For R, `loop.source.length` is 2 and the other source fields are `undefined`. Both other views give R the same fields. Indexed length is 2 and `loopLength()` is 3. With a held key, begin admission independently of the terminal decision. Logical last and reverse fields may depend on it. The terminal decision alone cannot change an indexed item’s [source fields](array-iteration-views.md#captured-source-metadata).

**A fixed rank can have a pending Error position.** On `u = []` issue `u.resize!(badE)`. With ordinary held K take `s = u.slice(0,K)` and issue `s[badE] = 9` using the **same** E. The rejection guarantees one `ordered` report at rank 0, with source length 0. Bind it with one credit now. Its `loop.source.errorPosition` waits. Save the field, close the cursor and issue `repair(s)` before settling K.

| K | Captured `ordered` report | Saved `errorPosition` | Repaired s |
| --- | --- | --- | --- |
| 0 | Rejection E alone | `undefined` | `[]` |
| 1 | Structural E and rejection E, reported once | 0 | `[E]` |
| Failure F | The gap survives with local F, plus the rejection | 0 | `[compound(E,F)]` |

Without the rejected write, K = 0 permits empty exhaustion, so even the binding must wait. On a fresh run with the rejection and a decided K, no field waits on a cursor pull or repair.

**Terminal control.** Start with `u = [0]`, issue `u.splice!(badG,0,"lost")` then `u.pop!()` and form `a = [7].concat(u)`. The indexed length is 1 and G occupies gap 1. Reject `a[100] = 9` with R, capture old, then append T.

| Version | `ordered` loop | After shallow repair on that version |
| --- | --- | --- |
| old | `7, compound(G,R)` | `[7,G]` |
| after append | `7,T,compound(G,R)` | `[7,T,G]` |

Repeat with a shared leaf. Both versions have one terminal whose `loop.source.errorPosition` is 1. Only its rank changes. A full drain before repair transfers G with the batch and leaves R alone on the emptied receiver. The `prefix` loop over either version gives 7 then compound(G,R). The appended T lies beyond the first loss. Complete refusal owes G alone. Whole native export of old owes both.

**Typed skip control.** On clean `[A,B]`, `splice!(K | int,0,X)` gives three loop items and separates identity before K settles. A skip gives A,B,E. With two inserted items a success gives four. An existing rejection combines with a new one, so the three-item proof need not hold. An ordinary failed start gives A,B,E too, with position 0. Only its unplaced cause can be stored by repair.

## Failed final key

An ordinarily failed key can affect **each** reachable position. Commit a single layout using the ordinary D7 write Error at each one. Retain just the independently owed causes, pending diagnostic inputs and surviving structural roles under D9 and D27. Discard the old data as a repair target. No per-position restoration overlay, alternative assignment history or growth is needed. Record the [separate rejection](#decide-the-write-once) wherever a miss is possible.

```js
a = ["A", badF]
a[badE] = 9
old = a
a[0] = "X"
a.push!("T")
repair(a)                 // ["X", compound(E,F), "T"]
```

Before repair the loop gives X, compound(E,F), T, E. Repair acknowledges the terminal E. The middle still owes both causes. `old` still owes E at 0, E and F at 1 and the terminal E. A second failed key adds its cause on its then-current destinations and independently follows the rejection rule. Merge compatible evidence without losing uses.

On fresh `["A","B"]` compare these failures. Each leaves `[E,E]` after shallow repair. The terminal item can share the same diagnostic leaf as the cells. Count each delivery. Deduplicate only within an Error collection.

| Failed operation | Full loop before repair | After overwriting both cells with X instead of repairing |
| --- | --- | --- |
| `a[badE] = 9` or `a.setAt!(badE,9)` | E, E, E | X, X, E. Repair then clears the terminal E. |
| `delete a[badE]` or `a.deleteAt!(badE)` | E, E | X, X |
| `a.fillCount!(9,badE,1)` | E, E | X, X |

The direct method results follow [D31](array-method-additions.md#issuance-and-results). A known hit storing a failed payload puts that payload only at the selected position. No receiver rejection arises from the payload.

### Positions and consumers

1. A failed assignment creates a present Error even over a hole. If an earlier flagged occupant can survive, collect the flag’s cause and the independently owed Errors of its retained value under [D9](array-recovery.md#error-references). The new Error cell carries no repairable flag. A surviving structural loss keeps its own refusal causes. The write failure alone does not prevent Complete admission.
2. A point owes the failed write and the old obligations at that point under D9. On an affected position `isPoisoned(a[i])` is true. This alone leaves `isPoisoned(a)` false. A known failure proves `hasError` without a payload wait. Exact answers still need all selected independent causes, including an older pending member that can survive. A point outside n is clean `undefined` absent another blocker. No read of the failed right-hand value is needed. Search follows D19 on these effective positions. Only a surviving eligible match proves a hit.
3. A slice, splice removal, reverse, view change, `copyWithin!` and the counted transfers carry each retained Error cell with its role and diagnostics. Receiver rejections follow their own rule. Truncation clips uses, explicit growth adds clean holes and deletion clears a selected position. Neither repair nor regrowth can revive a discarded occupant.
4. A consumer that needs the damaged value follows its **own** established failure rule at that operation. It cannot invoke a comparator or another host action through a failed dependency. A transfer of an Error slot is different from consuming its root for discovery. `flat(0)` transfers these present Errors. At positive depth a required failed discovery uses D11. Keep its new role and all required D9 causes. A later repair never replays an expansion or an effect.
5. On `a = [[], 1]` a **live** successful `a[K] = 9` gives `a.flat(1).slice(1)` equal to `[1]` at 0 and `[]` at 1. The selector matters even though every slot was present. After a failed key, Scatter instead sees two failed discoveries and the slice keeps the second marker. Repairing a leaves both indexed Errors and cannot change the derived marker. Correct the source positions explicitly and reissue the operation. Include a variant appending 2 to the slice before sorting. The successful branches require different comparator work. No alternative may run speculatively.

**Sparse and flagged controls.** Start with a hole at 0 and B at 1. `a[0].x = 1` puts ordinary flag F over the hole. `hasOwnAt(0)` stays false. On a fresh branch, `repair(a)` leaves F and `repair(a[0])` clears F. Instead follow the failed prefix with `a[badE] = 9`. Position 0 is now present and owes E and F. Both orders of Array and slot repair preserve that Error and presence. Only Array repair clears the terminal E. A subsequent `a[0].x = 1` propagates the blocker without adding another flag. On the original clean hole repeat the assignment failure without F. `slice(0,1)` and `toReversed()` both retain the present E even after repair. Delete the affected position to expose a clean hole. Check the earlier capture independently.

### Live bounds

Use the same assignment rule in each live outcome. Keep the key, eligibility, payload use, effects and diagnostic on the same issued edit. If a live length can still place i either inside or outside, defer only the observations that need that distinction. Each decided branch uses its actual recovered indexed length. A later resize cannot change the old bounds check.

For a front address i on length n test `i < n`. For a signed rear distance t test `t ≤ n`. A failed bracket selector can miss if `n < M`. A failed signed selector can always miss. Apply the [failed final key](#failed-final-key) rule to the positions reachable in that outcome. No gap extends the address space.

For `a = ["A","B"].concat(["C"].slice(0,K))`, issue `r = a.setAt!(2,"X")`. K = 0 gives a miss with direct failure and one rejection. K = 1 gives a hit. An ordinary rejection of K puts one marker at index 2 and the hit replaces it. A is available at 0 throughout. The earlier capture still needs K. The edited Array admits Complete in every case, while the direct result depends on K.

### Repair

Clear the selected placement’s own [scope poison](error-handling.md#repair-ordering) and the reached Array’s rejections in one ordered publication. Preserve indexed Errors, holes, flags, roles and children through that step. Never inspect the elements for Errors to undo. Exact slot repair clears only its own status over current data and applies D3 if that data is itself an Array. Neither repair restores a value replaced by an Error cell. Repair-and-call uses the resulting version.

Apply [D3](array-scatter.md#repair-and-capacity) to the recovered input. Clear rejections even at M. If space permits append all unplaced causes in one ordinary slot, including any independently owed leaf shared with the rejection. Otherwise retain all gaps. Preserve the failed-sort baseline, capacity rules and cause lifetimes. An immediate repeat writes nothing.

For `a.splice!(badE | int,P,"X")` on a clean nonempty Array, a capture made after issuance keeps the new rejection. A repair issued next clears it without waiting for P if no other decision remains. The retained report and direct result still need P for a possible F. A successful retry preserves the old rejection unless explicitly repaired. A vetoed `resize!` cannot clear it. A successful `resize!(0)` can.

## Progress and verification

Once the target Array and authority are established, a pending final key in `a[K] = v` or `delete a[K]` affects only the relevant positions, rejection and prescribed effects. Both commands acknowledge issuance immediately. Use the same predecessor bounds for ready, synchronous and deferred delivery. Preserve [moving occurrences on a miss](array-iteration-views.md#fixed-slots-and-moving-occurrences). Later writes cannot change the meaning of the earlier key.

This rule is confined to the bounded edit. A pending target, wider authority, whole-receiver failure or path selecting a child retains its ordinary protections. Earlier shape changes can still affect a push count. Record paths and external writes retain their existing rules. Only an indexed placement is writable on a logical Array. No path assignment can change `length`, shadow a method or create a `then` property.

Release each input once independent captures, possible selections and D9 diagnostics no longer need it. Clearing a rejection counts as a write. A rejection never creates a parent placement. Test a huge sparse input and repeated repairs with one older snapshot. See [how the kernel routes bounded edits](array-engine-architecture.md#bounded-assignment-and-deletion).

### Required progress

```js
a = ["A", "B"]
a[K] = 9
old = a
a[0] = 7
a.push!("T")
```

| K | Indexed values after the edits | Full loop in logical order | Whole Errors |
| --- | --- | --- | --- |
| 0 | `[7,"B","T"]` | `7,"B","T"` | none |
| 1 | `[7,9,"T"]` | `7,9,"T"` | none |
| 2 | `[7,"B","T"]` | `7,"B","T",R` | bounds R at the old end |
| 100 | `[7,"B","T"]` | `7,"B","T",R` | bounds R |
| rejection E | `[7,E,"T"]` | `7,E,"T",E` | E once |

Before K settles, require `old.length === 2`, `old[2] === undefined`, `old[100] === undefined`, the push count 3, `a.length === 3`, `a[0] === 7`, `a[2] === "T"`, `a.at(-1) === "T"` and `a[100] === undefined`. Check a clean `a.slice(0,1)` through native export. Let that export release K. Whole `hasError`, exact collection, `loopLength()` and the second value can differ. A known earlier independent Error may prove `hasError` sooner. Overwrite both original slots while K is held. All indexed data is now fixed, but a possible bounds rejection still matters for whole queries and the loop. A subsequent repair can clear that use without waiting on an unused payload. Preserve outstanding observations of old. In the failed-key branch even a full fill leaves the terminal E. `a.slice().join(",")` after a full fill depends only on the filled data. On a separate branch repair before filling and verify that the failed position still owes E.

Repeat without `a[0] = 7`. Let the push result or tail read release K. K = 2 remains a miss even after T arrives. The old capture has no position 2. Rejection E gives `[E,E,"T"]` and a rejection on the current owner. With `K | int` the same rejection leaves `["A","B","T"]` and just the rejection. With `K | int(0)` it gives `[9,"B","T"]` and no rejection. Compare `a[0] = P` with a held payload and a known index. The same push count and tail are immediate. A receiver that can still suffer a whole-scope failure is a blocking control.

**Deletion control.** On fresh `["A","B"]` issue `delete a[K]`, capture `old` and append T. Require `old.length === 2`, push count 3, `a.at(-1) === "T"` and export of `a.slice(-1)` as `["T"]` before K settles. Let that export release K. Deleting 0 creates a hole. A late 2 is a miss with no deletion write. Ordinary failure marks the old present positions. If K could name a read-only property, it also records one rejected attempt. After `fill!(0)` the rejection survives until repair. A required skippable failure preserves the old cells and records a rejection. Repeat on two clean holes. An integer-only key is irrelevant by D17. With an unrestricted key, the old slots stay absent and Complete admission is ready. The rejection, whole queries and identity can still depend on K. Deliver `"length"` or `"push"` to report `PropertyValidation` and leave T intact. The tail projection also releases K after assignment, even on a possible bounds rejection and without overwriting any earlier cell. A full native export still needs any applicable rejection.

**Independent causes.** Replace B by a pending old value and 9 by a pending payload. After the overwrite of 0, K = 1 discards the old value on the current receiver. K = 0 or 100 cannot require the payload on that receiver. Rejection E also discards the payload, proves `hasError` true immediately and still needs the old value for exact collection. Check opposite settlement orders and a permanently held discarded input. As a control let the old value already be Error F and the payload Error V. With K held, every outcome leaves F or V, so the Boolean is true before the exact set is known.

On `[]` with K held every destination fails. `hasError` is true, length is 0, `loopLength()` is 1 and one report is guaranteed. Its payload can wait for the cause. Compare a held key on one slot. Separately use `a = [0].concat([1].slice(0,P))`, then `a[1] = 9`. P = 0 leaves one slot and a terminal rejection. P = 1 leaves two slots. A failed P leaves a second position whose marking the assignment replaces. `a.loopLength()` is 2 at issuance. `a.length`, `a[1]` and `hasError(a)` can still differ. An unconstrained exact resize instead admits more than these lengths.

### Verification by phase

- **Phase 0 and L0.** Preserve the incumbent trace for held assignment and deletion before append, a held key at the old end, a rejected key and a held payload before replacing the old growth expectations in the catalogue. Use an ordinary sparse JavaScript Array with an explicit bounds check, ordinary positioned Errors and an independent list of rejected attempts, including skipped mutations. Keep snapshots. Evaluate all-ready operations forwards. Enumerate small lengths through a reduced M (use M ≥ 2 when testing failed keys), holes, present `undefined`, shared causes, multiple failed keys, old pending members, repeated corrections and each temporal order. Use valid in-bounds JavaScript as the reference for ordinary edits. Test numeric and canonical string keys at 0, n − 1, n, M − 1 and invalid M, `length` and method names in every spelling, and held, invalid and rejected keys and values. Check result, effect, identity and timing separately. Never derive a settled failure by enumerating target histories.
- **Gate A.** In the existing edit/publication and recovery groups run the held assignment and deletion programs above and the empty rejection with a shared ordinary terminal cause. Verify real kernel routing, release by the push or healthy projection, the old end versus the appended item, refusal of full native export before repair, independent publication and old-version retention. No new spike group.
- **Phases 4 and 5.** Test `copyWithin!` overlap, reverse, pop, deletion, truncation and regrowth, positive and zero-depth `flat`, a nested child, a failed sort and explicit view changes. Pair a terminal D26 cause with a distinct or identical rejection. Append, reverse, take `slice()`, drain, repair and check both owners. Verify a structural Error remains after clearing only a rejected attempt. Compare live lengths with guaranteed, conditional and impossible addresses. Check Complete admission, prefix terminal aggregation, early exit, sparse M, M − 1, real overflow by insertion and operation-local `InvalidArrayLength`. Inject a whole gate, restored former occupant, lost rejection, premature host call and spurious inserted slot.
- **Work and lifetime.** At N and 2N on a fixed small graph measure held keys later superseded, repeated failed selectors, repeated bounds failures and vetoes, old versions and repeated repairs. Count source visits, wakeups, retained causes and pending payload uses separately. Aggregate causes with sharing and release obsolete uses at last access. No extra table per numerical address, repeated copying of accumulated causes, scan of a large hole run, per-covered-cell subscription, traversal of spent history or replay of an old command. Exercise retirement and re-entry, including an unformatted diagnostic and a never-settling discarded payload.
- **Integration.** Cover default and broader scopes, broken prefixes and mutable entry, aliases and parent edges, capture versus visible lookup, shared input settlement, deep queries, calling native code and repair-and-call. Migrate the contracts and fixtures listed in [Prompt 1](array-rewrite-plan-claude.md#11-goal-prompts) with the corresponding cutover. An incumbent test demonstrating growth records the old behavior only.
