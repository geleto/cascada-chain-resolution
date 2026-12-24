# Clean up Array documentation and verify the public audit archive

Use these prompts in separate chats after [Phase 0 review](array-phase-0-review.md). The [public archive branch](https://github.com/geleto/cascada-chain-resolution/tree/archive/array-audits) preserves the historical audits and source commits. Ordinary Phase 0 checks work without that history. The first chat proposes what to keep. The second verifies recovery and carries out the agreed cleanup.

## Prompt 1 — Plan the cleanup

Work read-only. I want fewer obsolete or duplicate files, including in `docs/`. Trace executable dependencies such as `docs/phase5-probes` through the tests that load them. Keep the reasoning, reproducible witnesses and measurements needed through cutover.

### Establish what we have

Read [AGENTS.md](../../AGENTS.md), the [rewrite plan](../array-rewrite-plan-claude.md), the [Phase 0 report](../../test/array-cases/README.md), its witness and evidence indexes and the [restructuring prompt](array-restructure-after-phase-0.md). Identify the reviewed commit, any working changes, the incumbent and reference trees and the companion checkout. Confirm which Phase 0 checks pass and which historical inputs are actually available. Keep other work intact.

Inspect `archive/array-audits` at preservation commit `59d949b516d024abb826b3c38d45ad07c8b83ff8`, the pinned snapshot `95837f705ce715a9e246b541cb7221aa5fa858af`, its `ARCHIVE.md` and the branch README. Compare the local `refs/snapshots/array-audits` if present. Check excluded source trees, retained worktrees and any surviving original working copies for newer, unique work. Count distinct blobs and sizes as well as file paths. Separate active docs, older designs, review prompts, duplicated snapshots, raw outputs, profiles, helpers, dependencies and unique runnable witnesses. Inspect scripts for path requirements, missing data and sensitive material. Leave any new, unpublished inputs local.

### Decide what is worth keeping

Start read-only. Trace incoming links, code and prompt references, generated indexes, pinned line numbers, source blobs and the last use of each candidate. Include docs outside the Array prefix when relevant. Compare the archived evidence to the executable cases, independent controls, known failures, provenance and approved changes in semantics. A matching filename, an old date, a related test or a count of zero incoming Markdown links is insufficient to establish redundancy.

Group the files by the actions below. Give sizes and concrete examples, what would be lost and how to recover it.

- Keep current contracts, active plans, useful prompts, executable examples, test infrastructure and the portable evidence needed in an ordinary checkout.
- Verify which unique historical inputs can be recovered from the public branch. Identify any unpreserved material separately.
- Consolidate, redirect or retire superseded documents.
- Identify redundant, temporary or reproducible outputs and demonstrate how to regenerate them.

Show what can be removed from the working tree separately from what would be permanently lost. Keep the original snapshot recoverable. A curated copy can be much smaller than the original. Do not rewrite repository history to reduce the visible file count. Keep the approved rules and phase sequence intact.

End with a short handoff I can paste into the next chat. Include the revisions, proposed changes by path or group, exceptions and any destination or access choices still needed. Leave the files and refs untouched.

## Prompt 2 — Verify recovery and apply the cleanup

Use my approved cleanup list. Read the repository instructions, the [Phase 0 guide](../../test/array-cases/README.md) and the scope in Prompt 1 above. Verify the revisions, working changes, current archive and any unique material added since the inventory. Preserve unrelated work. If the approval list is missing, continue with local checks and identify which removals need a decision.

Before destructive cleanup, verify a restore from the public branch in a fresh location. Check the original snapshot, its ancestors and the source commits required by retained scripts, including `6621710`, `c4dcffc`, `4f2bdd6` and `4a1f02a`. Run the historical check and representative witnesses with their opposing controls. An archive of just the tip loses the history. Leave any unique unpreserved inputs in place.

Ask me about removals outside the approved list or unresolved access choices. Do not send new files to any third party without my authorization. Document how to restore retained historical evidence, including any required old checkouts. Preserve pinned references or update all consumers with explicit provenance.

After cleanup, fix links, prompts, indexes and replay instructions together. Test the portable evidence without Git and repeat the historical verification. Run the tests affected by moved scripts and fixtures. Report what changed, actual space saved, what was restored and verified, any unrecoverable gaps and what remains local only. Leave the runtime, engine implementation, branches and Gate A decision alone. Keep [implementation order](array-restructure-after-phase-0.md) for a separate discussion.
