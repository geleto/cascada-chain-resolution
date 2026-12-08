# Array audit archive

This tree is the durable copy of `C:\Users\Gele\AppData\Local\Temp\cascada-array-audits\`, kept in the git ref `refs/snapshots/array-audits` of the cascada-chain-resolution repository. The %TEMP% folder is the working copy; each change worth keeping is committed to the ref as a new commit on top of the previous one.

- `12d6ef4-rewrite-plan-20261206/` holds every version of `docs/array-rewrite-plan-claude.md` and `docs/array-sequential-window.md`, the frozen inputs (`inputs/MANIFEST.md`), the probes and checkers behind them, and `claude-plan-provenance.md`.
- The other folders are the Array audits of 1–5 December: reports (`report-*.md`), witnesses, probes, notes, receipts and profiles.

**Left out:** every source-tree copy, meaning each directory that contains `src/index.js`. These are `src-clone` checkouts of the audited commit, `rev-<sha>` and `bis/<sha>` checkouts of other commits, and scratch trees (`fix*`, `dbg*`, `exp*`, `h146*`, `histtree`, `power`, `fullsnap`, `base*`) that tried fixes or instrumentation. Also left out are four git worktrees of the repository, `47a750d4/implementation`, `7ac4b71b/implementation`, `c35b001e/codex` and `c35b001e/claude`: partial checkouts of those commits whose remaining files all match the commit. A checkout of a commit can be recreated with `git worktree add <path> <sha>`. Scripts that import from a left-out tree need such a checkout at that path, or their import changed. `excluded-source-trees.txt` lists all of them.

Read a file with `git show refs/snapshots/array-audits:<path>`, or extract everything with `git archive refs/snapshots/array-audits | tar -x -C <dir>`.
