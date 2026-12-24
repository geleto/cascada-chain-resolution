# Memory use across Cascada Chain operations

Historical report. See the [recovery guide](../../README.md#standalone-experiments) for the available files and source revisions. Unlinked paths identify original artifacts.

**Follow-up on the newer checkout.** With all 450 push snapshots held, the newer checkout measured about 17 MB when the payloads arrived first and 95 MB when the splice count arrived first. The original scalar patch relies on layout metadata that has since been removed. The adapted patch measured about 4 MB in the payloads-first case. [Updated measurements and patch](followup/findings.md)

The review's 450 pushes start with one three-element array and one unresolved splice count. Two changes to shared runtime code reduced issuance from **10.34 MB to 8.00 MB**. They also reduced memory for reads, exports, assignment and searches. An independent opportunity is much larger when the program explicitly holds every historical array. Sharing already-published primitives reduced settled memory from **95.1 MB to 4.0 MB** when the payloads arrived before the splice count. Holding every historical array and keeping only the current array are separate workloads.

## What the 10 MB buys

The benchmark creates one Chain containing `["A","B","C"]`, issues `splice(1, pendingCount)`, then makes 450 separate `push(pendingValue)` calls. The count ultimately resolves to one. The final array is `["A","C",0,1,…,449]`. The test creates a different pending input for each push. It holds no historical arrays or length results unless the case explicitly asks for them. The open splice makes the starting length uncertain, so each of the 450 return values is a pending length. The runtime has to produce a valid return value even when the caller ignores it.

| 450 elements on one Chain | Pending lengths returned | Baseline at issuance | Both shared changes |
| --- | ---: | ---: | ---: |
| Known starting length, ready payloads, separate pushes | 0 | 0.91 MB | 0.91 MB |
| Known starting length, pending payloads, separate pushes | 0 | 4.57 MB | 3.59 MB |
| Unresolved splice count, ready payloads, separate pushes | 450 | 7.42 MB | 5.91 MB |
| Unresolved splice count, pending payloads, separate pushes | 450 | 10.30 MB | 7.96 MB |
| Unresolved splice count, 450 pending payloads in one push | 1 | 2.96 MB | 2.13 MB |

These are medians of three fresh processes in a second, smaller harness. The four separate-push controls show that shape uncertainty costs more here than holding 450 input Promises alone. One variadic push is a valid application optimization when the source intends one mutation and one return value. Combining issued calls in the runtime would have to preserve intermediate return values, reads, effects and failure attribution. [Shape controls](probes/shape-controls.mjs) · Measurements `results/shapes-repeated.jsonl`

**View lifetime.** In an independently instrumented run of 450 pushes, 450 ArrayViews and 450 regions were constructed. With only the latest array held, one view and 450 regions survived a turn and forced GC. The result was identical when all 450 numeric length results were held. After settlement, one view and one region remained. With a separate Chain holding each history, all 450 views survived settlement. After dropping the holders and root, all tracked views and regions became collectible. The mutation publishes a view before a user asks for it. The public microtask handoff protects a produced managed value for its receiver. Unfinished regions, version captures, and independent length results have their own lifetimes. [Weak-reference probe](probes/view-lifetime.mjs) · Counts `results/lifetimes-450.jsonl`

## Changes with a broad payoff

| 450 operations, MB after issuance | Baseline | Shared continuation handlers | Shared lease methods | Both |
| --- | ---: | ---: | ---: | ---: |
| Push behind a pending splice | 10.34 | 8.74 | 9.60 | **8.00** |
| Reverse behind a pending splice | 5.15 | 4.48 | 4.85 | **4.18** |
| Slice with a pending bound, copies held | 9.78 | 8.58 | 9.19 | **7.99** |
| Path lookup through a pending child | 3.59 | 3.18 | 3.30 | **2.88** |
| Export of a record with a pending child | 5.07 | 4.25 | 4.92 | **4.10** |
| Assignment of a pending value | 3.02 | 2.61 | 2.87 | **2.46** |
| Includes with a pending comparison and no match | 6.42 | 5.60 | 5.68 | **4.86** |

1. **Share the guarded continuation functions.** Keep each subscription's success callback, failure callback, owner and execution guard in a small state record. Fulfillment and rejection enter through the same module-level functions for all subscriptions. Custom thenables still subscribe in issuance order, synchronous delivery still runs synchronously, and a closed owner or failed execution still stops local work. The fixture and counter edits in the patch update the hooks that instrument this code. [Continuation patch](patches/shared-continuations.patch)
2. **Give lease ledgers shared methods.** The baseline creates a getter and operations per ledger instance. The prototype shares the getter and keeps only the two operations that callers pass around unbound on the instance. An empty ledger still has no values collection, and release still clears the operation context. At 225 pending pushes, 1,125 ledgers were involved. [Lease patch](patches/shared-lease-methods.patch)
3. **Deprioritize lazy allocation of the input-preparation Error set.** A separate prototype also delayed allocating the wait list until the first wait, preserving `Promise.all` scheduling. Compared with the two shared changes, this left 450 pushes at 8.00 MB and exports at about 4.10 MB. The clearest small difference was `with`, about 0.06 MB. Preparation trial `preparation/src/internal-step.js` · Measurements `results/preparation.jsonl`

At 225 pending pushes, V8 heap snapshots counted 27,000 additional closures and 24,075 captured lexical environments in the baseline. With the shared changes, the probe counted 17,775 closures and 10,575 environments. Both had 4,500 additional native Promise objects. The histogram version also includes the first prefix experiment, which the push workload never enters. These are object counts relative to matching zero-push processes. The histogram groups report shallow bytes. Baseline histogram `results/heap-baseline-push-225-Unordered-reverse.json` · Prototype histogram `results/heap-combined-push-225-Unordered-reverse.json`

## Where array history gets expensive

**Prepending to an open array.** Each `unshift`, front-inserting `splice`, and front-inserting `toSpliced` took the whole guaranteed prefix and transferred every pending slot into another backing. By operation 450 the cumulative count was **101,475**, exactly 1 + 2 + … + 450. Prepending via `concat` transferred **101,025** slots. The benchmark checks the eventual array against JavaScript after counting. The same counter was zero during issuance of 450 ordinary tail pushes. [Work counter](probes/work.mjs) · Baseline counts by phase `results/work.jsonl`

| 450 front operations | Baseline issuance | Both general changes | Shared-prefix and terminal-layout experiment |
| --- | ---: | ---: | ---: |
| `unshift(value)` | 37.29 MB | 34.80 MB | 18.45 MB |
| `splice(0,0,value)` | 38.27 MB | 36.67 MB | 17.54 MB |
| `toSpliced(0,0,value)` | 37.17 MB | 35.57 MB | 24.43 MB |
| `[value].concat(previous)` | 41.21 MB | 39.48 MB | 23.09 MB |

The fast initial experiment simply left the prefix in the existing layout. Its 450 unshifts took 10.40 MB in isolation. A previously admitted managed child at index 1 then lacked its required parent relationship until someone read the index. It differed from the baseline in 48 of 72 targeted timing and holder cases despite passing the ordinary suite with the updated instrumentation. This trial is unsuitable for the runtime. [Parent-link probe](probes/semantic-controls.mjs) · Results `results/controls.jsonl`

Reusing the fixed-layout child notifications restored those parent links. Sharing only the prefix still moved **101,475** visits to stored slots into settlement for front `splice` and `toSpliced`. Extending the same idea to terminal layouts and to the part beyond a borrowed prefix eliminated these repeated physical slot visits in the numeric workloads. The larger experiment matched the baseline in all 72 parent-link cases and all 20 two-sibling cases, including known length and a readable child while another input remained unresolved. Prefix-only counts `results/work.jsonl` · Extended counts `results/work-range.jsonl` · Sibling checks `results/independent-sibling.jsonl`

**Last-use release disqualifies that implementation.** With one element still pending, dropping the final holder let the baseline collect a previously ready managed child after `push`, `unshift` and `toSpliced`. The broader sharing experiment kept the child until the unrelated payload settled. Four existing `flat` tests also observed a read lease on the original array after presence and independent positions had become readable. The baseline already showed similar retention in the prepend-via-`concat` control. A viable implementation needs child delivery subscriptions that detach at the last active backing or capture. Joining all successful children in a shared aggregate couples their lifetimes to the slowest input. [Release probe](probes/last-access.mjs) · Results `results/last-access.jsonl` · Existing flat witnesses `results/range-retry.log`

## Explicitly held snapshots

450 separate Chains holding the output of each successive push add only about 1 MB during baseline issuance compared with keeping the latest array. On settlement they reach **95.1 MB**, before the harness exports the 450 arrays. When only the latest array is held, settlement visits 450 stored payload slots. With all views held, it visits **101,475**. In the held case, the baseline measured 9.16 MB at 128 snapshots, 32.21 MB at 256 and 95.08 MB at 450. Eventually exporting every view really does produce all those array elements. Validating the exports takes place after the heap readings. Growth measurements `results/growth.jsonl` · Work counts `results/work.jsonl`

A narrower prototype reads an already-published, present, healthy primitive from its exact captured property version and represents it in the existing immutable layout. Unresolved payloads, managed objects, failures and structural transitions continue through normal publication. Fully converted subtrees share the conversion. A temporary map also visits each shared subtree once per conversion pass while some leaves are unresolved. Without that map the existing flattening fixture exceeded one million visits. The corrected implementation completed all 62 cases with 964 visits and registers no new subscriptions. The source version's `promiseBacked` flag records provenance and can persist after it contains a primitive. The readiness checks use the actual published state. [Prototype patch](patches/settled-scalar-layout.patch)

| 450 held snapshots with two separate delivery waves | Both general changes | Share published primitives | Broader sharing with the release defect |
| --- | ---: | ---: | ---: |
| All payloads arrive, then the width becomes known | 95.06 MB | **3.99 MB** | 4.01 MB |
| Width becomes known, then all payloads arrive | 95.04 MB | **94.96 MB** | 4.03 MB |

These are settled heap readings with all 450 views still held. Under interleaved delivery in the main benchmark the narrower prototype landed at **27.15 MB**. With payloads first, it performed zero stored-slot visits at settlement and 13,180 visits to the shared scalar-layout tree. It matched the baseline in the 12 last-access cases, 72 managed-child and rejection cases, and 20 independent-sibling cases. Benefits for the width-first case would require completing the shared scalar representation on payload delivery, with observers that detach when a holder disappears. Delivery waves `results/settlement-waves.jsonl` · Timing-sensitive work `results/work-published-waves.jsonl` · Release controls `results/last-access-published.jsonl`

**Arrays of managed objects have a different cost.** At 128 pushes, the latest view had 128 logical parent/key relationships. Holding all 128 views exposed 8,256 relationships before any export. This held both for one repeated child and for 128 distinct children. The settled baseline used 9.38 MB and 10.51 MB respectively with all histories held. The primitive-only change kept those edges and used 9.40 MB and 10.53 MB. Structural sharing can compress the representation of those relationships while keeping every logical occurrence enumerable. Managed histories and parent counts `results/managed-histories.jsonl`

## Other opportunities in priority order

| Opportunity | Evidence and scope | What an implementation must preserve |
| --- | --- | --- |
| Share one unresolved width across adjacent endpoint edits | The ready-payload/open-width push case alone costs 7.42 MB. With the shared runtime patches, 450 tail pushes still retain 450 pending length results and 450 regions in the no-holder workload while the initial width is unresolved. Represent compatible increments as a base width plus a per-call offset. Construct backing-specific publication state only while an owner, point read, or active index needs it. | Historical length results, early lower and upper bounds, overflow at the exact operation, ordered mutation identity, earlier point reads, and re-entry into an explicitly held view. Keep scalar-only waiters free of source containers once they have a width capture. |
| Share unresolved fixed prefixes and scalar deliveries across active backings | The prefix experiment removed repeated issuance work in four methods. Held histories expose the same issue independently at settlement. The baseline's prepend-via-`concat` also retains a managed child after the final holder releases it. | Deliver managed children at every live logical key immediately, including keys nobody has read yet. Maintain overlays, index counts, holes and rejection source. Drop a delivered child as soon as the last active owner or capture permits it, even when a sibling never arrives. |
| Shorten preparation retained by compound operations | At 450 iterations, `push` followed by `shift` with the removed scalars held used 22.61 MB at issue. `push` followed by `copyWithin(0,1,2)` used 22.04 MB. Repeated pending `fill`, `copyWithin`, and `flat` on small receivers used 13.45, 13.75, and 13.22 MB. These growth samples warrant individual profiles. | Preserve each removed result, read-before-write ordering, sparse and dense semantics, poison collection, and managed-call receiver scope. Keep done source, destination and argument fields out of callbacks that wait only for shape or scalar return. |
| Reduce registrations for repeated reads of the same captured version | 450 independent path lookups used 3.59 MB. At 225 lookups there were 1,800 additional Promise objects. Exports, `getErrors`, cursors and pure observations also fan out from a pending placement. Profile duplicate internal registrations on the exact version. | Each operation has its own outward fatal handling and last-use boundary. Preserve FIFO for synchronous and deferred delivery, release short-circuited queries, and build a distinct exported copy for each caller. |
| Apply batching at the caller where one operation expresses the program | When a producer naturally has a batch of 450 inputs, one `push(...items)` used 2.96 MB on the original runtime compared with 10.30 MB for 450 independent calls. | One return length, one source context and the specified single mutation must match what the caller needs. |

The broad screen also covered import, method results, managed and external calls, entry, iterator closure, early Error detection and full Error collection, repair, deletion, sparse arrays, cycles and aliases. The harness asserts ordering of external writes, copy independence and final values. Short-circuit hits on an already known element completed with almost no Promise allocation during issuance. Repeated successful exports genuinely require distinct output graphs. The public handoff already allows unused intermediate views to be collected while their scalar results are pending. [53 workload definitions](probes/lifecycle.mjs) · All heap medians `results/heap-medians.csv`

## Measurement and reproduction

The original review's 112 MB number is its saved comparison. The baseline here is a frozen copy of the in-progress working tree that reproduced the roughly 10 MB result. The study ran in a sibling directory so the active review could continue independently. The snapshot includes uncommitted work at base commit `6cb27fcc1c83349536e631d88ddce46e93c4ab21`. A second read-only snapshot taken later differed in ten of the 56 runtime files. It still measured **10.31 MB** for current-only push, **37.21 MB** for unshift, and **95.04 MB** settled with every push view held. Starting digest `results/baseline-manifest.json` · Later digest `results/later-manifest.json` · Later measurements `results/later-checkout.jsonl`

- Node 24.14.1 x64 on Windows, one new V8 process per sample. MB means 1,000,000 bytes of extra JavaScript heap after forced GC relative to the same process after setup. JIT code, benchmark inputs and cold runtime state contribute to the readings. GC and WeakRef instrumentation ran in separate processes from the main heap measurements. The release reading has a cold-process floor and the lifetime probes test specific objects directly.
- The main harness samples right after issuance, after an event-loop turn with all inputs still pending, after partial delivery, after settlement with holders still live, and after dropping roots and holders. It verifies output and effects after the settled reading. The large comparison uses three runs per cell. The growth screen uses one run per size, and the delivery-wave experiment uses one process per configuration. The reported comparisons use heap and deterministic work counts.
- Delivery controls include ready data, synchronous ordered thenables, deferred FIFO thenables, and native Promises resolved in both directions. The broad reproduction exercises all three Chain modes. All source changes and patches are isolated prototypes. The source-instrumentation updates in the first two patches preserve what the corresponding fault and counter fixtures test.

The combined continuation, lease and corrected primitive-layout prototype passed **all 6,904 repository tests** in one run and all **53 workload scenarios**. Its targeted parent, independent-sibling and last-access probes matched the baseline. The broader range experiment differed in seven of the twelve last-access cases. The initial continuation-and-lease run had three clock-time timeouts during concurrent benchmarks. All three witnesses passed on rerun. Final suite `results/primitive-suite.log` ? 53 workload outcomes `results/families-primitive.jsonl` ? Targeted comparisons `results/checks.json`

Run these commands from the study directory with the repository's installed development dependencies available to the suite.

```powershell
node --expose-gc probes/lifecycle.mjs baseline push 450 Unordered reverse
node --expose-gc probes/lifecycle.mjs runtime lookup 450 Unordered reverse
node --expose-gc probes/view-lifetime.mjs baseline push-lengths 450
node --expose-gc probes/settlement-waves.mjs primitive payloads-first views 450
node --expose-gc probes/last-access.mjs range unshift view
node --expose-gc probes/work.mjs primitive push-views 450 Unordered reverse
python probes/summarize.py
python probes/verify.py
```

The summary script verifies the frozen source hashes, rebuilds the CSV from the raw samples, and verifies that applying each patch reproduces its intended changed files. All three patch contexts also matched the later read-only snapshot. The two common patches can be reviewed independently. Cross-checks `results/checks.json` The published-scalar change is an experiment with delivery-order-dependent coverage. The broader prefix prototypes remain in their isolated directories as reproducible comparisons.
