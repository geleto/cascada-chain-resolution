import sys
p = sys.argv[1]
s = open(p, encoding='utf8').read()

def rep(old, new):
    global s
    assert s.count(old) == 1, old[:80]
    s = s.replace(old, new)

rep("""**Verdict: finding pass. Coverage incomplete.** Two new kernel defects that round 1 missed, each with a public witness, opposite controls and a bisected origin:

- **G**: a permanent stall (wrong progress).
- **A**: quadratic issuance work.
""", """**Verdict: finding pass. Coverage incomplete.** Three new kernel defects that round 1 missed, each with a public witness, opposite controls and a bisected origin:

- **H**: a fatal failure of the whole execution from a valid program.
- **G**: a permanent stall (wrong progress).
- **A**: quadratic issuance work.

H has a scratch repair validated against the Array tests and a gx range.
""")

rep("""SRC=<other checkout> node witness/fG-beforeExit.mjs Sequential
```""", """node witness/fH-includes-fatal.mjs                 # exit 1 = the execution became fatal
SRC=<other checkout> node witness/fG-beforeExit.mjs Sequential
```""")

H = """### H (new) — A bounded `includes` over an Unordered `toSpliced` with a held start and payload fails the whole execution

- **Impact.** The whole execution fails, which is the most severe outcome. An internal `TypeError` ("Cannot read properties of undefined (reading '0')") escapes a valid program. `fatalError` is set, the search rejects with it, and every other pending result of the execution is rejected too. In gx seed 41063 that is a point read, the `push!` result, `indexOf`, export and `hasError`. Seed 57008 hits it through an observational `splice` with three held controls, followed by an `isPoisoned` read and a later `includes`.
- **Governing rule.** AGENTS.md Errors: "Recoverable failure of a requested operation produces poison; internal defects are fatal." A rejected start is ordinary poison. The all-ready reference returns `false` for `includes("k", 4)` and keeps the execution live.
- **Program** (Unordered):

  ```js
  c = Chain(Chain(["a","b","a","b"]).toSpliced(S, 3, P, "x"))   // S, P held
  c.includes("k", 4)
  P <- "q";  S rejects E          // P must settle before S rejects
  ```

- **Expected vs actual.** At the checkpoint after S rejects, the expected result is `false` with the execution live. Actual: the search rejects with the `TypeError`, and `fatalError` is set. This happens for all four delivery-kind pairs (native or OrderedThenable for each control) (`receipts/fH-snapshot.txt`).
- **Opposites, one change each.** Each gives its reference value without a fatal:
  - S rejects before P settles;
  - a ready payload;
  - S resolves to 0;
  - `includes` without `fromIndex`;
  - `indexOf("k", 4)`, `lastIndexOf("k", 4)`, or `includes("k", 1)`;
  - Sequential or Complete mode.
- **Where.** The stack is `InsertionThreshold.edge` ← `answer` ← `test` ([array-insertion-ranks.js:268-293](src-clone/src/array-insertion-ranks.js#L268-L293)) ← `InsertionRanks.eligible` ([array-insertion-ranks.js:171-178](src-clone/src/array-insertion-ranks.js#L171-L178)) ← the occurrence's `eligible` ([array-occurrences.js:89](src-clone/src/array-occurrences.js#L89)) ← the search candidate ([array-search.js:205](src-clone/src/array-search.js#L205), [279](src-clone/src/array-search.js#L279)).
  - `eligible` caches one `InsertionThreshold` on the enumerator's shared `use` object (`searchUse`, [array-occurrences.js:57](src-clone/src/array-occurrences.js#L57)).
  - It registers `threshold.close()` with whichever `work` created it.
  - Since `62da2cd`, the search passes each candidate's short-lived owner (`withSearchOwner`) as that `work`.
  - When the first candidate is decided, its owner closes the shared threshold. `close()` clears `records` and `states`, but `use.threshold` still points at it.
  - The next candidate calls `test` on the closed threshold. `move` and `update` guard against a closed threshold; `test`/`answer`/`edge` do not, so the dereference throws.
- **Responsible decision.** The search-wide threshold is shared across candidates but owned by the first candidate.
- **Smallest repair (validated in scratch, `exp/e19`).** On close, clear `use.threshold` when it still refers to the closed threshold, so a later caller builds one under its own work. Results:
  - the witness passes, and seeds 41063 and 57008 are clean;
  - gx 40,001–44,000 is clean;
  - Array tests: 1,936 passing (`receipts/e19-mocha-array.txt`);
  - `array-review-work.mjs` counts are identical to the snapshot's (`receipts/e19-review-work.txt`);
  - in a 50–200-insertion search scenario, thresholds built and records walked are unchanged (one threshold, N+1 records).

  An alternative with the same effect is to give the threshold the enumerator's lifetime (close it from `InsertionOccurrences.close()`). That keeps one threshold per search even when many candidates are decided early.
- **Origin.** Introduced by `62da2cd` ("Release Array search comparisons and placement readers at their last use"). It is the fixing commit for ledger rows `search-excluded-candidate-keeps-identity-query` and `completed-search-retains-pending-placement-readers`.
  - Recurrence calls: fatal on the fixing commit `62da2cd` and on the snapshot; clean on its parent `733c70b`.
  - The branch merged at `3f9dae8` (`8bb26ce`, `c803153`) is clean. Every tested revision after the merge is fatal: `3f9dae8`, `3b568c5`, `d7c72e2`, `146172c`, `06cafdd`, `912589b`.
  - Round 1's snapshot had it too.
- **Attribution.** Original discovery from gx seeds 41063 and 57008, in the 33,001–63,000 extension. Reduced with the fatal-predicate reducer `probes/gxf.mjs`. Not in FINDINGS.md.

"""
rep("""### G (new) — An early front reader""", H + """### G (new) — An early front reader""")

rep("""| Generated programs, all families × 3 modes × 4 deliveries; final, premature-publication and stall checks | `gx` seeds 1–33,000 (+ 33,001–63,000, see below) | 33,000 | **G** (seed 10510) |""",
    """| Generated programs, all families × 3 modes × 4 deliveries; final, premature-publication and stall checks | `gx` seeds 1–63,000 | 63,000 | **G** (seed 10510); **H** (seeds 41063, 57008) |""")

rep("""node gxr.mjs 10510                         # step-deleting reducer for a stalled seed""",
    """node gxr.mjs 10510                         # step-deleting reducer for a stalled seed
node gxf.mjs 41063                         # step-deleting reducer for a fatal seed; gxf1.mjs prints fatal stacks only
node h2-fatal.mjs; node g2-witness.mjs""")

rep("""  - G and A are absent from the ledger.""", """  - H, G and A are absent from the ledger.
  - H is a regression from the fix of `search-excluded-candidate-keeps-identity-query` / `completed-search-retains-pending-placement-readers` (`62da2cd`). That fix moved candidate work to per-candidate owners, and the cursor-shared threshold moved with it.""")
rep("""  - Neither is a recurrence of a fixed row. Both were introduced""", """  - G and A are not recurrences of fixed rows. All three were introduced""")
rep("""  - G existed on round 1's snapshot but was not found then; A existed then too.""",
    """  - H, G and A all existed on round 1's snapshot but were not found then. Round 1 ran its final gx only on seeds 1–3,000; H needed seeds above 41,000.""")

rep("""**This is a finding pass.** There are two new confirmed actionable kernel defects:

- **G** is a permanent stall""", """**This is a finding pass.** There are three new confirmed actionable kernel defects:

- **H** is a fatal execution failure in Unordered bounded search, introduced by `62da2cd`. Its scratch repair is validated.
- **G** is a permanent stall""")
open(p, 'w', encoding='utf8', newline='').write(s)
print("ok")
