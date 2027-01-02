# Simplify the Array engine architecture

You are reviewing a pre-integration Array engine for Cascada. Develop a design that prevents recurring classes of bugs. Work independently, read the repository and report your recommendation. Leave the repository unchanged. Do not implement kernel integration.

The ordinary public API still uses the incumbent. The code in [src/array](../../src/array/) is an executable pilot for the rewrite. The [reference interpreter](../../test/reference/array-worlds/README.md) is independent. State which revision you examine. Several reviews found wrong early answers, lost bindings, missed wakeups and unbounded work in the pilot, often only when combining individually plausible operations. Many reproductions now pass. Treat the fixes as evidence about the design. Distinguish past failures, current limitations and newly verified defects.

**What would make a correct edit stay correct when other edits, deliveries, observations and repairs surround it?** Develop at least one concrete design from first principles. Compare it fairly with keeping the present architecture and improving implementation and testing. You can change the representation, interfaces, division of responsibilities or fundamental abstractions. A list of local patches or additional tests alone will not answer the question.

## Start with the contract

Read [AGENTS.md](../../AGENTS.md), [runtime boundaries](../data-limitations.md), [methods](../array-method-specification.md), [Scatter](../array-scatter.md), [assignment](../array-scatter-assignment.md), [typed uses](../array-typed-thenables.md) and [iteration](../array-iteration-views.md). Use the [architecture](../array-engine-architecture.md), [handoff](../array-engine-handoff.md), [guardrails](../array-rewrite-plan-claude.md#511-guardrails) and [stop rules](../array-rewrite-plan-claude.md#9-risks-and-stop-rules) to identify existing commitments and integration gaps.

Preserve all-ready sequential results and effects, immutable captures, synchronous progress, required early answers, scoped mutation, causal Error evidence and last-use release. A caller may need an early answer to release the very input still pending. A possible overflow alone adds no wait. Actual overflow fails the affected result under D12. Delivered answers and committed effects stand.

The target has read-only `length` and explicit `resize!`. A write or deletion of a read-only name records a non-blocking rejection. An undecided required sort holds work on that Array including repair. Established failure can be repaired before its exact cause arrives. Ordered iteration uses indexed positions followed by at most one compound Error. A prefix may omit a suffix. Complete can refuse traversal. `loop.structuralError` describes the extra binding. The same Error in a real slot after repair is ordinary. Allow for future streaming of causes inside a compound Error.

If a specific contract is disproportionately expensive, give the smallest example distinguishing your alternative, the caller impact including feedback, and the code, work or state it removes. Mark the decision explicitly. Do not silently change a deadline or appeal to a matching sample as proof.

## Evidence to explain

Read the [composition review](../array-engine-decisions.md#composition-and-evaluator-review), [preflight](../array-engine-decisions.md#preflight-for-the-kernel-spike), [reader review](../array-engine-decisions.md#reader-and-composition-review), [mixed lengths and cursors](../array-engine-decisions.md#mixed-lengths-and-cursor-review) and [longer histories and reader work](../array-engine-decisions.md#longer-histories-and-reader-work). Identify common causes across revisions. Use K and J as independent held inputs, E as a failure and M as the largest native Array length.

| Example | What a design must explain |
| --- | --- |
| Trim `[1]` to K, assign 6 at 0, append 7, prepend 9. Try a front splice instead. | Index 1 may be 7 or 6. A conditional supplier, a stored Error and a rejection have different consequences for the next edit. |
| On `[]`, fail `resize!(E)`, push 1, trim to K, insert 9 with `splice!(J,0,9)` and take `slice(-2)`. | For J = 3 the cut keeps every slot. K = 0 keeps E at gap zero. K = 1 excludes E. Show where the information about both ends lives before either input arrives. |
| Fail a resize of `[1]`, grow to K, insert 9 at −2, join with `[]` and take the first slot. | K = 3 can force Complete refusal. A change in grouping cannot erase marker or gap evidence. Explain what survives at width zero. |
| `b = [1,2].concat(K)`, iterate `b.slice(1).concat(b)`. Separately, delete at K on `[,2]`, copy 0 over 1, insert 9 at J, deliver K = 0 then J = 1. | Distinguish repeated uses and actual destinations. A known field cannot be withdrawn. A receipt cannot establish that a missing occurrence still exists. Deliver 9 exactly once. |
| `b = [0].toSpliced(K,J,9)`, delete slot 0 and repair b. Deliver J = E, then K = −1. | Until both controls arrive, keep the hole already accepted by the prefix reader. Distinguish the final indexed loss from a loop interruption. Explain how this survives when one input supplies two arguments. |
| `a = [1].concat(G,9)`, then `a.copyWithin!(0,K,F)` and `a.flat(1)` with distinct failures F and G. | Complete refuses. With K = 0 its reason is G. With K = −1 it is F and G. With K = 1 a deep query finds both but only G explains refusal. Show how later deliveries preserve that distinction. |
| Sort `[2,1]` with K, repair, pop, search for 2. Repeat the sort and repair pair many times. | Success and failure can leave different members. Twelve pairs used to create 4,096 alternatives. Explain how to bound the history and keep unrelated work moving. |
| A full Array joins K, then loses one position. A different reader uses a linked Array with an open producer. A delivery callback installs another reader. | Decide M and M − 1 on success while retaining the earlier overflow obligation. A late failure must reach still-dependent readers before a stale result escapes. |
| Start with `[1]`, issue N insertions `splice!(K_i,0,7)` and observe every prefix. Also flatten a graph with two references to the preceding empty child at each level. | Separate work on explicit data, necessary answers and unfinished history. Explain sharing, repeated occurrences, cancellation and ancestry. |

Use the [pilot checks](../../test/array-pilot/README.md), [longer histories](../../test/array-pilot/long-histories.mjs), [reader counters](../../test/array-pilot/observer-work.mjs) and [measurements](../../test/array-pilot/MEASUREMENTS.md). Shared exact-length work does not demonstrate the cost of other readers. With 200 insertions, the Error readers made 1,353,400 dependency registrations. With inputs delivered in issuance order, the same readers needed 20,100 edit evaluations during delivery when installed oldest first and 1,333,500 when installed newest first. Explain how to prevent cubic work for either reader order. Include the [component budgets](../array-engine-architecture.md#component-budgets) and all costs moved into the kernel or clients.

## Deliver a decision

1. Identify the few underlying causes that explain the most failures. Show which invariants currently rely on manual propagation or repeated decisions.
2. Specify the data, operations, dependencies, refinement rules, lifecycle and complexity of your strongest design. Use compact pseudocode or types where they make an invariant testable. Walk several examples above through issue, intermediate deliveries and completion. Include one failed prerequisite and one reader that closes early.
3. Identify which faults become impossible by construction, which are easier to detect, and which remain possible. Try to break your own proposal with a different composition. Account for both ordinary ready calls and adversarial schedules.
4. Compare the options against the same criteria. Name what disappears and what replaces it. Recommend the smallest discriminating experiment before integration, with an independent expectation, measurements and rejection criteria. Give confidence and unresolved choices. Say whether the evidence supports redesign, targeted changes or continuing with stronger tests.
