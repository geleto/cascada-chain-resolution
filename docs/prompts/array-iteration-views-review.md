# Audit shared Scatter recovery and lazy Array iteration views

Run this review on the revised design before committing its observable rules to L0. Work read-only. Identify the Git and document revisions, including relevant staged, unstaged and new files. Derive the answers independently before reading previous reviews. If the proposal is absent, say which revision is missing. Do not score v116 as an implementation of its proposed successor.

Imagine the revised rewrite passes every planned check. **What could still force a change in program meaning, a redesign of the engine or compiler, or substantial avoidable work?** Look equally hard for a simpler design that preserves useful recovery and concurrency.

Use the [Array design review](array-rewrite-design-review.md) for its evidence standard, independent derivation, cost comparisons and reporting threshold. This round explicitly covers replacing the uncertainty window. Review the change and the shared boundaries it affects. Reopen an earlier decision only for a new consequence. Distinguish the old recovery window from a cursor's bounded grant of logical positions.

> [!IMPORTANT]
> **Two phases of Error delivery.** Read [the phase boundary](../array-recovery.md#error-delivery-across-phases) and [the streaming examples](../streaming-compound-error-causes-plan.md#reports-in-prefix-and-ordered) before reporting a wait. The rewrite can bind an item before its completed Error is ready. Early inspection of individual causes is planned after the Array rewrite. Flag a blocked independent answer, incorrect report membership or missing evidence for that later phase. A wait only for the rest of an owed diagnostic is expected in this rewrite. Use the planned L0 and Phase 2 evidence checks to judge whether the same capture could supply confirmed contributions without replay.

Read `AGENTS.md`, `docs/data-limitations.md`, the revised [rewrite plan](../array-rewrite-plan-claude.md) including prompts and gates, and the current contracts for [Scatter](../array-scatter.md), [assignment](../array-scatter-assignment.md), [additional methods](../array-method-additions.md), [typed inputs](../array-typed-thenables.md) and iteration views. Follow obligations into `iterate-plan.md`, poison and repair policy, integration, the kernel, callers and tests. Use `fa223c4` (plan v116 §§5.17 and 9, window v96) as the comparison baseline where available. Separate incumbent behavior, the previous proposal, the revised proposal and future work. In a companion Cascada checkout, inspect actual script and template lowering, filter binding, loop dispatch, command ordering and failure targets. State any evidence you could not inspect.

## Intended mapping

Evaluate the three core views first. They use the same Scatter recovery. The names describe how the captured Array is iterated.

| View | Intended behavior |
| --- | --- |
| `complete` | Keep Complete's structural admission before any body. |
| `prefix` | Keep Stream's guaranteed-prefix behavior. |
| `ordered` (default) | Keep Scatter's full concurrency and logical order. A guaranteed occurrence can start independent work while its rank is pending. Effects, loop copies and early exit follow logical order. |

Check that an unfiltered loop honors a saved view. Compare the default on a fresh Array with explicit `ordered`. Any loss of existing Scatter progress needs an explanation.

Treat `unordered` as optional. Skip its section if the revised proposal defers or drops it. If included, review it last and give a separate verdict. Its costs and outstanding questions must not hold up a viable three-view design.

## Derive a reference execution

Start from one ordinary Array in issuance order. Label occurrences, holes, present `undefined`, placement status and aliases. Save the version at each capture. Represent structural loss with explicit cells and gap tokens. Apply each specified recovery before continuing. Separately derive what each reader can observe and when. Compare ready, synchronous, held, rejected and invalid inputs, reverse independent settlements and include one never-settling dependency. Check §5.16 and its revised equivalents. Justify each wait with differing legal outcomes, a required effect or an explicit exception.

Use these as starting points. Invent stronger witnesses. The examples use plan notation, with ordinary failures E and F and held input K.

### What does a view capture?

```js
a = ["H"].concat(K, ["T"])
p = a | prefix
c = a | complete
a.push!("later")
```

Read p twice, once through a stored nested value. Close one reader. Vary K between an empty part, two cells and rejection. Compare a previously reserved open producer with a new mutation. Compare a view on the producer before an edit with a view on its result. Try `p | complete`, an explicit relaxation, a child kept as a value and the same child expanded by `concat` or `flat`. Test identity, `p.at(-1)`, `p.length`, `p.loopLength()`, repair, new Array results and native export. Can an implementation accidentally force validation, truncate the source, change a sibling's policy, recapture a newer version or erase the policy at a Promise or compiler temporary? Compare a custom filter with the same spelling. Check an unsupported input before any pull and a failed input with a D32 use.

### Which positions and which Errors are promised?

```js
a = ["A", "B"]
a.splice!(badE, 0, "lost1", "lost2")
a.unshift!("H")
a.push!("T")
```

Compare every successful start, the recovered receiver, a loop copy, shallow repair, a subsequent overwrite and an older capture. Repeat with F in the suffix. Separately compare `["H"].concat(badE, ["T"])` with `["H"].concat([badE], ["T"])`. Select the suffix, overwrite the middle, then edit again. Decide which meaning of position the retained facts can support. Find two histories indistinguishable to a proposed consumer and give them the same continuation.

Apply a positional edit after a failure, including one issued while the failure is still pending. Compare with the old window outcome. Which unaffected value could a formerly uncertain write now overwrite? Check whether the next `prefix` or `complete` traversal can distinguish the histories it needs to distinguish. Examine a clean selection that excludes earlier evidence and a capture retained before correction.

Contrast an unplaced gap on zero cells, an indexed loss marker, a payload Error and a rejected write with no changed cell. Reuse the same Error leaf in several roles. For each view derive item bindings, the first obstruction, terminal outcome, `else`, loop metadata, exact causes, output mutations and what a retry can correct. Can a diagnostic create a body without a source position, disappear as healthy exhaustion or make a clean prefix wait for an unrelated suffix? Compare whole-Array reporting with failure of this particular traversal. Ask for `loopLength()` before starting a loop. Separate the structural Error of a refused Complete count from the target effects of an actual refusal.

Compare a standalone rejection with a terminal combining a rejection and unplaced losses at different gaps. Can `loop.source.errorPosition` settle independently, including a choice between 0 and `undefined` after close? On `prefix` separate the work of binding from inspecting the omitted members. Contrast a branch-local reflection failure with the query’s own failure and keep a terminal copy through owner replacement.

### Which work may start?

```js
a = ["A"].slice(0, K).concat(["T"])
b = [K, "T"]
```

Run a and b independently. Let K select zero or one position or fail. Let independent work on T be the only way to release K. With two credits the default and explicit `ordered` can both release T in a while its rank is pending. Repeat with one credit, a conflicting write and an early exit. Also hold a control that changes relative order while preserving the count. Separate binding, body permission, payload, rank, credit, effect and completion.

## Compare the actual work

Trace one pending edit through both outputs, recovery, publication, cursor delivery and release. Which questions can derive the prefix and complete admission from one captured layout? Which require retained evidence? Challenge the design with a small observation after many edits, many readers of shared captures and repeated zero-cell expansions. Count visits, allocation, wakeups and retained history separately from required output. Account for sharing and compressed runs. Check whether any remaining consumer needs exact missing widths. Price any replacement machinery against the window rules, translation and repair paths it removes. Keep the agreed exceptional treatment of actual capacity overflow separate from ordinary width uncertainty.

### What could cleanup accidentally remove?

Use the recent [v115 and v116 evidence](../array-rewrite-history.md) as controls. Check patterned supports through `flat` and repair with one free slot or none, including irregular overlapping masks, causes away from the earliest gap, and the early Phase 2 comparison of coordinate composition under changing bounds. Distinguish uncertainty about a live input from a failed operation's settled recovery. Compare fresh and parked readers through collapse. In Gate A check the same Error leaf with different typed uses and a retired parent's deep Error counters on re-entry, including settlement during retirement. Preserve the discriminating observations when replacing old window fixtures. Report only material gaps in the revised checks.

## Optional final challenge if resolution order is proposed

`unordered` iterates values in resolution order. This is a new observable sequence. Body completion order and the kernel's physical Scatter delivery order have no such authority.

```js
items = [A, B]
u = items | unordered
```

Hold both values. Resolve B then A, then reverse the settlements on a fresh run. Compare copying the items, returning the first one and issuing a sequential effect in `each`. Also run concurrent `for` with the bodies finishing in the opposite order. Compare `ordered` on the same capture. Identify exactly which observations can vary with the resolution sequence. Replay a fixed sequence through ordinary effect and control ordering. Check that the source layout, its recovery and independent readers remain protected.

Start a reader immediately, a second after both values settle, and a fresh view after settlement. Compare recording order from view creation with observing readiness per traversal. What evidence survives collapse or a slow reader? Check already-ready ties, a rejected payload, a nested pending child, a value that resolves before its survival is certain and a synthesized report whose exact Error is still pending.

With `of 1` or `each`, let the only ready value release the held first source slot. With `of 5`, put that value sixth. Check whether using source-rank credit blocks the promised first item. Separate the cost of discovering ready values from the number of active bodies. For N arbitrary resolutions, price subscriptions, buffered order and release for unused, replayed and abandoned views. Compare a consumer of the shared engine with any proposed change to Array storage.

## Give a decision

Open with a verdict and rank only material findings. For each, give exact locations, the smallest witness and control, the cheapest competent fix after implementation, what that fix would undo, and a recommendation with its tradeoffs. Identify a plausible wrong implementation that passes the planned checks and the smallest observation that distinguishes it. Use existing experiments where they decide in time.

Separate decisions needed before affected L0 cases, before Phase 2 interfaces freeze and before extending the pilot beyond Gate A. Identify any Phase 0 evidence that would otherwise disappear. Bring the user only genuine policy choices, with the same program under each option. If nothing consequential remains, say so and recommend the next executable check. Do not require agreement among reviewers or another broad round as a condition of progress.
