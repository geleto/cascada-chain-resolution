# Review the standalone Array implementation

Perform a full sweep of the Array implementation in `geleto/cascada-chain-resolution`.

At kickoff, the person or tool preparing the sweep takes one snapshot of the latest project working tree, including staged and unstaged edits, deletions and new unignored project files. Give all three reviewers that same snapshot. Review the supplied snapshot in a clean private checkout with Node.js 24 or newer. Keep the report, probes and instrumented copies outside it.

The scope ends at the standalone kernel's public API in `src/index.js`. Follow shared runtime code when a supported Array operation reaches it. A small JavaScript issuer or recording host callback can demonstrate the effect. Every kernel defect needs a witness on this checkout.

## Start independently

Read `AGENTS.md`, the Array and host-data rules in `docs/data-limitations.md`, the mode and repair rules in `poison-policy-plan.md` and `repair-simplification-plan.md`, the cursor contract in `iterate-plan.md`, and `docs/array-method-specification.md`. Build your inventory from those contracts, the dispatch table in `src/array-methods.js` and the public cursor in `src/iterate.js`. Contracts determine the expected observations. Native JavaScript Arrays supply an independent reference for healthy operations where the semantics agree.

Each reviewer covers the **entire inventory**. Use different first experiments so the three reports can add independent evidence.

- **Codex** — Write a small independent model of a short Array program. Predict what an early reader, a later reader and both readers together can observe as one held control settles. Try a case where the answer changes while the length stays fixed.
- **Claude** — Start with an Array result handed to another Chain. Issue a later write through an alias and an ordered host effect. Predict what each owner can see before settlement and on the first read after repair. Change who still needs the old value.
- **Gemini** — Construct the same logical sparse Array through two different edit or copy histories. Compare a bounded consumer and a whole-result consumer. Stagger a second reader or close the first, then measure which work and retained values each remaining reader actually needs.

Save the first prediction, program and observations before consulting historical findings. If a reviewer controller supplies earlier reports at intake, follow its evidence protocol and record which clues were visible.

## Cover the Array surface

Build a compact coverage table as you go. Give every supported method an observed checkpoint or an explicit gap. Trace each family from dispatch through the representation that carries its result to the first public reader and the last user of its inputs. Group methods that share an enforcing transition and check the cases where their behavior differs. Run a fresh public probe and an opposite control for each family. Credit existing checks when their code, configuration and observed checkpoint apply. `test/README.md` identifies the Array fixtures and `test/ordered-thenable.js` supplies the supported delivery controls.

| Family | Observations to exercise |
| --- | --- |
| Indexed access and shape | Read, assign, delete and repair an index or length where supported. Compare a hole, present `undefined`, payload Error and flagged placement. Include sparse growth or truncation, an older snapshot and an unaffected sibling. |
| Endpoints, copies and edits | Cover `at`, `push`, `pop`, `shift`, `unshift`, `concat`, `slice`, `splice`, `toSpliced`, `reverse`, `toReversed`, `with`, `fill` and `copyWithin`. Follow the receiver and direct result separately. Exercise signed or pending bounds, argument demand, a same-value write or empty edit, and a copy consumed in another mode. |
| Searches, conversions, sorting and flattening | Cover `includes`, `indexOf`, `lastIndexOf`, `join`, `toString`, `sort`, `toSorted` and `flat`. Check the selected occurrence, comparison or conversion, order and multiplicity of permitted effects, failure scope, and a branch whose inputs can still be skipped. Distinguish repeated aliases from a true cycle. |
| Iteration and open entries | Exercise `iterate`, a bounded window, skip credits, metadata, exhaustion and `return()` with zero or one outstanding pull. Observe the step separately from its element Chain and payload. Include two cursor speeds, an open or nested append issuer, and a later parent command. |
| Failure, publication and ownership | Compare direct results, point reads, shallow status, `hasError`, `getErrors` and export on the same captured version. Exercise Array uses of `poisonPath`, `appendMissingOutput`, repair and superseding writes. Observe a disjoint effect, a retained historical result and an imported or borrowed source across handoff. |
| Capacity, work and release | Exercise an open contribution near a real capacity boundary using compact sparse input. Compare prefix and suffix observations under the documented fallback. On a small fixed Array, vary edit-history depth or reader count. Follow the first answer, subsequent drain and release. |

Across the sweep, exercise Complete, Sequential and Unordered modes, including handoff between modes. Include a producer, an intervening Array operation and a different public consumer in the same program. Vary storage shape, delivery order and reader timing independently. In Unordered mode check allowed occurrences, eventual indexes and ordered application effects. Preserve the distinction between pure inspection counts used to measure work and ordered effects from an authorized mutation. Use the documented latitude for raw discovery and diagnostic ordering.

## Make the evidence decisive

1. **Predict the first checkpoint.** Write the all-ready program in issuance order. Record the required value, presence, identity, Error cause or host effect. Hold one input and state exactly what can already be observed and what must still wait. Distinguish Boolean Error certainty from exact collection, and mutation publication from delivery of the direct result.
2. **Replay the same program.** Keep logical inputs and host outcomes fixed across ready values, synchronous thenables, native Promises and supported deferred ordered thenables. Reverse independent settlements. For a required wait, name two legal completions that change the observation, or the specific outstanding effect or mode gate. Respect the documented search short-circuit and bounded fallback rules.
3. **Prove a stall causally.** Where possible, make the callback owed by the kernel the only producer of the remaining input. Show that an independent control progresses and that manually supplying the input lets the program finish. A watchdog bounds the experiment. A timeout or a count of Promise turns alone leaves the claim open. Run sensitive observations once alone and once with the extra query or verifier attached.
4. **Test the measuring tool.** For work claims, use three sizes, distinguish required output from history or reader overhead, and count actual visits or allocations during issuance, first delivery, later settlement and release. Include a route that must trip the counter and cover alternate implementations of the same work. For lifetime, pair a collectible value with a lagging reader or historical holder that must still return it after a write. Keep an unrelated dependency open at the decisive point. Recheck public behavior on the ordinary checkout.

## Return a replayable report

Record the snapshot identifier once. Report findings first. For each give the impact, governing rule, source location, minimal public Node.js program or saved script, exact replay command and schedule, expected and actual **first divergence**, and a one-change opposite control with its observed result. Identify the decision responsible and the smallest plausible repair.

Then give the coverage table with methods, modes, public observer, checkpoint and evidence or specific gap. List the commands and seeds actually run. Reconcile against `docs/array-testing-and-review.md`, `docs/array-iteration-retrospective.md` and the Cascada reviewer's `FINDINGS.md` if supplied. Attribute original discoveries, independent corroborations and learned reproductions separately. Group findings by root repair. To call a recurrence, run the same witness on the recorded fixing commit and on the audited SHA. Mark uncertain contract questions or missing evidence explicitly.

State whether the sweep found defects and whether coverage was complete.
