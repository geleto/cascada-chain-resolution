# Scatter storage proposal

**Technical appendix to the [Array engine architecture](array-engine-architecture.md#scatter-storage-and-projection).** Disjoint gap runs are one candidate for the [private range container](array-engine-architecture.md#scatter-range-container). The interface, rank projection and release responsibilities live in the architecture. The [Scatter contract](array-scatter.md) defines the required answers independently of storage.

## Questions to resolve before choosing storage

Use [steps 1–8](array-engine-architecture-plan.md#how-well-develop-the-architecture) to identify what each operation must preserve and where this representation might exceed the work bounds. [Prompt 2](array-rewrite-plan-claude.md#prompt-2-engine-design-and-pilot-evaluator) measures the candidates. The following are open questions. The calculations below for one history do not settle them.

| Case | What a candidate must explain | Option to investigate |
| --- | --- | --- |
| [Causes away from the first gap](array-scatter.md#local-causes-away-from-the-first-gap) | The group starting at N − i owes Eᵢ and Fᵢ through Fₙ at gap N. Looking only at the first gap loses those F uses. Clipping gap N must release them. | Can a range summary skip clean subtrees and an interval lookup find just the causes owed by one group? Compare shared suffixes with coalescing adjacent uses of the same cause. Keep distinct roles and disjoint intervals. Count and rank lookup should need no diagnostic walk. |
| [Independent histories](array-scatter.md#sharing-through-edits-and-captures) | A failed growth adds a singleton. A whole-range failure after a join reaches several histories, including previously empty gaps. Offsets in different histories are incomparable. | Compare sharing a common addition across a region with updating separate runs. Check later splits, a tied first gap and partial repair. Charge retained layers and the work to release them. |
| [Patterned starts](array-scatter.md#patterned-starts-through-flat-and-repair) | Small shared inputs can produce many distinct patterns. Materializing every output run can exhaust the budget during construction, even for a single read. | Start with compressed rope spans. If they expand, compare locating one position by rank using shared summaries. Measure construction, one credit then close, repair and publication separately. |
| [Overlapping starts](array-scatter.md#overlapping-starts) | Two subtrees can contribute at the same gap. Summing their counts requires a disjointness proof. | Compare sharing equivalent subproblems with computing the exact union on demand. Price the proof and retained state separately from first loss, one binding or refusal. |
| [Pending cuts after indexed collapse](array-rewrite-plan-claude.md#57-work-l2-indexes-and-collapse) | One repeated value run can hide 1,000 conditional shifts of a gap. The answer must survive release of the old indexed layout. | Can a shared scalar dependency in incremental evaluation retain just the cut, amount, tie rule and any unresolved guard? Check forks, one reader versus many, and release on resolution or exclusion. |

Keep distinct first gaps under the current contract. The scale cases identify costs to measure. They establish no general lower bound and grant no timing concession. If the alternatives miss their bounds, follow the [Phase 2 stop rule](array-rewrite-plan-claude.md#9-risks-and-stop-rules) and record the effect of any proposed contract change on callers and repair. Keep one production representation.

## Candidate storage for Scatter

The candidate uses a **persistent ordered sequence of disjoint gap runs** in the [private container](array-engine-architecture.md#scatter-range-container). Each run describes consecutive gaps with the same group of structural occurrences and applicable evidence. Each occurrence can belong to several runs. Its logical ranges are the union of those gaps. Preserve each occurrence’s support and local evidence even when two occurrences report the same Error. Share storage under the grouping rule below. Use no container for a clean version. One run fits in one record. A gap-only failure can reference just the group at its tied gap. Keep its diagnostic as evidence for the affected uses. It creates no extra structural occurrence.

After the [interior insertion](array-scatter.md#an-insertion-creates-a-clean-interior) and the later failure F, only three runs are needed.

| Closed gaps | Contributions |
| --- | --- |
| 0 through 0 | E and F |
| 1 through 1 | F |
| 2 through 3 | E and F |

The outer runs can share one group. A full range query returns E on `[0,0]` and `[2,3]`, and F on **one** continuous `[0,3]` despite the changes in group. A query for gap 1 returns only F.

**Splitting a range.** Internally `split(set,h)` partitions gaps below h from gaps at or above h. A range crossing h becomes two with the same reference. Use h = i for insertion before a tie and h = i + 1 for insertion after it, then shift the right part by k. Restriction to `[a,b]` takes the middle between splits at a and b + 1. For the successor of a successful splice cut out the same middle of **gaps** as for selection, then contract the surviving part of `[i,j]` to i. A zero-cell splice can still cut out a singleton. A scalar removal contracts `[i,j]` without a cutout. A static length assignment keeps the left part of a split at m. For failed-count compression insert first at the original tie. Compress the displaced run, keeping its two edges and projecting the strict interior to both. Rejoin fragments without counting an expansion. Use exact derived coordinates even at n + 1. Translation, reflection, coalescing and the index stay private. No requirement to allocate both halves for a read.

## Grouping contributions safely

Two contributions proved to occupy **exactly the same set of gaps on this version** can be represented together. Every subsequent cut intersects both with the same interval. Every movement applies the same image to both sets. Thus they survive, split, contract or disappear together and always choose the same first gap. Keep [gap-local causes](array-scatter.md#when-only-a-gap-can-change) on the affected portion of their support even in a combined group. An expansion duplicates the combined contribution once per actual use. This argument applies independently on each decided branch. It cannot merge pending alternatives, versions or uses with separate remaining duties.

Keep D10 references by role. Combine identical uses only where their remaining obligations agree. A common Error leaf does not imply common support. Equal extreme gaps, overlapping supports or matching at a single run boundary do not suffice. In the three-run table E and F coexist twice but the middle still needs F alone.

Group when equality is already cheap to establish. A sorting write gives every contribution full support, contraction to zero cells gives all survivors one gap, and two zero-cell expansions can meet at a single seam. Absorb a repeated addition with identical support without retaining an append log. No equality scan, global registry or per-origin record is required. Older captures keep their own representation. The independent oracle can keep every occurrence distinct.

**One ordering suffices.** With disjoint runs, starts and ends have the same order. For `[a,b]`, find the last run starting at or before a, include it if its end reaches a, then visit subsequent runs starting through b. Skip absent gaps. Stop on a sufficient proof or fold covered subtrees. Separate sorted endpoints for overlapping fragments can count matches but cannot supply the selected occurrences from that count.

## Sharing across versions

Use the [shared cut](array-rewrite-plan-claude.md#shared-edit-description) to split only affected runs. Reuse untouched ranges across versions. Translate or reverse subtrees by their offsets and orientation. Coalesce adjacent runs only when the underlying occurrence groups and local evidence agree. A later full-range failure covers **every** current gap, including previously empty gaps. An insertion creates fresh gaps outside the old groups. Represent common additions once across a region. Expanding each group on every edit would recreate the history cost inside the index.

**One history.** For a sequence of h whole-range additions numbered 0 through h − 1, each gap inherits a suffix of the sequence. Store the first applicable offset. Offset h means no current contribution. Appending a new failure extends the sequence once. Fresh gaps take the new end offset. Within that sequence the smallest offset in a selected interval gives the union. Contraction takes the minimum over the **retained** gaps. Cutting an interior out of a splice successor removes its offsets before that minimum. Restrict local evidence by the same cut. Compression takes two minima, excluding the old right edge for the new left and the old left edge for the new right. A sorting write gives every gap the overall minimum and folds the surviving local uses by owner over that image. Clip spent prefixes so that a small capture cannot retain an excluded history. Combine adjacent additions that no surviving offset, evidence use or duty distinguishes on this version.

**First gaps in one history.** Start with minimum h and visit the offsets in order. A strict decrease from m to d reports exactly the additions in `[d,m)`. Earlier offsets already accounted for the suffix starting at m. Count these decreases, or fold equivalent run summaries. Reverse the walk for reversal. A structural selection starts a fresh walk on the surviving runs. Credit leaves the previous prefix in force. To materialize a prefix of reports, remove the corresponding suffix of additions in that history and cap its remaining offsets at the new end. Preserve older captures. Independent histories may start groups at the same gap, so combine their starts before counting reports.

**Local causes within a history.** Bind a cause to the affected occurrences at the time of failure and the affected gaps. A compact choice at one gap is the immutable interval `[lo,hi)` from its then-current offset through the then-current end h. Keep that interval with the affected images. A later addition cannot extend hi. A smaller offset after contraction cannot lower lo. For report `[d,m)` test `max(d,lo) < min(m,hi)` on surviving uses of that history, intersecting with any intervening restrictions first. Clip each interval to the surviving history on repair, discard empty uses and preserve earlier captures. Never fill a hole between distinct owner intervals. An equivalent reference to the selected group suffices. Group and release uses by role without expanding them into occurrence–gap pairs.

Check both ends of each local interval after [later additions, contraction and repair](array-scatter.md#sharing-through-edits-and-captures). A saved upper bound alone can charge an earlier cause to the wrong group when a contraction lowers the offset.

**Optional shortcut within one history.** For frequent prefix counts a subtree can cache its fresh count C of strict drops starting at h. For an incoming minimum m, skip the subtree if its minimum is at least m. Otherwise, if the left child’s minimum is below m, descend left with m and add `C(parent) − C(left)` for the right. The right receives the same minimum as in a fresh walk. Otherwise descend right with m. Count a qualifying leaf once. Respect orientation, cuts and the captured end of the history. Derive these summaries only where needed to meet the work bounds. Never compare offsets across independent histories.

**Independent histories.** Offsets are comparable only within one sequence. Keep independent groups at a join, including multiple expansions of one source. Use shared references with compact multiplicities. An outer `flat` contribution can span an expanded child without covering its interior gaps. Keep later common additions shared across both histories. An indexed overwrite can collapse all value spans while the gap runs remain distinct.

Use [containment after projection](array-scatter.md#sharing-through-edits-and-captures) to account for a later whole-range addition across older inputs. Independent histories can still introduce new starts. Measure summary composition, depth, query work and release on the mixed workload before freezing this representation.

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

Both images carry E and F. Keep their union `{0,2}`. The slice `u.slice(1,-1)` selects gap 1 alone, so neither piece matches and the empty result is healthy. An ordered traversal matches both pieces and reports once at 0. Shallow repair stores one combined Error before X. Treating the image as `[0,2]` would contaminate the middle. Treating the pieces as separate occurrences would add another report.

For k > 0 inserted cells and a zero count, test 0 and k independently. When both k and the count are zero, ignore the start. On a separate run with `u.splice!(badF, badG, "X", "Y")`, `u.slice(0,1)` owes E and F while `u.slice(-1)` also owes G. Select the matching pieces before combining [local causes](array-scatter.md#splice-on-zero-indexed-cells) by occurrence.

### Other inverse projections

- Reflect the query for reversal. For concatenation or expansion handle each contributing occurrence separately, translating to its coordinates. Outer `flat` gaps use prefix counts, including repeated counts at skipped holes. A sorting write maps every contributing gap to the full output range. Use identity for an unchanged order with no sorting write.
- For failed-count recovery with a known start, insert at the original cut, then compress the displaced run. Pull a query back through compression first and insertion second. Interior source gaps reach both consecutive marker edges. The tied source gap stays on the original side of the supplied block. This combined map still has contiguous images with monotone endpoints. It does not require constructing an intermediate Array or checking a transient insertion length for capacity. A static length inverse intersects the source with `g < m`.
- **Stop at the nearest projected repair.** For a deferred projection the following rule is internal to `project`. For `t > 0` exclude every occurrence whose first gap on the **full pre-repair version** was at or before `g_(t−1)`. For surviving occurrences pull `[a,b]` back to `[a−t,b−t]` intersected with `[0,n]`. For `t = 0` use identity. Filtering only source coordinates can revive a later fragment of a stored occurrence. Subtracting its diagnostic can erase another occurrence of the same Error. Filter before reducing to evidence. A query for indexed cells uses [rank lookup](array-engine-architecture.md#counts-and-rank-lookup) separately.

Check the [two successive repairs and the failed deletion](array-scatter.md#look-up-source-gaps-from-a-requested-result) on the intermediate captures. Use this calculation only within the [composition bounds](array-rewrite-plan-claude.md#54-coordinates). Share remaining dependencies between readers. Do not retain an edit log to answer a later query or replay a chain per reader.
