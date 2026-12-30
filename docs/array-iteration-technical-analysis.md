# Array iteration: dependency rules and item handoff

Technical analysis for the two deferred tasks in [iterate-plan.md](../iterate-plan.md). The follow-up [method specification](array-method-specification.md) supplies the correlated/unknown-shape, copyWithin, sort/flat, placement-role, work, and lifetime rules, including the plan's [selected decisions](../iterate-plan.md#13-selected-decisions). This document retains the initial derivations and handoff decision; neither document implements the production iterator.

## 1. Conclusions

- Actual whole-Array failure blocks access. Only `complete` traversal and its count additionally require structural admission. One [recovery contract](array-recovery.md) applies to all views.
- Use one demand-driven selector evaluator over captured mappings. Method rules define shape, selection, effects, and failure; the tree indexes those facts. No general solver or second failure-only evaluator is needed.
- An ordinary failed insertion start with lost placement omits the insertion. Keep its exact gap evidence and each independent indexed survivor.
- Receive each delivered item into its ordinary elem Chain inside `next()`. Return that Chain directly to Cascada's trusted consumer. This uses the existing ownership mechanism and avoids protecting a raw managed value through a protocol-record Promise.
- `return()` stops future pulls; it does not cancel an already-issued `next()`. That request finishes with its own capture. This preserves ready/deferred equivalence without a cancellation framework.

Historical experiment. The [probe](../test/experiments/array-iteration-contract-probes.mjs) checks 4,788 bounded splice domains, 29,358 splice occurrence questions, and 3,486 slice/fill range questions against native successful layouts. Twelve public-runtime handoff cases cover ready/pending/poisoned payloads, `for await`, unread-item mutation, nested pending data, holes, aliases, and a step that outlives cursor closure. These are design witnesses, not integrated layout or lifetime proofs.

## 2. Keep the evaluator separate from storage

Each issued operation has one captured predecessor, its captured arguments, and method-specific semantic facts. A deferred region retains these facts only while some live output or effect needs them. Variant B supplies sequence indexing, sharing, and lifetime management; it does not decide which arguments are relevant.

Evaluate the question the consumer actually asks:

| Question | Required answer |
| --- | --- |
| Array access validity | Wait when earlier work can poison the whole captured Array or an ancestor. Its failure blocks access at every index and orders later repair. Each mode supplies its declared failure scope. |
| Length or membership | Exact count, sound bounds, or the remaining structural dependency. |
| Presence | Present, absent, or the selection that can still change it. A hole is not an unknown placement. |
| Payload source | Captured source version, inserted payload, prescribed literal, or hole. A pending payload differs from pending source selection. |
| Occurrence | A fixed slot can bind before its occupant, status or presence settles. [Offer every guaranteed survivor](array-iteration-views.md#fixed-slots-and-moving-occurrences) whose possible ranks fit the grant. Apply the same slot test after crossing out deliveries and certified skips. The resulting bindings can have both rank and value pending. |
| Failure membership | Actual retained Errors/statuses and unresolved output-relevant selections, not every retained input. |
| Effect/completion | Prescribed writes, identity, validation, and direct-result work independent of payload readiness. |

For `[R(width 0..1), Z]` with no guaranteed first occupant, a point read can retain the unresolved selection. A `prefix` reader needs an established first binding. An `ordered` or admitted `complete` reader with two credits offers Z if it survives in both alternatives. With one credit Z can fall outside the grant. [Eligibility](array-iteration-views.md#scheduling-after-admission)

## 3. Small common reduction rules

The common operations are captured spans, inserted spans, holes/repetition, ordered joins, reversal, interval restriction, and conditional selection. A method can also retain a deferred region when these do not yet express its result. These are semantic operations over existing layout records, not a second materialized graph or public value type.

Apply the same rules to ready and deferred inputs:

| Rule | Example or consequence |
| --- | --- |
| Exact facts select a branch; bounds exclude impossible branches. | A known insertion boundary releases its preceding prefix. |
| Identical source selectors eliminate a conditional dependency. | `choose(P, sourceSlot, sourceSlot)` forwards the slot. For `copyWithin`, each selector names a predecessor position. Distinct occupied positions keep their control dependency. |
| A repeated internal guard keeps its established branch condition. | `C ? Y : (C ? X : A)` reduces to `C ? Y : A`. No cross-lookup provenance registry is required. |
| Joins and reversal preserve endpoint relationships. | The first item of `reverse(S + [Z])` is Z, independently of S's count, after publication prerequisites. |
| Range restriction removes excluded content dependencies. | An overwritten or excluded source contributes neither payload poison nor a retained content use; required shape/effect facts remain. |
| Shape-preserving operations reuse shape facts. | `fill`, `copyWithin`, and `reverse` do not need a second length authority. |
| Ready endpoint count transforms compose in the existing clamped-affine form. | Append and trim history need not become a linked chain of count expressions. |
| Ordinary comparisons remove irrelevant candidates; Boolean absorbing results short-circuit. | `[1].indexOf(2,P)` returns -1. No combinations of hypothetical comparisons are searched. |

Normalize locally when creating or refining a mapping; query unresolved detail on demand. Subscribe to changed semantic facts, not every Promise in the entire history. A settled control revises affected derived facts; it does not replay commands.

These rules do not prove a total work bound for arbitrary nested selections. Use iterative history-sized worklists, release superseded inputs, and measure mixed histories. A balanced storage tree alone cannot prevent quadratic semantic work.

## 4. Failure is part of each operation's meaning

For each method family, define successful mapping, irrelevance reductions, failure fallback, and root-invalidity outcomes together. A publication proof covers every permitted outcome, including failure. Proving a fact across successful argument values alone is insufficient.

Apply fallback only after actual relevant failure, at that operation's logical position, then compose later commands. Pending controls retain their dependencies and cannot produce fallback, false exhaustion, or poison merely for being undecided. Do not recompute failure from the later live Array, resurrect discarded payloads, or let settlement order choose the layout. Genuine path blockers remain prerequisites; a later content simplification cannot silently repair them. Ordinary overwrites/removals can discard regional errors as specified.

The [three traversal views](array-iteration-views.md) share indexed selection and recovery. Sorting has a whole-result failure when a required comparison fails. A failed mutating sort retains the original receiver under status. A failed copying sort gives a root Error. A required ordinary splice control failure can fail the removed result independently of regional recovery on its receiver. Preserve all prescribed writes.

## 5. A bounded splice fallback

### Bounds come from the method

For `[A,B,C,D].splice!(K,0,X)` the successful cut is at 0 through 4. All successes have five cells and retain X. Rejection can lose its position, leaving four indexed survivors with one structural occurrence supported at gaps 0 through 4. While K is pending, A is guaranteed in the first two logical ranks. Neither X nor indexed length 5 is certain. The ordered full count is 5. The removed result depends on K because insertion is a prescribed effect. Omit X and K is irrelevant. The length write remains.

### Known source length and rectangular control bounds

Compare ordinary controls at each actual length before capacity and veto. A known start 2 and failed count leave `[A,B,X,marker]`. The marker represents the run C,D, including any independently owed member failures. A failed start with known count one instead marks the four possible removals individually. Omitted X still adds the independent unplaced cause. On indexed-empty input insertion is established. An occupied gap alone can make a control necessary. Keep local causes at their possible retained images.

A successful cut partitions the gap tokens between removal and successor before contracting. On count failure bind established items on the original tie first. A gap strictly inside the displaced run projects to both marker edges. Already placed edge tokens stay on their respective sides. See [D26](array-rewrite-plan-claude.md#scatter-deletion-recovery). The [earlier derivation](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-technical-analysis.md#5-a-bounded-splice-fallback) describes the superseded positional fallback.

## 6. Coverage of the remaining method rules

### Determined shape: slice and fill

For known L, normalized start in `[a,b]` and end in `[c,d]`, ordinary interval selection gives the following rules. As for splice, these intervals must come from normalization or a named internal derivation; raw failed start/end arguments each have domain [0,L], independently.

| Fact | Rule |
| --- | --- |
| Slice count bounds | `[max(c-b,0), max(d-a,0)]`. |
| Failed slice extent | Use the maximum selected count and compare suppliers at each output position. |
| Failed start | At output j before a fixed end e, consider origins from j through e−1. Mark any possible loss of membership or origin. |
| Gaps | Transfer only enclosed images, rebased at the actual start. See [failed selections](array-scatter.md#failed-slice-selection). |
| Definitely filled destinations | `[b,c)`; select the fill payload without the failed bounds. |
| Definitely unaffected fill destinations | Before a or at/after d; retain the old placement. |
| Remaining fill destinations | A failed required write gives an accounted-for Error with the possible occupants' obligations. Preserve any surviving loss role. |

The probe checks these projections using distinct source selectors and a distinct fill payload. Identical-selector and empty-range reductions still apply first. Known holes retain ordinary sparse behavior; the dense probe does not prove its integrated handling. `fill` keeps length L, and neither method needs an extra missing-output marker when the failed selected output already has structural Error slots.

These rules use one interval selector for copying and overwriting. `copyWithin` adds coupled source/destination coordinates and must preserve their relationship; it cannot substitute independent intervals that invent impossible combinations.

### Family integration

| Family | Rule to integrate and remaining work |
| --- | --- |
| `push`, `unshift`, `pop`, `shift`, `reverse`, `toReversed` | Join/trim/orientation over captured spans; preserve endpoint selectors, prescribed writes, holes, and direct results. Unknown length uses semantic count facts, not eager materialization. |
| `fill`, `copyWithin` | Conditional destination selection, using the fill projections above. Overwritten values are unused; copy sources are pre-write captures. Self-copy is a structural no-op. Use the [coupled-coordinate specification](array-method-specification.md#6-fill-and-copywithin) and its sparse-placement witnesses. |
| `splice!`, `toSpliced`, `slice`, `with` | Use the bounded rules above. An ordinary signed miss on `with` leaves a rejected dense copy. Receiver and removal have distinct obligations. |
| `concat`, `flat` | A failed unclassified contribution gives a marker, a known scalar supplies one payload and an already selected expansion retains [producer success](data-limitations.md#array-capacity). |
| Searches, `join`, `toString` | Demand ordinary comparisons/conversions and captured eligible positions. Result order, no-match proofs, separator irrelevance, and Error collection remain method-specific. |
| `sort`, `toSorted` | Comparison-free reductions first; otherwise retain an algorithm region. Use the [sorting specification](array-method-specification.md#7-sort-and-tosorted) for permutation failure, fixed partitions, comparator work, and retained payloads. |
| Indexed/length writes, deletion, entry | Use the same captured shape/override boundary, preserving authority and whole-path invalidity. Open entry additionally needs reserved contribution order and closure. |

These initial rules are extended by the [completed method specification](array-method-specification.md). Its work model separates question readiness from optional numeric caches; integrated runtime probes exercise the existing publication and lifetime mechanisms. Production cutovers must rerun the same witnesses through the actual new layout.

## 7. Select Chain-valued iterator steps

The standard async-iterator interface requires a Promise from every valid `next()` and `return()`. A ready item is captured in its non-thenable elem Chain synchronously. The outward step can then be returned as a settled Promise.

```js
return Promise.resolve({ done: false, value: elemChain });
```

The source occurrence must first pass structural publication checks. Receive the captured placement in an ordinary holder before raw extraction. A healthy hole binds a present `undefined` root and leaves the source hole intact. A sparse structural copy preserves the source absence. Failure to select or inspect the source for a step rejects that step. A captured blocked slot ends ordered enumeration there. Scatter enumeration skips that position, delivers independent guaranteed occurrences and reports the skipped causes at natural termination. Rejection of an established ordinary payload publishes poison inside the elem Chain. Raw lookup's registration/authority checks are not the item-transfer boundary; apply the [inert item contract](../iterate-plan.md#item-boundaries).

The trusted Cascada consumer binds that exact Chain. It does not import it as language data or wrap it in another Chain. `for await` awaits the step, not the holder's root. Cascada must recognize this managed-item transport; a generic value-stream adapter cannot assume the item is the underlying JavaScript value.

For Scatter delivery, this is a [trusted scheduling interface](../iterate-plan.md#scatter-pulls-are-a-scheduling-interface). The first available step need not be the logical first item. Application-visible selection, effects and early exit retain logical rank order. Tuple validation and fixed-arity binding execute only inside an enabled body, under the [destructuring rule](../iterate-plan.md#destructuring-in-an-enabled-body).

Keep the compiler's binding context. Select the traversal from the captured Array. An indexed item carries its own placement and any child view. A synthetic report binds ordinary payload poison. Keep source fields separate from logical ranks.

After handoff, the loop binding owns its lifetime and is cleared through ordinary scope cleanup. Each delivered binding, index and requested metadata projection keeps its own required captured facts through cursor closure and source replacement. The cursor protects unread inputs through its captured source; eager creation of all bindings is unnecessary. The fixed-layout probe uses a captured Array holder; Variant B can later release consumed source ranges independently.

## 8. Close the cursor, not an issued step

There is at most one outstanding `next()` under the trusted consumer contract. Give that request its own operation work and required capture before returning a pending result. It must not depend on an owner that `return()` simply closes.

| Event | Required outcome |
| --- | --- |
| `next()` establishes an item | Receive its elem Chain, release step-only captures, deliver the step. |
| `next()` reaches a healthy end | Close enumeration synchronously and fulfill the step Promise with `{ done: true }`. |
| `ordered` encounters structural loss or rejection | Keep every indexed rank, including holes and markers. Combine all surviving unplaced causes and receiver rejections in [one terminal](array-scatter.md#one-terminal-report) after the cells. The normal end fulfills with `done`. |
| `prefix` reaches a structural cut | Bind one terminal Error and end normally. A terminal at rank zero is a body item. |
| `complete` certainly refuses | Suppress all bodies and `else`. Enable the required failure effects at their ordered turns. Wait for the exact Error only where owed. A rejection alone still admits. |
| `return()` with no pending step | Close future enumeration, release unread cursor state immediately and fulfill the close Promise with `{ done: true }`. |
| `return()` with a pending step | Close future enumeration and release cursor-only state immediately. The issued step retains exactly what it still needs and finishes with its original result/failure. |
| Repeated close or `next()` after local termination | Return a fulfilled done Promise. Earlier stop/failure retains its loop-control meaning. |
| Execution fatality | Reject outstanding public results through the common fatal boundary; subsequent entry observes the fatal. |

`return()` does not mean that the previously issued request, body work, or shared production has finished. A required never-settling input can keep that one request pending. The caller remains responsible for receiving or discarding its result, including normal binding cleanup. This is consistent with the runtime's existing no-timeout/no-cancellation contract. Under [view admission](../iterate-plan.md#validity-and-completion), complete establishes source validity before its first successful step. The compiler rewrite will lower `break` through an ordered control Chain and preserve `return` ordering at every affected scope. Each lowered guard keeps its scope and loop dependencies independently of cursor closure. Cursor closure itself adds no whole-producer wait to any view.

For a bounded request this lifetime includes the demand updates it still needs from previously admitted bodies and a certified prefix. A closed cursor can release the rest of its traversal immediately. Source selection that already started live native work keeps its existing native completion reservation. [Issued-step and close witnesses](../iterate-plan.md#completion-and-early-stop)

Cancelling the step to `done: true` would introduce an avoidable timing distinction: the all-ready execution had already returned an item, while delayed delivery would erase that same issued request. Preserving the request also avoids adding an abort event, request queue, or new cancellation owner.

Keep one public fatal registration for an unfinished step and use existing guarded continuations. A ready item, empty end or close needs only its settled Promise. Fatality observed on a valid step or close rejects that Promise. The fixed-layout probe returns raw records on ready paths to exercise ownership. Public integration must also exercise `.then` directly on ready item, exhaustion, failure, early close and repeated close. [ECMAScript async iterator interface](https://tc39.es/ecma262/multipage/control-abstraction-objects.html#sec-asynciterator-interface)

## 9. Specification completed; implementation acceptance

The original probes below used the incumbent's transformed copies and construction modes. Under the [method contract](array-method-specification.md), a mutator requires `!` even when its result is discarded. Copying methods take the receiver’s [iteration view](array-iteration-views.md). Keep the probes’ earlier outcomes as migration evidence.

The [expanded probe](../test/experiments/array-method-specification-probes.mjs) adds coupled copyWithin/sparse checks, unknown-length normalizer witnesses, sorting partitions, flattening depth/alias cases, actual indexed publication and retirement/re-entry, and the numeric-bound notification counterexample. Its sort partitions are private successful-permutation facts; whole-sort failure and publication-barrier witnesses remain required at that cutover. Existing public ownership/counter/lifetime tests validate the reused runtime surfaces; indexed out-of-order command branches remain higher-runtime integration work.

Production implementation and its acceptance remain under the plan's [selected decisions](../iterate-plan.md#13-selected-decisions). Integrate the selected rules into the actual tree, then rerun these witnesses and the repository's required sequence, conflict, consistency, and lifetime checks, updating historical sort cases at that cutover. Prototype evidence cannot certify unwritten code or boundary combinations not covered by its witnesses. Representation constants and measured cache/leaf choices must preserve the specified outcomes and work limits.

