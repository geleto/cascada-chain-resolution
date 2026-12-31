# Choose how to restructure Array within the rewrite plan

**Work read-only.** Recommend how to organize implementation within the [Array rewrite plan](../array-rewrite-plan-claude.md). Leave plan edits, branch changes and implementation for the agreed next step.

I expect to discard much of the current Array implementation. Design from the agreed contracts and responsibilities. Keep code that serves them well and avoid refactoring code we will replace.

## My proposed sequence

You may change any step or replace the entire sequence. Compare any alternative with the strongest practical version of my proposal. How clearly does each assign responsibilities? How much work would we throw away? What can we verify along the way, and how soon can we test the design through the real kernel?

1. Delete everything we will no longer need or would be better off rewriting from scratch. We can consult the original in Git.
2. Rename and move what survives, assign responsibilities to their new owners and create the new files.
3. Refactor the surviving code.
4. Lay out the architecture with interfaces and stubs for the parts we understand. Review how the whole system fits together before implementing the algorithms.
5. Implement reusable, well-encapsulated components, including complex algorithms with simple interfaces.
6. Propose the remaining sequence through the first working example, the kernel pilot, full implementation and cutover.

## How the proposal fits the plan

Use the existing [phases and exit criteria](../array-rewrite-plan-claude.md#7-phases) to judge each sequence.

- **Phases 0–1.** Phase 0 is complete. Prompt 1 creates `array-engine` from `main` and starts L0. The incumbent trace records what happened. L0 independently specifies what should happen, including recovery, concurrency and timing. Reopen a semantic decision only for a concrete new consequence.
- **Phase 2.** The whole-engine design is the natural place for the architecture review in step 4. Use §§5.11–5.12 for ownership and dependency direction. The [coordinate comparison](../array-rewrite-plan-claude.md#coordinate-composition-in-phase-2) informs the coordinate and cache interfaces before they are frozen. Implementation covers the pilot evaluator and focused experiments, including E7.
- **Phase 3.** Integrate the [seven Gate A groups](../array-rewrite-plan-claude.md#gate-a-checklist) with the real kernel under the agreed stop rules, starting with groups 1 and 2. I decide whether to continue, revise or stop.
- **Phases 4–7.** If approved, extend the pilot in place through L1 and L2, integrate all routes on the branch, retire the remaining old paths, audit and cut over to `main`.

Allow for stages when much of the existing suite cannot run on `array-engine`. Early restructuring may support only dependency checks and design review. New component tests can reuse scenarios and workloads before integration makes the existing public tests runnable again. Preserve what each test proves. Gate A still requires all seven groups through the real kernel.

## What still needs deciding

Identify the current revision, relevant working-tree changes, the Phase 0 baseline, the §5.15 reference revision and any work underway. Read [AGENTS.md](../../AGENTS.md), [data limitations](../data-limitations.md) and the main plan, especially §§5.11–5.15, 7–8 and 10–11. Follow the [Phase 0 catalogue and corrections](../../test/array-cases/README.md#corrections-to-the-reference-lists) through its runner, invariants, inventory, measurements and outstanding findings into callers and tests. Flag missing evidence where it affects a conclusion.

- **Step 1. What can we delete first?** [§5.15](../array-rewrite-plan-claude.md#515-rewrite-extract-or-keep) requires replacement tests and matched workloads before deletion. §10.3 retains the incumbent suite and Prompt 3 keeps other routes working during the pilot. Compare that approach with earlier deletion and a separate runnable incumbent checkout. What must stay on the branch to prove Gate A, including mixed handoff? What would we maintain solely to keep old tests running? Identify what can go immediately, the last dependency for each deferred group and how to preserve [migration checks](../array-rewrite-plan-claude.md#83-mechanical-migration-checklist) such as the failed `fill!` conversion.
- **Steps 2–3. What moves and what needs refactoring?** Trace a useful part of a module we expect to replace, such as rope balancing in `array-layout.js` or bound arithmetic in `array-width.js`. Show the new owner, how to move that part once and when its callers, private tests and instrumentation can follow.
- **Step 4. How much can we specify up front?** Trace `[7, 8].splice!(K, 0, 9)` while K is held and after settlement. Cover both outputs, a captured reader, publication and release. Identify who owns each shared fact, which interfaces need experiments and where stubs would help. Explain how tests would catch an accidental call to a stub.
- **Steps 5–6. Which components, if any, should precede the first working example?** For each candidate, name the real consumer, independent test and cost of changing the interface. Consider complex algorithms with simple interfaces. Identify what the first example proves and what can wait until after Gate A.

## Give me a decision

Lead with your recommended sequence and the strongest reason to choose it. Give the first practical change and say what can proceed alongside L0. Map the work to the existing phases, showing what remains runnable, what can be deleted and the evidence needed to proceed. For each [test family](../../test/array-cases/PRIVATE.md) that becomes unavailable, say when and how equivalent or stronger coverage returns. Explain any departures from my proposal. List separately any changes needed in the plan and its implementation prompts.

Bring me only choices that materially change behavior, cost, risk or the ability to verify the rewrite. For each, give the alternatives, your recommendation and the last point at which we can still change course cheaply.
