# Array audit archive

Historical evidence for the November and December 2026 Array work. Keep this branch separate from `main`. The reports and experiments describe the revisions they tested.

The [review supplement](supplement/README.md) preserves the earlier Array branches, reviewed experiments and the December 1–3 reports separately. Start with its [replay instructions](supplement/README.md#replay-a-review) or the [failed fill witness](supplement/fill-release.mjs).

The first parent of preservation commit `59d949b` holds the original 609 files and their 23-commit history. The other four parents retain source snapshots under their original Git IDs. That commit added only this guide to the original archive tree.

| Commit | Contents |
| --- | --- |
| `95837f705ce715a9e246b541cb7221aa5fa858af` | Original audit files, including the early rewrite plans. Phase 0 verifies this exact tree. |
| `6621710ebd09d7317590057cbd50546dffb99986` | Kernel tested by the F3 witness on December 5. |
| `c4dcffc64c39c584686547ed6f76d18fa45c5c54` | Kernel tested by the G and H witnesses on December 5. |
| `4f2bdd64e70987cc1ae926df5f09b4150c5de3b2` | December 6 design experiment. |
| `4a1f02a912e618c53ef6dc3bb6d70fa752248345` | December 6 review after restoring the kernel. |

See the original [collection notes](ARCHIVE.md) and [list of omitted working directories](excluded-source-trees.txt). The notes refer to a local `refs/snapshots/array-audits` ref. Use `95837f7` in its place. The archive excludes scratch directories, including experimental edits that may have existed only there.

## Check the Phase 0 evidence

A full clone of `geleto/cascada-chain-resolution` includes the archive history. In a full-history clone of `main` that fetched only one branch, also run the following command.

```sh
git fetch origin refs/heads/archive/array-audits:refs/remotes/origin/archive/array-audits
```

From the repository root, use a fresh sibling directory and Node 24. The checkout of `main` stays in place.

```sh
git worktree add --detach ../array-phase0 a5cc176
node ../array-phase0/test/array-cases/run.mjs --check-history
```

## Reproduce the F3 failure and its fix

Use fresh sibling directories. The first run should fail six of 18 checks because a point reader delays `hasError`. The second should pass all 18 on the corrected kernel.

```sh
git worktree add --detach ../array-audit-files 95837f7
git worktree add --detach ../array-dec5 6621710
git worktree add --detach ../array-fix 12d6ef4
node ../array-audit-files/6621710-claude-opus-20261205/witness/f3-haserror-after-point-reader.mjs ../array-dec5
node ../array-audit-files/6621710-claude-opus-20261205/witness/f3-haserror-after-point-reader.mjs ../array-fix
```

The second audit's `fG-beforeExit.mjs` and `fH-includes-fatal.mjs` read the kernel directory from `SRC`. Set it to a checkout of `c4dcffc` for the failures and `12d6ef4` for the controls. Use `git worktree remove` on each temporary checkout when finished.
