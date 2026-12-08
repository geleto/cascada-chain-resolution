# F5 — reversal issuance is quadratic in history behind an open concat (regression from 43d3365)

Discovery: original (wk.mjs neighbourhood of F4, then f5-reverse.mjs / f6-pairs.mjs).

Witness (Unordered or Sequential; any delivery for the held operand):

    a = Chain(["A","B"]).concat(P)   -> new Chain, P held
    repeat N: reverse!()             // the logical Array stays 3 slots long after P = ["K"]

Issuance CPU (probes/f6-pairs.mjs, positive control 62/266/1062 ms at 200/400/800):
    Unordered reverse   1000 / 4094 / 18282 ms     no-open-concat control 31 / 46 / 110 ms
    Sequential reverse  1001 / 4875 / 18125 ms     no-open-concat control 0 / 16 / 15 ms
    e82c6da (parent era) 62 / 125 / 140 ms; 43d3365 0.39 / 1.3 / 4.8 s; snapshot 0.78 / 2.7 / 19.2 s (f5-three.mjs)
Opposite controls (same open concat, same N, fixed length): fill, copyWithin, a[0]=W, unshift+shift and push+pop pairs stay
near-linear.

Mechanism (cpu profile, probes/f5-prof.mjs + prof-sum.mjs): 92% of issuance is
applyEndpoint (array-layout-methods.js:167) `lost = hasUnmarkedRange(dropSequence(output, MAX_ARRAY_LENGTH, false, ctx), ctx)`
-> rangeSteps -> omitClippedEdge (array-sequence.js:958), which descends through every earlier mappedInput (reversal)
and capacityInput layer and rebuilds mappedSequence/capacitySequence/useExtent for each on the way back. Each reversal
adds one mapped and one capacity layer, so the k-th reversal walks O(k) layers.

Governing rule: AGENTS.md Work Bounds ("On a fixed small graph, N unfinished selections that later select no effect
must not retain or repeatedly traverse an avoidable N-by-N history"); work-bounds.md "The count-cap growth check needs
only widths".

Smallest repair direction (owner: the reverse capacity-loss check in applyEndpoint / omitClippedEdge descent):
answer the reverse loss question from widths and existing markers instead of rebuilding the dropped data sequence, or
fold a reversal of a reversed capacity view onto its input at construction so the history depth stays O(1).

# unshift growth — measured, not a finding

N ready unshift! behind an open concat: 0.30 / 0.66 / 2.3 s (Unordered) at 100/200/400; dense control is linear.
Fixed-length pairs (unshift+shift) stay near-linear, so the cost follows the Array's length, not history. Native
unshift is itself O(length) per call, so this does not violate a documented bound. Older revisions (d6e668c, e82c6da,
43d3365) exhausted the heap on the same probe; the snapshot is an improvement. Not the documented retained-lookup
violation either (that one needs pending counts and historical point readers).

# F6 — copyWithin history: single held count settles super-quadratically; documented depth-5000 run exhausts the heap

Discovery: original — repository check `node --expose-gc --unhandled-rejections=strict test/fixtures/array-history-depth.mjs 5000`
(test/README.md:230) aborts with "JavaScript heap out of memory" (exit 134) after "tail/copies/fill 5000 passed".

Public program (probes/f6-copy-mem.mjs), the fixture's copyWithin route:

    a = Chain(["A","B","C"]) Unordered
    splice!(1, P)                  // P held, later 1
    repeat N: push!(i); copyWithin!(0, 1)
    resolve P = 1; export(a)       // must equal the native result

Settlement + export CPU: N=250 1.7 s, N=500 5.9 s, N=1000 43 s (x3.4, x7.3 per doubling). Issuance heap linear (74 KB/step).
Opposite controls: fill!(i,-1) route 30/16/109 ms; ready count (splice!(1,1)) 0 ms; results always correct.

Bisect (same probe, N=250/500 settle): d6e668c..5c340cc 46-125 ms; 9242834 46/125 ms; 939afc2 1375/5062 ms; every later
commit through 912589b 1.4-1.9 s / 4.5-6.6 s.
One-change control: reverting only 939afc2's new symbolic copyWithin branch in knownInterval (array-interval.js:202-222 in the
snapshot; patch notes/patch-939a.cjs) gives 939afc2 15/173 ms and the snapshot 109/110/141 ms at N=250/500/1000.
Array tests with that revert: receipts/fixfull7-array-tests.txt.

Mechanism: for copyWithin(0,1) with a length that is only known after P, the branch builds
concat(take(source,target), middle(edgeWindow(source,...) twice), drop(source,stop)) and runs partitionInterval each
step. Every step references its predecessor four times; settlement re-derives the shared predecessors instead of
reusing one answer per version.

Governing rule: Work Bounds (bound to captured versions and necessary unfinished work; history-sized work must not grow
N-by-N); the documented extended depth run (test/README.md, retrospective line 582 claims a 5,000-edit pass — that claim
was written at 9242834, before 939afc2).
