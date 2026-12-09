# Sequential and Complete failure model: one uncertainty window

Item 5 of §10.5 in [the rewrite plan](array-rewrite-plan-claude.md).

**Decided on 7 December:** D1–D12 (§10). Complete uses the same rules as Sequential (D8). Unordered keeps its fallbacks, turns today's whole-Array cases into Error cells (D7), and reads a window as its prefix and one Error cell (D4). No Error is lost, in any mode (D9), and each operation creates at most one new Error, its cause, which every cell it makes uncertain holds with its own values' Errors (D10). A missing contribution of unknown count, such as a skipped loop body, leaves a window (D11), and the capacity tail keeps the Errors of the values past the limit (D12).

**Decided on 8 December:** a loop body receives every one-slot Error as an Error item, and only a window or the capacity tail stops a loop (D13; the tail since v22). A Complete loop over a window runs no body; it fails, and `hasError` answers true, as soon as no earlier operation can remove the window (D14). A write or edit at a position that certainly exists keeps its value: the cells it skips become Error cells, and the window starts after it (D15).

**Also decided on 8 December:** the prefix and the suffix always count the Array's least length (D16). A cell whose position certainly exists never joins the window: if its content becomes uncertain, it becomes an Error cell, and only an uncertain count joins the window. A call that writes nothing leaves the Array unchanged, and a `splice` from the end whose start may clamp to 0 keeps the cells behind its deletion.

**Stated on 8 December:** in every mode, reads and writes reach any position of an Array, and a read answers as soon as every possible outcome gives the same answer (§1, D8). Decided by Claude after your question: a failed `flat` depth also counts its nested Arrays' cells (§4.3, D16).

**Added on 8 December (v17), after your questions on lookups, copy-on-write, export and mode changes:** how a settled window is stored, shared and read from other modes (§3.6). No decision changes.

**Corrected on 8 December (v18), from Claude's review of plan v33:** a failed comparator is irrelevant whenever fewer than two values are sortable, not only on an Array of at most one element (§4.0; probe36), and a settled window's cells use the compressed storage of determined results instead of contiguous backing (§3.6). The first corrects D16's wording; no other decision changes.

**Since v19 (8 December):** §10 is the one full text of these decisions; plan §10.5 item 5 only names them. The checkers and probes live in the git ref `refs/snapshots/array-audits` (§11).

**Clarified on 8 December (v20), from Claude's audit of plan v35:** a value that makes a call invalid, such as `a.length = -1`, `a[-1] = v` or `with(5, v)` on two cells, still fails the receiver or the copy as a whole, as today (§7; probe37), and a pending write whose key may be `length` can remove a window (§5). No decision changes.

**Corrected on 8 December (v21), from Codex's audit of plan v36:** a suffix read behind a pending part of unknown length, such as a host Promise, waits for it, because a part of nearly 2^32 elements could push the suffix past the native length limit (§3.4; probe38). A failed `flat` depth keeps an element with one cell at every depth, such as `[7]`, as an Error cell, not a window (§4.3, D1). `getErrors` of the whole Array also collects its prefix and suffix cells' Errors (§3.3, §4.4). No decision changes.

**Decided on 8 December (v22), on Claude's recommendation:** the capacity tail ends a loop as a window does (D13, D14). Sequential runs the bodies below the native limit, then stops with the tail's Error; a Complete loop runs no body and fails as soon as the tail is certain; Unordered delivers the cells below the limit, then one Error item. Without this, a loop over an Array past the limit would owe one body per tail position, up to 2^53 − 1 (§3.2, §4.4).

**Clarified on 8 December (v23), from Gemini's review of plan v38:** one internal structure serves every shared Error (§3.3), a suffix cell's parent key is projected from its storage position, so pushes re-key nothing, and retirement and re-entry keep the compound Error's count without subscribing again (§3.6). No decision changes.

**Corrected and extended on 8 December (v24), from your answers:** an Error cell holds its operation's cause combined with the Errors of its own possible values, never its siblings' (D10, §3.3), so a read of a cell waits only for pending values that may be in it (§3.4; probe39). Every rule in §4 follows from one rule over every outcome, which also recovers §8's `copyWithin` and nested `flat` losses (E11, §4, §11).

**Refined and revised on 8 December (v25), from Claude's audit and your answers:** facts are reported as early as possible, and a read reports the Errors its answer depends on (D2, §3.3). A position read past the known cells also reports the known cells that may sit there, as a one-cell copy, `pop` and `shift` do, in both directions: a front read past the prefix may land on the suffix, and a read from the end past the suffix may land on the prefix. An answer that depends only on the width, such as `length`, loop metadata or a loop stopped by the window, returns the window's cause and never waits for an absorbed value. Counts past the native length limit are not kept: the capacity tail is a window at the limit, and plan item 3 drops the second limit, `MAX_COUNT` (D12). Two leftovers of the reading v24 corrected are fixed (§4.2, D15), and the docs say "compound Error" throughout.

**Extended and corrected on 8 December (v26), from Codex's review of plan v41:** a value that every outcome keeps, at a position the rules cannot name, stays a guaranteed member, so `includes` still finds it (§3.3; probe41). The search rows apply the ordinary directional rule to Error cells beside a window and handle the empty ranges at ±`Infinity` (§4.4). A failed `flat` depth whose region has the same count at every depth makes Error cells, not a window (§4.3, D1). Handing out a whole Array follows the reader's mode, and paths and method chains through an Array hand out nothing (§3.5). A window keeps the Errors and pending versions of an absorbed container, not the container (§3.6). §9 lists every section of the method specification that states the Complete gate or a whole-Array sort failure. No decision is reversed; D2's "nothing else is stored" gains the guaranteed members.

**Revised on 8 December (v27), from Codex's review of plan v41, which you agreed to:** a window keeps the most cells it may hold when every outcome bounds its count, so a read past that maximum is `undefined` at once, and the six reads of probe34 answer at once again (D1; §3.3, §3.4). A window whose every possible cell holds one value keeps that value, so after `[window │ 9].fill!(0)` both `a[0]` and `at(-1)` read 0 (D5; §3.3, §8). `sort` and `toSorted` keep today's whole-Array failure in every mode: repair restores the pre-sort data and the copies return a root Error, at the price of waiting while a sort may fail (D6, D7; §7). The checker gains `BOUND=1` and `UNIFORM=1` (§11).

**Confirmed on 8 December (v29), your decision:** repair is one step in every mode. At the Array's placement it clears the placement's own flag, if there is one, and truncates the data to the prefix, so a failed sort over a windowed Array needs one repair (D3; §5, §7). The truncation is an ordinary write at the repaired placement: every other holder of the value keeps the window under copy-on-write, and a whole-Array lookup such as `var b = a` shares the value and keeps the window too (§5). v28 had made repair leave the window, on the premise that copying the Array into an ordered variable keeps only the known cells. Neither copy does: the lookup shares the value, and a loop that pushes each item leaves a window in its target, because the bodies skipped at the window are a missing contribution of unknown count (D11). So v28 left no way back to a healthy Array except replacing it.

**Revised on 8 December (v30), your decisions:** iteration is the operation, and what a body does with its items is the script's code. At a window or the capacity tail, a Sequential loop delivers the cells before it and then one final Error item, the same Error as Unordered's last cell: the window's compound Error with the Errors of the suffix it leaves out. The loop then ends; it no longer stops with a failure, and its metadata counts those items (D13; §4.4). So a loop that pushes its items builds `[prefix…, Error]` in Sequential and Unordered alike, and only a Complete loop skips bodies at a window (D11). A Complete whole-Array lookup, such as `var b = a` in a Complete Chain, of an Array with a window returns the window's cause, as a Complete loop over it fails: a Complete Chain hands out a complete Array or an Error (D14; §3.5). A Sequential lookup still shares the value, window included, and D4's rendering for Unordered stays as decided.

**Confirmed and corrected on 9 December (v31), from Gemini's review of plan v39, Codex's review of it and your answers:** a cell whose position is certain but whose content is unknown stays an Error cell, which every loop delivers as an Error item and goes on; Sequential and Complete loops end early only where positions are unknown, and an Unordered loop delivers every cell (D13, D16; Gemini's `minWidth` is not adopted). An Unordered reader of an ordered value with a window still reads only the prefix and one Error cell (D4): a copy holds no cell that the ordered value's iteration does not deliver. E11's rule is authoritative for a failed `flat` depth, with v16's bound as the fallback (§4.3, D16). §5's example of a certain window now appends a part of unknown length, and two stale storage sentences are fixed (§3.6). Revised by your decision: a value that makes a call invalid, such as `a.length = -1`, `a[-1] = v`, `a[{}] = v` or `with(5, v)` on two cells, is treated as a failed one, since providing it is an error. It follows §7's failed-value rows with its validation Error as the cause, where v20 kept today's whole-Array failure (probe37), so a pending such value no longer holds the Array's validity (D6, D7).

**Corrected on 9 December (v32), from Codex's review of plan v46:** capacity applies to every outcome before membership is decided, so a value that may be pushed past the native limit is no guaranteed member (§3.3). A window's maximum narrows where the window can sit, so point reads, searches and a `slice` from the end decide over the cells that each width up to the maximum can place there: on `[window of at most 1 │ P, 0, 0]`, `a[2]` is 0, `includes("Z", 2)` is `false` and `slice(-1, 4)` is `[0]` at once, though P never settles (§3.3, §4.0, §4.4). A missing contribution keeps its producer's declared bound as the window's maximum, a push-only entry's remaining `maximumCount` allowance, by D1's own rule (D1, D11). A loop delivers items, and what its body builds from them follows the body's own operations, so a loop copy need not equal its source (D13). A guaranteed member keeps only its captured identity key and its positions, not the value (§3.3, §3.6).

Every rule in §4 was checked against a possible-worlds model (§11).

## 1. The model in brief

In Sequential and Complete mode, a failure can make the number of some elements, or their positions, unknowable. Examples are a rejected `splice` start or deletion count, a rejected `concat` part, a rejected `flat` depth, rejected `slice` bounds, and a loop body that a Complete loop skipped at a window or the capacity tail, or that failed before its count was known, while it was pushing into the Array (D11). Each Array has at most one uncertainty window:

```text
[ known prefix | window | known suffix ]
  read from the front     read from the end
```

- A prefix cell has a known front index (`a[i]`). A suffix cell has a known index from the end (`at(-1)`, `pop`).
- **The window's width is unknown, with a maximum when every outcome bounds it (D1).** A read at or past the maximum length is `undefined`. When a failure leaves the count known, the maximum included, there is no window. Each cell whose content became uncertain is an Error cell at its known position instead.
- A read inside the window, or from the front past the prefix below the maximum length, returns the window's Error, unless every cell that may sit there holds the window's repeated value (D5). `length` returns the window's cause.
- `reverse` swaps the prefix and the suffix.
- **The window stores no cells.** Only a cell whose existence is uncertain joins it, and it is then gone: operations on the window are uncertain, so they may have moved, overwritten or erased it. The window keeps only its compound Error, which holds every Error that fell inside it; the guaranteed members, values that every outcome keeps but no cell can place, which `includes` still finds; its maximum width, when it has one (D1); and a repeated value, when every cell it may hold holds that value in every outcome (D5) (§3.3).
- **A write past the prefix keeps its value (D15).** At a position the Array certainly has, or that the write creates, the cells it skips become Error cells and the window starts after it. So `a[4] = 1; a[3] = 1` gives the same Array as `a[3] = 1; a[4] = 1`.
- **The prefix and the suffix count the least length (D16).** f + b is the fewest cells the Array has in any outcome. A cell that certainly exists but loses its content or its indexes becomes an Error cell; it never joins the window. A call that writes nothing, such as `splice!(s, 0)` with no items, leaves the Array unchanged.
- **The suffix has positions only from the end.** Anything that needs a front index treats its cells like window cells. Repair keeps only the prefix (D3), and Unordered reads the window as the last element of a stream (D4).
- **Sequential and Complete share these rules (D8).** Complete differs only in its handoff: it hands out a whole Array, to a lookup or to iteration, only once the Array's layout is decided, and never one with a window: a whole lookup then returns the window's cause and a loop fails (D14). Reads into the Array do not wait for that. "Sequential" in §2–§8 covers both modes. Unordered has no window (§3.5).
- **Reads and writes reach any position, in every mode.** An Array that cannot be iterated can still be read and written: the prefix and Error cells from the front, the suffix from the end, and writes anywhere (D15), so a script can read what it needs to repair it. A read, `hasError` and every other query answers as soon as every possible outcome, each control's failure layout included, gives the same answer. A read whose answer differs in the window outcome waits for the control that may fail, such as a read past the end of every successful layout when the failure has no maximum, as a missing contribution of unknown count has (§3.4).
- **Only a window or the capacity tail ends a loop early (D13, D14).** Every one-slot Error, such as an Error cell, reaches the loop body as an Error item, in every mode. At a window or the tail, Sequential delivers the cells before it and then one final Error item, the window's compound Error with the Errors of the suffix it leaves out, as Unordered does (D4); a Complete loop runs no body (§4.4).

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

- **New uncertainty of count joins the existing window,** so there is again one window.
- **Merging keeps the count (D16).** A known cell between two uncertain runs, or between two merged windows, has neither a front index nor an index from the end, but it exists in every outcome. It becomes an Error cell after the prefix, so f + b still counts it.
- **Cells after the last window keep their indexes from the end,** whatever the windows' widths.
- **Uncertain content at a certain position never joins the window (D16).** It makes an Error cell (§3.2).

### 3.2 What creates or widens the window

Sequential and Complete create windows. Unordered substitutes its fallback for a failed control (§3.5).

| Failure | Effect |
| --- | --- |
| Changes the count: failed deletion count, failed start with a deletion, failed `flat` depth where the nested width varies, failed `slice` bounds | A window, with a maximum when the control's every value bounds the count (D1) |
| A contribution of unknown count is missing (D11): a failed `concat` part or nested `flat` expansion, a `flat(Infinity)` edge that closes a cycle, a loop body that a Complete loop skipped at a window or the capacity tail, or that failed before its count was known, a failed push-only entry or open producer | A window at the contribution's position. Its maximum is the producer's declared bound, a push-only entry's remaining `maximumCount` allowance (enter.md); otherwise it has none (D1). Unordered leaves one marker there instead. |
| Moves guaranteed survivors, count unchanged: `splice(failedStart, 0, X)` | No window. Every position the start could select becomes an Error cell; with no bounds on the start, every cell does. With no items the call writes nothing and changes nothing (D16). |
| A failure whose region covers the window and cells around it, for example `splice(1, failedCount)` on `[1,2 │ window │ 9]` | One window over the whole region: `[1 │ window]`. Cells 2 and 9 and the old window are absorbed, since the count may delete all of them. Cells that exist in every outcome stay as Error cells (D16): `splice(failedStart, 1)` on the same Array gives `[Error, Error │ window]`. |
| An edit or write past the prefix or before the suffix (§4) | At a position that certainly exists, the cells it skips become Error cells and it keeps its value (D15). Otherwise its value joins the window, and the cells whose position becomes unknown become Error cells after the prefix, as far as the least length counts them (D16). |
| Today's whole-Array cases on an existing Array (§7, D6) | A failed `length` or key: a window, after only the cells that the new length certainly keeps (§7, D16). A failed `delete` key or `with(failedIndex)`: every cell becomes an Error cell, and a window the Array already has stays after them. A failed `sort` or `toSorted` keeps whole-Array failure when two or more values may be sortable (§7, v27). |
| Uncertain content at known positions: failed `fill` or `copyWithin` bounds, ready bounds that cover a cell at some widths only, a `flat` contribution of fixed width | Error cells at those positions (D16), as today, but holding §3.3's members, in every mode (D9, D10) |
| A stored Error value, a rejected payload, or a failed write to one cell | Unchanged: an Error in that cell |
| Capacity | Positions past the native limit are tail cells that share one Error: the tail cause and the Errors of every value past the limit (D12). A window never pushes known cells past the limit. |

**Error cells** are structural Errors at known positions. Every Error cell that one operation makes holds the operation's cause, if it failed, combined with the Errors of the values that may be in that cell, and only those (§3.3, D10). Reads return it, a write replaces the cell, and the Array keeps its length.

**Missing contributions (D11).** A loop body, a push-only entry or an open producer can add any number of cells, and so can a `concat` part or a nested `flat` expansion. When such a contribution is skipped, as a Complete loop skips its bodies at a window or the capacity tail, or fails before its count is known, Sequential and Complete put a window at its position, holding the failure's cause. Later pushes extend the suffix, and the lengths they return read the window's Error. A push-only entry declares `maximumCount`, a trusted bound on every append of the entry and its nested issuers, missing-output markers included (enter.md). Its remaining allowance is then the window's maximum, since every outcome is bounded by it (D1): starting from `["A"]`, an entry allowed one append leaves `a[2]` `undefined` at once, as today's Sequential and Unordered answer while the entry is open and after its missing output (Codex).

- A loop body runs for every one-slot Error in its source and receives it as an Error item (D13). So a loop that pushes its item builds `[A, E, B]` in every mode, whether E is a stored Error, an Error cell or an Unordered marker. The loop delivers items; the body's `push` stores E as ordinary payload poison, not as a structural Error, so a search that an Error cell obstructs, such as `indexOf("X")` over `[E, "X"]`, passes the pushed E (plan §5.2, fresh insertion; Codex). A hole likewise arrives as `undefined` and is stored as present `undefined`, and the new Array has its own capacity.
- A body that pushes only the items that pass a test leaves a window for E in a Sequential or Complete target: the test fails on E, so that body may have pushed zero items or one. The target gets `[A │ window │ B]`, and an Unordered target gets `[A, marker, B]`.
- Bodies are skipped only by a Complete loop over a window or the capacity tail in the source, which runs no body and leaves a window in its target (D14). Over `[A │ window │ B]`, a Sequential loop runs the body for A and then for one Error item holding the window's compound Error and B's Errors, so a loop that pushes its item leaves `[A, Error]` (D13). An Unordered Chain reads the source as `[A, Error]` (D4) and runs the same two bodies, in any order. Until v30 a Sequential loop stopped after A and left `[A │ window]`.
- Today a streaming target gets one marker cell for each missing contribution, which presents a count of one as fact, as positional flags did (§2), and a Complete target fails as a whole (poison-policy-plan.md §6). Unordered targets keep the marker: like Unordered's other fallbacks, it claims a fallback position by design (§3.5).

**The capacity tail (D12).** Counts past the native length limit are not kept (your decision of 8 December). In every outcome whose count passes the limit, the cells below the limit stay and the rest is the tail: a window at the limit that holds no data. So the tail is the Array's one window (D1), and E11's rule combines the outcomes as for any window (§4); the least length counts only cells below the limit (D16). The tail's compound Error holds the tail cause, inherited from the first input that brings a tail into the output, otherwise the producing operation's capacity Error, together with the Errors of every value that some outcome puts past the limit (D9), by reference (D10). `length` reads the cause (§3.3). An operation that puts nothing new past the limit reuses that Error, so an operation that writes nothing retags no tail cell. Plan item 3, before D12, kept only the tail cause, so an Error that moved past the limit was lost. Like any window, the tail ends a loop with one Error item, or fails a Complete loop (D13, D14), merges with an earlier window (D16) and is removed by repair, which truncates to the cells below the limit (D3). Until 8 December the tail had an exact count, up to 2^53 − 1, and was one region apart from the window.

### 3.3 State and the window's Error (D2)

The state is:

- `f`, the number of prefix cells;
- `b`, the number of suffix cells;
- the window's compound Error;
- the window's maximum width, or none (D1, v27);
- the window's repeated value, or none (D5, v27).

**Nothing else is stored, except guaranteed members.** When a cell joins the window, its value is dropped: the compound Error keeps only what it needs, and a guaranteed member only its identity key (below). The compound Error keeps the Errors of a value that is or contains one, by reference, and the exact pending versions that may still become or reveal one, not the containing value itself (§3.6). A pending version is dropped once it settles healthy.

**The compound Error** holds the cause of every failure that created or widened the window, and the Errors of every value that may be inside it, including nested ones. Errors in prefix and suffix cells stay in those cells.

**No Error is lost (D9).** A value is a member of a window or Error cell if some outcome puts it at one of its positions. A value that every outcome deletes or overwrites is gone, with its Errors. A cell with its own flag, from a kernel path or scope failure (§7), counts with its flag's cause and its retained value's Errors; once its position is uncertain, the flag is gone, since a window or Error cell has no repairable status. Examples on `[A,B,C │ window │ Z]`:

- `slice(1, 4)` gives `[B, C, Error]`. The Error holds the window's compound Error and Z's Errors, because with an empty window the third cell is Z.
- `fill!(v, failedStart)` turns every cell it may cover into an Error cell, because each keeps its value or takes v. Each holds the cause combined with v's Errors and its own old value's Errors.
- `splice!(-4, 3)` on `[window │ x, y]` keeps y's Errors in the window, but not x's: x is deleted in every outcome.

Members are found by the same coordinate tests that decide the layout. They are the old window plus at most three runs of prefix cells, suffix cells, old cells and inserted items in every checked case, and the Errors over a run are a range question, so no cell is visited one by one. Members need not be adjacent: in the last example the window and y belong, but x, between them, does not. The checker computes the exact members of every window and Error cell (§11).

**Guaranteed members (v26, from Codex's review of plan v41).** A value that every outcome keeps, at a position no cell can name, is a guaranteed member of the Error cells and window cells that may hold it. Examples are the cells between merged windows (D16), the items of a `splice` whose start may lie past the end, and cells that `copyWithin` may move or copy. A failed `sort` makes none since v27: it fails as a whole (§7). Its cells still read their Errors. Only `includes` uses it: a search whose range contains every position the value may take finds it (§4.4). Capacity applies to each outcome first: a value that some outcome puts past the native limit lies in the tail, which keeps no values (D12), so it is not a guaranteed member. `["A"].concat(P, ["X"], P).includes("X")` therefore waits behind a host Promise P, which may push X past the limit (§11, probe41; Codex).

- **Example.** With `a = ["A","B"]; a.splice!(0, P)` and `b = ["C","D"]; b.splice!(0, P)`, `x = a.concat(["X"], b)` is `[Error │ window]` if P fails, and `x.includes("X")` is `true` at once, whether P is held, rejected or fulfilled. Today's Sequential gives the same answer, and Complete waits and then fails (probe41). Under v41's rules it read the window's Error, losing an answer the incumbent gives.
- **What it does not change.** `indexOf` and `lastIndexOf` owe the winning index, so they still stop at the first obstruction, and a loop still ends at the window with one Error item.
- **Storage.** A guaranteed member keeps its captured identity key, which holds no reference to the source object, together with the positions it may take: `includes` compares keys, as the kernel already does (src/captured-identity.js; Codex). A primitive is its own key, and a member still pending keeps its pending version until it settles. A later operation keeps it only while every outcome keeps it (E11, §4). It travels with the cells and window that hold it, through copies and through Unordered's rendering, whose Error cell stands for the window (D4).
- **Checked.** The checker finds 5,521 cases with a guaranteed member, and in every one it sits in an Error cell or inside the window (§11). v26 counted 5,628, with 107 `sort` cases that v27's whole failure removes.

**The maximum width (D1, revised in v27, from Codex's review of plan v41).** A failed control's outcome is the union of the outcomes of its values, so when every value bounds the count, so does the window: after `[A,B,C,D].splice!(1, failedCount)`, the window holds at most three cells, because a deletion cannot grow the Array. The maximum m is the most cells the window may hold, and f + m + b is the maximum length.

- **Uses.** A read at or past the maximum length is `undefined`, a range there is empty, and a search from there misses. After that `splice!`, `a[5]` and `at(-6)` are `undefined`, `slice(5)` is `[]`, `includes("Z", 4)` is `false` and `indexOf("Z", 4)` is −1, at once, even while the count is pending (§3.4). `length` still returns the window's cause, because the width is still unknown.
- **No window.** E11's rule over the widths 0 to m can leave one length in every outcome. Then there is no window, and the uncertain cells are Error cells (D1): `[A │ window of at most 2 │ B].splice!(0, 5)` is `[]`.
- **No maximum.** A missing contribution with no declared bound (D11), a failed `length` or key write, a `flat(Infinity)` edge that closes a cycle and the capacity tail have none, and a window that merges with one has none either. Absence then answers only at the native limit.
- **Propagation.** E11's rule evaluates the widths 0 to m only, and the result's maximum is the most cells any outcome has beyond the kept ones. Merged windows add their maxima.
- **Storage.** One number, or none, on the window (§3.6).
- **Checked.** `BOUND=1` (§11): over 143,550 cases with a maximum of 1, 2 or 3, the bounded outcomes leave one length in 6,744 and report strictly more facts in 33,403, and the bounded maximum never exceeds the maximum over every width.

**The repeated value (D5, revised in v27, from Codex's review of plan v41).** When every cell the window may hold holds the same value v in every outcome, the window keeps v, by reference. A covering write makes one: `[window │ 9].fill!(0)` leaves a window of 0 before a suffix cell 0, and both `a[0]` and `at(-1)` read 0, because every cell that may sit at either position is 0, the window's included.

- **Reads.** A position read past the known cells reads v when the position certainly exists and every known cell that may sit there is v too (the candidates of "What a read returns", below). A read that may land past the end still has two answers and reads the window's Error. A search for anything other than a healthy v finds neither a match nor an obstruction in the window (§4.4).
- **What keeps it.** An operation keeps v when no outcome puts another value into the window: deletions, `reverse`, `push`, `unshift` and copies of the window keep it. Another value breaks it, whether written, inserted, copied in or carried by a known cell that loses its position. After `a[0] = 7` on the Array above, `at(-1)` is 7 at length one and 0 at length two, so it reads the window's Error with 7's Errors, not 0. `pop` with an empty suffix moves the prefix's last cell into the window, which breaks it unless that cell is v.
- **Errors.** A covering write erases every old member, so the compound Error keeps its causes and v's Errors (D9).
- **What it does not change.** `length`, and iteration, which still ends with the window's Error item: the count is still unknown.
- **Checked.** `UNIFORM=1` (§11): over 48,000 cases on windows of one repeated value, 25,436 results keep it and 19,699 lose it to another value, and Codex's witness and the `a[0] = 7` check give the answers above.

**One Error per origin (D10).** Every Error is created once, where it first occurs, and afterwards travels only by reference. No cell, window, copy or direct result wraps an existing Error again.

- **One new Error per operation, at most: its cause.** Every cell the operation makes uncertain holds that cause. A cell that may hold a value that is, contains or may become an Error holds a compound Error of the cause and that value's Errors. A cell never carries the Errors of values that cannot be in it: one operation's failure is no reason to copy unrelated Errors between its cells (your correction of 8 December). If the operation also widens the window, the window's compound Error gains the cause and the Errors of the values it absorbs.
- **Reuse.** Error cells whose possible values hold no Error hold the cause itself. Cells with the same set share one compound Error, and a compound Error whose set contains a smaller one refers to it, so references stay linear: `a.length = 17` on `[x0 │ window │ y0..y15]` needs 33, where one reference per leaf per cell would need 168 (§11). A copy whose Error cells take only the window's compound Error holds that compound Error.
- **The direct result** of a failed operation is its cause, the same object every Error cell it makes holds or refers to.
- **Collection** deduplicates leaves, so `getErrors` lists each Error once.

Today's code already shares the cause: the Error cells and the direct result are the same object, and `getErrors` reports one leaf (probe28).

**Attribution and waiting.** Take `[1, E1, 3, E2].fill!("V", rejectedStart)`: `a[0]` and `a[2]` hold the cause, `a[1]` holds the cause and E1, `a[3]` the cause and E2, and `getErrors(a)` reports all three once. With a pending value instead, `a = [1, P, 3]; a.fill!("V", rejectedStart)` reads the cause at `a[0]` and `a[2]` at once, as today in every mode (probe39). `a[1]` waits for P, because if P rejects its Error belongs in `a[1]` (D9); today `a[1]` returns the cause at once and drops P's Error. That wait is one of §3.4's later answers. From plan v26 to v39 the docs read D10 as one Error shared by every cell, which made `a[0]` report E1 and E2 and wait for P; you corrected that reading on 8 December.

**Growth over many failures.** A shared Error refers to earlier compound Errors instead of copying their leaves. It is flattened into AGENTS.md's leaf-only compound Error only when read, once per object. A run of m failures on one Array then costs O(m) until something reads the result, not O(m²); a read costs the size of what it returns.

**One structure for every shared Error.** The window's compound Error (D2), the capacity tail's included (D12), the compound Errors of an operation's Error cells (D10) and the Error cell of Unordered's rendering (D4) are one internal structure: causes, member Errors and pending members, all held by reference, with the causes kept apart because answers that depend only on the width return them alone (see below); a pending member is dropped when it settles healthy, as above; the structure is flattened into AGENTS.md's leaf-only compound Error once, on first read, and never reaches language data unflattened (Gemini).

**What a read returns (D2, refined on 8 December).** A read reports the Errors of what its answer depends on, as soon as they are known.

- **A position read** past the known cells returns the window's compound Error together with the Errors of the known cells that may sit at that position. A front read at i ≥ f may land on the suffix cells from index max(0, i − f − m) to min(i − f, b − 1), where m is the window's maximum (D1), unbounded without one, and `at(-t)` with t > b on the prefix cells from index max(0, f + b − t) to min(f − 1, f + b + m − t). The window itself can sit there only when i < f + m, or t ≤ b + m. When every candidate, `undefined` past the end included, holds one value, the read answers it (E11). Otherwise, where the window cannot sit there, no absorbed value can either, so the read reports the window's cause with the candidate cells' Errors instead of its compound Error, and waits for no absorbed value (D2, D10). So on `[window of at most 1 │ P, 0, 0]`, `a[2]` is 0 at once, though P never settles: only the two 0 cells can sit there (Codex). That is the Error of a one-cell copy of the position, so `a[i]`, `at(i)`, `slice(i, i + 1)[0]`, `pop` and `shift` agree. On `[E │ window]`, `at(-1)` and `pop()` both report the compound Error and E's Error, because with an empty window the last cell is E. On `[A,B,C │ window │ Z]`, `a[3]` reports the compound Error and Z's Errors, as `slice(3, 4)` does.
- **An answer that depends only on the width** returns the window's cause: the causes of the failures that created or widened it, without the absorbed values' Errors. Such answers are `length`, the lengths `push` and `unshift` return, the index of a search match that only the width leaves unknown, a Complete loop that fails over the window and a Complete whole-Array lookup of it (D14). They never wait for an absorbed value, only for an earlier pending control that may add a cause. A pending value that can still change the count, such as a `flat` element not yet classified, is such a control (§3.4), not an absorbed value. A Sequential loop's final Error item is not such an answer: it is a value, the window's compound Error with the suffix's Errors, delivered as an item that may still be pending, so the loop waits for no absorbed value until its body reads that item (§4.4). Until v30 a Sequential loop stopped with the window's cause, and the loop fields `length`, `revindex`, `revindex0` and `last` read it.
- While a value that may be at a position is pending, a read of that position waits for it, so the answer does not depend on settlement order. A value that never settles makes that read wait forever. AGENTS.md allows that for a required dependency.
- `hasError` is `true` at once, and `getErrors` at a read returns that read's Error. `getErrors` of the whole Array collects the window's compound Error and the Errors of its prefix and suffix cells, each once (§4.4).
- **Later improvement.** A compound Error whose children may still be pending would let a position read fail at once while the details resolve. It is recorded in plan item 5 as later work.

Until 8 December every read of the window, `length` included, returned the whole compound Error and waited for every pending absorbed value, and a position read left out the known cells that may sit there; you agreed that facts are reported as early as possible, and that `at(-1)` reports what `pop` reports.

The compound Error holds one cause per failure merged into the window, and collection deduplicates repeated causes as usual. Removing the window drops its compound Error.

### 3.4 Pending controls

While a control is pending, Sequential publishes a fact only if it holds when the control succeeds and also under the window rule if it fails. A value that makes the call invalid is a failed value (§7, v31), so the window rule covers it too. That is AGENTS.md's "availability and failure share one contract". On failure the pending region freezes into the window; the engine already keeps end-relative coordinates for pending lengths (spec §3).

- **Earlier answers.** Suffix reads behind a pending part of bounded length, such as a `slice` of a known Array, publish at once in every mode; today Complete waits for them (probe38b). After a failure the suffix stays readable, where today Sequential flags it (§2). Behind a part of unknown length, such as a host Promise, a suffix read waits for the part, in every mode, as today: a part of nearly 2^32 elements would push the suffix past the native length limit, where every position reads the capacity tail's Error (D12; probe38).
- **Answers about the width.** `length`, the lengths `push` and `unshift` return, a Complete loop's failure and a Complete whole lookup return the window's cause, without waiting for the values it absorbed (§3.3). After `a = [1, P, 3]; a.splice!(1, rejectedCount)` with P held, `a.length` reads the count's Error at once, though P may be inside the window.
- **Writes read back at once.** A cell written past a pending count change reads its value at once, as today, because the write keeps it in every outcome (D15).
- **Cells behind an edit, and calls that write nothing.** With P a pending part of bounded length, such as `[7, 8].slice(0, k)` with k held, `a = [1].concat(P, [9]); a.splice!(-3, 1); a.at(-1)` and `a = [].concat(P, [9]); a.splice!(1, 0); a.at(-1)` read 9 at once, because a failed P leaves 9 last as well (D16). Today Sequential and Unordered also answer at once, and Complete waits (probe38b). With a host Promise P both wait, in every mode, today and under these rules, because a P of nearly 2^32 elements would push 9 past the native limit (probe32, probe38).
- **Cells that certainly exist.** `a = [1,2,3].concat(P); a.fill!(0, 0, -2); a.with(2, "z")[0]` reads 0 at once, as today in Sequential: a failed P leaves `[0, Error, Error │ window]` after the `fill` (D16), and `with(2, "z")` is valid in every outcome.
- **A failed `flat` depth.** `[[A,B],C].flat(P).with(1, "z")[1]` reads "z" at once. Every success outcome has at least two cells, and a failed P leaves `[Error │ window │ C]`, which counts the nested Array's cell (§4.3), so `with(1, "z")` is valid in every outcome and writes "z" at index 1. Today it waits in every mode (probe34).
- **Later answers, the cost of D9.** A read of an Error cell or of the window waits for a pending value that may be in it, because that value's Error belongs there if it rejects (D2, D9, D10). After `a = [1, P, 3]; a.fill!("V", rejectedStart)` with P held, `a[1]` waits for P; after a failed `splice!` start, a front read past the prefix waits for the pending values the window absorbed. Today every mode returns the cause at once and drops P's Error (probe39). A cell that cannot hold P, such as `a[0]`, still answers at once. A front read past the prefix, or a read from the end past the suffix, also waits for a pending known cell that may sit there (§3.3).
- **Absence answers at once (D1, revised in v27).** A failed control keeps the success outcomes' maximum when its every value bounds the count. After `a = [A,B,C,D]; a.splice!(1, P)`, `a[5]` and `at(-6)` are `undefined`, `slice(5)` is `[]`, `includes("Z", 4)` is `false` and `indexOf("Z", 4)` is −1, and `[A,B,C].slice(0, P)[5]` is `undefined`, at once in every mode, held or rejected: a rejected P leaves `[A │ window of at most 3]`, or a window of at most 3 for the copy. Today's Sequential and Unordered answer them at once from their fallback layouts, and today's Complete waits (probe34). v26's window had no maximum, so all six waited for P in Sequential and Complete. A failure with no maximum, such as a missing contribution with no declared bound (D11), still makes such a read wait while it is pending.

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
- Today a pending operation that could fail the whole Array (a `length` or key write, or a `sort`) also gates every access (poison-policy-plan.md, "In a streaming mode, an operation with exclusively regional failure leaves unrelated positions eligible"). Only the `sort` gate stays, because a failed `sort` still fails the Array as a whole (§7, v27). D7 makes a rejected `length` or key leave Error cells instead of whole-Array status, and since v31 an invalid one does the same (§7), so a pending `length` value or key no longer gates access. From v20 to v30 the gate stayed for invalid values, as today (probe37).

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

- **Handing out the whole Array waits.** This covers a lookup whose path ends at the Array, an expression whose value is the Array, and iteration. The receiver gets a decided value, so there is nothing left to stream. If the Array has a window, a Complete receiver gets the window's cause instead of the Array, as soon as the window is certain, as a Complete loop fails over it (D14). A Sequential receiver keeps the window, and an Unordered receiver reads the prefix, then the window's Error (D4).
- **A Complete loop starts only on a decided layout (D14).** It runs its bodies once no pending control can change the layout. If the layout has a window or a capacity tail, it runs no body and fails with that Error. It decides that as soon as the window or the tail is certain (§5), even while other operations are still pending. Error cells, markers and stored Errors are delivered as Error items (D13). The cost is concurrency: no body runs before the layout is decided.
- **Reads into the Array do not wait.** `a[i]`, `at`, searches and other observations answer as soon as their own answer is decided. That is D8's gain. After `a = [A,B,C,D]; a.splice!(2, heldCount, "X")`, `a[0]` is A, `includes("X")` is `true`, `indexOf("X")` is 2, `lastIndexOf("A", 0)` is 0 and `includes("X", Infinity)` is `false`, all at once. `includes("missing")` waits, because a failed count leaves `[A,B,X │ window]`, whose window may hold it (Codex). Today Complete waits for all of them.
- **A result that is an Array is handed out when its own layout is decided,** which can be earlier than its source's. Take `a = [A,B,C]` with `a.splice!(1, P)` pending. `a.slice(0, 1)` is `[A]` at once. `a.slice(0, 2)` waits for P, and if P fails it is `[A │ window]`, so a Complete receiver gets the window's cause instead (D14). A removed Array follows the same rule. A partly known result is an ordinary windowed Array (§4.3).
- **Values may still be pending.** "Decided" concerns the layout, as today: `[P, B]` is handed out at once, and a reader waits only for the values it reads. Export to native code still waits for P, because it copies every value.
- **Paths and method chains through an Array hand out nothing.** A path that continues past an Array, such as `record.arr[0].v`, and a call on an intermediate result, such as `a.slice(0, 2)[0]` or `a.slice(0, 1).join("/")`, wait only for what they read. A compiler temporary between them changes nothing (spec §1, temporary inheritance). `hasError(a[0])`, `getErrors(a[0])` and exporting `a[0]` also wait only for `a[0]` (Codex).
- **The reading Chain's mode applies.** A record handed out by a Complete Chain does not wait for the Arrays inside it: the work bounds forbid walking it to find them. Such a nested Array follows the mode of whichever Chain later reads it. Today the Complete gate travels with a nested Array, because it is a pending version on its placement. Under D8 no failure blocks the Array, so there is no gate left to carry, and the values are the same in every mode; only the timing differs.
- **The reader's mode paces the handoff, also for a direct read.** A Complete reader waits for the layout before a whole lookup or a first loop body even when a Sequential or Unordered Chain produced the Array. A streaming reader gets the whole Array, and reads into it, at once even from a Complete producer. Today the gate follows the producer in both directions: a Complete producer makes a Sequential reader's `includes("X")` wait, and a Complete reader of a streaming producer's Array gets it, and starts a loop, while its length is pending (Codex, all nine producer/reader pairs on the current runtime). The rewrite implements the split once: the producer's mode decides an edit's failure outcome, and the reader's mode decides whether a request needs a point, membership or the whole layout (§3.6).

**What it costs:**

- **Repair keeps the prefix** (D3). Today it gives back the whole Array.
- **Complete Arrays are no longer atomic.** Records and class instances keep atomic managed mutation (AGENTS.md, Managed Methods). A script that wants old data back after a failure has `guard`, which restores its selected region on failure (poison-policy-plan.md, "Cascada mode selection").
- **Contract revisions** to poison-policy-plan.md's Complete sections, iterate-plan.md's three Complete sections and AGENTS.md's whole-scope sentence (§9).

**Rejected: keep the old data and block only the window's reads.** That would keep full repair, but the two models disagree on the failed operation itself. Complete commits nothing, while Sequential's rules publish the operation's known effects: `[A,B,C].splice!(1, failedCount, "x")` gives `[A, x │ window]`, yet Complete's retained data still has B at index 1. It would need its own window-creation rules, hidden cells kept and updated under the window, and a second repair rule. Copies have no old data, so they would need the window anyway. That is a second failure model for a rare event.

**Reading a window from Unordered (D4).** An Unordered Chain reads a Sequential or Complete Array as the stream it is: the prefix, then one Error cell holding the window's compound Error as the last element. The suffix is dropped, because its cells have no front index. For example, `[1,2,3 │ window │ 5,6]` reads as `[1,2,3, Error]`. Sequential and Complete share the window, so a value moving between them keeps it unchanged.

- **The suffix's Errors (D9).** The Error cell also holds the Errors of the dropped suffix cells, so none is lost. With a healthy suffix it is the window's compound Error itself (D10). Added on 8 December.
- **When the rendering applies.** It applies when the other Chain reads, not when the value arrives. Converting on arrival would need a walk over nested values to find windowed Arrays inside records, and the work bounds forbid that walk.
- **Identity.** The value keeps its identity until the reading Chain writes to it. That write is a copy-on-write, and the copy holds the rendering as ordinary cells.
- **Pending.** While a control that could create a window is pending, the reader gets the prefix at once. The rest waits for the control: on success it is the full Array, and on failure it is the Error cell.
- **A Sequential or Complete reader of the result** sees the Error cell at a known position, and its iteration delivers it as an Error item (D13).

### 3.6 Storage, sharing and modes

**Storage.** A settled window needs no bounds tree: f + b is exact, and the window's width is not pending but unknowable. ArrayView stores it (plan §5.9):

- the f + b known cells, Error cells included, use the storage of today's determined results, sparse native storage or a shared layout of ordered spans, so a run of Error cells stores one Error, not one entry per cell: `a[1e9] = v` past a window makes about 10⁹ Error cells (D15);
- the window is a zero-width position between the prefix and the suffix, plus its compound Error, held by reference (D10), its maximum width or none (D1), and its repeated value or none, held by reference (D5);
- a front read at or past f returns the compound Error with the Errors of the suffix cells that may sit there, unless it lies at or past the maximum length or the repeated value answers it (§3.3, §4.4); a read from the end within the suffix maps to its storage position, and one past the suffix returns the compound Error with the Errors of the prefix cells that may sit there;
- a write that moves the boundary keeps the count, so it replaces suffix cells in place (D15), and an edit that changes the prefix's count costs what a native `splice` costs.

In the engine the window, the capacity tail included, is the `Window` piece, and a run of Error cells is a `Repeat` run of one synthesized structural leaf (plan §5.2).

**Ownership and Errors.**

- Suffix cells keep their storage keys, so ownership, copy-on-write and retirement work as they do today. A suffix cell has no front index, so its parent key counts from the end. Its key is projected from the cell's storage position through the view's bounds, as ArrayView already projects a front key as `index − start` (array-view.js:37–65), so no key is stored and `push`, `pop` and `reverse` re-key no suffix cell (Gemini). With R in `a`'s suffix and `b = [R]`, `b[0].x = 1` copies R first, as it would for a prefix cell.
- The compound Error lies in no placement, so it counts as one Error contribution of its Array, and as one Promise contribution while it still waits for absorbed pending values (D2). A deep `hasError`, `getErrors` or export through a record that holds the Array finds it. Retirement drops these counts with the other optional counters; rebuilding recounts them from the window state, and re-entry subscribes to nothing again (AGENTS.md, Work Bounds).
- After a failure, healthy settled cells that join the window are released at once. The window keeps only what its compound Error needs: the Errors of absorbed values, by reference, and the exact pending versions that may still become or reveal one (§3.3). An absorbed container is not kept itself: once it can contribute only Errors, its healthy parts are released at last use, while independent reader leases, retention parents, older snapshots and cycle retirement keep their own rules (Codex). The repeated value is kept as a value, because reads return it; a guaranteed member keeps only its identity key and positions (§3.3).

**Sharing.**

- A lookup, a lease or a copy-on-write reference shares the view; nothing is copied until a write.
- `push` extends the suffix at the physical end, as today's ArrayView extends an Array, and the version before the push is the same view with one suffix cell fewer. `unshift` joins at the front, as today.
- A second owner appending to the same backing copies it once, as today.
- An Array whose positions are still undecided is shared as engine nodes. A node never changes, so it is a version, and the width index's blocks are shared between versions (plan §5.2, §5.15).

**Modes belong to operations, not values.**

- Each edit's fallback comes from the mode of the Chain that issues it, and a reader applies its own Chain's mode when it reads, including whether it waits for the layout before a whole lookup or a loop (§3.5). A lookup into a Chain of another mode converts nothing; a Complete reader fails the whole handoff of an Array with a window instead (D14).
- A new owner in another mode issues its own edits under that mode; earlier pending edits keep theirs.
- The only conversion is D4's: an Unordered write to a windowed Array copies on write, and the copy holds the prefix and one Error cell (§3.5).
- **Rejected: converting by iterating into a new Array.** A Sequential loop ends at the window and would drop the suffix. It reads in order, so a decided late cell would wait behind an undecided early one. And it copies every value, where sharing copies none.

## 4. Operations

**One rule (E11, adopted on 8 December).** Every row below follows from one rule. Evaluate the operation in every outcome: every width of the window, up to its maximum if it has one (D1), and every value of a failed control. Keep the least length, and keep a cell where every outcome agrees on it, counted from the front or from the end. When the agreed cells known from the front and from the end cannot all be kept, keep the most, and among equals the split nearest the input's. Members follow D9 and D10, and a value that every outcome keeps at positions no cell can name is a guaranteed member (§3.3). The result's maximum is the most cells any outcome has beyond the kept ones, and its window keeps a repeated value when every outcome puts only that value into it (D5). The rows are this rule's worked cases, and the engine implements the rule (plan §5.14, E11). Against the rows, the rule reports strictly more in §8's `copyWithin` and nested `flat` cases and never less (§11).

### 4.0 Notation and coordinates

- F is the prefix, with f cells, and B is the suffix, with b cells.
- `items` are the inserted values.
- A front coordinate i is **resolved** when i ≤ f, and **clamp-safe** when i ≤ f + b: the Array certainly has every cell before it, and the cell at i itself when i < f + b.
- A back offset t counts cells from the end: `at(-t)`, or `splice(-t, …)`.
  - It is **resolved** when t ≤ b.
  - It is **clamp-safe** when t ≤ f + b: the Array certainly has that many cells, so the position does not clamp to index 0.
  - Beyond f + b the position may clamp to 0, and is then unknown from both ends.

A cell that joins the window brings every cell between it and the window, so the window stays one run. Those cells keep their count, as Error cells after the prefix (D16).

**The least length (D16).** The prefix and the suffix always count the Array's least length, the fewest cells it has in any outcome. Only cells whose existence is uncertain join the window:

- a cell whose content becomes uncertain at a position that certainly exists becomes an Error cell in place, as with `fill` and `copyWithin`;
- where the rules below leave the prefix and the suffix with fewer cells than the least length, Error cells after the prefix make up the difference, so a cell that lost its indexes keeps its count. Sequential iteration delivers them as Error items (D13), and repair keeps them (D3), as it keeps D15's.

The least length is the new length at the shortest possible old length, f + b, minimized over the values a failed control may take. A `concat` part with a window counts its own f + b, and a failed part counts no cell. This works because every new length grows with the old one, with one exception: a `slice` from a start counted from the end to a front end shrinks to `[]` as the Array grows, so on an Array with a window its least length is the least over the lengths f + b to f + b + m that the window's maximum m allows, and 0 without a maximum: `[window of at most 1 │ P, 0, 0].slice(-1, 4)` is `[0]` (Codex). `splice`'s removed Array counts what the call removes at old length f + b. An outcome that leaves no Array, or a window over everything, counts as 0. A `with` whose index may be out of range keeps its f + b cells as Error cells, since an out-of-range index is treated as a failed one (§4.2, §7). A failed `flat` depth takes its least count over every depth instead (§4.3). The checker finds the formula equal to the minimum over every width (§11).

**Calls that write nothing change nothing (D16).** Under write-based identity, AGENTS.md treats an Array operation that writes nothing as a no-op, and an argument irrelevant to the result must not introduce poison. So these leave the Array unchanged, whatever their other arguments, a failed start included:

- `splice(s, 0)` with no items;
- `copyWithin`, at each cell that every width covering it would copy onto itself; with identical starts that is every cell (AGENTS.md: "controlled `copyWithin` with proved identical source/destination starts ignores `end`").

**An irrelevant comparator (D16).** `sort` and `toSorted` of fewer than two sortable values, present and not `undefined`, need no comparator (spec §7), so even a failed one changes nothing: the sort keeps its ordinary permutation, hole rules and prescribed writes, as with a ready comparator. `[ , 1].sort!(failed)` gives `[1, hole]`, as today in every mode (probe36). A pending value counts while it may be sortable, and so does a window, which may hold sortable values. Corrected in v18: v16 and v17 exempted only an Array of at most one element.

**The split (D15).** A write or edit at a clamp-safe front coordinate s > f first splits the window at s:

- the positions f to s − 1 certainly exist, so they become Error cells holding the operation's cause, each with the Errors of the values that may be in it (D10);
- the suffix loses its first s − f cells, which may lie among them;
- the window starts at s, and the operation applies at the prefix's end.

Assignment splits at any index, because it creates its position. From the end, a split at a clamp-safe back offset t > b is the mirror: the cells from back offset b to t − 1 become Error cells at the front of the suffix, and the prefix keeps its first f + b − t cells. A split moves the window but never removes it. The tables below give the combined results, with D16's Error cells, and the checker finds that none loses a fact the rules before D15 or D16 reported (§11).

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
| To the end, s > f + b | F, then b Error cells (D16), window, items as the new suffix |
| s ≤ f < s + d (spans into the window) | F[0:s] + items, window, B without its first s + d − f cells |
| f < s ≤ f + b | F, then s − f Error cells, then the items, window, B without its first s + d − f cells (D15) |
| s > f + b | F, then b + items Error cells, then a window: B and the items lose their indexes, and the deletion may miss them all (D16) |

`splice(-t, d, items)` (deletion runs toward the end):

| Case | Result |
| --- | --- |
| t ≤ b | Ordinary inside B |
| b < t ≤ f + b, to the end | The first f + b − t cells of F, window, items as the suffix |
| b < t ≤ f + b, d given; r = t − d | The first f + b − t cells of F, then the window, then the items followed by the last r cells of B. If r > b, r − b Error cells come before B (D15). |
| t > f + b, to the end | A window, with the items as the suffix: a start that clamps to 0 deletes everything |
| t > f + b, d given | The start may clamp to index 0, but the cells behind the deletion keep their offsets from the end: the last min(b, f + b − d) cells of B stay in the suffix, none when d ≥ f + b. Error cells before the window make up the least length, f + b − min(d, f + b) + items (D16). |

Failed controls:

| Case | Result |
| --- | --- |
| Start or count failed, on an empty Array | Neither matters: every start is index 0 and nothing can be deleted, so the result is the items |
| Start failed, d = 0, no window | Every cell becomes an Error cell; the length grows by the number of items. With no items the call changes nothing. |
| Start failed, d = 0, no items | Nothing changes, with or without a window (D16) |
| Start failed, any other case | Every cell loses its indexes: f + b − min(d, f + b) + items Error cells, then a window (D16). To the end, a window with the items as the suffix. |
| d failed, front start s ≤ f | F[0:s] + items, then a window, with no suffix |
| d failed, start at the end of an Array without a window | An ordinary append |
| d failed, any other start | F, then a window. A start t > b from the end keeps only the first f + b − t cells of F, none when t ≥ f + b. Error cells before the window make up the least length: the start's index at old length f + b, plus the items (D16). After a clamp-safe front start the items keep their place (D15). |

Derived methods:

- **`push(items)`** extends the suffix. **`unshift(items)`** extends the prefix. Both return the new length, which is the window's cause (§3.3); the receiver still changes.
- **`pop()`** removes the last suffix cell when b ≥ 1. When b = 0, the prefix's last cell joins the window, because it may be the cell removed, and `pop` returns the window's compound Error extended by that cell's Errors, as `at(-1)` does (§3.3). The extended Error is also the window's new compound Error. **`shift()`** is the mirror.
- **`length = n`** with n ≤ f truncates and removes the window. With n > f, the result is F followed by n − f Error cells, and the window is gone.
- **`reverse()`** swaps F and B, each reversed. **`toSpliced`** and **`toReversed`** are copy forms of the rules above.
- **`splice`'s removed Array** is the deleted range, copied by `slice`'s rules (§4.3): `slice(s, s + d)` for a front start. For a start t from the end it is `slice(-t, -t + d)`, or `slice(-t)` when d ≥ t, as long as t ≤ f + b. A larger t may clamp to index 0:
  - deleting to the end gives f Error cells, then a window, then the whole suffix, which is deleted in every outcome (D16);
  - a count d ≤ f + b gives d Error cells, since d cells are deleted in every outcome;
  - any other count gives f + b Error cells, then a window (D16).

  With d = 0 the removed Array is empty. With a failed start or count it is the failure's Error. The checker finds this rule exact (§11).

### 4.2 Width-preserving writes

Positions do not move. A write at a position that certainly exists keeps its value (D15). A write whose position may not exist joins the window, and the cells it may hit keep their count as Error cells (D16, §8).

- **`a[i] = v`.** With i < f the write is ordinary. With i = f, v joins the prefix and the suffix loses its first cell, because the window may be empty and the write may have hit that cell. With i > f, the cells from f to i − 1 become Error cells and v follows them in the prefix (D15): the write makes the length at least i + 1, so all those positions exist. The suffix loses its first i − f + 1 cells, which the write may have overwritten or skipped.
- **`delete a[i]`** follows `a[i] = v` with a hole for v when i < f + b. `delete` never grows the Array, so a larger i may lie past the end: the hole joins the window, and the suffix's first i − f + 1 cells, which the hole may hit, become Error cells after the prefix (D16). `delete a[5]` on `[1,2 │ window │ 9]` gives `[1, 2, Error │ window]`.
- **`with(i, v)`** is certainly valid when i < f + b, or −i ≤ f + b. A valid call with i ≥ 0 follows `a[i] = v`. For a valid `with(-t, v)` the suffix is untouched:
  - t ≤ b is ordinary;
  - t = b + 1 adds v to the front of the suffix and removes the last prefix cell;
  - a larger t keeps the first f + b − t prefix cells, and v, then t − b − 1 Error cells, join the front of the suffix (D15).

  Otherwise its validity depends on the window. An out-of-range index is treated as a failed one (§7, v31), so in those outcomes every cell is an Error cell, and the copy keeps f + b Error cells, with the window after them (D16). Until v31 such a copy was a window over everything, because in those outcomes there was no copy.
- **`fill(v, s, e)`**, including ranges that span the window such as `fill(v, 1, -1)`. A cell takes v if every possible width puts it in range, keeps its value if none does, and otherwise becomes an Error cell in place (D16). When e is a front index and s is omitted or a front index, the window is first split at the smaller of e and f + b; when s counts from the end and e is omitted or counts from the end, at the smaller of −s and f + b from the end (D15). So `fill!(0, -5)` on `[1 │ window │ 8,9]` gives `[window │ 0, 0, 0]`. Other ranges are not split: they start at the front and run to the end, or mix ends, and the same cells cannot be known from both ends (§8). With s or e failed, every cell that some value could cover becomes an Error cell holding the cause, v's Errors and its own old value's Errors (§3.3). Today's rule, shared with Unordered, keeps only the cause (probe27); D9 changes it in every mode.
- **`copyWithin(t, s, e)`.** A cell keeps its value if no width puts it in the target range, or if every width that does would copy it onto itself (D16). It takes its source if every width covers it and the source is the same known cell for every width. Otherwise it becomes an Error cell in place (D16). It is not split (§8).

### 4.3 Copies

A result that is only partly known needs no extra rule. It is an Array with its own prefix, window and suffix, or with Error cells when its count is known, and every rule here applies to it again. Examples on `[A,B,C │ window │ Z]`:

| Operation | Result |
| --- | --- |
| `slice(1, 3)` | `[B, C]`: wholly inside the prefix |
| `slice(1, 4)` | `[B, C, Error]`: three cells in every outcome; the third may be a window cell or Z, so it holds both's Errors |
| `slice(1, 5)` | `[B, C, Error │ window]`: the count depends on the width, and is at least 3 (D16) |
| `slice(-1)` | `[Z]`: from the end |
| `splice!(1, 3)` | Receiver `[A │ window]`; removed `[B, C, Error]` |
| `copyWithin!(0, 2)` | `[C, Error, Error │ window │ Z]`: cell 0 always takes C, cells 1 and 2 take a window cell or Z (D16), and Z is never a target |
| `pop()`, then `pop()` | Z, then the window's Error; the receiver becomes `[A,B │ window]` |

- **`slice(s, e)`.** Ranges use the same "in range for every width" test as `fill`.
  - **Same anchor, clamp-safe.** Both ends are front indexes with e ≤ f + b, or both count from the end with −s ≤ f + b; an omitted end counts from the end. The copy's length is their difference, and the cells that may come from the window become Error cells holding the window's compound Error plus the Errors of the suffix cells that may land there (§3.3). Example: `slice(-2)` on `[1,2 │ window │ 9]` gives `[Error, 9]`.
  - **Empty for every width.** Same anchor with e ≤ s, an end of 0, or a start t from the end with a front end e ≤ f + b − t. The result is `[]`.
  - **Otherwise** the copy is:
    - the prefix cells that every width puts in range, when the start is a front index;
    - then Error cells, up to the least length (D16);
    - then a window;
    - then the suffix cells that every width puts in range, when the end is omitted or counts from the end.

    Examples: `slice(-5)` on `[1 │ window │ 8,9]` gives `[Error │ window │ 8,9]`, and `slice(1, -1)` on `[1,2,3 │ window │ 9]` gives `[2,3 │ window]`.
- **`concat`.** A failed part root contributes a window at its position. Windows merge, and the cells between them become Error cells after the prefix, since they exist in every outcome (D16). Parts without a window extend the suffix.
- **`flat(depth)`.** Nested windows merge as with `concat`, and a ready depth keeps the least length, each element counting its own least length at that depth (D16). A failed nested expansion, or a `flat(Infinity)` edge that closes a cycle, contributes a window at its position (D11). A failed depth follows E11's rule (§4.0), which is authoritative here since v31. The region runs from the first element whose cell count depends on the depth to the last such element. It keeps its least count over every depth as Error cells after the prefix, counting cells nested at every level (D16), and a window holds the rest; a region with the same count at every depth makes Error cells and no window (D1). `[[1,2], []].flat(failed)` has two cells at every depth, so it is two Error cells with no window, and a Complete loop delivers both as Error items (D13, D14). v25's row made `[Error, Error │ window]` there (Codex). The elements before and after the region keep their positions: a scalar keeps its value, and an element with one cell at every depth whose content depends on the depth, such as `[7]` or `[[7]]`, becomes an Error cell in place. So `[[7]].flat(failed)` is one Error cell with no window: its length is 1 in every outcome, and a loop delivers the Error as an item (D13). `[[A,B],C].flat(failed)` gives `[Error │ window │ C]`; today it gives `[Error, C⚑]`. `[[[A,B],C],[]].flat(failed)` keeps two Error cells before its window, since every depth gives at least two cells. The same least count gives the length's lower bound while the depth is pending (plan §5.2).
  - **Its work, and the fallback.** The least count over every depth needs a walk through every nesting level of the region, which `flat`'s walk to a known depth does not do; it is bounded by the input's structure, and a cyclic region needs the counts' behavior over the depth. Phase 2 measures that walk, cyclic regions included (plan §5.14, E11). If it fails the work bounds, the fallback is v16's bound: the smaller of the region's count of present elements, since depth 0 keeps each as one cell, and its elements that are certainly not Arrays plus each nested Array's own such elements, which every larger depth keeps. The bound counts cells nested two levels down only through its first term, so it keeps one Error cell for `[[[A,B],C],[]].flat(failed)`. The checker finds it short of the least length in 453 of 14,205 `flat` cases, all of this kind, and `FLATDEEP=1`, the exact walk, in none (§11). Counting top-level elements only, as Gemini proposed, would lose even `[[1,2], []]`'s two Error cells (Codex).
- **`sort!`, `toSorted`.** Fewer than two sortable values need no comparator, so even a failed one changes nothing (§4.0, D16). Otherwise sorting consumes every value, so a window, an Error cell, a failed or throwing comparator or a failed value fails the sort as a whole, in every mode, as today (§7, v27). v26 made the f + b cells Error cells before the window instead, and every cell an Error cell after a failed comparator.

### 4.4 Reads and searches

| Read | Result |
| --- | --- |
| `a[i]`, `at(i)`, i ≥ 0 | i < f: the cell. At or past the maximum length: `undefined` (D1). Otherwise the candidates of §3.3, which the maximum narrows: when every one holds one value v, the window's repeated value included, v (D5, E11). Otherwise the window's compound Error with the candidate suffix cells' Errors, or only its cause with them where the window cannot sit at i (§3.3) |
| `at(-t)` | t ≤ b: the cell. Beyond the maximum length: `undefined` (D1). Otherwise the candidates of §3.3, which the maximum narrows: when every one holds one value v, the window's repeated value included, v (D5, E11). Otherwise the window's compound Error with the candidate prefix cells' Errors, or only its cause with them where the window cannot sit there (§3.3) |
| `length` | The window's cause (§3.3) |
| `includes(x, from)` | A start at or past the maximum length (D1) or the native limit, such as `Infinity`, leaves the range empty in every outcome: `false`. A start more than the maximum length or the limit before the end, such as `-Infinity`, acts as 0. `true` if a cell inside the range for every width matches, or a guaranteed member all of whose positions lie in the range (§3.3). If −from ≤ b, the range lies inside the suffix: no match gives `false` unless an Error cell there may hold x, which gives that cell's Error. Otherwise, unless the maximum keeps the window out of the range (below), a miss gives the window's compound Error with the Errors of the Error cells in the range (§3.3). |
| `indexOf(x, from)` | The same empty range and clamp as `includes`: −1, or a start of 0. from < f: scan F from `from`; the first match or Error cell decides, a match giving its index and an Error cell its Error, and reaching the window gives the window's compound Error. If −from ≤ b: no match and no Error cell in that suffix range gives −1. A match there gives the window's cause, since only its index is unknown, with the Errors of any Error cells the scan meets before it. Otherwise the window's compound Error. |
| `lastIndexOf(x, from)` | A start more than the maximum length (D1) or the native limit before the end, such as `-Infinity`, gives −1, and `Infinity` scans from the end. from < f: scan back inside F from `from`; the first match or Error cell decides, a match giving its index, an Error cell its Error, and none −1. When the scan starts inside the suffix, with `from` omitted or −from ≤ b, a match there gives the window's cause, since only its index is unknown, with the Errors of any Error cells the scan meets before it. Otherwise the window's compound Error. |
| `join`, `toString` | The window's compound Error and the Errors of the prefix and suffix cells |
| Iteration | Sequential delivers F, then one final Error item, and the loop ends (D13, v30). The item is the same Error as Unordered's last cell: the window's compound Error with the Errors of the suffix the loop leaves out (D4, D9). It is delivered as an item that may still be pending, as pending values are, so the loop waits only for what decides that the window is there (§5). An Unordered Chain reads the prefix and that Error cell (D4) and delivers both, in any order. A Complete loop runs no body and fails with the window's cause, as soon as the window is certain (D14, §5). The suffix is not iterated: it has no front index. In every mode an Error cell, marker or stored Error is delivered as an Error item and does not end the loop (D13). The capacity tail is a window (D12), so a loop ends at it in the same way: Sequential and Unordered deliver the cells below the native limit, then the tail's compound Error as one Error item; a Complete loop runs no body and fails with the tail's cause, as soon as the tail is certain (D4, D13, D14). |
| Loop metadata on a delivered cell, in Sequential | The loop delivers F's cells and the final Error item, so `index`, `first`, `length`, `revindex` and `revindex0` count those items, and `last` is true only on the Error item (v30). Until v30, `length`, `revindex` and `revindex0` read the window's cause, and so did `last` on the last prefix cell when there was no suffix. |
| `hasError`, `getErrors` | `true`. `getErrors(a)` collects the window's compound Error and the Errors of the prefix and suffix cells, each once (D10); at a read, `getErrors` gives that read's Error (§3.3) |
| `isPoisoned` | False for the Array itself, which is a healthy value. True for a path whose read returns the window's Error, such as an index past the prefix or `length`. Repair at the Array truncates (§5). |

A position read reports what a one-cell copy of that position holds, so `a[i]`, `at(i)`, `slice(i, i + 1)[0]`, `pop` and `shift` agree on the Errors they name as well as on `hasError` and every healthy value (§3.3, D2).

Searches apply the search contract's directional rule to the range that every width shares: the first match or obstruction in scan order decides `indexOf` and `lastIndexOf`, and `includes` returns `true` on any certain match, a cell or a guaranteed member, and needs every possible match excluded for `false` (data-limitations.md, "Search completion"). v25's rows let a match in F decide even behind an Error cell, and its checker never placed an Error cell beside a window (Codex; §11). A window with a healthy repeated value v holds neither a match nor an obstruction for a search of another value, and a search for v finds it in the window only where a cell certainly exists (D5). With a maximum m (D1), the window can occupy only the front positions f to f + m − 1, and from the end the positions b + 1 to b + m. A range that starts at a front index s ≥ f + m never holds it: a suffix cell lies inside the range for every width from index s − f on, and may lie inside it from index max(0, s − f − m), so the search decides over those cells as over the suffix alone, with the window's cause where only the width decides (D2). The mirror holds for a range that ends more than b + m from the end. So on `[window of at most 1 │ P, 0, 0]`, `includes("Z", 2)` is `false` at once, though P never settles (Codex).

### 4.5 Operations indexed from the end

Every controlled method with an end-relative form uses the back coordinates of §4.0:

- `push` and `pop`;
- `at(-t)` and `with(-t, v)`;
- `slice` with negative bounds, and `splice(-t, …)` and `toSpliced(-t, …)`;
- `fill` and `copyWithin` with negative arguments;
- `includes`, `indexOf` and `lastIndexOf` with a negative `fromIndex`, and `lastIndexOf`'s backward scan;
- `reverse` and `toReversed`, which swap the ends;
- `concat`, which keeps the receiver's suffix behind parts without a window, and `flat`, whose trailing non-Array elements stay known.

A read from the end past the suffix may land on the prefix's last cells, as a front read past the prefix may land on the suffix's first cells, so both report those cells' Errors with the window's compound Error (§3.3). `pop` and `shift` already did.

The controlled method table has no `findLast`, `reduceRight` or `map`. Script arithmetic such as `a[a.length - 1]` fails while there is a window, because `length` is the window's cause; `at(-1)` works.

## 5. Ways out of the window

**The window disappears** through:

- **Truncation.** `a.length = n`, `a.splice!(n)` or `a.splice!(n, Infinity)` with n ≤ f, optionally inserting items.
- **Repair (D3)** at the Array's placement, which truncates to the prefix. If that placement also has its own flag, from a kernel path or scope failure or a failed sort (§7), the same repair clears it: one repair does both. The truncation is an ordinary write at the repaired placement, so every other holder of the value, such as `b` after `var b = a`, keeps the window under copy-on-write.
- **Copies that exclude it.** A `slice` that lies inside the prefix or inside the suffix.
- **Replacing the Array.**

A whole-Array lookup such as `var b = a` is not a way out: it shares the value, window included (§3.5), and copy-on-write copies only on a later write. A Complete receiver gets the window's cause instead (D14). A Sequential loop that pushes each item into a new Array builds a copy without a window: the prefix, then one Error cell holding the window's Error (D13, v30).

**The window becomes Error cells** when the count is known again: `a.length = n` with n > f, or `a.splice!(s)` with f < s ≤ f + b. A same-anchor, clamp-safe `slice` copy also has Error cells instead of a window. With a maximum, so does any operation whose outcomes up to it leave one length (D1): `[A │ window of at most 2 │ B].splice!(0, 5)` is `[]`.

**The boundary moves** through writes and edits at positions that certainly exist (D15). The prefix grows to the end of the written cells, the cells skipped become Error cells, and the suffix loses the cells that may lie before the written ones. Writes and edits from the end do the mirror. For example, `a[f] = v` adds one cell to the prefix and takes one from the suffix, and `a[f + 2] = v` adds two Error cells and v and takes three.

`unshift` and `push` grow the known regions and leave the window as it is. `shift` and `pop` never empty the window.

**Early answers (D14).** A window is certain at a reader's program position when no earlier unfinished operation can remove it in some outcome. Only the ways out above can: a length write, or a write whose pending key may be `length`, a `splice!` or `toSpliced` to the end whose front start may be at most f + b, a `slice` whose pending bounds may exclude the window or fix its count, repair and replacement. Every other operation keeps, moves or widens the window: `push`, `unshift`, `pop`, `shift`, writes, `reverse`, `sort`, `fill`, `copyWithin`, other splices and failed controls. Once the window is certain, `hasError` is true, a Complete loop fails without running a body, a Complete whole lookup returns the window's cause and a Sequential loop knows its final Error item, all at once. The capacity tail is certain once the length's lower bound (plan §5.2) passes the native limit, and then the same holds for it. The Complete loop and lookup fail with the window's cause, which waits only for an earlier pending control that may add a cause, since they consume no member (§3.3). `getErrors` of the Array can still wait, because an earlier pending operation can add to the compound Error, as a failed control or a pending value falling into the window does (D2).

For example, `a = [1,2,3]; a.splice!(1, P)` with P rejected leaves `[1 │ window]`.

- `b = a.concat(Q)`, with Q a held Array of unknown length, leaves the window certain in `b`: `hasError(b)` is true and a Complete loop over `b` fails, both at once, while `getErrors(b)` waits for Q. Waiting for the whole layout would hang that loop if Q never settled. A pending `a.push!(Q)` would not show this: it adds one cell, a known width, while Q is held (Gemini, Codex).
- A pending `a.length = N` instead makes `hasError(a)` and a Complete loop over `a` wait for N. N ≤ 1 removes the window. A larger N turns it into Error cells, over which the loop runs with Error items (D13).

Scripts cannot learn f or b. They reach the prefix by Sequential iteration, which delivers F before stopping, and the suffix through `at(-k)`, `pop` and `reverse`.

## 6. Spanning and swallowing

These are the cases from your list, gathered from §4.

**Operations that start before the window and end after it:**

- **Deletion runs into the window.** `splice(s, d)` with s ≤ f < s + d. The prefix keeps [0, s) and the items. The suffix loses its first s + d − f cells, because they may be deleted, and the window stays.
- **Deletion to the end** from inside the prefix removes the window and the suffix.
- **Ranges with one end at each side.** `fill(v, s, -t)`, `copyWithin(…, -t)` and `slice(s, -t)` change prefix and suffix cells that are inside the range for every width. The window's cells stay unreadable, and a `slice` keeps the window inside its copy.
- **Edits from the end** delete toward the end, so they reach across the window only by starting inside it. The prefix then keeps its first f + b − t cells, and the suffix keeps the cells behind the deletion. A clamp-safe start keeps the items too, with Error cells for the cells it skips (D15). A start that may clamp to index 0 still keeps the last min(b, f + b − d) suffix cells, which lie behind the deletion in every outcome, and the other cells that exist in every outcome, the items included, become Error cells (D16).

**Operations that create a window swallowing the existing one:**

- A failed start or a failed deletion count starting in the prefix covers everything from its start, including the window and the suffix. The cells that exist in every outcome stay as Error cells (D16): `[1,2 │ window │ 9].splice!(failedStart, 1)` gives `[Error, Error │ window]`. With no deletion and no items, a failed start changes nothing.
- `concat` of two Arrays with windows merges them into one window. The cells between them exist in every outcome, so they become Error cells after the prefix (D16), and the cells after the second window stay known from the end: `[A │ window │ B].concat(failedPart, [C])` gives `[A, Error │ window │ C]`.

## 7. Whole-Array failure

After a whole-Array failure, nothing works through that path, including `push`, `unshift`, `pop` and `shift`, until repair, replacement or deletion (AGENTS.md, "an own-path blocker governs all access"). Explicit repair always works on a blocked path; what the blocker refuses is ordinary writes such as `a.length = lastGoodSize`. After a window or Error cells, `push` and `unshift` add known values. `pop` and `shift` return the known cell at their end, or the window's Error once that end is empty.

**D6, D7 and D8, decided; revised in v27 for `sort`.** Today's whole-Array cases on an existing Array become a window or Error cells in every mode, except a failed sort, which stays a whole-Array failure:

| Failure | Sequential and Complete (D6, D8) | Unordered (D7) | Today, in both streaming modes |
| --- | --- | --- | --- |
| `a.length = failed`, or `a[failedKey] = v` | A window over everything for a failed `length`. A failed key may be `length`, so it keeps only the cells that every new length keeps, as Error cells (D16, below) | The length stays, and every cell becomes an Error cell | Repairable status over the current data (iterate-plan.md, "Assigned length validity") |
| `delete a[failedKey]` | Every cell an Error cell: `delete` keeps positions, and any cell may become the hole | The same | Repairable status over the current data |
| `sort!` with a failed comparator or preparation | Repairable status over the unsorted data, as today (v27) | The same | Repairable status over the unsorted data |
| `toSorted` or `sort()` with the same failure | Root Error, as today (v27) | The same | Root Error |
| `with(failedIndex, v)` | A copy whose every cell is an Error cell | The same | Root Error |

Complete today fails the whole Array in every row.

**Invalid values (v31, your decision).** A value that makes the call invalid is treated as a failed one in every row, with its validation Error as the cause, since providing it is an error: `a.length = -1`, `a[-1] = v`, `a[{}] = v`, `delete a[{}]`, and an out-of-range `with` index such as `with(5, v)` on two cells. Today each fails the receiver or the copy as a whole, in every mode (probe37). So a pending `length` value, key or `with` index no longer holds the receiver's or the copy's validity: `[A, B].with(p, "z").slice(0, 0)` and `a.length = p; a.slice(0, 0)` are `[]` at once. "Failed" in this document means a rejected or poisoned control, or a value that makes the call invalid. Array method controls are converted natively, so `with`'s index is the only method control whose value can be invalid.

**The least length (D16).** On an Array that already has a window, a row that makes every cell an Error cell turns its f + b cells into Error cells and keeps the window after them. A failed comparator changes nothing when fewer than two values are sortable, in every mode, since no comparator runs (§4.0). A failed `length` keeps no cell, since the length may become 0. A failed key may be `length`, so it keeps min(f + b, v) Error cells before its window when v is a valid length, f + b being the length on an Array without a window, and no cell otherwise, since an invalid length, like a failed one, leaves a window over everything (§4.0).

**Why Unordered changes too (D7).** Today a rejected `length` or key write leaves Unordered's whole Array under repairable status, so every access through it reads the failure until repair. With D7 the length stays and every cell becomes an Error cell, which scripts overwrite or delete like any cell. Since v31 a pending value no longer holds the Array's validity, because an invalid value is treated as a failed one (above).

**Sort stays whole (v27, from Codex's review of plan v41, which you agreed to).** Take `a = [B, P, C]; a.sort!(); a.unshift!(x); a[0]`, where P is a pending element. `a[0]` waits for P in every mode, as today (probe25), because a rejected P fails the whole sort. v26 answered x at once, at the price of losing repair's pre-sort data and revising the sort contract. A comparator's result must be synchronous (probe25), so only the elements can hold a sort pending.

**The costs:**

- In every mode, repair can no longer give back the old data after a failed or invalid `length`, key, `delete` key or `with` index. After Error cells it has nothing to restore: they are ordinary data, overwritten or deleted like any cell.
- Unordered needs no window for this.

Until v27 these costs also covered `sort`, whose normative contract (iterate-plan.md §13) changed in every mode. It now stays.

**Whole-Array failure stays,** in every mode, where nothing about the Array is uncertain, where there is no Array, or where a requested ordering failed:

- **The receiver value itself is an Error:** a failed Promise, a failed expression, or a failed receiver or ancestor path. There is no Array to hold a window.
- **An operation that certainly failed and changed nothing:** an unsupported method or mode, or a failed authority or category check. The data is known, and repair restores it unchanged.
- **A failed sort (v27).** With two or more values that may be sortable, `sort!`, the copying `sort()` and `toSorted()` consume every value and order them, so a failed or throwing comparator, a comparator result that is not a Number, a rejected or poisoned value, an Error cell or a window fails the sort as a whole, as today (spec §7; iterate-plan.md §13). `sort!` stages the permutation privately, reports the failure in its direct result and keeps its receiver's pre-sort data under repairable status. One repair clears the flag and gives back that data, truncated to its prefix when it has a window (D3, §5). The copies return a root Error and leave their source unchanged. Fewer than two sortable values need no comparator, so even a failed one changes nothing (§4.0, D16). The cost is the wait: while a sort may still fail, every read of its result waits, a suffix the sort cannot move included (Codex).

The first two come from outside the Array's own rules: the receiver's value and path, or the kernel's dispatch and scope rules. The third is a requested ordering that could not be established. A value that makes the call invalid is no longer among them: since v31 it is treated as a failed one (above). No other Array operation fails an Array as a whole for an uncertain layout. The kernel still flags what its own failures break, in every mode:

- **A scope failure** flags the whole Array when the selected mutation scope is the Array. With scope `a`, a failed `a[0].m(P)` blocks `a[1]` until repair, which restores the retained data; with scope `a[0]`, `a[1]` stays readable (probe30).
- **A path failure** flags the placement it broke, a hole included. After `a = [1]; a[3].x = 1`, the length is 4, `a[3]` reads the path's Error, and repair leaves `[1, hole, hole, hole]` (probe29).

After a window or Error cells, `push`, `unshift`, insertions and writes all work.

**Unordered's regional rules stay** (poison-policy-plan.md §2):

- **A failed start:** the inserted items go to the fallback position, healthy, with no marker. That position is the captured end, or the latest boundary that the start's known bounds allow.
- **A failed part** (`concat`, `flat`): one marker cell where the part would be, and the later cells stay healthy.
- **A failed deletion count:** nothing is deleted, and every cell from the start whose survival is uncertain becomes a structural Error. For example, `[A,B,C].splice!(1, rejected)` gives `[A, Error, Error]`.

## 8. Coarse rules and what they lose (D5, revised by D15 and D16)

Two simplifications make the rules coarse:

- **One window per Array.** A known cell between two uncertain runs loses its indexes; since D16 it keeps its count as an Error cell. Storing no cells does not change this, because it is about how many windows are tracked: two windows would be a list of regions, which is per-region status again.
- **Only a maximum on the window's width (D1, v27).** Every position at or after the window's start and below the maximum length is unreachable from the front, unless every cell that may sit there holds the window's repeated value (D5). The suffix stays reachable from the end, with `at(-k)` and `pop`, and from the front after `reverse`. A new window takes the indexes of every known cell it may overlap, and the cells that exist in every outcome stay as Error cells (D16).

Two kinds of fact used to be lost. D15 recovers both where the position certainly exists:

1. **A write past the prefix.** On `[1,2 │ window │ 9]`, `a[4] = "v"` puts "v" at index 4 in every outcome. D15 gives `[1,2, E, E, "v" │ window]`: cells 2 and 3 certainly exist with unknown content, and 9 loses its index from the end, because the write may have hit it. Cells 2 and 3 may hold it, and so may the window (D16). Before D15 "v" joined the window too, and `a.splice!(1, pendingCount); a[4] = "v"; a[4]` waited for `pendingCount`; it now reads "v" at once, as today.
2. **An edit that starts inside the window.** On `[1 │ window │ 9]`, `a.splice!(-2, 0, "x")` always puts "x" third from the end. D15 gives `[ │ window │ "x", E, 9]`. Cell 1 loses its front index, because "x" may land before it; the Error cell may hold it (D16).

D16 then recovered the count. Before it, cells that certainly exist could join the window, so the least length was lost, and calls that write nothing could change the Array. On the checked cases it reports more facts in 21,963 and fewer in none (§11).

Facts still not reported:

- the value of a write or edit at a position that may not exist: `delete a[i]` with i ≥ f + b, and `splice` starts beyond f + b from either end. Assignment has no such limit, because it creates its position. The cells involved keep their count as Error cells (D16);
- a fact that holds at both ends of one cell, when the cells that may sit there differ. When the window may be empty, one cell can have both a front index and an index from the end, and the model keeps each cell at one end. The repeated value recovers such a fact where every candidate holds it: on `[window │ 9]`, `fill!(0)` leaves a window of 0 before 0, so `a[0]` and `at(-1)` both read 0 (D5, v27; Codex). `fill(v, 0, -1)` on `[A │ window │ B]` still loses `a[1]`, which may be v or B;
- an upper bound on the length after a failure of unknown count, such as a missing contribution (D11): while such a failure is pending, an answer that a position does not exist waits for it (§3.4). Since v27 the window keeps a maximum wherever every outcome bounds its count (D1).

One rule over every outcome (E11, §4) recovers two more: `copyWithin`'s cells, which the rows did not split (1,681 cases), and cells nested two levels down inside a failed `flat` depth's region (475 cases).

Two earlier losses are gone:

- **Merged windows of known width.** Error cells now keep every known index.
- **`slice`.** Its "in range for every width" rule (§4.3) keeps the cells that every width puts in range.

Recovering the first fact still not reported, and the second where the candidates differ, would need several uncertain regions, which is per-region status again. v27's maximum and repeated value recover the rest (D1, D5).

**A write past the prefix still takes suffix cells' indexes.** It may hit a suffix cell when the window is narrow: on `[1,2 │ window │ 9]`, `a[4] = "v"` gives `[1, 2, Error, Error, "v" │ window]`, because with a window two cells wide 9 sits at index 4. A write whose position may not exist, such as `delete a[i]` with i ≥ f + b, joins the window: the cells it may hit become Error cells (D16), and its value is dropped, so only an Error value adds to the compound Error. Edits behave the same.

**Failed controls take more indexes:**

- a failed count starting inside the window takes the whole suffix's indexes;
- a failed start takes the prefix's too, because the start may be 0 (§4.1).

The cells that exist in every outcome stay as Error cells (D16).

## 9. What changes from today

- **`length`.** After a count-changing failure, `length` and the counts `push` and `unshift` return read the window's Error. Today they read the fallback count.
- **Appends.** An append after a count-changing failure has an unknown front index. Today it is healthy at its fallback index.
- **Writes past a failure** keep their value at their index, as today. The cells between the prefix and the write become Error cells, where today they keep their values behind flags (D15).
- **Lost cells.** Only cells whose existence is uncertain are dropped into the window. A cell that exists in every outcome but lost its content or its indexes becomes an Error cell (D16). Today both stay stored at their fallback positions, behind flags.
- **Calls that write nothing** change nothing, whatever their arguments (D16): `splice!(s, 0)` with no items and a `copyWithin!` whose cells would copy onto themselves. A failed comparator is irrelevant to a `sort!` of fewer than two sortable values, as today (§4.0).
- **Reads past the end** of every outcome answer at once in every mode when the failure keeps a maximum (D1, v27), as today's Sequential does from its fallback layout, where today's Complete waits (probe34). They wait only while a failure with no maximum, such as a missing contribution of unknown count, is pending (§3.4).
- **A covering write** gives the window a repeated value, which reads past the prefix return where every candidate holds it (D5, v27). Today's fallback layouts store the written values at their fallback positions.
- **Error contents.** A window or Error cell keeps the Errors of every value that may be in it (§3.3). Today a structural Error keeps only its cause (probe27). Each cell one operation makes holds its cause, as today (probe28), combined with the Errors of the values that may be in that cell (D10).
- **Repair** truncates to the prefix (D3). Today it clears flags one cell at a time.
- **Whole-Array cases.** In Sequential and Complete, a failed `length` or key becomes a window, and a failed `delete` key or `with(failedIndex)` becomes Error cells (D6, D8). In Unordered all of them become Error cells (D7). A failed `sort` or `toSorted` stays a whole-Array failure in every mode, as today (§7, v27).
- **Complete** uses the Sequential rules (D8). Its lookups no longer wait for earlier controls that cannot change them, a failed Complete mutation commits its known effects, and capacity marks positions past the limit instead of failing the new Array.
- **Unordered** reads a window as the prefix and one Error cell, which also holds the suffix's Errors (D4).
- **Iteration** (D13, D14). Every one-slot Error reaches the loop body as an Error item, in every mode, and only a window or the capacity tail ends a loop early: Sequential delivers the cells before it and then one Error item, as Unordered does, and loop metadata counts that item. Today structural Errors are not delivered as items, and Sequential stops at the first one; a saturated structural run is credited in bulk without bodies, below the limit as well as past it (test/array-capacity-layout.test.js:715). A Complete loop over a window or the tail runs no body, and fails as soon as it is certain; a Complete whole lookup of such an Array returns the window's cause. Today Complete keeps a failed Array's old data under whole-Array status, which a lookup reads as the failure.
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
  - the repairable whole-Array status for today's whole-Array cases, in every mode, except a failed sort, and the whole-Array failure of the receiver or the copy for a value that makes the call invalid (§7, v31; probe37).
- **What is added:** the window state, with its maximum and repeated value (D1, D5), and its storage (§3.6), the rules in §4, the rendering for Unordered (§3.5), the split (§4.0, D15), the least length (§4.0, D16), and the early answers over a certain window (§5). Unordered keeps its fallback.
- **Docs and tests to revise:**
  - in the method specification: §1's Complete access gate, its mode table's Complete and Sequential rows, Complete's private mutation and its oversized-reception distinction; the preamble of "Publication by method family"; §2's captured-access validity fact; §3–§5; §8's Complete `flat` rules; and §10's flagged-hole edge cases and access rule. Until v26 this list named only §3–§5 and §10, so the old gate would have stayed in the specification (Codex). v26 also listed the sort exception to position-only recovery and §7's whole-Array sort failure, which v27 keeps;
  - iterate-plan §4 (sparse status), §9, "Assigned length validity", "Complete mode: strict access", "Complete mode receiving an oversized value" and "Oversized removed result in complete mode";
  - iterate-plan's skip and loop-failure text (one marker per missing contribution, skipped structural Errors, and a Complete target taking the first owed failure), its loop metadata after a window (§4.4), the Complete loop over a window (D14), and its capacity tail rules (D12);
  - poison-policy-plan.md's rule that structural markers are not streamed as ordinary payload Errors, and that Sequential stops at the first structural obstruction (D13);
  - poison-policy-plan.md §1's rule that a receiving Chain cannot reinterpret an earlier producer's issued semantics, which gets D4 as a stated exception;
  - poison-policy-plan.md §6 (markers in Sequential and Complete targets, and a Complete target's flag for missing output), and §7's "not every retained candidate", which D9 contradicts for windows and Error cells;
  - poison-policy-plan's sections on Sequential mode, pure insertion, failed deletion count, ordered fallback, the cross-mode transfer example, and the `with` rows;
  - poison-policy-plan's Complete sections: the mode table, "Complete mode", "Complete access gate", "Tracking complete-mode validity", the sentences that limit contribution-local `concat`/`flat` and the regional fallbacks to the streaming modes, and Complete's structural boundary for iteration. The expression-temporaries example should then contrast Unordered with Sequential, since Complete and Sequential now fail alike;
  - AGENTS.md's "repair never changes data", since repair of a window truncates, and its "Scope Poison and Repair" sentence that limits regional fallback to streaming controlled methods;
  - AGENTS.md's Language Graph (Array structure: suffix cells are placements counted from the end, and the window is neither a placement nor the length), Parent relationships (suffix keys counted from the end) and Refcount Indexing (the window as one Error and Promise contribution of its Array) (§3.6);
  - the plan's own rows that state the old rules (plan §10.5, item 5);
  - wherever a structural Error is said to hold only its cause, in every mode (D9), and the rule that a cell holds its operation's cause with its own values' Errors (D10);
  - the rules that make an invalid `length` value, Array key or `with` index fail the receiver or the copy as a whole, and a pending one hold its validity: the kernel's handling of an invalid final key on an Array, iterate-plan's "Assigned length validity" and the method specification's `with` rows (v31; probe37);
  - the tests that pin positional flags, structural Errors skipped by loops, markers in Sequential and Complete targets, Complete's access gate, Complete capacity failure, per-position tail causes and whole-Array status other than a failed sort's.

  Prompt 1 applies them with the other decided revisions.

## 10. Decisions

This section is the authoritative text of the decisions of plan §10.5 item 5; the plan lists them only by name.

Claude decided D11 and D12 under your rule of 7 December, which covers open items with a clear solution that conforms to the principles and the other contracts; you agreed to both on 8 December. v12 of this doc also reversed D4, which that rule does not cover; v13 restores it.

- **D1. One window, of unknown width with a maximum when every outcome bounds it.** Decided on 7 December. A failure that leaves the count known makes Error cells instead (your proposal). The window replaces the positional flags of failed Array controls; kernel path and scope failures still flag their placement (§7, probes 29 and 30). Revised on 8 December (v27), from Codex's review of plan v41, which you agreed to: the window keeps a maximum width when every outcome bounds its count, so a read at or past the maximum length is `undefined` at once. A failed control's outcome is the union of its values' outcomes, so a failed `splice` start or count, `slice` bound or `flat` depth over finite data keeps the success outcomes' maximum, while a missing contribution with no declared bound (D11), a failed `length` or key and the capacity tail have none. Applied on 9 December (v32) to declared bounds, from Codex's review of plan v46: a push-only entry's remaining `maximumCount` allowance bounds its missing contribution in every outcome, so the window keeps it as its maximum (§3.2). When the outcomes up to the maximum leave one length, there is no window. The six reads of probe34 answer at once again, in every mode. As first written, D1 gave the window no bound, which made those reads wait (§3.3, §3.4, §8).
- **D2. Every Error inside the window is kept in one compound Error, and a read reports the Errors its answer depends on.** Decided on 7 December; refined on 8 December. The window stores no cells. A position read returns the compound Error with the Errors of the known cells that may sit there, as a one-cell copy, `pop` and `shift` do, and waits for the pending values that may be there. An answer that depends only on the width, such as `length` or a Complete loop failed by the window, returns the window's cause and waits for no absorbed value (§3.3). As first written, every read returned the whole compound Error and waited for every absorbed value, `length` included, and a position read left out the known cells that may sit there; you agreed on 8 December that facts are reported as early as possible, and that `at(-1)` reports what `pop` reports. A compound Error with pending children is later work. Extended on 8 December (v26), from Codex's review of plan v41: a value that every outcome keeps but whose position is lost stays a guaranteed member, so `includes` finds it, while its cells still read their Errors (§3.3). Without this, v41's rules lost an answer today's Sequential gives (probe41). v27 adds the window's maximum (D1) and repeated value (D5) to what it keeps.
- **D3. Repair truncates to the prefix.** Decided on 7 December. Suffix cells have no front index, so they are no more valid than window cells. Confirmed on 8 December (v29), after v28 briefly reversed it: one repair both clears the placement's own flag, if any, and truncates, in every mode, so a script author needs no notion of a window and no second repair. The truncation is an ordinary write at the repaired placement; other holders keep the window under copy-on-write. v28's substitute, copying into an ordered variable, does not truncate: a whole-Array lookup shares the value, and a loop that pushes each item left a window in its target (D11); since v30 it gives the prefix and one Error cell (D13).
- **D4. Unordered reads the prefix, then the window's compound Error as the last element.** Decided on 7 December. The rendering is applied at read time, and copy-on-write applies on the first write (§3.5). With D8, a Sequential reader keeps the window instead; since v30 a Complete reader's whole lookup or loop returns the window's cause (D14), and a Sequential loop delivers this rendering's items, in order (D13). Added on 8 December by Claude, to keep D9: the last element also holds the dropped suffix's Errors. Kept on 9 December (your decision) against Gemini's and Codex's proposal to keep the suffix after that cell, `[1,2,3, Error, 5,6]`, which an Unordered Chain running the same program produces itself: a copy should not hold cells that the ordered value's iteration does not deliver (D13). The cost: on the copy, `at(-1)` and `includes(6)` no longer find the suffix that the ordered original still reads from the end. An Unordered Array never has a window of its own, so the rendering applies only to a value received from a Sequential or Complete Chain.
- **D5. Accept the coarse rules and the two losses in §8.** Decided on 7 December. E11's one rule (8 December) recovers the `copyWithin` and nested `flat` losses; on the checked cases no representable state reports more than it (§11). Writes and edits inside the window join it; only Error values change its compound Error. They can still absorb suffix cells, and failed controls can absorb more (§8). Revised on 8 December by D15, which recovers both losses where the position certainly exists, and again by D16: a cell joins the window only when its existence is uncertain, so absorbed cells that certainly exist keep their count as Error cells. Revised again on 8 December (v27), from Codex's review of plan v41, which you agreed to: a window whose every possible cell holds one value keeps that value, so `[window │ 9].fill!(0)` reads 0 at both `a[0]` and `at(-1)`, a fact §8 listed as lost, and another value in the window breaks it. With D1's maximum, §8's loss of every upper bound remains only after a failure of unknown count.
- **D6. Today's whole-Array cases on an existing Array become a window or Error cells in Sequential, except a failed sort** (§7). Decided on 7 December. Whole-Array failure stays for an Error receiver and for an operation that certainly failed and changed nothing. Revised on 8 December (v27), from Codex's review of plan v41, which you agreed to: a failed `sort` or `toSorted` with two or more possibly sortable values stays a whole-Array failure in every mode, as today, so repair restores the pre-sort data and the copies return a root Error. The price is the wait while a sort may fail (§7). Extended on 9 December (v31, your decision): a value that makes the call invalid is treated as a failed one, since providing it is an error, so `a.length = -1`, `a[-1] = v`, `a[{}] = v` and `with(5, v)` on two cells follow the same rows instead of failing the receiver or the copy as a whole (probe37), and a pending such value no longer holds the Array's validity. Codex and Claude had recommended the opposite, whole-Array failure for rejected values too, which keeps repair's old data.
- **D7. The same per-cell rule in Unordered, instead of whole-Array failure** (§7). Decided on 7 December. Repair can no longer restore old data after these failures, nor, since v31, after an invalid value (D6). As first written, D7 also turned a failed sort into Error cells and revised the sort contract; v27 keeps sort whole in every mode (D6).
- **D9. No Error is lost, in any mode** (§3.3). Decided on 7 December (your rule). Windows and Error cells keep the Errors of every value that may be in them, in Unordered too. Today a structural Error keeps only its cause, in every mode (probe27). A read of such a cell waits for a pending value that may be in it, as D2 already requires for the window; the later compound Error with pending children removes that wait.
- **D10. One Error per origin** (§3.3). Decided on 7 December (your rule); its reading corrected on 8 December (your correction). Existing Errors travel only by reference, and each operation creates at most one new Error, its cause, which every cell it makes uncertain holds, as today's code does (probe28). A cell that may hold a value that is, contains or may become an Error holds a compound Error of the cause and that value's Errors, never its siblings' Errors. From plan v26 to v39 the docs read the rule as one Error shared by every cell with all their members, so a read of one cell reported its siblings' Errors and waited for their pending values; you pointed out that copying unrelated Errors between cells because they fall under one failed operation has no benefit. The quadratic growth that reading avoided does not arise: cells with equal sets share one compound Error and a larger set refers to a smaller one it contains, which keeps references linear (§11, `CELLSETS=1`).
- **D8. Complete uses the Sequential rules, window included** (§3.5). Decided on 7 December, on your argument: whole-Array failure makes every Complete lookup wait for every earlier pending control, on every run, for a rare failure. My recommendation to keep atomic failure is withdrawn. Complete differs from Sequential only in that it hands out a whole Array, to a lookup or to iteration, once the layout is decided; reads into the Array do not wait, and nested Arrays follow the reading Chain's mode (your follow-up). Capacity follows plan item 3 in Complete too. On 8 December you confirmed the general rule, the same in every mode: reads and writes reach any position, whether or not the Array can be iterated, and a read answers as soon as every possible outcome agrees (§1). v26 states that the reader's mode paces a whole handoff also when it reads an Array directly, and that a path or method chain through an Array hands out nothing (§3.5; Codex). Revised on 8 December (v30, your decision): a Complete whole lookup of an Array with a window returns the window's cause, as a Complete loop over it fails (D14), so a Complete Chain hands out a complete Array or an Error.
- **D11. A missing contribution of unknown count leaves a window** (§3.2). Decided on 7 December by Claude; agreed on 8 December, with the loop example corrected by D13. A marker cell presents a count of one as fact, which D1 removed for positional flags, and a Complete whole-target failure is what D8 removed. Unordered keeps its one marker, a fallback position by design. Cascada scripts build Arrays almost entirely with `push` in loops, so this is the common failure path. Revised on 8 December (v30): a Sequential loop no longer skips bodies at a window, since it delivers one final Error item (D13), so only a Complete loop's skipped bodies leave a window there (D14). Refined on 9 December (v32) by D1's own rule: a producer's declared bound, a push-only entry's remaining `maximumCount` allowance, is the window's maximum (§3.2).
- **D12. The capacity tail follows D9** (§3.2). Decided on 7 December by Claude; agreed on 8 December. Like the window, the tail stores no values, only that Error. Plan item 3's tail kept only its cause, so an Error that moved past the limit was lost. The tail's one shared Error now also holds the Errors of the values past the limit, by reference (D10), and is reused when nothing new moves in, so an operation that writes nothing still retags no tail cell. Confirmed on 8 December, after D10's per-cell correction: the tail stays one region with one compound Error, like the window, because its positions are not Array indexes and it stores nothing per position. Revised on 8 December (your decision): counts past the native limit are not kept, because an Array that reaches the limit is a much bigger problem than an exact count can help with. The tail is then a window at the limit, the Array's one window (D1), and every window rule applies to it: `length` reads its cause, an earlier window merges with it, a loop ends at it, and repair truncates to the cells below the limit (D3). The cost falls only on Arrays past the limit: `pop`, `shift` and `reverse` there lose what an exact count kept, such as the last cell below the limit after a `pop`. Plan item 3 drops the second limit, `MAX_COUNT`, with its rules.
- **D13. A loop body receives every one-slot Error as an Error item, in every mode** (§4.4). Decided on 8 December. Stored Errors, Error cells, Unordered markers and placements flagged by a kernel path failure all reach the body. Only a window or the capacity tail stops a loop, and a whole-Array failure still fails it. A loop delivers items, and what a body builds from them follows its own operations, so a loop copy need not equal its source: `push` stores a delivered Error as ordinary payload poison, a hole as present `undefined`, and applies its own capacity (§3.2). Until v32 this entry said a loop copy gives the same Array (Codex). The tail clause was agreed on 8 December (v22), on Claude's recommendation after Codex's audit of plan v36: one body per tail position would never finish, so the tail ends a loop as a window does (§4.4). Since D12's revision the tail is a window, so the clause is the window rule itself. Today structural Errors are not delivered as items, and Sequential stops at the first one. Revised on 8 December (v30, your decision): iteration is the operation, and what a body does with its items is the script's code. At a window or the tail, a Sequential loop delivers one final Error item, the same Error as Unordered's last cell (D4): the window's compound Error with the Errors of the suffix it leaves out. The loop then ends without failing, and its metadata counts that item. So a loop that pushes its items builds `[A, Error]` from `[A │ window │ B]`, in Sequential and Unordered alike. Confirmed on 9 December (your answer to Codex's question on Gemini's `minWidth`): a cell whose position is certain but whose content is unknown is delivered as an Error item and the loop goes on, whether one operation made one such cell or many, since an assignment of an Error and a failure over several cells mean the same. Sequential and Complete loops end early only where positions are unknown (D14), and an Unordered loop delivers every cell. The 999 Error cells that `[x0, …, x999 │ window].splice!(failedStart, 1)` leaves therefore run 999 bodies, and repair keeps them (D3, D16).
- **D14. A Complete loop over a window or the capacity tail runs no body, and fails as early as possible** (§3.5, §5). Decided on 8 December; it was item 3 of the 7 December review. The loop starts only on a decided layout. Once no earlier unfinished operation can remove the window, the loop fails with the window's cause, and `hasError` is true, both at once. Refined on 8 December with D2: the loop runs no body, so it reports no member's Errors and waits for no pending member. The cost is concurrency. The tail joined this rule with D13's tail clause (v22): it is certain once the length's lower bound passes the native limit. Extended on 8 December (v30, your decision): a Complete whole-Array lookup, such as `var b = a` in a Complete Chain, of an Array with a window or the tail returns the window's cause in the same way, so a Complete Chain hands out a complete Array or an Error. A Sequential receiver keeps the window, and an Unordered one reads D4's rendering (§3.5). Kept on 9 December against Gemini's proposal to let a Complete loop wait for the whole layout instead: after a certain window, a part of unknown length such as `a.concat(Q)` would hang the loop if Q never settled (Codex; §5).
- **D15. A write or edit at a position that certainly exists keeps its value** (§4.0, §8). Decided on 8 December: your proposal, in its Error-cell form. The cells it skips become Error cells holding its cause, each with the Errors of the values that may be in it (D10), and the window starts after it; from the end, the mirror. Assignment applies it at any index, because it creates its position. Writes at different indexes then give the same Array in either order: before D15, 50 of 1,050 pairs depended on order, and none do now. A write past a pending count change reads back at once, as today. Repair keeps the written values and the gap's Error cells. The checker finds 0 unsound cases, and 1,383 cases with more facts and none with fewer (§11). `copyWithin` is not split. v15 of this doc completes the mirror for `fill`: a range from the end with an omitted end is split too, as `fill(v, 0, e)` is at the front.
- **D16. The prefix and the suffix always count the Array's least length** (§4.0). Decided on 8 December, on Claude's review of omissions like D15's. A cell whose position certainly exists never joins the window: if its content becomes uncertain it becomes an Error cell in place, and cells that keep their count but lose their indexes, such as the cells between two merged windows, become Error cells after the prefix. Only cells whose existence is uncertain join the window. The least length is the new length at old length f + b, minimized over a failed control's values. Calls that write nothing leave the Array unchanged, whatever their arguments: `splice(s, 0)` with no items and `copyWithin` cells that would copy onto themselves (AGENTS.md: write-based identity and irrelevant arguments). A `sort` or `toSorted` of fewer than two sortable values ignores even a failed comparator (§4.0); v18 corrected "of at most one element", which failed `[ , 1].sort!(failed)` (probe36). A `splice` from the end whose start may clamp to 0 keeps the cells behind its deletion. A failed `flat` depth keeps a bound on its region's count instead of the exact one (§4.3); v16 adds each nested Array's own non-Array elements to it, which v15 left out (decided by Claude after your question of 8 December). Revised on 9 December (v31), by Claude on Codex's review of Gemini's: E11's rule, which keeps the exact least count, is authoritative, and the bound is the fallback if phase 2's measurement of the nested walk fails the work bounds (§4.3). It reports more facts, never fewer. The costs: Sequential loops deliver more Error items before reaching the window (D13), and repair keeps these Error cells (D3). The checker finds 0 unsound cases; against v30's rules, 21,963 cases report more facts and none fewer, a ready control never reports less than a failed one, and order-dependent commuting pairs fall from 11,416 to 1,239 of about 100,000 (§11).

## 11. Checkers

These are in the plan archive: folder `12d6ef4-rewrite-plan-20261206/` of the git ref `refs/snapshots/array-audits`, whose working copy is `%TEMP%\cascada-array-audits\` (plan header).

**`probe24-seqwindow.mjs`** checks the edit, write and copy rules of §4.1–§4.3, with D15's split and D16's least length, `sort` and windowed `concat` parts included. `RULES=v32`, `RULES=v31`, `RULES=v30` and `RULES=pre15` run v20's `flat` rule and the rules of plan v31, of plan v30 and before D15 in the same checker, and every number below counts the least length as a fact. Its cells are labeled values, with no holes or `undefined`, so §4.0's comparator rule lies outside its domain; probe36 shows today's code already follows it. Its `sort` cases check v26's per-cell rule, which §7's whole failure replaces in v27; a whole failure claims no cells, so it needs no layout check.

- **States:**
  - a prefix of 0–3 cells and a suffix of 0–3 cells around a window, tried at every width from 0 to 20 (`GMAX`);
  - the same with an Error cell at each end;
  - Arrays without a window, with or without 1–2 Error cells in the middle.
- **Arguments:** −6 to 6 and `Infinity`, omitted counts and ends, failed controls expanded over their whole domain, failed `concat` parts of every length up to 20, `concat` parts with a window of their own (widths up to 8), and `sort` with a ready comparator (window values sorted first or last) or a failed one (three permutations).
- **Result:** 0 unsound cases out of 114,840.
- **Facts not reported:** only §8's remaining losses, each needing a window in the input: `fill` 296 cases and `copyWithin` 1,935. Under v30's rules there were also `splice` 3,122, `slice` 332, `concat` 219, `delete` 69 and `sort` 48, with `fill` 1,689 and `copyWithin` 16,706.
- **The least length.** D16's formula equals the minimum over every width in all 114,840 cases, and for the removed Arrays in all 16,380.
- **Best representable.** For each case the checker builds every state the model can express from the facts all outcomes share, splitting them between the two ends, and asks whether one reports strictly more than the rules. It does in 1,681 cases, all `copyWithin`, which is not split (§8). Under v30's rules it did in 21,963.
- **Ready against failed controls.** Over 52,260 pairs, a call with a ready control never reports less than the same call with that control failed. Under v30's rules, 2,670 `fill` pairs did: a failed bound made Error cells where a ready one let cells join the window.
- **`flat`** (§4.3), on Arrays of up to three elements: scalars, nested Arrays with and without a window, one-element nested Arrays, singly and doubly nested (added in v21), doubly nested pairs, empty Arrays and failed elements, with or without a window in the receiver, whose cells may be scalars, empty Arrays, pairs or nested pairs. Depths 0, 1, 2, `Infinity` and failed: 0 unsound cases out of 14,205. With a ready depth the rules always keep the least length, where v30's fell short in 3,066 cases. With a failed depth they fall short in 453, all with cells nested two levels down (§4.3): `FLATDEEP=1` applies the bound at every nesting level and falls short in none, but walks every level. v20's rule, which made a window over a one-element Array whose count is the same at every depth (Codex's `[[7]]`), fell short in 878, and v15's, which counted no nested Array, in 2,660. On the earlier domain without one-element Arrays these were 6,215 cases, 166 and 1,062.
- **Routes.** Run with `ROUTES=1`. For each state with a window, every sequence of up to two operations from a list of 127 is applied in every world, and sequences that give the same Arrays in every world should report the same facts. 2,354 of 388,619 sequences report less than another route to the same Arrays (v30: 38,637). The facts of 1,239 of 100,673 commuting pairs depend on the order (v30: 11,416; before D15: 10,824), and no single call that changes nothing loses a fact (v30: 110). What remains was inherent to the rules before v27: the window had no upper bound, which D1 now keeps wherever every outcome bounds the count, a fact true at both ends of one cell is kept at one end unless the window's repeated value answers it (D5), and a `delete` at a position that may not exist leaves no record. The route check has not been rerun with the maximum. Two assignments at different indexes depended on the order in 25 of 375 pairs before D15, and none do now.
- **`splice`'s removed Array** (§4.1) is checked separately, against the native removed Array in every world: 0 unsound cases out of 16,380 and no unreported facts; v30's rules lost the least length in 948. Run with `SHOWCASES=1` to print §4.3's example table.
- **Members (§3.3).** The checker records where each cell of every world comes from: a prefix or suffix cell, an inserted item, an old Error cell or the old window. For every window and Error cell in every result, it computes the exact set of values that may land there; L0 must reproduce these sets. Every set is at most three runs of the source. In 23,889 cases an Error cell may hold a value from a known cell or an inserted item (`copyWithin` 13,727, `splice` 3,870, `fill` 2,916, removed Arrays 2,208, `slice` 578, `concat` 207, `sort` 107, assignment, `delete` and `length` 78 each, `with` 42): keeping only the cause would drop those values' Errors (D9). v27's whole sort failure removes the `sort` cases. Its output is in `probe24-seqwindow-output.txt`.
- **Per-cell Errors (D10).** Run with `CELLSETS=1`, treating every member as an Error. Cells with equal sets share one compound Error, and a compound Error refers to the largest smaller one it contains: 114,946 Error cells in 48,112 cases need 255,627 references, against 296,976 at one reference per leaf per cell and 246,201 cells plus distinct leaves, at most 1.88 per cell and distinct leaf. `a.length = n + 1` on `[x0 │ window │ y0..y(n−1)]` needs 2n + 1, where one per leaf per cell needs n(n + 3)/2 + n. `SHARING=1` still prints v26's comparison with one Error per operation, the reading v24 corrects.
- **Guaranteed members (§3.3).** Run with `GUARANTEED=1`. For every case it takes the values that every outcome keeps and that no known cell of the result shows: 5,521 cases without `sort` (`copyWithin` 2,916, `splice` 2,371, `concat` 207, removed Arrays 27), 92 of them with no window in the result. In every outcome each such value sits in an Error cell or inside the window, never elsewhere. v13 reports `sort`'s 107 cases apart, 54 of them with a failed comparator; v27's whole failure removes them all, since a window or an Error cell also fails a sort. Its output is in `probe24-seqwindow-guaranteed-output.txt`.
- **Maximum width (D1, §3.3).** Run with `BOUND=1`. For every state with a window, every maximum of 1, 2 or 3 and every operation whose outcomes stay bounded (no failed or windowed `concat` part, no failed comparator), it compares the facts the outcomes up to the maximum share with those of every width up to `GMAX`: of 143,550 cases, 6,744 leave one length, so Error cells and no window (`slice` 3,312, `splice` 3,108, assignment 200, `with` 122, `pop` and `shift` 1 each), and 33,403 report strictly more facts (`copyWithin` 17,763, `splice` 7,534, `slice` 4,797, `fill` 2,788, assignment 200, `with` 122, `delete` 119, `length` 78, `pop` and `shift` 1 each). The bounded maximum never exceeds the maximum over every width. Its output, with the next section's, is in `probe24-seqwindow-bound-uniform-output.txt`.
- **Repeated value (D5, §3.3).** Run with `UNIFORM=1`. For every state with a window whose cells all hold one value U, and every operation, it asks whether some split of the result's least length leaves only U in its window in every outcome. Of 48,000 cases, 2,865 leave no window, 25,436 keep the repeated value (deletions, `reverse`, `push`, `unshift`, reads and copies among them) and 19,699 lose it to another value, written, inserted, copied in or carried by a known cell that loses its position. With the repeated value, 94 results answer more position reads than the best split without it (`fill` 68, assignment 18, `push` and `unshift` 4 each); the states' other cells are distinct labels, so a read gains only next to a write of U. It also checks Codex's witness: after `[window │ 9].fill!(0)`, `a[0]` and `at(-1)` are 0 in every outcome, and after `a[0] = 7` at lengths one and two, `at(-1)` is 7 or 0.
- **One rule (E11).** Run with `E11=1`. For each case the checker takes every split of the facts all outcomes share and picks one by a policy. Every decided rule equals one of the splits (130,898 of 130,898 cases). The policy "most facts, then the split nearest the input's" equals the rules in 129,217 cases, reports strictly more in 1,681 `copyWithin` cases, and never reports less or splits differently; on `flat` it equals them in 13,730 cases and reports more in the 475 failed-depth cases. A longer-prefix or longer-suffix tie-break instead splits differently in 318 or 495 cases, mostly `fill` and `copyWithin`. Run with `E11W=1` and `GMAX=40`: for ready controls, widths up to K, the largest control value or sum or difference of two plus f + b + 2 (at most 34), decide every outcome; 0 of 45,275 cases differ. Breakpoint widths alone (at most 29) decide all but 19, where one coordinate sweeps several suffix cells, such as `delete a[3]` on `[window │ x9, x10, x11]`; the engine treats such a sweep as a range of cells.
- **Earlier versions** are `probe24-seqwindow-v3.mjs` (before the removed-Array check), `-v4.mjs` (before the member sets), `-v5.mjs` (before the sharing count), `-v6.mjs` (before D15), `-v7.mjs` (before D16), `-v8.mjs` (before v16's `flat` bound), `-v9.mjs` (before v21's `flat` rule and its one-element Arrays), `-v10.mjs` (before the E11 and per-cell sections) `-v11.mjs` (before the guaranteed-member section) and `-v12.mjs` (before the maximum and repeated-value sections), with the outputs of v6 to v10 in `probe24-seqwindow-v6-output.txt`, `-v7-output.txt`, `-v8-output.txt`, `-v9-output.txt` and `-v10-output.txt`. They tried widths up to 9.

**`probe31-window-split.mjs`** runs the rules before and after D15 side by side over the same 114,420 cases: 0 unsound cases after D15, 1,383 cases with more facts and none with fewer, and of 1,050 pairs of writes at different indexes, 50 that depended on order before D15 and none after. Its output is in `probe31-output.txt`.

**`probe33-least-length.mjs`** runs `probe24-seqwindow.mjs` under v30's rules and under D16's and compares every case: D16 reports fewer facts in none of the 114,840 cases and more in 21,963, a larger least length in 21,884 of them. Its output is in `probe33-output.txt`.

**`probe32-incumbent.mjs`** runs on the 12d6ef4 snapshot and shows which of five reads answer while a `concat` part P is pending, in each mode (§3.4). P is a host Promise, so only the front read is the same in every outcome: a P of nearly 2^32 elements would push the suffix past the native limit, and the four suffix reads correctly wait, today and under these rules (probe38). Behind a part of bounded length they answer at once (probe38b). Today only `a = [1,2,3].concat(P); a.fill!(0, 0, -2); a.with(2, "z")[0]` answers at once, in Sequential and Unordered. v30's rules would have made it wait and then fail, losing that early answer. Its output is in `probe32-output.txt`.

**`probe34-absence.mjs`** runs on the 12d6ef4 snapshot and shows six reads past the end of every success outcome, after a pending `splice` count or `slice` end: today's Sequential and Unordered answer them at once, and Complete waits (§3.4). Under v26's rules Sequential and Complete waited; with the maximum (D1, v27) every mode answers them at once. It also shows that `[[A,B],C].flat(P).with(1, "z")[1]` waits today in every mode; v16's `flat` bound answers it at once. Its output is in `probe34-output.txt`.

**`probe24-search.mjs`** checks §4.4's searches with `fromIndex`, and the length of §4.3's same-anchor `slice` copies. v2 (v26) adds Error cells at either end of the prefix and the suffix, beside a window and without one, and the starts `Infinity` and `-Infinity` (Codex).

- **Worlds:** every window cell and Error cell may or may not hold the searched value. Widths go up to 5, or to `GMAX` if set.
- **Result:** 0 unsound cases out of 69,000.
- **Facts not reported:** with `GMAX=9`, only lengths of empty `slice` copies, which the first checker covers. Every search fact is reported.
- **v1**, kept as `probe24-search-v1.mjs`, checked 24,990 cases. Its rule for a windowed Array let the first match in F decide `indexOf` even behind an Error cell, so it gave 1 on `[Error, X │ window]`, while it correctly waited on `[Error, X]`; its states never put an Error cell beside a window, so the check passed. It also had no infinite starts, and read `includes(x, Infinity)` as the window's Error.

Each step's results lie within the next state's possibilities, so soundness carries over to any sequence of operations. §7's rows claim nothing but the length or the least length, and claim it only when it is certain.

**Argued, not checked:**

- iteration and loop metadata, and the early answers over a certain window (§5);
- `flat` beyond three top-level elements and two levels of nesting;
- failed `copyWithin`, `with`, `delete` and key arguments, and `toSorted`, with their least lengths (§7);
- capacity, with the tail as a window at the limit, and the tail's members (D12);
- missing contributions of loops, entries and producers (D11);
- the rendering for Unordered, with the suffix's Errors (§3.5);
- the Errors of position reads, searches and the answers that depend only on the width (§3.3, §4.4); the checkers compute members for cells of copies and writes, and facts for searches, not the Errors that reads report;
- guaranteed members as inputs to later operations and through Unordered's rendering (§3.3); the checker computes them for one operation;
- the maximum and the repeated value through sequences of operations (§3.3); the checker computes them for one operation;
- the whole sort failure and its repair (§7), which follow today's contract;
- repair of an Array that has both a window and its own flag, which one repair clears and truncates, while other holders keep the window (§5);
- what is published while a control is pending (§3.4), and Complete's handoff timing (§3.5);
- member sets for the cases above, including flagged cells.

The checkers apply to Complete unchanged, since Complete uses the same rules (D8).

**`probe24-today.mjs`** reproduces §2's "today" column on the current kernel. The previous checker versions are kept as `probe24-seqwindow-v1.mjs` to `-v9.mjs`.

**`probe25-complete-lookup.mjs`** runs on the current kernel and shows which pending controls gate a prefix lookup in each mode (§3.5), and that a comparator's result must be synchronous (§7). Its output is in `probe25-output.txt`.

**`probe26-whole-lookup.mjs`** shows on the current kernel that a whole-Array lookup in Complete waits for a pending control but not for a pending value, while both streaming modes hand the Array out at once (§3.5). Its output is in `probe26-output.txt`.

**`probe27-errorcell-members.mjs`** shows that today `[E1, "B"].fill!("V", rejectedStart)` reports only the start's Error for the Array and for cell 0, in every mode, although cell 0 may still hold E1 (§3.3, D9). Its output is in `probe27-output.txt`.

**`probe28-shared-errors.mjs`** shows that today the Error cells one failure makes (`fill!` with a rejected start, `splice!` with a rejected count, `concat` with a rejected part) are one object, which is also the direct result, and that `getErrors` reports it once (D10). Its output is in `probe28-output.txt`.

**`probe29-path-flag.mjs`** shows on the current kernel that a path failure still flags the placement it breaks, a hole included, in every mode: after `a = [1]; a[3].x = 1`, the length is 4, `a[3]` and `toReversed()[0]` read the path's Error, and repair leaves `[1, hole, hole, hole]` (§7, D1). Its output is in `probe29-output.txt`.

**`probe30-scope-over-array.mjs`** shows on the current kernel that a scope failure still fails an Array as a whole when the selected scope is the Array: with scope `a`, a held `a[0].m(P)` makes `a[1]` wait, a rejection makes it read `OperationInputFailed`, and repair restores the data; with scope `a[0]`, `a[1]` stays readable throughout. This holds in every mode (§7). Its output is in `probe30-output.txt`.

**`probe37-invalid-values.mjs`** and **`probe37b-invalid-kinds.mjs`** show on the current kernel that a value that makes a call invalid, unlike a rejection, fails the receiver or the copy as a whole in every mode: `a.length = -1`, `a[-1] = v`, `a[{}] = v` and `with(5, v)` on two cells; a pending such value holds that validity, and Array method controls are converted natively (§7). Since v31 these rules treat such a value as a failed one (§7), so the probes show what the revision changes. The window checker still encodes the earlier `with` row, with no copy when the index may be out of range, and needs that row revised. Their output is in `probe37-output.txt` and `probe37b-output.txt`.

**`probe38-suffix-capacity.mjs`** and **`probe38b-bounded.mjs`** run on the current kernel. Behind a held host Promise part, `[1,2,3].concat(P, [5,6]).at(-1)` and its `hasError` wait in every mode, and so does `getErrors([].concat(P, [E]).toReversed().at(0))`: an empty P gives 6 and E, while a P of 2^32 − 5 or 2^32 − 1 elements gives `InvalidArrayLength`. Behind a held `slice` of a known Array, the suffix reads answer at once in Sequential and Unordered and wait in Complete (§3.4). Their output is in `probe38-output.txt` and `probe38b-output.txt`.

**`probe41-membership.mjs`** runs on the current kernel (12d6ef4) and shows guaranteed membership today. After `a = ["A","B"]; a.splice!(0, P)` and `b = ["C","D"]; b.splice!(0, P)`, `a.concat(["X"], b).includes("X")` is `true` at once in Sequential and Unordered, whether P is held, fulfilled or rejected, while Complete waits and then fails. `[A].concat(P, ["X"], P)`, and `[A,X,B].splice!(P, 0, "Y")` with `includes("X")` or `includes("Y")`, wait in Sequential and Complete and fail if P rejects; Unordered answers `true` after rejection, and at once for the `splice`. Under §3.3 every mode answers three of these searches for a kept value `true` at once, the one over bounded deletions and the two over the `splice`, since every outcome keeps the value below the native limit. `[A].concat(P, ["X"], P).includes("X")` waits for P, which v26 to v31 missed: a host Promise P may push X past the native limit into the tail, which keeps no value (§3.3, D12). Codex checked it with a native limit of 2: `P = []` gives `true` and `P = ["B","C"]` gives `InvalidArrayLength`, in every mode. `includes("Z")` still waits for P. Its output is in `probe41-output.txt`.
