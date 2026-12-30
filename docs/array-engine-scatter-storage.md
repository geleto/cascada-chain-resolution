# Scatter storage derivations and checks

**Technical appendix to the [Array engine architecture](array-engine-architecture.md#scatter-storage-and-projection).** Use the [chosen representation and bounds](array-engine-architecture.md#candidate-storage-for-scatter) and [private interface](array-engine-architecture.md#scatter-range-container). The examples here distinguish alternatives and constrain changes. The [Scatter contract](array-scatter.md) defines the required answers independently of storage.

## Questions to resolve before choosing storage

The [contiguous selection example](#what-contiguous-counts-cannot-recover) rules out keeping only summaries. The [work checks](array-engine-architecture.md#work-checks), [patterned and overlapping starts](array-engine-architecture.md#patterned-starts) and [pending cuts](array-engine-architecture.md#pending-cuts-and-release) record the Phase 2 choices. Repeat these comparisons with the complete providers, changing demands and live release in Phase 5.

| Case | What a candidate must explain | Comparison to preserve |
| --- | --- | --- |
| [Causes away from the first gap](array-scatter.md#local-causes-away-from-the-first-gap) | The group starting at N − i owes Eᵢ and Fᵢ through Fₙ at gap N. Looking only at the first gap loses those F uses. Clipping gap N must release them. | Can a range summary skip clean subtrees and an interval lookup find just the causes owed by one group? Compare shared suffixes with coalescing adjacent uses of the same cause. Keep distinct roles and disjoint intervals. Count and rank lookup should need no diagnostic walk. |
| [Independent histories](array-scatter.md#sharing-through-edits-and-captures) | A failed growth adds a singleton. A whole-range failure after a join reaches several histories, including previously empty gaps. Offsets in different histories are incomparable. | Compare sharing a common addition across a region with updating separate runs. Check later splits, a tied first gap and partial repair. Charge retained layers and the work to release them. |
| [Patterned starts](array-scatter.md#patterned-starts-through-flat-and-repair) | Small shared inputs can produce many distinct patterns. Materializing every output run can exhaust the budget during construction, even for a single read. | Start with compressed rope spans. If they expand, compare locating one position by rank using shared summaries. Measure construction, one credit then close, repair and publication separately. |
| [Overlapping starts](array-scatter.md#overlapping-starts) | Two subtrees can contribute at the same gap. Summing their counts requires a disjointness proof. | Compare sharing equivalent subproblems with computing the exact union on demand. Price the proof and retained state separately from first loss, one binding or refusal. |
| [Pending cuts after indexed collapse](array-rewrite-plan-claude.md#57-work-l2-indexes-and-collapse) | One repeated value run can hide 1,000 conditional shifts of a gap. The answer must survive release of the old indexed layout. | Can a shared scalar dependency in incremental evaluation retain just the cut, amount, tie rule and any unresolved guard? Check forks, one reader versus many, and release on resolution or exclusion. |

Keep distinct first gaps under the current contract. The scale cases identify costs to measure. They establish no general lower bound and grant no timing concession. If the alternatives miss their bounds, follow the [Phase 2 stop rule](array-rewrite-plan-claude.md#9-risks-and-stop-rules) and record the effect of any proposed contract change on callers and repair. Keep one production representation.

## Candidate storage for Scatter

Keep the [combined representation](array-engine-architecture.md#candidate-storage-for-scatter). The following tables describe the logical runs. One group can belong to several runs. A gap-only failure binds to the owners at its tied gap without introducing another structural occurrence.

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

## What contiguous counts cannot recover

A useful test of a proposed summary is to give it *all* counts and positions for contiguous selections, then make an interior cut. Let `damage(a)` attempt `a.splice!(badE,0,"lost")` and return the **receiver**. Use one contextualized ordinary failure E throughout. Let u have no cells and E at gap 0 after a failed static length write.

```text
a = damage(["X"]).concat(damage(["Y"]))
b = damage(["X"].concat(u,["Y"]))
```

| | Supports of the two independent occurrences | Starts from the front | Starts from the rear in original coordinates |
| --- | --- | --- | --- |
| a | {0,1} and {1,2} | 0,1 | 2,1 |
| b | {0,1,2} and {1} | 0,1 | 2,1 |

Both traverse as E,X,E,Y and reverse as E,Y,E,X. Both give the same positions and deduplicated reports after **every contiguous restriction**. On a single gap each has one group. On gaps 0–1 each has starts 0,1 from the front and just 1 from the rear. On gaps 1–2 reflect that calculation. The complete intervals agree by the table.

Now run `splice!(1,1)` separately. Both batches traverse as E,Y. The complement removes gap 1. On a, the occurrences survive separately at 0 and 2 before contraction, so the receiver gives E,X,E. On b, the singleton disappears and the covering occurrence supplies both remaining gaps, so the receiver gives E,X. This was checked with the [explicit token model](../test/reference/array-worlds/README.md) using `edit`, `call` and both directions of the six nonempty contiguous gap restrictions. The agreement of the starts never established that the two endpoints belonged to the same occurrence.

**Consequence for indexing.** For a contiguous restriction `[a,b]` an occurrence starts at g exactly if it covers g and its nearest previous occupied gap is below a. Treat a missing predecessor as −1. The smallest such predecessor over the owners at g therefore suffices for the *existence* of a start there. Within a constant-membership run all gaps after the first have predecessor `g−1`. This explains why a prefix threshold can skip much of a run. It does not justify a second authoritative start index. An interior deletion can remove a witness in the middle of the predecessor chain. Restrict the actual supports before taking the next summary. Even a perfect count cannot supply the surviving local causes.

## Sharing across versions

Use the [shared cut](array-rewrite-plan-claude.md#shared-edit-description) to split only affected runs. Reuse untouched ranges across versions. Translate or reverse subtrees by their offsets and orientation. Coalesce adjacent runs only when the underlying occurrence groups and local evidence agree. A later full-range failure covers **every** current gap, including previously empty gaps. An insertion creates fresh gaps outside the old groups. Represent common additions once across a region. Expanding each group on every edit would recreate the history cost inside the index.

Use the [single-history rule and marginal counts](array-engine-architecture.md#within-one-history). To check the upper and lower boundaries of a local use after [later additions, contraction and repair](array-scatter.md#sharing-through-edits-and-captures), take a report with owners `[d,m)` and a surviving local interval `[lo,hi)`. They intersect exactly when `max(d,lo) < min(m,hi)`. Keeping only an upper bound can assign an earlier cause to the wrong group after contraction. Preserve each separated owner interval and intersect spatial images first. A traversal credit keeps the previous prefix in force. A new selection starts a new walk.

## Combining independent histories

There are three useful cases, distinguished by how occurrences reached the output. They can share one spatial representation.

1. **Independent consecutive parts.** A count can add the parts and subtract one at a seam only if both have a **start** there. Count the common gap once, retaining both groups' uses. The [seam rule](array-scatter.md#one-ordered-projection) works because the interiors are disjoint. A zero-cell part may share both seams. Fold the next part against the combined prefix, retaining the combined endpoint fact.
2. **A common new failure.** Write H once over the region it covers, including any previously clean gaps. At issue H contains every older support in that region. Intersection with a cut, a common image and deletion of a gap interval preserve inclusion. If H still survives its first gap is no later than every surviving older start. Add one to their count only if H starts strictly earlier or no older start survives. Splitting H over two histories does not create two H occurrences. Independent later additions lie outside this argument.
3. **Overlapping independent parts.** Outer `flat` contributions and expanded children can coincide anywhere. Retain the independent offsets, supports and local causes. Determine distinct starts by union in output coordinates. Neither seam subtraction nor containment applies in general.

Use the [independent children proof](array-engine-architecture.md#independent-children). A linked stack of additions since a join fails on the [one-cell history](array-scatter.md#sharing-through-edits-and-captures) even if a single read looks cheap.

For example start with `u.concat(["X"],v)`, where the two ends carry E and F. Add an omitted insertion H over both. `splice!(0,1)` gives {E,H} to the batch and {F,H} to the empty receiver. A pop on the pre-cut version contracts both ends, leaving {E,F,H} at 0. Sharing H works across the two outputs only if either can release its own selection. Deleting a report during partial repair removes all its occurrences, including any H that started there.

**Partial repair across histories.** If t > 0 groups fit, let g be their last first gap in the captured coordinates. Include every start tied at g. Within each independent suffix history i, the minimum offset dᵢ through g identifies exactly the additions `[dᵢ,hᵢ)` to remove from all images. No start means dᵢ = hᵢ. Restrict local causes to the surviving owners, then translate the remaining gaps by the inserted cells. A shared occurrence still has only one first gap. Use the cutoff in its own history once.

For example, let two histories have starts `[2,1,0]` and `[3,2,1]` in addition order. Two groups fit. Storing the groups at 0 and 1 consumes two additions from the first history and one from the second, including both starts at 1. The remaining starts at 2 and 3 move to 4 and 5. The [token check](../test/reference/array-worlds/checks/gaps.mjs) compares partial then full repair with full repair of the original.

### Looking up causes away from the start

For [the terminal-cause workload](array-scatter.md#local-causes-away-from-the-first-gap) each prepend moves earlier occurrences and all existing terminal uses together. At step i add Eᵢ over the whole Array, then attach Fᵢ at the terminal gap to the owners already there. In a local history numbered from one, Fᵢ covers owners `[1,i+1)` at that gap. At N = 2 the group starting at 0 owns E₂ and F₂. The one at 1 owns E₁, F₁ and F₂. Removing gap 2 leaves the same two starts and neither F.

Keep the local uses on the terminal region so a clip can drop that region and its evidence together. For this monotone case store the F contributions in issue order. A request for Eᵢ's group takes the suffix from i, even though the first gap is elsewhere. Distinct F leaves can make the **requested** lists quadratic. A common F with compatible roles can instead coalesce adjacent or nested owner intervals. Keep one shared fact for that union. Do not merge disjoint intervals over a missing owner, compare unrelated histories or attach the suffix to all N starts. A count or a first-position request visits no F leaves. An earlier capture can still need the old suffix after a clip.

For a general projection, first skip spatial subtrees without local uses. Look up intersecting **owner intervals** on the surviving images, using both endpoints and the same history. Compare a shared range fold with an interval lookup only if unrelated groups are repeatedly visited. Both must preserve local clipping, coalesce identical uses where safe and let the last clip free excluded causes. The [release measurements](array-engine-architecture.md#work-checks) cover independent histories. Repeat under interleaved joins, cuts and genuine incremental retirement in Phase 5.

## Counting overlapping starts

Take the [four-cell mask](array-scatter.md#patterned-starts-through-flat-and-repair) with starts at {0,1,3}. Applying the mask twice still gives three groups. Applying {0,2,3} next instead gives four. All cells and diagnostic leaves agree. The two repairs have lengths 7 and 8. A construction that eagerly interleaves one new run per output change may already expand a compact input before anybody asks for a count.

Double **each input mask separately** r times by self-concatenation before applying the two masks. In the second case the distinct starts now number `4 × 2^r`. No block contributes a start at its own terminal gap. The same four-cell union and its seam facts determine the count for every copy. Try that reduction in one walk before retaining any subproblem table. A walk over every numeric gap would still do exponential work in the number of joins on this family. Unrelated alignments need a separate comparison.

Start with the ordinary compressed rope and structural summaries. Determine which of the following facts the demand needs.

- **First loss or refusal.** A single surviving structural contribution can suffice. Exact refusal needs the selected structural evidence, independently of how many report groups there are.
- **One credit or one rank.** Locate the next start or use capped prefix counts. To find a particular group by rank, split at a shared span boundary and compare with the count on the left, stopping as soon as that count suffices. Compute the union of evidence only for the requested group. A prefix of starts always uses the original capture's first gaps.
- **Exact count.** Add counts only with proof of disjointness. For overlapping starts compare two evaluations of the same union. First descend on demand over aligned compressed spans, skipping known-empty sets, an already covered range and equivalent repetitions. Second, reuse the counts of equal restricted subproblems during that descent. Equality needs the same relative start sets in the requested orientation, including the effect of earlier fragments. The same number of starts, one shared cause or equal clipped endpoints is insufficient. A count can share across different evidence when the starts agree. Selecting a group still needs all its owners.

- **Repair and publication.** [The decided span](array-engine-architecture.md#counts-and-rank-lookup) must support clipping, reversal, an overwrite and a second repair without replaying the first edit or retaining the old residual. Charge the physical publication of actual child keys separately.

The [overlapping-mask case](array-scatter.md#overlapping-starts) limits the work guarantee. A mask can cover all assignments failing one clause. An exact distinct count then determines how many assignments satisfy every clause. A small set of input joins alone gives no cheap bound on the number of different intersections. Count the work of proving equivalence, the peak size of shared subproblems and their release. Do not require that search for a single binding or for a proved admission result. A failure of both choices at the specified sizes is a design decision under the linked stop rule. See the [measured comparison](array-engine-architecture.md#patterned-starts) for when to retain a completed answer and avoid intermediate tables.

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
