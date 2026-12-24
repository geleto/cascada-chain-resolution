# Array review sources and experiments

These are historical revisions, proposed repairs and observations from the November and December 2026 Array work. Some programs intentionally fail. Use the conclusions in the context of the named revision and its API. In particular, the old Chain modes predate the three iteration views.

The [original archive](../README.md) at `59d949b516d024abb826b3c38d45ad07c8b83ff8` still holds the exact Phase 0 snapshot `95837f7` and the four December reference kernels. This supplement preserves five additional Git histories, the December 1–3 review series, and selected standalone experiments. A full history clone keeps all of these inputs available. A ZIP of the branch tip omits the commits.

## Start here

Use Node 24 and Git. From a full clone of `geleto/cascada-chain-resolution`, run the commands below with fresh sibling directories. A single-branch clone also needs the archive ref in the first command. A shallow clone needs the missing history. Use a disposable checkout for each patch. Some probes write local results, require the test dependencies of their source revision, or inspect a particular spelling in a source file.

```sh
git fetch origin refs/heads/archive/array-audits:refs/remotes/origin/archive/array-audits
git worktree add --detach ../array-archive origin/archive/array-audits
git worktree add --detach ../array-incumbent 4699554
node --expose-gc ../array-archive/supplement/fill-release.mjs ../array-incumbent --incumbent
```

[The fill witness](fill-release.mjs) uses a real mutation. It keeps an unformatted diagnostic after a required start conversion fails, and checks a prebuilt failure and a successful fill separately. The incumbent retains two unused payloads, `ready/conversion` and `sync/conversion`. Deferred controls release both. Run with `--stack-trace-limit=1000` as a second check. Without `--incumbent`, the witness requires zero retained failure payloads on a compatible kernel.

## Source revisions

The archive commit follows `59d949b` on its first parent. Its other parents preserve these tips and their ancestors without replacing the archive files with kernel files. All IDs below work with `git show` or `git worktree add --detach` in the same full clone. The historical branch names identify where the commits came from.

| Tip | Historical branch | What it preserves |
| --- | --- | --- |
| `9540995` | `fix/iteration-review` | The staged iteration snapshot `3c47264` and the early crop, occurrence and history repairs. |
| `c35b001` | `review/array-audit-c35b001e` | The audit basis and earlier `97cb409` observer work. Its final tree matches `df456d8`. |
| `7ac4b71` | `review/array-history-7ac4b71b` | The `ba3c420` and `47a750d` stages of the history and interval experiments. Its final tree matches `e86592e`. |
| `c8dd246` | `review/array-structural-c8dd246b` | The structural pilot compared with `33d7fa8`. The excluded-child fixture also survives in `45d3c01`. |
| `26b8f20` | `trial/suffix-bounded-padding-26b8f20` | The alternative bounded-suffix implementation and controls. |

### Experimental source changes

Each patch is an independent trial against the indicated original commit. Apply the full patch to a clean checkout. Some files also appear in later public revisions. These are historical experiments with no claim that they should be integrated.

| Patch | Base | Experiment |
| --- | --- | --- |
| [Finite flat work in progress](trials/finite-flat-wip.patch) | `1cce938` | The two-file change from the unreferenced snapshot `c6af977c`. Its complete source tree can be reproduced from the patch. |
| [Finite flat discovery](trials/finite-flat-discovery.patch) | `7ce4f75` | Later two-file working copy of the discovery trial. |
| [Cursor conversion](trials/cursor-conversion.patch) | `6090711` | One conversion change. |
| [Intervals](trials/interval-trial.patch) | `47b24df` | Eight related edits in one working copy. |

```sh
git worktree add --detach ../array-flat-trial 1cce938
git -C ../array-flat-trial apply --index ../array-archive/supplement/trials/finite-flat-wip.patch
git -C ../array-flat-trial write-tree
```

The expected tree is `1218c204dc78c6c0ea57608d242005570345d8c0`. The original stash metadata stays local.

## Replay a review

[Findings and fixes](reviews/FINDINGS.md) records dispositions and later corrections. The [check index](reviews/checks.tsv) lists all 546 original checks across 34 reports and 12 source revisions. It pairs each recorded check with the exact source, probe and case name, and the trial patch when one was used. Paths in that index and in the reports’ replay command blocks are relative to `supplement/reviews`. A dash means no case argument or no patch. The original receipt names and SHA-256 digests identify the measurements. The original receipt bodies and private review tool state are excluded.

For example, replay the [early copy reader](reviews/reports/finished/20261201T121545025Z-b55d2b15.md) before and after the proposed fix. Read the reported checkpoint values even if Node exits successfully.

```sh
git worktree add --detach ../array-copy 9242834
node --expose-gc ../array-archive/supplement/reviews/runs/20261201T121545025Z-b55d2b15/work/probe-copy-refinement.mjs ../array-copy
git -C ../array-copy apply ../array-archive/supplement/reviews/patches/9242834-4cb8e18ecce300cd.patch
node --expose-gc ../array-archive/supplement/reviews/runs/20261201T121545025Z-b55d2b15/work/probe-copy-refinement.mjs ../array-copy
```

`refined-copy-delivers` fails on the original and passes on the patched tree. `ambiguous-source-waits` passes on both. For other rows pass the case name, if present, after the checkout path. A trial patch applies directly to the given revision, independently of any other row.

The reports preserve the written observations. Machine-specific links and session metadata were removed, historical receipt links became filenames, and direct probe commands replace the review tool launcher. Inline notes may still describe the original harness. The 270 probe files in the index preserve their exact bytes. The 270 trial runs use 100 distinct patches. One patch is stored for two different bases. During archiving, all 101 patch and base combinations reproduced their recorded file hashes. A replay sample of one baseline run per report and 27 matching trials reproduced all 232 checkpoint verdicts. The remaining rows were checked against their recorded digests. Each patch filename includes the base and the beginning of its digest.

For the finite-flat batch see the [assessment](reviews/sources/codex-1738640-20261202T141002Z/assessment.md), [technical timeline](reviews/sources/codex-1738640-20261202T141002Z/PROGRESS.md) and [verification summary](reviews/sources/codex-1738640-20261202T141002Z/verification-summary.json). The [counter trials](reviews/sources/retrospective-d2dcfcf-20261202/trials.json) and [loaders](reviews/sources/retrospective-d2dcfcf-20261202/) target `d2dcfcf`. Run the latter in a scratch copy with `SRC` set to the absolute path of a clean checkout with its locked dependencies installed.

## Review index

| Report | Source | Checks | Verdict at the time |
| --- | --- | ---: | --- |
| [20261201T121545025Z-b55d2b15](reviews/reports/finished/20261201T121545025Z-b55d2b15.md) | `9242834` | 20 | Findings |
| [20261201T125530262Z-c5739914](reviews/reports/finished/20261201T125530262Z-c5739914.md) | `9242834` | 10 | Findings |
| [20261201T145130172Z-3aca00c5](reviews/reports/finished/20261201T145130172Z-3aca00c5.md) | `939afc2` | 18 | Findings |
| [20261201T152153610Z-4b5eca4b](reviews/reports/finished/20261201T152153610Z-4b5eca4b.md) | `939afc2` | 12 | Findings |
| [20261201T155039115Z-dd1472c6](reviews/reports/finished/20261201T155039115Z-dd1472c6.md) | `47b24df` | 29 | Findings |
| [20261201T161844010Z-51300b94](reviews/reports/finished/20261201T161844010Z-51300b94.md) | `47b24df` | 10 | Findings |
| [20261201T195600781Z-a95fdbe8](reviews/reports/finished/20261201T195600781Z-a95fdbe8.md) | `5e911f9` | 16 | No new findings |
| [20261201T201438676Z-b2ab5bf5](reviews/reports/finished/20261201T201438676Z-b2ab5bf5.md) | `5e911f9` | 17 | Findings |
| [20261201T204118815Z-4e5d9eea](reviews/reports/finished/20261201T204118815Z-4e5d9eea.md) | `5e911f9` | 5 | No new findings |
| [20261201T205331961Z-3e8b6eaa](reviews/reports/finished/20261201T205331961Z-3e8b6eaa.md) | `5e911f9` | 8 | Findings |
| [20261201T211708621Z-c0f9770e](reviews/reports/finished/20261201T211708621Z-c0f9770e.md) | `5e911f9` | 5 | No new findings |
| [20261201T213250248Z-aaae7f14](reviews/reports/finished/20261201T213250248Z-aaae7f14.md) | `5e911f9` | 6 | No new findings |
| [20261201T230013668Z-2b740d12](reviews/reports/finished/20261201T230013668Z-2b740d12.md) | `5e911f9` | 11 | Findings |
| [20261201T232047673Z-f5d0539c](reviews/reports/finished/20261201T232047673Z-f5d0539c.md) | `5e911f9` | 12 | Findings |
| [20261201T235356548Z-2a693cb5](reviews/reports/finished/20261201T235356548Z-2a693cb5.md) | `5e911f9` | 8 | Findings |
| [20261202T002633949Z-a234a5d2](reviews/reports/finished/20261202T002633949Z-a234a5d2.md) | `5e911f9` | 7 | No new findings |
| [20261202T005304697Z-ae64d60c](reviews/reports/finished/20261202T005304697Z-ae64d60c.md) | `5e911f9` | 10 | Findings |
| [20261202T012105307Z-99361185](reviews/reports/finished/20261202T012105307Z-99361185.md) | `5e911f9` | 6 | No new findings |
| [20261202T013854731Z-b4938cc2](reviews/reports/finished/20261202T013854731Z-b4938cc2.md) | `5e911f9` | 12 | No new findings |
| [20261202T114401312Z-755916c1](reviews/reports/finished/20261202T114401312Z-755916c1.md) | `51f2979` | 21 | Findings |
| [20261202T121201204Z-b9f5daff](reviews/reports/finished/20261202T121201204Z-b9f5daff.md) | `51f2979` | 13 | No new findings |
| [20261202T124411871Z-ba076da0](reviews/reports/finished/20261202T124411871Z-ba076da0.md) | `51f2979` | 9 | Findings |
| [20261202T131515678Z-50ebb4af](reviews/reports/finished/20261202T131515678Z-50ebb4af.md) | `51f2979` | 7 | No new findings |
| [20261202T150225214Z-c79e15b9](reviews/reports/finished/20261202T150225214Z-c79e15b9.md) | `1738640` | 18 | Findings |
| [20261202T160035614Z-62408b1d](reviews/reports/finished/20261202T160035614Z-62408b1d.md) | `1738640` | 9 | Findings |
| [20261202T171116213Z-ed22c5d3](reviews/reports/finished/20261202T171116213Z-ed22c5d3.md) | `1738640` | 13 | Findings |
| [20261202T205139455Z-83c5611c](reviews/reports/finished/20261202T205139455Z-83c5611c.md) | `d2dcfcf` | 18 | Findings |
| [20261202T214303400Z-83680ef7](reviews/reports/finished/20261202T214303400Z-83680ef7.md) | `8e5526a` | 26 | Findings |
| [20261202T221610187Z-4b1b13e3](reviews/reports/finished/20261202T221610187Z-4b1b13e3.md) | `e897e45` | 21 | Findings |
| [20261202T235121621Z-e1706753](reviews/reports/finished/20261202T235121621Z-e1706753.md) | `a3cd2e3` | 34 | Findings |
| [20261203T002357651Z-16edd84c](reviews/reports/finished/20261203T002357651Z-16edd84c.md) | `ba809dd` | 28 | Findings |
| [20261203T005101408Z-391ade7b](reviews/reports/finished/20261203T005101408Z-391ade7b.md) | `ba809dd` | 41 | Findings |
| [20261203T013341984Z-73a71366](reviews/reports/finished/20261203T013341984Z-73a71366.md) | `d7c72e2` | 37 | Findings |
| [20261203T021807897Z-f660409e](reviews/reports/finished/20261203T021807897Z-f660409e.md) | `d7c72e2` | 29 | Findings |

## Standalone experiments

These are independent of the 34 reports. Use disposable copies of the experiment folders. The recipes below assume the current directory is a full clone of the kernel and `../array-archive` is the archive checkout from [Start here](#start-here). Use a fresh destination for every worktree. The small input patches reproduce differences from a reachable commit without shipping another copy of a checkout. They use LF line endings. On Windows, use Git worktrees with `-c core.autocrlf=false` for these steps.

### December 5

The [first standalone report](experiments/december-05/first/REPORT.md) names snapshot `97af432`. That snapshot and the three-way sweep input `00c219b` have the same tree as `6621710`. Use that public commit. The first suite writes local JSON results to a `receipts` directory. Create it before running a probe. The following example uses PowerShell.

```powershell
$first = "../array-archive/supplement/experiments/december-05/first"
New-Item -ItemType Directory -Path "$first/receipts"
git -c core.autocrlf=false worktree add --detach "$first/source" 6621710
node "$first/probes/coercion-finding.mjs" original
git -c core.autocrlf=false worktree add --detach ../array-corrected 12d6ef4
$env:ARRAY_REVIEW_SOURCE = (Resolve-Path ../array-corrected).Path
node "$first/probes/coercion-finding.mjs" corrected
Remove-Item Env:ARRAY_REVIEW_SOURCE
```

The original failed 10 of 44 checks. The corrected run passed all 44. The last argument only labels the output. The checkout determines the behavior.

In the [companion sweep](experiments/december-05/sweep/evidence/), use the same `6621710` source. The Claude probes read `CASCADA_CHECKOUT` and the Codex probes read `ARRAY_REVIEW_CHECKOUT`. Both default to the current directory. The Gemini probes import from `sweep/checkouts/gemini`. Set up that worktree beside `sweep/evidence`. Absolute machine paths in these programs were replaced with checkout-relative paths or the existing environment variables.

The [follow-up report](experiments/december-05/after/REPORT.md) used local input `705eeb7`. Apply [the input patch](experiments/december-05/after/input.patch) to `c4dcffc` to recreate its source and tests after line-ending normalization. Two documentation differences are outside the executable input. [The repair](experiments/december-05/after/review-fixes.patch) applies on top. The first anchor check reports stale entries. The second should report 344 registered safeguards and zero stale entries.

```powershell
$after = "../array-archive/supplement/experiments/december-05/after"
git -c core.autocrlf=false worktree add --detach "$after/source" c4dcffc
git -C "$after/source" -c core.autocrlf=false apply ../input.patch
node "$after/probes/anchors.mjs" "$after/source"
git -C "$after/source" -c core.autocrlf=false apply ../review-fixes.patch
node "$after/probes/anchors.mjs" "$after/source"
```

### Earlier checks

- [Earlier Array probes](experiments/early/scratch/) use `e82c6da` in `experiments/early/repo`. Run `node --expose-gc scratch/retention.mjs` from `experiments/early`. The historical run retained two values over 80 cases even with a successful exit.
- [Memory measurements](experiments/memory/memory-opportunities.md) used an in-progress working copy. Start from `fe6bfee` and apply [baseline.patch](experiments/memory/baseline.patch) in `experiments/memory/baseline`. The [three experimental patches](experiments/memory/patches/) each apply to that baseline. For [the follow-up](experiments/memory/followup/findings.md), apply [later-checkout.patch](experiments/memory/later-checkout.patch) to another clean `fe6bfee` tree and then apply [published-primitives.patch](experiments/memory/followup/published-primitives.patch). Keep the original `baseline` directory for the shared test helper. The two input patches reproduce the runtime sources. Timings and memory use depend on the machine.

```powershell
$memory = "../array-archive/supplement/experiments/memory"
git -c core.autocrlf=false worktree add --detach "$memory/baseline" fe6bfee
git -C "$memory/baseline" -c core.autocrlf=false apply ../baseline.patch
node --expose-gc "$memory/probes/lifecycle.mjs" baseline push 16 Unordered reverse heap
```

## Scope

This archive contains the cited historical commits, public copies of the finished reviews and findings ledger, selected measurements, runnable probes and experimental changes. Original session identifiers, private instructions, personal paths, local settings, raw logs, heap profiles, dependency trees, most receipts and uncited scratch checkouts are excluded. The independent job IDs in the review index tie observations to their inputs. Unlinked paths in historical notes identify artifacts that were present during the original investigation. Other work in the review-tool checkout remains separate.
