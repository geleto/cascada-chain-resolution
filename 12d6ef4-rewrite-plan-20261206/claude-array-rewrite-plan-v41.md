# Claude's Array rewrite plan (v41)

Claude, 6 December 2026. Written for the person deciding the rewrite and for the agents that run the goal prompts in §11.

**Snapshot.** Commit `12d6ef4`, clean tree. Its ordinary suite passes: 7,723 tests. A working clone is in `C:\Users\Gele\AppData\Local\Temp\cascada-array-audits\12d6ef4-rewrite-plan-20261206\src-clone\`; if cleanup removes it, recreate it with `git worktree add <dir> 12d6ef4`. The width/length experiment `4f2bdd6` is preserved as `refs/snapshots/array-design-20261206T141057777Z`.

**Sources.** This version merges the Codex architecture audit ([array-architecture-audit.md](array-architecture-audit.md)), the Codex and Gemini plans ([array-rewrite-plan-codex.md](array-rewrite-plan-codex.md), [array-rewrite-plan-gemini.md](array-rewrite-plan-gemini.md)) and their earlier versions, my earlier versions, the Codex and Gemini reviews of this plan, my simplification review of v4, your request to balance extraction against rewriting, the Codex and Gemini reviews of v6, their notes on v7, their simplification reviews of v8, their reviews of v9, Codex's review of v10, their reviews of the decisions, Codex's clarifications of them, your approval and direction of 6–7 December, your rule of 7 December for rewriting, copying and experiments, your contract decisions of the same day, and your rule of the same day that an item with a clear, principle-conforming solution needs no decision from you. §12 summarizes what came from where. Earlier versions, the frozen inputs, the probes and the full attribution are kept in the git ref `refs/snapshots/array-audits`, in its folder `12d6ef4-rewrite-plan-20261206/`, whose `inputs/MANIFEST.md` lists them; the ref's `ARCHIVE.md` explains what it holds. Read a file with `git show refs/snapshots/array-audits:<path>`, or extract everything with `git archive refs/snapshots/array-audits | tar -x -C <dir>`. The working copy is `C:\Users\Gele\AppData\Local\Temp\cascada-array-audits\`, and each archived version is committed to the ref.

## 1. Recommendation

Replace the Array evaluation core with one engine. The evaluation core is the code that decides, for an Array whose layout may still depend on pending inputs:

- which captured placements each reader observes;
- when the reader can answer;
- what must be retained meanwhile.

Keep the kernel, physical storage and every public test. The engine owns one thing: selecting captured Array occurrences. It uses the kernel's existing rules for mutation authority, copy-on-write, host calls, publication mechanics and graph Error collection rather than replacing them (Codex). Rewrite where the old code mixes concerns the engine separates or encodes the pending model the engine replaces; the rope is one of these. Extract tuned, self-contained algorithms instead of reinventing them. §5.15 gives the decision for each component, and for each rewrite the original code to use as a reference.

1. **Freeze main.** Fix fatal errors, wrong values, lost effects, hangs that remain after every input has settled, and required answers that wait forever on an input they do not depend on. Record other answers that only wait while an input is held as catalogue cases.
2. **Harvest** every hard-learned behavior as implementation-independent test programs.
3. **Specify** the Array contract as an executable possible-worlds oracle, L0.
4. **Design** the engine on paper, with work arguments for every known workload. Write the evaluator for the pilot routes to the production guardrails from the start, check it against L0, and decide the experiments of §5.14 that are due then. Run the six pilot programs (§7.1) through the real kernel with a minimal adapter. Then **Gate A**: from the spike's results you choose to continue, revise the design or stop. There is no extraction arm: reading the code already shows that extracting the current evaluation core would keep four of its five defect causes (§3).
5. **Build** one evaluator by extending the Gate A evaluator and adapter in place to every method; nothing that passed Gate A is written a second time (Codex, Gemini). Run from scratch over the uncollapsed graph of nodes as lowering built them at issuance, with linear scans, it is L1. Over the live collapsed graph, with caching, parking and indexes, it is the incremental engine, L2. L2 must give L1's answers at every checkpoint.
6. **Integrate on a branch.** Route every method through the new engine at once, with early answers live, deleting the old pending machinery in the same change.
7. **Audit the frozen branch candidate** by invariant class. After two independent clean passes on the same revision and passing merge checks, **cut main over once**.

## 2. Evidence

| Measure | Value |
| --- | --- |
| Size | 13,728 lines of Array source in 22 modules: `src/array-*.js` has 13,326 and `src/iterate.js` 402. The rest of the runtime is 9,201 lines. |
| Growth | 2,499 lines on Nov 10, 9,460 at the Nov 28 consolidation `45d3c01`, and 13,728 on Dec 6. |
| Pending representation | Pending layouts are untyped objects with about 30 optional fields. Different subsets of up to 12 modules read each field, and every wrapper must forward every field (`mappedSequence`, array-sequence.js:593–688). Five modules read `capacityInput` and four read `awaitSelection`. array-sequence-layout.js:47–54 writes use counts onto shared parts. `reverseLayout` caches mirror pointers on shared rope nodes (array-layout.js:408–413). |
| Separate ready and pending routes | 104 `isPending` branch points. Splice has a ready route, a pending route and a third route for point reads (array-splice.js:353–621). |
| Method special cases | 86 method-name comparisons in 8 modules. |
| A second mapping interpreter | `observeArrayCallInput` (array-failure-observer.js:138–204) and the Array projections in error-evidence.js re-describe, method by method, which members survive. This lets `hasError` answer before the receiver resolves. It groups reversal with sort and keeps only whole-Array membership, although the sequence evaluator already knows how to reverse a position. The supposedly generic transport carries Array-shaped facets into kernel modules too: per-method output routing and a mode rule in invocation.js:60–68, index evidence in property-versions.js:711, `inspectArrayRange` in observations.js:84, join evidence in language-conversion.js:344 and push-only prefix evidence in enter.js:131. |
| Measured progress loss (Codex experiments) | Edge selection through 32 edit/read routes missed 648 of 1,116 required early answers. Eight slot roles through 12 consumers missed 174 of 294. One unknown overwrite missed 39 of 87. Sparse/dense reversal composition missed 126 of 162. Every final answer was correct. |
| Correct waits (Codex) | On the `4f2bdd6` snapshot the sparse probe held all 108 genuinely conditional answers and all 270 exact reports until their prerequisites settled. The candidate must keep these waits, except where a decided revision (§10.5) determines the answer; prompt 1 lists those. |
| Known-good control (Codex) | `[7, 8].splice!(pendingStart, 0, 9)` passes all 27 mode/delivery schedules (§5.6). In Unordered mode the receiver answers `hasError` false early, the direct result still owes a possible start failure, and an older capture stays `[7, 8]`. |
| Fix-induced regressions | Later audits traced regressions to 11 fix commits: `dc515ee`, `a0ab962`, `ac2c07e`, `3f8f77a`, `9242834`, `939afc2`, `ca43a5f`, `146172c`, `43d3365`, `62da2cd`, `920021a`. |
| Defect inflow | 78 repair families by Nov 28. My seven review passes between Nov 29 and Dec 5 reported 37 more. |
| Safeguards | 344 source-anchored fault hooks; ten had gone stale by Dec 5. |

**Minimal public replay (Codex).** Run it as an ES module from the repository root. The incumbent prints `true pending`, then `true`. The candidate must print `true true` while the prefix is still held.

```js
import * as r from "./src/index.js"
import { setImmediate as nextTurn } from "node:timers/promises"

const ctx = { execution: new r.Execution(), errorContext: "reflected edge" }
const hold = value => new r.Chain(value, ctx, r.CHAIN_MODE.Complete)
const call = (chain, method, args = []) => hold(r.run(chain, [], method, args, ctx, {}))
const status = chain => r.hasError(chain, [], ctx)
const sample = result => Promise.race([result, nextTurn("pending")])

const prefix = Promise.withResolvers()
const error = r.createPoisonError("suffix", ctx)
const joined = call(hold([]), "concat", [prefix.promise, [7, error]])
const reflected = status(call(call(joined, "toReversed"), "at", [0]))
console.log(await sample(status(call(joined, "at", [-1]))), await sample(reflected))
prefix.resolve([])
console.log(await reflected)
```

## 3. Why the defects keep coming

| Defect class | Examples | Structural cause |
| --- | --- | --- |
| Stalls and lost wakeups: an early reader waits while a fresh reader answers | stale `hasError` (`a0ab962`), stale export after a settled hole, reversed-view front reader (`920021a`), `includes` stall (`146172c`), routes fixed at issuance at four sites, the 648 missed edge answers | Each question kind subscribes to the signals its own walker considers relevant. Nothing guarantees that it waits on everything that can change its answer. |
| Quadratic work or OOM through histories | settlement retirement N², `reverse!` operand spine N², historical point readers N², join-spine rebuild OOM, depth-5000 `copyWithin` OOM | Each walker traverses history itself. Compression exists separately in each walker. |
| Wrong data | windowed `copyWithin` applied twice (`ca43a5f`), Complete splice losing an inserted payload (`3f8f77a`), shift crop hole, `sort!` undefined result | The same mapping is computed in the layout, the interval selection, the point capture and the evidence, and the copies drift apart. |
| Fatal | stack overflow at about 900 edits, take-split loop, a shared threshold reused after close | Recursion through history; shared mutable question objects with ad-hoc ownership. |
| Retention | point readers keep excluded operands, interval copies hold their source | Each reader closure decides retention itself. |

The retrospective names the cause: "The weakness is repeated interpretation of one fact" (docs/array-iteration-retrospective.md:91). The Nov 28 consolidation worked inside the existing representation. Array code has grown by 4,268 lines since then.

**Why the current core is not extracted.** Earlier versions ran an extraction arm at Gate A: serve the pilot routes from the existing sequence evaluator (`mappedSequence`, `sequencePoint`) instead of the separate projections. Reading the code settles that arm's outcome, so v16 drops it (your agreement, 7 December):

- It removes the duplicated mapping (third row), including the stalls that come from the second mapping interpreter, such as the minimal replay's. Per-walker subscriptions, per-walker history traversal, per-closure retention and recursion over history all stay.
- It consolidates onto `mappedSequence`, the wrapper that forwards about 30 untyped fields (§2).
- The Nov 28 consolidation already worked inside this representation, and defects kept arriving.
- Its result could not change the decision. Passing the pilot programs leaves the other causes in place. It could win only if the rewrite pilot failed, and then the answer is to fix the design or stop, not to return to piecemeal fixing.

What reading the code cannot show is whether the new design works. Gate A tests that (§10.6).

## 4. Answers to your original questions (corrected)

- **Trace the logic instead of finding errors with tests?** Yes. L0 says what every still-possible outcome gives. L1, the evaluator run from scratch over the uncollapsed issued graph, states the engine's intended answers. L2, the same evaluator run incrementally, must match L1 at every checkpoint. A stall, a premature answer or a wrong value becomes a diff.
- **Has it gone out of hand?** Yes. More work on this structure adds interpreters (§2–3).
- **Is checking that values certain to survive aren't Errors enough?** No. The spec's test (§2) is: a fact may publish when every still-possible outcome gives it, including failures. Besides a certain bad survivor, the spec has four other shapes:
  1. **A count argument.** Two bad positions survive any single overwrite (spec §5, `[child, child].with(i, 0)`). No particular position or occurrence has to stay bad.
  2. **A position whose every candidate is bad.** In `[A,E,F,Z].copyWithin(1,0,p)`, index 2 gets E or F (spec §6).
  3. **A certain failure with an unknown cause.** Examples are a failed control and capacity overflow (spec §4).
  4. **A certain whole-result failure.** Examples are a kernel failure of the receiver and a call that certainly fails, such as `with(5, v)` on two cells (§5.2). Failed sort preparation was one until item 5 made it Error cells (§10.5 item 5, D6, D7).

  §5.6 covers all five with one counting rule.
- **Is a universal splice-like operation enough?** Yes for:
  - 13 structural methods;
  - length writes, indexed writes and deletes;
  - removed results.

  Flat, sort, concat argument classification, open issuers and capacity are separate node kinds. Experiment E3 tests whether concat can also become an Edit; open issuers and sort stay separate kinds (§5.2, §5.14). Comparator calls, conversion Errors, prescribed writes and direct-result obligations always belong to the producing method, even when its geometry is splice-like (Codex).
- **Do holes, length and reverse fit in the tree?** Yes.
  - Holes are leaf facts (§5.3).
  - Length is the root extent.
  - Reverse is an orientation flag on a piece, and a rear coordinate becomes the linear form `len − 1 − r`.
- **Rewrite with clear definitions, tested before porting?** Yes, with four amendments:
  - Design waiting, waking, collapse and retention together with the tree.
  - Build the oracle first.
  - Price each early-answer rule before committing to it.
  - Test the kernel boundary early, in the spike, not only at cutover.

## 5. Target architecture

### 5.1 Principles

1. **One owner per fact.** Each spec §2 fact has exactly one interpretation in the engine:
   - access validity;
   - shape;
   - presence and source selection;
   - guaranteed membership;
   - payload availability;
   - status;
   - prescribed writes.
2. **Questions, not walkers.** Every consumer asks a typed question (§5.5). No code outside the engine reads node internals.
3. **One set of rules, two modes.** `evaluate(graph, question)` is a pure function of a node graph and its control states. Its rules reach shape and membership counts through a small provider interface.
   - **L2** runs the rules over the live graph, with collapsed Ropes, the indexes as providers (§5.7, §5.15), caching, parking and shared thresholds. That incremental state lives in a layer outside the rules: no rule branches on the mode.
   - **L1** runs the same rules over the uncollapsed logical graph: the nodes exactly as lowering built them at issuance, with linear scans as its providers. Nodes are immutable. Lowering reads only the operation and the references to its controls and predecessors: never a control's state, and never L2's collapsed forms or indexes. The issued nodes therefore do not depend on readiness or on L2, and they are the graph a replay of the issued operations would rebuild at any checkpoint (Codex). No replay harness is needed, including under the existing suites in phase 6 (Gemini). Because lowering never reads a control's state, a route fixed at issuance can only live in L2's caches, where parity catches it.
   - A node names each predecessor through a small cell (Gemini). In production the cell holds only `live`, which collapse replaces in place: a hop costs one field read, and collapsed history is freed at once. Shadow mode also sets `issued` and freezes the issued nodes (§5.11); L1 follows `issued`, and L2 follows `live`.
   - Parity therefore also checks collapse and the indexes at sizes beyond L0's reach (Codex, Gemini).
   - Composition is part of the state, not of its history (§5.4), so both modes compose identically. Collapse never changes an answer.
4. **Publication is a range question.** The value published for a result is the decided part of `Range(0, length)` on the node built at issuance. So an early reader, a newly issued reader and the final publication all derive from the same captured edit. A refinement narrows a captured fact or picks a branch. It never recaptures a later receiver or applies an edit twice.
5. **A proof authorizes nothing else.** A Boolean `hasError` proof does not supply a cause, admit a cursor body, call a comparator or perform a conversion.
6. **Settlement order never selects an answer.**
7. **The evaluator never calls host code.** Comparator runs, conversions, getters, Proxy traps and lazy reads of imported storage are host controls. The evaluator reports them as blockers, and the adapter performs them (§5.9). This makes principle 5 structural.

### 5.2 Nodes

Every node has three channels. Every question declares which channels it consumes.

| Channel | Holds | Example consumers |
| --- | --- | --- |
| Validity | Whether the node exists as an Array: clear, pending with its deciding controls, or failed with a cause. A receiver inherits it from the kernel: its value, its path and an enclosing mutation scope (probe30). A direct result also fails when its call certainly fails, for example `with(5, v)` on two cells, or when a mutator's required control fails. A receiver also fails, through the kernel, when a length or key write is invalid (`a.length = -1`, `a[-1] = v`, `a[{}] = v`), as today in every mode (probe37). Array method controls are converted natively, so `with`'s index is the only one whose value can make a call invalid. No Array operation fails a receiver or a copy as a whole for an uncertain layout: it makes a window or Error cells (§10.5 item 5). | every read; `hasError` |
| Shape | Width: exact count or bounds, with its count producer, and the window fact (below) | `length`, in-range tests, capacity |
| Content | A piece list over predecessors | points, ranges, membership, search, text, Error queries |

**Shape and the window (v32).** The width index (§5.7) bounds the width over the successful outcomes. In Unordered every failure fallback is one of those layouts, so the bounds cover failure too. In Sequential and Complete a failure can instead leave a window, which has no upper bound. So the Shape channel also holds a window fact: none, possible with the controls whose failure makes it, or certain (D14), together with the prefix and suffix the window outcome keeps. Every consumer reads them by one rule:

- **A position exists** when it is below the lower bound. The lower bound is D16's least length, which holds in the window outcome too, so `with(i, v)`'s validity and similar answers come out the same in every outcome. For a `flat` depth that is pending or failed, the bound and the window's Error cells use one count (`Flat`, below).
- **A position does not exist** only when the window fact is none and the position is at or past the upper bound. This covers a front read at or past the end, a back read beyond it, `length`, and a search or copy over such a range. In the window outcome every front read at or past the prefix returns the window's Error (window doc §1; item 7). So after `a = [A,B,C,D]; a.splice!(1, P)`, `a[5]` waits for P, although today's Sequential answers `undefined` at once (probe34). The window doc lists these later answers in its §3.4.
- **Capacity** uses the upper bound alone, because a window never pushes a known cell past the limit.
- **A cell read from the end** is a known suffix cell only while the upper bound keeps it below the native length limit, in every mode; otherwise it may be a tail cell (D12), and the read waits for the length. A pending part of unknown length, such as a host Promise passed to `concat`, gives no such bound, so a suffix read behind it waits for that part (probe38). A part of bounded length, such as a `slice` of a known Array, does (probe38b).
- **An Unordered reader** counts a window outcome as the prefix and one Error cell (D4).

In Sequential and Complete, every pending control that leaves a finite but uncertain upper bound (a `splice` start or count, a `slice` bound, a `flat` depth) can also fail into a window. While that control is pending, the upper bound therefore serves only Capacity there.

Nodes are immutable values. A node names its predecessors through cells (§5.1), so collapse never rewrites a node. A node is therefore a version: after `b = a`, `a.push!(x)` builds a new node over the one `b` holds, so sharing an Array whose positions are still undecided copies nothing. Copy-on-write concerns only published storage (§5.9).

| Node kind | Produces |
| --- | --- |
| `Rope` | literals, imports and every decided result, a decided window included as its `Window` piece (below) |
| `Edit(pred, pieces, controls)` | `push pop shift unshift splice toSpliced slice with fill copyWithin reverse toReversed`, length writes, indexed writes and deletes, removed results |
| `Concat(parts)` | `concat`. Classifying each part as an Array, a scalar or a failed root is a control. The design starts with Concat lowered as an Edit whose pieces may name several predecessors; experiment E3 restores a separate kind only if that merge fails (§5.14; Gemini). |
| `Open(pred, issuer)` | push-only entries and open appends with an unknown count. It stays its own kind, because enter.js reads its `maximumCount` and `remainingCount` protocol (enter.js:124–127). A skipped or failed contribution leaves a window in Sequential and Complete and one marker in Unordered (§10.5 item 5, D11). Complete's whole-result gate at enter.js:129, which reads `mayEmitMissingOutput` and the capacity bound, goes with D8, D11 and D12: Complete entries open like streaming ones. |
| `Capacity(pred)` | Logical-count clipping, the only place capacity is decided. Lowering gives every output its own `Capacity` node, including outputs that keep or reduce the length. A node whose predecessor's length bound is within the limit decides nothing and costs nothing. A splice's successor and its removed Array therefore have separate counts, so a valid receiver change commits even when an oversized removed result returns a capacity Error (spec §1). In every mode it turns the positions past the limit into the tail, a window whose count is not kept (table below; §10.5 item 3, revised on 8 December); Complete follows the streaming rule since §10.5 item 5 (D8). Reading existing data, as `at` or an indexed path does, produces no output. Today Complete instead fails every newly produced Array and every effective Array write over the native limit, exempting a genuine mutating no-op: Codex verified this on `12d6ef4` with a streaming Array of length 2^32 received in Complete mode, where observational `copyWithin(0, 0)` returns `InvalidArrayLength`, `copyWithin!(0, 0)` preserves the receiver, and `slice(0, 1)` succeeds. The native length limit (`0xffffffff`) is injectable: models and tests use a small value, for example 3, so native overflow and an existing tail can each occur alone (Codex). The second limit, a semantic count of 2^53 − 1, is gone (item 3, revised on 8 December). |
| `Flat(pred, depth)` | `flat`. The finite-depth cycle expander becomes a separate pure module (§5.7). One count bounds the length from below over an unknown depth: the smaller of the region's present elements, since depth 0 keeps each as one cell, and its elements that are certainly not Arrays plus each nested Array's own such elements, which every larger depth keeps. The length's lower bound uses it while the depth is pending, and the window's Error cells use it when the depth fails (window doc §4.3). An element with one cell at every depth, such as `[7]`, is an Error cell in place rather than part of the window, since its count is known (D1). |
| `Sort(pred, comparator)` | `sort`, `toSorted`. The existing preparation and stable sort are extracted (§5.15). Sort stays its own kind: its preparation already runs the comparator at its ordered turn over one detached argument graph (v9 drops experiment E4; Codex, Gemini). Its length is its predecessor's and never waits for the comparator: a failed comparator or preparation makes Error cells, not a failed root (§10.5 item 5, D6, D7). Fewer than two sortable values (present and not `undefined`; a pending value counts while it may be one) need no comparator, so even a failed one is irrelevant: the sort keeps its ordinary permutation, hole rules and prescribed writes (spec §7; §8.2 item 10; D16; probe36). |

**Pieces.**

| Piece | Meaning |
| --- | --- |
| `Pred(from, to, orientation)` | Transfers predecessor placements with their roles. |
| `Insert(rope)` | Creates fresh placements. |
| `Repeat(leaf, count)` | One leaf repeated: a placement, a hole, or a synthesized structural leaf (§5.3). Runs of Error cells that hold the same Error (item 5, D10) are runs of one synthesized leaf, so they store no values. The capacity tail is a `Window`, since its count is not kept (D12). The count is determinate: a number, or a linear form over controls. |
| `Window(error)` | The window: a run of unknown count that stores no cells and holds its compound Error by reference (item 5, D2, D10). A piece list holds at most one, and the capacity tail is one (D12). |

**The window as a piece.** f and b are the widths of the pieces before and after the `Window` piece. It adds nothing to the lower bound or to Capacity's upper bound, because it stores no cells, and it gives the Shape channel its window fact: certain when the node's pieces hold it, possible when a pending control's failure fallback would add it. When an operation would leave two windows, normalizing the piece list merges them, and the cells between become Error cells after the prefix (D16). `Range`, `ErrorBound` and `Members` treat the window and every `Repeat` run as one compressed span.

**One rule for every window outcome (E11, adopted).** The outcome of an Edit over a window is the cells that agree in every outcome, every window width and every value of a failed control, kept from the front or the end, with the least length; window doc §4 states it and lists its worked cases. **Over an undecided predecessor.** The window rules are stated for a settled f and b. The evaluator applies them to each outcome of the predecessor, a possible window included. An Unordered Edit reads a predecessor outcome that has a window through D4's rendering, a normalization of the piece list: the prefix, then one Error cell holding the window's compound Error and the suffix's Errors.

Transfer and fresh insertion differ observably (spec §10). `b.push(a[i])` stores ordinary payload poison even if `a[i]` was a structural Error. Slice, concat and flat keep the structural role.

**What an `Edit` also carries.**

- **A `dense` flag.**
- **Its write and identity effect.** For example, a successful `push!()` prescribes a length write even when the length is unchanged, while a normalized self-copy prescribes none. Moving, clearing or replacing a status is a write: copying a clean hole over a flagged hole, or reversing `[flagged hole, clean hole]`, advances identity (spec §10).
- **A normalizer per control.** Shared normalizers keep correlated cuts correlated: a splice's prefix, removed result and suffix use the same normalized start and count. Two argument positions that hold the same Promise stay independent.
- **A failure fallback per mode** (table below).

| Method | Pieces (N is the predecessor length; S, E, T, D, I are normalized controls) |
| --- | --- |
| splice / toSpliced | `P[0,S) ++ Ins ++ P[S+D,N)`; the removed result is `P[S,S+D)` |
| fill | `P[0,S) ++ Repeat(X, max(0,E−S)) ++ P[max(S,E),N)` |
| copyWithin | `P[0,T) ++ P[S,S+K) ++ P[T+K,N)` with `K = max(0, min(E−S, N−T))`. The copied range reads the pre-write predecessor, including where it overlaps. |
| with | `P[0,I) ++ X ++ P[I+1,N)`, dense. A certainly invalid index fails the result; a failed index makes every cell an Error cell (§10.5 item 5, D6, D7). |
| slice / pop / shift | `P[S,max(S,E))` / `P[0,max(N−1,0))` / `P[min(1,N),N)`; pop and shift add a one-slot removed result |
| push / unshift | `P ++ Ins` / `Ins ++ P` |
| reverse / toReversed | `rev(P[0,N))`; toReversed is dense |
| length = n | `P[0,min(n,N)) ++ Repeat(hole, max(0,n−N))` |

**Failure fallbacks by mode.** This table is adapted from Gemini and revised by §10.5 item 5. Spec §4 and poison-policy-plan.md stay authoritative once prompt 1 applies that revision; phase 0 checks the capacity rows against the code.

| Failure | Complete | Sequential | Unordered |
| --- | --- | --- | --- |
| A relevant control fails | as Sequential (item 5, D8) | A failure that makes the count unknowable leaves one window: a known prefix, a suffix known from the end, and one compound Error ([array-sequential-window.md](array-sequential-window.md)). Uncertain cells at known positions become Error cells, and the prefix and the suffix always count the least length (item 5, D16). The direct result reports the failure. | Uncertain or deleted slots become structural Errors. Survivors take the deterministic fallback position with no flag. A windowed Array from another mode reads as its prefix, then one Error cell (item 5, D4). The direct result reports the failure. |
| A contribution of unknown count is missing: a failed `concat` part or `flat` expansion, a cycle edge, a loop body skipped at a window or the capacity tail or failed before its count was known, a failed entry or producer | as Sequential (item 5, D8) | A window at its position (item 5, D11) | One marker at its position |
| The result exceeds `0xffffffff` | as Sequential (item 5, D8) | Positions past the limit hold no data, and their count is not kept: they form the tail, a window at the limit (§10.5.3, revised on 8 December; item 5, D12). Its compound Error holds the tail cause, inherited from the first input that brings a tail, otherwise this operation's capacity Error, together with the Errors of every value past the limit. `length` reads the cause (D2). Positions moved out of the tail, as by `reverse` or `shift`, stay in the window, since their count is not known. The direct result reports loss only if a position below the limit crossed it. A loop ends at the tail as at any window (item 5, D13, D14). | as Sequential; an Unordered Chain reads the tail as it reads any window (item 5, D4) |
| sort or toSorted fails | as Sequential | Every cell becomes an Error cell; on an Array that already has a window, its f + b cells become Error cells before the window (item 5, D6, D16). With fewer than two sortable values a failed comparator is irrelevant, and the sort runs as with a ready one (D16; spec §7). | Every cell becomes an Error cell (item 5, D7); with fewer than two sortable values a failed comparator is irrelevant (D16; spec §7) |

Notes on the table (Codex):

- **Fallback positions** in Unordered follow spec §4. Splice takes the latest admissible start, then the smallest admissible delete count. Slice takes the earliest start and the latest end. A failed `flat` depth uses its regional fallback (spec §8).
- **Capacity is checked per output,** by one `Capacity` node each (above). Since Complete marks positions like the streaming modes (item 5, D8), receiving an oversized streaming value in Complete needs no special case; spec §1's distinction between existing data, genuine mutating no-ops and newly produced Arrays is removed.
- **Direct results keep their duties** at the count cap and on genuine no-writes.
- **Mode belongs to the operation, not the value (v33).** Lowering fixes each Edit's fallback from the mode of the Chain that issues it, and a reader applies its own Chain's mode when it reads. A lookup into a Chain of another mode therefore converts nothing, and a new owner in another mode issues its edits under that mode while earlier pending edits keep theirs. The only conversion is D4's: an Unordered write to a windowed Array copies on write, and the copy holds the prefix and one Error cell (window doc §3.5, §3.6). Converting by iterating into a new Array was rejected: a Sequential loop stops at the window and would drop the suffix, it reads in order, so a decided late cell would wait behind an undecided early one, and it copies every value.

### 5.3 Leaf facts

A leaf is one placement, or a run of identical placements, with the fields below. A leaf references its captured placement version, or a synthesized structural marker. It stores no copy of facts that the version already holds (AGENTS.md, Property Versions).

**An undecided leaf is a set of candidate leaves.** Each candidate is a complete leaf (occupant, overlay, availability), and the set stays tied to the selector that chooses among them. Facts still settle separately: an observer answers as soon as every candidate agrees on what it consumes (Gemini). Separate sets per field would lose the correlation (Codex). Spec §6 gives the example: start with a flagged A, a permanent marker F and a healthy B, then run a streaming `copyWithin(0, p, 2)`. Slot 0 is either the flagged A or the permanent F. Both obstruct iteration, so that answer is immediate. Repair waits for p, because it may expose A or leave F. Per-field sets would also admit a healthy unflagged A, which is no possible outcome, and would lose the immediate answer.

| Field | Values |
| --- | --- |
| Underlying occupant | absent (a hole), a present payload, or a structural Error with its cause |
| Overlay | none, or a repairable own flag from a kernel path or scope failure (probe29, probe30), whose cause may still be pending. §5.14 tests whether this is the version's own failure status. |
| Payload availability | ready, or pending with its producer. Read from the referenced placement version, never stored on the leaf. |

**The overlay covers the underlying occupant and does not replace it.** A flag over a hole blocks access without creating a present `undefined`, and repair restores the clean hole: after `a = [1]; a[3].x = 1`, `a[3]` reads the path's Error, the length is 4, and repair leaves `[1, hole, hole, hole]`, in every mode (probe29). Item 5 removes the positional flags of failed Array controls, so a flag no longer covers a structural Error (D1). A flagged cell whose position becomes uncertain gives its flag's cause and its retained value's Errors to the window or Error cell it joins, and the flag goes (D9); a certain move carries the flag along. Underlying presence drives sparse remapping and parent edges, while status discovery also visits flagged holes. Spec §10 notes that today's `placementPresent` conflates these, so phase 6 audits its Array consumers.

**One observer function per question kind.** Each question kind has one function over these fields, folded over the candidate leaves of an undecided leaf. Generate the table of every reachable leaf and every reachable candidate set against every observer, and check each cell against L0. Spec §10 gives the flagged-hole examples:

- `flat(0)` and `indexOf(undefined)` skip a flagged hole.
- `includes(undefined)`, `at`, `join`, `toString` and a deep `hasError` are obstructed by it.
- Sparse `slice` keeps it a flagged hole.
- `toReversed` makes it a flagged present `undefined`.

Codex adds a pair that separates deep queries from text conversion. A record containing E fails a deep query, but its text conversion can succeed. A Symbol does the opposite.

Do not use a single enum. A six-state slot lattice cannot represent a flag with a pending cause, or known status with pending presence. Do not split presence and role into separate fields either: that admits impossible leaves such as a hole that is also a structural Error.

### 5.4 Coordinates

**Within one Edit, exact.** Boundaries are integer linear forms over the predecessor length and the normalized controls, with min, max and clamp at normalization points. A guard is the difference of two boundaries, evaluated after cancellation over the box of possible values, splitting min/max regions where needed. For example, in `[A,B].toSpliced(1,k,X).at(-2)` the suffix guard reduces to `1 − D ≥ 2`, which is impossible, so B is never a candidate.

**Across Edits, exact up to one breakpoint and interval bounds beyond (item 7; the default since v33).**

- **Chains with at most one breakpoint compose exactly.** A chain's map from a reader's position to its source is piecewise affine in the pending lengths and controls. `concat`, `push`, `unshift` and `reverse` add offsets counted from the front or the end; these compose exactly and add no breakpoint. A clamp adds one: a min or max of an index, count or length against a pending length, wherever it can bind over the controls' possible values. Negative indexes clamped to 0 (in `slice`, `splice`, `toSpliced`, `fill` and `copyWithin`), indexes and ends clamped to the length (`splice(5, 0, X)` or `slice(0, 2)` over a pending length), and `pop` or `shift` of a possibly empty Array all clamp. `at` and `with` do not: a negative index there is a rear coordinate, and an index past either end is a range test that gives `undefined` or fails the call, not another source. A chain from a reader to its undecided ancestor composes exactly while its map has at most one breakpoint, so `[].concat(p, [E]).toReversed().at(0)` and `concat → toReversed → at(-1)` still answer at once.
- **Two or more breakpoints use interval bounds.** Each position's source is an interval derived from the bounds of the controls and lengths, and ErrorBound's every-candidate check proves `hasError` over it (§5.6, Point candidates). A read through such a chain waits for the length. In `slice(-3).slice(0,2).slice(-1)`, input lengths 1, 2, 3 and 4 select original indexes 0, 1, 1 and 2, which no map with one breakpoint represents (Codex), so that read waits.
- **The switch must not depend on grouping.** An interval taken from an already composed exact map can be tighter than one composed from each Edit's own interval, so L1, composing edit by edit, and L2, composing cached groups, could switch at different points and disagree. A composed map therefore carries both forms: the exact map while it has at most one breakpoint, and an interval form composed from each Edit's own interval (for example offset intervals that add, with reversal negating them), which takes over at the second breakpoint. The pair composes associatively, so every grouping switches at the same point and gives the same answer. Phase 2 chooses the representation and gives its work argument (§10.8).
- **Why this costs little.** In Sequential and Complete a failure layout keeps a cell's value only when every value of the failed control gives it the same source (window doc §1, D16). A position whose source depends on the pending length is therefore never a known cell after failure, and a value read there waits in any design. Exactness could add only `hasError`-true proofs, which the every-candidate check covers, and positions whose source is the same in every outcome but beyond what interval bounds show. Unordered's fallbacks keep positions known after failure, so it would gain more. Phase 0 lists every catalogue case where interval bounds answer later than exactness (§10.5.7).
- **No breakpoint lists, composition barrier or grouping rule.** A composed map keeps a fixed size and composes associatively, so two settlement orders that reach the same state answer alike by construction (principle 6), and any grouping, cached or not, gives the same answer. v32's one-variable breakpoint lists, its composition barrier, its state-determined grouping rule and experiment E9 are dropped (§12).

### 5.5 Questions and evaluation

**Question kinds.** There are five, and the design starts with four (Gemini): `Point` begins as a one-slot `Range` with a fast path, and experiment E1 restores it only if a point workload loses its bound (§5.14). `Range` was called `Window` before v28; it is renamed so that it is not confused with item 5's uncertainty window.

- `Shape`: `Length` and `InRange`
- `Point(i, front|rear)`
- `Range(a, b, front|rear)`: reports the range's decided spans as they become decided, in any order. A span is compressed: a `Repeat` run, such as a run of holes or a repeated placement, or a rope range, never one leaf per slot, so a sparse Array of length 2^32 − 1 or a value repeated 1e9 times stays cheap. A client that needs order reads the spans through an ordered view that stops at the first undecided position and can stop early (Gemini).
- `Members`: guaranteed and possible occurrences, with multiplicity and rank bounds
- `ErrorBound(cap)` (§5.6)

Everything else is a client fold or a derived set, not a question kind:

- **Publication** writes each decided span of `Range(0, length)` on each output node as soon as it is decided, independently of its siblings. In `[pending, child]`, `child` publishes its parent key at index 1 while index 0 is pending (spec §11; public tests such as "retains a fixed concat child while an earlier part is pending" in test/array-structural-work.test.js).
- **Exact Error collection** (`getErrors`) finishes when the guaranteed causes equal the possible ones. It reads them from `Members` (the guaranteed obstructing occurrences with known causes) and `ErrorBound`, so it can finish before any position is decided. Otherwise it waits for the selections that decide its causes. On Unordered `a = [E]`, `a!.splice(p, 0, 7)` leaves both positions pending, yet `getErrors(a)` returns `E` synchronously at issuance, while the splice's direct result still owes a possible start failure (Codex; reproduced on `12d6ef4`). Causes are counted, not positions: a guaranteed obstructing position whose occupant is a container still owes ordinary graph Error collection over its children. On `[{x: E1, y: p}]`, `hasError` is true at issuance, but `getErrors` waits for p and then returns E1 and E2, or E1 alone (Gemini; reproduced in all three modes). Equal lower and upper position counts alone never finish it.
- **Search, text and the cursor** are clients over `Range`, `Members` and `ErrorBound`. They own their completion rules (below) and observer functions (§5.3).
- **Retention** is the union of the may-sets of live questions and unfinished publications (§5.8).

v9 drops the experiment that would have replaced `ErrorBound` and the counting half of `Members` with one `Count` question: after the v7 and v8 corrections it kept `Members` and added a validity channel, so it removed no concept (Gemini), and observer-specific answers stay with their clients (below; Codex).

`evaluate(question)` returns either an answer or its blockers: the controls and placements whose settlement could change the answer.

- A parked question re-evaluates when a blocker changes. It may resume from its parked frontier.
- Sharing covers structural facts and wakeups: selected placements, rank bounds and threshold questions. Answers that depend on the observer are not cached across observers, because node, kind and coordinate do not identify them. In all three modes `[Symbol()]` is healthy for `hasError` but fails `join`, while `[{x: E}]` has an Error yet joins to `"[object Object]"` (Codex; reproduced). The kernel's graph query keeps causal deduplication, and each search keeps its captured needle. There is no general predicate cache with operation-specific keys and lifetimes.
- Threshold questions share the power-of-two `WidthQuestions` runs. One threshold subscription can stand for many individual dependencies (Codex).
- A width change wakes only the questions whose answer can change.
- A reader that drops its use keeps every dependency that another reader, or a newly selected child, still owns.
- **Invariant:** a parked answer equals a fresh evaluation. Shadow mode checks this (§6).

Completion rules stay with each consumer (Codex):

| Consumer | Owes |
| --- | --- |
| Ordered traversal | the first obstruction |
| Unordered traversal | exactly-once delivery, bounded credit and terminal reporting |
| `indexOf`, `lastIndexOf` | the winning index and the first obstruction in their direction |
| `includes` | finishes on any proven hit. A miss needs zero possible matches and no possible obstruction in its range. In the streaming modes, after `["A","B","C","D"].splice!(2, heldCount, "X")`, `includes("X")` is true at issuance, while `includes("Z")` waits and returns the count's Error if it rejects (Codex; reproduced). |
| `join` | needs its separator only at length 2 or more |
| `getErrors` | every cause that can be present; it finishes when the guaranteed and possible causes agree |
| A mutator's direct result | the failures of its required controls: those that can affect the result or a prescribed effect (AGENTS.md, Errors, irrelevant arguments), independently of the receiver's status. On `[1]`, `a!.splice(p, 0)` returns `[]` at issuance whether p is held or already failed; `a!.splice(p, 0, 9)` owes p's failure (Codex; reproduced in all three modes). |

Phase 2 checks each client's choice of primitives against the incumbent's recorded early answers (phase 0), not only against L0. The later answers that item 5 accepts are exempt; the window doc lists them in its §3.4 (probe34). The `getErrors` case above shows why: a fold that looked complete on paper missed an answer the incumbent already gives.

### 5.6 When an Error is certain: one counting rule

**Definition.** Consider the number of positions in the question's range whose occupant obstructs this observer, capped at c. An outcome in which the root or an ancestor fails counts as c for every observer that failure blocks. Across all still-possible outcomes this number has a least and a greatest value. `ErrorBound(question, cap c)` returns a sound interval `[lo, hi]` containing both:

- **L0** computes the exact extrema.
- **The evaluator** (L1 and L2 alike) may be conservative, using the rules below.
- **Every contractually required early answer** is pinned by a test, so conservatism cannot silently drop one (Codex).

Conservatism is real. Summing separate minima over pieces that share a cut can lose a proof: in `[E].toSpliced(i, 0, 0)` the prefix and the suffix can each hold no Error, yet together they always hold one. The exact-within-one-Edit and erasure rules recover that case; they do not recover every case across Edits.

- `hasError` is **true** when `lo ≥ 1`.
- `hasError` is **false** when `hi = 0`. `hi` counts every position that can enter the range in some outcome, even when no particular position is certain to enter it (Gemini). Because root failure counts as c, an empty range still waits while its receiver can fail. Under item 5 a control's rejection never fails a receiver or a copy as a whole (§5.2), so it no longer holds an empty range there. A value that makes the call invalid still does, as today (probe37): an out-of-range `with` index fails its copy, and an invalid `length` value or key fails the receiver, so an empty range waits while such a control is pending. A mutator's direct result still waits for the required controls whose failure fails it (§5.5).
- The exact cause comes from exact collection (`getErrors`, §5.5). It uses guaranteed membership when the causes are known, and otherwise waits for the selection that decides them.

**Rules.** Each rule is sound, and L0 checks it. The design fixes which rules the evaluator uses.

| Rule | Computes | Covers |
| --- | --- | --- |
| Leaf counts | Obstructing positions from rope role summaries, through the observer function. A pending payload contributes [0, 1]. A pending selection contributes the minimum and maximum over its candidates. | a certain survivor |
| Sum | `lo = lo₁ + lo₂` and `hi = hi₁ + hi₂`, capped, over concatenated pieces. Sound even when pieces share a control, because the minimum of a sum is at least the sum of the minimums, but conservative there. | concat, fixed pieces |
| Erasure bound | For an Edit that removes or overwrites at most k old positions and inserts I, on a whole-result question: `lo ≥ max(0, lo_pred(cap c + k) − k) + lo_I` and `hi ≤ hi_pred + hi_I`. The predecessor is asked with cap c + k (Gemini). On a restricted range, `lo` uses only predecessor positions mapped into the range in every outcome, and `hi` uses every position mapped into it in some outcome. | the spec §5 `with` rule; carries over to `toSpliced`, `splice`, `fill`, `pop`, `shift` |
| Exact within one Edit | Each piece's count is piecewise linear in a control. Its breakpoints, the control values where a count changes slope (not §5.4's breakpoints, which are clamps in a composed map), occur only where a boundary crosses a span edge of the predecessor rope, so evaluate the minimum and maximum at the breakpoints. Repeated spans count in bulk. Above a fixed number of breakpoints per question (a design parameter, e.g. 64), fall back to the other rules. | the spec §6 `copyWithin` cases |
| Failure alternatives | The outcome set includes each mode's fallback layout (§5.2). `lo` is the minimum and `hi` the maximum over success and the fallbacks. | a failed control versus success; a failed start in any mode |
| Point candidates | The possible sources of one position form at most one range per piece. The answer is true if every candidate range is entirely obstructing. | a position-wise disjunction |

**A window outcome.** Every front position at or past f and every back position beyond b reads the window's compound Error, with the Errors of the known cells that may sit there (D2), so in a window outcome each such position obstructs every observer, and a range that contains the whole window counts c. No Edit erases a window except the ways out of the window doc's §5 (D5, D14), so the erasure bound takes nothing from it, and Failure alternatives count the window outcome with it.

**Count positions, not causes.** The same child at two positions counts twice. Several causes inside one removable child count once (spec §5). Never cache a deep "has Error" bit on physical storage: overlays, captured versions and observer roles differ (Codex).

**Design-killer cases.** The design must answer each on paper before any code. L1 and the spike must reproduce every one that uses their methods. The answers follow §10.5 item 5: Complete uses the Sequential rules (D8), a missing contribution leaves a window (D11), and flagged holes come only from kernel path failures (D1, probe29). Prompt 1 confirms every answer with L0.

| Program, while its control is held | Required answer now | Why |
| --- | --- | --- |
| Complete `a = [].concat(p, [E])`; `hasError(a.toReversed().at(0))` | true at once; `getErrors` waits for p | On success, position 0 maps to E by cancelling the unknown prefix length. A failed p leaves `[window │ E]`, and `toReversed` puts E first (D11). A p of 2^32 − 1 elements pushes E past the native limit, where position 0 holds the tail Error, which also holds the capacity Error (D12; probe38). |
| Complete `a = [7].slice(0, p).concat([E])`; `hasError(a.at(-1))` | true; the incumbent waits in Complete mode, while both streaming modes already answer | Success puts E last; a failed p makes the slice a window, and E stays last. |
| Complete `[].concat(p, [7]).slice(0, 0)`, `hasError` | false at once; the incumbent waits | An empty range in every outcome: a failed p leaves `[window │ 7]`, whose `slice(0, 0)` is also `[]` (D8, D11). The incumbent's wait was correct while a failed part failed the root (Codex). |
| `[A, B].with(p, "z").slice(0, 0)`, and `a.length = p` followed by `a.slice(0, 0)`, `hasError`, in each mode | waits for p, as today | A p of 5, or of −1, fails the copy or the receiver as a whole, and an empty range of a failed Array still fails. Only a rejected p makes Error cells or a window (§5.2; probe37). |
| `[E].toSpliced(i, 0, 0)`, whole result | true | E survives at a position that depends on i. Separate minima of prefix and suffix are both 0; the erasure bound with k = 0 gives 1. |
| `[child, child].with(i, 0)`, whole-result query | true; each point query waits | Erasure bound 2 − 1 = 1. An invalid i fails the result, and a rejected i makes Error cells. |
| Ready Complete `[E, F].with(i, 0)`, whole result and each point | whole result true; both points wait | The same bound. The incumbent already answers this; keep it (Codex). |
| `[0, 0].with(i, E)` | true | A valid i stores E; an invalid i fails the result. |
| `[child, 0].with(i, 0)`, two causes inside child | waits | 1 − 1 = 0 |
| `[E1, E2].toSpliced(i, 1, 0)`, whole-result query | true; today it waits (Codex) | Erasure bound with k = 1, required since §10.5 item 2. |
| `[A,E,F,Z].copyWithin(1, 0, p)`, whole result and `at(2)` | true | Exact counts over p are 2, 1, 1, 2. The candidates for index 2 are {E, F}. |
| `[A,E,Z].copyWithin(1, 0, p)` | waits | The counts are 1, 0. |
| N repeated `[E,F]` marker slots followed by B; `copyWithin(0, p, N)` | true, in work proportional to spans | The counts (N − p) + p are constant over one span pair. |
| The last slot of a Complete concat with a held prefix of bounded length, such as a `slice` of a known Array, is a flagged hole; take it as a one-slot slice; `reverse()`, then `flat(0)` | false; the incumbent waits | `flat` drops the flagged hole. A failed prefix leaves the same last slot behind its window (D11), so the slice is the same. Behind a host Promise the answer waits, because a prefix of nearly 2^32 elements would push the slot past the native limit (§5.2). |
| The same with `toReversed()` instead of `reverse()` | true; the incumbent waits (Codex) | The dense copy keeps the flag. A failed prefix leaves the same slot (D11). |
| `[7, 8].splice!(pendingStart, 0, 9)`, in each mode | Complete and Sequential: length 3, status waits; on a rejected start every cell is an Error cell. Unordered: length 3, status false; on a rejected start the receiver is `[7, 8, 9]`. In every mode the direct result waits for the start and reports its failure, and an older capture is still `[7, 8]`. | A known-good control: the incumbent passes all 27 mode/delivery schedules, where Complete's length still waits. A failed start with no deletion keeps the count (item 5, D8). In Unordered mode every outcome is healthy below capacity, and failure only chooses the fallback position. |
| Sequential or Complete `a = [1,2,3]; a.splice!(1, P)` with P rejected, then `a.push!(Q)` with Q held; `hasError(a)`, and in Complete a loop over `a` | `hasError` true and the loop fails without a body, both at once; `getErrors(a)` waits for Q | `[1 │ window │ Q]`: no pending operation can remove the window (item 5, D14). With `a.length = N` and N held instead, both wait for N: N ≤ 1 removes the window, and a larger N turns it into Error cells, over which the loop runs with Error items (D13). |
| Sequential or Complete `a = [1,2,3]; a.splice!(1, P); a[4] = "v"`, then `a[4]` | "v" at once | Every outcome stores v at index 4: on success by native semantics, and on a rejected P by the split (item 5, D15). The incumbent also answers at once. |
| Sequential or Complete `a = [1,2,3].concat(P); a.fill!(0, 0, -2)`, then `a.with(2, "z")[0]` | 0 at once; the incumbent answers at once in Sequential and waits in Complete (probe32) | A rejected P leaves `[1,2,3 │ window]`. The `fill` makes cells 1 and 2 Error cells, because they exist in every outcome (item 5, D16), and `with(2, "z")` is valid in every outcome. Under v30's rules the read would have waited for P and then failed. |
| Sequential or Complete, with P a held part of bounded length such as `[7, 8].slice(0, k)`: `a = [1].concat(P, [9]); a.splice!(-3, 1)`, then `a.at(-1)`; and `a = [].concat(P, [9]); a.splice!(1, 0)`, then `a.at(-1)` | 9 at once; the incumbent answers at once in Sequential and waits in Complete (probe38b). With a host Promise P every mode waits for P, as the incumbent does (probe32) | A rejected P leaves 9 last. The back start may clamp to 0, but 9 lies behind the deletion in every outcome, and the second call writes nothing (item 5, D16). A host Promise of nearly 2^32 elements would push 9 past the native limit (§5.2; probe38). |
| Sequential or Complete nonempty `splice!(failedStart, pendingCount, X)` | true; the causes wait | A failed start leaves a window, and every cell loses its indexes (item 5, D16); the count can still add its cause. |
| Native length limit 2, an open append of zero or one item after `[E, 0]` | `at(0)` and `hasError` true; the full report waits | spec §2, native diagnostic list capacity |
| `slice(-3).slice(0,2).slice(-1)` with length pending in 1–4 | Sound. A read waits for the length; `hasError` is true at once when every candidate obstructs. | The chain has more than one breakpoint over a pending length, so it uses interval bounds (§5.4, item 7). The source indexes 0, 1, 1, 2 are not a map with one breakpoint. |
| `a.slice(-16,16).slice(-6,6).slice(-2,2).slice(0,1)` with the length of a pending over 0–40 | Sound, with a composed map of fixed size | Its non-monotone length needed 11 breakpoints, then 15, under v32's breakpoint lists (Codex). Interval bounds do not grow with the chain (§5.4). |
| Repeated `s = s.concat(s)` | Answers within the work bounds | Shared subgraphs |
| `const c = [X]; c.push(c)`, then `[A, c, B].flat(Infinity)` | Sequential and Complete: `[A, X │ window │ B]`. Unordered: `[A, X, marker, B]` | A logical cycle on the active ancestry fails that recursive edge, a contribution of unknown count (spec §8; item 5, D11) |
| `const a = []; a[0] = a`, then `a.flat(1e300)`; a branching cycle at the same depth | One retained cyclic value. The branching case passes the native limit and ends in the tail without enumerating output or mutating layout nodes. | Finite depth counts physical cycles; repeated Number subtraction fails beyond 2^53 (spec §8) |
| `A = [A, B]` and `B = [B, 1]`, cyclic and imported, then `A.flat(d)` at d = 53, 92,680, 92,681, 1e5, 1e6 and 1e300, in each mode; the same with `B = [B, P]` for a poisoned P | Length 1,486 at depth 53 and 4,294,930,222 at 92,680. From depth 92,681 the length exceeds the native limit. Every mode keeps the cells below the limit, and the rest is the tail, a window whose count is not kept (item 3, revised on 8 December; item 5, D12): `length` reads the `flat` call's capacity Error, where the incumbent's streaming modes report the exact count (5,000,150,002 at depth 100,000). Complete follows the streaming rule (item 5, D8), where the incumbent fails with `InvalidArrayLength`. Every position past the native limit reads one shared Error: the `flat` call's capacity Error, together with P when `B = [B, P]`, since P has positions past the limit (§10.5.3; item 5, D12; today, with `B = [B, P]` at depth 100,000, `at(-1)` is P and `at(-100001)` is `InvalidArrayLength`). Work must not grow in proportion to depth, so `flat(1e300)` finishes. | Two chained self-loops grow quadratically and pass the native limit at depth 92,681; the incumbent keeps the count exact up to its semantic limit, near depth 1.34e8 (Codex). The incumbent clips each `join` at the semantic limit (array-layout.js:75), but `substitute` builds both child results before that clipped join (array-flat.js:576–578), and its words hold a piece per level, so its work keeps growing with depth. `flat(1e6)` takes 7.1 s and 1.2 GB synchronously at issuance, and `flat(1e300)` crashes the process out of memory in Complete and Unordered. That crash is a fatal under the freeze policy (§10.2). With the tail a window whose count is not kept, only the cells below the limit, whether the count passes it, and the Errors past the limit are needed: the expander can stop building pieces once the prefix reaches the native limit and take the Errors the cycle graph reaches, without counting the rest. It may add the Errors of settled values that also occur in the prefix, which affects only attribution (item 5, D10), but no value that is still pending: a pending member makes every tail read wait for it, so a prefix value that never settles would make tail reads wait forever (Codex). The algorithm is the implementer's choice (§10.8). The catalogue runner runs the large depths in a child process (prompt 0); oracle checks use small depths. |

### 5.7 Work: L2 indexes and collapse

L2 uses the proven structures behind the question interface (Gemini). Each one is either extracted, with only its wiring rewritten, or rewritten with the original as its reference; §5.15 decides which. Either way the original's measured workload is the bar: an original is deleted only after its replacement matches it.

| Structure | Source today | Role in L2 | §5.15 decision |
| --- | --- | --- | --- |
| Width index: binary-counter block tree, `CutBounds`, `ConcatWidths`, power-of-two `WidthQuestions` runs with compaction, threshold slack splitting | array-width.js, with the `4f2bdd6` length merge | the shape channel and shared threshold questions. Its blocks are shared between versions (§5.15). In Sequential and Complete the upper bound serves only Capacity while a window is possible (§5.2), so upper-bound threshold questions serve only Unordered and Capacity there; a Sequential or Complete answer that a position does not exist wakes when the control settles. | extract the arithmetic; rewrite the watchers and readers as engine wakeups |
| Insertion ranks and thresholds | array-insertion-ranks.js | rank bounds for Unordered insertions, which bounded searches and bounded cursor admission use; guaranteed membership needs none (§10.5.4). Phase 0 checks whether anything else needs them (§5.14). | extract the rank tree, if E6 keeps it |
| Rope: `LayoutBuilder`, run-length spans, `placementCounts`, `compactLayout`, `individualFixedSlots`, `FixedDelivery` | array-layout.js | the `Rope` node and leaf summaries. An orientation flag replaces mirror caches. | rewrite as a pure rope |
| Copy geometry: `copiedIndexes`, `selfCopyRange`, `hasCopyFailure`, `copySkipEnd`, `lengthSamples` | array-interval.js | Kept only if the general Edit evaluator misses a measured bound | rewrite inside the Edit evaluator |
| Sort preparation and stable sort | array-methods.js | the `Sort` node | extract |
| Finite-depth cycle expander | array-flat.js | A pure module with no rope or engine imports: `(cycle graph, depth) → symbolic word` (Gemini) | extract, with main's freeze fix for its growing work on polynomial-growth cycles (§5.6); after Gate A, E10 decides whether a closed form replaces it |

**Collapse and composition.**

- Decided nodes collapse into Ropes.
- Edits decided relative to one undecided ancestor compose by §5.4's associative maps. L2 caches compositions; every grouping gives the same answer, so none depends on settlement order.
- Identical questions are shared.
- All history traversal uses explicit worklists.
- Every question reports engine counters.

**Measured performance controls that must survive.** Rerun each on its original workload.

- **Dense 100,000-element copies.** `splice!(1,1)`, `with(0,9)` and `toReversed()` copy descriptors directly: median 78–94 ms, against 1.7–2.0 s when a layout node was built per value (simplifications.md).
- **Representation specializations.** A single-route trial without the borrowed prefix, the captured exact length and the sparse-enumeration thresholds lost 13 progress checks and 9 work/lifetime checks (simplifications.md:26; that trial was Claude's). The new design must pass those 22 checks; it may do so with these specializations or another mechanism.
- **Shared splice cut.** It reduced width work by 96.4% on the 480-edit shrinking history. Unconditional span sharing with managed children nearly doubled parent additions on its 160-step workload (docs/array-structural-rewrite.md, cited by Codex).
- **Repeated values.** Repeating a managed value 1e9 times registers neither 1e9 backing entries nor 1e9 parent edges.
- **Other limits.** `sliceOutput` compaction beyond 64 overrides; the guards against `a = a.concat(a)` blow-up (Gemini).

### 5.8 Retention

A source is held only while a live question or an unfinished publication can still select it. That set of selectable sources is its may-set. Track may-sets per channel (Codex):

- **Validity.** A receiver whose path or scope can still fail keeps that decision live after its contents are released. Under item 5 no control's rejection fails a receiver or a copy as a whole, so a pending part or count holds their content and shape, not their validity. A pending `with` index, `length` value or key also holds validity, because an invalid value fails the copy or the receiver (§5.6; probe37). A mutator's direct result keeps the validity of the required controls whose failure fails it (§5.2, §5.5).
- **Shape.** A shape-only reader keeps a payload only while classification can still change its answer. For example, `[p].flat(1)` keeps p while p can still turn out to be a scalar or an empty Array (spec §11).
- **Content.** Released as soon as no live question can select it. After a failure, healthy settled cells that join a window are released at once: the window keeps only the values its compound Error still needs, pending ones and ones that are or contain an Error (window doc §3.3), with the Array as their retention parent.

Narrowing a may-set releases the rest. Switching a selection retains the new choice before releasing the old one (Gemini). Retention is not a question kind; it is the union of these may-sets.

**Kernel ownership stays separate (Codex).** May-sets describe what the engine still needs; they are not an ownership index. Selections use the kernel's two existing kinds of retention as their may-sets change, and the holder decides which (Codex):

- An independent reader, such as a point reader, a search or a cursor, takes a read lease: `retainPlacement` without a parent (property-versions.js:301).
- A dependency held by a graph node, such as a part an output still selects or a payload awaiting publication, records that node as its retention parent: `retainPlacement` with a parent, as array-sequence-layout.js:79 does today. Retirement treats any read lease or pin as live but walks retention parents (ownership.js:45–46), so a cycle reached only through retention parents retires once nothing outside holds it. Recording such a dependency as a read lease would keep the cycle alive.

The kernel keeps deciding copy-on-write from imported data, read leases, retention parents and incoming placements (`requiresCopyOnWrite`, meta.js:136). So an imported value, or a child shared by two owners, stays protected after its last reader closes. The engine keeps no second ownership index and never rescans the union of may-sets. Witnesses: two readers with one closing early, a sibling mutation, re-entry of a retired snapshot, and a cycle between a pending output and a source it selects, collected once every outside holder is released.

### 5.9 Kernel adapter

- **Dispatch** builds nodes at issuance, including over a pending receiver that is a known engine result. The exact kernel result Promise maps to its node through the registry that already exists: `execution._pendingErrorEvidence` (error-evidence.js:146), with its existing forwarding across argument handoff (invocation.js:31–33) and its existing clearing. No second registry is added. This replaces the Array-specific pre-receiver evidence. An arbitrary new host Promise carries no node (Codex). array-invocation.js is rewritten as the adapter's entry (§5.15; Gemini). It keeps the interface invocation.js calls: receiver-first selection, argument-preparation order and the lease flags. Its method-name checks (array-invocation.js:40), join evidence, missing-output markers and separator gating move into the lowering table.
- **Error evidence has one form (Gemini).** An evidence value has a single `ask(question)` method, so kernel modules need no engine import and no consumer branches on the form. `certainPoison` becomes a constant evidence value whose answer is always certain.
  - Non-Array producers keep producing `certainPoison`: path-operation.js:372, property-versions.js:89 and `requiredFailureEvidence`.
  - An engine node is set as evidence once, at issuance. The listener latch (`supplyErrorEvidence`, `followErrorEvidence`, with its queued certainty order) remains only for evidence that arrives later: the non-Array producers and handoffs.
  - Everything Array-shaped is deleted: the `range`, `window`, `flat`, `text` and `root` facets and their wrappers in error-evidence.js; `arrayIndexEvidence` in property-versions.js; `inspectArrayRange` in observations.js; join evidence in language-conversion.js; and enter.js's push-only prefix evidence, which becomes an `Open` node.
  - The per-method output routing and mode rule in invocation.js:60–68 move into lowering, where each output of an Edit has its own node.
  - Keep: exact outward-Promise identity per execution; root-only proofs through narrowed paths; a scope-owned failure invalidating reads of the enclosing value, which becomes the validity of the node at that placement; listener release when the owner closes.
- **Host controls.** The adapter performs every host action the evaluator reports as a blocker: comparator runs, conversions, getters, Proxy traps and lazy reads of imported storage. It performs each at its ordered turn, within the current transition when the action is synchronous, and delivers the outcome as a control. Synchronous host blockers use a trampoline inside that transition: evaluate, perform the reported synchronous action, deliver its outcome, evaluate again. The loop stops when the evaluator returns an answer or only asynchronous blockers remain, so a ready comparator `sort` or a read of Proxy-backed storage still answers at issuance (Gemini). Host code cannot re-enter the execution (AGENTS.md, Host Calls and Callbacks), so the loop needs no re-entry guard. Each round resumes the question from its parked frontier (§5.5) rather than evaluating afresh, so N synchronous blockers, such as a ready `Range` over N slots of Proxy-backed managed storage, cost linear work, not N fresh evaluations. Only reported blockers trigger host actions, one ordered turn at a time. An early answer, such as an `includes` hit, therefore stops further inspection, and import and copies still perform only the inspections their data access requires (data-limitations.md, Proxies in managed storage). L1 and L2 see the same outcomes, so nothing is recorded or replayed. Experiment E8 tests whether this generic loop can go: the operation that owes each host action performs it through its existing synchronous transition and gives the selector the outcome, and a lazy storage read happens only when a consumer reaches that placement (§5.14; Codex).
- **Publication** asks `Range(0, length)` on each output node. That is two ranges for a two-output mutator. It writes the decided part into ArrayView, backing and placement versions, with gates on the placements the decided layout already names whose content is still undecided. Publication gives a position the layout cannot name yet no gate and no storage: reads there reach the engine through ArrayView's shape handle. A kernel transition that reaches such a front index still gates that placement alone, as today's possible out-of-range creation does (placement-structure.js:45; array-view.md, "Length state and backing ownership"): an entry or write that may create the index, or a path that copies its element on write, such as `a[7].x = 1` behind a pending length write. Later work on `a[7]` then orders behind it, and no pending layout gates the whole Array (AGENTS.md, Transition Gates). Prompt 2 item 14 specifies how these gates meet the engine. A window is decided, so it is published as ArrayView's window state (below), never as a gate. The validity channel carries the kernel's root, ancestor and scope failures in every mode (§5.2); Complete has no gate of its own (§10.5 item 5, D8). Each Edit has one source mapping, which point reads, Error evidence, publication and the ready executor all consume (Codex). Witnesses, reproduced in all three modes:
  - `push!` publishes a length projection, `pop!` a point and a length, and `splice!` a second Array. `[p].pop!()` publishes length 0 at issuance while its direct result is pending.
  - Equal values never merge predecessor positions. After `a.fill!("b")` on two slots, `a.copyWithin!(1, 0, heldEnd)` leaves `a[1]` pending, and a rejected end obstructs it.
- **Settled windows (item 5).** ArrayView gains a window state. The f + b known cells, Error cells included, use the storage of today's determined results, sparse native storage or a shared layout of ordered spans (array-view.md), in one order, with the window a zero-width position between the prefix and the suffix that holds its compound Error by reference (D10). Runs of Error cells stay compressed like repeated values (§5.7): `a[1e9] = v` past a window makes about 10⁹ Error cells (D15), which must store one Error, not 10⁹ entries. A front read at or past f returns the compound Error; a read from the end maps to its storage position. A write that moves the boundary keeps the count, so it replaces suffix cells in place (D15); an edit that changes the prefix's count costs what a native `splice` costs. A settled window needs no width index: f + b is exact, and the window's width is not pending but unknowable.
  - **Ownership.** Suffix cells keep their storage keys, so ownership by occurrence `(backing, index)`, copy-on-write and retirement stay as they are. A suffix cell has no front index, so its parent key counts from the end. Its key is projected from the cell's storage position through the view's bounds, as ArrayView already projects a front key as `index − start` (array-view.js:37–65), so no key is stored and `push`, `pop` and `reverse` re-key no suffix cell (Gemini). With R in `a`'s suffix and `b = [R]`, `b[0].x = 1` must copy R first, or `a` would change.
  - **Error summaries.** The compound Error lies in no placement, so it counts as one Error contribution of its Array in the refcount Error summary, and as one Promise contribution while it still waits for absorbed pending values (D2). A deep `hasError`, `getErrors` or export through a record holding the Array then finds it.
  - **Sharing.** A lookup shares the view. `push` extends the suffix at the physical end under today's reuse rule, and the version before the push is the same view with b − 1; `unshift` joins at the front, as today. A second owner appending to the same backing copies it once, as today's ArrayView does when its logical end is not the physical end. D4's copy-on-write for an Unordered writer is an ordinary copy of the prefix plus one Error cell.
  - **Witness**, in Sequential and Complete: share a windowed Array through a lookup and push on each side. Both versions are right, the first push copies no element, and an older capture still reads its own suffix.
  - AGENTS.md's Language Graph (Array structure), Parent relationships and Refcount Indexing sections gain these rules (window doc §9).
- **Retention** follows may-sets: independent readers take read leases, and dependencies a node holds name it as their retention parent, while copy-on-write stays a kernel decision (§5.8). Operation owners close their questions.
- **The ready executor.** When every control is ready, the adapter hands the decided spans of each output's `Range` to the existing fast descriptor copier. The ready path consumes the same mapping and makes no selection decision of its own (Codex). The copier keeps its descriptor reads and private output construction; its method-name checks and its own reversal, destination and cut arithmetic move to lowering (§5.15). The 100,000-element copy benchmark (§5.7) must hold on this path. The adapter makes the choice after lowering; lowering itself never reads a control's state (§5.1). Rope and physical execution are tested for equivalence on every method.
- **Synchronous delivery.** A ready answer returns at issuance, with no result Promise and no microtask delay. Only work that actually waits returns pending (AGENTS.md, Boundary Completion).
- **Locating integration failures** needs no switch. The layers already separate the causes:
  - an L2 answer that differs from L1 points to the incremental layer;
  - an L1 answer, or a catalogue answer, that differs from L0 points to the semantics;
  - correct engine answers with a wrong public result point to the adapter. At a held checkpoint the fault is partial publication; after settlement it is whole publication.
  - The ready executor has its own equivalence test.

### 5.10 Clients

The cursor (iterate.js), searches, join and toString, export, getErrors and hasError ask `Shape`, `Point`, `Range`, `Members` and `ErrorBound` questions. They own only their completion rules and observer functions (§5.5).

### 5.11 Guardrails

Check these in CI so the engine cannot drift back (Gemini):

1. No circular imports among the Array modules, and imports point one way (Gemini):

   | Layer | May import |
   | --- | --- |
   | Pure structures: the rope, width and length arithmetic (which defines the capacity limit), insertion ranks, the flat cycle module | each other, acyclically; no storage or kernel module |
   | Storage: ArrayView, backing, remap, ancestry | pure structures, and the kernel storage modules they use today: meta, parent-placements, property-versions, placement-structure, language-properties, language-values, captured-identity, internal-step and error (Codex). Never the engine, lowering or adapter. |
   | Engine: the evaluator in both modes | pure structures; it reads leaf facts (§5.3) through the provider interface (§5.1) |
   | Lowering table, including the Flat and Sort lowering | engine |
   | Kernel adapter and ready executor | lowering, engine, storage, kernel modules |
   | Clients: cursor, searches, text, queries, export hooks | the adapter's question API |

   ArrayView keeps maintaining ownership through those kernel modules. It holds an opaque shape handle supplied by the adapter and does not import the engine; the rope does not import ArrayView (Gemini). The pure layer is what makes L1, shadow mode and the E7 measurements possible without a live execution.

2. In shadow mode, engine and rope nodes are frozen after construction, so adding an ad-hoc field or changing an existing one fails immediately. Sealing alone would allow the second, and L1 relies on issued nodes never changing (§5.1).
3. Method names appear only in the lowering table.
4. No module outside the engine reaches node internals. The engine exports the question API only.
5. Every question kind reports its counters.
6. The design document fills every cell of the node kind × question kind matrix: 6 × 4 = 24 cells with Concat and Point merged by default (Gemini), down from 35 in v8 and 88 in v4. A merge that experiment E1 or E3 reverses adds its row or column back. Each cell gets one transfer or fold rule, or a stated reason it is impossible. This is Gemini's node × capability matrix re-indexed to these kinds.
7. The evaluator imports no kernel module that can run host code.
8. Lowering receives controls as opaque references with no state accessor, so it cannot read readiness (§5.1).

### 5.12 Modules and budgets

| Modules today | Lines | Fate |
| --- | ---: | --- |
| array-sequence, array-sequence-layout, array-region, array-occurrences, array-append, array-splice, array-layout-methods, array-failure-observer; the Array projections in error-evidence | 5,322 plus the projections | Delete. The adapter's publication is rewritten, with region's publication bridge as its reference (§5.15). |
| Array-shaped evidence in kernel modules: the facets and wrappers in error-evidence.js, invocation.js:60–68, `arrayIndexEvidence` in property-versions.js, `inspectArrayRange` in observations.js, join evidence in language-conversion.js, prefix evidence in enter.js | most of error-evidence.js's 150, plus those sites | Delete. Evidence takes one form with `ask`; `certainPoison` is a constant value of that form (§5.9). |
| array-width, array-length, array-insertion-ranks | 1,385 | Extract the bound arithmetic and the rank tree; rewrite their watchers and readers as engine wakeups. Length merges into width, with `4f2bdd6` as the reference rather than the baseline (§10.3). Ranks only if E6 keeps them. |
| array-interval | 1,284 | Delete. The Edit evaluator reproduces copy geometry with array-interval as its reference; keep the original only if a measured bound is missed (§5.7). |
| array-methods, array-search, iterate, array-flat, array-flat-stream | 3,605 | Rewrite as the lowering table and clients, each with its original as reference. Extract sort preparation and the finite-flat cycle algorithm. |
| array-layout | 809 | Rewrite as a pure rope, with array-layout as its reference (§5.15). |
| array-view, array-ancestry | 826 | Keep. ArrayView holds an opaque shape handle instead of `LengthState`, and gains the window state of §5.9. |
| Kernel modules the window touches: parent-placements.js (suffix keys counted from the end, projected from storage positions) and refcounts.js (a window's compound Error as one Error and Promise contribution of its Array) | small additions | Adapt in phase 6, with a test for each (§5.9; window doc §9). The refcount test retires a windowed Array whose compound Error still waits for a pending member, re-enters it and settles the member: the counters are rebuilt from the window state, and nothing is subscribed again (AGENTS.md, Work Bounds). |
| array-remap | 296 | Split (Gemini). Keep the physical helpers the ready executor uses, fed by Range spans: `sliceOutput`, `appendView`, `captureRangeBaseline`, `createArrayFromRemap`, `copyPhysicalArray` and `arrayInput`. `copyPhysicalArray` keeps its descriptor reads and output construction, but its method-name checks and its reversal, destination and cut arithmetic (array-remap.js:167–171) move to lowering (Codex). Both of `sliceOutput`'s copying paths, the override compaction (:255) and the fallback (:265), take spans instead of calling `createRemap`. Delete the index carriers `createRemap`, `visitRemapRange` and `createRangeOutput`, which the spans replace. Their remaining kernel caller, the Array length-write path in mutate-property.js (135–160), becomes an Edit. Phase 0 lists every caller. |
| array-invocation | 201 | Rewrite as the adapter's entry, keeping its kernel interface (§5.9, §5.15; Gemini). |

| New, extracted or rewritten component | Budget (lines) |
| --- | ---: |
| Engine core: nodes, coordinates, evaluator, questions, collapse, retention | ≤ 3,000 |
| Indexes: extracted width-with-length arithmetic and rank tree, rewritten wiring, copy geometry if kept | ≤ 1,400 |
| Rope, rewritten | ≤ 500 |
| Lowering table and mode fallbacks | ≤ 1,000 |
| Flat node and the pure cycle module | ≤ 900 |
| Sort node | ≤ 600 |
| Kernel adapter, including its entry from array-invocation and the ready executor | ≤ 1,600 |
| Clients | ≤ 900 |
| Kept storage: array-view with its window state, array-ancestry and the physical helpers of array-remap | about 950, plus the window state, which phase 2 estimates |

The target is about 10,850 lines against 13,728 today. It is higher than the earlier 9,500 because it keeps the extracted index arithmetic. The rope's budget is lower than its 809 lines today because capacity, markers, membership and delivery move to the `Capacity` node, the observer functions and the adapter. L1 is the evaluator's from-scratch mode and adds no separate implementation; v4's separate L1 budget of 1,500 lines is gone.

Line counts do not decide success; the metrics in §5.13 do. A component that exceeds its budget needs a written justification. Adding a node kind or question kind needs a written justification in the design document and is reported to you (§10.8).

### 5.13 Acceptance metrics

These come from Codex. Compare the baseline, the spike and the final candidate on the same public scenarios.

1. **Duplicated decisions.** Independent sites that interpret coordinates, decide survival or choose a failure scope. Target: one per fact.
2. **Private-field reads.** Reads of engine-private fields outside the engine. Target: 0.
3. **Method-name comparisons outside the lowering table.** Today there are 86 in 8 modules. Count kernel modules too, such as the nine in invocation.js:60–68. Target: 0.
4. **Code churn.** Production lines added and deleted.
5. **Progress.** Required early answers delivered: all of them. Early answers that the incumbent gives and the candidate does not: none, unless adjudicated.
6. **Cost.** Work counters and growth exponents, and the sources retained at each checkpoint.

### 5.14 Experiments

Each experiment removes a concept, compares two approaches (E10) or measures extracted code under its new wiring (E7). Whether to rewrite or extract is decided by reading the code and its history (§5.15), not by experiment. E1 and E3 start from the merged design and decide whether to split it back (Gemini); the others assume nothing until they are decided. Phase 2 runs them against L0 with the pilot evaluator, except where a phase 0 check, a standalone measurement or a later phase is named: E8 gets a provisional design in phase 2 and is settled as its evidence arrives, and E10 follows Gate A (Codex). Each result and its decision go into `docs/array-engine-design.md`. A rule that restores or removes a node or question kind is applied, recorded and reported to you. The implementer resolves an ambiguous rule from the evidence, unless the choice changes what callers receive, how long they may wait or what the work costs (§10.8). v9 dropped E2 (one `Count` question) and E4 (Sort as an Edit), and their numbers are not reused (§5.2, §5.5, §12). v33 drops E9 (fixed edit groups), because §5.4's composed maps are associative and need no grouping rule; its number is not reused either.

| # | Hypothesis | If it holds | Test and decision rule |
| --- | --- | --- | --- |
| E1 | `Point` is a one-slot `Range` with a fast path (Codex, Gemini). The design starts merged. | `Point` stays merged. | The point workloads keep their work bounds through `Range`: H historical point readers, and the 120/240/480 historical lookups. Restore `Point` if any bound fails. |
| E3 | `Concat` is an Edit. Pieces may name any predecessor; a choice piece selects spread, single element or failure for concat's argument classification. The design starts merged; `Open` stays its own kind (§5.2). | `Concat` stays merged. | Fill the Concat row of the matrix (§5.11). The merge stays if every cell equals the Edit cell and the coordinate procedure handles several pending lengths (§5.4). The design-killer case `[].concat(p, [E]).toReversed().at(0)` already needs offsets cancelled across a Concat; `s = s.concat(s)` keeps its sharing and stops counting at the native limit (Gemini; item 3, revised on 8 December). Otherwise restore `Concat`. |
| E5 | The overlay is the placement version's own failure status, including a flag whose cause is still pending. | The leaf loses its separate overlay field (§5.3). | Phase 0 checks the code. Phase 2 checks a flagged hole from a path failure (probe29), exact repair at that slot, and flagged holes under `flat` and `toReversed`. It also checks the spec §10 edge case (Gemini): a flagged hole carries its status yet creates no present `undefined` and no parent edge. Item 5 removes the other edge case, a flag over a structural Error (D1). Adopt if every case matches L0. |
| E6 | The insertion-rank index serves only bounded searches and bounded cursor admission over Unordered insertions under pending structural controls (§10.5.4). Admission is whether a cursor with a window end may deliver an item before its position is known, even when the caller never reads the index (Codex). Guaranteed membership does not use the index and stays required (Codex). | Demoting those early answers removes array-insertion-ranks.js (316 lines, used today only by array-occurrences.js) from the extracted indexes. | Phase 0 inventory: list every consumer of rank bounds and the early answers each delivers that a rank-free walk would not, including cursor admission. Record the result and its price in the §10.5.4 contract-cost row. Phase 0 also prices `CutBlock`'s removal-aware upper bound (`high`, `removed`, `base`), which serves only Unordered and Capacity, in the same row. It stays (your decision, 8 December): today's Unordered and Sequential answer `a[3]` with `undefined` at once after `a = [A,B,C,D]; a.splice!(1, P); a.shift!()` while P is held, and an additive upper bound would make Unordered wait (probe40). |
| E7 | The rope's extracted balancing code keeps array-layout's cost under the engine's summaries, and the extracted width arithmetic keeps its cost under new wiring (Codex). Separately, one pure monoid can replace both `CutBlock.compose` and `ConcatWidths`, whose prefix sums look like the zero-loss case of the clamped affine bound (Gemini). | The measurement decides nothing about extraction, which reading the code settled (§5.15); it catches a regression before phase 4 builds on the copies. The monoid removes a concept. | A standalone measurement in phase 2, outside the Gate A time box (Gemini). Measure the rope's `span`, `join`, `restrict` and builder with the engine's summaries against array-layout's on dense copies of 10k, 30k and 100k elements and on a value repeated 1e3, 1e6 and 1e9 times. Measure the extracted width arithmetic with new wiring against the original on shrinking-splice histories of 120, 240 and 480 edits. Fit the growth of each workload over its sizes, not across workloads (Codex); the 100k copy, the 1e9 repeat and the 480-edit history are the anchors for the time ratio. Every workload must keep the original's growth exponent and each anchor must stay within about 1.25× of the original's time; otherwise the cause is found and fixed before phase 4. The width wiring must keep the 96.4% saving. Adopt the monoid if it equals the extracted functions on generated inputs and on the three histories, and is no slower. |
| E8 | The operation that owes a host action performs it through its existing synchronous transition and gives the selector its outcome. A lazy storage read happens only when a consumer reaches that placement (Codex). | The adapter's generic host-control loop and its trampoline go (§5.9). | Decided as its evidence arrives (Codex). Phase 2 picks a provisional design from the host-action inventory and the work argument. If you choose the rewrite at Gate A, the spike runs four host cases through its adapter in two pairs. An unobserved ready sort and a comparator that throws (test/array-sort-boundaries.test.js:250). An `includes` hit before a throwing Proxy slot and a search that must read that slot (test/array-search.test.js:111). The first case of each pair shows that a required action runs or an unneeded one is skipped; the second gives failure attribution a real failure (Codex). Phase 5 confirms them under shadow mode once L1 and L2 both exist. Check synchronous return, host call counts (one comparator call at issuance on `[1,1]`), failure attribution and release. Adopt if all match the incumbent and L0; otherwise restore the trampoline. |
| E10 | The finite-depth cyclic `flat` expander, about 420 lines of array-flat.js (178 to the end), can be replaced by a shorter closed form whose work grows at most logarithmically with depth (Gemini). The expander already squares its substitution rules over the bits of the depth and clips each `join` at the incumbent's semantic limit, but it builds both child results before that clip and holds a piece per level, while the cells below the native limit and whether the count passes it must stay observable; past the limit the count is not kept, and the positions form the tail (§5.6, §10.5.3 as revised on 8 December; Codex). v9's premise that growth saturates within 53 levels was wrong (Codex, reproduced). `A = [B]`, `B = [A, A]` doubles only every second level: length 134,217,728 at depth 53. Two chained self-loops, `A = [A, B]`, `B = [B, 1]`, grow quadratically: length 1,486 at depth 53. A chain of k self-loops grows like a polynomial of degree k, and only a single simple cycle of period k needs just the depth modulo k. One candidate to test: saturating counts by repeated squaring, positions selected by searching closed-form prefix counts instead of building words, and the depth modulo the period for a single cycle. | A short closed form replaces the extracted expander. | After Gate A, in phase 4, before the Flat node is extended; the pilot keeps the current expander (Codex). A differential against main's expander with its freeze fix, on every cyclic graph up to a small size, including the two graphs above, a chain of three self-loops, and a cycle that carries a poisoned element, at depths 0 to 64, around 92,681, 100,000, near 2^53 and 1e300, with prefix and end-relative reads, plus test/array-flat*.test.js and test/array-capacity-layout.test.js. A work check confirms that work grows at most logarithmically with depth. Adopt only if every answer matches and the work check passes; otherwise extract main's module unchanged (§5.15). The contract alternative Codex priced is separate (§10.5.6). |
| E11 | One rule derives every window outcome (Gemini). The Edit's source mapping is evaluated with the window's width w as a symbolic length, like a pending length that never settles, using §5.4's coordinates. An output cell whose source is the same for every w ≥ 0 is known; a position that exists for every w but whose source varies is an Error cell; the window remains when the length depends on w; and the members of each Error cell or window are the values some w puts there (D9). | The per-method tables of window doc §4 become the oracle, not code, and the cases where a representable state reports more (copyWithin's 1,681 and a failed `flat` depth's 475, window doc §11) may be recovered. | In the window checker (probe24), which needs no implementation, before Prompt 2 writes the lowering table. Facts known only from both ends need a split policy; start from the decided rules' choices. Adopt if the rule equals the decided rules in every case except where it reports strictly more and is sound. A case where it chooses a different split, such as a `fill` to the end (window doc §4.2), or departs from a decided exception of D16 comes to you. Check also that the symbolic evaluation visits a bounded number of widths per Edit. Run on 8 December in the checker (`E11=1`, `E11W=1`). The rule keeps the least length and every cell all outcomes agree on, from the front or the end; when the agreed cells cannot all be kept at once, it keeps the most, and among equals the split nearest the input's. Against the decided rules it is equal in 129,217 cases of the main methods and 13,730 of `flat`, reports strictly more in 1,681 `copyWithin` cases and 475 failed-depth `flat` cases, recovering two of window doc §8's losses, and never reports less or splits differently. Every decided rule is one of its splits (130,898 of 130,898). For ready controls, no width beyond K, the largest control value or sum or difference of two plus f + b + 2 (at most 34 here), changes any outcome: 0 of 45,275 cases differ when checked up to width 40. Within that range an outcome changes only where a coordinate crosses 0, f or the window's end, or sweeps known cells, so the engine evaluates the rule with the window's width as a symbolic length and each coordinate's swept cells as a range, with work bounded by the control values, not the window. **Adopted:** the lowering implements this one rule, and the rows of window doc §4 become its tests. Phase 2 extends the bounded-widths check to failed controls, whose values range like a width, and runs the route check (`ROUTES=1`) against the rule. |

### 5.15 Rewrite, extract or keep

The rule (your direction, 7 December): decide by reading the code and its history, not by racing a rewrite against a copy.

- **Rewrite, borrowing the good parts,** where the old code mixes concerns the engine separates, writes onto shared nodes, or encodes the pending model the engine replaces. This is the default: a competent rewrite that keeps the hard-won details usually beats the original. The reference column lists the details to borrow.
- **Extract** a tuned, self-contained algorithm with no structural complaint, where the whole module is the good part. Move it unchanged and rewrite only its wiring.
- **Keep** kernel-facing code whose contract does not change.
- **Experiment** only where reading cannot settle the choice. In practice that means comparing different approaches, such as a closed form against the `flat` expander (E10). The better result on the stated measures wins.

The reason for complex code often lives in its history rather than in the code itself: `sharesScalarBacking` looks arbitrary until you know it stops backing reuse when the Array has outgoing placements. So the reference lists come from the code, its regression commits, its tests and the guard sentences together (§8.1).

**A reference** is the original code at `12d6ef4`. Read it with `git show 12d6ef4:<path>` or from the snapshot clone, because the branch deletes it. Consult it for the listed details, which are hard to reproduce. Do not copy its structure. Phase 0 checks each list against the code and extends it with every hard-won detail its inventory finds. An original may be deleted only after its replacement passes tests for every listed detail and matches its measured workload (§5.7).

| Component at `12d6ef4` | Decision | Why | Reference: details the new code must reproduce |
| --- | --- | --- | --- |
| array-sequence, array-sequence-layout | Rewrite as the evaluator | The pending model the engine replaces (§2–§3) | Position mapping through reversal, slices and concat (`mappedSequence`, `sequencePoint`; Codex: it already reverses a position correctly). |
| array-splice, array-layout-methods | Rewrite as Edit lowering and the ready executor | 3 routes for splice (§2) | The shared splice cut: 96.4% less width work on the 480-edit history. Fallback positions: the latest admissible start, then the smallest delete count. The Complete inserted-payload regression (`3f8f77a`). The pending-start stack overflow (`spliceOrder` lacked `selectPoint`). `sharesScalarBacking`: no backing reuse when the Array has outgoing placements. The dense descriptor copies (100k elements in 78–94 ms). |
| array-region | Rewrite as the adapter's publication | Its bridge serves region's own pending model | Retain the new choice before releasing the old. A region with no users suspends publication and releases its leases, then resumes on re-entry. Delivered points outlive backing. Gate installation order relative to leases. |
| array-append | Rewrite as the `Open` node | Pending-model code | Open-issuer sealing through a view. `maximumCount` and `remainingCount`, which enter.js reads (enter.js:124–127). `mayEmitMissingOutput` is no longer read: it serves only Complete's whole-result gate (enter.js:129), which D8 and D11 remove (§10.5 item 5). |
| array-occurrences | Rewrite as `Members` | Pending-model code | Occurrence identity under sharing. Exactly-once Unordered delivery. |
| array-failure-observer, Array evidence facets, kernel evidence sites | Rewrite as the one evidence form (§5.9) | A second mapping interpreter | `requiredFailureEvidence`: either fact may arrive first, and an optional conversion fails a scalar only once it is required. The queued certainty order in `supplyErrorEvidence`. `inputWithKnownFailure`: geometry may consume a control's known failure before its diagnostic, keeping the original producer. |
| array-layout (the rope) | Rewrite as a pure immutable rope: orientation flag, leaves that reference placement versions, summaries owned by the engine. The balancing code is extracted unchanged: `balanced`, `join`, `restrict` and `LayoutBuilder` (array-layout.js:62–110), with the node constructor `branch` taking the engine's summary combination. It is tuned, and a fresh version would only rediscover it. The leaf and summary content that `span` and `branch` compute from old placement fields (`transition`, `sourceVersion`, `layoutChild`) is rewritten. E7 measures the result (§5.14). | It imports ownership, property versions, leases and subscriptions. It writes mirror caches (408–413) and keyed membership caches onto shared nodes. Its 60-odd exports mix capacity, markers, membership and delivery. | Balanced `span`, `join` and `restrict`. `LayoutBuilder` run merging, `placementCounts` and `compactLayout`. `individualFixedSlots`, `inheritSpliceSlots` and `FixedDelivery`: sibling-independent delivery with no 1e9 entries for a repeated value. For the observer functions, the membership predicates: a Symbol is healthy graph data but a failed text input; for a Boolean proof an occurrence replaced by an Error still fails; flat membership counts only present slots. For the `Capacity` node, the capacity markers (`hasUnmarkedPlacement`, `overlappingFailures`, `projectCapacityTail`): direct loss is reported only when an unmarked slot crosses; the per-position tail causes become one shared tail Error (§10.5.3; item 5, D12). The missing-output markers, which Unordered keeps (item 5, D11). |
| array-interval (copy geometry) | Rewrite inside the Edit evaluator | The same mapping is computed in several places (§3) | `copiedIndexes`, `selfCopyRange`, `hasCopyFailure`, `copySkipEnd` and `lengthSamples`. A self-copy prescribes no write. An overlapping copy reads the pre-write predecessor. The fixes for the length-sampling bug (Nov 24 audit) and for the windowed copy applied twice (`ca43a5f`). |
| array-methods: method bodies and controls | Rewrite as the lowering table | 86 method-name comparisons | Primitive bounds are evaluated before pending or object bounds: `fill(v, pendingObj, 0)` never observes `pendingObj`. Controls run under a child owner. An unused never-settling control is released when another bound proves the range empty, while a pending numeric diagnostic stays retained. |
| array-methods: sort preparation and stable sort | Extract | Contract-heavy and correct | Moved as is. Only `sortCapturedEntries` and `tiedSortRuns` change, to read the new rope. |
| array-flat: finite-depth cycle expander | Extract as a pure module, with main's freeze fix; after Gate A, E10 decides whether a closed form replaces it | No structural complaint, but its work grows with depth on polynomial-growth cycles, and `flat(1e300)` over two chained self-loops crashes the process (§5.6) | Moved with main's fix: it counts physical cycles and keeps exact low bits beyond 2^53. A closed form must match it on E10's differential. |
| array-flat, array-flat-stream: node and streaming | Rewrite as the `Flat` node | Mixed with layout, view and subscriptions | Flagged holes vanish, while payload poison and structural Errors survive any depth. Unlimited depth detects logical cycles. A failed expansion or cycle edge leaves a window in Sequential and Complete and a marker in Unordered (item 5, D11). A failed depth uses its regional fallback in Unordered. Branching cycles saturate the length without enumerating output. |
| array-search | Rewrite as a client | Its own walker (§3) | `includes` queues pending candidates so a ready match wins. A Proxy throw on a sparse prefix checks absence and narrows against a later bound. Needle failure goes through `requiredFailureEvidence`. The search-lifetime fixes in `12d6ef4`. |
| iterate.js | Rewrite as the cursor client | Its own walker (§3) | Metadata (`index`, `revindex`, `first`, `last`) and relative bounds outlive backing and cursor closure. Every one-slot Error reaches the body as an Error item, and only a window or the capacity tail stops a loop: Sequential stops after the cells before it, where at a window `length` and `revindex` read the window's Error, a Complete loop runs no body, and Unordered delivers the cells before it and then one Error item (item 5, D13, D14). Error runs below the native limit are delivered lazily: a loop owes one body per cell, and a cursor that takes one item from a long run and then closes does bounded work and releases the run. Today's cursor credits a saturated structural run in bulk, without bodies, past the limit as well as below it (test/array-capacity-layout.test.js:715); with D13 the cells below the limit become items and the tail ends the loop. Exactly-once Unordered delivery with bounded credit. The shared lazy cursor handoff for staggered readers (`679aeef`). |
| array-width, array-length | Extract the arithmetic; rewrite the wiring | The arithmetic is tuned and measured. The watchers, readers and drain loops are a per-index subscription system that parked questions replace. | The boundary runs inside `CutBlock` (Codex). Extracted as pure functions: the bound algebra of `CutBlock.compose` over `low`, `high`, `loss`, `removed` and `base` (array-width.js:187–192), the arithmetic of `CutBounds` and `ConcatWidths`, `thresholdAllowance`, `affineDeletion` and the power-of-two run-compaction policy. Rewritten as wiring: the rest of `CutBlock` from `update` on (218), meaning its parent links, `uses` with `retain` and `release`, `seal`, update notifications and `watch`; also `CutBounds.watch`, `WidthQuestions`, `BlockQuestions`, `LinkedWidth` readers, `drainWidthUpdates` and the `watch*` functions. They are the reference for that wiring, in particular: reverse links exist only while an undecided capture uses a block, so a held early cut keeps no obsolete branch or later reader alive (193–194); a block seals once both children are fixed and then drops them. `4f2bdd6` is the reference for merging length into width: its pure `widthAnswer`, the capacity limit defined in width (`MAX_COUNT` there, which item 3 drops since 8 December), and the fast paths that answer at once when the bounds already agree (§10.3). E7 measures the result. The extracted blocks stay persistent (v33): a version is a head over shared blocks, as `ConcatWidths` already is (array-width.js:666), so a lookup, an older capture or a fork after copy-on-write shares every block and never copies one. Only a block's bounds narrow in place as its controls settle, which holds for every version that contains it. Witness: two owners fork after a lookup and both append; both widths are right, and each version keeps O(log N) blocks. |
| array-insertion-ranks | Extract the rank tree, if E6 keeps it | A pure algorithm whose only consumer is deleted; it serves bounded searches and bounded cursor admission, not guaranteed membership (§10.5.4) | Moved as is: `freeSlot` and `occupy`, undoing insertions newest first. |
| array-view, array-ancestry | Keep | Kernel-facing storage whose contract changes only by the window state (§5.9) | ArrayView holds an opaque shape handle supplied by the adapter instead of `LengthState`, and imports nothing from the engine (§5.11). `clipBacking` stays. `4f2bdd6`'s ArrayView diff shows one way to remove `LengthState` (§10.3). |
| array-remap | Split: keep the physical helpers, fed by Range spans; move their selection decisions to lowering; delete the index carriers | The ready executor consumes Range spans, which replace the carriers (Codex, Gemini). `copyPhysicalArray` still decides by method name and computes its own reversal, destination indexes and splice cut (array-remap.js:167–171), which guardrail 3 forbids outside lowering (Codex). | Kept: `sliceOutput` with its borrowed-prefix and shared-storage views, `clipBacking` and the 64-override compaction policy, its two copying paths now taking spans; `appendView`; `captureRangeBaseline` (the copy-on-write range baseline); `createArrayFromRemap`; `arrayInput`; and from `copyPhysicalArray`, the dense descriptor reads (`ArrayView.denseStorage`), the private output buffers and their publication. Lowering supplies its spans and a densify flag per output (today `toReversed`, `toSpliced` and `with` densify). Keep its capture rule: a mutation lists its complete receiver once, in source order, cut included, while an observation never reflects on discarded descriptors. Deleted once uncalled: `createRemap`, `visitRemapRange`, `createRangeOutput`. |
| array-invocation | Rewrite as the adapter's entry (Gemini) | It compares method names (array-invocation.js:40) and builds join evidence, missing-output markers and separator gating, all of which belong in the lowering table; guardrail 3 forbids them here | Keep the interface invocation.js calls and its kernel contracts: receiver-first selection before argument conversion, argument-preparation order, `receiverCapture` and the captured length, rejection of a non-mutating method used as a mutation (`InvalidArrayOperation`), `receiverToLease` and `leaseInputsThroughResult`, `narrowScope` for receiver-owned failure, `PendingFailure` outcomes, and `RETURN_RECEIVER` output retention. |
| `_pendingErrorEvidence` registry | Keep | Shared with non-Array modules | — |
| Pilot evaluator and adapter (phases 2–3) | Carry forward (Codex, Gemini) | Written to the §5.11 guardrails and work rules from the start, so a second writing would add no quality. Phase 4 extends them in place. | If the Gate A code review finds a part below the bar, that part alone is rewritten. |

## 6. Verification

| Layer | What it is | Role |
| --- | --- | --- |
| **L0**: executable contract | The contract run over every possible world of the pending inputs, on small domains, with both capacity limits injectable. For every undetermined observation it prints two completions that differ on it (Codex). | Safety oracle, and the upper bound on progress |
| **L1**: from-scratch mode | The engine's rules run at every checkpoint over the uncollapsed logical graph: the immutable nodes as lowering built them at issuance, which equal what a replay of the issued operations and delivered controls would rebuild (§5.1). Providers are linear scans; there is no caching, parking, sharing, collapse or index (Codex, Gemini). | Defines precision; carries the required-reduction witnesses |
| **L2**: production engine | The same evaluator, incremental and work-bounded | Must give L1's answers at every checkpoint |

L1 and L2 share the rule code but not the graph. L2 evaluates its collapsed live graph through indexes; L1 evaluates the issued uncollapsed graph through linear scans. Parity therefore checks collapse and the indexes as well as the incremental layer: stale parked questions, lost wakeups, history-dependent composition, a wrongly collapsed node and a stale index. Running L1 over L2's collapsed graph would let one collapse bug pass in both (Gemini). A rule bug common to both is caught by L0 on small programs. Beyond L0's sizes, the route-equivalence sets and the incumbent differential catch it. A separate reference implementation would also have to reproduce L2's composition (§5.4), so v5 drops it.

| Invariant | Check | Catches |
| --- | --- | --- |
| Soundness | L1 against L0 exhaustively on small programs; L2 through parity | premature or wrong answers |
| Required progress | the catalogue's must-progress cases on L1, L2 and the runtime; the incumbent's correct waits (§2) stay waits | stalls on required facts; premature answers |
| Answer parity | Shadow mode (`CASCADA_ARRAY_SHADOW=1`) runs under every suite except the scale fixtures. The depth, work, lifetime and timing fixtures run with shadow mode off, because L1's linear rescans after every delivery would make a 5,000-edit history quadratic (Gemini); the stack fixtures still run L1 once, at their final checkpoint, to check its worklists. After each delivery batch, every live question's L2 answer must equal L1's answer over the issued graph. Shadow mode needs no replay harness, so it runs under the existing suites as they are (Gemini). Blocker sets are diagnostics only, because L2 may legitimately use one shared threshold where L1 lists separate dependencies (Codex). Both modes consume the same host controls, which the adapter performs once (§5.9), so nothing is recorded or replayed. Live call counts, effect order and write identity must be equal with and without shadow mode (Codex). | stale parked questions, lost wakeups, routes fixed at issuance, composition that depends on settlement order, wrong collapse, stale indexes |
| Synchronous delivery | A ready answer is available at issuance, before any microtask runs. | ready answers turned into Promises |
| Quiescence | When every input of a test has settled, no question remains parked. | hangs |
| Route equivalence | Programs that must agree at every checkpoint (below), run at sizes beyond L0's reach | drift between routes at scale |
| Incumbent differential | The catalogue runner records what the old runtime answers at each checkpoint. | progress regressions |
| Work | Counters per workload against budgets, and a growth-exponent fit at N = 500 to 10,000 | quadratic work, OOM |
| Wakeups | Wakeups per question are bounded by changes to its may-set, measured separately from answers (Codex). | wake storms |
| Stack | History depth 10,000 in every phase and settlement order | recursion fatals |
| Retention | Heap oracle: a source is collectable exactly when it has left every live may-set and no other legitimate owner holds it: a placement, an import obligation, another reader's lease, or a retention parent that is itself live (§5.8). A cycle reached only through retention parents is collectable once no outside holder remains. Measured separately (Codex), with shadow mode off, since shadow mode keeps every issued node for L1 by design (§5.1). | leaks, premature release |

**Route-equivalence sets.** Each set holds programs whose answers must agree. A fact that one route proves and another loses then becomes a diff, even at large N, which is the class behind Codex's 648 misses. Each set names its observation, its preconditions on indexes, holes, capacity and root validity, and whether the programs agree at every checkpoint or only in their final answers. Without preconditions a set can be wrong: on `[E]`, `hasError(a.at(-1))` is true while `hasError(a.slice(-1, 0))` is false, because `slice(-1, 0)` is empty (Codex).

A route whose index or argument is computed from the length legitimately waits for that length: a computed key or argument is an independent control. On `a = [7].slice(0, p).concat([E])` in either streaming mode, `hasError(a.at(-1))` is already true while `hasError(a[a.length − 1])` waits for p (Codex). Such routes must agree at every checkpoint only once the length is ready. Earlier agreement is permitted, not required.

| Programs | Observation | Agree | Preconditions |
| --- | --- | --- | --- |
| `a.at(-1)`, `a.toReversed().at(0)`, `a.slice(-1).at(0)` | value, `hasError`, `getErrors` | every checkpoint | a within the native length limit |
| the row above and `a[a.length − 1]` | value, `hasError`, `getErrors` | final answers; every checkpoint once the length of a is ready | a nonempty, within the native length limit, holding no registered mutable external identity; in Sequential and Complete, no possible window on a, whose `length` would read the window's Error |
| `a.at(i)` and `a.slice(i, i + 1).at(0)` | value, `hasError` | every checkpoint | integer i with i ≥ 0 or i ≤ −2; i = −1 is the first row |
| `a.with(i, v)` and `a.toSpliced(i, 1, v)` | value, length, `hasError` (§10.5 item 2) | every checkpoint | integer i with −length ≤ i < length in every world |
| `x.toSpliced(0, 0)` and `x.toReversed().toReversed()` (two dense copies) | value, `hasError` | every checkpoint | x within the native length limit |
| `a.concat(b).slice(a.length)` and `b.slice(0)` | value, length, `hasError` | final answers; every checkpoint once the length of a is ready | a and b are Arrays with roots that cannot fail; combined length within the native limit; in Sequential and Complete, no possible window on a, whose `length` would read the window's Error |

On ready data these sets already agree on `12d6ef4`, in all three modes, over nine inputs that include holes, flagged holes, payload Errors and nested Errors. Their value is at held checkpoints.

On an Array with item 5's window, the routes agree on `hasError`, on every healthy value and on which Errors an Error names: a point read past the known cells reports the window's compound Error with the Errors of the known cells that may sit at its position, as a one-cell `slice` copy does (D2, refined on 8 December; D9). On `[E │ window]`, `at(-1)`, `slice(-1).at(0)` and `pop()` all name the compound Error and E. Before v41 the point read named the compound Error alone, and this set accepted the difference.

Programs in one set return results of the same kind: all copies, or all the same existing value. An original and its copy differ in identity. With a cyclic `b = [b]`, `b.includes(b)` is true but `a.concat(b).slice(a.length).includes(itself)` is false, and export shows `b[0] === b` only for the original. That row therefore compares against the copy `b.slice(0)` (Codex; reproduced in all three modes, including the export shape).

Routes through different access boundaries agree on values, not on diagnostic kinds. When a holds a registered mutable external identity, `a.at(-1)` reports `ExternalCapabilityEscape` and `a[a.length − 1]` reports `ExternalLocationConflict`, in all three modes on `12d6ef4` (Codex, reproduced). The method-only routes of the first row still agree with each other. A test pins the difference, so a change of either kind is a decision, not drift.

**Harness.**

- Controls are manual resolvers or synchronous custom thenables. A value can also be ready or rejected.
- Schedules include "never".
- Both capacity limits are injectable.
- Checkpoints (Codex):
  - at issuance, before any microtask runs;
  - after each synchronous callback;
  - after runnable microtasks drain and before the next delivery.
- Each run reports progress coverage per checkpoint: the facts L0 finds unanimous, the required facts, the facts the incumbent answers, and the facts the candidate answers.

**Mutation checks (Codex).** Inject one fault at a time into L1 or L2:

- flip an orientation;
- coalesce aliases by identity;
- merge equal-valued predecessor positions, so that `copyWithin!(1, 0, heldEnd)` after `fill!("b")` publishes `a[1]` early (Codex);
- drop an own flag;
- advance identity on a no-write;
- miss a threshold wake;
- retain an obsolete range;
- let composition follow settlement order;
- switch from exact composition to interval bounds at a point that depends on grouping (§5.4);
- answer that a position does not exist from the upper bound while a window is possible (§5.2);
- drop a window's compound Error from its Array's Error summary (§5.9);
- let a write past the prefix remove the window, which D15 only moves;
- gate a settled window instead of publishing it (§5.9);
- build a wrongly collapsed node in L2 (parity catches it);
- omit a host call that the evaluator reported as a blocker, in the adapter or, before phase 6, in the harness that stands in for it. Quiescence catches it when the question parks. A default outcome can hide it: skipping the comparator on `[1,1]` and assuming a tie gives the same sorted values and parks nothing. So the catalogue also asserts host call counts against native behavior, here one comparator call at issuance (Codex).

Each fault must fail a public witness that has an opposite control, and the run must show that the faulty route actually ran.

**Class-driven audit (repeatable).**

1. Reduce the finding.
2. Name the violated invariant and its matrix cells.
3. Close the lead with opposite cases (Codex). Vary one dimension at a time:
   - front/back and preserve/reverse;
   - read before/after publication;
   - retained/removed and observed/unobserved predecessor;
   - direct result/receiver;
   - the nine producer/receiver mode pairs;
   - failure as well as success.
4. For each cell, answer Codex's five questions:
   1. What does the all-ready program select, validate, write and return?
   2. Which facts agree across every outcome, and which are required now?
   3. Could the proof give a false positive or false negative next to a neighboring healthy case?
   4. Who owns each selection and diagnostic after each transition?
   5. Which other producers and consumers ask for the same fact?
5. Write a generator for those cells and run it until it finds nothing new.
6. Only then look elsewhere.

Adding schedules for one symptom earns no coverage credit for a different invariant.

## 7. Phases

| Phase | Output | Exit criteria |
| --- | --- | --- |
| **0. Freeze and harvest** | Freeze policy in effect; `test/array-cases/` format, runner and catalogue; `INVARIANTS.md`; special-handling inventory of the old code, including the kernel evidence sites and the reference lists of §5.15; route-equivalence sets; the pilot programs (§7.1) as cases; the phase 0 checks of experiments E5 and E6 (§5.14) | Every spec example, safeguard, retrospective family, audit witness and Codex experiment maps to a case or a written reason. Gemini's invariant list (§8.2) is verified item by item. Incumbent answers, including its correct waits, are recorded per checkpoint. `src/` is unchanged. |
| **1. L0 oracle** | `test/reference/array-worlds/` | Healthy worlds match native Arrays on at least 1M sparse and aliased mappings. All-ready programs match the runtime on at least 10k programs. L0 agrees with the required and permitted labels of the Codex experiments. Every disagreement is adjudicated. The mutation power check passes. |
| **2. Engine design and pilot evaluator** | `docs/array-engine-design.md`; the evaluator in `src/array/` for the pilot routes, in from-scratch mode, written to the §5.11 guardrails and work rules from the start so that later phases extend it rather than rewrite it (Codex, Gemini); the contract-cost table; the experiment results (§5.14); a proposed Gate A time box (§10.6) | Every question in prompt 2 is answered. The evaluator matches L0 on every method the pilot routes use at N ≤ 5 with zero unsound results, and composes Edit chains, Concat included, for the pilot routes. Two settlement orders that reach the same state give the same answers. Every design-killer case is answered, and every experiment due in phase 2 is decided; E7 is measured here, outside the Gate A time box; E8 has a provisional design (§5.14). Each client's mapping onto the question kinds reproduces every early answer the incumbent recorded in phase 0, or the difference is adjudicated (§5.5). An independent review is done, and the contract-cost table is priced: every item keeps its current contract unless you approved a proposed change (§10.5). |
| **3. Spike and Gate A** | Branch `array-engine` from the recorded freeze revision (§10.3), with the pilot evaluator and a minimal adapter, kept if you continue; a time box proposed at the end of phase 2 and approved by you; a spike report | The spike works through the Gate A essentials first, then the rest of the six pilot programs (§7.1), through the real kernel, and deletes the superseded projections on its routes. A code review checks its code against §5.11 and the work rules, since it will be carried forward. The report applies the Gate A rule (§10.6). You choose to continue, revise the design or stop. If you continue, the spike then runs E8's host cases through its adapter, outside the time box (§5.14). |
| **4. L1: the complete evaluator** | The Gate A evaluator in `src/array/`, extended in place to every method and question kind, run from scratch over the issued uncollapsed graph; shadow mode runs it at every checkpoint; E10 decided before the Flat node is extended (§5.14) | Zero soundness violations against L0, exhaustive to depth 3 over all methods × modes × pending kinds × settlement orders. Every required witness, design-killer case and route-equivalence set passes. The precision report is delivered to you for information (§10.8). |
| **5. L2 engine** | The incremental layer over the same evaluator, standalone: caching, parking, shared thresholds, collapse, the rewritten rope and the extracted indexes (§5.15) | Zero answer-parity diffs on at least 100k generated programs. Every injected fault of §6 is caught. Quiescence holds, and ready answers are available at issuance. Work, wakeup and stack budgets are met at N up to 10,000 under forward, reverse, shuffled and interleaved settlement. Each rewritten or extracted structure matches its original's measured workload, and every §5.15 reference detail has a passing test. The heap check is clean, E8 is confirmed or the trampoline restored, and the guardrails pass. Line budgets are met or justified. |
| **6. Integration on branch `array-engine`** | The Gate A adapter, extended to every method. Every method goes through the new engine with early answers live, and the old pending code is deleted in the same change. | Non-progress failures (wrong values, fatals, effects, identity, retention) and progress regressions against the incumbent are reported separately; both reach zero. The catalogue passes against L0 at every checkpoint, with shadow parity. The full campaigns pass with and without shadow mode. The safeguards are rebuilt. |
| **7. Audit and cutover** | Class-driven audits of the frozen branch candidate; then main switched over | Before the merge: two complete independent clean passes on one unchanged revision, and passing merge checks (docs/array-testing-and-review.md, release decision) |

Phases 4 and 5 can overlap once the design is frozen. Independent work runs in parallel: the `flat` fix on main alongside phase 0, phase 1 as soon as phase 0's case format exists (prompt 0, item 1), and E7's standalone measurement alongside the rest of phase 2. Each phase exit reports the effort spent and the estimate for the next phase, so you see the cost as it accrues.

Integration runs with early answers live because the rewrite exists to remove waits on answers that are already knowable. Deliberate waits would hide exactly those regressions (Codex). Codex and Gemini agree (§10.7).

**Bring-up order in phase 6.** Fix failures in this order, locating each one by layer (§5.9):

1. Open and entries.
2. The pilot routes.
3. The remaining structural methods.
4. Searches and the cursor.
5. Text.
6. Flat.
7. Sort.

### 7.1 Pilot programs

These six programs are Gate A's acceptance set (Codex; the sixth covers item 5's window). Their expected answers follow §10.5 item 5: Complete uses the Sequential rules (D8), a missing part leaves a window (D11), and flagged holes come from kernel path failures (probe29). Prompt 1 confirms them with L0. Compare the incumbent and the spike on the same captured inputs, delivery checkpoints and observable effects, while a prerequisite is held and after release. Deliver success, rejection and, where it applies, overflow.

| Program | Acceptance |
| --- | --- |
| Complete `concat(held, [E])` through `reverse`, `toReversed`, `slice`, `at`, an indexed path and `reverse!` | Both edge orientations, a one-slot range, the mutator's receiver and direct result, and an older snapshot each select the correct version. Required positive Booleans finish early; the minimal replay (§2) prints `true true`. The healthy neighbor, `at(-2)` when the tail part is `[7, E]` as in the replay, answers 7 at once when the held part has a bounded length, such as a `slice` of a known Array, because a failed part leaves a window before the suffix (D11). Behind a host Promise, as in the replay, it waits for the part, which could push 7 past the native limit (§5.2). The exact collector of the whole result waits for the part. |
| A sparse slice through `reverse` or `toReversed`, then `flat(0)` and `join` | Cover a clean hole, a flagged hole, a flagged present `undefined`, an ordinary payload Error, a structural marker, a nested Error and a Symbol. An empty range answers at once unless its receiver can still fail through the kernel (§5.6). Presence, cause and ordinary access are correct at the final checkpoint. |
| An unpublished `with`, a correlated splice and an overlapping `copyWithin` | Distinguish two bad positions, one removable child with two causes, a certainly bad replacement and a healthy neighbor. Include a cropped copy, a self-copy, and a clean hole over a flagged hole. Compare bounded symbolic pieces with the specialized cut and interval indexes on the same L0 worlds and work counters. |
| `[7, 8].splice!(heldStart, 0, 9)` | The three-mode answers of §5.6, over all 27 mode/delivery schedules. The receiver and the direct result keep independent outcomes, including capacity. |
| Mixed boundaries, two readers and an open issuer | A pending incumbent result feeds a candidate method, and the reverse. A kernel result re-wrapped in a fresh host Promise carries no node and acts as a new availability boundary. Each is correct; early answers are not required across these boundaries. Release one reader while the other still needs the decision, mutate a sibling, seal the issuer through a view, and check GC. |
| Sequential and Complete `a = [1,2,3].concat(held, [5,6])` | While held: `a[0]` is 1 at once, and in Complete a lookup of the whole of `a` waits. `a.at(-1)` is 6 at once when the held part has a bounded length, such as `[4].slice(0, k)` with k held; behind a host Promise it waits for the part, which could push 6 past the native limit (§5.2; probe38). After rejection, each step on a fresh `a`: `a` is `[1,2,3 │ window │ 5,6]`, and `a[3]` and `length` read the rejection's Error; `push!(7)` returns it and leaves `at(-1)` = 7; `reverse!()` makes `a[0]` 6; `a[4] = 7`, then `a[3] = 8`, leaves `[1,2,3,8,7 │ window]`, as the other order does (D15); `slice(1, 4)` is `[2, 3, Error]`; `splice!(1, 3)` leaves `[1 │ window │ 6]` and returns `[2, 3, Error]`; `splice!(-6, 1)` leaves `[Error, Error │ window │ 5, 6]`, because 5 and 6 lie behind the deletion even if the start clamps to 0, and four cells remain in every outcome (D16); Sequential iteration delivers 1, 2, 3, then stops with the Error; a Complete loop runs no body and fails with the Error, at once even behind a pending `push!(held)`, while behind a pending `a.length = held` it waits; an Unordered Chain reads `a` as `[1, 2, 3, Error]` and its loop runs four bodies (D4, D13, D14); repair at `a` leaves `[1, 2, 3]`. Every one of these Errors is the same object, and `getErrors(a)` reports it once (D10). Share the rejected `a` through a lookup into a record and push on each side: both versions are right, and the first push copies no element (§5.9). |

## 8. Knowledge transfer

### 8.1 Sources that must survive

- **Contracts:** AGENTS.md, docs/array-method-specification.md, iterate-plan.md §1–§13, poison-policy-plan.md, docs/array-view.md, docs/work-bounds.md, and the Array parts of docs/data-limitations.md.
- **Public tests:** 40 `test/array-*.test.js` files (16,258 lines) and the rest of the suite. They run unchanged.
- **Fixtures:** 25 Array fixtures in `test/fixtures`, including history depth, pending history, excluded point, region memory, sequence lifetimes and range work. Also the committed 120/240/480 historical lookup workloads.
- **Safeguards:** 344 `guards` sentences, which form an invariant catalogue, with their public witnesses. The source-anchored fault edits die with the old code; the registry is rebuilt from the engine's invariants.
- **History:** docs/array-iteration-retrospective.md (78 families and regression routes), docs/array-interaction-audit.md, docs/array-structural-*.md and simplifications.md.
- **Audit witnesses:** every audit folder in the git ref `refs/snapshots/array-audits` (plan header), copied from `C:\Users\Gele\AppData\Local\Temp\cascada-array-audits\*\` without its source-tree copies. This includes `report-*.md`, `witness/`, `probes/`, the early-versus-fresh oracle, the checkpoint unanimity oracle, and the retention and scale probes.
- **Codex experiments:** `test/experiments/array-architecture-audit.mjs`, `test/experiments/array-selection-model.mjs` and `test/experiments/array-sparse-selection-audit.mjs`, with their required and permitted labels.
- **The `4f2bdd6` width/length consolidation:** its diff against `12d6ef4` is 16 files, +644/−495, and the Array suite passed on that tree (1,973 tests). Its source changes remove `LengthState` (array-length.js −262 lines) and rewire width; it is a reference for the rewritten wiring, not the branch baseline (§10.3).

### 8.2 Hard-learned invariants

This is Gemini's inventory, condensed. Phase 0 verifies each item against the code.

1. **One capacity limit.** `MAX_ARRAY_LENGTH` is `0xffffffff`. The incumbent's second limit, `MAX_COUNT` (2^53 − 1), goes with its rules, `push!` writing nothing at `MAX_COUNT` among them (§10.5 item 3, revised on 8 December).
   - The incumbent's tail markers keep a cause per position and an exact count; the rewrite keeps one tail, a window at the limit whose count is not kept, holding the tail cause and the Errors of the values past the limit (§10.5.3; item 5, D12).
   - A direct capacity failure fires only when an unmarked slot crosses the limit.
   - Once a `concat`'s left side passes the limit, the cells below the limit and the tail do not wait for the right side's count; its values join the tail.
2. **Repeated-span compaction.** Repeating a managed or pending value 1e9 times never registers 1e9 backing entries or parent edges. `individualFixedSlots` and `inheritSpliceSlots` enable sibling-independent `FixedDelivery`.
3. **Ownership switching.**
   - Retain the new choice before releasing the old, with a shared retained set, so shared descendants never transiently reach zero.
   - Reader leases add no graph parent edges.
   - Active-only caches evict on selection or suspension.
4. **No recursion over history.** Every traversal whose depth follows command history is iterative: point, crop, materialize, retain/release, Error queries, enumeration, width-notification drain and cut path compression.
5. **Sub-quadratic work.**
   - `WidthQuestions` runs come in powers of two and compact when 2 × live < length.
   - Block-tree widths use threshold slack.
   - `sliceOutput` compacts beyond 64 overrides.
   - `tryExtendEnd` refuses `range.start > logicalLength`.
   - `sharesScalarBacking` avoids reusing backing when the Array has outgoing placements.
   - DAG guards prevent blow-up on `a = a.concat(a)`.
6. **Backing retirement versus consumer lifetime.** A region with no users suspends publication and releases its leases, then resumes on re-entry. Delivered points, cursor metadata (`index`, `revindex`, `first`, `last`) and relative search bounds outlive backing and cursor closure.
7. **Exact write presence.**
   - Self-copy, a clean hole copied onto a clean hole, reversing fewer than two slots or only clean holes, and `sort!` on an empty or all-clean-hole Array prescribe no write. There is no identity change and no capacity failure.
   - Moving, clearing or replacing a status is a write. Copying a clean hole over a flagged hole, or reversing `[flagged hole, clean hole]`, advances identity (spec §6, §10).
   - Receiver-reusing range writes still record an identity publication.
   - A returned receiver with a pending direct failure retains its output and attaches whole-Array evidence before suspending.
8. **Lazy Error-stack hygiene.** Clear spent bindings around fallible host reflection. Avoid `args.map` where synchronous reflection can throw.
9. **Control arguments.**
   - Controls run under a child operation owner. An unused never-settling control is released when another bound proves the range empty, while a pending numeric diagnostic stays retained.
   - Primitive bounds are evaluated before pending or object bounds: `fill(v, pendingObj, 0)` never observes `pendingObj`.
10. **Edge cases.**
    - **Holes and density.**
      - Dense projection fills holes only inside the range.
      - A clean hole at an uncertain cut settles without waiting.
      - Flagged holes disappear under `flat`, while payload poison and structural Errors survive any depth.
      - `ArrayView.clipBacking` keeps sparse regrowth from resurrecting truncated slots.
      - Contiguous skip credits never cross a pending splice cut or the length limit.
    - **Methods.**
      - `pop`, `shift` and `at` reject registered mutable external identities. The removed Array of `splice!` keeps such an identity as inert data until export.
      - Sorting fewer than two defined values never validates or calls the comparator, and keeps hole order and flags.
      - `compareExported` rejects thenables and non-numbers. `sortRecords` catches only the exact comparator failure.
      - Finite `flat` depth counts physical cycles, keeping exact low bits for depths beyond 2^53. Unlimited depth detects logical identity cycles.
    - **Search and preparation.**
      - `includes` queues pending candidates so a ready match wins.
      - A Proxy throw on a sparse prefix checks absence and narrows against a later bound.
      - Argument preparation runs before `assembleExternalSnapshot`.

### 8.3 Mechanical migration checklist

This list is Gemini's; phase 6 verifies it.

- **Source-anchored instrumentation.** Migrate the anchors and keep every assertion and witness in:
  - test/trace-runtime.js
  - test/fixtures/internal-stage-failure.js
  - test/experiments/array-splice-work.mjs
  - test/fixtures/array-enumeration-work.js
  - test/fixtures/array-flat-work.mjs
  - test/fixtures/array-history-depth.mjs
  - test/fixtures/array-pending-history.mjs
  - test/fixtures/array-region-memory.mjs
  - test/fixtures/array-review-work.mjs
  - test/fixtures/ownership-work.js
  - test/fixtures/completed-work-retention.js
  - test/fixtures/length-fork-work.js
  - test/support.js (`lengthNotificationCount`)
  - test/safeguards/registry.mjs
- **External readers of rope children.** The surviving readers move to the rewritten rope's accessor (§5.15): language-conversion.js `captureJoinParts`, and the extracted sort preparation's `sortCapturedEntries` and `tiedSortRuns`. The other readers are deleted with their modules, and their rewrites read through the engine:
  - array-flat-stream.js
  - array-interval.js `uncertainCopy` and `attachIntervalPartition`
  - array-occurrences.js
  - array-region.js `observeMembership`
- **`MAX_COUNT`.** array-width.js imports it from array-layout.js, and 12 source files use it. It goes with the second limit (§10.5 item 3, revised on 8 December). Define the native limit with the extracted width arithmetic, or the import-direction guardrail (§5.11) fails.
- **Length instrumentation.** `4f2bdd6` ported the white-box tests of `LengthState`, with changed claims (§10.3). The branch starts from the tests of the recorded freeze revision (§10.3), not `4f2bdd6`'s; phase 6 replaces each white-box claim with one of equal strength against the engine. test/runtime-loaders.test.js expects that muting `__countLengthNode` fails with "Length work instrumentation must count an active refresh". Keep an equivalent instrumentation contract, or update the test with a stated reason.
- **`placementPresent`.** Audit its Array consumers (spec §10).
- **Kernel evidence sites.** Move these to the one evidence form (§5.9), keeping every test that reaches them:
  - error-evidence.js facets and wrappers
  - invocation.js:60–68, the per-method output routing and mode rule
  - property-versions.js `arrayIndexEvidence`
  - observations.js `inspectArrayRange`
  - language-conversion.js join evidence
  - enter.js push-only prefix evidence
- **Window storage in kernel modules.** parent-placements.js records suffix keys counted from the end, and refcounts.js counts a window's compound Error as one Error and Promise contribution of its Array. The AGENTS.md sections listed in the window doc's §9 change with them (§5.9, §5.12).

## 9. Risks and stop rules

| Risk | Mitigation |
| --- | --- |
| The contract asks more than a uniform engine can give | Phase 2 contract-cost table with witnesses; decide before code. |
| Kernel integration surprises | Phase 3 spike with a two-output mutator; the adapter is the only publication point. |
| Gate A cannot decide within its time box | The essentials are named in advance and the spike must show them itself. A local failure or unfinished coverage gets one window of at most half the time box; anything more goes to you (§10.6). |
| The extracted rope balancing or the rewired width index is slower under the new summaries or wiring | E7 measures both against the originals in phase 2, and the cause is fixed before phase 4 builds on them (§5.14). |
| Carried-forward pilot code is below production quality | It is written to the §5.11 guardrails and work rules from phase 2, and the phase 3 code review rewrites any part below the bar. L1, fault injection and the independent audits stay (Codex). |
| The engine grows into the kernel's rules | It owns selection only; copy-on-write, host calls, publication mechanics and graph Error collection stay in the kernel (§1, §5.8; Codex). |
| Sibling-independent publication regresses to an ordered stream | Range reports decided spans in any order; publication is per span, and the `[pending, child]` case is a catalogue witness (§5.5). |
| A rewrite loses a hard-won detail or measured behavior | §5.15 names each rewrite's reference and its details; phase 0 extends the lists; an original is deleted only after its replacement passes tests for every listed detail and matches its measured workload. Tuned self-contained algorithms are extracted, not rewritten. |
| Extraction carries the old structure into the engine | Only algorithms with no structural complaint are extracted; their wiring is rewritten (§5.15). |
| Coordinate expressions grow with history | Composed maps keep a fixed size and compose associatively (§5.4); phase 2 gives the work argument. |
| Interval bounds lose a real early answer | Phase 0 lists every catalogue case where they answer later than exactness; a real program brings item 7 back to you (§10.5.7). |
| A rule bug shared by L1 and L2 | L0 on small programs; route equivalence and the incumbent differential at scale (§6). |
| Shadow mode changes host effects | The evaluator never calls host code; the adapter performs each host control once (§5.9). |
| Parity passes while collapse or an index is wrong | L1 runs over the issued uncollapsed graph with linear scans, never over L2's collapsed graph; lowering reads neither control states nor L2 state, and shadow mode freezes issued nodes (§5.1, §5.11, §6). |
| Shadow mode hides a leak, because it keeps every issued node | The heap check runs with shadow mode off (§6). |
| Second-system effect | Budgets; node and question kinds fixed in the design, with every change justified in writing and reported (§10.8); guardrails. |
| Cascada work waits on the rewrite | The public API does not change, and main keeps the frozen core. |
| Losing hard-won cases | The phase 0 catalogue, §8.2, and the cutover gate. |
| Main keeps known slow answers for months | The freeze still fixes hangs that remain after settlement. Only progress gaps wait for cutover. |

**Stop and re-plan if:**

- L1 needs a method-specific special case for a required reduction;
- L2 cannot match L1 within budget on a canonical workload;
- composed maps cannot keep a fixed size and compose associatively within the work bounds;
- the adapter needs more than a handful of route-specific exceptions;
- the spike cannot delete the superseded projections on its own routes.

## 10. Decisions for you

**Approved, 6 December 2026.** You approved §10.1 and §10.2 with the standing instruction below. That authorizes phases 0–3: the freeze with the `flat` fix on main, the catalogue, L0, the design with its pilot evaluator, and the Gate A spike. It does not commit you to the full rewrite, which is Gate A's decision (§10.6).

**Your direction, 6–7 December 2026: do it right.** Rewrite where that gives better results, put in the effort to improve things, and take no shortcuts. Resources are still finite: time and budget remain limits, requests for more come to you, and contract changes need your decision. Whether to rewrite or extract a piece of code is decided by reading it and its history; a competent rewrite that borrows the good parts usually wins. Experiments are run only where reading cannot settle a question, typically between different approaches, and the best result wins (§5.15). You also asked to be shown contract rules whose cost looks out of proportion to their use, including ones you approved earlier (§10.5).

**Standing instruction: preserve the current public contract (Codex, Gemini).** Required answers stay required, permitted answers stay permitted, and an early answer the incumbent already gives is not dropped without your approval (§5.13). Implementation choices are delegated (§10.8). Agents bring you only:

- genuine contract disputes (§10.4);
- proposed changes to what callers receive or how long they may wait, each with a concrete program and a measured or estimated saving, including rules whose cost looks out of proportion to their use (§10.5);
- requests for more time or budget;
- the Gate A recommendation (§10.6).

The shared rules of §11 carry this instruction into every prompt.

1. **Direction.** Approve the oracle-first design, the pilot evaluator and the Gate A spike now. The decision to fund the full rewrite comes at Gate A, once the spike shows whether the design works through the real kernel (§10.6; Codex). Approved on 6 December with an extraction arm as well; on 7 December you agreed to drop that arm, because reading the code settles it (§3).
2. **Freeze policy on main.** Fix fatal errors, wrong values, lost effects, and hangs that remain after every input has settled. Also fix the narrow case Codex asked for: a required answer that waits forever on an input it does not depend on under the irrelevant-argument rule (AGENTS.md, Errors). For example, `[1].indexOf(2, neverSettling)` must return −1. In production such a wait is a permanent hang, not a slow answer. Every other answer that waits only while an input is held becomes a catalogue case, even when it is already decidable from the settled inputs. Each fix on main lands with a regression case. Before phase 3, record one revision of main that includes every freeze fix landed so far. The spike branch starts from it, and Part B's baseline metrics use it (Codex). Fixes that land during the time box wait for Gate A. Afterwards, merge main into `array-engine` after each fix, so an extracted module carries it and its case joins the catalogue. The first known instance is the finite cyclic `flat` crash (§5.6). Its fix keeps the exact count, saturating at 2^53 − 1, and the representable prefix; past the native limit every position reads one shared Error, the `flat` call's capacity Error together with the Errors of the values past the limit, such as P in `B = [B, P]` (§10.5.3; item 5, D12). It may add the Errors of settled values that also occur in the prefix, which affects only attribution, but never a pending one, which would make tail reads wait for it, perhaps forever. Other incumbent routes keep their per-position causes until cutover; the catalogue records the new rule and marks those differences as adjudicated. The algorithm is the implementer's choice (§10.8). Fix it now, as a separate task on main that does not block Prompt 0: a process crash on valid input is reason enough (Codex). Gemini offered deferring it to a catalogue case. How much of the fix the rewrite can reuse remains open; E10 compares against the fixed expander either way. A Promise waiting on an input the answer genuinely requires remains valid under this policy. Approved, with the fix now.
3. **Branch baseline (delegated; no decision needed, Codex).** Branch from the freeze revision recorded under §10.2: `12d6ef4` plus the freeze fixes landed by then, with all of its Array tests intact (1,976 at `12d6ef4`). `4f2bdd6` is a reference, not the baseline (Gemini). Its source changes remove `LengthState` and rewire width, and the rewrite replaces both, so applying it first would mean reviewing weakened tests for code that is then deleted. It stays the reference for merging length into width (§5.15). If extraction wins Gate A, apply it then, with this review: in test/array-length.test.js it changed the claims of two tests ("one notification per source" became "independent bounds"), removed two and added one; Codex counted 1,973 Array tests passing on that tree against 1,976 on `12d6ef4`. Each changed assertion needs a replacement of equal strength, or the original stays.
4. **Spec disputes.** You adjudicate each one L0 exposes, from its smallest program. Record them in `docs/array-engine-decisions.md`.
5. **Contract cost, in phase 2.** Default: every item keeps its current contract (the standing instruction above). Phase 2 still prices each item with its witness, cost and options. An item comes to you only when a concrete program shows an ambiguity, or a measured saving justifies changing what callers receive or how long they may wait; you then choose keep, demote to "may wait", or drop (Codex, Gemini). Items 1, 2, 3, 5 and 6 were decided on 7 December. Item 4 waits for phase 0's check (E6). Item 7's interval bounds are the default since v33, and phase 0's signed-slice check can still bring it back to you. Beyond these, agents bring you any rule whose cost looks out of proportion to its use, with a simpler alternative (prompt 1, item 4). Seeded items:
   1. Boolean answers across pending receivers. **Decided: keep (7 December).** They become cheap with the Promise-to-node registry, which is the existing `_pendingErrorEvidence` (§5.9).
   2. The erasure bound for `toSpliced`, `splice`, `fill`, `pop` and `shift`. **Decided: required for these five as well as `with` (7 December)**, through the generic counting rule of §5.6. If that rule needs a very high cost for one of them, that method comes back to you with the measurement.
   3. Per-slot capacity causes in streaming modes. **Decided: one tail Error (7 December).** Positions past the native limit hold no data, as today, and every one reads the same Error: the tail cause of the first input that brings a tail into the output, otherwise the producing operation's capacity Error, together with the Errors of every value past the limit (item 5, D12, which keeps them by reference under D10). Inheriting the tail, and reusing its Error when nothing new moves past the limit, means an operation that writes nothing retags no tail position, so no identity write is added. Positions moved out of the tail, for example by `reverse`, become structural Errors holding that Error; prefix positions moved past the limit join the tail, and their Errors join its Error. A streaming mutator still reports its own capacity failure in its direct result when it moves a position below the limit past it. This revises iterate-plan.md's streaming capacity revision (its tail-cause rules), docs/data-limitations.md:351 and the tests that pin per-position causes, such as test/array-capacity-layout.test.js:906; prompt 1 applies the revision. It also simplifies the `flat` fix (§5.6, §10.2). **Revised on 8 December (your decision): counts past the native limit are not kept.** An Array that reaches 2^32 − 1 elements is a much bigger problem than an exact count can help with. In every outcome whose count passes the limit, the cells below the limit stay and the rest is the tail, a window at the limit holding the Error above (item 5, D1, D12). `length` and the other answers that depend only on the count read its cause (item 5, D2). The second limit, `MAX_COUNT` (2^53 − 1), goes with its rules: concat saturation and `push!` at that limit, cap-aware sums and exact counts past the native limit; `MAX_COUNT` appears in 12 source files. As for any window, an earlier window merges with the tail (D16), and repair truncates to the cells below the limit (D3), where today only shrinking removes a tail. Only Arrays past the limit lose facts: `pop`, `shift` and `reverse` there lose what an exact count kept, such as the last cell below the limit after a `pop`, and positions moved out of the tail stay in the window instead of becoming Error cells. Prompt 1 also removes iterate-plan.md's "Maximum logical count" section and the `Number.MAX_SAFE_INTEGER` sentence of docs/data-limitations.md:351, and revises the tests that pin exact counts past the native limit, in test/array-capacity-layout.test.js, test/array-flat-stream.test.js, test/array-length.test.js, test/array-structural-work.test.js and test/generated-settings.js. The `flat` expander and E10 no longer count past the limit.
   4. Rank bounds for Unordered insertions under pending structural controls. Guaranteed membership stays required, and it needs no ranks. In Unordered mode on `["A","B"].splice!(held, 0, "X")`, `includes("X")` is true at once, because the unrestricted search skips ranks (array-occurrences.js:56), while `includes("X", 1)` and `indexOf("X")` wait (Codex, reproduced). Price only what the ranks serve: bounded searches and bounded cursor admission. In Unordered mode on the same receiver, a cursor with `windowEnd: 2` delivers A before the start settles, while one with `windowEnd: 1` waits and then delivers X if the start is 0; Complete and Sequential wait in both (Codex, reproduced). If E6 (§5.14) confirms that, demoting their early answers removes array-insertion-ranks.js (316 lines) from the extracted indexes, while final values, modes and Errors stay unchanged. Gemini's estimate of 600–800 lines priced the whole membership rule; phase 0 re-prices these consumers alone.
   5. Sequential positional flags. **Decided (7 December): one uncertainty window, in Sequential and Complete.** A failure that makes a count unknowable leaves one window, and an Array has at most one. There is a known prefix before it, readable from the front, and a known suffix after it, readable only from the end; `reverse` swaps them. [array-sequential-window.md](array-sequential-window.md) gives the rules for every method, checked by a possible-worlds model, and its §10 holds the one full text of each decision, with its reasons, costs and later corrections. This list only names them:
      - **D1** (7 December): one window, always of unknown width; a failure that leaves the count known makes Error cells. It replaces the positional flags of failed Array controls, while kernel path and scope failures still flag their placement.
      - **D2** (7 December; refined 8 December): the window stores no cells; one compound Error holds every Error inside it. A read reports the Errors its answer depends on: a position read returns the compound Error with the Errors of the known cells that may sit there, as a one-cell copy and `pop` do, and an answer that depends only on the width, such as `length`, returns the window's cause without waiting for absorbed values.
      - **D3** (7 December): repair truncates to the prefix.
      - **D4** (7 December; restored in v29): Unordered reads the prefix, then one Error cell holding the compound Error and the dropped suffix's Errors.
      - **D5** (7 December; revised by D15 and D16): the coarse rules and their remaining losses are accepted.
      - **D6** (7 December): today's whole-Array cases on an existing Array become a window or Error cells in Sequential.
      - **D7** (7 December): Unordered turns them into Error cells.
      - **D8** (7 December, on your argument): Complete uses the Sequential rules and differs only in pacing: it hands out a whole Array once its layout is decided.
      - **D9** (7 December, your rule): no Error is lost, in any mode.
      - **D10** (7 December, your rule; clarified 8 December): one Error per origin; each operation creates at most one new Error, its cause, and every cell it makes uncertain holds that cause with the Errors of its own possible values, never its siblings'.
      - **D11** (decided by Claude; you agreed on 8 December): a missing contribution of unknown count leaves a window in Sequential and Complete, and one marker in Unordered.
      - **D12** (decided by Claude; you agreed on 8 December, and confirmed after D10's correction that the tail stays one compound Error, like the window): the capacity tail's one Error also holds the Errors of the values past the limit. Revised on 8 December (your decision): counts past the native limit are not kept, so the tail is a window at the limit (item 3).
      - **D13** (8 December; the capacity tail clause agreed the same day, on Claude's recommendation): iteration delivers every one-slot Error as an Error item, in every mode; only a window or the capacity tail stops a loop.
      - **D14** (8 December): a Complete loop over a window or the capacity tail runs no body and fails with the window's cause as soon as it is certain.
      - **D15** (8 December, your proposal): a write or edit at a position that certainly exists keeps its value.
      - **D16** (8 December, adopted from Claude's review): the prefix and the suffix count the least length; calls that write nothing, and a sort with fewer than two sortable values, change nothing whatever their arguments.
      - **Reads and writes reach any position, in every mode** (you confirmed it on 8 December): a read answers as soon as every outcome agrees, and only handing out the whole Array and iteration depend on the mode.
      - **Storage, sharing and modes** (you agreed on 8 December): window doc §3.6 and plan §5.2 and §5.9.

      Item 5 also revises this plan's rows that state the old rules: the §5.2 tables and nodes, §5.3's overlay, §5.6's design-killer cases and §7.1's pilots, all updated in v28 to v35, with a sixth pilot for the window. Prompt 1 confirms the revised answers with L0. Later work, not in this rewrite: a compound Error whose children may still be pending, so a read inside a window fails at once while the details resolve.
   6. Huge finite cyclic `flat` depth (Gemini). **Decided: keep the current behavior (7 December).** Cycles come only from host data, through import or a managed method's receiver, and Cascada writes copy rather than mutate them, so `flat` always sees a fixed graph. With item 3's tail, a window whose count is not kept since 8 December, the expander needs only the cells below the limit, whether the count passes it, and the Errors past the limit (item 5, D12). Codex's alternative, the Infinity back-edge rule at positive depth, would change ordinary shallow results: `A = [A, A]` with `flat(1)` matches native JavaScript today, and `c = [c]` flattened at 1e300 keeps `c` in all three modes. After Gate A, E10 tries a closed form that preserves behavior (§5.14).
   7. Exactness across several signed slices over a pending base length (Gemini). Keep exactness within one Edit and along affine and monotone chains (`concat`, `push`, `unshift`, `reverse`, at most one signed slice), and answer chains of two or more signed slices over a pending length with interval bounds. Only those chains would wait for the length, as `slice(-3).slice(0,2).slice(-1)` would; single slices, `concat → toReversed → at(0)`, `with` and settled runs stay unchanged. It removes the breakpoint lists and the grouping problem (§5.4; Gemini). Phase 0 checks whether any spec example or test beyond the synthetic counterexamples needs exactness. Item 5 narrows what exactness buys: in Sequential and Complete a position that depends on the pending length waits anyway, because a failed length makes it a window cell, so exactness across two or more signed slices helps only `hasError`-true proofs and proofs that every outcome selects the same placement. Unordered's fallbacks keep positions known after failure, so it gains more. Cascada scripts almost never use `splice` or `toSpliced`. **Your preference (8 December): interval bounds, with ErrorBound's every-candidate check** (§5.6, Point candidates), because `hasError` and a Complete loop's failure must answer as early as possible. Front positions past a window's prefix obstruct, since every front read there returns the window's Error. For the same reason, an answer that a position does not exist waits while a window is possible (§5.2, Shape and the window). **The default since v33 (8 December; you agreed that the composition machinery is unnecessary).** §5.4 uses interval bounds across Edits from the start, with no breakpoint lists, composition barrier or grouping rule, and E9 is dropped. Phase 0 lists every catalogue case where interval bounds answer later than exactness, in every mode. If any is a real program, item 7 comes back to you with it. v34 states the exactness criterion precisely: at most one breakpoint, counting every clamp against a pending length, not only signed slices (§5.4).
6. **Gate A, at the end of phase 3.** From the spike report you choose to continue, revise the design or stop. Gate A tests whether the new design works through the real kernel; it is not a race against extraction, which reading the code settled (§3). The rule (prompt 3, Part B; Codex) fails the spike on any correctness failure on an obligation it ran: a lost mutation or effect, a changed older snapshot, a premature or wrong answer, or a fatal. Unreached obligations are reported as unfinished, not as failures. The spike passes when it shows the essentials itself (the minimal replay printing `true true`, the three-mode `splice!` control, and one two-output mutator publishing both outputs), reaches every pilot obligation, and loses no early answer the incumbent gives unless adjudicated (§5.13). The report classifies each failure as local, meaning fixable without changing a node or question kind and shown with its fix, or as a design problem. Local failures, and unfinished coverage where everything that ran passed, get one window of at most half the time box, after which the rule is applied again; more time is your call. A design problem comes to you: revise the affected part of the design in phase 2, or stop and keep the incumbent. If the spike passes, its evaluator and adapter are carried forward after the phase 3 code review (§5.15). E7 decides nothing here; E10 compares approaches after Gate A. Phase 2 ends by proposing the time box, which you approve (Codex); you may also set it earlier (Gemini).
7. **Integration and cutover (the default if you continue at Gate A; no decision before Prompt 0).** All families at once on the branch with early answers live, locating failures by layer (§5.9); main switches once the audits pass. Codex and Gemini agree. Gemini earlier preferred integrating every family with early answers off and enabling families one at a time, and has withdrawn that; it would hide the progress regressions the rewrite exists to remove. v5 also drops the `Await` switch v4 kept for bisecting, because the layers already locate each failure and the switch added a fourth evaluation semantics with its own deadlock rules.
8. **Delegated to the implementer (Codex, Gemini).** Each choice below is recorded in `docs/array-engine-design.md` with its reason and reported to you; none waits for you, as long as the public contract holds:
   - experiment outcomes under their written rules (§5.14), including restoring or removing a node or question kind. Where a rule is ambiguous or cannot be applied and every option preserves behavior and fits the agreed budget, the implementer chooses from the evidence, records why and proceeds. It comes to you only if the choice would change what callers receive, how long they may wait, or what the work costs (Codex);
   - any other node or question kind change, with a written justification (§5.12);
   - internal algorithms such as the rank index, the `flat` cycle algorithm and the representation of composed maps, decided from the oracle, regressions and work measurements (AGENTS.md: implementation choices);
   - the branch baseline (§10.3);
   - the phase 4 precision report, which is informational once the acceptance criteria pass;
   - marking `docs/array-rewrite-plan-codex.md` and `docs/array-rewrite-plan-gemini.md` superseded, once prompt 2 has copied their tables and their remaining references are checked. `docs/array-architecture-audit.md` stays.

## 11. Goal prompts

Each prompt is self-contained. Every prompt assumes these shared rules.

> **Shared rules.** Read AGENTS.md, docs/array-method-specification.md, iterate-plan.md, poison-policy-plan.md, docs/array-rewrite-plan-claude.md and docs/array-sequential-window.md first. Work only on the branch the prompt names. Main follows the freeze policy in plan §10.2. Never weaken or delete an existing test to make progress; the one exception is Prompt 1's contract revision, which updates the tests that pin rules the user revised (plan §10.5), each change listed for the user's review. Bring any contract ambiguity to the user as the smallest program, the competing observable outcomes and the clauses involved; do not guess. Preserve the current public contract. Decide implementation choices yourself from the oracle, the tests and the measurements, and record each with its reason (plan §10.8). Bring the user only contract disputes, proposed changes to what callers receive or how long they may wait (each with a concrete program and a measured or estimated saving, including rules whose cost looks out of proportion to their use), requests for more time or budget, and the Gate A recommendation. Record decisions in docs/array-engine-decisions.md. Report the exact commit, commands, seeds and counts behind every claim.

### Prompt 0: freeze and harvest

```text
GOAL: Capture every hard-learned Array behavior as implementation-independent programs, and inventory the old code's special handling, so the rewrite cannot lose either. Do not change src/.

1. Define a program format under test/array-cases/:
   - initial Arrays: labeled payloads, holes, present undefined, own flags from kernel path and scope failures (item 5 removes the flag over a structural Error, D1), structural markers, aliases;
   - the Chain mode;
   - ordered commands: method and args as literals or control ids, mutation or observation;
   - controls: ready value, rejected, pending through a manual resolver, or a synchronous custom thenable; a settlement schedule that can include "never";
   - checkpoints at issuance (before any microtask), after each synchronous callback, and after given deliveries once microtasks drain. Each lists observations: value with holes, length, hasError, getErrors kinds and causes, data after repair, identity change, host effects, and pending versus settled. Label each observation must-progress, must-wait or may-wait, citing its clause.
2. Harvest cases from:
   (a) every example in docs/array-method-specification.md, iterate-plan.md, poison-policy-plan.md, docs/array-view.md, docs/work-bounds.md and docs/array-sequential-window.md; the last states the contract as plan §10.5 item 5 revises it, so record the incumbent's differing answers as adjudicated differences;
   (b) the 78 families and regression routes in docs/array-iteration-retrospective.md, plus docs/array-interaction-audit.md and docs/array-structural-*.md;
   (c) each entry of test/safeguards/registry.mjs, keeping its guards sentence and witness test names;
   (d) the witnesses and report-*.md files in every audit folder of the git ref refs/snapshots/array-audits (plan header; extract it with git archive);
   (e) the three experiments test/experiments/array-architecture-audit.mjs, array-selection-model.mjs and array-sparse-selection-audit.mjs, keeping their required and permitted labels;
   (f) the design-killer table in plan §5.6 and the pilot programs in plan §7.1;
   (g) the invariant list in plan §8.2: verify each item against src/ at 12d6ef4, record its code location, and give it a case or mark it wrong.
   Tag each case with its source and the clause it exercises.
3. Add the route-equivalence sets of plan §6 as cases whose answers must agree, each with its named observation, preconditions and agreement level (every checkpoint, or final answers until the length is ready).
4. Write a runner that executes cases through the public kernel API on the current runtime. Record the incumbent's answer at every checkpoint, including the waits it gets right. Record failures as known; do not fix them. Run a case that can crash or exhaust memory, such as the huge-depth flat case of plan §5.6, in a child process with a heap limit and a timeout, as test/array-flat.test.js:26 does, and record a crash as a known failure; give each such case a small equivalent for the oracle checks.
5. Write a special-handling inventory of src/array-*.js, src/iterate.js, the Array parts of src/error-evidence.js and the Array-shaped evidence sites in kernel modules (plan §5.9, §8.3). For each special case record: operation and reader, rule and source location, expected result, covering case, and a mark (share, keep specialized, remove, open). Then check the reference lists of plan §5.15 against the code: give each listed detail its source location, mark any that are wrong, and add every hard-won detail the inventory finds in a component marked rewrite.
6. Write test/array-cases/INVARIANTS.md: the deduplicated guards sentences, grouped by fact kind (spec §2) × producer method × consumer question.
7. Answer the phase 0 checks of plan §5.14 from the code at 12d6ef4: E5, whether a positional flag (including one with a pending cause) is the placement version's own failure status; E6, every consumer of the rank bounds in src/array-insertion-ranks.js, and the lines and early answers of CutBlock's removal-aware upper bound (probe40). Also list every caller of the array-remap index carriers and every method-dependent decision in copyPhysicalArray and sliceOutput (plan §5.12), and list every catalogue case, in every mode, where interval bounds for chains with two or more breakpoints over a pending length answer later than exactness, and whether any spec example or test beyond the synthetic counterexamples needs that exactness (plan §5.4, §10.5.7).

DONE WHEN: every spec example, safeguard, retrospective family, audit witness and experiment maps to at least one case or has a written reason; every §8.2 item is verified or marked wrong; the runner reports per-checkpoint incumbent answers; the inventory and INVARIANTS.md exist; every §5.15 reference detail has a source location; E5 and E6 have answers with code locations; src/ is unchanged.
REPORT: case counts by source and clause, incumbent failures, uncovered clauses, §8.2 items found wrong, and details added to or removed from the §5.15 reference lists.
```

### Prompt 1: L0 executable contract

```text
GOAL: Implement the Array contract as a possible-worlds oracle (L0). For any small program and checkpoint it returns, for each observation, either the value all still-possible worlds agree on or "undetermined".

1. Build a pure model under test/reference/array-worlds/, independent of src/. Start from test/experiments/array-selection-model.mjs. Model:
   - leaves as plan §5.3 defines them: underlying occupant, overlay flag, payload availability, with an undecided leaf as a set of complete candidate leaves tied to its selector; then length;
   - all 22 controlled methods; indexed writes, deletes and length writes; repair; the three Chain modes;
   - failure fallbacks (spec §3–§4, poison-policy §2) as revised by plan §10.5 item 5: the window and Error cells in Sequential and Complete, the fallbacks and Error cells in Unordered, Unordered's reading of a received window as its prefix and one Error cell (D4), writes and edits past the prefix (D15), the least length, with `flat`'s bound, and calls that write nothing (D16), Error items and the stops at a window or the capacity tail in iteration (D13, D14), open appends with missing contributions (D11), and the shared tail Error (D12); values that make a call invalid, which still fail the receiver or the copy as a whole: an invalid `length` value or key, an out-of-range `with` index (probe37);
   - capacity with an injectable native limit, checked per output, where the positions past it form the tail window and `length` reads its cause (plan §10.5 item 3, revised on 8 December); dense versus sparse;
   - write-based identity (spec §5–§6) and prescribed writes;
   - removed results and scalar results;
   - search, at and join results, and intrinsic Error sharing (spec §2);
   - sort, with its comparator irrelevant below two sortable values (spec §7), and flat, including cycles and failed depth.
2. Give controls finite domains: every normalized value reachable from the captured lengths, plus failure. Enumerate worlds with pruning. Make settlement order a parameter and check that observations do not depend on it. For every "undetermined" observation, print two completions that differ on it.
3. Validate:
   (a) healthy worlds against native Arrays on at least 1M random sparse and aliased mappings;
   (b) all-ready programs against the current runtime on at least 10k generated programs;
   (c) every case in test/array-cases;
   (d) the labels of the three Codex experiments: L0 must find a unanimous answer for every checkpoint they mark required, and the expected answer must match. Every answer they record as correctly held must stay undetermined, unless a decided revision (plan §10.5) determines it; list each such answer as adjudicated.
   (e) item 5's window checker, probe24-seqwindow.mjs in the plan's archive (plan header), on its own domain of labeled values without holes or undefined: every rule of D1–D16 it encodes must agree with L0.
   List each disagreement with its clause and the competing outcomes, for the user to adjudicate.
   Power check by mutation: break 10 model rules one at a time and show that some check fails for each.
4. Contract revisions and cost review. Before encoding capacity and failure fallbacks, apply the contract revisions decided in plan §10.5 to iterate-plan.md, poison-policy-plan.md, docs/data-limitations.md, docs/array-method-specification.md, the AGENTS.md sentences they contradict, the plan's own rows that state the old rules, and the tests that pin the old rules (docs/array-sequential-window.md §9 lists item 5's), as one separate change for the user to review. L0 encodes the revised rules, and check (b) treats the incumbent's old behavior on them as adjudicated differences. While encoding each rule, list any rule whose implementation cost looks out of proportion to its use: a rare case that forces per-position or per-history state, a separate index or a special route. For each, give its smallest program, what it costs and a simpler alternative; the user decides (plan §10.5).

DONE WHEN: the decided contract revisions are applied and reviewed; (a), (b), (d) and (e) show zero unexplained differences; every disagreement is adjudicated and logged; the cost-review list is delivered; the power check passes; a depth-3 program over all worlds runs in under 1 s.
REPORT: model size; coverage per method × mode × failure kind; the adjudication list; the cost-review list.
```

### Prompt 2: engine design and pilot evaluator

```text
GOAL: Write docs/array-engine-design.md, a complete design for one Array evaluation engine following plan §5, and prove it feasible with the pilot evaluator and work arguments. The pilot evaluator is production code from the start: later phases extend it in place rather than rewrite it.

The design must answer:
1. Nodes: the three channels, and whether Validity can leave the engine, since under item 5 its only sources are kernel root, ancestor and scope failures, a pending or invalid length value, key or `with` index, and a failed call's direct result (plan §5.2). Start from this hypothesis (Gemini): today every pending length value, key and `with` index makes every read of the receiver or copy wait, in every mode (probe37), so keeping those waits in the kernel and checking `with`'s index on its own copy node loses no incumbent answer and leaves Shape and Content as the only channels. Confirm it against every source, including direct results; each node kind; pieces, including the Window piece and the Repeat runs of synthesized leaves that hold Error cells and the capacity tail (plan §5.2); the lowering of every method, including indexed writes, deletes and length writes; mode fallbacks; prescribed writes and identity; direct and removed results.
2. A per-method specification row, for success and for each failure alternative of all 22 methods and the nine mutation forms. Columns: input capture, spatial effect, occurrence effect, failure and control, publication and completion. Cover every obligation in the "Trace by operation family" table of docs/array-architecture-audit.md and in the method porting table of docs/array-rewrite-plan-codex.md. Copy both tables into the design document first, so it does not depend on plans that may be retired.
3. Coordinates: the exact single-edit procedure; exact composition for chains with at most one breakpoint, counting every clamp against a pending length; interval bounds beyond (plan §5.4, §10.5.7), in a representation of fixed size that composes associatively and switches from exact to interval at the same point under every grouping and settlement order, with its work argument. For every required reduction in spec §2–§10, name the rule that delivers it.
4. Leaf fields and the generated observer table (plan §5.3). Leaves reference placement versions and copy none of their facts. Also the representation of item 5's Errors (D10): how a window and its Error cells publish their compound Errors, cells with equal sets sharing one and a larger set referring to a smaller one it contains, each flattened into a leaf-only compound Error once, when first read. Also how a window's compound Error counts in its Array's Error and Promise summaries (plan §5.9). The structure keeps the window's causes apart from its members, because an answer that depends only on the width returns the causes, and a position read returns the compound Error with the known cells that may sit there (D2, refined on 8 December; window doc §3.3).
5. Every question kind of plan §5.5 (Shape, Range, Members, ErrorBound; Point starts as a one-slot Range, E1): definition, a rule for every node kind (fill the node × question matrix), completion rule, blocker set, may-sets per channel, and mode differences. Show how publication, exact Error collection, search, text and the cursor map onto these kinds (plan §5.5): Range answers are compressed decided spans in any order with an ordered view; publication is per decided span and sibling-independent; getErrors uses Members and ErrorBound and can finish before any position is decided. For each client, check that its mapping reproduces every early answer the incumbent recorded in phase 0, or adjudicate the difference. Share structural facts and wakeups only; observer-specific answers stay with their clients (plan §5.5).
6. ErrorBound: the plan §5.6 rules with soundness arguments, including lo and hi on restricted ranges, the breakpoint cap, how a window outcome counts (plan §5.6), and answers to every design-killer case.
7. Incremental evaluation: parking, waking, resuming, sharing and threshold questions, ordered against FIFO continuations and synchronous re-entry (AGENTS.md Promise Continuations). Ready answers return synchronously at issuance. The evaluator is one pure function; L1 is that function over the issued uncollapsed graph, with linear-scan providers and none of these mechanisms, and L2 must give its answers. Show that lowering reads no control state and no L2 state, and how predecessor references resolve in each mode (plan §5.1).
8. Collapse and composition, with a work argument and expected counters for each canonical workload:
   - history depth 5000 in all phases and settlement orders;
   - non-monotone signed-slice chains such as a.slice(-16,16).slice(-6,6).slice(-2,2).slice(0,1), whose composed maps keep a fixed size;
   - H historical point readers with reverse settlement, suffix and mixed shapes;
   - concat chains with early hasError;
   - an open concat with crops at both ends;
   - fill and copyWithin histories with pending payloads and selectors;
   - a repeated [E,F] prefix under copyWithin(0, p, N);
   - pending-start splice chains at the front and end;
   - reverse! mixed with splice!(-1, k);
   - N shift!/pop! over N pending payloads;
   - repeated s = s.concat(s);
   - a lookup followed by appends on both sides, counting width blocks per version (plan §5.15);
   - windowed Arrays: N writes past the prefix over a large suffix (D15), m failures merging into one window followed by reads (D10's O(m)), a loop pushing N items onto a windowed Array, N `push!` and `pop!` on a windowed Array whose suffix cells are shared with another Array, where no suffix key is rewritten and a write through either Array still copies the shared cell first, and an assignment far past a window, which stores one Error run, not one entry per cell (plan §5.9);
   - sparse length 2**32-1;
   - the 120/240/480 historical lookup workloads;
   - 100k dense ready copies;
   - a ready Range over N slots of Proxy-backed managed storage, counting trampoline rounds and trap calls (plan §5.9);
   - finite cyclic flat: A = [B], B = [A, A] at depth 53, and A = [A, B] with B = [B, 1] or B = [B, P] at depths 53, 1e5, 1e6 and 1e300, where work must not grow in proportion to depth, every position past the native limit reads the one shared tail Error, and `length` reads its cause (plan §5.6, §10.5.3); the large depths run in a child process;
   - loops over Error runs: exact body counts with a small injected native limit, where the Error cells and markers below the limit are items and the tail ends the loop as a window does, in each mode (D13, D14), and one item taken from a long run of Error cells or markers below the limit before the cursor closes, in bounded work with the run released (Codex);
   - each quadratic or fatal case found by the audits.
9. Retention per channel, and its interaction with leases, copy-on-write and pending publication. Copy-on-write stays a kernel decision. Independent readers take read leases; dependencies a node holds record it as their retention parent, so unreachable cycles still retire (plan §5.8).
10. Capacity: one Capacity node per output, including outputs that keep or reduce length; position marks past the limit in every mode, Complete included (plan §10.5 item 5, D8); the virtual tail and its one shared Error (D12); both limits as parameters (plan §5.2).
11. Rewrite, extract or keep (plan §5.15): confirm or revise the decision for each component with its reason; give each extracted algorithm its new interface; for each rewrite, list the reference details it must reproduce and the test for each; name the measured control each structure must keep (plan §5.7).
12. The Flat and Sort nodes; the pure cycle module.
13. Cursors: occurrence identity under sharing, exactly-once Unordered delivery, admission credit, terminal status, Error items in every mode (D13), the Sequential stop at a window or the capacity tail with the loop metadata after it, the Complete loop's early failure over a certain window or tail (D14), and Unordered's reading of a window (D4) (docs/array-sequential-window.md §3.5, §4.4, §5).
14. The kernel adapter: the exact kernel functions used; the Promise-to-node registry, which is the existing _pendingErrorEvidence; the one evidence form and every kernel evidence site that goes (plan §5.9, §8.3); the rewritten entry from array-invocation with its kept kernel contracts (plan §5.15); host controls: each comparator run, conversion, getter, Proxy trap and lazy storage read, the blocker that requests it, and where the adapter performs it, including the synchronous trampoline (plan §5.9); publication of one and two outputs; gates, including those kernel transitions place at front indexes the layout cannot name yet (plan §5.9); leases; the windowed ArrayView state, with parent keys counted from the end for suffix cells and the window's compound Error in the Error summaries (plan §5.9).
15. The ready executor as a consumer of each output's Range spans through the existing descriptor copier, and its equivalence test (plan §5.9). The copier's method-name checks and its reversal, destination and cut arithmetic move to lowering, and both sliceOutput copying paths take spans (plan §5.15).
16. Guardrails (plan §5.11), deletion list, budgets and acceptance metrics (plan §5.12–§5.13).
17. A contract-cost table seeded with plan §10.5, plus every rule the uniform engine cannot meet without a special case, each with its witness, cost and options.
18. The experiments of plan §5.14: run E1, E3 and the phase 2 part of E5, and measure E7 standalone; implement window outcomes with E11's one rule, which was adopted on 8 December, with capacity in every outcome (an outcome past the native limit is its cells below the limit, then the tail window), and test it against window doc §4's rows, including §4.4's reads with the Errors each names; record each result and apply its decision rule. For E8, choose a provisional design from the host-action inventory of item 14 and the work argument; later phases test it. E10 follows Gate A. Apply each rule yourself; record a change of node or question kinds with its reason and report it. Resolve an ambiguous rule yourself from the evidence and record why, unless the choice changes what callers receive, how long they may wait or what the work costs; bring that choice to the user (plan §10.8).
19. A proposed time box for the Gate A spike, with the evidence behind it: the pilot evaluator's coverage and the adapter work the pilot programs still need (plan §10.6).

Pilot evaluator: the evaluator in src/array/, in from-scratch mode, with its question kinds over interval-valued controls. It handles every single edit and composes Edit chains, Concat included, enough for the routes of the pilot programs in plan §7.1. It never calls host code. Write it to the plan §5.11 guardrails and the work rules (worklists, no recursion over history) from the first line; phase 4 extends it to every method. Compare it with L0:
- every method the pilot routes use, at N ≤ 5;
- front and rear indexes;
- every control domain and failure;
- every design-killer case, at small depths for the huge-depth flat case;
- the pilot routes;
- two settlement orders that reach the same state.
Report exact, conservative (sound but weaker) and unsound counts. Unsound must be zero.

DONE WHEN: every question above is answered; the pilot evaluator shows zero unsound results, lists every conservative case against the required-reduction list and passes the guardrails; settlement order never changes an answer; every experiment due in phase 2 is decided and E8 has a provisional design; every client mapping reproduces the incumbent's recorded early answers or the difference is adjudicated; an independent reviewer (fresh session, review-only) finds no blocking issue; the contract-cost table is priced, with every item at its current contract unless the user approved a proposed change (plan §10.5); the Gate A time box is proposed.
```

### Prompt 3: kernel spike and Gate A

```text
GOAL: Test the design against the real kernel before building it in full, and give the user the evidence for Gate A. The spike branch, array-engine, is kept and extended in phase 4 if the user continues. Nothing is merged to main. There is no extraction arm (plan §3).

Time box: the one the user approved from phase 2's proposal (plan §10.6). When it runs out, stop and report coverage per pilot program. Work through the Gate A essentials (Part B) first, then the rest of the pilot coverage. Write the spike's code to the plan §5.11 guardrails, since it may be carried forward, but do not extend it beyond the pilot routes; Gate A decides on what was reached.

Part A, spike, on branch array-engine from the freeze revision recorded under plan §10.2:
1. Wire the phase 2 pilot evaluator through a minimal adapter: its entry rewritten from array-invocation, dispatch through the existing _pendingErrorEvidence registry, the one evidence form, Range publication, the windowed ArrayView state that pilot 6 needs (plan §5.9), host controls, the validity channel, and read leases and retention parents (plan §5.8).
2. Cover the producers and consumers of the six pilot programs in plan §7.1. Producers: concat with a held operand, push!, reverse, toReversed, slice, with, a correlated splice, copyWithin, splice! with both its receiver and its removed result, and a push-only entry with an open issuer. Consumers: at, an indexed path, length, hasError, getErrors, flat(0), join, export, iteration and repair. Methods outside these routes keep their incumbent code.
3. Delete the superseded projections for these routes: the corresponding observeArrayCallInput cases, the error-evidence Array projections, the kernel evidence sites these routes reach (plan §8.3), and capturedConcatRanges where these routes used it.
4. Verify in all three producing modes, all nine producer/receiver mode pairs where they can differ, and with fulfillment, rejection, a synchronous custom thenable, overflow and "never":
   - the acceptance column of every pilot program, including the minimal replay of plan §2 printing true true;
   - every required checkpoint of test/experiments/array-architecture-audit.mjs and test/experiments/array-sparse-selection-audit.mjs on these routes, while every answer they record as correctly held stays held;
   - the design-killer cases of plan §5.6 that use these methods, including the three-mode splice! control and the toSpliced erasure case;
   - ready answers are available at issuance, before any microtask;
   - an early reader, a newly issued reader and the final publication agree at every checkpoint;
   - GC of an excluded operand while a sibling stays pending;
   - an older capture stays unchanged;
   - evidence through the kernel: hasError(o) while o.arr!.reverse() is pending, a pending result passed through argument handoff, and a non-Array route that still proves certainPoison;
   - the publication witnesses of plan §5.9: [p].pop!() publishes length 0 at issuance, and copyWithin!(1, 0, heldEnd) after fill!("b") keeps a[1] pending;
   - the existing ordinary suites for these methods.
5. Review the spike's code against plan §5.11 and the work rules, and list any part that must be rewritten before phase 4 extends it.

Part B, report: give plan §5.13 metrics for the baseline and the spike; the pilot obligations the spike passed, failed and did not reach, listed separately; the spike's code review; and an estimate of the work left to finish the rewrite. Apply the Gate A rule:
- the spike fails on any correctness failure on an obligation it ran: a lost mutation or effect, a changed older snapshot, a premature or wrong answer, or a fatal. An obligation it did not reach is unfinished, not failed;
- it passes when it demonstrates the essentials itself (the minimal replay of plan §2 printing true true, the three-mode splice! control, and one two-output mutator publishing both its receiver and its direct result), reaches every pilot obligation, and loses no early answer the incumbent gives unless adjudicated (plan §5.13);
- classify each failure as local (fixable without changing a node or question kind; show the fix) or as a design problem. Local failures, and unfinished coverage where everything that ran passed, get one window of at most half the time box, after which the rule is applied again; more time needs the user;
- a design problem goes to the user with its smallest failing program: revise the affected part of the design in phase 2, or stop and keep the incumbent.
Recommend one; the user decides.

Part C, only if the user continues, outside the time box: run E8's four host cases (plan §5.14) through the spike's adapter: an unobserved ready sort, a throwing comparator (test/array-sort-boundaries.test.js:250), an includes hit before a throwing Proxy slot, and a search that must read that slot (test/array-search.test.js:111). Add only the lowering and clients those cases need. Record synchronous return, host call counts, failure attribution and release against the incumbent and L0.

DONE WHEN: the spike's results, metrics and a recommendation are delivered and the user's Gate A decision is recorded; if the user continued, E8's host cases are recorded.
```

### Prompt 4: L1, the complete evaluator

```text
GOAL: Extend the Gate A evaluator in src/array/ in place to every method and question kind, following the frozen docs/array-engine-design.md. Its L0 comparisons are the first tests. Rewrite only the parts the Gate A code review listed; keep plan §5.11 and the work rules (worklists, no recursion over history). Run from scratch, the evaluator is L1: it computes every question's answer and blocker set from the uncollapsed node graph as lowering built it at issuance (immutable nodes; L1 follows each predecessor cell's issued node, plan §5.1), and from the current control and placement states, using linear scans as its providers, exactly as docs/array-engine-design.md specifies, with no caching and no incrementality. Shadow mode (CASCADA_ARRAY_SHADOW=1) runs it at every checkpoint. Prompt 5 adds the incremental layer over this same code.

1. Build node graphs from the public method semantics without kernel publication; a small harness issues the operations, delivers the controls and supplies placements. Lowering reads no control state and no L2 state, so the issued nodes are the uncollapsed graph. The evaluator never calls host code: comparator results, conversions, getters, Proxy outcomes and lazy storage reads arrive as host controls (plan §5.9). Composition is exact within one Edit and for chains with at most one breakpoint, with interval bounds beyond (plan §5.4).
2. Soundness against L0: exhaustive small programs to depth 3 over all methods × modes × pending kinds × settlement orders, including "never", with both capacity limits small. L1 must never answer when L0 says undetermined, and its answers must equal L0's. Settlement orders that reach the same state must give the same answers.
3. Required progress: every must-progress case in test/array-cases, every design-killer case and every route-equivalence set. The incumbent's correct waits stay waits.
4. Precision report: the fraction of L0-unanimous facts L1 delivers, by method, question and mode, listing the conservative cases.
5. Before extending the Flat node, run experiment E10 (plan §5.14) against main's expander with its freeze fix, and record the decision in docs/array-engine-design.md.

DONE WHEN: zero soundness violations; every required case passes; the precision report has been delivered to the user; E10 is decided. Any required case L1 misses is a design bug: fix the design document first, then the code.
```

### Prompt 5: L2 production engine

```text
GOAL: Add the incremental layer to the evaluator in src/array/, making it the L2 engine. It must give L1's answers, the same evaluator run from scratch over the issued uncollapsed graph, at every checkpoint and meet the work, wakeup, stack and line budgets. Kernel integration comes in prompt 6.

1. Implement collapse, cached composition (plan §5.4's associative maps), parked and shared questions, iterative traversal and per-channel retention from the design.
2. Apply plan §5.15 as the design and Gate A confirmed it. Extract the width-with-length arithmetic as pure functions, with the boundary inside CutBlock and its blocks shared between versions (plan §5.15), the rank tree (if E6 keeps it), the sort preparation and the finite-flat cycle algorithm (main's, with its freeze fix, or E10's closed form) unchanged, and rewrite their wiring as engine wakeups. Use the width arithmetic E7 chose: the extracted functions, or one monoid. Build the pure rope around array-layout's balancing code extracted unchanged (plan §5.15), with E7's measurement passed; array-layout.js at 12d6ef4 is the reference for the rest: orientation instead of mirror caches, leaves that reference placement versions, summaries owned by the engine, no external field writes, and no import of ArrayView or any kernel module (plan §5.11). For every rewrite, write a test for each listed reference detail before deleting the original, and match the original's measured workload (plan §5.7).
3. Engine counters per operation: nodes built, node visits, question evaluations, wakeups, collapses, retained ranges.
4. Answer parity: after every delivery batch, every live question's answer must equal L1's answer over the issued uncollapsed graph, so parity also checks collapse and the indexes. Production drops collapsed issued nodes; shadow mode keeps and freezes them; both modes consume the same host controls. Record blocker differences as diagnostics. Run at least 100k generated programs that mix all node kinds, modes, failures and settlement orders. Check quiescence at the end of every program, and that ready answers are available at issuance.
5. Mutation check: inject each fault listed in plan §6 one at a time, including a wrongly collapsed node and an omitted host call. Each must fail a public witness that has an opposite control, and coverage must show that the faulty route ran.
6. Work and wakeups: run every canonical workload from the design at N = 500 to 10,000 with forward, reverse, shuffled and interleaved settlement, with zero, one and several simultaneous readers. Fit growth exponents and compare the counters with the design's expected values.
7. Stack: history depth 10,000 in every phase.
8. Retention: a standalone heap check, with shadow mode off, that each source becomes collectable exactly when it leaves every live may-set and its last legitimate owner is gone: a placement, an import obligation, another reader's lease, or a retention parent that is itself live (plan §5.8; property-versions.js:301). Include the issued nodes of collapsed history, and a cycle held only through retention parents, which must be collected.
9. E8 (plan §5.14): confirm its host cases under shadow mode, with L1 and L2 consuming the same host outcomes. If they fail, restore the trampoline.
10. Turn on the plan §5.11 guardrails in CI.

DONE WHEN: zero parity diffs; every injected fault is caught; quiescence holds; every workload is within its budget and exponent; no stack overflow; the heap check is clean; E8 is confirmed or the trampoline restored; the guardrails pass; line budgets are met or justified in the design document.
```

### Prompt 6: integration on the branch

```text
GOAL: On branch array-engine, route every controlled Array method, query and cursor through the new engine behind the unchanged public API, with early answers live, and delete the old pending machinery.

1. Extend the Gate A adapter to every method from the design: its entry rewritten from array-invocation; dispatch through the existing _pendingErrorEvidence registry; the one evidence form; host actions as E8 decided; Range publication into ArrayView, backing and placement versions, with the windowed state and its kernel additions (plan §5.9, §5.12); the ready executor over Range spans; the validity channel; read leases and retention parents that follow may-sets (plan §5.8), with copy-on-write left to the kernel; operation-owner closure; synchronous return of ready answers.
2. In one change: route every method through the new engine with early answers live. Delete the modules plan §5.12 marks for deletion, the Array projections of error-evidence.js and the Array-shaped kernel evidence sites (plan §8.3).
3. Report failures in two lists: non-progress failures (wrong values, fatals, effects, identity, retention) and progress regressions against the incumbent's recorded answers. Fix both lists to zero, in the bring-up order of plan §7, locating each failure by layer (plan §5.9). For each family check:
   - the catalogue against L0 at every checkpoint;
   - shadow parity;
   - no answer the incumbent gives early may be missing, and the incumbent's correct waits stay waits;
   - the family's work and lifetime fixtures.
4. Test equivalence of the ready executor with Rope execution on every method.
5. Work through the plan §8.3 checklist. The adapter's publication, the Open node and the lowering table are rewrites: keep the §5.15 references for array-region, array-append and array-methods open while writing them, and add a test for each listed detail before deleting the module. Read the originals with git show 12d6ef4:<path>. Rebuild test/safeguards for the engine's invariants: one removable line per invariant, each with a failing public witness.
6. Final verification, with and without CASCADA_ARRAY_SHADOW=1, except that the depth, work, lifetime and timing fixtures run with shadow mode off and the stack fixtures run L1 only at their final checkpoint (plan §6):
   - ordinary and instrumented suites;
   - all scaled families at 1,600 seeds and all eight conflict shards;
   - publication pairs, the ownership model, and the depth, work and lifetime fixtures;
   - test/array-cases through the public API against L0 at every checkpoint;
   - plan §5.13 metrics against the baseline.

DONE WHEN: both failure lists are empty; everything passes with zero shadow diffs; the deleted modules are gone; Array source is within budget; a frozen candidate is handed to independent review.
```

### Prompt 7: class-driven audit (repeatable, review-only)

```text
GOAL: Audit the integrated engine one invariant class at a time, exhausting each class before moving to the next. Review only: no edits outside a scratch copy.

Classes: soundness, required progress, parity (stalls), quiescence (hangs), synchronous delivery, route equivalence, work, wakeups, stack, retention, mode fallback, capacity, identity and effects, kernel lifetime.

For each class:
1. Build or reuse a generator over node kinds × question kinds × modes × pending kinds × settlement orders.
2. Run it at the stated scale, with a mutation power check.
3. Reduce every finding and name its matrix cell. Close it with opposite cases (plan §6) and answer the five questions for each cell. Check every route through that cell.
4. Compare with the incumbent's recorded answers.
5. Stop the class only when a full run finds nothing new.

DONE WHEN: every class has a completed run with its scale, seeds and power check recorded, and either reduced findings or a clean result. Two complete independent clean passes on one unchanged revision, with passing merge checks, close the rewrite; only then does the user merge the branch into main.
```

## 12. Provenance

- **Codex** supplied the audit and its public witnesses, the pilot programs and minimal replay, the shape/contents/validity split, answer parity with blockers as diagnostics, per-output capacity, two capacity limits, synchronous checkpoints, host-outcome replay (which v5 replaces with host controls), the mutation fault list, the route-equivalence corrections, breakpoint crossing counts, `ErrorBound` as a sound interval, correlated candidate leaves, auditing before the merge and the narrow freeze exception.
- **Gemini** supplied the hard-learned invariants (§8.2) and migration checklist (§8.3), the mode × failure table, re-hosted indexes (v6 extracts their arithmetic and rewrites their wiring), rope encapsulation (v6 rewrites the rope instead), the pure flat cycle module, the erasure cap c + k, the restricted-window `hi` rule and the CI guardrails.
- **Claude** supplied the engine direction, L0/L1/L2 with shadow parity, the counting rule over positions with exact evaluation over span edges, the overlay leaf model, breakpoint composition, publication as a question, the quiescence check, route-equivalence sets, the design-killer table and the goal prompts.
- **Claude's simplification review of v4** supplied v5's changes:
  - one evaluator, with L1 as its from-scratch mode, and state-determined composition;
  - the existing Promise registry reused, with two evidence forms and the kernel evidence sites added to the deletion list;
  - five question kinds instead of eleven;
  - host controls in place of replay;
  - one `Capacity` concept;
  - leaves that reference placement versions;
  - the removal of `Await`;
  - experiments E1–E6 (§5.14).
- **Your request to balance extraction and rewriting** led to v6's changes:
  - the per-component decisions and references in §5.15;
  - a rewritten pure rope;
  - extracted index arithmetic with rewritten wiring;
  - the adapter's publication rewritten, with array-region as its reference;
  - the production evaluator written fresh, with the prototype as its reference;
  - a Gate A rule that weighs structure as well as cost.
- **The Codex and Gemini reviews of v6** led to v7's changes. Each concrete claim was reproduced on `12d6ef4` before adoption; none was rejected.
  - Codex: `getErrors` can finish before any position is decided; capacity applies to outputs that keep or reduce length; routes through different access boundaries differ in diagnostic kind for a registered external identity; a two-sided clamp adds two breakpoints per segment; the width extraction boundary lies inside `CutBlock`; E7; the Gate A disqualification rule and its inconclusive outcome; the wrongly-collapsed-node and omitted-host-call faults.
  - Gemini: L1 over the uncollapsed rebuilt graph rather than L2's collapsed one; the `Window` question (now `Range`) as compressed spans in any order with sibling-independent publication; the E2 validity split; the E4 guard; the E5 edge cases; deciding Concat and Open separately in E3; the synchronous host-control trampoline; the pure layer in the import table.
  - Claude, from the process: checking each client's question mapping against the incumbent's recorded early answers; the general access-boundary rule for route equivalence; the completion row for a mutator's direct result; the risks added to §9.
- **The Codex and Gemini notes on v7** led to v8's changes, again reproduced on `12d6ef4` and with nothing rejected.
  - Gemini: L1 evaluates the issued nodes themselves, so phase 6 needs no replay harness; nested containers in `getErrors`.
  - Codex: the concat/slice route compares against the copy `b.slice(0)`, because of cyclic Arrays; a direct result owes only its required controls; `Members` keeps cause identities under E2; a search miss needs no possible obstruction; E4's public `length` waits for comparator validity; host call counts as a witness for omitted calls; per-arm Gate A qualification; several sizes per E7 workload; kernel storage imports allowed for ArrayView.
  - Claude, from the process: predecessor references resolved by the provider, so production still frees collapsed history; lowering reads no control state, so a route fixed at issuance stays detectable; frozen rather than sealed nodes in shadow mode; the heap check with shadow mode off; the rule that routes in one set return results of the same kind.
- **The Codex and Gemini simplification reviews of v8** led to v9's changes. Behavioral claims were reproduced on `12d6ef4` and code claims checked; nothing was rejected, and Gemini's spike trimming was adopted in part.
  - Codex: the engine owns selection only; one source mapping per Edit, which the ready executor consumes as spans; copy-on-write stays a kernel decision; sharing limited to structural facts; E8 (host actions performed by their owning operation); E9 (fixed edit groups); the pilot code carried forward instead of rewritten; the `flat` back-edge alternative priced in §10.5.6.
  - Gemini: array-invocation rewritten into the adapter; one evidence form; branching from `12d6ef4` with `4f2bdd6` as a reference; the width monoid tried in E7; predecessor cells; shadow mode off for the scale fixtures; Point and Concat merged by default; E2 and E4 dropped; array-remap split; E10; the price of §10.5.4; §10.5.7. Of the spike trimming, E7 moves out of the Gate A time box and the essentials come first, while the five pilot programs stay as coverage.
  - Claude, from the process: E9 decided in phase 2 and measured in phase 5; the stack fixtures checking L1 once; the heap check counting other kernel owners; the Gate A code review of carried-forward code; the equal-valued-positions fault; `4f2bdd6`'s `widthAnswer` as a reference detail.
- **The Codex and Gemini reviews of v9** led to v10's changes. Gemini found nothing to change. Codex's five points were reproduced on `12d6ef4` or checked in the code, and all were adopted.
  - Codex: E10's premise corrected (`A = [B]`, `B = [A, A]` reaches 134,217,728 at depth 53, and two chained self-loops reach 1,486), with E10 moved after Gate A; `copyPhysicalArray`'s method checks and its reversal, destination and cut arithmetic moved to lowering, and both `sliceOutput` copying paths fed by spans; read leases for independent readers and retention parents for dependencies a node holds, so unreachable cycles still retire; E8 settled in three steps as its evidence arrives; guaranteed membership kept required, with only bounded searches and cursor metadata priced in §10.5.4.
  - Claude, from the process: the finite cyclic `flat` defect found while reproducing E10 (work that keeps growing with depth past saturation, and a process crash at depth 1e300), with its design-killer case, workload and freeze fix; merging main into the branch after each freeze fix; the Part D slot for E8 outside the Gate A time box.
- **Codex's review of v10** led to v11's changes; Codex recommends starting Prompt 0 and fixing the `flat` crash on main separately. Its four points were reproduced on `12d6ef4` or checked in the code, and all were adopted.
  - Codex: the `flat` diagnosis corrected (`join` already clips at the semantic limit; `substitute` builds both children first; the streaming modes keep the exact count, 5,000,150,002 at depth 100,000, and every tail answer); crash-prone cases run in a child process, with small equivalents for oracle checks; one recorded freeze revision for both Gate A branches and the baseline; bounded cursor admission priced under E6 and §10.5.4; real host failures, a throwing comparator and a required throwing slot, added to E8.
  - Claude, from the process: a poisoned element in the cycle gives each tail segment its own cause, so exact tail answers at huge depth need a position search over closed-form counts, priced under §10.5.3 and tested in E10; freeze fixes landing during the Gate A time box wait for the decision.
- **The Codex and Gemini reviews of the decisions** led to v12's changes; both recommend proceeding with Prompt 0.
  - Codex: one go-ahead for phases 0–3, with the full rewrite decided at Gate A; the standing instruction to preserve the public contract, with `with`'s erasure proof required and its broader use permitted; delegating node and question kinds, the rank index and the `flat` algorithm; the precision report as information; the branch baseline and the integration default needing no decision now; fixing the `flat` crash on main as a separate task; marking the older plans superseded after prompt 2.
  - Gemini: experiment outcomes applied by their written rules; setting the Gate A time box early; deferring the `flat` fix offered as an option, not adopted as the recommendation (§10.2); its earlier integration preference withdrawn.
  - Claude, from the process: the escalation list in the shared rules of §11; the reason fixing the crash now costs no extra work (withdrawn in v13).
- **Codex's clarifications of the decisions** led to v13's changes: the per-position tail answers stay required while the `flat` algorithm is delegated, and the fix is justified by the crash alone, since its reuse by the rewrite and the saving of a combined tail cause are open questions; the implementer resolves an ambiguous experiment rule unless the choice changes what callers receive, how long they may wait or what the work costs; phase 2 proposes the Gate A time box.
- **Your approval and direction of 6 December** led to v14's changes, which v15 corrects. You approved §10.1 and §10.2 with the standing instruction, and asked for a radical approach with every effort. As a result: cost alone never justifies a contract change; phase 2 sets the time box for a conclusive result; overruns are reported, not approved; Gate A has no stop outcome and gives ties to the rewrite; independent work runs in parallel.
- **Your clarification of 7 December** led to v15, rebuilt from v13. "Radical" means rewriting where needed, putting in the effort and taking no shortcuts, with finite resources and contract changes still yours to decide. v15 keeps v14's record of your approval, its parallel schedule and a new effort report at each phase exit, and restores everything else from v13: time and budget as limits, cost-justified contract proposals coming to you, and your decision at Gate A. The Gate A tie-break and the outcome for a failed rewrite arm are open questions.
- **Your rule of 7 December** led to v16. Whether to rewrite or extract is decided by reading the code and its history; a competent rewrite that borrows the good parts usually wins; experiments run only where reading cannot settle a question, typically between approaches, and the best result wins. As a result: Gate A's extraction arm is dropped, because reading the code settles it (§3); Gate A tests whether the new design works, with one window for local failures and your decision on design problems, which removes the open tie-break question; the rope's balancing code is extracted on reading it, so E7 only measures; §5.15 states the rule.
- **Your contract decisions of 7 December** led to v17: item 1 kept, and I should not have asked, since it had no downside; the erasure bound required for all six methods, with a very high cost for any one of them coming back to you; one tail cause past the native limit, because you judged per-position causes not worth their cost, which also simplifies the `flat` fix; cyclic `flat` kept, since cycles come only from host data and stay fixed; item 5 being redesigned from your failed-suffix proposal; and a standing request to be shown contract rules whose cost looks out of proportion to their use, with a cost review added to prompt 1.

- **Your answers of 7 December on item 5** led to v18. You rejected my failed-block answer, because values after a failure keep their position counted from the end and stay writable. I proposed one uncertainty window ([array-sequential-window.md](array-sequential-window.md)), and you adopted it (D1) with every Error inside the window kept in one compound Error (D2).
- **Your answers of 7 December on D2–D6** led to v19. The window stores no cells, so nothing can come back out of it. My recommendations, still open: repair removes the window and keeps the suffix; other modes read a window as one Error cell followed by the suffix; and today's whole-Array cases on an existing Array become windows in Sequential.
- **Your decisions of 7 December on D2–D6** led to v20. The window always has an unknown width; a known count gives Error cells instead. Reads return the whole compound Error. Repair truncates to the prefix. Other modes read the prefix and then the compound Error, because suffix cells have no front index. My two suggestions for D3 and D4 to keep the suffix were rejected for that reason. D7 is new.
- **Your answers of 7 December on D5–D7** led to v21. D5 accepted, and D6 confirmed for operations that certainly failed. You asked whether Complete needs a window for prefix lookups; I recommend not (D8).
- **Your decisions of 7 December on D7 and D8** led to v22. D7 accepted. On D8 you argued that whole-Array failure makes Complete lookups wait for every earlier pending control, breaking concurrency for a rare event; probe25 confirmed the wait, and I withdrew my recommendation. Complete now uses the Sequential rules, capacity included, and differs only in iteration pacing. Keeping the old data while blocking only the window's reads was considered and rejected: it needs its own window-creation rules and hidden cells, and copies would need the window anyway. The plan rows that state the old rules are updated or marked for prompt 1, and prompt 1 now also revises poison-policy-plan.md and AGENTS.md.
- **Your follow-up of 7 December on D8** led to v23. A Complete Chain hands out a whole Array, to a lookup or to iteration, only once its layout is decided; reads into it stay concurrent. Probe26 shows today's handoff already waits for pending controls but not for pending values. Arrays nested in a handed-out record follow the reading Chain's mode, since the work bounds forbid walking the record and no failure gate is left to carry.
- **Your question of 7 December on partial results** led to v24. Copies, removed Arrays and operations that read part of the Array need no extra rule: a partly known result is an Array with its own window or Error cells. `splice`'s removed Array was not yet specified; it is now the deleted range under `slice`'s rules, with its own rule where a start from the end may clamp to 0, and the checker verifies it (16,380 cases, 0 unsound, nothing unreported).
- **Your question of 7 December whether partial results are handled correctly** led to v25. Positions and healthy values were verified, but the checker treated Errors as opaque, so which Errors a window or Error cell keeps was never checked. Tracking the origin of every cell showed that the doc's Error-cell rules dropped Errors that may still be present (3,504 cases), as today's code does (probe27). The doc now states one member rule; D9 asks whether Unordered adopts it.
- **Your rules of 7 December, no Error lost and one Error per origin,** led to v26. D9 decided. Probe28 shows today's code shares one Error object across a failure's cells and its direct result; the exact per-cell sets of v25 would have broken that and grown quadratically, so each operation now makes one shared Error (D10), referring to earlier compound Errors instead of copying them.
- **Your question of 7 December whether sibling Errors are duplicates** led to v27, a wording fix. They are not: collection deduplicates. The cost of sharing is attribution, since a cell's read can name Errors that were in sibling cells, and waiting, since the read waits for the siblings' pending values; both occur only after a failure.
- **Your rule of 7 December on which items need you** led to v28: an item with a clear solution that conforms to the principles and the other contracts needs no decision from you; a complex or contested one does. My omissions review of v27 found five items. I decided three, dropped one and left one for phase 0:
  - D11: a missing contribution of unknown count leaves a window in Sequential and Complete, and one marker in Unordered.
  - D12: the capacity tail keeps the Errors of the values past the limit, as D9 requires.
  - D4 revised: a window reads the same in every mode, because the rendering conflicted with poison-policy-plan.md §1 and with D9. Reverted in v29.
  - Dropped: all-or-nothing Complete loops. D8 says Complete differs only in pacing, and the Complete cursor already delivers its prefix and stops at the first obstruction. Restored in v29 as D14.
  - Item 7 waits for phase 0, with the new argument that Sequential and Complete positions wait anyway.

  Consequences applied: validity comes only from the kernel and from a failed call's direct result (probe30), so several design-killer answers change; path failures still flag holes (probe29), so D1 is narrowed and the overlay stays; a sixth pilot covers the window; `Window` is renamed `Range`; and D8's reasons, which v27 had placed under D10, are moved back.
- **Your correction of 8 December** led to v29. Your rule of 7 December covered open items only. v28 had reversed D4, your decision, although my review had marked it as yours to make, and had dropped the all-or-nothing Complete loop that you then accepted. v29 restores both:
  - D4: Unordered reads a windowed Array as its prefix, then one Error cell. One addition keeps D9: that cell also holds the dropped suffix's Errors.
  - D13, your decision: every one-slot Error reaches a loop body as an Error item, in every mode, and only a window stops a loop. A loop copying `[A, E, B]` gives `[A, E, B]`; D11's example, which claimed a window there, is corrected.
  - D14: a Complete loop over a window runs no body. Following your rule that an Error must be known as early as possible, it fails, and `hasError` answers true, as soon as no earlier unfinished operation can remove the window.
  - Item 7: your preference for interval bounds with the every-candidate check is recorded; phase 0 confirms it.
  - D12 had changed your item 3 rule that an Error moved past the limit loses its cause; you agreed to D12 on 8 December, adding that the tail stores no values.
- **Your proposal of 8 December on out-of-order writes** led to v30. `a[4] = 1; a[3] = 1` and `a[3] = 1; a[4] = 1` gave different Arrays. Your fix, in its Error-cell form, is D15: a write or edit at a position that certainly exists keeps its value, the cells it skips become Error cells, and the window starts after it. probe31 checks it against the rules before it.
- **Your adoption of 8 December** led to v31. After D15 you asked me to look for other omissions of its kind. I found three: cells whose position certainly exists still joined the window, so the least length was lost; calls that write nothing changed the Array; and a `splice` from the end whose start may clamp to 0 dropped the suffix. You adopted the fix as D16. probe33 compares it with v30 case by case, and probe32 shows the early answer v30 would have lost. The same checks found that v30's mirror split for `fill` from the end skipped an omitted end; v31 completes it.
- **Your question of 8 December on the bounds tree and the window** led to v32. The width index bounds only the successful outcomes. A window outcome has no upper bound, so an answer that a position does not exist must wait while a window is possible. v31 did not record that six reads past the end, which today's Sequential answers at once, then wait (probe34). You confirmed that reads and writes reach any position in every mode and answer as soon as they are correct, and asked whether the `flat` case could be fixed. v32 states the read rule once and adds the Shape channel's window fact. It narrows D16's `flat` exception to a bound that counts nested Arrays, and the window doc gains a missing row for a failed start on an empty Array.
- **Your agreement of 8 December** led to v33. I reviewed what the window and the bounds tree change elsewhere. You agreed that cross-Edit composition is unnecessary: in Sequential and Complete a position whose source depends on a pending length is never a known cell after failure, so §5.4's breakpoint lists, barrier and grouping rule and E9 go, and item 7's interval bounds become the default. Testing every pending control as failed, as a shortcut, was rejected (probe35: 18,354 of 1.9 million two-call cases differ). You then asked how windowed and in-progress Arrays are shared, copied, versioned and switched between modes. v33 adds the answer: a settled window is ArrayView state, suffix cells keep backing keys with parent keys counted from the end, and the compound Error counts in its Array's Error summary; the engine's pieces gain an Error run that also represents the window; a node is a version and the width index's blocks are shared between versions; mode belongs to the operation, with D4's copy-on-write the only conversion; and two witnesses. Converting modes by iterating into a new Array was rejected. The smaller items: upper-bound watchers serve only Unordered and Capacity, phase 2 checks whether Validity can leave the engine, retention after failure shrinks, and the cursor's window credit is renamed admission credit.
- **Your request of 8 December to find every way to improve v33** led to v34. From my review, applied: a failed comparator stays irrelevant below two sortable values (spec §7), which D16's "at most one element" broke (probe36); a settled window's cells use the compressed storage of determined results instead of contiguous backing; kernel transitions keep their per-placement gates at front indexes the layout cannot name yet; §5.4 counts breakpoints from every clamp and switches to interval bounds at a point that does not depend on grouping; a window outcome counts in ErrorBound; the window rules apply per predecessor outcome; the Validity text no longer covers direct results; Error cells and the tail become `Repeat` runs of a synthesized leaf, leaving one `Window` piece; stale text in §4 and prompt 4; the window doc as a prompt input, the checker as an L0 reference, the window state in prompts 3 and 6, window fixtures and faults; and route-equivalence preconditions. Left with you: keeping item 5's decisions in one place, and a durable home for the archive.
- **Your agreement of 8 December to both** led to v35. Item 5's decisions are written out only in the window doc's §10, and §10.5 names them, because two full copies needed every change twice. The archive moved from %TEMP% to the git ref `refs/snapshots/array-audits`, without the audits' 107 source-tree copies, which are checkouts of commits or scratch experiments; the %TEMP% folder remains the working copy.
- **Claude's audit of v35 (8 December)** led to v36. Three sentences said that no pending Array control can fail a receiver or a copy as a whole, but an invalid value still does, as today (probe37): `a.length = -1`, `a[-1] = v` and `a[{}] = v` fail the receiver, and `with(5, v)` on two cells fails its copy. §5.2, §5.6 and §5.8 now say so, with a design-killer row and an L0 item. §5.4 listed `at` and `with` among the clamps, but their indexes are rear coordinates and range tests. The `Holes` piece is a `Repeat` of a hole. §5.6's breakpoints, where a count changes slope, are distinguished from §5.4's clamps. Prompt 0 no longer asks for a flag over a structural Error, which D1 removes. The window doc's v20 states the invalid-value rule in §7 and lets a pending key that may be `length` remove a window (§5).
- **Codex's audit of v36 (8 December)** led to v37. A suffix read behind a pending part of unknown length waits for it, because a part of nearly 2^32 elements could push the suffix past the native limit (probe38); §5.2 states the rule, and pilots 1 and 6 and three design-killer rows now hold a bounded part where they need an answer at once. Today Sequential and Unordered already answer such reads at once behind a bounded part, and Complete waits (probe38b). A failed `flat` depth keeps an element with one cell at every depth, such as `[7]`, as an Error cell, not a window (D1); the window checker now covers one-element Arrays. The `flat` fix may not add pending prefix values to the tail Error, which would make tail reads wait. Error-run loops get work checks (D13). The window doc's v21 also gives `getErrors` of a windowed Array its prefix and suffix Errors.
- **Your agreement of 8 December** led to v38. The capacity tail ends a loop as a window does, in every mode (D13, D14). Under D13 as first written, a loop over an Array past the native limit owed one body per tail position, up to 2^53 − 1, where today's cursor credits them in bulk. Now Sequential runs the bodies below the limit and stops with the tail's Error, a Complete loop runs no body and fails once the tail is certain, and Unordered delivers the cells below the limit and then one Error item. The Error-run work checks of Prompt 2 item 8 now count body runs below the limit.
- **Gemini's review of v38 (8 December)** led to v39. Applied: suffix parent keys are projected from storage positions, as front keys are today, so pushes re-key nothing, with a workload; the refcount test covers retiring and re-entering a windowed Array while its compound Error waits; one internal structure serves every shared Error (window doc §3.3); Prompt 2 item 1 starts from the hypothesis that Validity leaves the engine (probe37); and E11 tests deriving every window outcome from one symbolic rule. Rejected: storing the compound Error in a hidden non-index placement, which AGENTS.md's Language Graph excludes and export, enumeration and Unordered's rendering would then have to hide, for the same count the plan's one contribution gives; one `Gap` piece whose state changes from pending to window, which would make issued nodes mutable; removing `CutBlock`, whose `low` and `loss` give the least length in every mode. Left with you: whether a read of an Error cell may wait for a pending value in a sibling cell, which today's runtime answers at once in every mode (probe39); and dropping the removal-aware upper bound, which today's Unordered uses to answer `a[3]` at once after `a = [A,B,C,D]; a.splice!(1, P); a.shift!()` (probe40).
- **Your answers of 8 December** led to v40. D10 was read too literally since v26: an operation's Error cells share its cause, and a cell whose own possible values have or will have Errors holds a compound Error of the cause and those Errors only, never its siblings'. So a read of `a[0]` after `a = [1, P, 3]; a.fill!("V", rejectedStart)` returns the cause at once, as today (probe39); `a[1]`, which may hold P, waits for P, a later answer D9 requires. Per-cell compound Errors stay linear when equal sets share one and a larger set refers to a smaller one it contains (checker `CELLSETS=1`). The removal-aware upper bound stays, and phase 0 prices it with E6. E11 ran and was adopted. The rule keeps the least length and every cell all outcomes agree on, from the front or the end; when the agreed cells cannot all be kept at once, it keeps the most, and among equals the split nearest the input's. Against the decided rules it is equal in 129,217 cases of the main methods and 13,730 of `flat`, reports strictly more in 1,681 `copyWithin` cases and 475 failed-depth `flat` cases, recovering two of window doc §8's losses, and never reports less or splits differently. Every decided rule is one of its splits (130,898 of 130,898). For ready controls, no width beyond K, the largest control value or sum or difference of two plus f + b + 2 (at most 34 here), changes any outcome: 0 of 45,275 cases differ when checked up to width 40. Within that range an outcome changes only where a coordinate crosses 0, f or the window's end, or sweeps known cells, so the engine evaluates the rule with the window's width as a symbolic length and each coordinate's swept cells as a range, with work bounded by the control values, not the window. Asked afterwards whether D12's capacity tail should follow the per-cell reading, you confirmed it stays one compound Error, like the window: its positions are not Array indexes, every read there is an Error, and it stores nothing per position.
- **Your answers of 8 December to my audit** led to v41. The audit looked for rules read too literally, as D10 had been. Facts are reported as early as possible: an answer that depends only on the window's width, such as `length`, the lengths `push` and `unshift` return, loop metadata, a search match whose index only the width leaves unknown, and a loop stopped by the window, returns the window's cause and no longer waits for the values it absorbed (D2, D14). A position read past the known cells now reports the known cells that may sit there, as a one-cell copy, `pop` and `shift` already did. You asked whether `at(-1)` counts from the end, as `pop` does: it does, as do the other routes of window doc §4.5, but the gap was not about the end, since a front read past the prefix may land on the suffix as well; `a[i]`, `at(i)` and `at(-t)` changed, while copies and writes already followed the per-cell rule. The route set of §6 no longer accepts a difference in the Errors named. Counts past the native limit are not kept: the capacity tail is a window at the limit, and the second limit, `MAX_COUNT`, goes with its rules (item 3; D12). Two leftovers of the D10 reading v40 corrected are fixed, window doc §8's wording on width bounds is corrected, and both docs say "compound Error" throughout.

The full attribution, the proposals not adopted with reasons, and the corrections to earlier versions are in `12d6ef4-rewrite-plan-20261206/claude-plan-provenance.md` in the git ref `refs/snapshots/array-audits`.
