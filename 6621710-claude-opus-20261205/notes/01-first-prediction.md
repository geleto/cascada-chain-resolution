# First experiment — prediction (written before running anything and before consulting historical findings)

Snapshot 6621710 (tree c9455a09; src == HEAD 912589b). Written 2026-12-05.
Clues visible at intake: MEMORY.md index (titles of earlier audit memories), and the bodies of
memory files review-surface-strategy, audit-review-only, review-snapshot-only, decision-etiquette,
array-audit-3f8f77a3-2026-12-01, array-audit-5c340cc-2026-11-30 (read before the prompt's
"save first prediction" instruction was applied). docs/array-testing-and-review.md,
docs/array-iteration-retrospective.md and any FINDINGS.md not yet read.

## Program P1 (mode M in Complete / Sequential / Unordered)

```
host = ContextChain({ log: externalState({ note(v) { effects.push(v) } }) }, ctx, { log: {} })
A = { n: "A" }                       // managed record payload, tracked with WeakRef
src = Chain([A, "B", "C"], ctx, M)
removed = Chain(run(src, [], "splice", [S, 1, "X"], ctx, { mutationScopeDepth: 0 }), ctx, M)
h = capturePath(src, [], ctx)        // state-preserving handoff of the splice successor
rec = Chain({}, ctx, M)
assignPath(rec, ["a"], lookupPath(src, [], ctx), ctx)   // alias 1
assignPath(rec, ["b"], lookupPath(src, [], ctx), ctx)   // alias 2 (same identity)
assignPath(rec, ["a", 0], "W", ctx)                     // later write through alias 1
note = run(host, ["log"], "note", [lookupPath(rec, ["b"], ctx)], ctx, { mutationScopeDepth: 1 })
repair = repairPath(src, [], ctx)
```

S is the held control: ready / sync thenable / native Promise / OrderedThenable; outcomes 1, 0, reject(E).

## All-ready reference
| S | src | removed | h | rec.a | rec.b | effects |
|---|---|---|---|---|---|---|
| 1 | [A,X,C] | [B] | [A,X,C] | [W,X,C] | [A,X,C] | one call, exported copy [{n:A},X,C] (not the identity A) |
| 0 | [X,B,C] | [A] | [X,B,C] | [W,B,C] | [X,B,C] | [[X,B,C]] |
| E | see below | E | | | | none |

S = E:
- Complete: failed mutation flags retained [A,B,C] at src with E. removed -> E. h holds the flagged
  placement (reads E; exact repair of h exposes [A,B,C] in h only). Lookups of src give the visible
  Error E, so rec.a = rec.b = E (Error data). The write through rec.a traverses E and returns E,
  changing nothing. note's argument export fails with E; no host call. repair(src) -> undefined and
  src then reads [A,B,C]; h still E until h itself is repaired; rec.a/rec.b stay E (data, not status).
- Sequential: regional fallback start=3, delete 0: [S_E,S_E,S_E,X] where A/B/C become structural
  Error (cause E) and X carries a positional flag E. removed -> E. Root has no own flag:
  repair(src) is a no-op returning undefined. rec.a/rec.b alias the healthy root; the write gives
  rec.a = [W,S_E,S_E,X(flag)], rec.b unchanged. note export fails (E) -> no host call.
  repairPath(src,[3]) exposes X in src only; h[3] stays flagged.
- Unordered: [S_E,S_E,S_E,X] with X healthy; the rest as Sequential (no flag on X).

## First checkpoint (S held), what must already be observable vs wait
- Complete: every lookup of src waits for the access gate (splice can still fail whole Array):
  src[0], h[0], includes on src/h, rec.a / rec.b assignments and the alias write all wait. hasError(src)
  waits (both outcomes possible). effects = [] (export waits). removed pending.
- Sequential: root is accessible; rec.a[0] = W is publishable immediately (index 0 exists in every
  outcome; a write replaces whatever is there). rec.b[0], src[0], h[0] wait (A / X / structural E).
  includes("X") must WAIT (success -> true; failure -> X flagged and all others structural -> Error).
  hasError waits. length waits (3 on 0..2, 4 on S=3 or failure).
- Unordered: as Sequential, except includes("X") is TRUE immediately (X healthy and present in every
  outcome below capacity). hasError still waits (delete count 1 makes A/B/C survival uncertain).
  Opposite control: splice(S, 0, "X") in Unordered -> hasError false immediately.

## Who still needs the old value (lifetime prediction)
- V1 (all holders kept): A alive while S held.
- V2: clear h, rec.b, src root before S settles; keep removed. A must stay alive (S=0 -> removed=[A]).
- V3: also clear removed but keep the pending host call: the call's argument capture of rec.b still
  needs A (S>=1 exports a copy of A). A must stay alive until that export captures it.
- V4: as V3 but with no host call: only rec.a remains and its index 0 is overwritten with W; A can no
  longer appear anywhere -> A should be collectible while S is still pending.

## Correction before running the lifetime probe (2026-12-05, still before historical findings)
V4 as written is not decisive: the mutating splice's own direct result can contain A (S=0) and its
outward Promise is still referenced by the pending operation even after the `removed` holder is
cleared, so A may be legitimately retained until S settles. Added edit E2 = `splice!(1, P)` where A
always stays at index 0 (overwritten in rec.a) and never enters the removed result.
Predictions (A alive while held / after settle; E1 settles S=0, E2 settles P=1):
- E1: V1 T/T, V2 T/T (removed=[A]), V3 T/F, V4 T/F.
- E2: V1 T/T, V2 T/F (pending note export of rec.b needs A until it captures), V3 T/F, V4 F/F.
