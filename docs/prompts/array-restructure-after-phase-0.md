# Choose the Array implementation order after Phase 0

Use the completed Phase 0 evidence to recommend **how to build the new Array engine and when to retire the old one**. I want a clean architecture and am willing to discard substantial code. I also want to avoid building things twice. Start with a read-only discussion. Leave the implementation, plan edits and branch changes for the agreed next step.

## My proposed sequence

Treat each step as a hypothesis. Reorder, combine or remove steps where the evidence warrants it.

1. Delete everything we will no longer need or would be better off rewriting from scratch. We can consult the original in Git.
2. Rename and move what survives, assign responsibilities to their new owners and create the new files.
3. Refactor the surviving code.
4. Lay out the architecture with interfaces and stubs for the parts we understand. Review how the whole system fits together before implementing the algorithms.
5. Implement reusable, well-encapsulated components, including complex algorithms with simple interfaces.
6. Propose the remaining sequence through the first working example, the kernel pilot, full implementation and cutover.

## Ground the recommendation

Identify the current revision, relevant working-tree changes, the recorded Phase 0 baseline and any work already underway. Read [AGENTS.md](../../AGENTS.md), [data limitations](../data-limitations.md) and the [Array rewrite plan](../array-rewrite-plan-claude.md), especially §§5.11–5.15, 7–8, 10 and the implementation prompts. Locate the Phase 0 catalogue under `test/array-cases/`, its runner, invariants, inventory, measurements and outstanding findings. Follow its references into the actual callers and tests. If evidence is missing, say which conclusions depend on it and continue with the rest.

Keep the agreed observable behavior, including recovery, concurrency and timing. The incumbent trace records what happened. L0 independently specifies what should happen. Reopen a semantic decision only for a concrete new consequence. Keep the decision to extend the pilot beyond Gate A with me.

## Questions that should decide the order

- **What can we delete first?** Compare early deletion on the rewrite branch with starting in a clean module tree and removing old code as callers migrate. The current §5.15 rule ties deletion to replacement tests and measured work. Evaluate whether changing that rule is worthwhile. Distinguish access to historical source from the ability to execute the baseline, compare workloads and exercise the real kernel during the pilot.
- **What survives inside a discarded module?** Trace at least one mixed case, such as rope balancing inside `array-layout.js` or bound arithmetic inside `array-width.js`. Identify the last caller, private test or instrumentation dependency, the replacement and when each can move. Look for refactoring that the next step would throw away.
- **What can we design up front?** Sketch the module boundaries, dependency direction and owner of each shared fact. Walk one pending `splice!` through both outputs, a captured reader, publication and release. Identify which interfaces are stable enough to stub and which need evidence from the coordinate, Scatter or kernel experiments. Explain how tests would detect accidentally reaching a stub.
- **What should we implement first?** Compare building reusable components first with taking one small program through the whole path first. For each proposed early abstraction, name its actual consumers, independent tests and the cost of changing its interface. Consider classes, functions and existing primitives on their merits.

## Give me a decision

Lead with your recommended sequence and the strongest reason to choose it. Show what changes from the current plan. For each stage give the concrete work, what can be run and verified, what can be deleted, and what evidence permits the next step. Identify where L0, the Phase 2 experiments and the seven Gate A groups fit. Include the first practical change and the plan sections or prompts that would need revision.

Bring me only choices that materially change behavior, cost, risk or the ability to verify the rewrite. For each, give the alternatives, your recommendation and the last point at which we can still change course cheaply.
