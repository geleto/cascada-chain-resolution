# Which array memory optimizations warrant more work?

Historical report. See the [recovery guide](../../../README.md#standalone-experiments) for the available files and source revisions. Unlinked paths identify original artifacts.

The shared-prefix representation and width-first snapshot settlement both warrant more work. The current checkout already reduces payload-first snapshot memory, so the benefit of the earlier scalar experiment has changed. This follow-up used an isolated source copy. The earlier report records its original frozen baseline. Current source hashes `../results/manifest-followup-current-mwcu8cl2.json` · [Earlier study](../memory-opportunities.md)

## Prepending to an array with an unresolved width

450 calls still transferred **101,475** existing prefix slots for each of `unshift`, front-inserting `splice`, and front-inserting `toSpliced`. Prepending via `concat` transferred 101,025. Ordinary tail pushes transferred zero. This is work at issuance, even with only the latest mutable array in use. Current work counts `../results/followup-prefix.jsonl`

I compared the prefix-only and terminal-only prototypes separately. In the prefix-only prototype, a ready managed child stayed alive until an unrelated element settled after `unshift` or `toSpliced`. The result reproduced with the returned value discarded, with only the length held, and after the last explicit view was dropped. Six of twelve lifetime traces differed from the current checkout. The terminal-only prototype added one different lifetime trace for a held-then-dropped push view. The current checkout itself still retains that child in the prepend-via-`concat` control. Isolated lifetime comparisons `../results/followup-release.jsonl`

The next prefix design should let an unobserved, already-available child acquire its required parent/key link immediately. Retiring a backing should detach its interest in future deliveries and release already-delivered children at their last use. These are independent checks. A child must be collectible while an unrelated input is still unresolved, and later re-entry through a supported holder must restore the right relationships.

## Snapshots with known and unknown payloads

The same 450 pushes ran in separate Node processes. Every pushed input was a distinct Promise. The two delivery waves resolved all payloads before the original splice count or resolved the count before any payload. MB below are median extra JavaScript heap after settlement and forced GC across three fresh processes. The probe reads the heap before exporting each retained history and checking all values. Zero explicit snapshots leaves the latest array in its original Chain. [Snapshot-frequency probe](../probes/snapshot-frequency.mjs)

| Explicit snapshots held | Current, payloads first | Adapted scalar patch, payloads first | Current, splice count first | Adapted scalar patch, splice count first |
| ---: | ---: | ---: | ---: | ---: |
| 0 | 1.08 MB | 1.09 MB | 1.42 MB | 1.43 MB |
| 9, one every 50 pushes | 1.53 MB | 1.22 MB | 3.28 MB | 3.27 MB |
| 45, one every 10 pushes | 2.83 MB | 1.46 MB | 10.83 MB | 10.85 MB |
| 450, every push | 16.98 MB | 3.93 MB | 94.98 MB | 94.97 MB |

The immediately preceding checkout snapshot and this follow-up snapshot differ in one of the 56 runtime files. `continueCapturedPromiseVersion` can now consume the value already published by its exact captured version synchronously. Rerunning the original two-wave probe on both snapshots reproduced the drop from about 95 MB to about 17 MB in the payloads-first case. The original scalar patch still applies textually, but the current layout code has dropped the `payloads` field its guard reads. Its conversion never ran. Original probe reruns `../results/followup-original-waves.jsonl` · Current source `../followup-current-mwcu8cl2/src/property-versions.js`

I adapted the scalar experiment to the layout's existing `stored` and `fixedPresence` facts. The adapted version inspects the exact captured version, converts a healthy published primitive to an implicit slot, and shares the resulting immutable subtree. In the payloads-first, all-history workload, it eliminated 101,475 stored-slot visits at settlement. The count-first case still installs a physical slot before its payload arrives. That case calls for a shared representation that can complete each scalar on arrival and release a managed child with its last actual holder. [Adapted patch](published-primitives.patch) · Heap measurements `../results/followup-ported-frequency.jsonl` · Work counts `../results/followup-ported-work.jsonl`

The adapted patch passed **138 focused repository tests** covering Array preparation, backing producers, length, retained history and flattening work. It matched the current checkout in 20 independent-sibling cases and 12 managed-child lifetime cases. The earlier full-suite run applies to the prior prototype on its frozen revision. Focused suite `../results/followup-focused-suite.log` · Sibling tests `../results/followup-managed.jsonl` · Release tests `../results/followup-ported-release.jsonl`

## The original pending-tail workload

The current runtime already folds adjacent fixed tail contributions. With one pending splice count, 450 pushes caused 449 such folds, opened 450 regions and returned 450 pending public results, whether the items were ready or pending. Those length results must remain independently correct. With a known starting length, the same pushes opened zero regions and returned zero pending public results. The original 10 MB case calls for measuring how much state each retired view's region still needs for capture or publication and how much a scalar length result needs. [Tail instrumentation](../probes/followup-tail.mjs) · Tail counts `../results/followup-tail.jsonl`
