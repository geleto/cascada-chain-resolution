# Sequential failure model: one uncertainty window

Item 5 of §10.5 in [the rewrite plan](array-rewrite-plan-claude.md).

- **Decided on 7 December:** the window replaces positional flags (D1), and every Error inside it is kept in one compound (D2).
- **Open:** D3–D6 in §10.

Every rule in §4 was checked against a possible-worlds model (§11).

## 1. The model in brief

In Sequential mode, a failed control can make the positions of some elements unknowable. Examples are a rejected `splice` start or deletion count, a rejected `concat` part, a rejected `flat` depth and rejected `slice` bounds. Each Array has at most one uncertainty window:

```text
[ known prefix | window | known suffix ]
  read from the front     read from the end
```

- A prefix cell has a known front index (`a[i]`). A suffix cell has a known index from the end (`at(-1)`, `pop`).
- A read inside the window returns the window's Error. While the width is unknown, so does every read from the front past the prefix.
- **Known width.** If the window's width is known, the Array keeps its length and every cell outside the window is readable from both ends.
- **Unknown width.** `length` reads the window's Error, the prefix is readable only from the front and the suffix only from the end.
- `reverse` swaps the prefix and the suffix.
- **The window stores no cells.** A cell that joins the window is gone. The window keeps only its width, when known, and one compound Error holding every Error that fell inside it (§3.3).
- Uncertain content at a known position remains a structural Error, as today.
- Only Sequential has windows. Unordered and Complete readers see a window as Error cells (§3.5).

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

They also need one repair per cell and bring flagged holes.

## 3. The model

### 3.1 One window, never split

An edit anchored at the front changes nothing before its start. An edit anchored at the end changes nothing after its deletion. So every failure leaves a known prefix and a known suffix, with the uncertain cells between them.

- **New uncertainty joins the existing window.** A cell between two uncertain runs is absorbed, so the result is again one window.
- **Merging windows of unknown width loses nothing.** A cell between two such windows has no known front index and no known index from the end.
- **Merging windows of known width can lose known cells between them.** This is loss 3 in §8.
- **Cells after the last window are never absorbed by a merge.** Their positions count from the end, whatever the width of either window.

### 3.2 What creates or widens the window

Only Sequential creates a window. Unordered substitutes its fallback for a failed control, and Complete fails the whole Array.

| Failure | Effect |
| --- | --- |
| Moves guaranteed survivors, count unchanged: `splice(failedStart, 0, X)` | Window of known width over every position the start could select; with no bounds on the start, the whole Array |
| Changes the count: failed deletion count, failed start with a deletion, failed `concat` part, failed `flat` depth where the nested width varies, failed `slice` bounds | Window of unknown width |
| A failure whose region covers the window and cells around it, for example `splice(1, failedCount)` on `[1,2 │ window │ 9]` | One window over the whole region: `[1 │ window]`. Cells 2 and 9 and the old window are absorbed. |
| An edit or write whose coordinate falls inside the window (§4) | Cells whose position becomes unknown join the window |
| Today's whole-Array cases on an existing Array: a failed `length`, a failed Array key, a failed `sort`, `with(failedIndex)` | A window over everything (§7, D6) |
| Uncertain content at known positions: failed `fill` or `copyWithin` bounds, a `flat` contribution of fixed width | Structural Errors at those positions, as today, shared with Unordered; no window |
| A stored Error value, a rejected payload, or a failed write to one cell | Unchanged: an Error in that cell |
| Capacity | Positions past the native limit are structural Errors with item 3's single tail cause. A window never pushes known cells past the limit. |

### 3.3 State and the window's Error (D2)

The state is:

- `f`, the number of prefix cells;
- `b`, the number of suffix cells;
- the width, if known;
- the window's compound Error.

With a known width the window is `[f, length - b)`.

**Nothing else is stored.** When a cell joins the window, its value is dropped unless the compound needs it. The compound keeps a value that is an Error, contains one, or is still pending; a pending value is dropped once it settles healthy. No operation brings a cell back out of the window, so nothing else would ever be read.

**The compound** holds the cause of every failure that created or widened the window, and every Error value the window absorbs, including nested ones. Errors in prefix and suffix cells stay in those cells.

**Reads return only the causes.** This is the detail to confirm. A read inside the window, a front read past the prefix while the width is unknown, `length` with an unknown width, and every other window answer return the compound of causes at once.

- Including absorbed Errors would make the answer depend on whether an absorbed payload has settled yet. To stay deterministic, every such read would have to wait for every absorbed payload.
- That wait can be forever: after `a[1] = neverSettles; a.splice!(0, rejected)`, `a[0]` would never answer.

**Error queries report everything.** `hasError` is `true` at once. `getErrors` adds the absorbed Errors and waits for absorbed pending values, as it waits for any pending payload today.

The compound holds one cause per failure merged into the window, and collection deduplicates repeated causes as usual. Removing the window drops its compound.

### 3.4 Pending controls

While a control is pending, Sequential publishes a fact only if it holds when the control succeeds and also under the window rule if it fails. That is AGENTS.md's "availability and failure share one contract". On failure the pending region freezes into the window; the engine already keeps end-relative coordinates for pending lengths (spec §3).

- **Earlier answers.** Suffix reads after a pending `concat` part or deletion count publish at once; today they wait, because a failure would flag them.
- **One later answer.** Reading back a cell written past a pending count change now waits (§8, loss 1).

### 3.5 Other modes

**Unordered needs no window.** Its contract already fixes every position and count after a failure by a fallback:

- survivors stay healthy at deterministic fallback positions;
- a failed deletion count deletes nothing, and the candidates whose survival is uncertain become structural Errors;
- a failed part leaves one marker.

(poison-policy-plan.md: the mode table at the top, "Out-of-order stream mode", and "Failure categories and fallback layouts".)

AGENTS.md records this as an accepted exception: "Once a position-only failure selects a specified fallback, its coordinates become current." The window exists so that Sequential never claims a position that an all-ready run might not have. Unordered claims fallback positions by design, so a window would protect nothing there. Unordered would need one only if it had to report true lengths or positions after a failure, and that would be a contract change.

**Reading a window from another mode (D4).** An Unordered or Complete Chain reads a Sequential window as one Error cell holding the window's compound, followed by the suffix. With a known width, the window reads as w Error cells instead, so the length matches. For example, `[1,2,3 │ window │ 5,6]` reads as `[1,2,3, Error, 5,6]`.

- **It follows the reader's own mode,** as AGENTS.md specifies for Array consumers. An Unordered stream delivers 1, 2, 3, 5 and 6 and reports the Error at its end; a Sequential stream stops at the window. For a failed `concat` part this is exactly what Unordered builds itself.
- **It is applied when the other Chain reads, not when the value arrives.** Converting on arrival would need a walk over nested values to find windowed Arrays inside records, and the work bounds forbid that walk.
- **The value keeps its identity** until the reading Chain writes to it. That first write turns the rendering into ordinary cells, so the result has no window.
- **Pending.** While a control that could create a window is pending, the reader gets the prefix at once. It waits for anything after the pending region, as it does for a pending copy.
- **A Sequential reader of the result** sees the Error cell as a structural Error at a known position. It reads the suffix at its rendered positions, as it reads an Unordered fallback today.

## 4. Operations

### 4.0 Notation and coordinates

- F is the prefix, with f cells, and B is the suffix, with b cells.
- `items` are the inserted values.
- A front coordinate i is **resolved** when i ≤ f.
- A back offset t counts cells from the end: `at(-t)`, or `splice(-t, …)`.
  - It is **resolved** when t ≤ b.
  - It is **clamp-safe** when t ≤ f + b: the Array certainly has that many cells, so the position does not clamp to index 0.
  - Beyond f + b the position may clamp to 0, and is then unknown from both ends.

A cell that joins the window brings every cell between it and the window, so the window stays one run.

**With a known width**, positions are absolute. Apply the operation by position. The new window is the smallest run covering every cell whose content is unknown.

**With an unknown width**, use the tables below. "Ordinary" means native semantics inside F or B.

There is one operator: a splice over coordinates anchored at either end. It comes in two forms, width-changing (the splice family) and width-preserving (assignment, `delete`, `fill`, `copyWithin`, `with`).

### 4.1 Width-changing edits

A count **reaches the end** when it is omitted or `Infinity`, or when it is at least the number of cells that can follow the start. That number is t for a start t from the end, and the length for a failed start in an Array of known width. Such a count acts as an omitted one. In the failed-control rows, a start in an Array of known width means its absolute index.

`splice(s, d, items)` with s ≥ 0:

| Case | Result |
| --- | --- |
| s + d ≤ f | Ordinary inside F |
| To the end, s ≤ f | F[0:s] + items. The window is gone and the length is known again. |
| To the end, f < s ≤ f + b | F, then a window of known width s − f, then items. Length known. |
| To the end, s > f + b | F, window, items as the new suffix |
| s ≤ f < s + d (spans into the window) | F[0:s] + items, window, B without its first s + d − f cells |
| f < s ≤ f + b | F, window, B without its first s + d − f cells; the items join the window |
| s > f + b | F, window; B and the items join the window |

`splice(-t, d, items)` (deletion runs toward the end):

| Case | Result |
| --- | --- |
| t ≤ b | Ordinary inside B |
| b < t ≤ f + b, to the end | The first f + b − t cells of F, window, items as the suffix |
| b < t ≤ f + b, d given; r = t − d | The first f + b − t cells of F, then the window. If r ≤ b, items followed by the last r cells of B form the suffix; otherwise B stays the suffix and the items join the window. |
| t > f + b | Everything joins the window. To the end, the items become the suffix. |

Failed controls:

| Case | Result |
| --- | --- |
| Start failed, d = 0, width known | Every cell joins a window of known width length + k. With no items the call changes nothing. |
| Start failed, any other case | Everything joins a window of unknown width. To the end, the items become the suffix. |
| d failed, front start s ≤ f | F[0:s] + items, then a window of unknown width, with no suffix |
| d failed, start at the end of an Array of known width | An ordinary append |
| d failed, any other start | F, then a window of unknown width. With an unknown width, a start t > b from the end keeps only the first f + b − t cells of F, none when t ≥ f + b. |

Derived methods:

- **`push(items)`** extends the suffix. **`unshift(items)`** extends the prefix. Both return the new length, which is the window's Error when the width is unknown; the receiver still changes.
- **`pop()`** removes the last suffix cell when b ≥ 1. When b = 0 and the width is unknown, it returns the window's Error and the prefix loses its last cell, because that may be the cell removed. With a known width it removes the last cell, shrinking the window when that cell is in it. **`shift()`** is the mirror.
- **`length = n`** with n ≤ f truncates and removes the window. With n > f, the result is F followed by a window of known width n − f.
- **`reverse()`** swaps F and B, each reversed. **`toSpliced`** and **`toReversed`** are copy forms of the rules above.

### 4.2 Width-preserving writes

Positions do not move. A write whose target lies inside the window joins it (§8, loss 1).

- **`a[i] = v`.** With i < f the write is ordinary. With i = f, v joins the prefix and the suffix loses its first cell, because the window may be empty and the write may have hit that cell. With i > f, the suffix loses its first i − f + 1 cells and v joins the window.
- **`delete a[i]`** follows `a[i] = v` with a hole for v, except that `delete` never grows the Array. With an empty suffix, index f may lie past the end, so a hole there joins the window instead of the prefix.
- **`with(i, v)`** is valid only if i is inside the Array for every width: i < f + b, or −i ≤ f + b. Otherwise its validity depends on the unknown width, so the result is a root Error with the window's Error. A valid call with i ≥ 0 follows `a[i] = v`. For a valid `with(-t, v)` the suffix is untouched: t ≤ b is ordinary; t = b + 1 adds v to the front of the suffix and removes the last prefix cell; a larger t keeps the first f + b − t prefix cells and v joins the window.
- **`fill(v, s, e)`**, including ranges that span the window such as `fill(v, 1, -1)`. A cell takes v if every possible width puts it in range, keeps its value if none does, and joins the window otherwise. With s or e failed, every cell that some value could cover becomes a structural Error: today's rule, shared with Unordered.
- **`copyWithin(t, s, e)`.** A cell keeps its value if no width puts it in the target range. It takes its source if every width covers it and the source is the same known cell for every width. Otherwise it joins the window.

### 4.3 Copies

- **`slice(s, e)`.** Ranges use the same "in range for every width" test as `fill`.
  - **Same anchor, clamp-safe.** Both ends are front indexes with e ≤ f + b, or both count from the end with −s ≤ f + b; an omitted end counts from the end. The copy's width is their difference, and the cells that may come from the window form a window of known width. Example: `slice(-2)` on `[1,2 │ window │ 9]` gives `[window(1) │ 9]`, length 2.
  - **Empty for every width.** Same anchor with e ≤ s, an end of 0, or a start t from the end with a front end e ≤ f + b − t. The result is `[]`.
  - **Otherwise** the copy is:
    - the prefix cells that every width puts in range, when the start is a front index;
    - then a window of unknown width;
    - then the suffix cells that every width puts in range, when the end is omitted or counts from the end.

    Examples: `slice(-5)` on `[1 │ window │ 8,9]` gives `[window │ 8,9]`, and `slice(1, -1)` on `[1,2,3 │ window │ 9]` gives `[2,3 │ window]`.
- **`concat`.** A failed part root contributes a window of unknown width at its position. Windows merge; with parts of known width, the receiver's suffix stays a suffix.
- **`flat(depth)`.** Nested windows merge as with `concat`. A failed depth gives a window from the first element whose contribution depends on the depth to the last such element. The cells before and after it stay known, so `[[A,B],C].flat(failed)` gives `[window │ C]`; today it gives `[Error, C⚑]`.
- **`sort!`, `toSorted`.** Every output position depends on the window's unknown values, so every cell joins one window. Its width is known if the Array's was. A failed comparator gives the same (§7).

### 4.4 Reads and searches

| Read | Unknown width | Known width |
| --- | --- | --- |
| `a[i]`, `at(i)`, i ≥ 0 | i < f: the cell; otherwise the window's Error | Absolute: a window cell gives Error, past the end gives `undefined` |
| `at(-t)` | t ≤ b: the cell; otherwise Error | Absolute |
| `length` | Error | The length |
| `includes(x, from)` | `true` if a cell inside the range for every width matches. If −from ≤ b, the range lies inside the suffix, so no match there gives `false`. Otherwise Error. | `true` if a known cell in range matches; otherwise Error if the range contains a window cell |
| `indexOf(x, from)` | from < f: a match in F from `from` gives its index, otherwise Error. If −from ≤ b: no match in that suffix range gives −1, and a match gives Error, since its index needs the width. Otherwise Error. | Ordinary scan; reaching a window cell before a match gives Error |
| `lastIndexOf(x, from)` | from < f: scan back inside F, giving its index or −1. Otherwise Error, since a suffix match's index needs the width. | Ordinary scan, as for `indexOf` |
| `join`, `toString` | Error | Error if there is a window |
| Sequential iteration | Delivers F, then stops at the window with its Error, as it stops at the first obstruction today. The suffix is not iterated. | Same |
| `hasError`, `getErrors` | `true`, and the compound, as in §3.3 | Same |

### 4.5 Operations indexed from the end

Every controlled method with an end-relative form uses the back coordinates of §4.0:

- `push` and `pop`;
- `at(-t)` and `with(-t, v)`;
- `slice` with negative bounds, and `splice(-t, …)` and `toSpliced(-t, …)`;
- `fill` and `copyWithin` with negative arguments;
- `includes`, `indexOf` and `lastIndexOf` with a negative `fromIndex`, and `lastIndexOf`'s backward scan;
- `reverse` and `toReversed`, which swap the ends;
- `concat`, which keeps the receiver's suffix behind parts of known width, and `flat`, whose trailing non-Array elements stay known.

The controlled method table has no `findLast`, `reduceRight` or `map`. Script arithmetic such as `a[a.length - 1]` fails while the width is unknown, because `length` is the window's Error; `at(-1)` works.

## 5. Ways out of the window

**The window disappears** through:

- **Truncation.** `a.length = n`, `a.splice!(n)` or `a.splice!(n, Infinity)` with n ≤ f, optionally inserting items.
- **Copies that exclude it.** A `slice` that lies inside the prefix or inside the suffix.
- **Repair (D3).** It removes the window; the prefix and the suffix become adjacent.
- **Replacing the Array.**
- **With a known width only:**
  - overwriting every window cell, for example with `fill(v, f, f + w)` or index assignments;
  - deleting them with `splice!(f, w)`;
  - removing them from an end with `pop` or `shift`.

**The width becomes known again** through `a.length = n` with n > f, or `a.splice!(s)` with f < s ≤ f + b. A `slice` copy with clamp-safe ends of the same anchor also has a known width.

**The boundary moves** with an unknown width only through single-cell writes at its edge:

- `a[f] = v`, `splice!(f, 1, v)` and, when b ≥ 1, `delete a[f]` add one cell to the prefix and take one from the suffix;
- `splice!(-(b + 1), 1, v)` does the mirror.

`unshift` and `push` grow the known regions and leave the window as it is. `shift` and `pop` never empty a window of unknown width.

**Only repair removes exactly an unknown-width window while keeping the suffix.** Scripts cannot learn f or b. They reach the prefix by Sequential iteration, which delivers F before stopping, and the suffix through `at(-k)` and `pop`.

## 6. Spanning and swallowing

These are the cases from your list, gathered from §4.

**Operations that start before the window and end after it:**

- **Deletion runs into the window.** `splice(s, d)` with s ≤ f < s + d. The prefix keeps [0, s) and the items. The suffix loses its first s + d − f cells, because they may be deleted, and the window stays.
- **Deletion to the end** from inside the prefix removes the window and the suffix.
- **Ranges with one end at each side.** `fill(v, s, -t)`, `copyWithin(…, -t)` and `slice(s, -t)` change prefix and suffix cells that are inside the range for every width. The window's cells stay unreadable, and a `slice` keeps the window inside its copy.
- **Edits from the end** delete toward the end, so they reach across the window only by starting inside it. The prefix then keeps its first f + b − t cells, and the suffix keeps the cells behind the deletion.

**Operations that create a window swallowing the existing one:**

- A failed start or a failed deletion count starting in the prefix covers everything from its start, including the window and the suffix.
- `concat` of two Arrays with windows merges them into one window that also covers the cells between them. The cells after the second window stay known from the end: `[A │ window │ B].concat(failedPart, [C])` gives `[A │ window │ C]`.

## 7. Whole-Array failure

After a whole-Array failure, nothing works through that path, including `push`, `unshift`, `pop` and `shift`, until repair, replacement or deletion (AGENTS.md, "an own-path blocker governs all access"). After a window, `push` and `unshift` add known values. `pop` and `shift` return the known cell at their end, or the window's Error once that end is empty.

**In Sequential, today's whole-Array cases on an existing Array become windows (D6):**

| Failure | Sequential window | Today, in both streaming modes |
| --- | --- | --- |
| `a.length = failed`, or `a[failedKey] = v` | Unknown width over everything; the key may be `length` | Repairable status over the current data (iterate-plan.md, "Assigned length validity") |
| `delete a[failedKey]` | Known width over everything: `delete` keeps positions, and any cell may become the hole | Same |
| `sort!` with a failed comparator or preparation | Known width over everything: the order is some permutation | Repairable status over the unsorted data |
| `toSorted` with the same failure, `with(failedIndex, v)` | A copy with a known-width window over everything | Root Error |

The cost: today's repair gives back the old data, and a window cannot, because it stores no cells.

**Whole-Array failure stays where nothing about the Array is uncertain, or where there is no Array:**

- **The receiver value itself is an Error:** a failed Promise, a failed expression, or a failed receiver or ancestor path. There is no Array to hold a window.
- **An operation that certainly failed and changed nothing:** an unsupported method or mode, or a failed authority or category check. The data is known, and repair restores it unchanged.
- **Every Complete-mode failure,** and Unordered's existing whole-Array cases, because those modes have no window.

## 8. Coarse rules and what they lose (D5)

Two simplifications make the rules coarse:

- **One window per Array.** A known cell between two uncertain runs is absorbed. Storing no cells does not change this, because it is about how many windows are tracked: two windows would be a list of regions, which is per-region status again.
- **No bounds on an unknown width.** Every position at or after the window's start is unreachable from the front. The suffix stays reachable from the end, with `at(-k)` and `pop`, and from the front after `reverse`. A new window absorbs every known cell it may overlap.

Three kinds of fact hold in every possible outcome but are not reported:

1. **A write inside the window joins it.**
   - Example: on `[1,2 │ window │ 9]`, `a[4] = "v"` puts "v" at index 4 in every outcome. But cells 2 and 3 are unknown, so "v" joins the window, and so does 9, because the write may have hit it.
   - The visible cost is with pending values: in Sequential, `a.splice!(1, pendingCount); a[4] = "v"; a[4]` reads "v" at once today, and would wait for `pendingCount`.
2. **An edit that starts inside the window joins it.** Example: on `[1 │ window │ 9]`, `a.splice!(-2, 0, "x")` always puts "x" third from the end. But one unknown cell sits between "x" and 9, so "x" joins the window.
3. **A known cell between two windows is absorbed.** Example: `a = [A,B]`, then `a.splice!(failedStart, 0, X)` gives a window of known width 3, and `a.push!(Y)` puts Y at index 3. Then `a.concat(failedPart)` gives `[window(3) │ Y │ window]`. Y's index is known in every outcome, but the merge absorbs it.

The `slice` rule "in range for every width" (§4.3) removed a fourth loss.

Each loss needs a failure followed by an operation into the unknown region, or two failures on one Array. Recovering any of them would need per-cell status or width bounds, and adding them later would be a contract change.

## 9. What changes from today

- **`length`.** After a count-changing failure, `length` and the counts `push` and `unshift` return read the window's Error. Today they read the fallback count.
- **Appends.** An append after a count-changing failure has an unknown front index. Today it is healthy at its fallback index.
- **Lost cells.** Cells inside the window are dropped. Today they stay stored at their fallback positions, behind flags.
- **Repair.** Per-cell flag repair becomes removal of the window (D3).
- **Whole-Array cases.** In Sequential, a failed `length`, failed key, failed `sort` and `with(failedIndex)` become windows (D6).
- **Other modes** read a window as Error cells (D4).
- **What is removed:**
  - positional flags;
  - flagged holes;
  - the flag on a structural Error;
  - spec §4 step 2;
  - the Sequential "Guaranteed survivor with lost intended position" row of poison-policy-plan.md;
  - the Sequential half of iterate-plan §9's repair sentence;
  - experiment E5's purpose;
  - plan §8.2 #7's flagged-hole identity rules.
- **What is added:** the window state, the rules in §4, and the rendering for other modes (§3.5). Unordered keeps its fallback, and Complete keeps its whole-Array boundary.
- **Docs and tests to revise:**
  - spec §3–§5, and §10's flagged-hole edge cases;
  - iterate-plan §4 (sparse status), §9 and "Assigned length validity";
  - poison-policy-plan's sections on Sequential mode, pure insertion, failed deletion count, ordered fallback, the cross-mode transfer example, and the Sequential sort and `with` rows;
  - AGENTS.md's repair sentence, for D3;
  - the tests that pin flags.

  Prompt 1 applies them with the other decided revisions.

## 10. Decisions

- **D1. Adopt the window.** Decided on 7 December.
- **D2. Every Error inside the window is kept in one compound.** Decided on 7 December. The window stores no cells. To confirm: reads return the compound of causes, and Error queries add the absorbed Errors (§3.3).
- **D3. Repair removes the window and keeps both the prefix and the suffix.** You proposed keeping only the prefix. I recommend keeping the suffix too:
  - **Nothing is reordered or invented.** The prefix followed by the suffix is, in every possible outcome, the true Array with the window's cells taken out. It is still a sequential stream, with the lost segment removed.
  - **The suffix holds values the model already keeps.** Those include values pushed after the failure, which you want to keep working (D6). Example: `a = [A,B,C]; a.splice!(1, rejectedCount); a.push!(X); a.push!(Y)` gives `[A │ window │ X,Y]`. Repair gives `[A,X,Y]`; keeping only the prefix gives `[A]`.
  - **It is the smaller contract change.** The window stores nothing, so removing it changes no stored value; deleting the suffix would. Both forms change the length, which no repair does today, so either one revises AGENTS.md's "repair never changes data".
- **D4. Other modes read a window as an Error cell followed by the suffix (§3.5).** I agree the other Chain consumes the value as a stream, and it is doable without a compromise. Two changes to your proposal:
  - **Keep an Error cell holding the compound.** With only the prefix, the copy looks healthy: `hasError` is false and the failure is silently gone, contrary to D2. Today's Complete consumer of a streaming failure gets the same shape: "A followed by a structural obstruction" (poison-policy-plan.md).
  - **Keep the suffix after it.** The reader consumes in its own mode, and an Unordered stream does not stop at an Error: it delivers every survivor and reports the Error at its end. For a failed `concat` part, the result is what Unordered builds itself. If you prefer the stream to stop, dropping the suffix costs the same.
- **D5. Accept the coarse rules and the three losses in §8.** Recommended.
- **D6. Today's whole-Array cases on an existing Array become windows in Sequential** (§7). I agree. Repair can no longer give back their old data, and whole-Array failure stays only where nothing is uncertain or there is no Array.

## 11. Checkers

These are in the plan archive (`cascada-array-audits/12d6ef4-rewrite-plan-20261206/`).

**`probe24-seqwindow.mjs`** checks the edit, write and copy rules of §4.1–§4.3, except `flat` and `sort`.

- **States:** a prefix of 0–3 cells and a suffix of 0–3 cells, with no window, a window of known width 1–2, or a window of unknown width tried at every width from 0 to 9.
- **Arguments:** −6 to 6 and `Infinity`, omitted counts and ends, failed controls expanded over their whole domain, and failed `concat` parts of every length up to 9.
- **Result:** 0 unsound cases out of 97,257.
- **Facts not reported:** the remaining ones are §8's losses and some `slice` results that look known only because the width stops at 9.

**`probe24-search.mjs`** checks §4.4's searches with `fromIndex`, and the length of §4.3's same-anchor `slice` copies.

- **Worlds:** every window cell may or may not hold the searched value. Widths go up to 5, or to `GMAX` if set.
- **Result:** 0 unsound cases out of 24,990.
- **Facts not reported:** with `GMAX=9`, only lengths of empty `slice` copies, which the first checker covers. Every search fact is reported.

Each step's results lie within the next state's possibilities, so soundness carries over to any sequence of operations. The windows over everything in §7 are sound trivially: they claim nothing but the width, and they claim that only when it is certain.

**Argued, not checked:**

- `sort`, `flat`, and iteration;
- failed `copyWithin` and `with` arguments;
- capacity;
- the rendering for other modes (§3.5).

**`probe24-today.mjs`** reproduces §2's "today" column on the current kernel.
