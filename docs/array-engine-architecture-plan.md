# Array engine architecture plan

Use this plan to develop and review the [Array engine architecture](array-engine-architecture.md). Find the operations the methods have in common, design from the caller’s side and check that the parts work together. Keep the best current design in the architecture itself.

The [implementation reference](array-engine-architecture.md) now records the Phase 2 choices. Follow [Step 9 evidence](#step-9-validate-the-choices-in-prompt-2), [the pilot](../test/array-pilot/README.md) and [the handoff](array-engine-handoff.md) to check those decisions against the contracts. The earlier steps remain the review procedure for a change.

## What belongs where

| To answer | Read or update |
| --- | --- |
| What must the caller observe? | The [functional specification](array-method-specification.md) and its companion contracts define values, failures, effects, identity, timing and required release. The [work bounds](work-bounds.md#controlled-array-work) constrain every design. |
| How should we design this interface? | This plan gives the [eight categories](#eight-categories-of-abstraction), [worked design process](#how-well-develop-the-architecture) and [Phase 2 handoff](#what-prompt-2-delivers). |
| What interface should I implement, and why? | The [architecture](array-engine-architecture.md) gives the responsibilities, examples, decisions and their rationale. Update this single implementation reference in place. |
| What work must run, and when can we proceed? | The [rewrite plan](array-rewrite-plan-claude.md#7-phases) owns the constraints, experiments, verification and approvals. [Prompt 2](array-rewrite-plan-claude.md#prompt-2-engine-design-and-pilot-evaluator) is the work order for the design and pilot. |

The [runtime contract](data-limitations.md#logical-arrays) and [independent expectations](array-engine-decisions.md) remain the checks on the design. Trace any disagreement before changing either.

**Where to record a decision.** Imagine replacing a tree with a linear scan on a small input. The expected answers, effects, deadlines and release points stay the same. Describe those requirements and their counterexamples in the functional specification. Describe the structure, its interface, its invariants and how it meets the work bounds in the architecture. Keep the phase assignment with the corresponding check.

For example, a cursor advancing past an occupied gap still owes the terminal once. A new slice can exclude that gap or change its position. The [selection and reporting rules](array-scatter.md#one-terminal-report) decide the answers. The [private Scatter operations](array-engine-architecture.md#scatter-range-container) explain how the engine distinguishes the two requests.

Use the [contract revision process](array-rewrite-plan-claude.md#516-early-answers-and-implementation-cost) if a proposal would change observable behavior. Update the affected contract and independent expectation together. A different representation that preserves the contract needs only its design rationale and evidence.

## Eight categories of abstraction

Each category gives a reason to introduce an abstraction. Several reasons can apply to one piece of code. For example, a cut describes the part of an Array selected by a request. It preserves the meaning of the request and lets several methods share one calculation.

| Category | Question to ask | Example in the architecture |
| --- | --- | --- |
| 1. Encapsulation | What should a caller be able to do without learning the representation? | Read a span or ask about a gap without seeing either [private tree](array-engine-architecture.md#private-structures). |
| 2. Shared operations | Which decision would otherwise have to be made twice? | Use the [same cut](array-engine-architecture.md#shared-operations) for selection, replacement and copying. |
| 3. Cohesion | Where would a maintainer look for the rule that makes a method different? | Put the [method definitions](array-engine-architecture.md#method-definitions) together and group them by family. |
| 4. Kernel integration | What does each kernel caller need to supply and receive? | Bind the [adapter](array-engine-architecture.md#kernel-integration) to a captured version and ask for just the needed fact. |
| 5. Semantic representations | Which two programs would look identical if we dropped a fact? | Preserve [presence separately from value](array-engine-architecture.md#what-a-version-preserves) so a copy can distinguish a hole from present `undefined`. |
| 6. Policies | Can consumers reach different answers without duplicating traversal? | Give [searches and iteration views](array-engine-architecture.md#consumer-policies) their own interpretation of shared facts. |
| 7. Lifetimes and state transitions | Who may advance a decision and when can each use end? | [Release an insertion payload](array-engine-architecture.md#input-lifetimes) while the removed batch still needs the cut. |
| 8. Interchangeable implementations | Can we change how a fact is obtained without changing a rule? | Run [one evaluator](array-engine-architecture.md#one-evaluator-in-two-modes) with linear scans or live indexes. |

Prefer a function for a calculation, an immutable description for a choice, a module for a private representation and an existing owner for work that spans deliveries. Introduce a stateful object when its operations must maintain an invariant together. These eight categories imply no particular number of classes or files.

## How we'll develop the architecture

Use steps 1–8 in short passes, starting with the [questions that can change several interfaces](#which-risks-to-check-first). Step 9 tests the proposal in Prompt 2. The [open design questions](array-engine-architecture.md#open-design-questions) and their alternatives live in the architecture.

Build on the same examples. Use the opening insertion to check progress and a [splice with two nonempty outputs](array-engine-architecture.md#two-nonempty-outputs) to check ownership. Step 3 sketches the calls, step 4 assigns decisions, step 6 adds delivery and release, and step 7 checks that the calls fit together. Revisit only the steps affected by a counterexample. The [review checklist](#what-to-have-ready-for-prompt-2) needs no separate report or approval.

| Design question | Steps |
| --- | --- |
| What must the engine express? | [1. Constraints](#step-1-establish-the-constraints) · [2. Fundamental operations](#step-2-discover-the-fundamental-operations) · [3. Ideal callers](#step-3-sketch-the-ideal-callers) |
| Where does each decision belong? | [4. Abstractions](#step-4-review-each-boundary-using-the-eight-categories) · [5. Laws and ownership](#step-5-define-interface-laws-and-ownership) · [6. Interactions](#step-6-trace-progress-and-release) |
| Does it work as a whole? | [7. Assembly](#step-7-assemble-the-whole-design) · [8. Alternatives and change](#step-8-simplify-and-rehearse-changes) · [9. Validation](#step-9-validate-the-choices-in-prompt-2) |

Judge the design by what a maintainer or caller can actually do.

- **Intuitive.** Can someone predict what the call returns now, what can arrive later and whether it writes, using only the interface and its example?
- **Elegant.** If a rule changes, can we identify one place to change it? Check that ready execution, deferred execution and Error queries all use that rule.
- **Practical.** Can a healthy call stay synchronous, a short search stop early and a discarded output release its inputs while another output is pending? Identify any extra work on the common path.

### Which risks to check first

Start with the smallest programs that could invalidate a shared interface. Work through their constraints and caller sketches before filling in routine method variants.

| Risk | First check |
| --- | --- |
| Scatter composition | Can [two images of one gap](array-engine-scatter-storage.md#one-gap-with-two-images) stay separate for selection and still report once? Can the [existing projection handle a shift](array-engine-architecture.md#shifting-and-reversal)? |
| Coordinate reuse | Can a [reused block](array-rewrite-plan-claude.md#coordinate-composition-in-phase-2) preserve the answer and deadline when an earlier bound tightens? Identify the work needed to prove reuse safe. |
| Typed handoff | Can a [ready Error](array-engine-architecture.md#typed-handoff) cross a temporary while its permission to veto remains undecided? |
| Kernel dependencies | Can [conversion of an Array argument](array-engine-architecture.md#conversion-and-the-adapter) ask about its input and supply evidence to the invoking operation without a reverse import? |

For each open question, keep **one deciding comparison** alongside the alternatives. Give the smallest distinguishing program, required result and timing, work and release bounds, and a concrete reason to reject either design. Link existing experiments. Use paper traces to rule out invalid choices early and leave measurements to the assigned phase.

### Step 1. Establish the constraints

Start with the sequential, all-ready program. Write the values, effects and identity changes the caller sees. Vary one input across separate runs with synchronous delivery, later success, rejection and no delivery. For each observation mark what must finish now, what may wait and what would be wrong to deliver. Keep a capture from before the edit. Check the same observations on it.

Separate the [behavioral requirements](array-method-specification.md) from [kernel responsibilities and import rules](array-rewrite-plan-claude.md#511-guardrails) and from choices we can still change. Include the cost of the common case. In the [held insertion](array-engine-architecture.md#one-edit-several-answers), the loop count must be available before the exact indexed length. The kernel owns publication. How the engine stores gap evidence is still open.

**Result.** For each disputed decision, identify the caller, a program that needs the answer and a similar one that must wait. If the caller needs the answer to release the input, make that dependency explicit.

### Step 2. Discover the fundamental operations

Read across the [method families](array-engine-architecture.md#method-definitions). Describe what happens to a captured input in ordinary verbs before choosing functions or classes. Start with [select, replace, overwrite, reorient and expand](array-engine-architecture.md#shared-operations). For each verb, find a second caller and the first case where sharing the whole operation would be wrong.

For example, `splice!` needs selection and replacement. `copyWithin!` needs selection and overwrite. Selection, replacement and overwrite can share coordinate arithmetic. A replacement can move gaps or change width. An overwrite keeps the receiver’s gaps and width. A single replacement helper with a growing list of switches would obscure that difference.

Account for the remaining families too. What facts can search, text and traversal ask for without making another edit? Where do open production, recursive discovery, repair and comparison require their own rules? Try expressing one operation in terms of the others. What distinction disappears?

**Result.** A small vocabulary with examples of reuse and a reason for each exception. Revise the shared operations and family descriptions together. Several verbs can use the same node kind or share a file.

### Step 3. Sketch the ideal callers

Write the code we would like to read, first for a method author and then for a kernel consumer. Begin with the successful call. Add a pending control, ordinary failure, a veto where permitted, structural evidence and publication one at a time. When a call becomes harder to understand, identify which decision the caller has had to learn.

For [`splice!`](array-engine-architecture.md#one-cut-two-outputs), the definition should be able to name one cut, select the removed batch and replace that selection. On the other side, a [reader](array-engine-architecture.md#reading-a-version) should be able to request a known suffix without resolving the prefix. For a private structure, sketch one read and one update before choosing its representation.

Use the examples that challenge the current choice first. Each pair exposes a different reason to revise a caller or its contract.

| Start with | Then try | What to produce |
| --- | --- | --- |
| `slice` and `sliceCount` on two cells | A negative start beyond the front, an omitted end and a gap with no cells | Two [short definitions](array-engine-architecture.md#what-a-definition-should-express) and the information their shared cut must preserve |
| `splice!(1,2,X)` on four cells | A held count, [held insertion](array-engine-architecture.md#one-edit-several-answers), veto and held payload | How both outputs share a cut and release different inputs |
| An overlapping `copyWithin!` | A self-copy and a real write between equal values | The [forward and backward mappings](array-engine-architecture.md#shared-operations) plus a separate write decision |
| `includes` on a moving occurrence | `indexOf`, a blocked miss and a cursor with one or two credits | The questions the client asks, the answer that releases the input and the opposing wait |
| `flat(1)` on a child Array | A hole, a repeated child and a child with only a gap | The boundary between [discovering a child and reusing ordinary expansion](array-engine-architecture.md#where-the-rules-differ) |
| A comparator sort | An unused result and a receiver with only one sortable value | The owner of the required host action and the condition that lets it be skipped |
| [A known Error with permission still pending](array-typed-thenables.md#answers-before-the-exact-type) | `["text"].includes(q)` for a Number result, then the [same search with a selected Number or String use](array-typed-thenables.md#selecting-a-use) | How the domain, diagnostic and permission travel independently, and which failure can veto an edit |
| [Bounded assignment](array-scatter-assignment.md#required-progress) `a[K] = v` with K held | [Child mutation](array-rewrite-plan-claude.md#59-kernel-adapter) `a[0].n = 5` with one logical destination, then two possible children | Where selection, authority and publication have to agree |
| `r = [].concat(K, ["T"])` and `r.at(-1)` before [proof of overflow](data-limitations.md#array-capacity) | A completed independent `r.resize!(0)` before proof, with an earlier capture kept | Which answers stand, what still depends on the producer and who applies a late proof |
| [Repair of a captured Array](array-scatter.md#one-ordered-projection) | Losses on both sides of a cell, own failure and a receiver rejection | How one publication clears status and rejection and appends all unplaced causes if there is room |

For example, sketch `flat(1)` first as a loop that appends values. Now give it a child with no cells and one gap. What has to cross the interface for the result to keep that gap? Use the same child twice. Which facts can be shared, and which depend on the output offset? Check failed depth and pending classification before generalizing the sketch.

**Result.** A reader can predict both the ordinary answer and the counterexample from the calls and their contracts. If the explanation requires knowledge of a private tree or a later implementation pass, revise the interface.

### Step 4. Review each boundary using the eight categories

Take the [held insertion](array-engine-architecture.md#one-edit-several-answers) from issuance to the first loop delivery. An ordered cursor asks for the next eligible item with credit for two positions. It can deliver 7. How little does it need to know?

1. The adapter binds the request to the cursor's captured version.
2. `Members` establishes that the original 7 survives. `Shape` accounts for the possible report in the same outcome. The logical rank of 7 is either 0 or 1.
3. Both ranks fit. The cursor binds that occurrence once and can deliver the value now. The existing command buffers preserve logical effect order.
4. If the caller requests the exact rank, the choice of start stays live for that field. With credit for only position 0 the binding itself would have to wait.

| Category | What this example tells us |
| --- | --- |
| Encapsulation | A cursor needs to know whether 7 fits its grant. It has no reason to traverse a rank tree. |
| Shared operations | Search and traversal can share the proof that the original 7 survives. |
| Cohesion | The splice definition owns the insertion request. The cursor owns which items it has delivered. |
| Kernel integration | The cursor asks about its captured version through the adapter, even if the receiver has since been replaced. |
| Semantic representations | The occurrence of 7 and its value can be certain while its position is pending. Its indexed position and logical rank agree. |
| Policies | A successful `includes` needs no cursor credit. An ordered pull needs credit. A Complete pull also needs admission. |
| Lifetimes and state transitions | Deliver 7 once, keep a requested index alive after close and release the rest of that reader's work. |
| Interchangeable implementations | A scan and an index must allow the same first delivery with two credits and the same wait with one. |

Use the categories that expose a real choice. Sketch the data and signatures that have to agree on both sides. Use a concrete example to name the fields, who supplies them and whether they are available now or can refine later.

| Boundary | Make explicit |
| --- | --- |
| Issue and bind | What the description names, what a node captures, how it refers to its predecessor and which output retains each control or payload |
| Ask and evaluate | A question, the client-visible result and the internal result for a completed answer, failed or pending access, partial progress and the remaining dependencies |
| Supply facts | How the evaluator reads a predecessor, a control, a captured leaf, its typed use and its evidence through both scans and indexes |

**Result.** Provisional signatures and a small data model that let us follow each example without guessing a field. Identify the caller, producer, effect owner and last use of each retained reference. Show allowed imports separately from the flow of information. Derive or borrow existing facts where possible. Several concepts can fit in one record.

### Step 5. Define interface laws and ownership

For each important abstraction, write a short statement that every implementation must satisfy. State its scope. Which facts can the caller rely on? What can still change? Which operation owns that decision, who can publish it and when can its inputs be released?

Test each law in two ways.

1. **Compose operations.** Follow a selection through an overwrite, reverse twice, expand a child twice or close one of two readers. State exactly what should be preserved. Restoring the indexed order after two reversals says nothing about writes already made.
2. **Look for a distinguishing next operation.** Try discarding a fact that seems redundant. Find the shortest continuation that would notice. In the [one-cell example](array-engine-architecture.md#when-equal-answers-hide-different-versions), even equal contents, reports and causes leave two different answers to a rear slice.

For an unfinished answer, also try changing an input outside the reported dependencies. If that alone can unlock progress, the dependency list is incomplete. Change a listed input and check that delivery, narrowing or continued waiting agrees with a fresh evaluation. Include a result already handed to a caller when another part fails.

**Result.** Keep each [law and its limit](array-engine-architecture.md#architectural-laws) beside the design it constrains. Link to the existing behavioral rule and name the owner. A law about selection should still make sense after replacing the private tree.

### Step 6. Trace progress and release

Start with a healthy settled call. Follow an append and a short slice through the proposed interfaces. Account for temporary objects, retained state, visits, subscriptions and the work skipped on this path. Compare with a held payload and a still-live producer. Compare the prediction against the [calibration and measurements](array-engine-architecture.md#healthy-path-budget). Repeat on the integrated candidate under the [healthy path checks](array-rewrite-plan-claude.md#healthy-path-checks).

Trace a request with a relevant input held, an irrelevant input held and a failed prerequisite. Use a short sequence diagram when control passes between several owners.

| Moment | Question |
| --- | --- |
| Issue | Who initiates the request? Which version, authority and effects are fixed before suspension? |
| First answer | What can finish synchronously? Which decided facts can the kernel publish now? |
| Partial progress | Who keeps unfinished work? Which change can resume it? How does a second reader share that work? |
| Resumption | What must be updated before another call can observe the result? How do we avoid repeating a delivered span or host action? |
| Early exit | What does a short circuit or cursor close release? Which issued fields, shared settlement or other outputs still need inputs? |
| Last use | Who drops each remaining reference, even if an unrelated input never settles? |

Try [a scalar and a partial range](array-engine-architecture.md#partial-answers-and-independent-readers) through the same `ask` interface. Then [close a cursor with its rank outstanding](array-engine-architecture.md#the-splice-from-issue-to-release). Compare a waiting reader with a fresh reader of the same captured version at the same checkpoint.

**Result.** The caller can consume available progress and stop safely. The trace names the owner of every wait, delivery and release. If callers manage subscriptions or interpret private blockers, revisit the boundary.

### Step 7. Assemble the whole design

Put the proposed calls together and trace a program from issuance through the kernel, lowering, evaluation, publication and a later observation. Follow the reader’s question back to the input that can answer it. At each handoff name the fact that crosses, its owner and the operation that consumes it. Use only the proposed interfaces. An unexplained “the engine knows” is a missing step.

Use the [opening splice](array-engine-architecture.md#the-splice-from-issue-to-release) to derive each early answer and wait through success, ordinary failure and veto. Check the earlier capture after repair. Then take the [two nonempty outputs](array-engine-architecture.md#two-nonempty-outputs) from issue through both publications and a later read. Drop each output first on separate runs. Check which source values and decisions remain reachable.

| Program | What it can expose |
| --- | --- |
| [Two held insertions separated by an append, then a reversal](array-engine-architecture.md#two-pending-edits) | Which facts must survive the first edit? Can the second reader finish while the first still waits, without enumerating combinations of controls? |
| [Shift on three equal cells](array-engine-architecture.md#shifting-and-reversal) with starts at `{0,1,3}` or `{0,2,3}` | Derive three items after either shift. Which selection still distinguishes the two gap supports? |
| [Array-valued numeric start](array-engine-architecture.md#conversion-and-the-adapter) | Trace conversion, evidence delivery and publication in order. Draw source imports separately. Check the [dependency graph](../test/fixtures/array-dependencies.mjs) before settling the adapter. |
| [Restrict a gapped source, repair it and append a tail](array-scatter.md#pending-selections-and-release) | Repair can add one position after the existing cells. Can the rear reader reach the new tail while that append is conditional? |
| [Sort with a comparator](array-method-specification.md#7-sort-and-tosorted) and ignore the returned value | Who still performs the required host action? Can a known span escape before whole-result validity is settled? |

Use the [earlier audit](array-architecture-audit.md#what-has-grown) to challenge the result. Look for two components deciding the same fact, a component collecting unrelated responsibilities, or a layer forwarding information it should never need to understand. Try moving one decision and deleting two abstractions. Check where the displaced work went.

**Result.** A connected design that a new contributor could follow in a fifteen-minute walkthrough. They should be able to point to the one place that decides a cut, the place that orders an effect and the place that releases a waiting reader. Use the walkthrough to find gaps, without making it an extra approval step.

### Step 8. Simplify and rehearse changes

Remove the proposed abstraction on paper. Rewrite the smallest caller that used it. If the caller stays clear, no decision is duplicated and work and release bounds hold, leave it out. If something breaks, restore only the operation or fact that fixes it. Try the surviving interface on a second family.

For example, how should the kernel read `a.at(-1)` when `a = [1].concat(P, [9])` and P is a held host Promise? The 9 is known. Let the caller release P only after receiving 9.

| Alternative | What the example tells us | Decision |
| --- | --- | --- |
| Obtain the length and subtract one | The length depends on P. The caller cannot release P. | Reject the extra wait. |
| Ask for one cell from the rear through `Range` | The fixed suffix supplies 9. The same range operations serve longer reads. | [Keep one-slot Range](array-engine-architecture.md#historical-points-and-widths). |
| Add a separate `Point` question | It can also supply 9. Every node now needs a point rule alongside its range rule. | E1 found no reason to split. Repeat the historical bounds with complete providers in Phase 5. |

Try `at(-2)` as the opposing case. P delivering `[]` makes the answer 1. P delivering `[8]` makes it 8. Both alternatives that answer the first question must preserve this wait. A selected result that still depends on an upstream producer must also preserve the [late overflow rule](data-limitations.md#array-capacity).

Compare the same things for every alternative. Can the caller name exactly what it needs? Does the rule preserve values, effects, waits and earlier captures? Who owns the complexity? Count extra state, host reads, traversals, wakeups and retained references on both the healthy path and the hard case. A short signature that forces each caller to reconstruct the answer has moved the cost.

#### What if the design changes?

Predict the change before looking at the proposed implementation. Then edit the affected caller sketches on paper. A change outside the expected area can reveal a leaked detail or a genuinely shared invariant. Decide which before adding an interface.

| Try this change | Where the change should concentrate | What should stay stable |
| --- | --- | --- |
| Replace the indexed rope | Span storage, traversal and summaries | Method definitions, kernel readers and the opaque span operations |
| Give points a dedicated question after E1 | Point request construction, evaluation rules and providers | How ordinary callers request a single cell |
| Change the Scatter storage algorithm | Private range operations and their summaries | Recovery rules, cursor scheduling and the kernel |
| Replace a cache or its eviction strategy | Incremental providers, invalidation and release | Pure evaluation rules and required progress |
| Add a counted form once counted cuts exist | Method definition, argument roles and its cases | Storage, publication and scheduling |

For the last exercise, hide `sliceCount` and derive it from `slice` and the existing counted cut. A new name check in the copier or a cursor suggests a missing fact in the issued description. For E1, check whether a caller asking for the last cell would have to learn which node answers it.

#### When a rule drives the cost

Flag machinery needed solely for one rare requirement. Try a simpler shared rule first. If the cost remains, use [§5.16](array-rewrite-plan-claude.md#516-early-answers-and-implementation-cost). Show the smallest program that distinguishes the alternatives, including a caller that needs the answer to release an input. Name the lost result or delay, the work or state saved and any cost shifted to ordinary calls. Check the [Phase 1 cost findings](array-engine-decisions.md#cost-checks-before-choosing-a-representation) before proposing a concession.

**Result.** Keep the simplest proposal that meets the contract. For each extra mechanism name the case that needs it or the measurement that would justify it. Carry unresolved costs into Prompt 2 item 17. Keep current expectations until a change is accepted under the [project decision process](../AGENTS.md#design-method). Consult the user on any material or uncertain impact.

#### What to have ready for Prompt 2

Check these directly in the [architecture](array-engine-architecture.md). Reuse the same sketch for several checks when it answers all of them.

- A method sketch and a kernel call show both sides of a shared operation, including the first case where the methods need different rules.
- The three [interface sketches](#step-4-review-each-boundary-using-the-eight-categories) agree on inputs, answers, dependencies, authority and release. Conversion can deliver evidence once through an acyclic import graph.
- The append and slice traces predict visits and allocations. Both splice traces account for writes and independent lifetimes. The reversal and shift examples identify what crosses the edit boundary.
- The partial range, closed reader, typed handoff, bounded write, child mutation and late overflow examples each identify a permitted early answer and a limit on it.
- A repair followed by an append explains the readable tail. A comparator sketch identifies who performs an unused sort’s required call, when it may be skipped and what blocks publication.
- Each [open design question](array-engine-architecture.md#open-design-questions) has a reasoned choice or a [deciding comparison](#which-risks-to-check-first) for Prompt 2. Mark which conclusions still need measurement.

### Step 9. Validate the choices in Prompt 2

Before turning a sketch into a fixed interface, separate conclusions supported by the examples from hypotheses that need code. The [Phase 1 findings](array-engine-decisions.md#cost-checks-before-choosing-a-representation) and [Prompt 2](array-rewrite-plan-claude.md#prompt-2-engine-design-and-pilot-evaluator) identify the evidence still due.

Start with the [feasibility questions](#which-risks-to-check-first) and their assigned experiments. Measure the [healthy layout](array-rewrite-plan-claude.md#healthy-path-checks) separately. Resolve the [question, node and index choices](array-rewrite-plan-claude.md#514-experiments) against historical readers, multiple pending lengths and bounded cursor credit. Check the [typed handoff](array-typed-thenables.md#phase-2-interfaces) and publication duties before the real pilot routes in Phase 3.

Use the [Phase 2 checklist](array-rewrite-plan-claude.md#prompt-2-engine-design-and-pilot-evaluator) for the required cases, measurements and decision rules. Exercise the proposed boundaries on the seven pilot groups first. Check the rest of the design against independent expectations, proofs and focused experiments. Reuse the traces from steps 6–7 in the independent review. Trace each fact from producer to reader, check its lifetime and verify the direction of imports.

**Result.** Replace each resolved proposal with the chosen interface, rationale, work bound and deciding evidence in the [architecture](array-engine-architecture.md). Link to that explanation from the plan, appendix and [§5](array-rewrite-plan-claude.md#5-target-architecture) wherever it would be duplicated. Preserve constraints, behavioral references, experiments, workloads, acceptance criteria and approval rules at their existing anchors. Name the outstanding check for choices assigned to later phases.

#### Review evidence

| Check | Result and source | Check remaining |
| --- | --- | --- |
| Steps 1–4, caller, component and dependency boundaries | [Method definitions](array-engine-architecture.md#method-definitions), [shared cut](array-engine-architecture.md#one-cut-two-outputs), [conversion and module trace](array-engine-architecture.md#conversion-and-the-adapter) and [guardrails](../test/array-dependencies.test.js). | Bind the actual operation before inspection and test ordered dispatch and resumption in Phase 3. |
| Step 5, law and counterexample | [Invariants](array-engine-architecture.md#architectural-laws), [composition](array-engine-architecture.md#checks-on-composed-operations) and [opposing controls](../test/array-pilot/README.md#coverage-map) exercise versions, occurrence multiplicity, uncertainty, validity and independent release. | Preserve across provider replacement, wakeup, collapse and integrated COW. |
| Step 6, availability and last use | [Per-output bindings](array-engine-architecture.md#input-lifetimes), [frontiers](array-engine-architecture.md#partial-answers-and-independent-readers), [typed uses](array-engine-architecture.md#typed-handoff) and [healthy measurements](../test/array-pilot/MEASUREMENTS.md). | Measure real installations, first delivery, remaining uses, actions, release and repeated access in Phases 3, 5 and 6. |
| Step 7, whole-operation traces | [Splice and closure](array-engine-architecture.md#the-splice-from-issue-to-release), [shift](array-engine-architecture.md#shifting-and-reversal), [two edits](array-engine-architecture.md#two-pending-edits), [repair](array-engine-architecture.md#counts-and-rank-lookup), [Sort](array-engine-architecture.md#method-sort) and [publication](array-engine-architecture.md#publishing-a-version). | [Live probes](array-engine-handoff.md#executable-scope) cover the limited routes, including E8. Full command integration is Phase 6. |
| Step 8, simpler alternatives and change rehearsal | [Change boundaries](array-engine-architecture.md#where-a-change-should-land), [questions resolved](array-engine-architecture.md#open-design-questions) and [costs](array-engine-architecture.md#contract-costs). Keep rear 9 without length and preserve the wait at −2. | E10 after Gate A. Provider parity, performance and release repeated through 10,000 edits, then full public acceptance. |

Use the [independent review and run record](array-engine-decisions.md#phase-2-design-and-pilot), [v122 re-review](array-engine-decisions.md#v122-terminal-and-repair-verification), [composition review](array-engine-decisions.md#composition-and-evaluator-review), [provider preflight](array-engine-decisions.md#preflight-for-the-kernel-spike) and [mixed length and cursor review](array-engine-decisions.md#mixed-lengths-and-cursor-review) for findings and corrections. The preflight checked the separate freeze candidate. The later review compared parked readers with the scan as controls settled in different orders. The [handoff](array-engine-handoff.md#scope-and-checkpoints) requires a reviewed and landed freeze before the first kernel group. The [case index](../test/array-worlds/README.md#follow-one-id) distinguishes a design answer, a pilot decision and an outstanding execution check.

## What Prompt 2 delivers

**Design the whole engine and build a limited pilot.** Prompt 2 takes the current architecture as input and completes it in place. The numbers below point to the detailed obligations in [Prompt 2](array-rewrite-plan-claude.md#prompt-2-engine-design-and-pilot-evaluator). Use this map to place the results. The prompt retains the exact tests and acceptance criteria.

| Prompt 2 items | Where the results go |
| --- | --- |
| 1, 9, 10 | Trace [validity, shape and content](array-engine-architecture.md#who-makes-each-decision) through each output. Specify component boundaries, [ownership and release](array-engine-architecture.md#input-lifetimes), capacity proofs and dependencies that survive collapse. |
| 2, 11, 12 | Expand the [method families](array-engine-architecture.md#method-definitions) into one table with a row per method (35), a repair row and a shared row for the three lazy filters. Include success, failures, effects and completion. Resolve what to keep, extract or rewrite, including Flat, Sort and cycle handling. |
| 3, 8 | Specify [coordinates and projections](array-engine-architecture.md#shared-operations), the [private structures](array-engine-architecture.md#private-structures), composition, caching and collapse. Give work arguments and counters for the canonical workloads. |
| 4, 5, 6, 13 | Define [leaf facts and evidence](array-engine-architecture.md#what-a-version-preserves). Fill the [node × question matrix](array-engine-architecture.md#one-evaluator-in-two-modes), justify Error bounds and show how each client uses the answers, including cursor credit and closure. |
| 7 | Show how [incremental evaluation](array-engine-architecture.md#one-evaluator-in-two-modes) shares work, parks unfinished questions and resumes them in the required transition. |
| 14, 15 | Name the [kernel entry points](array-engine-architecture.md#kernel-integration), host actions, evidence handoffs and publication rules. Show how the ready copier consumes the same projections. |
| 16, 17, 18 | Give the architecture’s budgets, guardrails and measured baselines. Record coexistence and removal costs, contract tradeoffs and experiment decisions. Link the decisive evidence to the affected interfaces. |
| 19 | Use the chosen boundaries to scope the [kernel spike](array-rewrite-plan-claude.md#prompt-3-kernel-spike-and-gate-a). Deliver the review checkpoints, route evidence to collect, risks and coverage map in the [handoff](array-engine-handoff.md). |

The **executable result** is a pure evaluator in `src/array/` for the [seven groups](array-rewrite-plan-claude.md#gate-a-checklist). Supply host outcomes as inputs. Compare with [L0](../test/reference/array-worlds/README.md) at N ≤ 5 for both soundness and required progress. Reconcile the case map before fixing the scope of the spike. Complete the independent review and account for the later verification work.

Keep the chosen design and the evidence that justifies it together in the architecture. Record decisions with the revision, commands, seeds and counts where applicable in the [decision record](array-engine-decisions.md), following the [shared rules](array-rewrite-plan-claude.md#phase-reading-guide). This keeps the architecture readable when experiments are repeated.

**After Prompt 2**, the reviewed architecture is the implementation reference for the spike. After review and landing of the freeze fix, Phase 3 exercises the real kernel routes. At [Gate A](array-rewrite-plan-claude.md#gate-a-checklist) the user decides whether to proceed, revise or stop. If we proceed, Phase 4 extends the same evaluator. Update the architecture in place as later evidence settles or changes a choice.
