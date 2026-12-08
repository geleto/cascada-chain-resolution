# Round 2 — first experiment prediction (written before running anything on this snapshot)

Snapshot c4dcffc (stash-create of the live working tree on 912589b; private commit e75de384, tree 22129c3a).
Content equals the live tree except line endings. Written 2026-12-05.

Clues visible at intake:
- My own round-1 report (F2–F6, R1, R2) and its memory entry, and the gaps it listed.
- The user's statement that "the issues should have been fixed now".
- `git diff --stat 912589b` of the working tree. It touches array-append, flat-stream, interval, layout, methods, search,
  sequence, splice, error-evidence, iterate, language-conversion, property-versions, plus tests and the safeguard registry.
  That is wider than my five findings, so other reviewers' fixes are probably included.
- The prompt is unchanged.
- Not yet opened: the source diffs, the ledger (FINDINGS.md), and the doc diff of array-testing-and-review.md.
- Contract sections read for this prediction: method spec §1 and §7 (sort), and the iterate-plan §13 normative sort failure contract.

## Program P2 (mode M in Complete / Sequential / Unordered)

```
host = ContextChain({ log: externalState({ note(v) { effects.push(v) } }) }, ctx, { log: {} })
key(v) = v && typeof v === "object" ? v.k : v
cmp(x, y) = (calls.push(key(x) + key(y)), key(x) < key(y) ? -1 : key(x) > key(y) ? 1 : 0)
src = Chain([{k:"b"}, X, "a"], M)            // X held: "c" or reject E (a PoisonError)
sorted = Chain(run(src, [], "toSorted", [cmp]), M)   // result handed to another Chain
rec = Chain({}, M); rec.a = lookup(src)       // alias
rec.a[0].k = "z"                              // later alias write (COW: must not reach src or sorted)
s = run(src, [], "sort", [cmp], mutation)     // mutating sort, issued after the alias write
note = run(host, ["log"], "note", [lookup(sorted)], { mutationScopeDepth: 1 })   // ordered host effect
-- after settlement --
repair(src); read src, rec.a, sorted
```

## All-ready reference

X = "c":
- sorted = [a, {k:b}, c]
- rec.a = [{k:z}, c, a]
- src after sort! = [a, {k:b}, c]; s = the receiver
- effects = [[a,{k:b},c]] (an exported copy)
- comparator: toSorted's calls first, then sort!'s, and both see k = "b" (never "z")
- repair(src) returns undefined and changes nothing

X = E:
- sorted = root poison E in every mode (copying sort; no repairable copy)
- rec.a = [{k:z}, E, a]
- s = E; src has its own repairable status E; src reads E
- the note argument export fails, so there is no host call (effects = []); note = E
- no comparator calls
- after repair(src): src[0] = {k:b}, src[1] = E, src[2] = a, length 3, hasError(src) true (payload Error),
  sorted still E, rec.a unchanged

## First checkpoint (X held), every mode

- sorted: every read waits, including length and hasError (whole-result failure is possible; required sorting
  success precedes access).
- rec.a[0] = {k:z} and rec.a[2] = a are available immediately: src's root is valid even in Complete, because a pending
  stored payload adds no receiver-wide dependency. rec.a[1] waits.
- src after sort!: every ordinary read waits, including length and hasError (whole-Array failure possible).
- s pending; note pending; effects = []; comparator calls = 0 (no speculative comparator).

After X settles, the outcome matches the all-ready reference for that X.

## Observation (receipts/p2-sort-handoff.txt)

Every value, checkpoint, comparator log (8 calls; all see k=b), host effect and post-repair read matched the
prediction in 3 modes x {ready, sync, native, ordered} x X in {c, E}. Exports containing E report E (collection), as
expected. No divergence. Next: switch mechanism and observable (round-1 gaps, fixed code paths).
