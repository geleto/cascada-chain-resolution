# Audit Scatter and the Array rewrite for decisions that will be expensive to change

Review the proposed design from first principles. Work read-only. Give me the decisions worth making **before we invest in implementation**.

Imagine the rewrite is implemented faithfully and passes its planned checks. Which mistakes could still force us to redesign the engine, change what programs mean, or throw away a substantial amount of work? Which better designs would we wish we had considered while we could still choose them cheaply? Also look for requirements that a faithful implementation could never satisfy together.

Search as hard for ways to simplify the design or improve recovery and concurrency as for defects. A correct proposal can still commit us to building machinery we could avoid entirely.

> [!IMPORTANT]
> **Check [which Error delivery phase applies](../array-recovery.md#error-delivery-across-phases).** The rewrite gives completed diagnostics. [Streaming compound Errors](../streaming-compound-error-causes-plan.md#reports-in-prefix-and-ordered) will let Cascada inspect confirmed children earlier. A wait solely for other owed causes is already covered. Report a wrong dependency, delayed binding or effect, lost cause, unnecessary retention or an interface that prevents the planned streaming delivery. Distinguish early inspection from exact collection in both phases.

## What belongs in this review

For each candidate, try to fix it **after implementation, before release**, as cheaply as a competent maintainer could. Trace the consequences of that fix.

- What decision creates the problem or forecloses the improvement? Where is it first made?
- What information has been lost, what behavior has been promised, or what work has already been built around it?
- Could a change behind one existing interface fix it while preserving other guarantees? Could we defer the choice by keeping that interface narrower?
- What specifically would we have to undo, rebuild or renegotiate later? What does changing it now save? When is the last cheap opportunity?

Report an item only if the difference is material. Count the cost of building a large unnecessary subsystem even if deleting it later would be easy. Identify any further cost that arises only once callers depend on the released behavior.

Leave out local formula fixes, isolated edge cases, routine tests, wording, tuning and interchangeable implementation choices. A long list of tests and documents that would need updating is weak evidence on its own. A one-line program belongs here if it exposes a fundamental problem. Report the underlying decision once, however many examples it affects.

## Scope and sources

Use the supplied snapshot or the current working tree, including staged, unstaged and new relevant files. Identify the Git and document revisions. Work independently before consulting earlier reviews.

Read the following paths relative to the repository root.

- `AGENTS.md` and `docs/data-limitations.md` for runtime invariants and established boundaries.
- `docs/array-rewrite-plan-claude.md`, including the implementation prompts, experiments, stop rules and acceptance gates.
- `docs/array-scatter.md` (D26), `docs/array-scatter-assignment.md` (D30), `docs/array-method-additions.md` (D31), `docs/array-typed-thenables.md` (D32) and `docs/array-iteration-views.md` (D33).
- `docs/array-recovery.md`, `docs/array-method-specification.md` and `docs/declined-optimizations.md`.

Follow relevant obligations into `iterate-plan.md`, `docs/integration.md`, `docs/error-handling.md`, `poison-policy-plan.md`, `repair-simplification-plan.md`, source and tests. Use `docs/array-rewrite-history.md` to check prior alternatives and superseded assumptions.

Keep Scatter central. Follow a decision through the shared Array engine, kernel, compiler and callers wherever they would have to live with it. Cover `ordered`, `prefix` and `complete` where they share recovery, capture, expansion, traversal and repair. Use the [retired window proposal](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-uncertainty-window.md) only for historical comparisons.

Distinguish current kernel behavior, the intended rewrite, and proposals for later work. Give approved choices their strongest reasonable interpretation. Reopen one when a new witness, a missed cost or a materially better alternative justifies it.

## Derive the behavior independently

Start with one ordinary JavaScript Array and the all-ready program in issuance order. Distinguish holes from present `undefined`. Record aliases and save the logical version at each capture. Apply each intentional language difference explicitly, including bounded replacement and failure recovery. After each failure continue from the recovered state. Separately ask whether that recovery makes sense and whether asynchronous execution reproduces it.

- Which values did the failure affect? Each must carry the required poison. Which unaffected values can still be used independently?
- Which Errors still affect this particular result or effect? Account for every one. Require a reason for each Error that survives a correction or appears in another result.
- How would a caller naturally correct the problem? Try overwrite, removal, a clean selection, a valid retry, shallow repair and replacement. Follow the next edit, an independent failure and a retained earlier version. A retry is a new operation. Shallow repair cannot reconstruct overwritten data.
- What does each observer need, and when? Separate the direct result, the published receiver, a sibling result, earlier captures and ordered effects. Include prescribed writes and identity even if all indexed values agree.

Could two careful implementers derive incompatible behavior that would require different state or interfaces? Use these principles to resolve apparent choices before asking me. A difference from a hypothetical successful execution can be intentional. Explain any case for choosing a different recovery rule in terms of what the caller could then do.

## Challenge the design

### 1. Find information that a later operation will need

Start at a demanding consumer and work backwards to the earliest point where its inputs could be lost. Then construct two reachable histories that look identical at that boundary. Give both the **same continuation** and find the first required difference. Check every fact the proposed consumer can legally derive, including opaque references and captured versions.

For example, run these two histories on fresh Scatter Arrays. Every use of `badE` carries the same Error leaf E.

```js
a = ["A"]
a.growTo!(badE)

b = ["A"]
b.growTo!(badE)
b[badE] = 9
b[0] = "A"
```

Each now contains `["A"]`, reports E once through `getErrors` and delivers the same terminal loop report. Apply `a.length = 1` and `b.length = 1`. Both lose the terminal structural gap. Only `b` still owes E for the rejected write. This rules out using the combined report as the sole record. The current design already separates those uses. Look for an equally decisive case it misses.

Try the converse. Can a caller distinguish equivalent histories solely because of storage shape, collapse, query order, sharing or settlement order? Respect the documented exceptions.

Use sequences that force different interpretations of the same information. Choose the ones most likely to defeat the design, then invent others.

- Split one occurrence, remove its first surviving gap, rejoin both splice outputs and select again. Contrast two independent expansions of the same source. Track local causes, multiplicity and missing width separately from diagnostic identity.
- Let a pending or failed control change only a gap, including on zero indexed cells. Compare selection with iteration over the original, an ordinary handoff with expansion, and a retained nested Array with a converted one.
- Combine a failed point selector, a clipped range and a structural failure. Compare deletion, dense `with`, a directional resize and a static length write. Follow scope poison, placement status, indexed Errors, rejection and structural evidence through separate corrections.
- Limit repair capacity, free space, edit and repair again. Check that spent fragments cannot return and that independent evidence remains reachable. Compare actual overflow with uncertainty about width.

These are starting points. A case already covered by the plan earns space only if it exposes a new consequence.

### 2. Find commitments made too early or dependencies imposed too widely

At issuance, suspension, first delivery, publication, collapse and release, ask what becomes irreversible. Can the design still produce every required outcome without retracting a binding, replaying a host action, recapturing a newer version or retaining the entire past?

Compare ready, synchronous and held inputs. Reverse independent settlements and include invalid and rejected outcomes. Apply §5.16 and the documented exceptions. Distinguish an answer owed now, a permitted wait and an unsafe early answer. Justify a wait with two legal completions that differ for this observation, an outstanding required effect or the specific rule allowing the wait.

Try a caller that can release a held input only after receiving a clean selection, a report binding or an independent result. Distinguish a real dependency cycle from an input that may legitimately never settle. Exercise two readers, early exit and a retained capture. Separate Boolean certainty, exact causes, logical credit, permission to run a body and native export.

Look for a boundary that forces unrelated work to wait. For example, can a suffix answer `lastOffsetOf` while the prefix width is held? A helper that needlessly asks for the length is a local fix. An interface that erases the rear anchor and requires every client to know the length would merit review. Seek other families of useful early answers a shared fact could unlock.

### 3. Design a simpler alternative

Design a credible alternative **even if the proposal is correct**. For the most complex part, first sketch how you would satisfy the observable requirements if none of the proposed components existed. Compare that with the smallest change to the current proposal. Try deleting a concept, deriving a fact, moving responsibility or replacing several paths with one transition. For a large recurring cost, also examine the observable rule that creates it.

Trace a difficult operation from its issued edit to kernel publication. Follow the relevant questions (`Shape`, `Range`, `Members`, `ErrorBound`) through private Scatter operations and incremental evaluation. Identify who knows each fact first, who owns it and who needs it last.

- Can one edit describe both outputs, recovery and effects without clients normalizing controls again?
- Can `add`, `project`, `combine`, `summarize` and `first` keep fragments and local evidence private through selection, terminal delivery and repair at capacity? Can the kernel publish and retire versions without understanding fragments or duplicating selection policy?
- Can one evaluator serve fresh and incremental execution while the kernel retains mutation authority, host actions, graph ownership and Error collection? Does any client have to decide the same question again?

For each distinction you would remove, seek the smallest continuation that needs it. Compare the strongest versions of both designs on the same healthy, failed, pending and repaired programs. Name the state, transitions, coupling and work that disappear **and** what replaces them. Count cost moved to other layers. State any loss of behavior, precision or concurrency explicitly. Distinguish a simplification that preserves the contract from a proposed policy change.

### 4. Test whether the work bounds are achievable

Construct a growing family with small inputs or observations relative to the work you suspect. Try independent histories joined and split repeatedly, shared causes with many distinct supports, repeated zero-cell expansions, a bounded query after many pending edits, or readers that release different versions at different times.

Separate logical output and required retained versions from visits, copies, subscriptions, wakeups and retained history. Check the healthy path too. Use an argument or measurements at increasing sizes. A slow naive implementation proves little. Try a better implementation behind the same interface. Account for compressed runs and sharing before claiming work proportional to logical width. Identify the exact promise, representation or ownership decision that still forces the cost, or the substantial work a different design would avoid.

## Verify what matters before committing to it

Use the smallest independent proof or experiment that could change the recommendation. Run temporary in-memory models where useful. Compare native healthy behavior, tagged missing items where the coordinates agree, and an explicit sequence of cells and gap tokens for recovered edits. Reduce capacity for exhaustive cases and check the real sparse limit separately. Avoid importing the proposed formulas into the reference. Give a nearby control that changes the decisive condition. Say what you ran and what it establishes.

Check whether the planned verification could pass with the mistake intact. Could the L0 oracle encode the same wrong assumption as the evaluator? Could L1 and L2 agree while the kernel violates a promise? Name a specific wrong design the checks would accept and the observation that would expose it.

Identify the latest point at which we can decide cheaply. Use the phase boundaries in the plan.

- **Before encoding the affected L0 expectations**, settle observable semantics and independent reference cases. Identify any earlier Phase 0 evidence that must be preserved.
- **Before freezing Phase 2 interfaces**, settle what facts must survive, who owns them and whether the design admits the required work bounds.
- **Before extending the pilot beyond Gate A**, establish the assumptions that need real kernel publication, progress or release.

Use the plan’s existing experiments and gates wherever they decide the question in time. For example, Phase 2 already compares representations for [overlapping starts](../array-scatter.md#overlapping-starts). An objection to a shared assumption or a case the comparison cannot distinguish could warrant action now. Recommend earlier work only if a consequential commitment precedes the evidence or the proposed check cannot discriminate between the alternatives. Give the smallest additional check, its pass and fail outcomes and which choice each changes. Leave routine verification in its assigned phase.

## Report

Open with the revision and a short verdict. **What should change now, what can safely proceed, and which decision, if any, must wait for evidence?**

Rank findings by the work saved and how soon the choice becomes expensive. Distinguish demonstrated problems, worthwhile improvements and consequential unresolved risks. Cover four points for each finding.

1. The decision and exact source locations.
2. The smallest distinguishing program, cost argument or design comparison, with a control. Show the first observable difference or the work eliminated.
3. The cheapest plausible later fix, why it falls short or costs much more, and the specific work that would have to be redone.
4. The recommended change, its tradeoffs, the latest safe decision point and a focused acceptance check.

Separate actionable recommendations from decisions I need to make. Bring me only genuine policy choices that remain after applying the principles. Show the same short program under the viable options, including timing, failure and recovery where relevant. Recommend one and explain why.

Close with a brief account of the strongest challenges tried and any material limits on the verdict. Omit lists of routine follow-ups, rejected minor concerns and already scheduled work. If no decision clears the threshold, say so. Do not manufacture findings.
