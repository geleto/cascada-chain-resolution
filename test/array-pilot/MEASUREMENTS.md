# Phase 2 measurements

Generated from the isolated [pilot trials](README.md) on 11th Gen Intel(R) Core(TM) i5-1135G7 @ 2.40GHz, Node v24.14.1. The [original run](baseline.json) fixes the budgets. Each public column takes the median of the three mode medians. A held payload is slot 0 and a held producer is the upstream slice end. A settled point has no write. The two copies preserve the receiver. Overwrite and append both write.

## Healthy calls

Each cell gives microseconds / sampled bytes per execution. The last columns list all five elapsed samples and all three allocation samples for the standalone pilot. The pilot constructs the pure input and evaluates held cases at both checkpoints. The public pair includes execution, reception, ownership and publication. See the [method and limits](../../docs/array-engine-architecture.md#healthy-path-budget).

Median slowest / fastest spread in time and allocation respectively was 1.221 and 1.066 for the calibration, 1.257 and 1.061 for the repeat and 1.679 and 1.222 for the pilot.

| Case | N | Calibration | Public repeat | Ceiling | Pilot | Time samples | Byte samples |
| --- | --- | --- | --- | --- | --- | --- | --- |
| point ready | 4 | 48.8 / 30213 | 238.9 / 29316 | 61 / 34744.95 | 15.6 / 2442 | 15.6 13 18.1 10.3 22.1 | 2963 2318 2442 |
| point ready | 8 | 45.9 / 37052 | 220.1 / 36017 | 57.375 / 42609.8 | 12.1 / 4115 | 10.3 12.2 12.1 13.1 9.6 | 4115 3218 5142 |
| point ready | 16 | 58.1 / 55600 | 308 / 54811 | 72.625 / 63940 | 9.7 / 5406 | 31.4 9.9 9.7 8.4 8.3 | 5406 6326 4892 |
| point payload | 4 | 62.9 / 43489 | 288.9 / 45311 | 78.625 / 50012.35 | 11 / 4370 | 11.2 9.7 9.3 11 12.7 | 4502 3215 4370 |
| point payload | 8 | 73.7 / 51017 | 364.2 / 51860 | 92.125 / 58669.55 | 11.4 / 3862 | 8.7 10.6 17.2 11.4 15 | 3862 3214 4245 |
| point payload | 16 | 84.4 / 71842 | 416 / 70816 | 105.5 / 82618.3 | 11 / 5532 | 11 10.8 14.2 10.5 11.1 | 5532 7336 5154 |
| point producer | 4 | 303.9 / 140618 | 1351.9 / 138709 | 379.875 / 161710.7 | 61.8 / 9766 | 62.4 56.7 62.4 61.8 53.2 | 10021 9766 7712 |
| point producer | 8 | 298.9 / 149655 | 1485.8 / 147494 | 373.625 / 172103.25 | 40.2 / 11951 | 37.1 40.2 63.2 60.1 38.6 | 9255 11951 13117 |
| point producer | 16 | 294 / 171633 | 1505.7 / 170812 | 367.5 / 197377.95 | 62.7 / 10671 | 65.4 38.2 62.6 62.7 93.9 | 10665 10671 13372 |
| slice ready | 4 | 118 / 79242 | 744.2 / 79910 | 147.5 / 91128.3 | 20.7 / 6815 | 21.2 20.7 19 17.9 22.9 | 5141 6942 6815 |
| slice ready | 8 | 115.8 / 86716 | 735.7 / 86545 | 144.75 / 99723.4 | 25.4 / 6810 | 25.4 22.9 27.5 22.2 40.3 | 6558 8743 6810 |
| slice ready | 16 | 136.1 / 107086 | 859.6 / 102724 | 170.125 / 123148.9 | 36.2 / 8876 | 40 46.3 36.2 23.5 34.1 | 8876 8100 11058 |
| slice payload | 4 | 157.5 / 100653 | 901.9 / 101588 | 196.875 / 115750.95 | 31.5 / 9510 | 33.6 26.9 40.6 27.9 31.5 | 9642 9510 8863 |
| slice payload | 8 | 175.4 / 109834 | 958 / 111087 | 219.25 / 126309.1 | 31 / 9893 | 41.9 30.3 33.9 29.8 31 | 10539 8612 9893 |
| slice payload | 16 | 171.9 / 127059 | 1001.9 / 128392 | 214.875 / 146117.85 | 49.9 / 12209 | 50.6 38.6 54.4 49.9 37.2 | 12341 12209 7711 |
| slice producer | 4 | 453 / 235769 | 2256.1 / 233118 | 566.25 / 271134.35 | 48.6 / 15164 | 57.5 69.3 48.6 43.5 45.3 | 15164 15677 14644 |
| slice producer | 8 | 465.3 / 254207 | 2246.4 / 247100 | 581.625 / 292338.05 | 63.1 / 15805 | 63.1 50.4 51.6 68.3 66.4 | 15805 14522 16445 |
| slice producer | 16 | 444.2 / 268830 | 2342.6 / 262061 | 555.25 / 309154.5 | 86.5 / 15553 | 90.2 111.9 86.5 57.4 76.6 | 15041 18382 15553 |
| overwrite ready | 4 | 86.6 / 59838 | 444.8 / 58173 | 108.25 / 68813.7 | 34.8 / 5550 | 27.8 31.1 34.9 34.8 49.5 | 5550 6046 5400 |
| overwrite ready | 8 | 95.3 / 67831 | 438.3 / 67188 | 119.125 / 78005.65 | 24.3 / 7714 | 24.3 22.9 22.9 33.4 40.6 | 7714 8611 6559 |
| overwrite ready | 16 | 106.9 / 81981 | 577.1 / 82509 | 133.625 / 94278.15 | 31 / 8877 | 32.2 31 38.2 21.8 18.8 | 9129 8102 8877 |
| overwrite payload | 4 | 88.4 / 60586 | 535.3 / 61831 | 110.5 / 69673.9 | 25.2 / 9258 | 25.2 24.7 32.9 28.7 22.8 | 7457 9258 11568 |
| overwrite payload | 8 | 100.5 / 70262 | 545.5 / 69477 | 125.625 / 80801.3 | 36 / 10538 | 48.7 43.8 36 30.2 29 | 10538 10794 10408 |
| overwrite payload | 16 | 109 / 88127 | 565.6 / 83725 | 136.25 / 101346.05 | 47.7 / 11956 | 59.4 45.6 82.3 47.7 42.1 | 11313 12595 11956 |
| overwrite producer | 4 | 394.2 / 151537 | 1734 / 153534 | 492.75 / 174267.55 | 86.2 / 14264 | 86.2 68.7 81.6 88.8 98.8 | 14646 14259 14264 |
| overwrite producer | 8 | 326.8 / 166217 | 1661.8 / 162297 | 408.5 / 191149.55 | 58.1 / 16059 | 63.3 54.4 52.5 66.4 58.1 | 20556 16059 15919 |
| overwrite producer | 16 | 412 / 186708 | 1813.4 / 187739 | 515 / 214714.2 | 67.6 / 17099 | 81.8 67.6 89.9 65.9 55.5 | 17099 17863 17093 |
| append ready | 4 | 145.1 / 77354 | 744.4 / 79449 | 181.375 / 88957.1 | 41.2 / 7204 | 35.4 27.2 41.2 42 58.2 | 7204 5525 8352 |
| append ready | 8 | 135.1 / 85655 | 756.5 / 87660 | 168.875 / 98503.25 | 23.5 / 5530 | 20 24 26.9 23.5 22.9 | 5530 5656 5016 |
| append ready | 16 | 147.5 / 102929 | 910.4 / 105714 | 184.375 / 118368.35 | 24.8 / 10159 | 11.8 44.2 28.9 23.3 24.8 | 10818 10159 9774 |
| append payload | 4 | 156.2 / 94300 | 923.6 / 94593 | 195.25 / 108445 | 44.4 / 11823 | 44.4 59 64.2 31 30.8 | 10151 12079 11823 |
| append payload | 8 | 152.4 / 104112 | 808.2 / 101459 | 190.5 / 119728.8 | 54.3 / 12593 | 44.7 74.9 60.5 54.3 42.8 | 11705 13888 12593 |
| append payload | 16 | 172.6 / 120961 | 963.3 / 117948 | 215.75 / 139105.15 | 46.6 / 12471 | 39.8 43.3 46.6 50.1 49.9 | 12471 12987 11702 |
| append producer | 4 | 408.5 / 207988 | 2082.7 / 212931 | 510.625 / 239186.2 | 95.3 / 16186 | 95.2 95.3 98.4 101.4 71.7 | 15930 17345 16186 |
| append producer | 8 | 426.7 / 225183 | 2159.6 / 216089 | 533.375 / 258960.45 | 99.2 / 17862 | 90.6 111.2 100.1 63.6 99.2 | 17862 18123 17600 |
| append producer | 16 | 455.7 / 240376 | 2530.8 / 244281 | 569.625 / 276432.4 | 65.9 / 19148 | 82 65.9 67.1 61.3 61.9 | 18890 22495 19148 |
| dense ready | 4 | 110.7 / 63863 | 513.3 / 67827 | 138.375 / 73442.45 | 21.9 / 5398 | 19.5 20.7 21.9 27.5 32.5 | 3859 5398 5525 |
| dense ready | 8 | 116.2 / 73430 | 554.7 / 76703 | 145.25 / 84444.5 | 18.6 / 6432 | 18.6 30.4 19.9 15.1 14.6 | 6432 5397 7456 |
| dense ready | 16 | 119.3 / 97697 | 647.4 / 98950 | 149.125 / 112351.55 | 19 / 7459 | 39.1 20 17.5 17.4 19 | 7459 7458 7587 |
| dense payload | 4 | 159.8 / 93041 | 925 / 93835 | 199.75 / 106997.15 | 23.5 / 7196 | 37.7 22.5 23.5 22.5 26.8 | 6816 10800 7196 |
| dense payload | 8 | 174.3 / 104209 | 891.8 / 103539 | 217.875 / 119840.35 | 33.1 / 6555 | 42.7 33.1 23.7 26.8 35.3 | 6426 7587 6555 |
| dense payload | 16 | 186.5 / 128991 | 1012.8 / 125051 | 233.125 / 148339.65 | 40.2 / 9773 | 40.2 37.8 43.4 46.1 37 | 9773 11707 9260 |
| dense producer | 4 | 384.8 / 206627 | 2000.7 / 209015 | 481 / 237621.05 | 41.2 / 14007 | 64.8 41.2 35.3 39.4 47.2 | 12208 14519 14007 |
| dense producer | 8 | 411.1 / 218767 | 2159.1 / 216879 | 513.875 / 251582.05 | 65.4 / 12849 | 51.7 65.4 98.5 93 60.2 | 12083 14647 12849 |
| dense producer | 16 | 423.4 / 243337 | 2143.1 / 244514 | 529.25 / 279837.55 | 59 / 16459 | 59 71 62.9 45.2 47.3 | 16967 16459 14649 |

Standalone medians over a limit total 0 of 45. A public pass remains due at integration.

### Work and growth

Growth is pilot time / bytes at 16 cells relative to 4. The remaining columns give pilot work at 8, including initial construction. A held case includes one shared input contribution. Projection work and open questions count even when the input later succeeds. No trial constructs a structural set, marker, view projection, cursor or capacity monitor, or parks a reader on the pure scan.

| Case | Growth | Spans / branches | Transfers / links | Point / Shape | Blockers / choices | Ready at issue | Tail at issue |
| --- | --- | --- | --- | --- | --- | --- | --- |
| point ready | 0.622 / 2.214 | 8 / 7 | 0 / 1 | 1 / 0 | 0 / 0 | yes | 7 |
| point payload | 1 / 1.266 | 8 / 7 | 0 / 1 | 2 / 0 | 1 / 0 | waiting on value | 7 |
| point producer | 1.015 / 1.093 | 8 / 7 | 2 / 2 | 2 / 0 | 2 / 1 | waiting on value | pending |
| slice ready | 1.749 / 1.302 | 8 / 7 | 1 / 2 | 1 / 1 | 0 / 0 | yes | 7 |
| slice payload | 1.584 / 1.284 | 8 / 7 | 2 / 2 | 2 / 2 | 1 / 0 | waiting on value | 7 |
| slice producer | 1.78 / 1.026 | 8 / 7 | 4 / 3 | 2 / 2 | 2 / 1 | waiting on value, length | pending |
| overwrite ready | 0.891 / 1.599 | 9 / 12 | 1 / 3 | 1 / 1 | 0 / 0 | yes | 7 |
| overwrite payload | 1.893 / 1.291 | 10 / 17 | 2 / 3 | 2 / 2 | 1 / 0 | yes | 7 |
| overwrite producer | 0.784 / 1.199 | 9 / 12 | 4 / 4 | 2 / 2 | 3 / 1 | waiting on value, length | pending |
| append ready | 0.602 / 1.41 | 9 / 10 | 1 / 3 | 1 / 1 | 0 / 0 | yes | 9 |
| append payload | 1.05 / 1.055 | 10 / 13 | 2 / 3 | 2 / 2 | 1 / 0 | yes | 9 |
| append producer | 0.692 / 1.183 | 10 / 10 | 4 / 4 | 2 / 2 | 1 / 1 | waiting on value, length, ack | 9 |
| dense ready | 0.868 / 1.382 | 8 / 7 | 1 / 2 | 1 / 1 | 0 / 0 | yes | 7 |
| dense payload | 1.711 / 1.358 | 8 / 7 | 2 / 2 | 2 / 2 | 1 / 0 | yes | 7 |
| dense producer | 1.432 / 1.175 | 8 / 7 | 4 / 3 | 2 / 2 | 2 / 1 | waiting on value, length | pending |

## Rope, builder and rejoin

Times are median milliseconds per construction including the two restrictions and rejoin. The repeated case uses a single run and 50,000 calls per batch. Both implementations use the same placement inputs. Counts list joins, spans, branches and restrictions. Work and elapsed exponents are separate least-squares fits of log cost on log N.

| Data | N | Old ms | Pilot ms | Ratio | Old counts | Pilot counts |
| --- | --- | --- | --- | --- | --- | --- |
| dense | 10000 | 8.59562 | 6.87756 | 0.8 | 10021 10001 10020 34 | 10021 10000 10020 34 |
| dense | 30000 | 24.0966 | 15.759267 | 0.654 | 30017 30001 30016 37 | 30017 30000 30016 37 |
| dense | 100000 | 66.2771 | 36.8721 | 0.556 | 100023 100001 100022 40 | 100023 100000 100022 40 |
| repeated | 1000 | 0.002002 | 0.001288 | 0.643 | 2 5 1 2 | 2 4 1 2 |
| repeated | 1000000 | 0.001726 | 0.00124 | 0.718 | 2 5 1 2 | 2 4 1 2 |
| repeated | 1000000000 | 0.001678 | 0.001174 | 0.7 | 2 5 1 2 | 2 4 1 2 |

| Data | Elapsed old / new | Visits old / new |
| --- | --- | --- |
| dense | 0.886 / 0.729 | 0.999 / 0.999 |
| repeated | -0.013 / -0.007 | 0 / 0 |

## Shrinking widths

First compare with the incumbent numeric provider alone. It rejoins a projected suffix with its protected prefix using the original continuations, without public command or storage work. It retains all 2H answers and checks every value. Use the same sizes and delivery order as the standalone trial. Its medians cover 12 trials. The two additional public harnesses have identical propagation counters. For timing, the second takes its cut and slack arithmetic from the pilot. Both deliver each count on a separate turn. The public columns give medians over 20 runs per size and variant across two process orders. The standalone projection runs in isolation. After three warmups take the median across 12 batches of 256 histories at each size, alternating the order. Include all samples in both the per-call medians and the batch means. Each pair is issuance / settlement. Times are milliseconds. Visit counts include export in settlement.

| N | Numeric incumbent | Standalone median | Standalone mean | Public | Substitution | Public visits | Pure visits | Public / pure peaks | Pure notifications / batches |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 120 | 4.749 / 16.843 | 0.035 / 0.079 | 0.043 / 0.094 | 236.786 / 200.256 | 239.945 / 201.865 | 36320 / 26888 | 481 / 2371 | 1009 / 239 | 239 / 40 |
| 240 | 10.067 / 40.215 | 0.068 / 0.156 | 0.088 / 0.183 | 427.759 / 412.031 | 428.142 / 414.89 | 72800 / 55834 | 961 / 4765 | 2010 / 479 | 479 / 80 |
| 480 | 22.342 / 109.584 | 0.135 / 0.313 | 0.159 / 0.379 | 806.363 / 907.901 | 811.816 / 884.884 | 145760 / 115775 | 1921 / 9565 | 4011 / 959 | 959 / 160 |

Fitted issuance / settlement exponents for elapsed time were 1.117 / 1.351 for the numeric incumbent, 0.977 / 0.995 for standalone medians, 0.945 / 1.009 for standalone means, 0.884 / 1.09 for the public incumbent and 0.879 / 1.066 with arithmetic substituted. The visit exponents were 1.002 / 1.053 for both public variants and 0.999 / 1.006 for the standalone projection.

### Historical one-slot Range

The growing control has one deletion per push pair. The mixed control also prepends and trims. Each retains a push result and answers an additional point per version. Bounds and notifications exclude Rope work. The structural column adds joins, restrictions, seeks, spans, branches and closures. The peak includes all the outstanding modeled scalar answers. Zero remain at release.

| Case | Lengths | H | Point requests | Width visits | Seeks | Structural | Peak | Notifications | Batches |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| growing | no | 120 | 240 | 2992 | 664 | 6694 | 239 | 239 | 1 |
| growing | no | 240 | 480 | 5992 | 1495 | 15246 | 479 | 479 | 1 |
| growing | no | 480 | 960 | 11992 | 3336 | 34264 | 959 | 959 | 1 |
| growing | yes | 120 | 240 | 3232 | 664 | 6814 | 359 | 359 | 1 |
| growing | yes | 240 | 480 | 6472 | 1495 | 15486 | 719 | 719 | 1 |
| growing | yes | 480 | 960 | 12952 | 3336 | 34744 | 1439 | 1439 | 1 |
| mixed | no | 120 | 240 | 2992 | 688 | 11515 | 239 | 239 | 1 |
| mixed | no | 240 | 480 | 5992 | 1601 | 26664 | 479 | 479 | 1 |
| mixed | no | 480 | 960 | 11992 | 3666 | 60779 | 959 | 959 | 1 |
| mixed | yes | 120 | 240 | 3232 | 688 | 11635 | 359 | 359 | 1 |
| mixed | yes | 240 | 480 | 6472 | 1601 | 26904 | 719 | 719 | 1 |
| mixed | yes | 480 | 960 | 12952 | 3666 | 61259 | 1439 | 1439 | 1 |
| shrinking | yes | 120 | 240 | 3092 | 1 | 1573 | 359 | 359 | 40 |
| shrinking | yes | 240 | 480 | 6206 | 1 | 3133 | 719 | 719 | 80 |
| shrinking | yes | 480 | 960 | 12446 | 1 | 6253 | 1439 | 1439 | 160 |
| growing | no | 5000 | 10000 | 124992 | 47076 | 490194 | 9999 | 9999 | 1 |
| growing | yes | 5000 | 10000 | 134992 | 47076 | 495194 | 14999 | 14999 | 1 |
| mixed | no | 5000 | 10000 | 124992 | 54879 | 902013 | 9999 | 9999 | 1 |
| mixed | yes | 5000 | 10000 | 134992 | 54879 | 907013 | 14999 | 14999 | 1 |
| shrinking | yes | 5000 | 10000 | 129948 | 9 | 65340 | 14999 | 14999 | 1667 |

## Dense physical capture

The 100,000-cell public harness uses an untimed route check followed by 16 measurements per job and mode in two process orders. The mapping uses the same kernel copier and consumes the pilot destinations. Each pair gives median elapsed / CPU milliseconds. Elapsed and CPU ratios use the incumbent as denominator.

| Job | Mode | Incumbent | Mapping | Elapsed ratio | CPU ratio |
| --- | --- | --- | --- | --- | --- |
| splice | Complete | 236.867 / 265 | 210.238 / 250 | 0.888 | 0.943 |
| splice | Stream | 194.961 / 242 | 204.875 / 242.5 | 1.051 | 1.002 |
| splice | Scatter | 197.246 / 242.5 | 198.431 / 234 | 1.006 | 0.965 |
| with | Complete | 218.721 / 250 | 200.004 / 234.5 | 0.914 | 0.938 |
| with | Stream | 222.395 / 250 | 194.033 / 234.5 | 0.872 | 0.938 |
| with | Scatter | 191.428 / 235 | 192.252 / 226 | 1.004 | 0.962 |
| toReversed | Complete | 199.611 / 235 | 197.108 / 234 | 0.987 | 0.996 |
| toReversed | Stream | 194.411 / 227 | 197.142 / 235 | 1.014 | 1.035 |
| toReversed | Scatter | 223.658 / 234 | 197.746 / 234.5 | 0.884 | 1.002 |
| with after concat | Complete | 219.986 / 304.5 | 198.459 / 281 | 0.902 | 0.923 |
| with after concat | Stream | 210.117 / 289 | 227.563 / 312.5 | 1.083 | 1.081 |
| with after concat | Scatter | 203.814 / 312 | 214.081 / 297 | 1.05 | 0.952 |
