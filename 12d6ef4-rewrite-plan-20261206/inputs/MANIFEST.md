# Frozen inputs to claude-array-rewrite-plan.md

**Durable copy (since plan v35, 8 December 2026):** the git ref `refs/snapshots/array-audits` in the cascada-chain-resolution repository holds this folder and the other audit folders, without their source-tree copies; `ARCHIVE.md` at its root lists what was left out. This %TEMP% folder is the working copy, and each archived version is committed to the ref. Probes that import `src-clone` need a checkout of `12d6ef4` at that path: `git worktree add <path> 12d6ef4`.

Read these copies, not the live files. The live files may change after 2026-12-06.

| File here | Source | Version |
| --- | --- | --- |
| codex-array-architecture-audit.md | `docs/array-architecture-audit.md`, staged | blob `7a3b040a66bbb1acb386156725d16d064b2e2648` |
| codex-array-architecture-action-plan.md | `docs/array-architecture-action-plan.md`, staged | blob `0090dcabaa1e97c790d046770cbe92e684fecf0a` |
| codex-array-redesign-plan-12d6ef4.md | `docs/array-redesign-plan-12d6ef4.md`, staged | blob `4ee3543bf842cbf3498df4740b5a89f16f2978f4` |
| codex-array-redesign-plan-4f2bdd6.md | `docs/array-redesign-plan-4f2bdd6.md`, staged (written by Codex; snapshot ref author "Codex snapshot") | blob `af90c0474936d12ba6c7c376323ce7fab77a6ec5` |
| array-architecture-audit.mjs | `test/experiments/array-architecture-audit.mjs`, staged | blob `1b2c5b32c2f8736ab892fb2af2ff6db7c495533e` |
| array-selection-model.mjs | `test/experiments/array-selection-model.mjs`, staged | blob `94f1dd5c20100bba20a748af300778c3044f80b1` |
| array-sparse-selection-audit.mjs | `test/experiments/array-sparse-selection-audit.mjs`, staged | blob `d598a4d6587dd1fe33bb416ab276491cc7f66a2f` |
| gemini-array-architecture-rewrite-plan.md | `C:\Users\Gele\.gemini\antigravity\brain\1b201f3e-5520-4c71-95fe-09a73eb67556\array_architecture_rewrite_plan.md` | 455 lines, SHA-256 `1dff159be0719b071efcea47fdd491f25337cb9c85f6460035494cc051e2e5e3`; the 15:05:42Z version, restored at 15:47:45Z with identical content |

Added for v3 of `docs/array-rewrite-plan-claude.md` (6 December 2026):

| File here | Source | Version |
| --- | --- | --- |
| array-rewrite-plan-codex.md | `docs/array-rewrite-plan-codex.md`, staged | blob `812ea3d7c695f9621f67d21aeb6af5b68a4621b5`, 232 lines, SHA-256 `825a89b7aa5d2350b6290deef36fb508bbde4ac4ebdcaea77916d65849a29644` |
| array-rewrite-plan-gemini.md | `docs/array-rewrite-plan-gemini.md`, staged | blob `472e995492dde29466acc55076d8389ce2ac129c`, 429 lines, SHA-256 `57b0b896d8f627b2c767b56a6da72f6d2afbbac0073f156069b4cfffbdc0a43f` |

The previous plan versions are one level up: `claude-array-rewrite-plan-v1.md` to `claude-array-rewrite-plan-v36.md`. The probes `probe1.mjs` to `probe23.mjs` there reproduce the review claims adopted in v7 to v11 and the decision examples of 7 December; `probe24-seqwindow.mjs` and `probe24-search.mjs` (the possible-worlds checkers) and `probe24-today.mjs` back `claude-array-sequential-window.md`, the item 5 proposal (earlier versions are kept as `-v1` to `-v19`, and earlier checkers as `-v1` to `-v8`; the checker's output is in `probe24-seqwindow-output.txt`); `probe25-complete-lookup.mjs`, with its output in `probe25-output.txt`, shows which pending controls gate a prefix lookup in each mode today (D8), and `probe26-whole-lookup.mjs`, with `probe26-output.txt`, shows when each mode hands out a whole Array today; `probe27-errorcell-members.mjs`, with `probe27-output.txt`, shows which Errors today's structural Error cells keep; `probe28-shared-errors.mjs`, with `probe28-output.txt`, shows that one failure's cells share one Error object today; `probe29-path-flag.mjs`, with `probe29-output.txt`, shows that a path failure still flags the placement it breaks, a hole included; `probe30-scope-over-array.mjs`, with `probe30-output.txt`, shows that a scope failure still fails an Array as a whole when the scope is the Array; `probe31-window-split.mjs`, with `probe31-output.txt`, compares the window rules before and after D15 (writes past the prefix keep their values); `probe32-incumbent.mjs`, with `probe32-output.txt`, runs on `src-clone` and shows which reads answer while a `concat` part is pending today; `probe33-least-length.mjs`, with `probe33-output.txt`, compares the rules of v30 with D16's (the prefix and suffix count the least length) case by case; `probe34-absence.mjs`, with `probe34-output.txt`, runs on `src-clone` and shows which reads past the end answer while a `splice` count, `slice` end or `flat` depth is pending today; `probe35-monotone.mjs`, with `probe35-output.txt`, tests evaluating every pending control as failed as a shortcut for Sequential and Complete (0 of 334,561 cases differ against concrete outcomes, but 18,354 of 1,919,068 do after a window exists, so the shortcut was rejected in v33); `probe36-sort-relevance.mjs`, with `probe36-output.txt`, runs on `src-clone` and shows that a rejected comparator is irrelevant today when fewer than two values are sortable (`[hole, 1]` and `[undefined, 1]` sort healthily in every mode, while `[2, 1]` fails), which v34 restores; `probe37-invalid-values.mjs` and `probe37b-invalid-kinds.mjs`, with `probe37-output.txt` and `probe37b-output.txt`, run on `src-clone` and show that a value that makes a call invalid, unlike a rejection, still fails the receiver or the copy as a whole in every mode (`a.length = -1`, `a[-1] = v`, `a[{}] = v`, `with(5, v)` on two cells), that a pending such control holds that validity, and that Array method controls are converted natively, which v36 states; `probe17-profile.txt` records the finite cyclic `flat` profile. `claude-plan-provenance.md` there holds the full attribution, rejected proposals and corrections.

Not copied:

- **Codex and Gemini reviews of the five plans,** pasted into the conversation on 2026-12-06.
- **Codex and Gemini reviews of the v2, v3, v6, v7, v8, v9 and v10 plans, their reviews of the decisions, and Codex's clarifications,** pasted later the same day. Their adopted and rejected points are in `../claude-plan-provenance.md`.

The three `.mjs` experiments take the directory of a kernel checkout as their argument. Example: `node --unhandled-rejections=strict inputs/array-architecture-audit.mjs C:/path/to/checkout`. `array-selection-model.mjs` needs no argument.
