# Finer selection of unplaced Errors

The agreed rewrite uses [protected ends](array-rewrite-plan-claude.md#protected-ends) under [D26](array-uncertainty-window.md#35-other-modes). This note records a possible later change to subset semantics. Revisit it if legitimate work frequently waits for a cause outside the selected region, or interior extractions need to pass Complete admission independently.

## Two reasons to revisit

- Fail an insertion on Scatter `[A, B]`, then insert M at index 1. The front selection `slice(1, 2)` inherits E under D26 even though the recovered insertion puts M before every possible interruption at its cut. Distinguishing gaps could make that selection healthy.
- Issue `a.splice!(K1, 0, "X")`, `a.push!("T")` and `a.splice!(K2, 0, "Y")` on Scatter `[A, B]`. Reject K2 with E2 while K1 stays pending. The final `slice(-1)` is known to fail, but exact collection and exact Complete refusal can still owe E1. Tracking contributions separately could return E2 alone immediately. The whole receiver would still owe every cause.

One possible contract selects gaps `[i,j)` for a front selection and `(i,j]` for a rear selection of indexed positions `[i,j)`. An empty extraction stays healthy. This measures structural order in the recovered Array. It makes direction observable even for an interior insertion. In the first example, the rear selection `slice(-2, -1)` would still see the gap after M. Any extension must preserve the existing exclusions under either sufficient outer bound, including mixed anchors. Specify how finer membership works for the remaining selections, clipped requests, failed controls and window normalization.

## Sharing through edits and captures

A new failure spanning the whole current Array covers every existing gap. A new gap introduced by an independent insertion first participates in the **next** such failure. Within one history, the contributions applicable to a gap therefore form a suffix of a shared sequence. A run of gaps can record the first applicable offset. Joining two such sets on contraction takes the earlier offset. This construction depends on whole-range additions and a common sequence.

A prototype used a persistent sequence of cause references and ordered runs of gaps. Append a cause once, split runs at edits, keep the old gap on the prescribed side of an insertion, and reverse runs by orientation. Captures share unchanged subtrees. At concatenation preserve each independent input's sequence and share a new sequence for subsequent common failures. Offsets from different sequences are incomparable. Clip the surviving references on extraction so a small retained result can release an excluded history. Keep diagnostic deduplication independent of this internal sequence.

The structural runs must survive value coalescing. In one overwrite check the indexed layout shrank from 20,003 nodes to one while the finer projection still needed 13,333 nodes. A shared reference can express disjoint regions, but maintaining those regions can remain expensive even on an Array of identical values.

## Prototype measurements

Isolated Node 24.14.1 experiments based on `9a4faf9` used the same indexed layout operations and shared diagnostic references. Each run started with 10,001 positions and repeated a new whole-range failure followed by insertion at `(step * 3571) % length` for 10,000 steps. Times include indexed edits. Retained metadata excludes the indexed layout. Values are rounded medians from separate timing and retention runs.

| Structural metadata | Edit time | Retained metadata |
| --- | ---: | ---: |
| Aggregate with two ends | 163 ms | 1.07 MiB |
| Gap runs with first applicable offsets | 322 ms | 5.07 MiB |
| Shared sets of causes on covered regions | 496 ms | 29.29 MiB |

These measurements compare prototype costs on one workload. They do not forecast integrated runtime latency. Before reconsidering D26, compare with an independent small model that places each cause in every applicable gap. Require exact capture isolation and last-use release across independent concatenations, repeated self-concatenation, window boundaries, pending starts, many overlapping failures and cuts through coalesced value spans. Measure the early answers gained as well as allocation and retained state.

The table isolates spatial metadata using a common prototype for diagnostic references. The current [D10 sharing requirements](array-rewrite-plan-claude.md#58-retention) also cover transitive overlap between repeatedly regrouped contributions. Run those checks with the same union mechanism in every candidate before using these numbers to estimate full costs.
