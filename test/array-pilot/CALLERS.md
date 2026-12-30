# Mode argument callers

Run `node test/array-pilot/callers.mjs --table` at the same revision. Without the flag the JSON also lists defaulted calls, the argument expressions and the mode, skip and marker references.

The [coordinated change](../../docs/array-engine-architecture.md#cursor-and-view-selection) removes the mode argument, including explicit `undefined` before a dynamic boundary. Preserve `mutationAccessTree`, `firstDynamicSegment` and `bindingContext`. Lines are for review, one entry per parsed call. Embedded JavaScript needs a separate pass. The incumbent harness keeps its original arguments when replaying a historical checkout.

| File | Chain | ContextChain | chainFromPlacement | capturePath | Embedded candidates |
| --- | --- | --- | --- | --- | --- |
| [src/enter.js](../../src/enter.js) | — | — | 99 | — | — |
| [src/index.js](../../src/index.js) | — | — | — | 47 | — |
| [src/iterate.js](../../src/iterate.js) | — | — | 175 | — | — |
| [src/observations.js](../../src/observations.js) | — | — | 115, 183, 194 | — | — |
| [test/array-argument-demand.test.js](../../test/array-argument-demand.test.js) | 13, 14, 27, 28, 44, 59, 60, 63, 63, 114, 139, 156, 157, 193, 194, 221, 222, 240, 258, 277, 278, 301, 314, 343, 351, 365, 387, 388, 401, 421, 422, 438, 460, 465, 469, 513 | — | — | 64, 316, 367, 404 | — |
| [test/array-backing-producers.test.js](../../test/array-backing-producers.test.js) | 41 | — | — | — | — |
| [test/array-capacity-layout.test.js](../../test/array-capacity-layout.test.js) | 14, 34, 74, 122, 163, 213, 263, 285, 316, 356, 423, 456, 461, 488, 492, 529, 534, 541, 557, 561, 579, 587, 590, 603, 613, 675, 842, 848, 870, 886, 894, 909, 912, 962 | — | — | 266, 460 | — |
| [test/array-captured-status.test.js](../../test/array-captured-status.test.js) | 20, 21, 41, 50, 72, 95, 98 | — | — | — | — |
| [test/array-cases/boundaries.mjs](../../test/array-cases/boundaries.mjs) | 11 | — | — | — | — |
| [test/array-cases/healthy.mjs](../../test/array-cases/healthy.mjs) | 19 | — | — | 33 | — |
| [test/array-cases/probes.mjs](../../test/array-cases/probes.mjs) | 14, 72, 118 | — | — | 138 | — |
| [test/array-cases/reference.mjs](../../test/array-cases/reference.mjs) | 36, 53 | — | — | 60 | — |
| [test/array-cases/release.mjs](../../test/array-cases/release.mjs) | 10 | — | — | 19 | — |
| [test/array-cases/runner.mjs](../../test/array-cases/runner.mjs) | 70 | — | — | 193, 279, 286 | — |
| [test/array-complete-collection.test.js](../../test/array-complete-collection.test.js) | 29, 50, 88, 139, 181, 224 | — | — | — | — |
| [test/array-consumption.test.js](../../test/array-consumption.test.js) | 28, 96 | — | — | — | — |
| [test/array-error-handoff.test.js](../../test/array-error-handoff.test.js) | 10 | — | — | — | — |
| [test/array-flat-contributions.test.js](../../test/array-flat-contributions.test.js) | 9, 9, 15, 28, 54, 55, 59, 66, 81, 96, 153, 154, 159, 161, 183, 184 | — | — | — | — |
| [test/array-flat-prefix.test.js](../../test/array-flat-prefix.test.js) | 26, 51, 52, 54, 78, 104, 105 | — | — | — | — |
| [test/array-flat.test.js](../../test/array-flat.test.js) | 17, 20, 134 | — | — | — | — |
| [test/array-generated-failures.test.js](../../test/array-generated-failures.test.js) | 17, 50 | — | — | 22 | — |
| [test/array-interaction-audit.test.js](../../test/array-interaction-audit.test.js) | 47, 59, 116, 183, 191, 213, 216 | — | — | 48, 70, 117, 119, 129, 186 | — |
| [test/array-interval.test.js](../../test/array-interval.test.js) | 10, 27, 31, 49, 60, 64, 67, 90, 92, 112, 113, 132, 157, 159, 172, 182, 217, 229, 231, 242, 248, 269, 275, 293, 294 | — | — | — | — |
| [test/array-intrinsic-boundaries.test.js](../../test/array-intrinsic-boundaries.test.js) | — | — | — | — | 25, 26, 44, 112 |
| [test/array-iteration.test.js](../../test/array-iteration.test.js) | 11, 33, 58, 138, 159, 161, 163, 164, 232, 303, 458, 549, 593, 634, 661, 661, 663, 673, 694, 703, 727, 822, 891, 963, 972, 1041 | — | — | 37, 675, 909, 964, 966 | — |
| [test/array-length.test.js](../../test/array-length.test.js) | 33, 49, 102, 110, 120, 131, 149, 190, 216, 239, 240, 255, 276, 361, 364, 401, 407, 469, 501, 535, 554, 555, 632, 634 | — | — | 122, 277 | — |
| [test/array-membership-history.test.js](../../test/array-membership-history.test.js) | 11, 32, 52, 71, 77, 91, 110, 127, 141, 156, 157, 174, 206, 208 | — | — | — | — |
| [test/array-native-equivalence.test.js](../../test/array-native-equivalence.test.js) | 340, 347, 365, 646, 663, 677, 696, 953, 1053, 1065 | — | — | — | — |
| [test/array-open-append.test.js](../../test/array-open-append.test.js) | 14, 33, 78, 191, 192, 207, 220, 267, 288, 307, 321, 336, 373, 473, 488, 517, 524, 533, 548, 551, 570, 585, 606, 607, 638, 664 | — | — | 39 | — |
| [test/array-partial-captures.test.js](../../test/array-partial-captures.test.js) | 15 | — | — | — | — |
| [test/array-partial-splice.test.js](../../test/array-partial-splice.test.js) | 15, 17, 18, 31, 62, 83, 106, 134, 187, 198, 235, 239, 277, 299, 312, 340, 394, 395, 406, 407, 422, 448, 464, 467, 478, 503, 522, 546, 555, 568, 602, 626, 651, 700, 723 | — | — | 32, 727 | — |
| [test/array-pilot/blocking.mjs](../../test/array-pilot/blocking.mjs) | 92 | — | — | — | — |
| [test/array-pilot/cycles.mjs](../../test/array-pilot/cycles.mjs) | 30, 183, 191 | — | — | — | — |
| [test/array-pilot/ownership.mjs](../../test/array-pilot/ownership.mjs) | 70, 154, 193, 222 | — | — | — | — |
| [test/array-pilot/status.mjs](../../test/array-pilot/status.mjs) | 15 | — | — | 16 | — |
| [test/array-pilot/trip.mjs](../../test/array-pilot/trip.mjs) | 10 | — | — | — | — |
| [test/array-pilot/width.mjs](../../test/array-pilot/width.mjs) | 297 | — | — | — | — |
| [test/array-placement-remaps.test.js](../../test/array-placement-remaps.test.js) | 47, 50, 69, 88, 91, 106, 110, 113, 135, 137, 138, 153, 155, 156, 174, 175 | — | — | — | — |
| [test/array-preparation.test.js](../../test/array-preparation.test.js) | 37, 62, 93, 110, 302, 324, 345, 360, 378, 401, 430, 490 | — | — | — | — |
| [test/array-range-identity.test.js](../../test/array-range-identity.test.js) | 15, 21, 37, 54, 55 | — | — | — | — |
| [test/array-range-preparation.test.js](../../test/array-range-preparation.test.js) | 32, 51, 72, 98, 99, 124, 125, 137, 138, 155, 156, 172, 173, 188, 193, 212, 213, 226, 242, 268, 278, 309, 331, 340, 364, 391, 435, 479, 522, 542, 564 | — | — | 191, 247, 276, 322 | — |
| [test/array-review-regressions.test.js](../../test/array-review-regressions.test.js) | 15 | — | — | 194 | — |
| [test/array-search.test.js](../../test/array-search.test.js) | 14, 36, 65, 92, 105, 106, 125, 137, 139, 141, 142, 154, 174, 192, 208, 226, 227 | — | — | — | — |
| [test/array-shared-diagnostics.test.js](../../test/array-shared-diagnostics.test.js) | 58, 74, 104, 122, 139, 166, 189, 193, 216, 231, 231, 244, 301, 303, 320, 344, 346, 361, 381, 389 | — | — | — | 38 |
| [test/array-sort-boundaries.test.js](../../test/array-sort-boundaries.test.js) | 10, 36, 51, 72, 95, 116, 149, 171, 172, 197 | — | — | 99 | 333 |
| [test/array-splice-reference.test.js](../../test/array-splice-reference.test.js) | 84, 86, 103, 134, 167, 191, 217, 227, 242, 267, 289, 311, 326, 357, 385, 422, 435, 462, 482, 484, 499, 526, 545, 559, 590 | — | — | 88, 169, 329, 591, 594 | — |
| [test/array-structural-work.test.js](../../test/array-structural-work.test.js) | 21, 59, 163, 165, 169, 230, 267, 333, 364, 396, 397, 424, 450, 514, 541, 544, 545, 558, 586, 636, 664, 733, 740, 1008, 1066, 1087, 1115, 1134, 1166, 1190, 1196, 1217, 1224, 1229, 1234, 1255, 1263, 1293, 1295, 1296, 1318, 1335, 1336 | — | — | 269, 336, 426, 520, 670 | — |
| [test/array-transition-capture.test.js](../../test/array-transition-capture.test.js) | 15, 20, 39, 57, 78, 84, 102 | — | — | — | — |
| [test/array-view-action-boundaries.test.js](../../test/array-view-action-boundaries.test.js) | 35 | — | — | — | — |
| [test/array-worlds/ready.mjs](../../test/array-worlds/ready.mjs) | 108 | — | — | 115 | — |
| [test/array-worlds/work/dense.mjs](../../test/array-worlds/work/dense.mjs) | 51 | — | — | — | — |
| [test/array-worlds/work/repeat.mjs](../../test/array-worlds/work/repeat.mjs) | 32 | — | — | — | — |
| [test/array-worlds/work/storage.mjs](../../test/array-worlds/work/storage.mjs) | 27 | — | — | — | — |
| [test/browser-loading.test.js](../../test/browser-loading.test.js) | — | — | — | — | 43, 51 |
| [test/captured-shape.test.js](../../test/captured-shape.test.js) | 111 | — | — | — | — |
| [test/experiments/array-architecture-audit.mjs](../../test/experiments/array-architecture-audit.mjs) | 72 | — | — | — | — |
| [test/experiments/array-held-points.mjs](../../test/experiments/array-held-points.mjs) | 36, 170, 172 | — | — | — | — |
| [test/experiments/array-shrinking-history.mjs](../../test/experiments/array-shrinking-history.mjs) | 45 | — | — | — | — |
| [test/experiments/array-sparse-selection-audit.mjs](../../test/experiments/array-sparse-selection-audit.mjs) | 22 | — | — | — | — |
| [test/experiments/array-splice-work.mjs](../../test/experiments/array-splice-work.mjs) | 32, 34 | — | — | — | — |
| [test/fixtures/argument-preparation-failure.js](../../test/fixtures/argument-preparation-failure.js) | 45 | — | — | — | — |
| [test/fixtures/array-cursor-release.mjs](../../test/fixtures/array-cursor-release.mjs) | 8, 21, 61, 88, 121, 123, 136, 138, 146, 148, 149, 163, 164, 178, 194 | — | — | — | — |
| [test/fixtures/array-enumeration-work.js](../../test/fixtures/array-enumeration-work.js) | 94, 100, 105, 130 | — | — | — | — |
| [test/fixtures/array-excluded-point.mjs](../../test/fixtures/array-excluded-point.mjs) | 7, 23, 51, 74, 124, 161, 202, 229 | — | — | 12, 55, 59, 83, 234 | — |
| [test/fixtures/array-failure-release.mjs](../../test/fixtures/array-failure-release.mjs) | 35, 36, 54 | — | — | — | — |
| [test/fixtures/array-fill-release.mjs](../../test/fixtures/array-fill-release.mjs) | 17 | — | — | — | — |
| [test/fixtures/array-flat-prefix-huge.mjs](../../test/fixtures/array-flat-prefix-huge.mjs) | 5, 15, 22 | — | — | — | — |
| [test/fixtures/array-flat-prefix-work.mjs](../../test/fixtures/array-flat-prefix-work.mjs) | 13 | — | — | — | — |
| [test/fixtures/array-flat-prefix.mjs](../../test/fixtures/array-flat-prefix.mjs) | 22 | — | — | — | — |
| [test/fixtures/array-flat-work.mjs](../../test/fixtures/array-flat-work.mjs) | 62, 80, 102, 126, 146, 163, 165, 218, 249, 286, 288 | — | — | 222 | — |
| [test/fixtures/array-history-depth.mjs](../../test/fixtures/array-history-depth.mjs) | 52, 151, 166, 181, 201, 214, 239, 281, 290, 303, 320, 343, 362 | — | — | — | — |
| [test/fixtures/array-membership-history.mjs](../../test/fixtures/array-membership-history.mjs) | 27 | — | — | — | — |
| [test/fixtures/array-pending-history.mjs](../../test/fixtures/array-pending-history.mjs) | 130, 169, 170, 175, 256, 306, 363, 390, 416, 476, 501, 530, 559, 665, 730, 774, 808, 830, 835, 873, 892, 905, 922, 955, 976, 1001, 1104, 1127 | — | — | 266, 542, 780, 834, 980 | — |
| [test/fixtures/array-range-work.js](../../test/fixtures/array-range-work.js) | 63, 156 | — | — | — | — |
| [test/fixtures/array-reflection-release.mjs](../../test/fixtures/array-reflection-release.mjs) | 16, 17 | — | — | — | — |
| [test/fixtures/array-region-memory.mjs](../../test/fixtures/array-region-memory.mjs) | 236, 239 | — | — | — | — |
| [test/fixtures/array-remap-failure-retention.mjs](../../test/fixtures/array-remap-failure-retention.mjs) | 40, 64 | — | — | — | — |
| [test/fixtures/array-review-work.mjs](../../test/fixtures/array-review-work.mjs) | 58, 67, 67, 87, 101, 109, 159, 218, 250, 284, 309, 324 | — | — | — | — |
| [test/fixtures/array-sequence-lifetimes.mjs](../../test/fixtures/array-sequence-lifetimes.mjs) | 77, 115, 144, 169, 317, 355, 402, 437, 474, 497, 531, 571, 599, 649, 679 | — | — | 411 | — |
| [test/fixtures/array-sequences.js](../../test/fixtures/array-sequences.js) | 210, 214 | — | — | — | — |
| [test/fixtures/array-surface.mjs](../../test/fixtures/array-surface.mjs) | 29, 32 | — | — | — | — |
| [test/fixtures/array-validation-retention.mjs](../../test/fixtures/array-validation-retention.mjs) | 14, 70, 79, 90, 107, 108, 124 | — | — | 92 | — |
| [test/fixtures/array-view-failure-retention.mjs](../../test/fixtures/array-view-failure-retention.mjs) | 45, 79, 91 | — | — | — | — |
| [test/fixtures/completed-work-retention.js](../../test/fixtures/completed-work-retention.js) | 169, 379, 392 | — | — | — | — |
| [test/fixtures/conflict-matrix.js](../../test/fixtures/conflict-matrix.js) | 203 | — | — | — | — |
| [test/fixtures/finite-flat.mjs](../../test/fixtures/finite-flat.mjs) | 9, 80, 81 | — | — | — | — |
| [test/fixtures/flat-completion.mjs](../../test/fixtures/flat-completion.mjs) | 12, 13, 19, 33, 65, 67, 90, 92, 127, 128, 131, 163, 165 | — | — | — | — |
| [test/fixtures/ownership-work.js](../../test/fixtures/ownership-work.js) | 93 | — | — | — | — |
| [test/fixtures/placement-capture-failure-retention.mjs](../../test/fixtures/placement-capture-failure-retention.mjs) | 59, 103, 134 | — | — | — | — |
| [test/fixtures/preparation-output-release.mjs](../../test/fixtures/preparation-output-release.mjs) | 26, 30, 47, 53, 74, 88, 101, 132, 150, 168 | — | — | — | — |
| [test/identity-lineage.test.js](../../test/identity-lineage.test.js) | 36 | — | — | — | — |
| [test/invocation-preparation.test.js](../../test/invocation-preparation.test.js) | — | 95 | — | — | — |
| [test/join-failure-boundaries.test.js](../../test/join-failure-boundaries.test.js) | 10 | — | — | — | 41, 84, 86, 88 |
| [test/parent-placements.test.js](../../test/parent-placements.test.js) | 175 | — | — | — | — |
| [test/publication-trace.test.js](../../test/publication-trace.test.js) | — | — | — | — | 18, 42, 50 |
| [test/run.test.js](../../test/run.test.js) | 113, 715, 725, 739, 831, 865, 951, 962, 970, 978, 986, 1206, 1214, 1222, 1231, 1242, 1252, 1263, 1273, 1322, 1344, 1361, 1478, 1806, 1953, 1980, 2035, 2090, 2120, 2151, 2179, 2220, 2236, 3261, 3597 | — | — | — | — |
| [test/runtime-boundaries.test.js](../../test/runtime-boundaries.test.js) | 144 | — | — | — | — |
| [test/scope-recovery.test.js](../../test/scope-recovery.test.js) | 155 | — | — | — | — |
| [test/snapshot-failure-boundaries.test.js](../../test/snapshot-failure-boundaries.test.js) | 15, 22, 31, 43, 52, 54, 65 | — | — | — | — |
