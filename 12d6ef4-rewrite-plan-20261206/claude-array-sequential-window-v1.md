# Sequential failure model: one uncertainty window

Proposal for item 5 of §10.5 in [the rewrite plan](array-rewrite-plan-claude.md). Nothing here is decided; §9 lists the decisions. Every rule in §4 was checked against a possible-worlds model (§10).

## 1. The answer in brief

In Sequential mode, a failed control can make the positions of some elements unknowable. Examples are a rejected `splice` start or deletion count, a rejected `concat` part, a rejected `flat` depth and rejected `slice` bounds. The proposal tracks this with one uncertainty window per Array:

```text
[ established prefix | window | established suffix ]
  known from the front          known from the back
```

- A prefix cell has a known front index (`a[i]`). A suffix cell has a known back index (`at(-1)`, `pop`).
- The window holds every cell Sequential cannot place. A read inside it returns the window's Error.
- If the window's width is known, the Array keeps its length and every cell outside the window is addressable from both ends. If the width is unknown, `length` reads the window's Error, the prefix is addressable only from the front and the suffix only from the back.
- `reverse` swaps the prefix and the suffix.
- The stored data is the fallback layout that Unordered mode already builds. The window is metadata over that data: two counts, whether the width is known, and the cause. Uncertain content at a known position remains a structural Error, as today.

## 2. What today's flags do

Today the fallback fixes the count. Each survivor whose intended position was lost gets its own repairable flag, and later appends are healthy at their fallback positions (poison-policy-plan.md, "Ordered and irreversible fallback"; spec §4, step 2). Probe24 shows the current kernel in Sequential mode:

| Step | Today (probe24) | Window model |
| --- | --- | --- |
| `a = [1,2,3].concat(rejected, [5,6])` | `[1,2,3,marker,5⚑,6⚑]`, length 6 | `[1,2,3 │ window │ 5,6]`, length Error |
| `a.at(-1)` | Error (flag on 6) | 6 |
| `a.push!(7)`, then `a[6]` | push returns 7; `a[6]` is 7 at its fallback index | push returns Error (length unknown); `a[6]` Error; `at(-1)` is 7 |
| `a.reverse!()`, then `a[0]`, `a[1]`, `a[2]` | 7, Error, Error (the flags moved with 6 and 5) | 7, 6, 5 |
| `["A","B","C","D"].splice!(1, rejected)` | `[A,E,E,E]`, length 4 | `[A │ window]`, length Error |
| Repair | one repair per flagged cell | one repair at the Array |

The flags lose information in two ways:

- **Flags ignore direction.** 5 and 6 lost their front indexes but kept their back indexes, so `at(-1)` and the reversed Array could answer.
- **The fallback count is presented as fact.** 7 gets index 6 only because the marker counts as one cell; with a three-element part it would be index 8.

They also need one repair per cell, and they bring flagged holes and the two-statuses-per-slot cases (iterate-plan §4).

## 3. The model

### 3.1 One window is enough

An edit anchored at the front changes nothing before its start. An edit anchored at the back (`push`, `pop`, negative indexes) changes nothing after its deletion. So every failure leaves a known prefix and a known suffix, with the uncertain cells between them.

- **Two windows of unknown width merge without loss.** A cell between them has no known front index, because the first window's width is unknown. It has no known back index either, because the second window's width is unknown.
- **Two windows of known width can leave known cells between them.** Merging gives those up. That needs two separate failures on one Array, or a `concat` of two Arrays that each carry a window.

### 3.2 What creates the window

| Failure | Effect |
| --- | --- |
| Moves guaranteed survivors, count unchanged: `splice(failedStart, 0, X)` | Window of known width over every position that could differ. For a raw failed start that is the whole Array. |
| Changes the count: failed deletion count, failed start with a deletion, failed `concat` part, failed `flat` depth where the nested width varies, failed `slice` bounds | Window of unknown width |
| Uncertain content at known positions: failed `fill` or `copyWithin` bounds, a `flat` contribution of fixed width | Structural Errors at those positions, as today, shared with Unordered; no window |
| The Array value itself fails, for example a rejected receiver or a failed `with` validity | Whole-Array failure, as today: it blocks every access, including `push` |
| A stored Error value, a rejected payload, or a failed write to one cell | Unchanged: an Error in that cell |
| Capacity | Positions past the native limit are structural Errors with item 3's single tail cause, counted on the stored data. A window never pushes known cells past the limit. |

### 3.3 State

The state is:

- `f`, the number of prefix cells;
- `b`, the number of suffix cells;
- whether the width is known;
- the cause.

With a known width the window is `[f, length - b)`. Only Sequential production creates a window; Unordered production never does.

### 3.4 Pending controls

While a control is pending, Sequential publishes a fact only if it holds when the control succeeds and also under the window rule if it fails. That is AGENTS.md's "availability and failure share one contract". On failure the pending region freezes into the window; the engine already keeps end-relative coordinates for pending lengths (spec §3, "keep named count operations and end-relative coordinates").

- **Earlier answers.** Suffix reads after a pending `concat` part or deletion count publish at once. Today they wait, because a failure would flag them.
- **One later answer.** A read of a cell written at a front index past a pending count change now waits. That is loss 1 in §6.

## 4. Operations

Notation:

- F is the prefix, with f cells.
- B is the suffix, with b cells.
- `items` are the inserted values.
- "Resolved" means a front coordinate at most f, or a back coordinate at most b.

**With a known width**, positions are absolute. Apply the operation to the stored data; the new window is the smallest run covering every cell whose content came from the window.

**With an unknown width**, use the tables below. "Ordinary" means native semantics inside F or B. A back offset t greater than f + b can clamp to index 0, because the Array may be that short. That clamping is why such starts also give up the prefix; the first draft of these rules missed it, and the checker caught it.

The operator is one splice over coordinates anchored at either end, in two forms: width-changing (the splice family) and width-preserving (assignment, `fill`, `copyWithin`, `with`). The rows below are its cases.

### 4.1 Width-changing edits

`splice(s, d, items)` with s ≥ 0:

| Case | Result |
| --- | --- |
| s + d ≤ f | Ordinary inside F |
| d omitted, s ≤ f | F[0:s] + items. The window is removed and the length is known again. |
| d omitted, f < s ≤ f + b | F, then a window of known width s − f, then items. Length known. |
| d omitted, s > f + b | F, window, items as the new suffix |
| s ≤ f < s + d | F[0:s] + items, window, B without its first s + d − f cells |
| f < s ≤ f + b | F, window, B without its first s + d − f cells; the items join the window |
| s > f + b | F, window; B and the items join the window |

`splice(-t, d, items)`:

| Case | Result |
| --- | --- |
| t ≤ b | Ordinary inside B |
| b < t ≤ f + b, d omitted | The first f + b − t cells of F, window, items as the suffix |
| b < t ≤ f + b, d given; r = t − min(d, t) | The first f + b − t cells of F, then the window. If r ≤ b, items followed by the last r cells of B form the suffix; otherwise B stays the suffix and the items join the window. |
| t > f + b | Everything joins the window. With d omitted, the items become the suffix. |

Failed controls:

| Case | Result |
| --- | --- |
| Start failed, d = 0, width known | Every cell joins a window of known width length + k. With no items the call changes nothing. |
| Start failed, any other case | Everything joins a window of unknown width. With d omitted, the items become the suffix. |
| d failed, start in F or at its end, or width known | F[0:s] + items, then a window of unknown width, with no suffix. A start at the end of an Array of known width is an ordinary append. |
| d failed, start in the window, or a back start | F, then the window. For a back start t > b, only the first f + b − t cells of F stay. |

Derived methods:

- **`push(items)`** extends the suffix. **`unshift(items)`** extends the prefix. Both return the new length, which is an Error when the width is unknown; the receiver still changes.
- **`pop()`** removes the last suffix cell when b ≥ 1. When b = 0, it returns the window's Error and the prefix loses its last cell, because that may be the cell removed. **`shift()`** is the mirror.
- **`length = n`** with n ≤ f truncates and removes the window. With n > f, the result is F followed by a window of known width n − f.
- **`reverse()`** swaps F and B, each reversed. **`toSpliced`** and **`toReversed`** are copy forms of the rules above.

### 4.2 Width-preserving writes

Positions do not move and the window stays.

- **`a[i] = v`.** With i < f the write is ordinary. With i = f, v joins the prefix and the suffix loses its first cell, because the window may be empty and the write may have hit that cell. With i > f, the suffix loses its first i − f + 1 cells and v joins the window: it is stored, but hidden from Sequential until repair.
- **`delete a[i]`** with i < f is ordinary. With i ≥ f, the suffix loses its first i − f + 1 cells and the hole stays in the window. Unlike assignment, `delete` never grows the Array, so a hole at f is not known to lie inside it.
- **`with(i, v)`** is valid only if i is inside the Array for every width: i < f + b, or −i ≤ f + b. Otherwise its validity depends on the unknown width, so the result is a root Error with the window's cause. A valid call follows `a[i] = v`, mirrored for negative i.
- **`fill(v, s, e)`.** A cell takes v if every possible width puts it in range, keeps its value if none does, and joins the window otherwise. With s or e failed, every cell that some value could cover becomes a structural Error: today's rule, shared with Unordered.
- **`copyWithin(t, s, e)`.** A cell keeps its value if no width puts it in the target range. It takes its source if every width covers it and the source is the same established cell for every width. Otherwise it joins the window.

### 4.3 Copies

- **`slice(s, e)`.** With both ends resolved, the result is that range, including the window if the range spans it. With only the start resolved, the result is the prefix part up to the clamp-safe limit, then a window. With an unresolved start, the result is a window. A range that is empty for every width, with both ends anchored at the same end, gives `[]`.
- **`concat`.** A failed part root contributes a window of unknown width at its position; today's marker is its stored fallback. Windows merge as in §3.1.
- **`flat(depth)`.** Nested windows merge as with `concat`. A failed depth gives a window from the first element whose contribution depends on the depth to the last such element. The cells before and after it stay established, so `[[A,B],C].flat(failed)` gives `[window │ C]`; today it gives `[Error, C⚑]`.
- **`sort` and `toSorted`** with a window fail the whole result with the window's cause, because sorting needs every value. This is the existing sort exception.

### 4.4 Reads

| Read | Result |
| --- | --- |
| `a[i]`, `at(i)` with i ≥ 0 | i < f: the cell. Known width: absolute; a window cell gives Error and past the end gives `undefined`. Otherwise the window's Error. |
| `at(-j)` | j ≤ b: the cell. Known width: absolute. Otherwise the window's Error. |
| `length` | Known width: the length. Otherwise the window's Error. |
| `includes(x)` | `true` if an established cell matches. Otherwise the window's Error, if there is a window. |
| `indexOf(x)` | A match in F gives its index. Otherwise the window's Error, because window cells come first and may match. |
| `lastIndexOf(x)` | A match in B gives its index if the width is known, and the window's Error otherwise. With no match in B, the window's Error. |
| `join`, `toString` | The window's Error |
| Sequential iteration | Delivers F, then stops at the window with its Error, as it stops at the first obstruction today. The suffix is not iterated. |
| `hasError`, `getErrors` | `true`; the window's cause is included |

## 5. Repair

The window shrinks or disappears through:

- **Truncation.** `a.length = n` or `a.splice!(n)` with n ≤ f.
- **Fixing the width.** `a.length = n` with n > f leaves a window of known width n − f.
- **An overwrite at the edge.** `a[f] = v` moves the boundary forward by one cell. The suffix gives up its first cell (§4.2).
- **Back edits.** `pop`, and `splice!(-t, …)` with t ≤ b, act inside the suffix.
- **Array repair.** Repairing the Array accepts the stored fallback: the window disappears and Sequential then sees what Unordered sees.

Today a Sequential repair clears one flag per cell. Repair inside the window clears nothing, because the window is not per-cell status.

## 6. Precision the window gives up

The checker lists every fact that holds in all possible outcomes but that the rules do not claim. The losses fall into four groups. All are rare, and adding precision later is a contract change:

1. **Writes inside the window.** These are `a[i] = v` with i > f, and `with`, `fill` or `copyWithin` reaching into window territory. The value is stored but Sequential cannot read it until repair. With a pending count change, reading the written cell back now waits, where today's fallback answers at once.
2. **Cells beyond an edit that starts in the window.** For example, `splice(-2, 0, I1, I2)` with b = 1 gives the inserted items known back offsets. One unknown cell still sits between them and the suffix, so they join the window.
3. **Known widths from same-anchor ranges.** `slice(-2)` on an Array known to have at least two cells has length 2, but the rule gives a window.
4. **Merged windows of known width** (§3.1).

The window's contiguity causes most of these: a known cell after a window cell would need per-cell status, which is what the proposal removes.

## 7. Your points, checked

| Your point | Finding |
| --- | --- |
| Whole-Array poison still allows healthy elements through `unshift` or `push` + `reverse` | True for a window covering the whole Array. Not for a whole-Array failure, where the Array value itself is an Error: that blocks all access in every mode, including `push`, as today. |
| Poison after a position: `push` is poisoned, `reverse` un-poisons | True. `push` extends the suffix: its front index is unknown and its back index known. |
| Poison before a position | True. It is a window at the front, from a failed part at the start, `[failed].concat(a)`, or `reverse`. `splice!(0, failedCount)` does not keep the rest, because each remaining element may have been deleted. |
| Repair by `length`, `splice(i)`, `splice(i, remaining)`, `a[size-1] = …` | `length = n` and `splice!(f)` work. The remaining count is unknown, so a finite count reaching into the window costs suffix cells; the to-end form works. `size` is unknown, so `a[size-1] = …` fails; `splice!(-1, 1, v)` works. With a known width all of these work. |
| Implement most of it in the universal splice operator | Yes: one operator with two forms (§4) and coordinates anchored at either end. |
| A compiler flag for `reverse` | Not needed. `reverse` costs nothing here (it swaps F and B), and the suffix exists anyway for `push`, `pop` and negative indexes. A compiler also cannot know which Arrays get reversed, because Arrays pass through calls, records and imports. |
| Positional operations inside the tail fail | Partly. They are performed on the stored data, as in Unordered, and cells whose position becomes unknown join the window. They do not fail outright. `push` is not such an operation. |
| Assigning the first window cell un-poisons it and advances the tail | True, with one correction: the suffix gives up its first cell, because the window may be empty and the write may have hit that cell (§4.2). |
| Track only the trailing known elements of the tail and the leading known elements of the prefix | True: these are f and b. |
| One compound Error element is enough | No element is needed. The window is metadata over the stored fallback, and keeping the data costs nothing because Unordered builds it anyway. It also enables Array repair and cross-mode reading. Whether the cause is the first failure or a compound is decision D2. |
| A single direction is enough | Not quite. Coordinates need both anchors: when the length is unknown, `push`, `pop`, `at(-k)` and `slice(-k)` address from the end and cannot be converted to front indexes. Your underlying point holds: each edit is one-sided, which is why one window is enough. |

Details your outline did not cover:

- `length` becomes an Error after a count change.
- Failures that keep the count keep the length.
- Back offsets past f + b can clamp to 0.
- Capacity is counted on the stored data.
- Content uncertainty and whole-Array failure stay as they are.
- Iteration stops at the window.
- `with` validity can depend on the window.

## 8. What changes from today

- **`length`.** After a count-changing failure, `length` reads the window's Error until a repair (§5); the return values of `push` and `unshift` do too. Today they read the fallback count.
- **Appends.** An append after a count-changing failure has an unknown front index. Today it is healthy at its fallback index ("do not spread them to freshly appended Y", poison-policy-plan.md, "Ordered and irreversible fallback").
- **Repair.** One repair at the Array replaces per-cell flag repair.
- **What is removed:**
  - positional flags;
  - flagged holes;
  - the flag on a structural Error;
  - spec §4 step 2;
  - the poison-policy-plan row "Guaranteed survivor with lost intended position" for Sequential;
  - the Sequential half of iterate-plan §9's repair sentence;
  - experiment E5's purpose;
  - plan §8.2 #7's flagged-hole identity rules.
- **What is added:** the window state, its rules (§4) and the reads (§4.4), all Sequential-only. Unordered keeps its fallback, and Complete keeps its whole-Array boundary.
- **Docs and tests to revise:** spec §3–§5 and §10's flagged-hole edge cases; iterate-plan §4 (sparse status) and §9; poison-policy-plan (Sequential mode, pure insertion, failed deletion count, ordered fallback); the tests that pin flags. Prompt 1 would apply this with the other decided revisions.

## 9. Decisions

- **D1. Adopt the window model** for Sequential mode, replacing per-element flags. The alternatives are to keep the flags, or to make the flags direction-aware: that keeps fallback lengths and fixes `reverse`, but keeps per-element state and the N repairs. **Recommended: the window.**
- **D2. The window's cause.** Either the first failure that opened it, or a compound of every failure merged into it. The first is bounded and matches item 3's single tail cause, but reports then omit later failures. A compound grows with the number of failures on one Array. Your earlier message chose the first error and this one suggests a compound. **Recommended: the first.**
- **D3. Array repair.**
  - **(a)** Repair accepts the stored fallback.
  - **(b)** Only structural edits remove the window.

  Under (b), if D4 is also (a), window data can never be read and could be discarded, which is your one-element compression. **Recommended: (a).** It costs nothing and gives a script a way out when it does not care about order.
- **D4. Readers in other modes.**
  - **(a)** Every reader obeys a window, as every mode obeys flags today, so an Unordered Chain reading a Sequential-produced Array also sees `length` as an Error.
  - **(b)** Unordered readers ignore the window. Reads then depend on the reader's mode.

  **Recommended: (a).**
- **D5. Accept the coarse rules** and the losses in §6. **Recommended.**

## 10. Checker

`probe24-seqwindow.mjs` in the plan archive (`cascada-array-audits/12d6ef4-rewrite-plan-20261206/`) builds every state with:

- a prefix of 0–3 cells and a suffix of 0–3 cells;
- no window, a window of known width 1–2, or a window of unknown width, tried at every width from 0 to 9.

For each state it applies every operation in §4 except `flat`:

- arguments from −6 to 6;
- omitted deletion counts and ends;
- failed starts, deletion counts and `fill` bounds, each expanded over its whole domain;
- failed `concat` parts expanded to every length up to 9.

It checks that each rule's claimed cells, length and direct result hold in every result. It found 0 unsound cases out of 95,115. Each step's results lie within the next state's possibilities, so soundness carries over to any sequence of operations.

Not checked mechanically, and argued here instead: searches, `sort`, `flat`, iteration, failed `copyWithin` and `with` arguments, and capacity. `probe24-today.mjs` reproduces §2's "today" column on the current kernel.
