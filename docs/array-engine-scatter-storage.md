# Scatter storage derivations and checks

**Technical appendix to the [Array engine architecture](array-engine-architecture.md#scatter-storage-and-projection).** Use the [chosen representation and bounds](array-engine-architecture.md#candidate-storage-for-scatter) and [private interface](array-engine-architecture.md#scatter-range-container). The examples here distinguish alternatives and constrain changes. The [Scatter contract](array-scatter.md) defines the required answers independently of storage.

## Questions to resolve before choosing storage

The [selection example](#what-contiguous-counts-cannot-recover) shows why even a fixed terminal needs spatial evidence. The [work checks](array-engine-architecture.md#work-checks), [patterned and overlapping supports](array-engine-architecture.md#patterned-starts) and [pending cuts](array-engine-architecture.md#pending-cuts-and-release) record the pilot choices. Repeat these comparisons with the complete providers, changing demands and live release in Phase 5.

| Case | What a candidate must explain | Comparison to preserve |
| --- | --- | --- |
| [Causes away from the first gap](array-scatter.md#local-causes-away-from-the-first-gap) | A failure Fᵢ at gap N belongs to the terminal even if the earliest gap is 0. Clipping gap N must release Fᵢ. | Can a range summary skip clean subtrees and fold the local evidence once? Count and earliest position need no diagnostic walk. |
| [Independent histories](array-scatter.md#sharing-through-edits-and-captures) | A failed growth adds a singleton. A whole-range failure after a join reaches several histories, including previously empty gaps. Offsets in different histories are incomparable. | Compare sharing a common addition with updating separate runs. Check splits, a shared gap and repair with one free slot or none. Charge retained layers and release. |
| [Patterned supports](array-scatter.md#patterned-starts-through-flat-and-repair) | Small shared inputs can produce many distinct patterns. | Keep compressed rope spans. Measure construction, one credit then close, repair and publication separately. |
| [Overlapping supports](array-scatter.md#overlapping-starts) | Two subtrees can contribute at the same gap or on either side of a clean gap. | Check the union of selected causes, first loss and exact refusal independently. No observation needs the cardinality of the union of occupied positions. |
| [Pending cuts after indexed collapse](array-rewrite-plan-claude.md#57-work-l2-indexes-and-collapse) | One repeated value run can hide 1,000 conditional shifts of a gap. The answer must survive release of the old indexed layout. | Can a shared scalar dependency in incremental evaluation retain just the cut, amount, tie rule and any unresolved guard? Check forks, one reader versus many, and release on resolution or exclusion. |

The scale cases establish no timing concession. If the design misses its bounds, follow the [stop rule](array-rewrite-plan-claude.md#9-risks-and-stop-rules) and record the consequences for callers and repair. Keep one production representation.

## Candidate storage for Scatter

Keep the [combined representation](array-engine-architecture.md#candidate-storage-for-scatter). The following table describes logical runs. One cause can belong to several runs. A gap-only failure adds a cause just where the affected gap is occupied. It creates no new structural interruption.

After the [interior insertion](array-scatter.md#an-insertion-creates-a-clean-interior) and the later failure F, only three runs are needed.

| Closed gaps | Contributions |
| --- | --- |
| 0 through 0 | E and F |
| 1 through 1 | F |
| 2 through 3 | E and F |

The outer runs can share evidence. A full query owes E and F once each. A query for gap 1 owes only F. A query for gap 2 owes both. The terminal has position 0 on the full version, irrespective of how many runs survive.

**Splitting a range.** Internally `split(set,h)` partitions gaps below h from gaps at or above h. A range crossing h becomes two with the same reference. Use h = i for insertion before a tie and h = i + 1 for insertion after it, then shift the right part by k. Restriction to `[a,b]` takes the middle between splits at a and b + 1. For the successor of a successful splice cut out the same middle of **gaps** as for selection, then contract the surviving part of `[i,j]` to i. A zero-cell splice can still cut out a singleton. A scalar removal contracts `[i,j]` without a cutout. A static length assignment keeps the left part of a split at m. For failed-count compression insert first at the original tie. Compress the displaced run, keeping its two edges and projecting the strict interior to both. Rejoin fragments without counting an expansion. Use exact derived coordinates even at n + 1. Translation, reflection, coalescing and the index stay private. No requirement to allocate both halves for a read.

## Grouping contributions safely

A gap carries a set of uses with attributed causes. Once two uses share a gap on a decided version, a later spatial edit sends both through the same relation. A cut keeps or drops them together. Contraction unions the uses at the new gap. Reflection, repeated expansion, a sorting write and a map with several images transport each use to every applicable image. The union over surviving gaps supplies the full unplaced obligation. The least surviving gap supplies the position. Repair consumes all unplaced uses together or leaves all of them in place.

This gives a smaller representation for [gap-only failures](array-scatter.md#when-only-a-gap-can-change). If gap g is occupied, add the new cause to the point g once. Any image carrying it also carries an original witness. A later addition elsewhere cannot acquire it, and deleting the last such image discharges it. No operation on this version selects an owner within a gap. There is no need to store per-owner intervals for this use. A gap-only failure on an empty gap adds nothing. Test both sides of contraction, including when a later addition covers the same place.

Keep separate the uses that can still have different answers, attribution, roles, remaining obligations or lifetimes. One leaf on an indexed marker, on a receiver rejection and in a gap has three independent uses. Do not equate alternative outcomes, lose optional membership or deduplicate by JavaScript Error identity. The kernel performs diagnostic reduction on the selected references. Earlier captures and independent readers keep their own versions.

Two coincident full supports on a decided version can share a ledger entry. A sorting write or contraction to zero also permits coalescing. A common Error at distinct gaps can share a reference while preserving both spatial images. Group when equality is already cheap to establish. No equality scan, global registry or per-origin report index is required. The independent model can still keep each occurrence distinct.

## What contiguous counts cannot recover

Take three cells A,B,C. Put E at gaps 0 and 3, then compare with the same version carrying another E at 1. Both whole traversals give A,B,C,E, position 0 and count 4. Both prefix terminals, Complete refusals and repairs agree. Yet `slice(1,2)` takes B and gap 1. Only the second selection owes E. A matching earliest gap, latest gap and whole diagnostic leave that question open.

On the other hand, two arrangements that give the same attributed evidence at **every gap**, with the same indexed data, uses, pending dependencies and rejections, agree through subsequent spatial edits. For example, on X,Y compare E with supports {0,1} and {1,2} to E with supports {0,1,2} and {1}. Both give X,Y,E. After `splice!(1,1)` both batches give Y,E and both receivers give X,E. The two remaining images need no test for common ancestry. The proof follows by taking the union over each inverse image and applying the [same selection](#grouping-contributions-safely) to the next version.

## Sharing across versions

Use the [shared cut](array-rewrite-plan-claude.md#shared-edit-description) to split only affected runs. Reuse untouched ranges across versions. Translate or reverse subtrees by their offsets and orientation. Coalesce only when evidence and future obligations agree. A later whole-range failure covers previously empty gaps too. Represent the common addition once. Expanding each occurrence on every edit would recreate the history cost inside the index.

Within [one history](array-engine-architecture.md#within-one-history) a gap’s birth selects a suffix of the additions. A minimum over a spatial range gives the union of those suffixes. Discard the unused part of the ledger when clipping. Keep independent singleton uses on their point rope. Whole-report credit never changes a support. A new selection applies its own cuts.

## Combining independent histories

1. **Consecutive parts.** Translate by the indexed width of preceding parts. At a shared seam include evidence from both sides. A zero-cell part can share both seams. Coalesce singleton evidence immediately where possible.
2. **A common new failure.** Write H once across its whole region. A common image preserves containment. Splitting H over two histories does not require duplicating its diagnostic. Independent later additions lie outside this argument.
3. **Overlapping parts.** Outer `flat` contributions and expanded children can coincide anywhere. Keep the independent offsets and supports. Fold selected references across them. Combine presence by disjunction and positions by minimum.

Use the [independent children proof](array-engine-architecture.md#independent-children). A linked stack of additions since a join fails on the [one-cell history](array-scatter.md#sharing-through-edits-and-captures) even if a single read looks cheap.

Start with `u.concat(["X"],v)`, with the two ends carrying E and F. Add an omitted insertion H over both. `splice!(0,1)` gives {E,H} to the batch and {F,H} to the empty receiver. A pop on the pre-cut version contracts both ends, leaving {E,F,H} at 0. Sharing H works only if either output can release its own selection. On the original version with room, repair appends compound(E,F,H) after X. At capacity all supports remain selectable.

### Looking up causes away from the start

For [the terminal-cause workload](array-scatter.md#local-causes-away-from-the-first-gap) each prepend moves earlier occurrences and all existing terminal uses together. At step i add Eᵢ over the whole Array, then attach Fᵢ at the occupied last gap. At N = 2 the full terminal owes E₁,E₂,F₁,F₂. Clipping gap 2 leaves E₁ and E₂. The original positions of the full-range additions cannot answer the local question.

Use one point for the F contributions at the end. At N steps there are N distinct F leaves or one shared F. Repeated attachment to a shared point must avoid enumerating the triangular number of occurrence–cause pairs. Count and position do not force the diagnostic. An earlier capture can still need the old point after a clip. Check [release](array-engine-architecture.md#work-checks) with both a retained capture and a dropped one.

## Counting overlapping starts

Take the [four-cell mask](array-scatter.md#patterned-starts-through-flat-and-repair) with occupied gaps {0,1,3}. Applying it twice leaves gap 2 empty. Applying {0,2,3} next instead occupies gap 2. Both versions have ordered count 5 and repaired length 5 with room. A selection of gap 2 distinguishes them before repair.

Double each input separately r times before combining. Both counts become `4 × 2^r + 1`. The terminal contribution depends on the presence and evidence of the selected inputs. Keep the layers shared even for independent overlaps. No count of distinct starts, aligned subdivision or table of restricted intersections is needed.

- **First loss or refusal.** A single witness can settle refusal to enter. The exact refusal still needs all selected structural causes. Use the earliest gap and first indexed loss for the prefix cut.
- **Credit.** Locate an indexed step on the original rope or admit the one terminal at the indexed width. Its source position uses the minimum occupied coordinate and can remain pending independently.
- **Repair and publication.** With room preserve the rope and append a single ordinary payload. Check clipping, reversal, overwrite and a second repair without replaying the first. Charge the physical publication of actual child keys separately.

Run the [overlapping-mask case](array-scatter.md#overlapping-starts) with repeated, paired and irregular masks. Check individual points, earliest witnesses and all selected leaves. See the [measured comparison](array-engine-architecture.md#patterned-starts).

## Inverse gap lookup

First apply the directional selection to obtain the requested integer gaps. A zero-cell selection can still supply one. Search the source runs through the projection before materializing output runs.

**Work one piece at a time.** Orient each piece so that old gap g has a contiguous image `[L(g), R(g)]` with both endpoints nondecreasing. A closed request `[a,b]` reaches this piece from the first g with `R(g) ≥ a` to the last g with `L(g) ≤ b`. Missing or crossed bounds give the empty set. Search these thresholds in existing summaries. A single source gap may participate in more than one piece.

**Restrict the domain first.** On a contiguous domain, the inverse of one contiguous request through one such piece is contiguous or empty. A successful splice successor has removed Q. Intersect the inverse contraction with `[0,n] ∖ Q` before reducing to evidence. This can produce **two** intervals even for one contiguous request. The [three-cell splice](array-scatter.md#look-up-source-gaps-from-a-requested-result) needs both surviving intervals. Pull the removed Array back through Q independently. A zero-count insertion leaves Q empty. Never fill in a discarded gap between surviving pieces.

A composition can yield more pieces. Split or project at the existing run boundaries and share decided results. Reduce one occurrence across all its surviving pieces once, carrying only matching local evidence. Do not sum widths of independent interval queries or turn a fragmented inverse into its enclosing interval. The same restriction applies to a forward split. No per-reader replay, history-sized list of composed breakpoints or fragment interface for consumers.

### One gap with two images

Start with `u = []` and issue `u.length = badE`, then `u.splice!(badF, 0, "X", "Y")`. The [zero-cell splice rule](array-scatter.md#splice-on-zero-indexed-cells) fixes the indexed insertion but loses which side of the occupied gap it took. The direct result fails with F. For the receiver, project the **same occurrence** through the two possible retained images.

| Insertion relative to the old gap | Source | Image | Include for request `[a,b]` when |
| --- | --- | --- | --- |
| After | 0 | `[0,0]` | `a ≤ 0 ≤ b` |
| Before | 0 | `[2,2]` | `a ≤ 2 ≤ b` |

Both images carry E and F. Keep their union `{0,2}`. The slice `u.slice(1,-1)` selects gap 1 alone, so neither piece matches and the empty result is healthy. Ordered gives X,Y,compound(E,F) with position 0. Shallow repair stores that compound after Y. Filling the interval `[0,2]` would contaminate the middle.

For k > 0 inserted cells and a zero count, test 0 and k independently. When both k and the count are zero, ignore the start. On a separate run with `u.splice!(badF, badG, "X", "Y")`, `u.slice(0,1)` owes E and F while `u.slice(-1)` also owes G. Select the matching pieces before combining [local causes](array-scatter.md#splice-on-zero-indexed-cells) by occurrence.

### Other inverse projections

- Reflect the query for reversal. For concatenation or expansion handle each contributing occurrence separately, translating to its coordinates. Outer `flat` gaps use prefix counts, including repeated counts at skipped holes. A sorting write maps every contributing gap to the full output range. Use identity for an unchanged order with no sorting write.
- For failed-count recovery with a known start, insert at the original cut, then compress the displaced run. Pull a query back through compression first and insertion second. Interior source gaps reach both consecutive marker edges. The tied source gap stays on the original side of the supplied block. This combined map still has contiguous images with monotone endpoints. It does not require constructing an intermediate Array or checking a transient insertion length for capacity. A static length inverse intersects the source with `g < m`.
- **Stop at the nearest repair.** On an outcome where repair stored the loss, there are no surviving gaps. The appended position is indexed data. At capacity use the identity projection. Keep both outcomes correlated with their width until decided.

Check the [two successive repairs and the failed deletion](array-scatter.md#look-up-source-gaps-from-a-requested-result) on intermediate captures. Keep the [composition bounds](array-rewrite-plan-claude.md#54-coordinates). Share remaining dependencies between readers. Do not retain an edit log to answer a later query or replay a chain per reader.
