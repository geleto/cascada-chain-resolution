# Checks before replacing Array storage

Source lines here are in `src/` at `12d6ef4`. The same numbers apply at `4699554`. The latter spells Sequential as Stream, Unordered as Scatter and `array-flat-stream.js` as `array-flat-evaluator.js`. The old Unordered name has no connection to a resolution-order view. [The recorded reference runs](evidence/reference.jsonl) used the old public API directly. Run `node test/array-cases/run.mjs --frozen rank-2 Scatter direct` for the corresponding freeze format. [Inventory](INVENTORY.md) covers the surrounding calls.

## E5 — placement status

**Yes for an installed positional flag, even while its causes are pending.** Reuse the captured version’s `ownFailure`. Preserve the occupant under it and keep pending placement selection separate. This establishes what the incumbent stores. The adoption tests in [§5.14](../../docs/array-rewrite-plan-claude.md#514-experiments) still apply.

| Boundary | Evidence and distinguishing observation |
| --- | --- |
| Install | `path-operation.js:359–382` preserves an earlier blocking status, otherwise retains the baseline and attaches the new status. A known failure may have a pending diagnostic. `property-versions.js:37–56,68–94` carries the status separately from payload, source version, presence and role. Rejecting the payload alone does not set this bit. |
| Read | `property-versions.js:96–129` separates the value, effective presence, obstruction and an undecided transition. `blockedPlacement` can expose `structuralError` while selection is pending. A proof that every outcome obstructs need not specify the final placement or its cause. It cannot replace `ownFailure`. |
| Cover a hole or marker | `array-layout.js:425–439` can start from an absent placement. Effective presence makes its failure visible. Its underlying `present` remains false and it acquires no child. Preserve combined causes and the distinction between a decided role and a selection. `property-versions.js:553–579` transfers status with its version. |
| Repair and replace | `mutations.js:62–106,161–205` clears the status on repair, retains the underlying occupant and role, and distinguishes replacement. `flagged-hole-{ready,held}-{true,false}`, `role-*` and `failed-cover-*` contrast old holders with new reads. The indexed loss remains an Error after clearing a covering status. |

In `probe29-path` the historical failed write below index 3 of `[1]` grows length to 4. Exact repair keeps length 4 and leaves index 3 absent. That growth is **superseded by D30**. In `probe29-pending` the hole already lies inside length 2. All three modes see failure before the exact list, allow immediate repair, preserve absence and keep the old diagnostic. Phase 2 must also check flattening, dense reversal and overlay over a positioned missing contribution with an old capture. Shallow structural repair must not walk payloads to discard indexed Errors.

In `one-flag-sparse-bounded-*` and `one-flag-dense-bounded-*`, a one-slot trailing slice contains a flagged hole. In-place reversal keeps it absent and `flat(0)` drops it. Densification turns it into a present flagged position. At issuance Stream and Scatter give false and true respectively for the two programs. Complete waits and, if the prefix rejects with F, reports failure even in the sparse run. Replacing the bounded slice with a host Promise initially delays all three. Under the rewrite, both outcomes of the prefix still leave the same trailing slot. Keep these separate from whole-source collection.

## E6 — contract and cost for §10.5 item 4

**Keep the early answers.** `array-occurrences.js` is the only module importing `array-insertion-ranks.js`. “Only bounded searches and cursor admission” is too narrow as an inventory of the work that must be replaced. The implementation also supplies numeric positions, endpoints, relative offsets, sharing after close and safe skip extents. Some can be derived without the full index. Nothing here settles the Phase 2 implementation choice.

| Use | Producer → reader at the reference | Answer that must survive replacement |
| --- | --- | --- |
| Recognize a run | `array-insertion-ranks.js:198–230` → `array-occurrences.js:17–36,290–305` | Reuse one run over a shared predecessor, retaining the distinction between a base with unresolved discovery and its unused padding. Fall back outside the supported geometry. A guaranteed member can be discovered before its exact rank. |
| One logical credit | `array-insertion-ranks.js:93–122` → `array-occurrences.js:59–69` | Find the group and local offset at the one selected rank or watch the cut still deciding it. A group that may lie outside the grant cannot consume that credit. |
| Wider or advancing credit | `array-insertion-ranks.js:235–314` → `array-occurrences.js:38–53,73–85,115–129` → `iterate.js:218,241–249` | Propagate both ends backwards through the cuts. Lower and upper edges exclude different alternatives. Keep an inner base until its remaining candidates are exhausted. Wake on changed cuts, stop at an unchanged threshold and detach on close. |
| Position | `array-insertion-ranks.js:12–28,45–92,136–166` → `array-occurrences.js:87–90,99,106,517–525` → `iterate.js:180–218,248,272–273` | Undo insertions newest first. A singleton projection can answer before every cut settles. Share unresolved positions and shifts without retaining the reader. The step itself requests an index even with no metadata request. `insertionPosition` at `array-occurrences.js:599–614` is a distinct path. |
| Endpoints and rear | `array-insertion-ranks.js:167–170,181–195` → `array-occurrences.js:91–93,109–111,526–541` → `iterate.js:193–210` | A group must reach the endpoint and avoid every later displacement. Combine this with inner and outside presence. `last=false` can precede a rank. A reverse offset can survive close without the original layout. |
| Incumbent marker credit | `array-insertion-ranks.js:123–135` → `array-occurrences.js:101–105` → `iterate.js:302–315` | Only a contiguous run within the grant may be skipped together. An intervening insertion splits the run. Retire bulk skip after porting its credit and lifecycle checks to D33 items. |
| Bounded `includes` | `array-insertion-ranks.js:171–179,235–314` → `array-occurrences.js:56–58,89–90,107–108,523–525,548–596` → `array-search.js:63,142–151,204–212,286–297,361–375,510` | Compare a candidate against a moving relative start before exact rank. The search owns the shared threshold. A candidate can finish after discovery closes. Preserve positive and negative answers and release independently. |
| Controls | `array-search.js:63,143–151` and `array-methods.js:351–368,938–953` | Unrestricted `includes` can bypass ranks. `indexOf` and `lastIndexOf` follow order. Unrestricted group discovery for preparation needs membership only. Neither ordinary unbounded membership nor comparing a sortable group justifies maintaining an index by itself. |

`rank-1` and `rank-2` insert X into A,B at held K. At the freeze, Scatter returns `includes("B",1)` and `includes("A")` true immediately. `indexOf("A")` waits. After draining, grant [0,1) still waits, [0,2) binds A, `last` is false and the rank is pending. A can release K. B could be at rank 2. The successor must also consider failed K and the conditional X. A cursor grant bounds **logical positions**. It does not store any uncertainty left by a failed edit.

The reference file is 316 lines including projection, subscriptions and kernel adapters. Only the free-slot arithmetic is a candidate for unchanged extraction. Price the captured groups, reverse projections, cached shifts, per-bound watches and individual pending requests separately from the delivered positions. A threshold visits cuts on installation and propagates until unchanged, potentially across a full run. A linear scan per advancing credit would lose the stacked-insertion bound. Use `search-ranks-*`, `metadata-close`, `skip-*`, `moving-*` and `test/array-structural-work.test.js:827`. Phase 2 tries intervals first. Check both initial grants, repeated grants, a jump past a report, coalescence and a slow reader. With T appended, one inserted item gives T logical rank 3 either way but source index 3 or 2. Two inserted items give rank 4 on success or 3 on rejection. A grant ending at 4 therefore admits T immediately only in the first case. Keep both index requests through close. `fixed-1` and `fixed-2` record the old widths separately.

### Removal-aware upper bound stays

The extra arithmetic is local. `array-width.js:173–192` adds `removed` and `base` to the block state. At composition it clamps `left.high - right.removed` between `right.base` and `right.high`, sums removals with saturation and applies the same clamp to `left.base - right.removed`. Minimum uses `low` and `loss` independently. The maximum fold at 253–260 carries the three upper terms across the existing shared blocks. Lines 270–286 and 391–397 recognize a settled affine deletion, and 441–445 expose the result. Lines 193–214 and 242–252 retain only used reverse links, seal fixed children and merge equal runs. The extra cost is two scalars per block and constant work per combine or visited block, with no extra per-slot subscriptions. This is an indexed bound, also used for absence and capacity. Dropping rank indexing would save none of it.

On `[A,B,C,D].splice!(1,P)` the pending count leaves width 1–4. `shift!` or `pop!` then leaves at most 3. An additive bound of 4 would delay `a[3]`. `probe40-shift!` and `probe40-pop!` return absent immediately in Stream and Scatter, as does `probe40-none` at 4. The preceding coordinate can still differ. Complete waits. The old public runs give the same answers under their earlier spellings, then absence in all modes at P=1. See `array-sequence.js:143,524` and `array-splice.js` for consumers. The ordinary case needs no overflow exception.

## Index carriers and physical copying

All names below are in `array-remap.js` unless qualified. These are actual call sites, including local ones. Retain capture semantics while changing transport to spans.

| Carrier | All uses and last obligation |
| --- | --- |
| `createRemap` 116–119 | `array-layout-methods.js:52,88` captures a small removed endpoint or the previous range of a fixed-width replacement. `array-interval.js:1251` reads the predecessor before overlapping writes. `array-methods.js:465` captures expanded concat parts and requests sparse indexing for Complete. `sliceOutput` 255,265 copies on compaction or failed sharing. `mutate-property.js:158` handles truncation without a shareable view. Migrate the length-write fallback too. |
| `visitRemapRange` 123–141 | Only `array-methods.js:620,623`, for a captured part and its earlier input. `captureRange` 100–113 stores effective placements at a relative origin, counting sparse entries when requested. The first query wider than the stored count constructs keys once and binary-seeks. Narrow queries can scan directly. Stop on query closure. No carrier can be deleted while either path still consumes these proofs. |
| `createRangeOutput` 26–44 | `array-layout-methods.js:89` and `array-interval.js:1264`. Preserve a controlled range baseline before exclusive writes including clearing holes. Otherwise use a full result, patch on shared backing or assemble a protected copy. Undecided length takes a patched view. |
| Retained dependencies | `captureRangeBaseline` at 31 and `mutate-property.js:279`. `arrayInput` at `array-interval.js:1166`, `array-layout-methods.js:188`, `array-methods.js:419` and `array-splice.js:116`. `appendView` at `array-layout-methods.js:58` and `array-methods.js:684`. `createArrayFromRemap` at 40,43,243,265, `array-layout-methods.js:52,88`, `array-layout.js:793,800`, `array-region.js:296` and `mutate-property.js:158`. Keep pending producers and status through both dense and sparse publication. |

**Correction to §5.15**. The copier takes an already normalized `at, cut, inserted`. It computes `after`, shift and destinations, without deciding the splice cut. Its two callers are `array-layout-methods.js:70,211`. `copyPhysicalArray` 152–165 publishes private buffers after capture and retains the removed output. The dispatch actually lives in `capturePhysicalArray` 167–223.

- Lines 169–175 densify `toReversed`, `toSpliced` and `with`, reverse both reverse forms, and capture a sparse removed buffer only for mutating `splice`. Decline an oversized result or an observation discarding the full input. Pass the ignored range to `denseStorage` except when the removed output consumes it. A mutating reverse requires a moved slot.
- Lines 177–197 list the source once in order when returning the cut or when there is no cut. Otherwise capture the kept prefix and suffix, skipping discarded descriptors. Pre-fill dense buffers with present undefined. Release temporary source and storage bindings even on a throw.
- Lines 199–223 reflect, shift or route to the removed buffer. Prefer owner versions, backing producers and regional slots to a raw descriptor. Keep versions, status, role and unresolved presence as overrides for publication.
- `sliceOutput` 242–276 itself has **no method switch**. `array-layout-methods.js:41–59` selects it for endpoint survivors, the complementary removed slice or an empty batch. `array-interval.js:1237` selects an interval, `array-flat-stream.js:524` reuses an unchanged range and `mutate-property.js:142` shrinks length. Return an empty fresh result for an empty cut. Beyond 64 overrides compact only outside a region and with a different backing or at least a quarter as many overrides as stored indexes. Otherwise borrow a contained prefix, share and clip a shortened region, or copy. Translate overlays once by `-start`. Use `share-*`, `copy-*`, `reflect-*`, `bounds-*`, `e8-*` and the existing backing-producer and view tests.

### Physical capture measurement

[51 runs](evidence/physical.json) use a fresh 128-element dense source in each mode. The [harness](probes.mjs) resets descriptor counts and key scans after import and a retained capture. `issued` is the synchronous return. `settled` follows delivery and a drain, before any export or identity query. Each vector records 128 individual descriptor counts. In these runs no indexed descriptor is read twice in the measured interval. Later checks compare the result and owner against native execution, compare identity through the public API, write again and export the earlier version.

| Operation | Ready or synchronous control | Held coordinate in Complete | Held coordinate in Stream and Scatter |
| --- | ---: | ---: | ---: |
| `splice!(32,64,"x")` | 128 | 0 → 128 | 128 → 128 |
| `toSpliced(32,64,"x")` | 64 | 0 → 64 | 128 → 128 |
| `copyWithin!(1,0,127)` | 128 | 0 → 128 | 128 → 128 |
| `toReversed()` | 128 | — | — |
| `with(40,33)` | 127 | 0 → 127 | 0 → 127 |

For splice forms the held coordinate is either start or count. Holding only the inserted item keeps the ready counts. The known copying cut omits descriptors 32 through 95 and uses no key scan. A mutating splice owes the removed output too. `with` omits 40. The other full-range captures and `with` each use one key scan. This measures source inspection on this path. Use the private checks for allocation, overlap and work inside the engine.

## Coordinates

See [the finite comparison](COORDINATES.md) for the complete case ranges, timing observations and limits of the approximation.
