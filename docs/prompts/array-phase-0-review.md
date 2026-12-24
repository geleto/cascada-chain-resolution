# Review the Array Phase 0 work

I want a fresh second opinion on the entire Phase 0 submission in `cascada-chain-resolution`. Another agent prepared it. **Do not read other reviewers’ assessments of Phase 0 or summaries of their findings.** Review the submitted work as it stands, including any corrections. You may read the entire submission, including the author’s [Phase 0 report](../../test/array-cases/README.md), and all original source material, including the historical audits Phase 0 was meant to preserve.

Work read-only. Choose your own approach, reading order and lines of investigation. The questions and references below are starting points. **Review anything relevant, including anything the plan, the author or this prompt may have overlooked.** Challenge the assumptions, requirements and approach wherever you see reason to do so.

## What I want to know

How good is the work? What is wrong, missing, misleading, unnecessarily complicated or particularly worth keeping? What would you change, and why?

I am especially interested in whether we can rely on the evidence when building the L0 executable contract and when restructuring or deleting incumbent code and tests. Imagine all the checks pass and every recorded result replays exactly. What could still go wrong?

## Context

Review the latest corrected [Phase 0 submission](../../test/array-cases/) in `cascada-chain-resolution`. The original submission is `a5cc176236449d7c0c8f9c14db8adfc9ce517eb5`, with incumbent parent `4699554`. Identify the latest Phase 0 commit and include any relevant staged, unstaged and new files still in the working tree. Compare the full submission with the incumbent and distinguish the corrections since `a5cc176`. Follow relevant dependencies beyond the diff.

Report the commits and working changes you inspected. Keep unrelated work separate. If the checkout has moved on, use the latest Phase 0 revision for replay. If an input is unavailable, state what evidence you received and what is missing.

[Prompt 0](../array-rewrite-plan-claude.md#prompt-0-freeze-and-harvest) and §7 of the [rewrite plan](../array-rewrite-plan-claude.md) describe the assignment and exit criteria. [AGENTS.md](../../AGENTS.md) and [data limitations](../data-limitations.md) establish the runtime contracts. Follow the evidence into any relevant documents, code, tests, callers and companion projects.

The submission identifies `4699554` as the incumbent freeze, `12d6ef4` as the historical code reference, `95837f7` on [archive/array-audits](https://github.com/geleto/cascada-chain-resolution/tree/archive/array-audits) as the pinned audit snapshot and `../cascada` as the companion checkout. The local ref `refs/snapshots/array-audits` is optional. Verify revision claims where relevant. Distinguish what the incumbent did, what the rewrite should do and what is scheduled for later phases.

Consider the [possible restructuring](array-restructure-after-phase-0.md) and [documentation cleanup and archive verification](array-cleanup-and-private-archive.md) as future uses of this evidence. The prompts describe future use of the evidence. Check whether a fresh ordinary checkout can use the portable evidence and whether a reviewer with the historical inputs can reproduce and challenge it. If you lack an input, report precisely which conclusions that limits and continue with the rest.

## Possible lines of investigation

- Can you reproduce the reported observations through the public API? Do the [case format](../../test/array-cases/FORMAT.md), runner, stored records and comparisons preserve the distinctions a later reviewer or implementation needs?
- Do the timing and recovery expectations follow from the contracts? Could the catalogue accidentally turn an incumbent defect, a permissible delivery choice or a superseded proposal into a rule for L0?
- Do the coverage claims hold up when you trace original witnesses to cases and cases back to their sources? Do the controls, workloads, experiments and measurements establish what the report claims?
- Are the inventories and recommendations accurate enough to guide removal of old code? What can still be reconstructed or executed after the old modules, callers and test hooks are gone?
- Could a different approach preserve more useful evidence, simplify the work or avoid maintaining duplicate rules?

The [runner guide](../../test/array-cases/README.md#read-and-replay) describes the available checks. Use whichever checks or independent experiments you find useful. Leave the checkouts, index, refs and recorded evidence unchanged. Use a disposable copy for experiments that alter a program or receipt.

## Report

Lead with your overall assessment. Prioritize findings by impact and include anything else you think I should know. Support your conclusions with specific evidence, locations and reproducible examples where useful. Explain the consequences, recommended corrections and when they matter. Say whether Phase 0 has met its own exit criteria and what evidence might disappear during cleanup or restructuring. Distinguish confirmed problems from open questions and say what you could and could not verify.
