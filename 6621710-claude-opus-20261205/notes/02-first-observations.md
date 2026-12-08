# First experiment — observations (before consulting historical findings)

Receipts: receipts/p1-handoff.txt, p1b-slots.txt, p1-life.txt, p1-life2.txt, f1-min.txt, f1-path3.txt, q1-queue.txt

- P1/P1b: every value, presence, Error, repair and host-effect observation matched the prediction across
  3 modes x {ready, sync, native, ordered} x S in {1, 0, E}. Checkpoints while S held: Complete gates
  every src consumer (incl. alias assignment and the host call); streams publish rec.a[0]=W immediately;
  Unordered includes("X") true while held, Sequential waits (flag possible). Pre-splice holder and
  write through pre-splice alias isolated. Repair is per owner (Complete root flag; Sequential X flag;
  Complete repair at [3] returns the root blocker; h keeps its own flag).
- Lifetime: E1 matched. E2/V4 diverged from my prediction: overwritten A retained while P held (all
  modes) and after P settles in Sequential/Unordered. Ready-P control releases. Retainer (ephemeron-aware
  path): src value ArrayView -> metadata.arrayRange.borrowed.record (ArrayBacking) -> array (original
  imported [A,B,C]) -> element[0]. docs/array-view.md:90,100 declare whole-backing retention
  intentional ("a backing may retain physical elements outside their logical ranges"), so this is an
  allowed representation retention, not a defect. Moving-queue check (q1) shows it does not compound:
  alive items stay <= 3 for N=100..1600 in shift / ready splice / pending splice settled each or at end.
- Harness lessons: WeakRef.deref() pins until job end (sample in its own job); V8 snapshot ephemeron edges
  need key-conditional forward BFS (probes/retainers2.mjs).
