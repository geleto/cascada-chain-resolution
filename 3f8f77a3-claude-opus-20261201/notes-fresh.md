
## F-B decision site (traced)
- open query wait = observations.js:290 `queryWork.wait(range.region.visit(...))`; ArrayRegion.visit (array-region.js:149-215) builds `selected` from issuance-time intervals ([0,2) and [3,MAX) around the point override at 2) and waits in observeSequenceLayout; only `first` is watched (watchWidthIndex, first>0); the later drop of widths.maximum to 3 that empties [3,MAX) is never observed. Disabling observeMembership does not change it (exp-nomem). getErrors early answers null only because consumeArrayValue defers its scan until the capacity question settles (i.e. it behaves like a fresh reader).

## Simplification experiment S-1 (REJECTED): route hasError through getErrors' consumption (consumeArrayValue) for Arrays
- exp-simp: one-line change in collectFencedErrors.walk. Fixes the F-B witness (early hasError -> false).
- Breaks required early true: [E,"A"].concat(held T) hasError -> pending (HEAD true); Sequential open.splice!(failedStart, held count, X) hasError -> pending (HEAD true). Explains why hasError has its own non-capacity-gated route.
- has-error.test.js + array-partial-splice.test.js + array-argument-demand.test.js still pass (195) under the change: coverage gap; full-suite result in logs/exp-simp-suite.log.

## F-E early hasError misses an end-relative fill exclusion (pre-existing to c35b001e)
- streaming: c=[E].concat(T,["Z"]); c!.fill(V,-2) (V held forever); early hasError(c); T resolves ["Q"] (or rejects) -> length 3, E at 0 outside [1,3).
- early pending; fresh -> true. Opposite: T=[] -> E overwritten -> both wait (correct). Complete: both true.

## F-F early includes misses survival behind end removals over nested open concats (pre-existing to c35b001e)
- streaming: h0=["C","A","P1"].concat(T1); h1=h0.concat(T2,["Z"]); h1!.splice(-1,1); h1!.pop(); early includes("A"); T1 resolves []; T2 held forever.
- early pending; fresh -> true. Without the first open concat, or without either removal, early -> true immediately.

## F-G REGRESSION (3f8f77a; 0/320 on 939afc2): Complete splice loses a pending inserted payload (wrong data)
- Complete a=["Z","A"] (or [ ,"A"], ["Z"]); a!.splice(S, count, Y) with S and Y pending; Y settles first, then S settles to a start >= length (append position).
- result ["Z","A",<hole>] instead of ["Z","A","Y"]; also non-! splice copy; toSpliced unaffected; Sequential/Unordered unaffected. Start-first order, ready payload, or ready start all correct.
- st11: 42/320 wrong on HEAD, 0/320 on 939afc2/9242834/5c340cc/c35b001e. Found by gx3 seed 165 (splice then sort -> ["A",_,_] instead of ["A","Y",_]).
- bisect inside 3f8f77a (exp-arrayinput): moving arrayInput() from spliceArray into prepareSpliceArguments (array-splice.js ~120) causes it; restoring the old location fixes all 42. Reverting the Complete `movable` change alone does not (exp-movable).
