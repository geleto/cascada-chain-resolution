# Incumbent safeguards

The [registry](../safeguards/registry.mjs) at `4699554` has 344 entries and 344 distinct guard sentences. The same ordered IDs use the corrected faults and Mocha fragments from `a5cc176`. Both changes are marked below.

Two additional guards use [public observations](../array-proof-progress.test.js). `guard/array-overlapping-copy-failures` compares `copy-pair-*` with `copy-one-*`. `guard/array-independent-width-thresholds` checks `width-*` across both settlement orders.

Before removing a witness, name its surviving test or exact replacement, run the clean control and show that the matching injected fault still fails. A family link or a port ticket alone cannot retire a guard.

The headings use [specification §2](../../docs/array-method-specification.md#2-closed-fact-and-query-vocabulary), the producer and the reader’s question. Kernel transitions cover every method that crosses the boundary. Each `guard/<id>` is an existing witness case, including resource and internal failure controls that have no standalone public Array program. Keep the observation when the old fault text loses its target. Historical policy names and growth rules describe the freeze.

## Array access validity and outstanding whole failure

### Complete range · Can data cross before validation finishes?

- An unresolved whole-result failure blocks the receiving cursor's step.
  - `guard/complete-interval-handoff-waits-for-validation`
    - keeps an issued pull across a Complete interval handoff and cursor close
- A Complete interval can deliver the old child after another owner writes during validation.
  - `guard/complete-interval-handoff-retains-data`
    - keeps an issued pull across a Complete interval handoff and cursor close
- Range writes capture changed placements before physical writes so scope recovery restores the complete old value.
  - `guard/array-range-preserves-complete-baseline`
    - restores the complete fill baseline after required placement inspection fails
    - restores the complete copyWithin baseline after required placement inspection fails

### External repair and mutation · Which earlier barrier, target or declared scope controls access?

- A completed failed preflight releases its restored value and recovery state while its Error stack stays unformatted.
  - `guard/native-binding-repair-releases-preflight-state`
    - external-owner-release
- A deeper native receiver does not prevent restoring the binding selected by the declared repair scope.
  - `guard/native-binding-repair-uses-declared-scope`
    - restores the declared binding scope before calling its child
- Native repair may clear its declared scope's own poison while selecting a deeper receiver.
  - `guard/native-repair-metadata-uses-declared-scope`
    - clears own native poison within the declared binding scope
- Required structural receiver-key selection finishes inside the managed repair transition, before either store is cleared.
  - `guard/native-binding-repair-preflights-route`
    - preserves both stores on binding repair preflight failure
- Failed binding restoration returns its causal result while preserving the old guarded placement.
  - `guard/native-binding-repair-preserves-causal-result`
    - preserves both stores on binding repair preflight failure
- A reached strict-ancestor Error blocks metadata repair before an unused suffix key is consumed.
  - `guard/metadata-repair-checks-prefix-before-key`
    - stops repair at a strict-ancestor Error
    - checks an unfinished strict ancestor before a repair suffix
- Native mutation consumes its fixed metadata scope before receiver-key selection, preserving blocked Error identity and unused inputs.
  - `guard/native-mutation-preflights-blockers-before-keys`
    - at native poison before an unused
    - fixed mutation scope's Error collection
- An invalid managed scope precedes a deeper authority failure regardless of key availability.
  - `guard/managed-scope-precedes-deeper-crossing`
    - orders scope validation before a deeper ready crossing
    - keeps Promise-key outcomes invariant across delivery
- Snapshot reads reject late registration before accessing live host storage after a key wait.
  - `guard/snapshot-key-rechecks-native-authority`
    - rechecks snapshot authority before a native
- A pre-existing child blocker stays at its original scope and remains repairable there.
  - `guard/external-blocker-is-not-a-new-mutation-failure`
    - keeps a blocking child's poison repairable
- Native writes, deletion and calls cannot mutate scalar or Function properties under an external ancestor.
  - `guard/external-mutation-requires-external-receiver`
    - rejects direct external leaf mutation and repairs its scope
- Captured language receivers cannot hold native access while waiting for unrelated arguments.
  - `guard/language-receiver-ends-native-access`
    - ends native access before a captured String receiver waits for arguments
- An argument wait cannot preserve access to a receiver registered at another location.
  - `guard/native-call-revalidates-selected-receiver`
    - rechecks a receiver newly registered while arguments wait
- Successful late registration invalidates checked native prefixes, including across managed waits.
  - `guard/registration-invalidates-retained-authority`
    - rechecks native prefixes after a managed
    - rechecks the retained native route
- Unchanged registration does not cause quadratic prefix rescanning along native paths.
  - `guard/native-authority-skips-unchanged-prefix-scans`
    - bounds retained native authority checks
- Discovery cannot grant native authority across managed storage.
  - `guard/native-authority-stops-at-managed-storage`
    - receiving boundary contracts stable-receiving-categories
- A repair-and-call rejected by the fixed managed scope leaves its guard and native metadata unchanged.
  - `guard/repair-scope-preflight-preserves-state`
    - rejects an invalid repair scope before clearing either store: static, guards=1
    - rejects an invalid repair scope before clearing either store: computed, guards=2

### Managed admission and classification · Is this receiver or identity admitted and still usable?

- Successful receiver validation admits fresh Function leaves without relying on result import.
  - `guard/receiver-admits-stored-functions`
    - admits stored Functions atomically without result import:
- A ready placement copy cannot grant authority excluded by its original availability.
  - `guard/copy-keeps-discovery-availability`
    - preserves discovery availability through record-cow
- Ready entry publication and remapping preserve the placement's discovery restriction.
  - `guard/publication-keeps-discovery-availability`
    - preserves discovery availability through record-entry
- Null-rooted classes retain class dispatch and managed prototype validation.
  - `guard/plain-prototype-requires-native-object`
    - recognizes null-rooted classes:
    - validates then on null-rooted managed prototypes:
- A failed managed method selection does not retain its prototype through the diagnostic stack.
  - `guard/managed-selection-releases-prototype`
    - checks mutation-failure-retention at stack limit 1000
- Completed receiver validation releases discarded working receivers and fresh invalid children.
  - `guard/receiver-validation-releases-inspected-value`
    - checks mutation-failure-retention at stack limit 1000
- Context discovery reuses a failed classification from ordinary preparation after checking native availability.
  - `guard/discovery-reuses-failed-classification`
    - reuses context discovery failures with diagnostic precedence: classification
- Staged or admitted category facts cannot bypass native authority's direct-availability check.
  - `guard/discovery-checks-native-availability`
    - reuses context discovery failures with diagnostic precedence: placement descriptor
    - does not infer native availability from admission
- Successful category facts survive for discovery but failed container preparation cannot admit the source.
  - `guard/failed-container-does-not-commit-category`
    - reuses context discovery failures with diagnostic precedence: managed shape
- Retained lazy failure diagnostics do not keep inspected prototypes or constructors alive.
  - `guard/classification-releases-prototype-inputs`
    - checks inspection-failure-retention at stack limit 1000
- Failed native discovery releases source and availability-walk bindings retained by Error stacks.
  - `guard/discovery-releases-inspection-inputs`
    - checks inspection-failure-retention at stack limit 1000
- One preparation reuses failed classification and container inspection across pending deliveries.
  - `guard/preparation-reuses-failed-inspections`
    - reuses failed inspection across preparation segments
- Pending preparation must not retain failed source identities through its failure history.
  - `guard/preparation-failure-history-is-weak`
    - checks completed-work-retention at stack limit 1000
- Completed preparation releases its history even while host keys and another diagnostic stay live.
  - `guard/preparation-releases-completed-failure-history`
    - checks completed-work-retention at stack limit 1000
- Unformatted classification Errors cannot retain the preparation walk's spent source capture.
  - `guard/preparation-releases-classification-input`
    - checks completed-work-retention at stack limit 1000
- Unformatted reflection Errors cannot retain the classifier's spent source capture.
  - `guard/classification-releases-source`
    - checks completed-work-retention at stack limit 1000
- Failed receiver validation cannot remove imported protection from retained host storage.
  - `guard/receiver-admission-is-transactional`
    - does not admit retained argument storage after failed receiver validation
- Successful receiver adoption protects newly stored exported arguments retained by the host, independently of result import.
  - `guard/receiver-adoption-protects-host-storage`
    - protects exported arguments after adoption: store-only
- Rejecting a non-primitive expression value must not import or snapshot its interior.
  - `guard/expression-rejects-before-reception`
    - rejects a native non-primitive before importing its descendants
- Settled original thenables cannot grant authority, independently of storage writeback.
  - `guard/context-discovery-respects-source-availability`
    - unavailable to discovery after settlement
- Publication establishes preparation and pending delivery authority.
  - `guard/published-input-is-prepared`
    - checks preparation-authority at stack limit 1000
- Existing overlays retain their producer, presence and recovery.
  - `guard/preparation-preserves-version-authority`
    - checks preparation-authority at stack limit 1000
- Native finalization rejects registered identities before marking state prepared.
  - `guard/receiver-rejects-registered-state`
    - checks result-contract at stack limit 1000
- Failed native mutation cannot certify fresh descendants.
  - `guard/failed-receiver-stays-unprepared`
    - does not certify fresh descendants
- Late validation retains receiver identity without retaining the receiver.
  - `guard/receiver-policy-is-weak`
    - checks receiver-identity at stack limit 1000

### Declaration and snapshot · Which categories and inspected sources can cross the boundary?

- A failed snapshot keeps its cause without retaining the rejected source's prototype.
  - `guard/snapshot-releases-prototype-inputs`
    - checks inspection-failure-retention at stack limit 1000
- Declaration failures preserve lazy diagnostics while releasing constructor and target bindings.
  - `guard/declaration-releases-inspection-inputs`
    - checks inspection-failure-retention at stack limit 1000
- A failed declaration's lazy stack cannot retain visited sources or uncommitted sibling declarations.
  - `guard/declaration-releases-staged-graph`
    - checks inspection-failure-retention at stack limit 1000
- Declaration validation failure cannot become healthy Error data after import.
  - `guard/declaration-validation-is-poison`
    - validation failure poisoned through import and host results
- Thrown declaration inspection failure remains poison through later graph boundaries.
  - `guard/declaration-reflection-is-poison`
    - reflection failure poisoned through import and host results
- An internal defect escaping valid contextless configuration remains a fatal diagnostic.
  - `guard/declaration-defects-are-fatal`
    - makes implementation defects fatal in classification and declarations
- Snapshots copy only managed categories and preserve opaque external leaves.
  - `guard/snapshot-preserves-external-categories`
    - receiving boundary contracts stable-receiving-categories
- Unformatted snapshot diagnostics must not retain spent source captures.
  - `guard/snapshot-clears-failed-captures`
    - checks completed-work-retention at stack limit 1000
- A failed raw snapshot key listing releases source facts, including its retained custom prototype, through an unformatted Error stack.
  - `guard/snapshot-keys-release-prototype-facts`
    - checks inspection-failure-retention at stack limit 1000

### Traversal and invocation · Which receiver capabilities or failures can reach a call?

- A snapshot path cannot step through a received fatal as ordinary Error data.
  - `guard/managed-path-observes-fatal`
    - fails on a fatal before consuming its suffix: mutable=true
- Managed scalar and Function leaves cannot expose native property namespaces.
  - `guard/managed-path-preserves-scalar-capabilities`
    - keeps managed leaf capabilities and presence across external paths
- Direct native prefixes hand scalar, String and Function values to ordinary language property semantics.
  - `guard/external-prefix-preserves-language-capabilities`
    - keeps direct external leaf capabilities
- A Function selected directly from an external property cannot become a native method receiver.
  - `guard/external-function-selection-keeps-language-category`
    - rejects direct external Function member selection
- Missing managed receivers remain distinct from present undefined receivers.
  - `guard/receiver-selection-keeps-presence`
    - preserves managed receiver selection through
- Completed result policies are collectible while their execution remains live.
  - `guard/receiver-policy-leaves-no-history`
    - checks receiver-identity at stack limit 1000
- Prepared interiors keep their producer and are never revalidated.
  - `guard/prepared-result-stop`
    - checks prepared-boundaries at stack limit 1000
- Exact native receiver results fail before the prepared-reference stop.
  - `guard/exact-receiver-result-restriction`
    - keeps completed external effects through result admission
- Fresh result references obey the same inert-storage rule as prepared data.
  - `guard/result-capabilities-stay-inert`
    - keeps completed external effects through result admission

## Shape, bounds and count producer

### Indexed extension and range · Which bounds and width decisions remain live?

- A committed fork index raises its width floor without installing an eager observer on each predecessor.
  - `guard/array-index-growth-projects-width`
    - bounds crop assembly when splice starts settle after their counts
- Small writes on large ordinary receivers follow the effective destination width.
  - `guard/array-range-uses-effective-width`
    - bounds endpoint splices and selected writes in Scatter
- Length results can settle after unused Array data and its publication destination are released.
  - `guard/array-width-releases-inactive-publication`
    - releases data held only for a numeric shape and protects outstanding data captures
- Shared backing extension preserves another owner's pending growth interval, including holes.
  - `guard/array-extension-respects-pending-growth`
    - ownership isolation across pending work isolates sibling extension from pending growth
    - ownership isolation across pending work preserves holes across overlapping growth reservations
- Length truncation includes projected canonical structural transitions in the discarded suffix while excluding ordinary pending payloads.
  - `guard/array-length-awaits-backing-transitions`
    - shared Array backing producers orders length truncation after shared structural transitions without waiting for ordinary payloads
- Cached logical Array length uses admitted representation metadata without repeating host prototype inspection.
  - `guard/backing-length-dispatch-uses-metadata`
    - supported reflection boundary sweeps reads cached Array length without re-probing an admitted Proxy prototype
- A private outcome cannot invalidate another Array's unchanged length frontier.
  - `guard/length-forks-invalidate-independently`
    - runtime boundary completion answers Array range and length questions without scanning unrelated fork outcomes
    - bounded graph ownership bounds reactivation and Array extension work
- Discarded Array sequences leave pending source registries, bounding notification work to live dependencies.
  - `guard/retired-length-sequences-unsubscribe`
    - bounded graph ownership bounds reactivation and Array extension work
- Unformatted Array length failures release the spent physical source binding.
  - `guard/array-length-read-releases-source`
    - checks array-view-failure-retention at stack limit 1000
- Creating a physical-coordinate producer performs no unused fallible length capture.
  - `guard/backing-producer-avoids-unused-length-read`
    - checks array-view-failure-retention at stack limit 1000
- Repeated queue growth does not retain an unbounded discarded backing prefix.
  - `guard/array-growth-bounds-discarded-prefix`
    - bounds physical storage across push/shift,
    - releases removed payloads while preserving retained views

### Splice and removal · Which exact or maximum length wakes a parked question?

- An already delivered count selects its concrete splice suffix during start settlement.
  - `guard/array-splice-reuses-delivered-count`
    - bounds crop assembly when splice starts settle after their counts
- A shrinking join uses the correlated total of its moving fringe and retained near side.
  - `guard/array-cut-preserves-common-width`
    - bounds shrinking widths with zero point readers on separate turns
- A positive count bounds surviving width while the splice start remains open.
  - `guard/array-count-refines-surviving-width`
    - publishes the guaranteed surviving width when a positive count arrives before start
- A count can refine its open splice without revisiting a whole history of undecided starts.
  - `guard/array-count-bounds-width-notifications`
    - bounds crop assembly when splice starts settle after their counts
    - bounds live reader work and releases completed readers behind a held control
- A fresh search uses its tightened ceiling even when no earlier reader subscribed.
  - `guard/array-undecided-cut-current-ceiling`
    - uses the current splice ceiling for a fresh backwards search with no earlier reader
- A known deletion contributes once while earlier and later splice starts remain open.
  - `guard/array-affine-cut-deletion`
    - bounds crop assembly when splice starts settle after their counts

### Search, preparation and conversion · Is the needed shape captured independently of discarded output?

- A deferred relative search bound captures its source length before releasing the receiver.
  - `guard/search-captures-required-shape-before-discard`
    - captures the relative bound's length before releasing the source
- A snapshot's known range can reject a call before identity assembly.
  - `guard/array-preparation-uses-captured-shape`
    - rejects with from snapshot shape before identity:
- Delivered length questions unregister from a still-open owner's release registry.
  - `guard/delivered-length-question-release`
    - unregisters delivered length questions while their owner remains open
- Deleted pending placements can leave independent growth; captured output waits for its own prefix.
  - `guard/captured-shape-completion`
    - finishes deleted growth independently:

### Flat expansion · Which count and capacity proof survive discarded work?

- The compact expansion measures the full finite depth before accepting its Array length.
  - `guard/flat-counts-expansion-capacity`
    - bounds finite expansion by captured structure and output
- A retained capacity Error cannot retain the completed successful placement capture.
  - `guard/flat-discards-capacity-poison`
    - checks flat-completion at stack limit 1000

## Presence and source selection

### Range, slice, splice · Which captured interval or end supplies the point?

- Constructing an interval partition can request an older interval without nesting its native call stack.
  - `guard/array-interval-range-depth`
    - bounds copied producers, leases and notifications through mixed Array histories
- A determined concat offset forwards historical readers through the shared point dispatcher.
  - `guard/array-point-resumes-through-shared-coordinate`
    - bounds retirement, layout assembly and historical point work on mixed edits
- Building a selected layout avoids rescanning an undecided child.
  - `guard/array-selected-layout-awaits-signal`
    - bounds retirement, layout assembly and historical point work on mixed edits
- A cropped export or cursor releases candidates outside its captured splice suffix.
  - `guard/array-crop-restricts-splice-operands`
    - releases excluded concat and splice children on every point route and cropped full reads
- Rear and mixed crops discard impossible source placements while preserving their original widths.
  - `guard/array-crop-restricts-rear-candidates`
    - releases excluded concat and splice children on every point route and cropped full reads
- Historical rear crops share the operand selection while its result is live.
  - `guard/array-crop-shares-live-rear-selection`
    - bounds crop assembly when splice starts settle after their counts
- Successive crops from opposite ends preserve their separate source coordinates.
  - `guard/array-crop-preserves-anchored-end`
    - preserves the source position through alternating end crops
- An earlier point read observes width exclusion before its possible source settles.
  - `guard/array-rear-read-observes-absence`
    - wakes an earlier rear read when the selected width excludes it
    - wakes a captured forward point when slice excludes it before concat settles
- An exhausted suffix exposes the old prefix end before the predecessor width settles.
  - `guard/array-cut-wakes-rear-point`
    - selects the surviving rear occurrence while the discarded tail stays open
- A selected slice retains a common run known from the other end of its predecessor.
  - `guard/array-slice-preserves-opposite-edge`
    - keeps the common occurrence of opposing slice bounds in either delivery order
- A known splice start restricts the data held by a front point before its count settles.
  - `guard/array-point-restricts-splice-suffix`
    - releases excluded concat and splice children on every point route
- A settled interior hole stays ready for every owner while its final layout is pending.
  - `guard/array-settled-hole-stays-absent`
    - keeps a selected splice hole ready for both backing owners during publication
- A growing predecessor can contribute every slot up to the deletion limit.
  - `guard/array-cut-keeps-possible-removals`
    - clips a splice against an open concat while its prefix and removed head are observed
- A removed slot can capture the clipped count before newer successor layouts are selected.
  - `guard/array-removal-captures-at-count`
    - bounds live reader work and releases completed readers behind a held control
- Exclusive point replacements avoid remapping unrelated Array placements.
  - `guard/array-range-bounds-point-work`
    - bounds repeated point replacements by the selected range

### copyWithin and fill · Which predecessor range and placement can reach the destination?

- Even a single touched destination can lose the captured source's sole Error.
  - `guard/array-copy-includes-single-destination`
    - keeps a single possible copy destination pending
- An earlier Error query consumes an excluded prefix when the target arrives.
  - `guard/array-copy-observes-excluded-prefix`
    - releases an earlier failure query and a captured marker prefix as copy bounds narrow
- A retained skip range can deliver its original markers after the target excludes that range.
  - `guard/array-copy-captures-excluded-range`
    - releases an earlier failure query and a captured marker prefix as copy bounds narrow
- An overlapping copy selects each source occurrence from the captured predecessor.
  - `guard/array-copy-within-reads-predecessor`
    - matches native copyWithin on both sides of mixed-sign coordinate crossings
- copyWithin captures overlapping source versions before its first selected write.
  - `guard/array-range-captures-overlapping-sources`
    - Array native equivalence matches owned in-place mutation

### Flat · Which positions and ancestry are traversable at this depth?

- Flattening respects the final consumed placement presence.
  - `guard/flat-filters-final-presence`
    - checks flat-completion at stack limit 1000
- Finite depths beyond exact subtraction preserve cycle residue after preceding edges.
  - `guard/flat-preserves-large-depth-residue`
    - preserves sparse cycle depth and source identity
    - bounds finite expansion by captured structure and output
- One newly revealed recursive edge expires every dependent projection before it can publish a width.
  - `guard/flat-expires-before-descent`
    - keeps published bounds valid when one of two pending roots reveals a cycle in mode 2
- An unlimited cached expansion respects the logical lineage of the current occurrence's ancestors.
  - `guard/flat-keeps-logical-ancestry`
    - uses the occurrence's logical ancestors only at unlimited depth in mode 2, depth=Infinity, write=false
- Finite flattening skips repeated descents through a single surviving child, including silent cycles and empty exit chains.
  - `guard/flat-skips-silent-cycle-laps`
    - bounds capture and expansion with normal control

### Sparse projection, copy and reversal · Which effective placements survive masking or densification?

- Merging captured overlays does not eagerly expand a bounded sparse range.
  - `guard/array-overlay-merge-streams`
    - bounded graph ownership verifies array-enumeration-work
- A dense physical remap reads stored values directly into the output without building and replaying a layout.
  - `guard/dense-array-copies-physical-placements`
    - bounded graph ownership verifies array-enumeration-work
- A bounded cursor credits a shared failed range without expanding its positions.
  - `guard/copy-skips-preserve-compressed-ranges`
    - credits a shared failed copy range in bounded work
- Reversing a borrowed physical prefix and a repeated tail does not enumerate the tail's occurrences.
  - `guard/dense-array-preserves-repeated-tail`
    - bounded graph ownership verifies array-enumeration-work
- A settled suffix of individual placements takes one traversal even when the copy discards its entire physical prefix.
  - `guard/dense-array-reads-terminal-slots-once`
    - bounded graph ownership verifies array-enumeration-work
- Physical absence cannot detach a local logical absence while a canonical backing producer remains underneath it.
  - `guard/array-backing-keeps-absence-mask`
    - shared Array backing producers keeps an entered deletion masked over a backing producer

## Guaranteed occurrence membership

### Cut and insertion · What can a search or bounded cursor select now?

- A data choice can expose an Error to a captured query at an unchanged width.
  - `guard/array-membership-wakes-on-selection`
    - wakes an earlier Error query when data selection settles at the same width
- Zero removed slots do not certify healthy old occurrences after a failed count.
  - `guard/array-failed-count-orders-occurrences`
    - separates a failed count's zero removal from the status of old occurrences
- An uncertain insertion preserves both extremes of a predecessor boundary's possible rank.
  - `guard/array-insertion-preserves-possible-rank`
    - keeps issued ranks and independent endpoint proofs
    - settles a range-filtered match
- A bounded reader includes an old occurrence only when every insertion position keeps it in range.
  - `guard/array-insertion-preserves-guaranteed-window`
    - waits for membership of an old Error when only the first slot survives overwrites

### Sort · Which occurrences participate exactly once?

- A provisional search report cannot count a sort marker twice.
  - `guard/array-sort-counts-unique-occurrences`
    - counts one permanent sort marker once across an unresolved capacity

### Flat, concat and repeated spans · Which occurrences survive at the current frontier?

- Queries skip a shared contribution until a placement can be proved to lie in the capture.
  - `guard/flat-bounds-open-membership`
    - waits for an Error that can move behind an override
    - bounds capture and expansion with normal control
- A captured placement shared through unequal branches stays compact at publication.
  - `guard/layout-counts-indirect-repeats`
    - counts the same placement reached through unequal layout branches
- A requested index follows the first operand once its membership becomes certain.
  - `guard/joined-point-follows-membership`
    - resumes on the first relevant discovery in mode 1, reverse=false

### Directional and ordered searches · Which run, candidate or terminal source can affect a match?

- Ordered searches consume known compact ranges before the entire sequence closes.
  - `guard/directional-search-uses-open-runs`
    - bounds capture and expansion with normal control
- Ordered search releases source on supported reflection failure.
  - `guard/ordered-search-releases-terminal-source`
    - checks array-reflection-release at stack limit 1000
- Ordered searches release consumed receiver storage while a terminal comparison remains pending.
  - `guard/terminal-search-source-release`
    - releases completed captures while returned Errors remain unformatted
- Capturing a bounded sparse range allocates no candidate key per hole.
  - `guard/bounded-array-candidates-stream`
    - bounded graph ownership verifies array-enumeration-work

## Payload availability

### Shared operands, reverse and copy · Which captured values can a reader still use?

- A released backing can establish the operand's surviving protection without walking its history.
  - `guard/array-operand-reader-proves-retention`
    - bounds retirement work across separately settled reversed splices
- A mirror retains the same operands as the original join.
  - `guard/array-mirror-shares-operands`
    - bounds retirement, layout assembly and historical point work on mixed edits
- A backing resumes one preservation claim when restoring multiple owners.
  - `guard/array-backing-first-owner-resumes`
    - releases a restored backing once when a contained alias re-enters it
- A sparse capture can finish when all selected spans are ready and an excluded suffix stays open.
  - `guard/array-capture-follows-masked-spans`
    - finishes captured sparse spans while the unmasked snapshot still depends on the count
- A retained point drops an excluded concat operand while the selected operand stays open.
  - `guard/array-point-releases-other-join-side`
    - releases excluded concat and splice children on every point route
- A count delivered after a point capture releases the excluded old child before start.
  - `guard/array-count-releases-excluded-point`
    - releases data held only for a numeric shape and protects outstanding data captures
- An empty removed result releases its source while capacity and start still gate publication.
  - `guard/array-empty-removal-releases-source`
    - releases data held only for a numeric shape and protects outstanding data captures
- Saved range-construction and invocation closures do not retain consumed entries through unformatted Error stacks.
  - `guard/array-range-releases-selected-values`
    - checks array-range-failure-retention at stack limit 1000
- A pending range decision preserves borrowed managed payloads before later commands mutate their source.
  - `guard/array-range-protects-unread-inputs`
    - protects a borrowed fill payload while range selection waits

### Cursor close · Which issued pull still owns a result?

- A closed cursor finishes its already-issued pull when the captured source becomes available.
  - `guard/cursor-close-preserves-issued-pull`
    - keeps an issued pull across a Complete interval handoff and cursor close

### Capture, lookup and delivery · Which selected root, payload or continuation is still needed?

- Discarded output releases identity keys and domains while required Error collection continues.
  - `guard/discarded-capture-releases-identities`
    - releases discarded capture identities before pending Error collection
- A pending snapshot key never applies managed ownership to raw host storage.
  - `guard/snapshot-key-leases-only-admitted-storage`
    - consumes a native key inside a mutable snapshot
- A pending key keeps its detached source protected until child selection establishes ordinary COW.
  - `guard/pending-key-preserves-selected-source`
    - hands a pending selection to its selected child and preserves intervening siblings
- Completed visible placement delivery releases its source version and consumer after handing off the captured value.
  - `guard/placement-delivery-releases-version`
    - checks placement-capture-failure-retention at stack limit 1000
- A resumed observation path releases its completed property value and version after traversal transfers their required use.
  - `guard/path-delivery-releases-captured-value`
    - checks placement-capture-failure-retention at stack limit 1000
- A saved delivery callback frame does not retain its completed subscription source and fulfillment graph.
  - `guard/thenable-continuation-releases-source`
    - checks deferred-validation-retention at stack limit 1000
- Failed then inspection retains its cause without retaining the inspected identity.
  - `guard/then-inspection-releases-input`
    - checks mutation-failure-retention at stack limit 1000
- Discarded output releases terminal roots while required poison collection remains pending.
  - `guard/discarded-capture-releases-roots`
    - checks discarded-argument-leaves at stack limit 1000
- Each completed raw delivery releases its capture independently of pending siblings.
  - `guard/property-delivery-releases-capture`
    - checks boundary-release at stack limit 1000
- A settled delivery releases its receiving callback and captured former source.
  - `guard/reception-releases-callback`
    - checks completed-work-retention at stack limit 1000
- Captured observations release their source Chain while required work remains pending.
  - `guard/observation-releases-source-owner`
    - runtime boundary completion releases completed captures while returned Errors remain unformatted
- Pending lookup callbacks retain exact versions rather than the spent root holder.
  - `guard/lookup-releases-root-capture`
    - checks call-selection-release at stack limit 1000
- Completed receiver capture releases original sources while arguments or receiver properties remain pending.
  - `guard/managed-capture-releases-source`
    - runtime boundary completion releases completed captures while returned Errors remain unformatted
- After synchronous capture, an observer retains pending descendants rather than their spent source.
  - `guard/observers-release-completed-source-captures`
    - bounded graph ownership verifies ownership-destinations
- A pending regional read permits retirement of the last owner's backing and still delivers its selected position.
  - `guard/regional-read-keeps-only-captured-version`
    - captured splice regions retires an unowned splice backing while a selected position is pending

### Concat · Which operand is borrowed, captured or released?

- A ready concat extends eligible backing without remapping the receiver prefix.
  - `guard/array-concat-shares-ready-prefix`
    - appends concat items to the receiver backing
- An open suffix or an occupied physical tail cannot force traversal of a shareable concat prefix.
  - `guard/array-concat-borrows-fixed-prefix`
    - keeps concat prefix work bounded in Scatter with a deferred suffix
    - shares a ready prefix when the physical tail belongs to a different view
- A join carries its selected inputs' copy-on-write protection to a retained derived range.
  - `guard/array-capture-preserves-concat-operands`
    - retains a fixed concat child while an earlier part is pending
- Failed Complete concat releases prepared parts while an independent argument still owes diagnostics.
  - `guard/array-concat-releases-prepared-parts`
    - a5cc176 targets the full assignment including receiverOrder, leaving only inputs unreleased.
    - checks array-validation-retention at stack limit 1000
- Concat argument capture releases its own source binding independently of the inner remap capture.
  - `guard/array-concat-releases-input-source`
    - checks array-remap-failure-retention at stack limit 1000

### Method preparation and conversion · Which source can still supply a result or diagnostic?

- Completed Array growth validation does not retain prepared payloads through saved finish frames.
  - `guard/array-validation-releases-prepared-arguments`
    - checks array-validation-retention at stack limit 1000
- A consumed with index releases its captured input while the bounds decision still waits.
  - `guard/array-with-releases-spent-index`
    - checks array-validation-retention at stack limit 1000
- A fresh inspection cause cannot retain the spent remap source through its per-placement callback.
  - `guard/array-remap-releases-inspection-source`
    - checks array-remap-failure-retention at stack limit 1000
- A late descriptor failure releases captured removed children while a removed sibling remains pending.
  - `guard/failed-splice-releases-removed-slots`
    - checks array-remap-failure-retention at stack limit 1000
- A completed Array invocation wrapper drops the callback argument retained by diagnostic stacks.
  - `guard/array-invocation-releases-arguments`
    - checks preparation-output-release at stack limit 1000
- Array key and descriptor failures release backing storage captured by reflection closures.
  - `guard/array-inspection-releases-backing`
    - checks mutation-failure-retention at stack limit 1000
- Logical conversion releases its consumed Array even when a nested conversion fails.
  - `guard/logical-conversion-releases-array`
    - checks mutation-failure-retention at stack limit 1000
- A failed conversion drops its success-only length question before required Error collection finishes.
  - `guard/failed-conversion-shape-release`
    - releases failed join shape before Error collection finishes:
- An argument's handoff protection outlives invocation input use until direct reception.
  - `guard/pending-arguments-complete-delivery`
    - invocation input ownership protects push payload delivery
- A closed, untransferred input stops root discovery while shared child settlement remains independent.
  - `guard/unused-arguments-stop-preparation`
    - invocation input ownership abandons pending roots after unused
    - invocation input ownership abandons pending fill payloads for empty ranges
- Successful invocation transfers pending payload preparation before closing its work.
  - `guard/published-arguments-outlive-invocation`
    - invocation input ownership protects push payload delivery
- Failed synchronous Array extension releases its source, backing and population callback.
  - `guard/array-extension-releases-staged-sources`
    - checks array-view-failure-retention at stack limit 1000
- Failed push and concat release their success-only prepared suffix while unformatted poison survives.
  - `guard/array-append-releases-prepared-suffix`
    - checks array-view-failure-retention at stack limit 1000

### Sort · Does a comparison or later result still need the argument?

- Discarded sort output and unformatted diagnostics cannot retain a spent comparator closure.
  - `guard/sort-releases-terminal-comparator`
    - checks preparation-output-release at stack limit 1000
- A known poison candidate needs no comparator even while the remaining candidate count is pending.
  - `guard/sort-releases-impossible-comparator`
    - checks preparation-output-release at stack limit 1000

### Managed and external calls · When is an input, single use or staged output spent?

- Completed receiver validation releases its traversal scratch.
  - `guard/receiver-releases-entries`
    - checks terminal-release at stack limit 1000
- Terminal invocation drops spent native inputs and working storage.
  - `guard/invocation-releases-completed-captures`
    - checks terminal-release at stack limit 1000
- Managed invocation releases exported arguments when native invocation returns, independently of pending direct result and receiver finalization.
  - `guard/managed-invocation-releases-prepared-arguments`
    - checks preparation-output-release at stack limit 1000
- Completed external invocation and selection release callable and exported arguments.
  - `guard/external-call-releases-inputs`
    - checks call-selection-release at stack limit 1000
- Receiver access ends after direct result handling, including failed selection.
  - `guard/external-call-releases-receiver`
    - checks call-selection-release at stack limit 1000
- Fresh native Error frames do not retain the runtime action inputs.
  - `guard/native-action-releases-inputs`
    - checks boundary-release at stack limit 1000
- Capture does not leave an input Array as the native receiver of an Error frame.
  - `guard/capture-avoids-native-map-receiver`
    - checks array-reflection-release at stack limit 1000
- Immediate mutation action drops its consumed value after capture.
  - `guard/transform-action-releases-value`
    - checks public-surface-release at stack limit 1000
- Source access ends before identity-only result completion.
  - `guard/external-access-ends-with-effect`
    - checks external-owner-release at stack limit 1000
- Completed external effects release route and selected authority.
  - `guard/external-route-ends-with-effect`
    - checks external-owner-release at stack limit 1000
- External readiness drops source and authority on every exit, including repair.
  - `guard/external-readiness-releases-captures`
    - checks external-owner-release at stack limit 1000
- Native constructor Error frames retain no initialized holder.
  - `guard/constructor-does-not-retain-holder`
    - checks registration-release at stack limit 1000
- Constructor input is released after its receiving transition.
  - `guard/constructor-releases-input`
    - checks registration-release at stack limit 1000
- Ordinary and expression boundaries release issued input captures.
  - `guard/public-operation-releases-inputs`
    - checks public-surface-release at stack limit 1000
- Managed-result boundaries release issued input captures independently of delivery leases.
  - `guard/public-managed-operation-releases-inputs`
    - checks public-surface-release at stack limit 1000
- Receiver failure releases successful argument records while required Error collection remains pending.
  - `guard/managed-preparation-discards-all-output`
    - runtime boundary completion releases completed captures while returned Errors remain unformatted

### Flat · Which captured Array, path or pending child is still reachable?

- Flat releases the Array after cycle determination and capture.
  - `guard/flat-releases-array`
    - checks array-reflection-release at stack limit 1000
- Failed flat preparation releases nested output while required sibling discovery remains pending.
  - `guard/flat-discards-nested-output`
    - checks flat-completion at stack limit 1000
- Array aliases share physical capture across finite and unlimited depth requests.
  - `guard/flat-shares-finite-dag-capture`
    - bounds capture and expansion with normal control
- A failed finite cycle releases resolved inputs while another required value is pending.
  - `guard/flat-releases-finite-cycle-input`
    - checks completed-work-retention at stack limit 1000
- The flat evaluator shares the current expansion of a nested Array across depths and active paths.
  - `guard/flat-shares-open-depths`
    - bounds capture and expansion with normal control
- A failed complete regional result releases successful data held by an aliased projection.
  - `guard/flat-releases-deferred-captures`
    - checks flat-completion at stack limit 1000

### Handoff, invocation and retention · Which writer or subscriber still needs protection?

- A fresh ready output keeps a delivery lease until the next receiving command.
  - `guard/ready-delivery-holds`
    - ArrayView preserves captured Promise values across derived bounds and later writes
- The next receiving command or fallback releases earlier ready holds.
  - `guard/ready-delivery-expires`
    - toReversed finishes presence before pending element data
- Only a ready lookup still held by its source skips the delivery lease.
  - `guard/only-source-held-lookups-skip-hold`
    - ArrayView preserves captured Promise values across derived bounds and later writes
- Pending delivery releases only after the outward Promise's direct reactions run.
  - `guard/pending-delivery-outlives-reactions`
    - root promises preserves pending handoff through direct reactions:
- A pending capture protects the value its version publishes.
  - `guard/captures-retain-published-value`
    - entry structural publication at protects an ordinary pending element before a queued mutation can use it
- A capture held across a pending continuation is not released when subscription returns.
  - `guard/captures-outlive-subscription`
    - entry structural publication at protects an ordinary pending element before a queued mutation can use it
- A resumed path writer releases its own capture after transfer to a live destination, before deciding to copy.
  - `guard/resumed-writer-releases-own-capture`
    - a5cc176 removed a title that matched no test. Keep the Promise length witness.
    - path assignment retains a Promise length payload after its object receiver resolves
- A prepared mutation receiver stays active until publication across producer reactions.
  - `guard/mutation-outcome-holds-receiver`
    - bounded graph ownership bounds reactivation and Array extension work
- The selected receiver is protected before argument preparation can wait.
  - `guard/receiver-leased-before-arguments`
    - lastIndexOf excludes later replacements and growth from an unsuccessful search
- Inputs a pending observation still reads stay leased until its result.
  - `guard/arguments-held-through-pending-use`
    - lastIndexOf excludes later replacements and growth from an unsuccessful search

## Status and structural Error membership

### Splice and removal · Which selected positions or scopes owe failure?

- A positional failure covers only old slots present inside its final width.
  - `guard/array-cut-flags-only-surviving-slots`
    - publishes a positional failure only inside the final splice width
    - keeps a failed concat operand within its selected width after indexed growth
- A failed Stream insertion preserves its obstruction on the old positions.
  - `guard/array-cut-preserves-failed-start`
    - replays the failed-start trace through the producer and every receiving mode
- A failed Complete deletion closes its whole scope before a cursor or dependent write can use it.
  - `guard/array-cut-preserves-complete-failure`
    - checks broad and disjoint effects while splice is held and after repair

### copyWithin and fill · Which errors survive a partial overwrite?

- Guaranteed structural markers remain observable before the source layout is complete.
  - `guard/array-copy-observes-surviving-markers`
    - recognizes uniform holes and structural markers across an undecided copy
- A prior graph query sees a proved failure while another copy control is still pending.
  - `guard/copy-bounds-wake-earlier-failure-queries`
    - releases an earlier failure query and a captured marker prefix

### Historical metadata · Which issued status is still required and by whom?

- Repeated queries reuse verified-empty metadata instead of rescanning settled child topology.
  - `guard/metadata-collapses-healthy-query-versions`
    - bounds pending selection work and releases completed history
- Closed metadata work drops its pending collector closure while shared native publication remains unfinished.
  - `guard/metadata-consumer-releases-continuation`
    - external-owner-release
- Metadata source access ends before independent result waits and retained unformatted compound preflight Errors.
  - `guard/metadata-capture-releases-historical-state`
    - external-owner-release
- Historical queries wait through forwarding-only changes without repeatedly waking and resubscribing.
  - `guard/metadata-signals-skip-forwarding-steps`
    - bounds pending selection work and releases completed history
- Metadata consumers retain their issuance view across later reset and native publication.
  - `guard/metadata-captures-issuance-view`
    - preserves a pending descendant failure across parent repair
- Equivalent metadata versions merge without repeatedly moving an established historical-consumer group.
  - `guard/metadata-merges-weighted-representatives`
    - bounds pending selection work and releases completed history
- Publishing a metadata version completes its already selected component futures.
  - `guard/metadata-publishes-selected-components`
    - preserves a pending descendant failure across parent repair
    - bounds pending selection work and releases completed history

### Generated Array program · Does the final query check the whole status?

- A healthy final Array must complete its Error query before the generated replay can pass.
  - `guard/array-model-requires-final-error-query`
    - matches an Array slot model across entries, failures, structure, and observation routes

### Reception, query and status · Which cause, Boolean or local failure can be observed?

- Queries import selected observation-only external data while leaving mutable scopes metadata-only.
  - `guard/query-receives-external-properties`
    - queries received external property data
    - establishes imported protection through
- Pending queries retain received graph captures, not the spent external source.
  - `guard/query-releases-received-external-source`
    - checks completed-work-retention at stack limit 1000
- Unattributed poison acquires its receiving operation's source without changing the shared diagnostic.
  - `guard/poison-reception-supplies-source`
    - unattributed poison reception attributes
    - attributes independent uses without arrival-order
- A mixed-source group may lack a group context without having any unattributed leaves.
  - `guard/compound-reception-preserves-sources`
    - attributes only unsourced compound leaves and preserves existing producers
- Failed category inspection cannot silently admit an external identity.
  - `guard/classification-failure-is-poison`
    - returns poison through import
    - keeps import failure at the child
- Poison and recoverable inspection failure both prove true, independent of arrival order.
  - `guard/has-error-keeps-boolean-outcome`
    - hasError returns true for poison or inspection failure
- Native Error data has opaque external semantics, not poison semantics.
  - `guard/native-error-data-is-healthy`
    - receiving boundary contracts native-error-data
- An unreadable child shape does not discard healthy siblings or their deliveries.
  - `guard/structural-poison-stays-local`
    - receiving boundary contracts receiving-branch-poison
- Error deduplication preserves the exact sources used by compound diagnostics.
  - `guard/error-source-preserves-signed-zero`
    - keeps exact primitive sources in query/export: signed zero
- Competing import routes cannot choose a stored Error's kind.
  - `guard/stored-error-kind-is-boundary-independent`
    - gives stored Errors one kind through method results and prepared property references
- A guaranteed virtual slot answers hasError while getErrors awaits its actual cause.
  - `guard/query-recognizes-guaranteed-virtual-error`
    - proves a cropped virtual slot obstructed with its original cause still undecided

### Search and repeated slots · Which effective statuses or shared diagnostics are reached?

- Any-match searches wait once for the status shared by a whole contribution.
  - `guard/search-groups-shared-status`
    - bounds capture and expansion with normal control
- An enclosing join reuses the positional failure already applied to a shared subtree.
  - `guard/layout-shares-repeated-flags`
    - bounds capture and expansion with normal control
- An ordered skip batch flags a Complete output with the cause at its first position.
  - `guard/complete-skips-preserve-first-cause`
    - publishes skipped positions in order across output modes: repeated
- Output repair preserves the visible cause of a skipped position discovered beyond an open prefix.
  - `guard/skipped-status-becomes-permanent-output`
    - keeps a skipped slot's visible cause after output repair

### Counter projection and retirement · Which active owner needs a summary or counter edge?

- A retired parent leaves no optional counter link on its surviving children.
  - `guard/retirement-unlinks-counter-children`
    - pop handles failure at each source reflection without losing recovery
- Retired nodes lose counter summaries and cycle cuts, which no longer receive updates.
  - `guard/retirement-drops-summaries`
    - ArrayView preserves captured Promise values across derived bounds and later writes
- When a pending Array selection proves absent, its counter projection ends with the backing placement.
  - `guard/regional-hole-releases-counter-projection`
    - releases an indexed splice position when its captured source proves to be a hole
- Retiring an indexed Array owner removes both sides of its canonical producer counter membership without retaining that owner through a live backing.
  - `guard/retirement-detaches-backing-counter-memberships`
    - retires only the departed indexed projection before late shared settlement
    - bounded graph ownership verifies ownership-destinations
- A queued owner-local mutation replaces the optional counter subscription to its canonical backing producer.
  - `guard/mutation-version-detaches-backing-index`
    - shared Array backing producers detaches indexed backing consumers when a queued nested mutation installs its own version
- Shared producer counter dispatch must not reflect on a user-controlled owner's prototype.
  - `guard/backing-counter-dispatch-uses-metadata`
    - supported reflection boundary sweeps flat keeps reflection failure recoverable across pending inputs
    - supported reflection boundary sweeps concat keeps reflection failure recoverable across pending inputs

### Status, repair and capture · What does a reader see before and after correction?

- Repair-and-call consumes the restored placement before receiver dispatch and baseline protection; standalone repair does not wait for that value.
  - `guard/repair-call-consumes-recovery`
    - consumes restored receivers in issue order: plain static, native
    - protects the restored Array baseline: fill, ordered fulfilled
- A call after repair still propagates ordinary Error data without creating path status.
  - `guard/restored-blocker-preserves-recovery`
    - repair-and-call without status preserves no-op identity: Error=true
- Complete captures preserve own status independently of data.
  - `guard/capture-preserves-own-status`
    - clears repeated status once without consuming the payload
- Repair clears only selected external own status.
  - `guard/external-repair-preserves-children`
    - clears external own status without undoing effects or clearing descendants
- Repair publishes cleared status over the same data.
  - `guard/repair-clears-own-status`
    - clears repeated status once without consuming the payload
- Repeated status changes retain bounded unfinished payload work.
  - `guard/status-reuses-payload-delivery`
    - bounds repeated status changes over one unresolved payload
- Creating metadata-only failure precedes later sibling creation.
  - `guard/status-creation-retains-record-order`
    - orders an absent flagged record placement before a later sibling
- Replacing a flagged absent property preserves its visible insertion order under broader scopes.
  - `guard/status-replacement-retains-record-order`
    - keeps flagged property order when replaced: scope=0
- Repair selection failure returns its Error without poisoning healthy data.
  - `guard/repair-preserves-failed-prefix`
    - failed repair preserves healthy data:

## Prescribed writes and direct completion

### Backing activation and retirement · Which live owner must protect the source?

- Retirement can reach a surviving owner across an unresolved operand history.
  - `guard/array-retirement-ancestor-shortcut`
    - bounds retirement, layout assembly and historical point work on mixed edits
- An orphan cycle retires when the remaining operand uses all come from the graph itself.
  - `guard/array-shared-operand-cycle-retires`
    - retires a shared operand cycle when its last holder or independent reader leaves

### Entry, mutation and publication · Which scope, version and causal result are committed?

- Nested entry cannot turn a computed ancestor into static native authority.
  - `guard/entry-preserves-ancestor-provenance`
    - preserves ancestor provenance through nested entry anchors:
- A new path failure preserves the selected placement's repair baseline across a key wait.
  - `guard/pending-key-preserves-recovery-baseline`
    - preserves a failed-key repair baseline: native
    - keeps Promise-key outcomes invariant across delivery
- A selection gate publishes the selected placement without inheriting its own unfinished transition.
  - `guard/selection-gate-publishes-new-version`
    - publishes a deferred length through a resolved root and a later-selected key
- Repair-and-call can poison a previously healthy external scope without settlement timing changing later dispatch.
  - `guard/repair-call-publishes-new-own-poison`
    - publishes repair-and-call after healthy
- Independent result rejection does not poison successful native mutation.
  - `guard/result-admission-keeps-receiver-effect`
    - preserves valid native mutation when independent result admission fails
- Rejected method selection needs no output alias partition.
  - `guard/selection-precedes-output-identity`
    - rejects selection before output identity waits
- A failed managed prefix on an external mutation separates each ancestor identity.
  - `guard/external-failure-captures-ancestors`
    - separates ancestors when external selection writes back failure:
- Nested Array no-ops preserve every affected ancestor identity.
  - `guard/nonwriting-array-ancestor-identity`
    - preserves ancestor identity for nested nonwriting
- Adoption retains an outcome that completed after it was captured but before it was recorded.
  - `guard/completed-publication-adoption`
    - bounded graph ownership verifies identity-work
- A no-op producer whose gated publication commits poison is an effective command.
  - `guard/failed-gated-noop-is-effective`
    - failed equal assignment that publishes poison is effective
- Entry completion that fails to publish its value separates ancestor identity.
  - `guard/failed-entry-publication-is-effective`
    - counts failed entry completion as an identity write
- Consuming already-poisoned scope data publishes nothing.
  - `guard/existing-poison-blocks-publication`
    - preserves identity when existing poison blocks
- A detached queued writer cannot use another owner's sole placement as mutation permission.
  - `guard/displaced-writers-retain-capture`
    - protects the only remaining owner when a displaced writer receives its child
- Supported publication failure after key-order readiness remains recoverable at the selected scope.
  - `guard/deferred-assignment-keeps-publication-boundary`
    - preserves scoped failure after waiting for key order:

### Range overwrite · Does a prescribed write advance identity independently of equality?

- An in-place range write advances the receiver identity already captured by pending searches, even for an equal-value write.
  - `guard/array-range-publishes-write-identity`
    - publishes fill(9,0,1) identity to a pending includes
    - publishes copyWithin(1,0,1) identity to a pending includes
- Mutating reverse preserves identity when all visible data is in the unpaired center.
  - `guard/dense-reverse-requires-a-moved-placement`
    - uses logical presence when reversing a dense backing with masked slots

### Storage publication · Are destinations updated, forwarded or detached at last use?

- Lazy external Error stacks do not retain a spent storage preparation record and its baseline descriptor.
  - `guard/storage-commit-drops-descriptor-receiver`
    - checks array-range-failure-retention at stack limit 1000
- Representation copies share captured pending delivery instead of retaining a subscription chain per historical copy.
  - `guard/copies-share-captured-delivery`
    - bounds live capture and subscription history through remapping and COW
- Retired owners leave shared pending delivery's live destination set without waiting for settlement.
  - `guard/retirement-releases-copy-destinations`
    - bounds live capture and subscription history through remapping and COW
- Native write and deletion failures release receivers and exported input copies at last use.
  - `guard/native-property-change-releases-inputs`
    - checks mutation-failure-retention at stack limit 1000
- An assignment callback retains its export only until delivery has been registered.
  - `guard/assignment-releases-exported-input`
    - checks mutation-failure-retention at stack limit 1000
- A failed physical language write does not retain its target or discarded payload in an inspection closure.
  - `guard/storage-write-releases-captured-values`
    - checks mutation-failure-retention at stack limit 1000
- Completed storage commits release their destination list and prepared placement after success or failure.
  - `guard/storage-commit-releases-destinations`
    - checks mutation-failure-retention at stack limit 1000
- A refused optional physical cache write preserves the prepared logical value and producer.
  - `guard/optional-storage-failure-preserves-publication`
    - checks preparation-authority at stack limit 1000
- A refused required physical write publishes its failure before any successful logical change.
  - `guard/required-storage-failure-precedes-publication`
    - preserves recovery through actual physical refusal and late shared settlement
- Publication failure retains its poison without retaining the discarded successful placement.
  - `guard/mutation-publication-releases-placement`
    - checks mutation-failure-retention at stack limit 1000
- An independent removed-value result cannot retain the source Chain after mutation publication.
  - `guard/publication-releases-source-owner`
    - runtime boundary completion releases completed captures while returned Errors remain unformatted
- A retired container loses publication authority; late settlement updates only its captured version.
  - `guard/retirement-detaches-destination`
    - Array native equivalence matches rejected Promise element observation
    - bounded graph ownership bounds reactivation and Array extension work
- A canonical producer writes its authorized physical coordinate even when pending logical growth has not extended the storage cache.
  - `guard/backing-producer-writes-authorized-slot`
    - uses the authorized physical coordinate of a backing producer before growth
- Logical publication distinguishes backing storage from ordinary parents without another host prototype probe.
  - `guard/backing-publication-dispatch-uses-metadata`
    - supported reflection boundary sweeps uses admitted metadata for Proxy parent and pending-counter bookkeeping
- A copied unfinished mutation publishes its resulting own status.
  - `guard/copied-mutation-publishes-status`
    - preserves queued failure status through an Array copy
- Already-delivered copied payloads preserve the destination placement's established order.
  - `guard/ready-copied-payload-keeps-destination-order`
    - keeps record order when pending replacement follows entry: ordered

### Import, lease and re-entry · Which relationships and authorities must be restored?

- Cached reception restores maintained relationships before a consumer builds optional indexes, so retirement cannot leave an indexed parent over an unindexed child.
  - `guard/receiving-restores-retired-topology`
    - re-enters retired external-property query data without stale indexes:
- Property reception establishes managed preparation and protection under the common category rule.
  - `guard/property-reception-prepares-managed-state`
    - keeps managed child access stable after property reception
- A lease on a retired cached graph restores its borrowed descendants' protection before later work.
  - `guard/leased-input-restores-relationships`
    - import collects private non-extensible values from detached versions

### Invocation, gate and outward return · Which command, guard or rejection still owes completion?

- Direct rejection performs the same last-use cleanup as fulfillment.
  - `guard/rejection-uses-terminal-completion`
    - checks terminal-release at stack limit 1000
- Reconstruction finishes before obsolete mutation captures are dropped.
  - `guard/mutation-path-releases-outcome`
    - checks public-surface-release at stack limit 1000
- Completed mutation walks release their root and selection closures.
  - `guard/mutation-path-releases-roots`
    - checks public-surface-release at stack limit 1000
- Published private mutation scopes release selection state and holders.
  - `guard/mutation-selection-releases-captures`
    - checks external-owner-release at stack limit 1000
- Completed entries drop their gate capture after holder publication.
  - `guard/entry-releases-completed-gate`
    - checks public-surface-release at stack limit 1000
- Mutation paths cannot modify borrowed argument ancestors before capturing them.
  - `guard/mutation-calls-capture-inputs-before-walk`
    - invocation input ownership captures an ancestor before the
    - invocation input ownership releases provisional inputs after
- Each pending outward result rejects immediately when its execution fails, including identity-only waits.
  - `guard/pending-result-registers-fatal-rejection`
    - rejects only pending identity consumers on fatality through supported publication:
- An internal defect during final outward processing fails the execution and every pending result.
  - `guard/outward-completion-is-guarded`
    - fatal execution guards final outward completion until settlement
- The affected outward result remains registered while final processing can still fail.
  - `guard/outward-registration-lasts-until-settlement`
    - fatal execution guards final outward completion until settlement
- Settled outward results leave no fatal-rejector history while their execution remains live; pending results keep their rejection obligation.
  - `guard/settled-results-release-fatal-registration`
    - checks outward-registration-release at stack limit 1000
- Managed selection completes before a native call can hold its independent result open.
  - `guard/native-result-does-not-extend-managed-publication`
    - identity completion at managed publication separates native result delivery: mutation=true, never, write=false

### Capture and comparison · Which identity or pending partition can still affect equality?

- Equal identity does not skip required representation inspection.
  - `guard/capture-inspects-every-representation`
    - finishes Error collection after representation failure
- Native output cannot publish uncertain aliases.
  - `guard/capture-waits-for-partition`
    - waits only for aliases
    - selects recaptured snapshots while preserving an earlier output:
- A pending same-lineage comparison is not a proved Array cycle.
  - `guard/pending-cycle-comparison`
    - resolves same-lineage cycle checks
- A closed comparison is removed from each pending endpoint, without waiting for publication.
  - `guard/closed-comparison-detaches-both-endpoints`
    - bounded graph ownership verifies identity-work
- Identity consumers key by captured generation, not by address.
  - `guard/captures-use-generation-tokens`
    - ownership isolation across pending work preserves cyclic aliases and captured search generations across both owners
    - bounded graph ownership distinguishes export generations after an effective entry
    - cross-boundary histories preserves cached graph generations, aliases, and ordered effects across readiness schedules
- Mutation captures affected path occurrences before exposing their unfinished views.
  - `guard/path-writes-advance-generation`
    - bounded graph ownership distinguishes exported generations before a pending mutation reaches its target
- Entry exposes a pending future before its callback can publish.
  - `guard/entry-reserves-future-identity`
    - bounded graph ownership distinguishes a retained generation from an unfinished effective entry in includes, ordered=false
    - bounded graph ownership keeps before/after entry export captures distinct until delayed effects finish
- Entry captures every reached ancestor before selecting its placement.
  - `guard/entry-captures-ancestor-identity`
    - bounded graph ownership advances affected ancestor identities for a nested entry publication
- A completed nonpublishing command preserves its predecessor identity.
  - `guard/nonpublication-forwards-identity`
    - entry identity conformance N1 preserves identity after empty entry: ready, export
- Ready remap contents do not prove identity while removed destination presence is undecided.
  - `guard/capture-completes-removed-presence-identity`
    - write-based identity conformance removal of undecided presence keeps value access independent: create=false, nested=false
- An independently returned nested entry contributes to enclosing identity before its outcome is known.
  - `guard/nested-publication-registers-before-close`
    - write-based identity conformance keeps enclosing identity pending for an independently returned nested entry: publishes=true
- Available primitive/object comparisons are unequal before object publication completes.
  - `guard/primitive-search-does-not-wait-for-identity`
    - identity completion at managed publication decides available primitive searches: indexOf, backwards=false, matched=true
- Unrelated identity lineages never require publication completion to compare unequal.
  - `guard/lineage-rejects-unrelated-identities`
    - identity lineage completion rejects unrelated identities
- Assembly finishes when its captured keys merge, even while their common outcome remains pending.
  - `guard/captured-partition-can-merge-before-settlement`
    - finishes a captured partition when its keys merge into an unfinished predecessor

### Entry discovery and close · Which private or published effects have finished?

- Optional discovery fallback excludes its private anchor from public ancestor futures.
  - `guard/entry-discovery-private-anchor`
    - keeps entry usable after each fallible discovery read
- Nested holders reuse structural preparation without a recursive history walk at each completion.
  - `guard/entry-structure-shares-preparation`
    - bounded graph ownership verifies entry-history-work
- Completing a nested holder cannot finish its enclosing placement's growth reservation.
  - `guard/entry-structure-completion-owner`
    - keeps the enclosing growth reservation after a nested empty entry
- Required write-through across deep entry history does not consume the JavaScript stack.
  - `guard/entry-storage-walk-is-iterative`
    - bounded graph ownership verifies entry-history-work
- Selecting an external entry completes its nonpublishing managed contribution.
  - `guard/external-entry-finishes-managed-identity`
    - finishes managed identity after an external-scope entry:

### Ownership and retirement · Which roots, children, pins or aliases keep an owner active?

- Unreachable regions retire at the end of their graph transition.
  - `guard/retirement-runs`
    - import releases an imported ancestor while preserving its retained child and pending publication
    - bounded graph ownership protects pending delivery through then
- Chain holders and unfinished writers keep their regions alive.
  - `guard/pins-are-liveness-roots`
    - Array native equivalence matches shared-ancestor copy-on-write
- Array backing storage stays live while a registered logical owner uses it.
  - `guard/backing-owners-retain`
    - Array native equivalence matches observation
- Activated topology that never gains a hold, such as delivery into a retired destination, still retires.
  - `guard/activation-is-candidate`
    - bounded graph ownership retires fresh delivery into an already retired destination
- A retired parent leaves no reverse link on its surviving children.
  - `guard/retirement-unlinks-children`
    - Array native equivalence matches aliased nested elements mutation
- A retired Array owner leaves the backing registry, restoring storage eligibility for others.
  - `guard/retirement-unregisters-backing-owner`
    - Array native equivalence matches owned in-place mutation
- Releasing a private holder ends its pin.
  - `guard/holder-release-unpins`
    - bounded graph ownership retires queued mutation and inspection-failure graphs
- An unfinished gate or mutation version keeps its owner alive until publication.
  - `guard/writers-pin-destination`
    - bounded graph ownership preserves detached writer descendants through a cycle
- Failed gate preparation acquires no writer ownership and cannot prevent retirement.
  - `guard/gate-pin-after-preparation`
    - bounded graph ownership retires Arrays and cyclic descendants after failed entry preparation
- Failed queued-mutation preparation acquires no writer ownership and cannot prevent retirement.
  - `guard/mutation-version-pin-after-preparation`
    - bounded graph ownership retires Arrays and cyclic descendants after failed queued mutation preparation
- A pending capture retains its selected Array when a later parent write resumes before destination publication.
  - `guard/captured-gate-protects-published-value`
    - protects a captured Array between source publication and destination delivery
- Parent projection distinguishes internal backing records without reflecting on ordinary admitted parent identities.
  - `guard/backing-parent-dispatch-uses-metadata`
    - supported reflection boundary sweeps uses admitted metadata for Proxy parent and pending-counter bookkeeping
- A value with two incoming placements is copied before a write through either.
  - `guard/second-parent-forces-copy`
    - Array native equivalence matches shared-ancestor copy-on-write
- A write to a physical slot another Array owner covers copies first.
  - `guard/shared-storage-forces-copy`
    - captured Array length knowledge preserves shared backing without a physical tail
- An exclusive in-range view write reuses its backing (work bound, not isolation).
  - `guard/sole-owner-writes-in-place`
    - bounded graph ownership verifies array-point-work
- Sharing storage fixes the source's logical length so later physical growth is not exposed to it.
  - `guard/derivation-freezes-source-range`
    - preserves source length when a shared slice is extended
- Imported Array storage is never extended, and is rejected before host reflection.
  - `guard/imported-storage-not-extended`
    - bounded graph ownership rejects imported Array storage reuse before probing extensibility

### Snapshot and materialization · Which result identities and partition boundaries are authoritative?

- Observation representation copies keep their captured logical identity.
  - `guard/materialization-preserves-identity`
    - native observation representation identity preserves identity:
- Detached snapshots remain distinct from their managed sources, independent of admission timing.
  - `guard/snapshot-renews-identity-domains`
    - keeps snapshot identities fresh regardless of source admission:
- Copying a graph containing independent snapshots never merges their shared mutation cells.
  - `guard/snapshot-preserves-incoming-domain-distinctions`
    - preserves independent snapshot identities through repeated recapture:
    - selects recaptured snapshots while preserving an earlier output:
- Managed access completes when its required values are ready, independently of unrelated aliases.
  - `guard/managed-snapshot-does-not-wait-for-partition`
    - finishes determined Array results before unrelated aliases:
    - selects managed objects before native alias assembly:
    - selects recaptured snapshots while preserving an earlier output:
- Snapshot assembly preserves shared logical identities across distinct managed representations.
  - `guard/snapshot-canonical-managed-identities`
    - snapshot canonical identity preserves original/observation-copy aliases and cycles:
- Snapshot identity completion cannot block later native work needed by an earlier managed publication.
  - `guard/snapshot-ends-native-access-before-identity`
    - snapshot canonical identity waits only for aliases and releases native access:

### Delete and assign · Does presence require a write or a dependency on a prior writer?

- A pending placement gate does not establish that deletion publishes a write.
  - `guard/deletion-uses-settled-presence`
    - publication partitions across command sequences models writes: Array=false, present=false, imported=false, nested=false
- Only the deletion identity decision depends on preceding presence.
  - `guard/deletion-does-not-gate-unrelated-values`
    - deletion value progress releases the scope while identity presence is pending: present=true, nested=false
- An absent mutation scope is still a broken prefix when deletion targets a descendant.
  - `guard/deletion-shortcut-requires-final-target`
    - scope placement and record order does not treat an absent deletion prefix as its target: pending=false, nested=false, scope=2
- A replacement carries its ordered predecessor's presence and insertion position, not a copied physical slot.
  - `guard/nested-assignment-uses-destination-order`
    - scope placement and record order preserves insertion order after an entered key: imported=false, nested=false, scope=0, delete
- A copied gate can resolve absence synchronously before its value delivery advances the copy.
  - `guard/copied-completed-absence-is-not-a-write`
    - deletes an absent completed transition before copied value delivery:
