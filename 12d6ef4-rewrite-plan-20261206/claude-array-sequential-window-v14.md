# Sequential and Complete failure model: one uncertainty window

Item 5 of §10.5 in [the rewrite plan](array-rewrite-plan-claude.md).

**Decided on 7 December:** D1–D12 (§10). Complete uses the same rules as Sequential (D8). Unordered keeps its fallbacks, turns today's whole-Array cases into Error cells (D7), and reads a window as its prefix and one Error cell (D4). No Error is lost, in any mode (D9), and each operation creates at most one new Error, shared by every cell it makes uncertain (D10). A missing contribution of unknown count, such as a skipped loop body, leaves a window (D11), and the capacity tail keeps the Errors of the values past the limit (D12).

**Decided on 8 December:** a loop body receives every one-slot Error as an Error item, and only a window stops a loop (D13). A Complete loop over a window runs no body; it fails, and `hasError` answers true, as soon as no earlier operation can remove the window (D14). A write or edit at a position that certainly exists keeps its value: the cells it skips become Error cells, and the window starts after it (D15).

Every rule in §4 was checked against a possible-worlds model (§11).

## 1. The model in brief

In Sequential and Complete mode, a failure can make the number of some elements, or their positions, unknowable. Examples are a rejected `splice` start or deletion count, a rejected `concat` part, a rejected `flat` depth, rejected `slice` bounds, and a loop body that was skipped at a window, or failed before its count was known, while it was pushing into the Array (D11). Each Array has at most one uncertainty window:

```text
[ known prefix | window | known suffix ]
  read from the front     read from the end
```

- A prefix cell has a known front index (`a[i]`). A suffix cell has a known index from the end (`at(-1)`, `pop`).
- **The window's width is always unknown.** When a failure leaves the count known, there is no window. Each cell whose content became uncertain is an Error cell at its known position instead.
- A read inside the window, or from the front anywhere past the prefix, returns the window's Error. So does `length`.
- `reverse` swaps the prefix and the suffix.
- **The window stores no cells.** A cell that joins it is gone: operations on the window are uncertain, so they may have moved, overwritten or erased it. The window keeps only its compound Error, which holds every Error that fell inside it (§3.3).
- **A write past the prefix keeps its value (D15).** At a position the Array certainly has, or that the write creates, the cells it skips become Error cells and the window starts after it. So `a[4] = 1; a[3] = 1` gives the same Array as `a[3] = 1; a[4] = 1`.
- **The suffix has positions only from the end.** Anything that needs a front index treats its cells like window cells. Repair keeps only the prefix (D3), and Unordered reads the window as the last element of a stream (D4).
- **Sequential and Complete share these rules (D8).** Complete differs only in pacing: it hands out a whole Array, to a lookup or to iteration, only once the Array's layout is decided. Reads into the Array do not wait for that. "Sequential" in §2–§8 covers both modes. Unordered has no window (§3.5).
- **Only a window stops a loop (D13, D14).** Every one-slot Error, such as an Error cell, reaches the loop body as an Error item, in every mode. At a window, Sequential stops after the prefix, and a Complete loop runs no body (§4.4).

## 2. What today's flags do

Today the fallback fixes the count. Each survivor whose intended position was lost gets its own repairable flag, and later appends are healthy at their fallback positions (poison-policy-plan.md, "Ordered and irreversible fallback"; spec §4, step 2). Probe24 shows the current kernel in Sequential mode:

| Step | Today (probe24) | Window model |
| --- | --- | --- |
| `a = [1,2,3].concat(rejected, [5,6])` | `[1,2,3,marker,5⚑,6⚑]`, length 6 | `[1,2,3 │ window │ 5,6]`, length Error |
| `a.at(-1)` | Error (flag on 6) | 6 |
| `a.push!(7)`, then `a[6]` | push returns 7; `a[6]` is 7 at its fallback index | push returns Error (length unknown); `a[6]` Error; `at(-1)` is 7 |
| `a.reverse!()`, then `a[0]`, `a[1]`, `a[2]` | 7, Error, Error (the flags moved with 6 and 5) | 7, 6, 5 |
| `["A","B","C","D"].splice!(1, rejected)` | `[A,E,E,E]`, length 4 | `[A │ window]`, length Error |

The flags lose information:

- **They ignore direction.** 5 and 6 lost their front indexes but kept their positions from the end.
- **They present the fallback count as fact.** 7 gets index 6 only because the marker counts as one cell.

They also need one repair per cell, and a flag on a lost hole makes a flagged hole.

## 3. The model

### 3.1 One window, never split

An edit anchored at the front changes nothing before its start. An edit anchored at the end changes nothing after its deletion. So every failure leaves a known prefix and a known suffix, with the uncertain cells between them.

- **New uncertainty joins the existing window.** A cell between two uncertain runs is absorbed, so the result is again one window.
- **Merging two windows loses nothing.** A cell between them has neither a front index nor an index from the end.
- **Cells after the last window are never absorbed by a merge.** Their positions count from the end, whatever the windows' widths.

### 3.2 What creates or widens the window

Sequential and Complete create windows. Unordered substitutes its fallback for a failed control (§3.5).

| Failure | Effect |
| --- | --- |
| Changes the count: failed deletion count, failed start with a deletion, failed `flat` depth where the nested width varies, failed `slice` bounds | A window |
| A contribution of unknown count is missing (D11): a failed `concat` part or nested `flat` expansion, a `flat(Infinity)` edge that closes a cycle, a loop body skipped at a window or failed before its count was known, a failed push-only entry or open producer | A window at the contribution's position. Unordered leaves one marker there instead. |
| Moves guaranteed survivors, count unchanged: `splice(failedStart, 0, X)` | No window. Every position the start could select becomes an Error cell; with no bounds on the start, every cell does. |
| A failure whose region covers the window and cells around it, for example `splice(1, failedCount)` on `[1,2 │ window │ 9]` | One window over the whole region: `[1 │ window]`. Cells 2 and 9 and the old window are absorbed. |
| An edit or write past the prefix or before the suffix (§4) | At a position that certainly exists, the cells it skips become Error cells and it keeps its value (D15). Otherwise the cells whose position becomes unknown join the window. |
| Today's whole-Array cases on an existing Array (§7, D6) | A failed `length` or key: a window over everything. A failed `delete` key, `sort` or `toSorted`, or `with(failedIndex)`: every cell becomes an Error cell. |
| Uncertain content at known positions: failed `fill` or `copyWithin` bounds, a `flat` contribution of fixed width | Error cells at those positions, as today, but holding §3.3's members, in every mode (D9, D10) |
| A stored Error value, a rejected payload, or a failed write to one cell | Unchanged: an Error in that cell |
| Capacity | Positions past the native limit are tail cells that share one Error: the tail cause and the Errors of every value past the limit (D12). A window never pushes known cells past the limit. |

**Error cells** are structural Errors at known positions. All the Error cells that one operation makes hold one shared Error: the operation's cause, if it failed, and the Errors of every value that may be in any of them (§3.3, D10). Reads return it, a write replaces the cell, and the Array keeps its length.

**Missing contributions (D11).** A loop body, a push-only entry or an open producer can add any number of cells, and so can a `concat` part or a nested `flat` expansion. When such a contribution is skipped at a window or fails before its count is known, Sequential and Complete put a window at its position, holding the failure's cause. Later pushes extend the suffix, and the lengths they return read the window's Error.

- A loop body runs for every one-slot Error in its source and receives it as an Error item (D13). So a loop that pushes its item copies `[A, E, B]` as `[A, E, B]` in every mode, whether E is a stored Error, an Error cell or an Unordered marker.
- A body that pushes only the items that pass a test leaves a window for E in a Sequential or Complete target: the test fails on E, so that body may have pushed zero items or one. The target gets `[A │ window │ B]`, and an Unordered target gets `[A, marker, B]`.
- Bodies are skipped only at a window in the source. Over `[A │ window │ B]`, a Sequential loop runs the body for A and stops, leaving `[A │ window]` in a Sequential target. A Complete loop runs no body and leaves a window (D14). An Unordered Chain reads the source as `[A, Error]` (D4) and runs both bodies.
- Today a streaming target gets one marker cell for each missing contribution, which presents a count of one as fact, as positional flags did (§2), and a Complete target fails as a whole (poison-policy-plan.md §6). Unordered targets keep the marker: like Unordered's other fallbacks, it claims a fallback position by design (§3.5).

**The capacity tail (D12).** Positions past the native length limit hold no data. They are tail cells that share one Error: the tail cause, inherited from the first input that brings a tail into the output, otherwise the producing operation's capacity Error, combined with the Errors of every value that some outcome puts past the limit (D9). The shared Error refers to those values' Errors instead of copying them (D10). An operation that puts nothing new past the limit reuses it, so an operation that writes nothing retags no tail cell. Plan item 3, before D12, kept only the tail cause, so an Error that moved past the limit was lost.

### 3.3 State and the window's Error (D2)

The state is:

- `f`, the number of prefix cells;
- `b`, the number of suffix cells;
- the window's compound Error.

**Nothing else is stored.** When a cell joins the window, its value is dropped unless the compound needs it. The compound keeps a value that is an Error, contains one, or is still pending; a pending value is dropped once it settles healthy.

**The compound** holds the cause of every failure that created or widened the window, and the Errors of every value that may be inside it, including nested ones. Errors in prefix and suffix cells stay in those cells.

**No Error is lost (D9).** A value is a member of a window or Error cell if some outcome puts it at one of its positions. A value that every outcome deletes or overwrites is gone, with its Errors. A cell with its own flag, from a kernel path or scope failure (§7), counts with its flag's cause and its retained value's Errors; once its position is uncertain, the flag is gone, since a window or Error cell has no repairable status. Examples on `[A,B,C │ window │ Z]`:

- `slice(1, 4)` gives `[B, C, Error]`. The Error holds the window's compound and Z's Errors, because with an empty window the third cell is Z.
- `fill!(v, failedStart)` turns every cell it may cover into an Error cell, because each keeps its value or takes v. They share one Error holding the cause, v's Errors and the old Errors of those cells.
- `splice!(-4, 3)` on `[window │ x, y]` keeps y's Errors in the window, but not x's: x is deleted in every outcome.

Members are found by the same coordinate tests that decide the layout. They are the old window plus a few runs of prefix cells, suffix cells, old cells and inserted items, and the Errors over a run are a range question, so no cell is visited one by one. Members need not be adjacent: in the last example the window and y belong, but x, between them, does not. The checker computes the exact members of every window and Error cell (§11).

**One Error per origin (D10).** Every Error is created once, where it first occurs, and afterwards travels only by reference. No cell, window, copy or direct result wraps an existing Error again.

- **One new Error per operation, at most.** An operation that makes cells uncertain creates one shared Error: its own cause, if it failed, combined with every Error that may be in any of the Error cells it makes. All those cells hold that one object. If the operation also widens the window, the window's compound gains that same object.
- **Reuse when nothing joins.** When no member adds an Error, the existing object is reused. Error cells whose only member is the cause hold the cause itself. A copy whose Error cells take only the window's compound holds that compound.
- **The direct result** of a failed operation is its cause, which is the same object inside the shared Error.
- **Collection** deduplicates leaves, so `getErrors` lists each Error once.

Today's code already shares one object per failure: the Error cells and the direct result are the same object, and `getErrors` reports one leaf (probe28).

**The cost of sharing.** Nothing is repeated: collection deduplicates, so every report lists each Error once. But a read of one Error cell returns the operation's whole shared Error. Take `[1, E1, 3, E2].fill!("V", rejectedStart)`: all four cells share {cause, E1, E2}.

- **Attribution.** `a[0]` reports E1 and E2, although in every outcome `a[0]` is 1 or "V". Exact attribution would report only the cause for `a[0]`, and the cause and E1 for `a[1]`. `getErrors(a)` is exact either way.
- **Waiting.** Under D2 a read waits for every pending value that may hold an Error, so a read of `a[0]` also waits for pending values in sibling cells. The later compound with pending children removes this wait.

Both effects happen only after a failure and only on reads of Error cells. Values, which cells are Errors, `hasError` (true at once), the whole-Array report and the success path are unaffected. Exact sets per cell would give almost every cell its own compound, and they grow quadratically when cells may take overlapping runs:

| | Error cells | Exact sets per cell | One shared Error |
| --- | --- | --- | --- |
| `a.length = 9` on `[x0 │ window │ y0..y7]` | 8 | 8 compounds, 44 references | 1 compound, 9 references |
| n suffix cells | n | n(n + 3)/2 references | n + 1 references |
| All checked cases with 2 or more Error cells | 70,867 | 65,430 distinct compounds | one per operation |

**Growth over many failures.** A shared Error refers to earlier compounds instead of copying their leaves. It is flattened into AGENTS.md's leaf-only compound only when read, once per object. A run of m failures on one Array then costs O(m) until something reads the result, not O(m²); a read costs the size of what it returns.

**Reads return the whole compound.** A read inside the window, a front read past the prefix, and `length` all return it.

- While an absorbed value is pending, the read waits for it, so the answer does not depend on settlement order.
- A value that never settles makes the read wait forever. AGENTS.md allows that for a required dependency.
- `hasError` is `true` at once. `getErrors` returns the same compound.
- **Later improvement.** A compound whose children may still be pending would let a read fail at once while the details resolve. It is recorded in plan item 5 as later work.

The compound holds one cause per failure merged into the window, and collection deduplicates repeated causes as usual. Removing the window drops its compound.

### 3.4 Pending controls

While a control is pending, Sequential publishes a fact only if it holds when the control succeeds and also under the window rule if it fails. That is AGENTS.md's "availability and failure share one contract". On failure the pending region freezes into the window; the engine already keeps end-relative coordinates for pending lengths (spec §3).

- **Earlier answers.** Suffix reads after a pending `concat` part or deletion count publish at once; today they wait, because a failure would flag them.
- **Writes read back at once.** A cell written past a pending count change reads its value at once, as today, because the write keeps it in every outcome (D15).

### 3.5 Other modes

**Unordered needs no window.** Its contract already fixes every position and count after a failure by a fallback:

- survivors stay healthy at deterministic fallback positions;
- a failed deletion count deletes nothing, and the candidates whose survival is uncertain become structural Errors;
- a failed part leaves one marker.

(poison-policy-plan.md: the mode table at the top, "Out-of-order stream mode", and "Failure categories and fallback layouts".)

AGENTS.md records this as an accepted exception: "Once a position-only failure selects a specified fallback, its coordinates become current." The window exists so that Sequential never claims a position that an all-ready run might not have. Unordered claims fallback positions by design, so a window would protect nothing there. Unordered would need one only if it had to report true lengths or positions after a failure, and that would be a contract change.

**Repair in Unordered.** Today a regional failure in Unordered leaves no repairable status:

- survivors are healthy at their fallback positions;
- uncertain cells are permanent structural Errors, which scripts overwrite or delete like any other cell.

Repair applies only to a whole-Array failure, where it restores the retained data (poison-policy-plan.md, "Whole-Array failure and ordered repair"). A window in Unordered would add only a repair that truncates to the prefix. Unordered already keeps everything after the failure readable.

**Lookups in Unordered.** Unordered never waits for the Array to be complete.

- `a[3]` waits only for earlier pending edits that could move or replace index 3, and after a failure the fallback fixes index 3.
- After a regional failure, writes such as `a[3] = 1` or `a.length = lastGoodSize` work at once.
- Today a pending operation that could fail the whole Array (a `length` or key write, or a `sort`) also gates every access (poison-policy-plan.md, "In a streaming mode, an operation with exclusively regional failure leaves unrelated positions eligible"). D7 removes that gate (§7).

**Complete uses the window too (D8).** Today Complete keeps atomic failure: a failed mutation commits nothing, and the Array keeps its old data under a whole-Array status until repair. No position is lost, but every access waits while an earlier control could still fail, even for cells that no outcome changes (poison-policy-plan.md, "Complete access gate", whose example is `[A,B,C,D]; a!.splice(2, pendingCount, X)`). Every run pays that wait, including the successful ones, while failures are rare. Probe25 (§11) shows it on the current kernel:

| `a = [A,B,C]`, P pending | Complete today | Sequential and Unordered today | Complete with the window |
| --- | --- | --- | --- |
| `a.splice!(1, P); a[0]` | waits for P | A | A |
| the same, then `a[0] = "z"; a[0]` | waits for P | z | z |
| `x = a.concat(P, [5]); x[0]` | waits for P | A | A |
| `a.push!(P); a[0]` | A | A | A |
| `a.splice!(1, P); b = a` (the whole Array) | waits for P | delivered | waits for P |

A pending payload gates nothing in any mode; only pending controls do. When P rejects in the first row, repair gives back `[A,B,C]` in Complete today, and `[A]` with the window.

So Complete has no failure rules of its own:

- a failed control gives a window or Error cells, exactly as in Sequential, for mutations and copies;
- D6's rows apply;
- a missing contribution leaves a window, as in Sequential (D11). Today it fails the whole target (poison-policy-plan.md §6);
- capacity follows plan item 3 and D12: positions past the native limit read the tail's shared Error. Today Complete fails every new Array over the limit instead, so a lookup on a result with a pending part would still wait for that part's length to rule out overflow;
- whole-Array failure remains only where §7 keeps it in every mode.

**What Complete keeps: whole Arrays are handed out complete.** A Complete Chain hands out a whole Array only once no pending control can change its layout. Probe26 (§11) shows that today's handoff already waits like this.

- **Handing out the whole Array waits.** This covers a lookup whose path ends at the Array, an expression whose value is the Array, and iteration. The receiver gets a decided value, so there is nothing left to stream. If the Array has a window, a Sequential or Complete receiver keeps it, and an Unordered receiver reads the prefix, then the window's Error (D4).
- **A Complete loop starts only on a decided layout (D14).** It runs its bodies once no pending control can change the layout. If the layout has a window, it runs no body and fails with the window's Error. It decides that as soon as the window is certain (§5), even while other operations are still pending. Error cells, markers and stored Errors are delivered as Error items (D13). The cost is concurrency: no body runs before the layout is decided.
- **Reads into the Array do not wait.** `a[i]`, `at`, searches and other observations answer as soon as their own answer is decided. That is D8's gain.
- **A result that is an Array is handed out when its own layout is decided,** which can be earlier than its source's. Take `a = [A,B,C]` with `a.splice!(1, P)` pending. `a.slice(0, 1)` is `[A]` at once. `a.slice(0, 2)` waits for P, and if P fails it is `[A │ window]`. A removed Array follows the same rule. A partly known result is an ordinary windowed Array (§4.3).
- **Values may still be pending.** "Decided" concerns the layout, as today: `[P, B]` is handed out at once, and a reader waits only for the values it reads.
- **The reading Chain's mode applies.** A record handed out by a Complete Chain does not wait for the Arrays inside it: the work bounds forbid walking it to find them. Such a nested Array follows the mode of whichever Chain later reads it. Today the Complete gate travels with a nested Array, because it is a pending version on its placement. Under D8 no failure blocks the Array, so there is no gate left to carry, and the values are the same in every mode; only the timing differs.

**What it costs:**

- **Repair keeps the prefix** (D3). Today it gives back the whole Array.
- **Complete Arrays are no longer atomic.** Records and class instances keep atomic managed mutation (AGENTS.md, Managed Methods). A script that wants old data back after a failure has `guard`, which restores its selected region on failure (poison-policy-plan.md, "Cascada mode selection").
- **Contract revisions** to poison-policy-plan.md's Complete sections, iterate-plan.md's three Complete sections and AGENTS.md's whole-scope sentence (§9).

**Rejected: keep the old data and block only the window's reads.** That would keep full repair, but the two models disagree on the failed operation itself. Complete commits nothing, while Sequential's rules publish the operation's known effects: `[A,B,C].splice!(1, failedCount, "x")` gives `[A, x │ window]`, yet Complete's retained data still has B at index 1. It would need its own window-creation rules, hidden cells kept and updated under the window, and a second repair rule. Copies have no old data, so they would need the window anyway. That is a second failure model for a rare event.

**Reading a window from Unordered (D4).** An Unordered Chain reads a Sequential or Complete Array as the stream it is: the prefix, then one Error cell holding the window's compound as the last element. The suffix is dropped, because its cells have no front index. For example, `[1,2,3 │ window │ 5,6]` reads as `[1,2,3, Error]`. Sequential and Complete share the window, so a value moving between them keeps it unchanged.

- **The suffix's Errors (D9).** The Error cell also holds the Errors of the dropped suffix cells, so none is lost. With a healthy suffix it is the window's compound itself (D10). Added on 8 December.
- **When the rendering applies.** It applies when the other Chain reads, not when the value arrives. Converting on arrival would need a walk over nested values to find windowed Arrays inside records, and the work bounds forbid that walk.
- **Identity.** The value keeps its identity until the reading Chain writes to it. That write is a copy-on-write, and the copy holds the rendering as ordinary cells.
- **Pending.** While a control that could create a window is pending, the reader gets the prefix at once. The rest waits for the control: on success it is the full Array, and on failure it is the Error cell.
- **A Sequential or Complete reader of the result** sees the Error cell at a known position, and its iteration delivers it as an Error item (D13).

## 4. Operations

### 4.0 Notation and coordinates

- F is the prefix, with f cells, and B is the suffix, with b cells.
- `items` are the inserted values.
- A front coordinate i is **resolved** when i ≤ f, and **clamp-safe** when i ≤ f + b: the Array certainly has every cell before it, and the cell at i itself when i < f + b.
- A back offset t counts cells from the end: `at(-t)`, or `splice(-t, …)`.
  - It is **resolved** when t ≤ b.
  - It is **clamp-safe** when t ≤ f + b: the Array certainly has that many cells, so the position does not clamp to index 0.
  - Beyond f + b the position may clamp to 0, and is then unknown from both ends.

A cell that joins the window brings every cell between it and the window, so the window stays one run.

**The split (D15).** A write or edit at a clamp-safe front coordinate s > f first splits the window at s:

- the positions f to s − 1 certainly exist, so they become Error cells, sharing the operation's one Error (D10);
- the suffix loses its first s − f cells, which may lie among them;
- the window starts at s, and the operation applies at the prefix's end.

Assignment splits at any index, because it creates its position. From the end, a split at a clamp-safe back offset t > b is the mirror: the cells from back offset b to t − 1 become Error cells at the front of the suffix, and the prefix keeps its first f + b − t cells. A split moves the window but never removes it. The tables below give the combined results, and the checker finds that none loses a fact the rules before D15 reported (§11).

**An Array without a window** follows native rules. Its Error cells (§3.2) are cells like any other.

**With a window**, use the tables below. "Ordinary" means native semantics inside F or B.

There is one operator: a splice over coordinates anchored at either end. It comes in two forms, width-changing (the splice family) and width-preserving (assignment, `delete`, `fill`, `copyWithin`, `with`).

### 4.1 Width-changing edits

A count **reaches the end** when it is omitted or `Infinity`, or when it is at least the number of cells that can follow the start. That number is t for a start t from the end, and the length for a failed start in an Array without a window. Such a count acts as an omitted one. In the failed-control rows, a start in an Array without a window means its absolute index.

`splice(s, d, items)` with s ≥ 0:

| Case | Result |
| --- | --- |
| s + d ≤ f | Ordinary inside F |
| To the end, s ≤ f | F[0:s] + items. The window is gone and the length is known again. |
| To the end, f < s ≤ f + b | F, then s − f Error cells, then items. The window is gone and the length is known again. |
| To the end, s > f + b | F, window, items as the new suffix |
| s ≤ f < s + d (spans into the window) | F[0:s] + items, window, B without its first s + d − f cells |
| f < s ≤ f + b | F, then s − f Error cells, then the items, window, B without its first s + d − f cells (D15) |
| s > f + b | F, window; B and the items join the window |

`splice(-t, d, items)` (deletion runs toward the end):

| Case | Result |
| --- | --- |
| t ≤ b | Ordinary inside B |
| b < t ≤ f + b, to the end | The first f + b − t cells of F, window, items as the suffix |
| b < t ≤ f + b, d given; r = t − d | The first f + b − t cells of F, then the window, then the items followed by the last r cells of B. If r > b, r − b Error cells come before B (D15). |
| t > f + b | Everything joins the window. To the end, the items become the suffix. |

Failed controls:

| Case | Result |
| --- | --- |
| Start failed, d = 0, no window | Every cell becomes an Error cell; the length grows by the number of items. With no items the call changes nothing. |
| Start failed, any other case | Everything joins a window. To the end, the items become the suffix. |
| d failed, front start s ≤ f | F[0:s] + items, then a window, with no suffix |
| d failed, start at the end of an Array without a window | An ordinary append |
| d failed, any other start | F, then a window. A start t > b from the end keeps only the first f + b − t cells of F, none when t ≥ f + b. |

Derived methods:

- **`push(items)`** extends the suffix. **`unshift(items)`** extends the prefix. Both return the new length, which is the window's Error; the receiver still changes.
- **`pop()`** removes the last suffix cell when b ≥ 1. When b = 0, the prefix's last cell joins the window, because it may be the cell removed, and `pop` returns the window's compound extended by that cell's Errors (§3.3). The extended Error is also the window's new compound. **`shift()`** is the mirror.
- **`length = n`** with n ≤ f truncates and removes the window. With n > f, the result is F followed by n − f Error cells, and the window is gone.
- **`reverse()`** swaps F and B, each reversed. **`toSpliced`** and **`toReversed`** are copy forms of the rules above.
- **`splice`'s removed Array** is the deleted range, copied by `slice`'s rules (§4.3): `slice(s, s + d)` for a front start. For a start t from the end it is `slice(-t, -t + d)`, or `slice(-t)` when d ≥ t, as long as t ≤ f + b. A larger t may clamp to index 0:
  - deleting to the end gives a window followed by the whole suffix, which is deleted in every outcome;
  - a count d ≤ f + b gives d Error cells, since d cells are deleted in every outcome;
  - any other count gives a window.

  With d = 0 the removed Array is empty. With a failed start or count it is the failure's Error. The checker finds this rule exact (§11).

### 4.2 Width-preserving writes

Positions do not move. A write at a position that certainly exists keeps its value (D15). A write whose position may not exist joins the window (§8).

- **`a[i] = v`.** With i < f the write is ordinary. With i = f, v joins the prefix and the suffix loses its first cell, because the window may be empty and the write may have hit that cell. With i > f, the cells from f to i − 1 become Error cells and v follows them in the prefix (D15): the write makes the length at least i + 1, so all those positions exist. The suffix loses its first i − f + 1 cells, which the write may have overwritten or skipped.
- **`delete a[i]`** follows `a[i] = v` with a hole for v when i < f + b. `delete` never grows the Array, so a larger i may lie past the end: the hole joins the window, and the suffix loses its first i − f + 1 cells.
- **`with(i, v)`** is certainly valid when i < f + b, or −i ≤ f + b. A valid call with i ≥ 0 follows `a[i] = v`. For a valid `with(-t, v)` the suffix is untouched:
  - t ≤ b is ordinary;
  - t = b + 1 adds v to the front of the suffix and removes the last prefix cell;
  - a larger t keeps the first f + b − t prefix cells, and v, then t − b − 1 Error cells, join the front of the suffix (D15).

  Otherwise its validity depends on the window, so the copy is a window over everything, as for a failed index (§7).
- **`fill(v, s, e)`**, including ranges that span the window such as `fill(v, 1, -1)`. A cell takes v if every possible width puts it in range, keeps its value if none does, and joins the window otherwise. When e is a front index and s is omitted or a front index, the window is first split at the smaller of e and f + b; when s and e both count from the end, at the smaller of −s and f + b from the end (D15). Other ranges are not split: they run to the end of the Array or mix ends, the same cells cannot be known from both ends, and keeping the suffix reports more. With s or e failed, every cell that some value could cover becomes an Error cell. They share one Error holding the cause, v's Errors and the old Errors of those cells (§3.3). Today's rule, shared with Unordered, keeps only the cause (probe27); D9 changes it in every mode.
- **`copyWithin(t, s, e)`.** A cell keeps its value if no width puts it in the target range. It takes its source if every width covers it and the source is the same known cell for every width. Otherwise it joins the window. It is not split (§8).

### 4.3 Copies

A result that is only partly known needs no extra rule. It is an Array with its own prefix, window and suffix, or with Error cells when its count is known, and every rule here applies to it again. Examples on `[A,B,C │ window │ Z]`:

| Operation | Result |
| --- | --- |
| `slice(1, 3)` | `[B, C]`: wholly inside the prefix |
| `slice(1, 4)` | `[B, C, Error]`: three cells in every outcome; the third may be a window cell or Z, so it holds both's Errors |
| `slice(1, 5)` | `[B, C │ window]`: the count depends on the width |
| `slice(-1)` | `[Z]`: from the end |
| `splice!(1, 3)` | Receiver `[A │ window]`; removed `[B, C, Error]` |
| `copyWithin!(0, 2)` | `[C │ window │ Z]`: cell 0 always takes C, cell 1's source is unknown, and Z is never a target |
| `pop()`, then `pop()` | Z, then the window's Error; the receiver becomes `[A,B │ window]` |

- **`slice(s, e)`.** Ranges use the same "in range for every width" test as `fill`.
  - **Same anchor, clamp-safe.** Both ends are front indexes with e ≤ f + b, or both count from the end with −s ≤ f + b; an omitted end counts from the end. The copy's length is their difference, and the cells that may come from the window become Error cells holding the window's compound plus the Errors of the suffix cells that may land there (§3.3). Example: `slice(-2)` on `[1,2 │ window │ 9]` gives `[Error, 9]`.
  - **Empty for every width.** Same anchor with e ≤ s, an end of 0, or a start t from the end with a front end e ≤ f + b − t. The result is `[]`.
  - **Otherwise** the copy is:
    - the prefix cells that every width puts in range, when the start is a front index;
    - then a window;
    - then the suffix cells that every width puts in range, when the end is omitted or counts from the end.

    Examples: `slice(-5)` on `[1 │ window │ 8,9]` gives `[window │ 8,9]`, and `slice(1, -1)` on `[1,2,3 │ window │ 9]` gives `[2,3 │ window]`.
- **`concat`.** A failed part root contributes a window at its position. Windows merge, and parts without a window extend the suffix.
- **`flat(depth)`.** Nested windows merge as with `concat`. A failed nested expansion, or a `flat(Infinity)` edge that closes a cycle, contributes a window at its position (D11). A failed depth gives a window from the first element whose contribution depends on the depth to the last such element. The cells before and after it stay known, so `[[A,B],C].flat(failed)` gives `[window │ C]`; today it gives `[Error, C⚑]`.
- **`sort!`, `toSorted`.** With a window, every output position depends on the window's unknown values, so the result is a window over everything. A failed comparator on an Array without a window makes every cell an Error cell (§7).

### 4.4 Reads and searches

| Read | Result |
| --- | --- |
| `a[i]`, `at(i)`, i ≥ 0 | i < f: the cell; otherwise the window's Error |
| `at(-t)` | t ≤ b: the cell; otherwise Error |
| `length` | Error |
| `includes(x, from)` | `true` if a cell inside the range for every width matches. If −from ≤ b, the range lies inside the suffix, so no match there gives `false`. Otherwise Error. |
| `indexOf(x, from)` | from < f: a match in F from `from` gives its index, otherwise Error. If −from ≤ b: no match in that suffix range gives −1, and a match gives Error, since its index needs the width. Otherwise Error. |
| `lastIndexOf(x, from)` | from < f: scan back inside F, giving its index or −1. Otherwise Error, since a suffix match's index needs the width. |
| `join`, `toString` | Error |
| Iteration | Sequential delivers F, then stops at the window with its Error. A Complete loop runs no body and fails with the window's Error, as soon as the window is certain (D14, §5). An Unordered Chain reads the prefix and one Error cell (D4) and delivers both, in any order. The suffix is not iterated: it has no front index. In every mode an Error cell, marker or stored Error is delivered as an Error item and does not stop the loop (D13). |
| Loop metadata on a delivered cell, in Sequential | `index` and `first` are known. `length`, `revindex` and `revindex0` read the window's Error. `last` is false, except on the last prefix cell when there is no suffix: the window may be empty, so it reads the window's Error. |
| `hasError`, `getErrors` | `true`, and the compound, as in §3.3 |
| `isPoisoned` | False for the Array itself, which is a healthy value. True for a path whose read returns the window's Error, such as an index past the prefix or `length`. Repair at the Array truncates (§5). |

A read returns the window's compound even where a suffix cell or the last prefix cell may sit (D2). A `slice` copy of that position keeps those cells' Errors as well (§3.3), so a point read and a one-cell copy can name different Errors; they agree on `hasError` and on every healthy value.

### 4.5 Operations indexed from the end

Every controlled method with an end-relative form uses the back coordinates of §4.0:

- `push` and `pop`;
- `at(-t)` and `with(-t, v)`;
- `slice` with negative bounds, and `splice(-t, …)` and `toSpliced(-t, …)`;
- `fill` and `copyWithin` with negative arguments;
- `includes`, `indexOf` and `lastIndexOf` with a negative `fromIndex`, and `lastIndexOf`'s backward scan;
- `reverse` and `toReversed`, which swap the ends;
- `concat`, which keeps the receiver's suffix behind parts without a window, and `flat`, whose trailing non-Array elements stay known.

The controlled method table has no `findLast`, `reduceRight` or `map`. Script arithmetic such as `a[a.length - 1]` fails while there is a window, because `length` is the window's Error; `at(-1)` works.

## 5. Ways out of the window

**The window disappears** through:

- **Truncation.** `a.length = n`, `a.splice!(n)` or `a.splice!(n, Infinity)` with n ≤ f, optionally inserting items.
- **Repair (D3)** at the Array's placement, which truncates to the prefix. If that placement also has its own flag, from a kernel path or scope failure (§7), the same repair clears it.
- **Copies that exclude it.** A `slice` that lies inside the prefix or inside the suffix.
- **Replacing the Array.**

**The window becomes Error cells** when the count is known again: `a.length = n` with n > f, or `a.splice!(s)` with f < s ≤ f + b. A same-anchor, clamp-safe `slice` copy also has Error cells instead of a window.

**The boundary moves** through writes and edits at positions that certainly exist (D15). The prefix grows to the end of the written cells, the cells skipped become Error cells, and the suffix loses the cells that may lie before the written ones. Writes and edits from the end do the mirror. For example, `a[f] = v` adds one cell to the prefix and takes one from the suffix, and `a[f + 2] = v` adds two Error cells and v and takes three.

`unshift` and `push` grow the known regions and leave the window as it is. `shift` and `pop` never empty the window.

**Early answers (D14).** A window is certain at a reader's program position when no earlier unfinished operation can remove it in some outcome. Only the ways out above can: a length write, a `splice!` or `toSpliced` to the end whose front start may be at most f + b, a `slice` whose pending bounds may exclude the window or fix its count, repair and replacement. Every other operation keeps, moves or widens the window: `push`, `unshift`, `pop`, `shift`, writes, `reverse`, `sort`, `fill`, `copyWithin`, other splices and failed controls. Once the window is certain, `hasError` is true and a Complete loop fails without running a body, both at once. The Errors they report can still wait, because an earlier pending operation can add to the compound, as a failed control or a pending value falling into the window does (D2); `getErrors` waits for them.

For example, `a = [1,2,3]; a.splice!(1, P)` with P rejected leaves `[1 │ window]`.

- A pending `a.push!(Q)` leaves the window certain: `hasError(a)` is true and a Complete loop over `a` fails, both at once, while `getErrors(a)` waits for Q.
- A pending `a.length = N` instead makes both wait for N. N ≤ 1 removes the window. A larger N turns it into Error cells, over which the loop runs with Error items (D13).

Scripts cannot learn f or b. They reach the prefix by Sequential iteration, which delivers F before stopping, and the suffix through `at(-k)`, `pop` and `reverse`.

## 6. Spanning and swallowing

These are the cases from your list, gathered from §4.

**Operations that start before the window and end after it:**

- **Deletion runs into the window.** `splice(s, d)` with s ≤ f < s + d. The prefix keeps [0, s) and the items. The suffix loses its first s + d − f cells, because they may be deleted, and the window stays.
- **Deletion to the end** from inside the prefix removes the window and the suffix.
- **Ranges with one end at each side.** `fill(v, s, -t)`, `copyWithin(…, -t)` and `slice(s, -t)` change prefix and suffix cells that are inside the range for every width. The window's cells stay unreadable, and a `slice` keeps the window inside its copy.
- **Edits from the end** delete toward the end, so they reach across the window only by starting inside it. The prefix then keeps its first f + b − t cells, and the suffix keeps the cells behind the deletion. A clamp-safe start keeps the items too, with Error cells for the cells it skips (D15).

**Operations that create a window swallowing the existing one:**

- A failed start or a failed deletion count starting in the prefix covers everything from its start, including the window and the suffix.
- `concat` of two Arrays with windows merges them into one window that also covers the cells between them. The cells after the second window stay known from the end: `[A │ window │ B].concat(failedPart, [C])` gives `[A │ window │ C]`.

## 7. Whole-Array failure

After a whole-Array failure, nothing works through that path, including `push`, `unshift`, `pop` and `shift`, until repair, replacement or deletion (AGENTS.md, "an own-path blocker governs all access"). Explicit repair always works on a blocked path; what the blocker refuses is ordinary writes such as `a.length = lastGoodSize`. After a window or Error cells, `push` and `unshift` add known values. `pop` and `shift` return the known cell at their end, or the window's Error once that end is empty.

**D6, D7 and D8, decided.** Today's whole-Array cases on an existing Array become a window or Error cells in every mode:

| Failure | Sequential and Complete (D6, D8) | Unordered (D7) | Today, in both streaming modes |
| --- | --- | --- | --- |
| `a.length = failed`, or `a[failedKey] = v` | A window over everything; the key may be `length` | The length stays, and every cell becomes an Error cell | Repairable status over the current data (iterate-plan.md, "Assigned length validity") |
| `delete a[failedKey]` | Every cell an Error cell: `delete` keeps positions, and any cell may become the hole | The same | Repairable status over the current data |
| `sort!` with a failed comparator or preparation | Every cell an Error cell: the order is some permutation | The same | Repairable status over the unsorted data |
| `toSorted` with the same failure, `with(failedIndex, v)` | A copy whose every cell is an Error cell | The same | Root Error |

Complete today fails the whole Array in every row.

**Why Unordered changes too (D7).** Today Unordered still gates every access behind a pending `length` or key write or `sort`. Take `a = [B, P, C]; a.sort!(); a.unshift!(x); a[0]`, where P is a pending element. Today `a[0]` waits for P in every mode (probe25), because a failed sort preparation would block the whole Array. With D6–D8 it answers x at once in every mode. A comparator's result must be synchronous (probe25), so only the elements can hold a sort pending.

**The costs:**

- In every mode, repair can no longer give back the old data. After Error cells it has nothing to restore: they are ordinary data, overwritten or deleted like any cell.
- The normative sort contract (iterate-plan.md §13) changes in every mode.
- Unordered needs no window for this.

**Whole-Array failure stays,** in every mode, where nothing about the Array is uncertain or where there is no Array:

- **The receiver value itself is an Error:** a failed Promise, a failed expression, or a failed receiver or ancestor path. There is no Array to hold a window.
- **An operation that certainly failed and changed nothing:** an unsupported method or mode, or a failed authority or category check. The data is known, and repair restores it unchanged.

Both come from outside the Array's own rules: the receiver's value and path, or the kernel's dispatch and scope rules. No Array operation fails an Array as a whole any more. The kernel still flags what its own failures break, in every mode:

- **A scope failure** flags the whole Array when the selected mutation scope is the Array. With scope `a`, a failed `a[0].m(P)` blocks `a[1]` until repair, which restores the retained data; with scope `a[0]`, `a[1]` stays readable (probe30).
- **A path failure** flags the placement it broke, a hole included. After `a = [1]; a[3].x = 1`, the length is 4, `a[3]` reads the path's Error, and repair leaves `[1, hole, hole, hole]` (probe29).

After a window or Error cells, `push`, `unshift`, insertions and writes all work.

**Unordered's regional rules stay** (poison-policy-plan.md §2):

- **A failed start:** the inserted items go to the fallback position, healthy, with no marker. That position is the captured end, or the latest boundary that the start's known bounds allow.
- **A failed part** (`concat`, `flat`): one marker cell where the part would be, and the later cells stay healthy.
- **A failed deletion count:** nothing is deleted, and every cell from the start whose survival is uncertain becomes a structural Error. For example, `[A,B,C].splice!(1, rejected)` gives `[A, Error, Error]`.

## 8. Coarse rules and what they lose (D5, revised by D15)

Two simplifications make the rules coarse:

- **One window per Array.** A known cell between two uncertain runs is absorbed. Storing no cells does not change this, because it is about how many windows are tracked: two windows would be a list of regions, which is per-region status again.
- **No bounds on the window's width.** Every position at or after the window's start is unreachable from the front. The suffix stays reachable from the end, with `at(-k)` and `pop`, and from the front after `reverse`. A new window absorbs every known cell it may overlap.

Two kinds of fact used to be lost. D15 recovers both where the position certainly exists:

1. **A write past the prefix.** On `[1,2 │ window │ 9]`, `a[4] = "v"` puts "v" at index 4 in every outcome. D15 gives `[1,2, E, E, "v" │ window]`: cells 2 and 3 certainly exist with unknown content, and 9 joins the window, because the write may have hit it. Before D15 "v" joined the window too, and `a.splice!(1, pendingCount); a[4] = "v"; a[4]` waited for `pendingCount`; it now reads "v" at once, as today.
2. **An edit that starts inside the window.** On `[1 │ window │ 9]`, `a.splice!(-2, 0, "x")` always puts "x" third from the end. D15 gives `[ │ window │ "x", E, 9]`. Cell 1 still joins the window, because "x" may land before it.

Facts still not reported:

- writes and edits at positions that may not exist: `delete a[i]` with i ≥ f + b, and `splice` starts beyond f + b from either end. Assignment has no such limit, because it creates its position;
- `fill` ranges that run to the end of the Array or mix ends, because the same cells cannot be known from both ends;
- `copyWithin`, which is not split. It could be, as later work: scripts rarely call it.

Two earlier losses are gone:

- **Merged windows of known width.** Error cells now keep every known index.
- **`slice`.** Its "in range for every width" rule (§4.3) keeps the cells that every width puts in range.

Recovering the first two would need width bounds or several uncertain regions, which is per-region status again.

**A write past the prefix still absorbs suffix cells.** It may hit a suffix cell when the window is narrow, so those cells join the window: on `[1,2 │ window │ 9]`, `a[4] = "v"` absorbs 9, because with a window two cells wide 9 sits at index 4. A write whose position may not exist, such as `delete a[i]` with i ≥ f + b, still joins the window, and its value is dropped, so only an Error value adds to the compound. Edits behave the same.

**Failed controls absorb more:**

- a failed count starting inside the window absorbs the whole suffix;
- a failed start absorbs the prefix too, because the start may be 0 (§4.1).

## 9. What changes from today

- **`length`.** After a count-changing failure, `length` and the counts `push` and `unshift` return read the window's Error. Today they read the fallback count.
- **Appends.** An append after a count-changing failure has an unknown front index. Today it is healthy at its fallback index.
- **Writes past a failure** keep their value at their index, as today. The cells between the prefix and the write become Error cells, where today they keep their values behind flags (D15).
- **Lost cells.** Cells inside the window are dropped. A position-only failure turns its cells into Error cells. Today both stay stored at their fallback positions, behind flags.
- **Error contents.** A window or Error cell keeps the Errors of every value that may be in it (§3.3). Today a structural Error keeps only its cause (probe27). The cells one operation makes still share one Error object, as today (D10, probe28).
- **Repair** truncates to the prefix (D3). Today it clears flags one cell at a time.
- **Whole-Array cases.** In Sequential and Complete, a failed `length` or key becomes a window, and a failed `delete` key, `sort`, `toSorted` or `with(failedIndex)` becomes Error cells (D6, D8). In Unordered all of them become Error cells (D7).
- **Complete** uses the Sequential rules (D8). Its lookups no longer wait for earlier controls that cannot change them, a failed Complete mutation commits its known effects, and capacity marks positions past the limit instead of failing the new Array.
- **Unordered** reads a window as the prefix and one Error cell, which also holds the suffix's Errors (D4).
- **Iteration** (D13, D14). Every one-slot Error reaches the loop body as an Error item, in every mode, and only a window stops a loop. Today structural Errors are not delivered as items, and Sequential stops at the first one. A Complete loop over a window runs no body, and fails as soon as the window is certain.
- **Missing contributions** (D11). In Sequential and Complete, a skipped or failed contribution of unknown count leaves a window instead of a marker cell or a whole-target failure. Unordered keeps its marker.
- **Capacity tail** (D12). Every position past the native limit reads one shared Error holding the tail cause and the Errors of the values past the limit, in every mode. Today each position keeps its own cause.
- **What is removed:**
  - positional flags, and the flagged holes they make. A kernel path failure still flags the placement it breaks, a hole included (§7, probe29);
  - the flag on a structural Error;
  - spec §4 step 2;
  - the Sequential "Guaranteed survivor with lost intended position" row of poison-policy-plan.md;
  - the Sequential half of iterate-plan §9's repair sentence;
  - missing-output marker cells in Sequential and Complete targets, and a Complete target's whole-target failure for missing output, with Complete's gate at enter.js:129 (D11);
  - Complete's access gate and its whole-Array classification of failed Array controls;
  - Complete's capacity failure for new Arrays, and its special case for receiving an oversized streaming value;
  - the repairable whole-Array status for today's whole-Array cases, in every mode.
- **What is added:** the window state, the rules in §4, the rendering for Unordered (§3.5), the split (§4.0, D15), and the early answers over a certain window (§5). Unordered keeps its fallback.
- **Docs and tests to revise:**
  - spec §3–§5, and §10's flagged-hole edge cases;
  - iterate-plan §4 (sparse status), §9, "Assigned length validity", §13's sort contract, "Complete mode: strict access", "Complete mode receiving an oversized value" and "Oversized removed result in complete mode";
  - iterate-plan's skip and loop-failure text (one marker per missing contribution, skipped structural Errors, and a Complete target taking the first owed failure), its loop metadata after a window (§4.4), the Complete loop over a window (D14), and its capacity tail rules (D12);
  - poison-policy-plan.md's rule that structural markers are not streamed as ordinary payload Errors, and that Sequential stops at the first structural obstruction (D13);
  - poison-policy-plan.md §1's rule that a receiving Chain cannot reinterpret an earlier producer's issued semantics, which gets D4 as a stated exception;
  - poison-policy-plan.md §6 (markers in Sequential and Complete targets, and a Complete target's flag for missing output), and §7's "not every retained candidate", which D9 contradicts for windows and Error cells;
  - poison-policy-plan's sections on Sequential mode, pure insertion, failed deletion count, ordered fallback, the cross-mode transfer example, and the sort and `with` rows;
  - poison-policy-plan's Complete sections: the mode table, "Complete mode", "Complete access gate", "Tracking complete-mode validity", the sentences that limit contribution-local `concat`/`flat` and the regional fallbacks to the streaming modes, the sort-ownership example, and Complete's structural boundary for iteration. The expression-temporaries example should then contrast Unordered with Sequential, since Complete and Sequential now fail alike;
  - AGENTS.md's "repair never changes data", since repair of a window truncates, and its "Scope Poison and Repair" sentence that limits regional fallback to streaming controlled methods;
  - the plan's own rows that state the old rules (plan §10.5, item 5);
  - wherever a structural Error is said to hold only its cause, in every mode (D9), and the shared-Error rule (D10);
  - the tests that pin positional flags, structural Errors skipped by loops, markers in Sequential and Complete targets, Complete's access gate, Complete capacity failure, per-position tail causes and whole-Array status.

  Prompt 1 applies them with the other decided revisions.

## 10. Decisions

Claude decided D11 and D12 under your rule of 7 December, which covers open items with a clear solution that conforms to the principles and the other contracts; you agreed to both on 8 December. v12 of this doc also reversed D4, which that rule does not cover; v13 restores it.

- **D1. One window, always of unknown width.** Decided on 7 December. A failure that leaves the count known makes Error cells instead (your proposal). The window replaces the positional flags of failed Array controls; kernel path and scope failures still flag their placement (§7, probes 29 and 30).
- **D2. Every Error inside the window is kept in one compound, and reads return all of it.** Decided on 7 December. The window stores no cells. Reads wait for absorbed pending values. A compound with pending children is later work.
- **D3. Repair truncates to the prefix.** Decided on 7 December. Suffix cells have no front index, so they are no more valid than window cells.
- **D4. Unordered reads the prefix, then the window's compound as the last element.** Decided on 7 December. The rendering is applied at read time, and copy-on-write applies on the first write (§3.5). With D8, Complete keeps the window instead. Added on 8 December by Claude, to keep D9: the last element also holds the dropped suffix's Errors.
- **D5. Accept the coarse rules and the two losses in §8.** Decided on 7 December. Writes and edits inside the window join it; only Error values change its compound. They can still absorb suffix cells, and failed controls can absorb more (§8). Revised on 8 December by D15, which recovers both losses where the position certainly exists.
- **D6. Today's whole-Array cases on an existing Array become a window or Error cells in Sequential** (§7). Decided on 7 December. Whole-Array failure stays for an Error receiver and for an operation that certainly failed and changed nothing.
- **D7. The same per-cell rule in Unordered, instead of whole-Array failure** (§7). Decided on 7 December. Repair can no longer restore old data, and the sort contract is revised.
- **D9. No Error is lost, in any mode** (§3.3). Decided on 7 December (your rule). Windows and Error cells keep the Errors of every value that may be in them, in Unordered too. Today a structural Error keeps only its cause, in every mode (probe27). A read of such a cell waits for a pending value that may be in it, as D2 already requires for the window; the later compound with pending children removes that wait.
- **D10. One Error per origin** (§3.3). Decided on 7 December (your rule). Existing Errors travel only by reference, and each operation creates at most one new Error, shared by every cell it makes uncertain, as today's code already does (probe28). Exact sets per cell were rejected: they grow quadratically. The cost, after a failure only: a read of one Error cell reports, and waits for, the Errors and pending values of its sibling cells too. Nothing is repeated, and `getErrors` on the Array stays exact. Exact attribution for cells with a fixed set of possible values (failed `fill`/`copyWithin` bounds, Unordered's failed count) is possible at linear cost, as a second rule; not adopted.
- **D8. Complete uses the Sequential rules, window included** (§3.5). Decided on 7 December, on your argument: whole-Array failure makes every Complete lookup wait for every earlier pending control, on every run, for a rare failure. My recommendation to keep atomic failure is withdrawn. Complete differs from Sequential only in that it hands out a whole Array, to a lookup or to iteration, once the layout is decided; reads into the Array do not wait, and nested Arrays follow the reading Chain's mode (your follow-up). Capacity follows plan item 3 in Complete too.
- **D11. A missing contribution of unknown count leaves a window** (§3.2). Decided on 7 December by Claude; agreed on 8 December, with the loop example corrected by D13. A marker cell presents a count of one as fact, which D1 removed for positional flags, and a Complete whole-target failure is what D8 removed. Unordered keeps its one marker, a fallback position by design. Cascada scripts build Arrays almost entirely with `push` in loops, so this is the common failure path.
- **D12. The capacity tail follows D9** (§3.2). Decided on 7 December by Claude; agreed on 8 December. Like the window, the tail stores no values, only that Error. Plan item 3's tail kept only its cause, so an Error that moved past the limit was lost. The tail's one shared Error now also holds the Errors of the values past the limit, by reference (D10), and is reused when nothing new moves in, so an operation that writes nothing still retags no tail cell.
- **D13. A loop body receives every one-slot Error as an Error item, in every mode** (§4.4). Decided on 8 December. Stored Errors, Error cells, Unordered markers and placements flagged by a kernel path failure all reach the body. Only a window stops a loop, and a whole-Array failure still fails it. Copying an Array with a loop gives the same Array. Today structural Errors are not delivered as items, and Sequential stops at the first one.
- **D14. A Complete loop over a window runs no body, and fails as early as possible** (§3.5, §5). Decided on 8 December; it was item 3 of the 7 December review. The loop starts only on a decided layout. Once no earlier unfinished operation can remove the window, the loop fails with the window's Error, and `hasError` is true, both at once; the Errors reported may still wait for pending members. The cost is concurrency.
- **D15. A write or edit at a position that certainly exists keeps its value** (§4.0, §8). Decided on 8 December: your proposal, in its Error-cell form. The cells it skips become Error cells sharing its one Error, and the window starts after it; from the end, the mirror. Assignment applies it at any index, because it creates its position. Writes at different indexes then give the same Array in either order: before D15, 50 of 1,050 pairs depended on order, and none do now. A write past a pending count change reads back at once, as today. Repair keeps the written values and the gap's Error cells. The checker finds 0 unsound cases, and 1,383 cases with more facts and none with fewer (§11). `copyWithin` is not split.

## 11. Checkers

These are in the plan archive (`cascada-array-audits/12d6ef4-rewrite-plan-20261206/`).

**`probe24-seqwindow.mjs`** checks the edit, write and copy rules of §4.1–§4.3, with D15's split, except `flat` and `sort`.

- **States:**
  - a prefix of 0–3 cells and a suffix of 0–3 cells around a window, tried at every width from 0 to 9;
  - the same with an Error cell at each end;
  - Arrays without a window, with or without 1–2 Error cells in the middle.
- **Arguments:** −6 to 6 and `Infinity`, omitted counts and ends, failed controls expanded over their whole domain, and failed `concat` parts of every length up to 9.
- **Result:** 0 unsound cases out of 114,420.
- **Facts not reported:** every case needs a window in the input. They are §8's remaining losses (`splice` 563 cases, `fill` 510 and `copyWithin` 6,153), plus some `slice` and `splice` results that look known only because the width stops at 9 (`slice` 40). Before D15 there were also assignment 108, `with` 42 and `delete` 21 cases, and `splice` had 1,207 and `fill` 1,078.
- **`splice`'s removed Array** (§4.1) is checked separately, against the native removed Array in every world: 0 unsound cases out of 16,380 and no unreported facts. Run with `SHOWCASES=1` to print §4.3's example table.
- **Members (§3.3).** The checker records where each cell of every world comes from: a prefix or suffix cell, an inserted item, an old Error cell or the old window. For every window and Error cell in every result, it computes the exact set of values that may land there; L0 must reproduce these sets. In 3,504 cases an Error cell may hold a value from a known cell or an inserted item (`splice` 302, `fill` 1,412, removed Arrays 1,407, `length` 78, `slice` 305): the doc's earlier rules dropped those values' Errors. With D15's Error cells there are 4,672 such cases (`splice` 1,205, `fill` 1,536, removed Arrays 1,407, `length` 78, assignment 78, `slice` 305, `with` 42, `delete` 21). Its output is in `probe24-seqwindow-output.txt`.
- **Sharing (D10).** Run with `SHARING=1` to compare exact sets per cell with one shared Error per operation, treating every member as an Error: 73,034 Error cells in 33,334 cases would need 67,466 distinct compounds, and `a.length = n + 1` on `[x0 │ window │ y0..y(n−1)]` needs n(n + 3)/2 references instead of n + 1.
- **Earlier versions** are `probe24-seqwindow-v3.mjs` (before the removed-Array check), `-v4.mjs` (before the member sets), `-v5.mjs` (before the sharing count) and `-v6.mjs` (before D15), with its output in `probe24-seqwindow-v6-output.txt`.

**`probe31-window-split.mjs`** runs the rules before and after D15 side by side over the same 114,420 cases: 0 unsound cases after D15, 1,383 cases with more facts and none with fewer, and of 1,050 pairs of writes at different indexes, 50 that depended on order before D15 and none after. Its output is in `probe31-output.txt`.

**`probe24-search.mjs`** checks §4.4's searches with `fromIndex`, and the length of §4.3's same-anchor `slice` copies.

- **Worlds:** every window cell may or may not hold the searched value. Widths go up to 5, or to `GMAX` if set.
- **Result:** 0 unsound cases out of 24,990.
- **Facts not reported:** with `GMAX=9`, only lengths of empty `slice` copies, which the first checker covers. Every search fact is reported.

Each step's results lie within the next state's possibilities, so soundness carries over to any sequence of operations. The windows and Error cells over everything in §7 are sound trivially: they claim nothing but the length, and they claim that only when it is certain.

**Argued, not checked:**

- `sort`, `flat`, iteration and loop metadata, and the early answers over a certain window (§5);
- failed `copyWithin` and `with` arguments;
- capacity, and the tail's members (D12);
- missing contributions of loops, entries and producers (D11);
- the rendering for Unordered, with the suffix's Errors (§3.5);
- `concat` of parts that have windows of their own;
- repair of an Array that has both a window and its own flag (§5);
- what is published while a control is pending (§3.4), and Complete's handoff timing (§3.5);
- member sets for the cases above, including flagged cells.

The checkers apply to Complete unchanged, since Complete uses the same rules (D8).

**`probe24-today.mjs`** reproduces §2's "today" column on the current kernel. The previous checker versions are kept as `probe24-seqwindow-v1.mjs` to `-v5.mjs`.

**`probe25-complete-lookup.mjs`** runs on the current kernel and shows which pending controls gate a prefix lookup in each mode (§3.5), and that a comparator's result must be synchronous (§7). Its output is in `probe25-output.txt`.

**`probe26-whole-lookup.mjs`** shows on the current kernel that a whole-Array lookup in Complete waits for a pending control but not for a pending value, while both streaming modes hand the Array out at once (§3.5). Its output is in `probe26-output.txt`.

**`probe27-errorcell-members.mjs`** shows that today `[E1, "B"].fill!("V", rejectedStart)` reports only the start's Error for the Array and for cell 0, in every mode, although cell 0 may still hold E1 (§3.3, D9). Its output is in `probe27-output.txt`.

**`probe28-shared-errors.mjs`** shows that today the Error cells one failure makes (`fill!` with a rejected start, `splice!` with a rejected count, `concat` with a rejected part) are one object, which is also the direct result, and that `getErrors` reports it once (D10). Its output is in `probe28-output.txt`.

**`probe29-path-flag.mjs`** shows on the current kernel that a path failure still flags the placement it breaks, a hole included, in every mode: after `a = [1]; a[3].x = 1`, the length is 4, `a[3]` and `toReversed()[0]` read the path's Error, and repair leaves `[1, hole, hole, hole]` (§7, D1). Its output is in `probe29-output.txt`.

**`probe30-scope-over-array.mjs`** shows on the current kernel that a scope failure still fails an Array as a whole when the selected scope is the Array: with scope `a`, a held `a[0].m(P)` makes `a[1]` wait, a rejection makes it read `OperationInputFailed`, and repair restores the data; with scope `a[0]`, `a[1]` stays readable throughout. This holds in every mode (§7). Its output is in `probe30-output.txt`.
