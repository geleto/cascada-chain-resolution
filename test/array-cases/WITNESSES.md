# Evidence for the design-killer tables

Each line identifies one row of [plan v121 §5.6](../../docs/array-rewrite-plan-claude.md#56-when-an-error-is-certain-one-counting-rule) at `4699554`. Read the pinned row for every precondition, observation and opposite. Use `--source plan:NNN` with that history or `--frozen ID` in the portable copy. A star selects an ID prefix. Lines are checked against the tables, and references are checked against expanded case and boundary IDs.

- **Exact** means the named public inputs, observations and opposing controls have an incumbent replay. The recorded answer can differ under the rewrite. This label does not prove a future value, a work bound or a safe deletion.
- **Partial** means the replay preserves only the specified component. The note names the remaining comparison or a constraint on replay.
- **Future** identifies a named target or the need for a missing API. No current method certifies that behavior.
- **Retained** keeps the pinned source program and its opposite as the witness. There is no claim of execution for that row. The reason explains what an ordinary small run would miss.

An isolated definition need not have completed. Read [the stop list](README.md#incumbent-failures-and-limits) before drawing a conclusion. Generalizing these samples, interleaving all deliveries and adjudicating every deadline belong to Prompt 1. In particular use actual captures, live grants and the two Error phases when writing the oracle.

| Line | Status | Cases | Discriminator, control and remaining work |
| ---: | --- | --- | --- |
| 500 | exact | `one-tail-host-*`, `eq-rear-prefix-host-*` | Reverse a sole trailing E behind a held host part. Compare a rejected prefix F and a suffix with a healthy neighbor. |
| 501 | exact | `one-tail-bounded-*`, `eq-rear-prefix-bounded-*` | Append E directly to a bounded slice. Compare taking the same point after receiving a concatenation with another known rear cell. |
| 502 | exact | `empty-projection-concat-*` | Held, rejected and never-settling part. Compare the unsliced owner with an empty front cut. |
| 503 | partial | `empty-projection-with-*`, `length-edit-*` | Compare empty selection after replacement and static resize with a still-dependent point. Add the explicit miss at 5 and negative length, and query both empty results directly. |
| 504 | exact | `bounded-deletion-*` | Test both far ends, an empty slice and misses while deletion can only shrink. |
| 505 | exact | `fill-rear-*` | A full fill fixes both edges. A later write at zero gives 7 at the rear for K=0 and 0 for K=1 or failure. |
| 506 | future | `typed-twice-*`, `typed-selection` | Typed permission must survive two equal leaves in moving positions. The real identity control is origins-*, without typed uses. |
| 507 | future | `typed-boolean`, `typed-operator` | Use a result with known successful type for the disjoint comparison. A native Promise cannot supply this fact. |
| 508 | exact | `sort-before-prepend-*` | A whole-scope sort failure can veto the head. Contrast a successful sort and never settling. |
| 509 | partial | `retain-one-*` | The sole E survives a zero-count insertion. Compare whole and point. Loop eligibility still needs the view. |
| 510 | exact | `erasure-alias-*` | One erasure cannot remove both placements of the same child. Compare erasure-child-*. |
| 511 | exact | `erasure-two-*` | Two bad positions, each individually replaceable. Compare each point with the whole Boolean. |
| 512 | partial | `erasure-healthy-*` | The inserted E proves failure on a hit. D30 handles the rejected branch. A definite miss and omission of the failed replacement from its causes still need a separate control. |
| 513 | exact | `erasure-child-*` | Two leaves under one child disappear together on a hit. Contrast two placements. |
| 514 | partial | `failed-slice-members-*` | Position zero can require a later supplier after certainty. Repeat with sliceCount at D31. |
| 515 | partial | `remap-gap` | A trailing F can reach the new front after failed start E. Compare the selected causes with E alone. Repeat with sliceCount(badE, Infinity) before the same second cut when D31 is available. |
| 516 | exact | `erasure-two-*` | The second result uses toSpliced with count one. Check its Boolean before the cut and contrast erasure of a single bad position. |
| 517 | exact | `copy-pair-*` | Ask at(2) as well as the target and the whole Array. Error certainty at 2 can precede the choice of E or F. |
| 518 | exact | `copy-one-*` | The single Error can disappear on a short copy. Compare a larger copy and rejection. |
| 519 | partial | `markers-*`, `copy-pair-*` | The compressed run transports the order of E and F. The overlap program uses a short source. Keep the original N-step marker copy for work tests. |
| 520 | exact | `one-flag-sparse-*`, `reflect-flaggedHole-*` | The one-slot reverse keeps the flagged hole and flat drops it. Vary bounded and host prefixes and compare a dense copy. |
| 521 | exact | `one-flag-dense-*`, `one-flag-sparse-*` | Densifying reversal preserves the flag at a present slot. The flat result still reports E even after unrelated prefix failure F. |
| 522 | partial | `insert-*`, `rank-*`, `insertion-search-*` | Separate indexed width, removal, the saved version and two-credit delivery. D33 still owes a terminal report and loop count. |
| 523 | partial | `repair-*` | Same held edit before repair versus old identity. The two-insertion length alternative and Complete binding need L0. |
| 524 | partial | `surround-*`, `later-rank-*` | Preserve leading loss, old last and protected suffix. Original END and both alias orders remain the D33 metadata test. |
| 525 | partial | `insert-*`, `view-capture` | Indexed length and handoff are real. Compare saved prefix with two ordered aliases through loopLength in D33. |
| 526 | partial | `insertion-search-*` | Check five bounded searches, two hits, a later start and failure. Retain the mirror, invalid selector and post-repair repetitions. |
| 527 | partial | `release-zero-*`, `release-one-*`, `release-reject-*` | Expand the same pending insertion by concat and flat. Cut 3 can release the producer, cut 2 can still refuse. Compare actual D33 admission. |
| 528 | partial | `child-*` | Failed length on zero cells between 1 and 9 gives gap 1 under D26. Inspect each repaired cell, prior and repeated captures, parent flag and an independent sibling. Old storage has no unplaced groups. |
| 529 | partial | `terminal-*`, `report-demand` | The program exports four zeros and contrasts a front tie with P still held. Only D33 can bind the terminal before exact collection. |
| 530 | partial | `surround-*`, `admission-*` | Contrast a leading H and last T with an interruption covering the interior. Complete refusal and report binding have different evidence. |
| 531 | partial | `surround-1-*`, `surround-2-*` | Compare one versus two omitted insertions. Their indexed effects agree on failure. Preserve the different live bounds. |
| 532 | partial | `gaps-*`, `later-rank-*` | Keep the old selection and the edit after omission. The complete logical order and remaining intervals require D26. |
| 533 | partial | `gaps-direct`, `gaps-joined`, `gaps-again` | Compare the same final cell with a different inherited gap on each intermediate selection. |
| 534 | partial | `gaps-rear`, `search-ranks-*` | The clean suffix and opposing search orders run separately. Combine the exact tied gap and both needles in L0. |
| 535 | partial | `conditional-rear-*` | Compare append with splice at 3. F stays last on successful insertion in only one branch. Add the separate copyWithin! after rejection and compare protected position 2 on every successful start. |
| 536 | partial | `double-*` | Two independent starts straddle T. Keep the earlier clean cut and the later F in both settlement orders. D33 supplies reports. |
| 537 | partial | `gap-insert-*`, `replace-gap-*` | Zero-width source, one X, front and rear selections under both insertion sides and a failed start. D33 distinguishes E,X from X,E. |
| 538 | partial | `zero-evidence-*`, `gap-transfer-*` | Compare a through-end drain with a second drain. The exact zero-cell count and signed start set including sliceCount remain D26 and D31 work. |
| 539 | partial | `rear-order-*` | Issue both rear distances first, compare identical cells with opposite misses and hits. Use E as the failed length. Repeat after collapse with held X. |
| 540 | partial | `replace-gap-*` | Same R with an overwrite, copying splice and mutating splice. Compare both gap sides and removed data. Prefix delivery still requires D33. |
| 541 | partial | `tie-*` | Remove the two interior cells between H and T. Front and rear insertions take opposite sides of the surviving tie. D26 adds structural reporting. |
| 542 | partial | `sort-gap-*` | Both sort forms retain a pre-sort capture. The 50,70 case needs the extra protected 60 and its loss of protection after descending sort. |
| 543 | retained | — | Two independently rebased child losses with distinct causes and an intervening M need separate groups. A whole deep Error cannot show their support. |
| 544 | future | `child-policy`, `report-demand` | Saved prefix inputs with separate omitted suffixes require D33 transport and member collection. |
| 545 | future | `new-growTo!`, `patterned` | Growth and repeated cuts test surviving starts even after every indexed value becomes zero. The incumbent has no directional growth method. |
| 546 | partial | `replace-gap-trailing` | Prepending leaves a trailing E. The held outer flat depth and child-versus-expansion policy require the D33 comparison. |
| 547 | partial | `surround-*`, `report-demand` | Leading H and omitted suffix diagnostics have separate probes. A faithful saved prefix copy requires actual loop reports. |
| 548 | partial | `double-*` | Independent failures and orders are recorded. Repeat the two no-separator starts and compare grouping after repair in D26. |
| 552 | retained | — | The repeated singleton sources at opposite ends remain distinct despite both having zero indexed width. No incumbent cursor binds their two gap ranks. |
| 553 | partial | `erasure-alias-*`, `erasure-two-*` | Two indexed placements survive a single erase. First materialize opposite starts versus coincident starts with D26 repair in L0. |
| 554 | future | `new-growTo!`, `ordinal` | Group identity depends on a directional extension that preserves the trailing seam. Static resize cannot substitute. |
| 555 | future | `ordinal`, `report-demand` | One credit admits the first report before its final membership. The D33 source field and exact payload need separate observations. |
| 556 | future | `new-growTo!`, `ordinal` | Two eligible bindings change relative order with count fixed. Their ranks and metadata require D33. |
| 557 | partial | `resize-support-*` | Static resize preserves X while the trailing support can disappear. Compare growTo and trimTo after D31. |
| 558 | future | `ordinal` | An ordinal report can bind at either guaranteed rank before its payload. The incumbent skip callback loses this distinction. |
| 559 | future | `ordinal` | Add an optional prefix to the two-report sequence. Grants 2, 3 and 4 separate rank uncertainty from membership. |
| 560 | retained | — | A single terminal F can be report zero or one depending on omission. Keep both report order and last after close for D33. |
| 561 | retained | — | Reversal with one indexed cell changes the number of unplaced groups. A normal one-cell equality check would miss the write. |
| 562 | partial | `split-*`, `repeat-cut-*` | Opposed middle cuts witness distinct gap sets. D33 still owes report metadata independently of the payload. |
| 563 | future | `child-policy`, `view-identity` | Preserve the same nested child through direct lookup, at, loop item and removal. Current binding mode cannot prove saved policy identity. |
| 564 | partial | `release-*`, `insert-*` | Test expanded pending insertion. Repeat with the four-cell prefix and named versus inline copies to check mode transport. |
| 565 | partial | `insert-*`, `view-capture` | Indexed extent and stored failure have controls. A moved record with a reselected child needs D33 on the same captured version. |
| 566 | partial | `fixed-1` | One inserted item keeps the footer’s logical rank fixed. The metadata and push count must be timed separately. |
| 567 | partial | `fixed-2` | The second omitted item changes which rank fits the grant of four. Keep one insertion as the opposite. |
| 568 | exact | `supplier-old-*` | Existing F survives. Compare a repeated F with independently owed E and with a successful start. |
| 569 | partial | `supplier-new-*`, `supplier-unused` | Inserted F can be omitted. A failed start must decide the miss even with a never-settling payload. Add the healthy replacement and independent payload settlements in both orders. |
| 570 | partial | `double-*`, `gap-transfer-*` | Distinct starts and through-end drain have separate replays. Preserve both causes through fill, two pops, reset and repair together in D26. |
| 571 | partial | `separator-one*`, `separator-two*` | One versus two positions changes separator demand. Add the D26 version before and after repair and a real prefix copy. |
| 572 | partial | `release-*`, `insert-*` | A named version is expanded. Repeated expansion and projection must transfer each start before the D33 order check. |
| 573 | partial | `flat-empty-*`, `child-damage-*` | Retained child versus positive depth and independent re-entry are separate. A zero-width child contribution during expansion needs D26. |
| 574 | partial | `gap-transfer-*` | Compare zero, one, two, omitted and infinite counts with static reset. Check both owners and an older capture. Add the zero-cell source, second drain and refill, past-end start, rejoining, dense and scalar controls and a discarded batch. |
| 575 | partial | `cut-gap-*` | At the trailing gap, count and end have different transfer thresholds. Repeat with one broad support and local F in L0. |
| 576 | retained | — | The held needle must be irrelevant at a failed start when the only reachable candidate is a gap. A payload marker would change the comparison domain. |
| 577 | partial | `loss-delete`, `after-cut-*` | Retain compression and a later certain point. The insertion at the same cut, including its immediate hit, must share the removal decision. |
| 578 | partial | `loss-delete`, `terminal-input` | Count failure and pending exact membership are separate. The marker must owe P while Complete refusal owes only E. |
| 579 | retained | — | The interior E1 must survive contraction around the deletion marker E2. Preserve their local memberships across both ends in the D26 model. |
| 580 | retained | — | A signed start before an internal seam fixes M before the count. The incumbent cannot represent a surviving interior gap during compression. |
| 581 | partial | `split-*`, `repeat-cut-*` | Same X from opposite sides, distinct gap selection. Preserve the materialized versus retained reports on fresh captures. |
| 582 | partial | `repeat-cut-*`, `copy-moving-*` | The second insertion is fixed in the reduction. A held second start after failure and full fill needs a separate live gap decision. |
| 583 | partial | `zero-evidence-*`, `flat-two-*` | Compare zero-cell flat with ordinary depth expansion. Keep nested T and the corrective replacement on the same recovered version in L0. |
| 584 | partial | `flat-child-*`, `flat-two-*`, `flat-hidden-*` | Existing children and failed depth have real controls. Run each exact skeleton against the D11 marker and admission rules. |
| 585 | partial | `zero-evidence-*` | Empty flat retains E with no need for K. Repeat under the new views and check admission separately from width. |
| 586 | partial | `loss-both`, `erasure-one-*` | Both success and failed selection have controls. Combine count one and held start on both outputs, preserving the old unedited capture. |
| 587 | partial | `sort-gap-*` | Compare both sort forms, numeric and throwing comparator, broad versus trailing support and recovery. The old implementation cannot show post-sort gap support directly. |
| 588 | future | `child-policy`, `view-capture` | A nested saved prefix must survive handoff under other policies. Retain the marker and appended 9 on the same child. |
| 589 | partial | `save-*`, `release-*`, `child-policy` | Hold the middle part and compare expansion versus keeping the child. Explicit relaxation and flat(0) require policy-preserving transport. |
| 590 | future | `roles`, `report-demand` | The particular prefix owes E,W,F while Complete refusal excludes the payload F. A whole-query union alone cannot check those duties. |
| 591 | partial | `collapse-*`, `length-edit-*` | Rejected count and resize are represented separately. Keep the live resize against an existing marker to test removal of structural refusal. |
| 592 | partial | `held-final-*`, `zero-splice-*`, `copy-*`, `key-*`, `admission-*` | Existing cursor controls expose fixed slots and potential admission changes. D33 must repeat the complete method matrix before any body. |
| 593 | partial | `bad-operation-*`, `mutating-includes`, `copy-*` | Compare a failed known copy with an unsupported call and an observation used as a mutation. Repeat the other method forms under saved views. |
| 594 | partial | `assigned-after-delete-*`, `after-cut-*` | All predecessors exclude 4 and include 0. Index 1 remains conditional while deletion can shrink. Run the index 1 assignment with P = 0 and 2 as well. The current index 1 schedules use 1, 3 and failure. |
| 595 | partial | `clip-*` | Compare a clipped front and reflected suffix against the guaranteed 9 on zero, one and failed width. Add the prefix loop on the failed full copy and construct the mirror independently with A first. |
| 596 | partial | `presence-*` | Filled undefined and absence agree on the read. Observe presence and the selected length independently. Add invalid K, lastIndexOf, flat(0).length, sparse and dense copies, Complete admission and the saved identity comparison across deletion. |
| 597 | partial | `presence-reject`, `after-cut-*` | Failed optional width and overwrite are preserved. Compare the four edit routes on independent captures of that exact source. |
| 598 | exact | `priority-fill-*` | Three known cells suffice for the negative end. The later with cannot change index zero. |
| 599 | partial | `probe32-*` | Compare bounded and host parts with positive and negative starts. Retain counter and collapse observations from the original probe. |
| 600 | exact | `double-bad-*` | The failed start establishes a Boolean before the count. A rejecting count contributes a separate F. Compare never settling. |
| 601 | partial | `footer-*` | Separate an already committed foot from fresh reads at M and M−1. Repeat with the precise dependent child and policy at D12 publication. |
| 602 | partial | `footer-*`, `capture-slot-*` | The retained capture, record and late reads run. Keep both slice widths with and without the first observer in L0. |
| 603 | partial | `exports-*`, `independent-room-*`, `independent-full-*` | P first can commit the small output. After overflow an independent record member still owes F or remains pending. Repeat with an already failed sibling after output discard and a second independent live holder of P. |
| 604 | partial | `scope-*`, `started-*`, `service-*` | Observe the broad sibling, already issued calls and blocked retry separately. A late dependent placement still needs D12 evidence. |
| 605 | partial | `deferred-repair-*`, `scope-*` | Compare an early repair with proof and a fresh repair. The deferred widths use static resize rather than a host concat for this reduction. |
| 606 | retained | — | Multiple dependencies through flatten, copy, append and sort must keep started comparator work separate from later proof. The old logical ceiling cannot model the D12 proof order. |
| 607 | retained | — | The selected two-slot intermediate already overflows a different M−1 owner. Reproduce in the reduced capacity model with the upstream input still live before a sparse integration run. |
| 608 | partial | `issuer-Complete-*`, `resize-full` | One remaining allowance and an actual overflowing append are tested separately. The issuer at M still needs D12 and D33 together. |
| 609 | exact | `coord-signed-*` | Lengths 1 through 4 give source addresses 0,1,1,2. Check distinct positions and all obstructed in both orders. |
| 610 | partial | `coord-many-*` | Enumerate widths 0 through 40. Compare a clean source with an unreachable pending supplier, in both orders. Measure representation size on the engine. Finite enumeration alone cannot prove the work bound. |
| 611 | partial | `markers-*`, `patterned` | Small shared doubling maintains ordered contributions. Keep the unbounded work and compressed support checks for Phase 2 and Phase 5. |
| 612 | partial | `flat-cycle-native`, `self-capture` | Unlimited flattening of a pre-existing native cycle and a version-capturing self-append have different topology. Retain the larger native expansion. |
| 613 | partial | `native-cycle-one-*`, `native-cycle-two-*`, `flat-cycle-singleton` | Contrast finite singleton and branching counts at isolated depths with the unlimited back-edge marker. |
| 614 | exact | `singleton-backedge` | Capture the native singleton before mutation. In a single joint export compare a[0], the old root, its back edge and f[0] for identity. Compare controlled self-insertion. Reference numbers belong to the recorder. |
| 615 | partial | `flat-2-*`, `flat-92680-*`, `flat-92681-*` | Keep the complete isolated depth sweep in limits.mjs. A stopped process gives a prefix of runs only. The small depth checks the count independently. |
| 616 | partial | `native-cycle-limited-1` | The native width is five. The same program overflows at model limit four. No native run can exercise a configured M of four. |
| 617 | exact | `independent-zero`, `independent-one`, `independent-reject` | P never settles. Both opposite points exclude it while the unmirrored rear still needs P. |
| 618 | partial | `search-ranks-*`, `new-lastOffsetOf` | Retain directional winners and absolute versus relative rank. The offset method requires D31. |
| 619 | partial | `zero-splice-*` | Observe a length write and identity on held and rejected starts. Add an already ready start in the model. |
| 620 | exact | `sort-unused-*` | Sparse singleton excludes the rejected comparator on both the in-place and copying paths. |
| 621 | partial | `signed-copy-empty`, `signed-copy-far` | No hit can consume the payload. Add the pending-host-length source at D30 admission. |
| 622 | partial | `loss-delete`, `admission-*`, `signed-copy-*` | A compressed marker, a covering overwrite and a signed miss have separate controls. Apply with directly to the marker in L0. |
| 623 | partial | `failed-delete-empty`, `failed-delete-sparse` | Rejecting key on empty versus present cells. Add invalid and all-hole exclusions with D17. |
| 624 | partial | `delete-length-*`, `nested-length-*` | Separate literal syntax, computed length and the first dynamic segment under a nested path. Add nested deletion through a dynamic prefix. The nested controls here assign. Compare both static spellings through the compiler. |
| 625 | exact | `length-edit-*` | A static resize does not control the empty front projection. The first point still distinguishes zero, one and failure. |
| 626 | partial | `failed-set-empty`, `empty-rejection` | Preserve the empty receiver and old direct result. D33 still owes a single report before its exact cause. |
| 627 | partial | `empty-gap-*`, `zero-evidence-*` | Failed length on zero cells, cuts, second drain and different causes are explicit. Admission and count require saved views. |
| 628 | partial | `write-room-*`, `write-full-*`, `full-key` | Sparse M and M−1 separate last canonical key from invalid M. A signed failure comparison still needs setAt. |
| 629 | partial | `key-set-*`, `correct-*`, `payload-*` | Retain selection feedback, append, old bounds and rejected-key correction. Typed veto and saved-view report handling require D32 and D33. |
| 630 | partial | `bounds-resize`, `bounds-zero`, `bounds-repair`, `bounds-drain` | Check retry at 100, old and new widths, export before repair and pushing, reversing and draining a separate version. Add host calls with clean and rejected arguments, whole replacement, alias and nested move, selection, grouped and shared causes. |
| 631 | partial | `failed-cover-ordinary`, `failed-cover-old` | Existing F survives in the second cell after correction of the first and shallow repair. Compare the earlier capture. Also exercise an independent gap, overlap, an older marker, nested captures and a discovery failure. |
| 632 | partial | `fill-after-*`, `failed-cover-full` | Compare failed assignment and deletion before a full fill and a fresh projection. The third counted write requires D31. |
| 633 | future | `new-setAt!`, `additional-conditional` | Optional final position can change a signed hit into a refusal. Current bracket assignment has a different direct result. |
| 634 | partial | `failed-sparse-delete`, `failed-delete-sparse` | The failed delete affects two present cells. Compare the untouched hole with assignment on the same sparse shape. A value read cannot certify absence. Check sparse presence separately from present undefined between the two errors. |
| 635 | exact | `end-count` | Empty range ignores the failed count. The prescribed length write publishes despite an empty batch. |
| 636 | partial | `search-success`, `search-failure`, `search-never` | Compare membership with forward and reverse index searches and the one-slot projection. Retain the native Error as healthy comparison data separately. |
| 637 | future | `typed-copy`, `copy-moving-*` | The untyped overlap is a control. D32 must retain the successful numeric domain and failure permission of the end. |
| 638 | future | `typed-shape`, `insert-*` | Compare a bare start with checked and total integer inputs. Only the typed path can veto without indexing an Error. |
| 639 | future | `typed-copy-root`, `typed-shape` | A root veto can invalidate an otherwise independent miss or length. Preserve the ordinary failure control. |
| 640 | partial | `key-delete-*`, `length-edit-*`, `delete-length-*` | Compare an undecided key with static resize and invalid computed length. Keep the complete argument matrix, including never settling, in L0. |
| 641 | partial | `far-*`, `assigned-after-delete-*` | Hold the shrinking count. Compare far assignment, deletion, a splice with a never-settling count and an explicit resize. Check identity and all three distant points. Test presence separately at 2 and 3 after explicit growth. Equal undefined reads do not establish holes. |
| 642 | exact | `presence-*` | A point read agrees on undefined across absent, filled and failed-bound positions. Presence consumers remain separate. |
| 643 | partial | `path-in-range`, `path-flagged-hole`, `failed-delete-sparse` | A broken suffix flags an in-range hole. Combine that placement with a later held delete and compare exact repair. |
| 644 | partial | `path-broken`, `path-out`, `probe29` | Old growth is superseded. Preserve the difference between a final miss and a broken prefix without creating an index. |
| 645 | partial | `flat-two-*`, `flat-deep-*`, `flat-child-*` | Depth-zero skeletons, a retained child and positive depth are covered. Add both three-level siblings and check D33 refusal even with an invariant count. |
| 646 | partial | `separator-one`, `separator-two`, `separator-first` | Compare a rejected or unused separator with two cells. The optional singleton and both independent delivery orders remain L0 controls. |
| 647 | partial | `issuer-Complete-*`, `issuer-Stream-*`, `issuer-Scatter-*` | Actual enter, nested last append, missing authority, healthy seal and whole gate. Indexed length and first binding are separate. The old API lacks loopLength. |
| 648 | partial | `issuer-Scatter-append-first-*`, `issuer-Scatter-missing-first-*` | Reverse issuance of the ordinary and missing contributions. Vary payload and seal order. Check the absent point before a separate later parent append. Compare a separate healthy seal of this same two-contribution reservation and distinguish the remaining emission authority. |
| 649 | partial | `remove-ok-*`, `remove-rejected-*` | Pop and shift leave the owner empty even when the direct return is unknown. Check zero-body Complete admission after D33. |
| 650 | partial | `deferred-*`, `key-set-*` | A static width and a computed point have different overflow risks. Both controls select the appended tail. |
| 651 | partial | `deferred-repair-*`, `deferred-reset-*`, `deferred-point-*` | Compare early repair, reset and dependent overwrite with a fresh repair after proof under both capacities. |
| 652 | partial | `deferred-*`, `scope-*`, `capture-slot-*` | Distinguish the exact placement and projected value across late failure. Repeat with an already visible failure under a strict ancestor. |
| 653 | partial | `resize-full`, `resize-room` | Last canonical index and zero-item push versus one real append. Observe the prior version and recovered tail. Add overflow kind and receiver status before repair, length and write identity, another Array and sibling write, invalid index and both ready and deferred invalid and valid resize controls. |
| 654 | partial | `splice!-*`, `toSpliced-*` | Successful removal, overflow and failed count are isolated at native M. In L0 shrink to one slot and compare repairs on opposite sides of proof. |
| 655 | retained | — | The start itself decides omission versus an overflowing insertion. A held count at a known start is a different decision. Keep this sparse case for D26 plus D12. |
| 656 | retained | — | Full width with broad versus trailing support makes removal and repair select different evidence. The incumbent has no unplaced support at the native ceiling. |
| 660 | retained | — | At M−2, M−1 and M, both, one or neither independent group fits. Test reversal, a second repair and native sparse repetition after D26 is available. |
| 661 | future | `new-growTo!`, `ordinal` | M=2 permits only part of the grouping to be stored. Require the early write decision with a still-pending payload. |
| 662 | retained | — | At model M=2 every outcome has length two. Only the shorter predecessor materializes E. Keep both old and current identity through the decision. |
| 663 | retained | — | The last capacity unit distinguishes a real missing-part marker from a zero-cell interruption before 99. A marker-only implementation cannot exercise both. |
| 664 | retained | — | Two possible deletion destinations compress into one indexed loss at native M. Retain the sparse final append and the case with no room at the same address. |
| 665 | partial | `flat-leaf-*`, `flat-hidden-*` | Distinguish ordinary payload from positive-depth discovery at the current level. Repeat the nested depth-two boundary with D33. |
| 666 | partial | `signed-copy-single`, `signed-copy-sparse`, `signed-copy-failed` | Compare miss, dense hole and invalid selection. Repeat both signed hits and the live selector before repair on a singleton. |
| 667 | partial | `sort-held-sort!`, `sort-pending-sort!`, `e8-*` | Contrast required comparator rejection with a held singleton. Preserve a completely unused mutator result and check action counts. |
| 668 | partial | `sort-gap-*`, `reflect-marker-*` | A genuine marker is distinct from an unplaced sort failure. Compare saved prefix delivery on both versions in D33. |
| 669 | partial | `save-*`, `view-capture` | The protected tail survives a move. Exercise every enclosing policy and both stored lookups when saved views can cross a Record. |
| 670 | future | `child-policy`, `roles` | The child’s own prefix policy must survive nested mutation and each value-producing route. A parent binding mode alone cannot show this. |
| 671 | future | `child-policy`, `view-identity` | Hold the same child under Complete, compare explicit relaxation, identity membership and direct versus named capture. |
| 672 | partial | `plain-*`, `mutating-includes` | Explicit wrong-kind observation and ordinary mutators exercise both directions. The held comparator is unused. Add a rejected comparator and the saved policies at D24 and D33. |
