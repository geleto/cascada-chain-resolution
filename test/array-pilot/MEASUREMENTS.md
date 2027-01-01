# Phase 2 measurements

Generated from the isolated [pilot trials](README.md) on 11th Gen Intel(R) Core(TM) i5-1135G7 @ 2.40GHz, Node v24.14.1. The [original run](baseline.json) fixes the budgets. Each public column takes the median of the three mode medians. A held payload is slot 0 and a held producer is the upstream slice end. A settled point has no write. The two copies preserve the receiver. Overwrite and append both write.

## Healthy calls

Each cell gives microseconds / sampled bytes per execution. The last columns list all five elapsed samples and all three allocation samples for the standalone pilot. The pilot constructs the pure input and evaluates held cases at both checkpoints. The public pair includes execution, reception, ownership and publication. See the [method and limits](../../docs/array-engine-architecture.md#healthy-path-budget).

Median slowest / fastest spread in time and allocation respectively was 1.221 and 1.066 for the calibration, 1.473 and 1.068 for the repeat and 1.742 and 1.227 for the pilot.

| Case | N | Calibration | Public repeat | Ceiling | Pilot | Time samples | Byte samples |
| --- | --- | --- | --- | --- | --- | --- | --- |
| point ready | 4 | 48.8 / 30213 | 67.3 / 30586 | 61 / 34744.95 | 5.3 / 3225 | 4.5 5.3 6.9 4.6 9.9 | 3225 2779 4742 |
| point ready | 8 | 45.9 / 37052 | 66.5 / 39332 | 57.375 / 42609.8 | 5.3 / 4629 | 5 5.3 5.5 6.2 5.1 | 4629 3343 5017 |
| point ready | 16 | 58.1 / 55600 | 84.2 / 56627 | 72.625 / 63940 | 6.7 / 5668 | 6.7 6.6 6.9 6.6 6.8 | 5668 4765 6308 |
| point payload | 4 | 62.9 / 43489 | 102.7 / 40899 | 78.625 / 50012.35 | 6.1 / 6047 | 7.5 6.1 4.6 5.6 6.4 | 6047 5919 7846 |
| point payload | 8 | 73.7 / 51017 | 95.9 / 54180 | 92.125 / 58669.55 | 6.8 / 6951 | 5.5 5.5 8.9 6.8 8.8 | 6951 5400 6951 |
| point payload | 16 | 84.4 / 71842 | 114.6 / 70400 | 105.5 / 82618.3 | 6.5 / 9008 | 13.4 13.6 6.5 5.2 5 | 8628 9008 9262 |
| point producer | 4 | 303.9 / 140618 | 384.8 / 135635 | 379.875 / 161710.7 | 23.5 / 13491 | 28.6 31.4 23.5 15.7 15.2 | 10690 13491 13751 |
| point producer | 8 | 298.9 / 149655 | 377.7 / 145057 | 373.625 / 172103.25 | 17.5 / 11823 | 14.6 17.5 23.6 18.5 13.9 | 11441 14785 11823 |
| point producer | 16 | 294 / 171633 | 430.8 / 174330 | 367.5 / 197377.95 | 28.5 / 16581 | 28.5 31.8 28.5 22 20.8 | 13242 16581 17634 |
| slice ready | 4 | 118 / 79242 | 176.3 / 80030 | 147.5 / 91128.3 | 10.2 / 7073 | 11.2 8.3 8.4 10.2 11.8 | 8482 7073 5913 |
| slice ready | 8 | 115.8 / 86716 | 160.8 / 87587 | 144.75 / 99723.4 | 12.6 / 8736 | 10.9 12.7 13.1 6.8 12.6 | 8736 10140 6689 |
| slice ready | 16 | 136.1 / 107086 | 210.7 / 107497 | 170.125 / 123148.9 | 5.9 / 9267 | 5.9 5.8 5.9 7.8 12 | 9267 12087 9133 |
| slice payload | 4 | 157.5 / 100653 | 227.2 / 102998 | 196.875 / 115750.95 | 14.5 / 11827 | 11.8 14.5 13.1 17.3 20.6 | 13115 10796 11827 |
| slice payload | 8 | 175.4 / 109834 | 222.9 / 108007 | 219.25 / 126309.1 | 30 / 12602 | 26.6 32.1 29.4 30 33.8 | 12604 11827 12602 |
| slice payload | 16 | 171.9 / 127059 | 271.7 / 129798 | 214.875 / 146117.85 | 16.9 / 13763 | 16.9 28.5 19.3 16.7 15.6 | 13632 17618 13763 |
| slice producer | 4 | 453 / 235769 | 536 / 237037 | 566.25 / 271134.35 | 39.3 / 18114 | 39.3 40 29.1 45.1 22.9 | 19531 18114 17348 |
| slice producer | 8 | 465.3 / 254207 | 654.8 / 241412 | 581.625 / 292338.05 | 27.7 / 20713 | 28.8 23.7 20.9 27.7 48.2 | 19022 23281 20713 |
| slice producer | 16 | 444.2 / 268830 | 567.3 / 263799 | 555.25 / 309154.5 | 20.5 / 25326 | 19.8 23.8 20 20.5 22.7 | 21584 25831 25326 |
| overwrite ready | 4 | 86.6 / 59838 | 132.2 / 58480 | 108.25 / 68813.7 | 15 / 7328 | 13.4 12.6 15 17.5 21.3 | 8227 7201 7328 |
| overwrite ready | 8 | 95.3 / 67831 | 129 / 69249 | 119.125 / 78005.65 | 18.7 / 9139 | 16.9 21 26.6 13.9 18.7 | 8624 9139 9913 |
| overwrite ready | 16 | 106.9 / 81981 | 151.6 / 85854 | 133.625 / 94278.15 | 12.3 / 10951 | 12.3 18.8 11.9 9.3 13.2 | 9912 11070 10951 |
| overwrite payload | 4 | 88.4 / 60586 | 125.4 / 62487 | 110.5 / 69673.9 | 34.1 / 14023 | 22.7 45.5 34.1 49.7 23.5 | 13246 14023 14043 |
| overwrite payload | 8 | 100.5 / 70262 | 161.5 / 69098 | 125.625 / 80801.3 | 17.7 / 16591 | 26.2 20 16.8 15.6 17.7 | 16591 18662 12611 |
| overwrite payload | 16 | 109 / 88127 | 161.2 / 86991 | 136.25 / 101346.05 | 32.3 / 18145 | 28.6 32.3 27.5 34.6 45.5 | 16609 20086 18145 |
| overwrite producer | 4 | 394.2 / 151537 | 441.5 / 148757 | 492.75 / 174267.55 | 26 / 20695 | 54.8 25.5 25.9 40.9 26 | 20702 20695 19151 |
| overwrite producer | 8 | 326.8 / 166217 | 500.2 / 168799 | 408.5 / 191149.55 | 38.3 / 21983 | 38.3 49.4 41.5 28.5 29.6 | 21863 23132 21983 |
| overwrite producer | 16 | 412 / 186708 | 499 / 189054 | 515 / 214714.2 | 53.7 / 23690 | 54.6 40.8 56.1 45.9 53.7 | 23402 24592 23690 |
| append ready | 4 | 145.1 / 77354 | 170.9 / 78685 | 181.375 / 88957.1 | 9.4 / 8882 | 9 8.3 9.4 10.1 19.4 | 8882 7713 10819 |
| append ready | 8 | 135.1 / 85655 | 186 / 85998 | 168.875 / 98503.25 | 11.8 / 9002 | 14.7 14.6 11.8 7.1 6.6 | 8493 9002 10418 |
| append ready | 16 | 147.5 / 102929 | 199.5 / 105071 | 184.375 / 118368.35 | 14.8 / 10681 | 14.8 14.4 17.9 10.4 20 | 12100 9141 10681 |
| append payload | 4 | 156.2 / 94300 | 240.6 / 95550 | 195.25 / 108445 | 20.8 / 14292 | 20.8 18.8 18.4 22 27.3 | 15595 14292 12346 |
| append payload | 8 | 152.4 / 104112 | 212.9 / 102460 | 190.5 / 119728.8 | 25.5 / 16720 | 25.5 26.3 17.3 19.4 32.9 | 16720 16207 16721 |
| append payload | 16 | 172.6 / 120961 | 229.1 / 120373 | 215.75 / 139105.15 | 43.2 / 18273 | 42.3 43.2 52 46.9 31.9 | 18273 17640 19572 |
| append producer | 4 | 408.5 / 207988 | 537.7 / 209831 | 510.625 / 239186.2 | 52.1 / 21468 | 52.1 52.8 52.5 35 49.7 | 20436 21468 24551 |
| append producer | 8 | 426.7 / 225183 | 579.9 / 226015 | 533.375 / 258960.45 | 44.8 / 21752 | 42.3 41.8 57.7 44.8 63.3 | 22776 21746 21752 |
| append producer | 16 | 455.7 / 240376 | 651.1 / 243805 | 569.625 / 276432.4 | 46.1 / 27532 | 41 49.1 39.8 46.1 81.7 | 28685 21872 27532 |
| dense ready | 4 | 110.7 / 63863 | 131.2 / 66852 | 138.375 / 73442.45 | 9.4 / 7080 | 9.4 9.3 10 9.2 14 | 7721 7080 5532 |
| dense ready | 8 | 116.2 / 73430 | 144.8 / 78286 | 145.25 / 84444.5 | 7.6 / 7460 | 8.4 11.1 7.6 7 6.9 | 5792 7460 7594 |
| dense ready | 16 | 119.3 / 97697 | 166.5 / 94459 | 149.125 / 112351.55 | 12.9 / 8486 | 17.2 12.3 8.3 18.4 12.9 | 8102 8486 11837 |
| dense payload | 4 | 159.8 / 93041 | 229.1 / 91174 | 199.75 / 106997.15 | 18.3 / 11847 | 12 11 18.3 18.6 20.4 | 11317 11847 12603 |
| dense payload | 8 | 174.3 / 104209 | 227.7 / 107146 | 217.875 / 119840.35 | 17 / 14024 | 16.5 16.9 17 31.9 29.9 | 14413 14024 11961 |
| dense payload | 16 | 186.5 / 128991 | 288 / 128888 | 233.125 / 148339.65 | 20.8 / 14272 | 20.8 23.3 16.4 16.3 28.4 | 12864 14272 16329 |
| dense producer | 4 | 384.8 / 206627 | 571.2 / 209001 | 481 / 237621.05 | 26.6 / 18138 | 31.4 26.6 26.3 26.9 26.4 | 19684 15811 18138 |
| dense producer | 8 | 411.1 / 218767 | 519.4 / 214660 | 513.875 / 251582.05 | 24.2 / 19796 | 36 24.2 23.6 38.5 20.6 | 20707 19796 17615 |
| dense producer | 16 | 423.4 / 243337 | 595.7 / 242296 | 529.25 / 279837.55 | 39.2 / 23657 | 39.2 38.1 39.2 42.8 29.7 | 22921 23657 24949 |

Of 45 matched rows, 0 exceeded a fixed limit in the standalone pilot. For the unchanged public repeat, 39 exceeded a time limit and 0 exceeded an allocation limit.

Median ratios across matched rows for elapsed time / sampled allocation were 1.396 / 1.009 for the public repeat relative to calibration and 0.073 / 0.111 for the standalone pilot relative to the public repeat. These are separate processes in one run. Applying the same multipliers to the public repeat for comparison gives 0 pilot time excesses and 0 allocation excesses. The fixed limits still govern. The public repeat measures session drift. The standalone pilot omits kernel work. An alternating comparison of both complete public routes remains due at integration.

### Work and growth

Growth is pilot time / bytes at 16 cells relative to 4. The remaining columns give pilot work at 8, including initial construction. A held case includes one shared input contribution. Projection work and open questions count even when the input later succeeds. No trial constructs a structural set, marker, view projection, cursor or capacity monitor, or parks a reader on the pure scan.

| Case | Growth | Spans / branches | Transfers / links | Point / Shape | Blockers / choices | Ready at issue | Tail at issue |
| --- | --- | --- | --- | --- | --- | --- | --- |
| point ready | 1.264 / 1.758 | 8 / 7 | 0 / 1 | 1 / 0 | 0 / 0 | yes | 7 |
| point payload | 1.066 / 1.49 | 8 / 7 | 0 / 1 | 2 / 0 | 1 / 0 | waiting on value | 7 |
| point producer | 1.213 / 1.229 | 8 / 7 | 2 / 2 | 2 / 0 | 2 / 1 | waiting on value | pending |
| slice ready | 0.578 / 1.31 | 8 / 7 | 1 / 2 | 1 / 1 | 0 / 0 | yes | 7 |
| slice payload | 1.166 / 1.164 | 8 / 7 | 2 / 2 | 2 / 2 | 1 / 0 | waiting on value | 7 |
| slice producer | 0.522 / 1.398 | 8 / 7 | 4 / 3 | 2 / 2 | 2 / 1 | waiting on value, length | pending |
| overwrite ready | 0.82 / 1.494 | 9 / 12 | 1 / 3 | 1 / 1 | 0 / 0 | yes | 7 |
| overwrite payload | 0.947 / 1.294 | 10 / 17 | 2 / 3 | 2 / 2 | 1 / 0 | yes | 7 |
| overwrite producer | 2.065 / 1.145 | 10 / 12 | 4 / 4 | 2 / 2 | 2 / 1 | waiting on value, length | pending |
| append ready | 1.574 / 1.203 | 9 / 10 | 1 / 3 | 1 / 1 | 0 / 0 | yes | 9 |
| append payload | 2.077 / 1.279 | 10 / 13 | 2 / 3 | 2 / 2 | 1 / 0 | yes | 9 |
| append producer | 0.885 / 1.282 | 10 / 10 | 4 / 4 | 2 / 2 | 1 / 1 | waiting on value, length, ack | 9 |
| dense ready | 1.372 / 1.199 | 8 / 7 | 1 / 2 | 1 / 1 | 0 / 0 | yes | 7 |
| dense payload | 1.137 / 1.205 | 8 / 7 | 2 / 2 | 2 / 2 | 1 / 0 | yes | 7 |
| dense producer | 1.474 / 1.304 | 8 / 7 | 4 / 3 | 2 / 2 | 2 / 1 | waiting on value, length | pending |

## Rope, builder and rejoin

Times are median milliseconds per construction including the two restrictions and rejoin. The repeated case uses a single run and 50,000 calls per batch. Both implementations use the same placement inputs. Counts list joins, spans, branches and restrictions. Work and elapsed exponents are separate least-squares fits of log cost on log N.

| Data | N | Old ms | Pilot ms | Ratio | Old counts | Pilot counts |
| --- | --- | --- | --- | --- | --- | --- |
| dense | 10000 | 2.40612 | 1.95332 | 0.812 | 10021 10001 10020 34 | 10021 10000 10020 34 |
| dense | 30000 | 8.8206 | 8.301333 | 0.941 | 30017 30001 30016 37 | 30017 30000 30016 37 |
| dense | 100000 | 29.0059 | 23.49 | 0.81 | 100023 100001 100022 40 | 100023 100000 100022 40 |
| repeated | 1000 | 0.000649 | 0.000382 | 0.589 | 2 5 1 2 | 2 4 1 2 |
| repeated | 1000000 | 0.000688 | 0.000513 | 0.746 | 2 5 1 2 | 2 4 1 2 |
| repeated | 1000000000 | 0.000512 | 0.000415 | 0.811 | 2 5 1 2 | 2 4 1 2 |

| Data | Elapsed old / new | Visits old / new |
| --- | --- | --- |
| dense | 1.08 / 1.077 | 0.999 / 0.999 |
| repeated | -0.017 / 0.006 | 0 / 0 |

## Shrinking widths

First compare with the incumbent numeric provider alone. It rejoins a projected suffix with its protected prefix using the original continuations, without public command or storage work. It retains all 2H answers and checks every value. Use the same sizes and delivery order as the standalone trial. Its medians cover 12 trials. The two additional public harnesses have identical propagation counters. For timing, the second takes its cut and slack arithmetic from the pilot. Both deliver each count on a separate turn. The public columns give medians over 20 runs per size and variant across two process orders. The standalone projection runs in isolation. After three warmups take the median across 12 batches of 256 histories at each size, alternating the order. Include all samples in both the per-call medians and the batch means. Each pair is issuance / settlement. Times are milliseconds. Visit counts include export in settlement.

| N | Numeric incumbent | Standalone median | Standalone mean | Public | Substitution | Public visits | Pure visits | Public / pure peaks | Pure notifications / batches |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 120 | 1.085 / 5.169 | 0.009 / 0.021 | 0.01 / 0.023 | 69.304 / 57.43 | 70.999 / 62.233 | 36320 / 26888 | 481 / 2371 | 1009 / 239 | 239 / 40 |
| 240 | 2.129 / 10.044 | 0.018 / 0.042 | 0.023 / 0.054 | 126.187 / 125.712 | 131.242 / 126.634 | 72800 / 55834 | 961 / 4765 | 2010 / 479 | 479 / 80 |
| 480 | 4.495 / 30.318 | 0.036 / 0.083 | 0.046 / 0.109 | 222.688 / 275.063 | 242.354 / 280.116 | 145760 / 115775 | 1921 / 9565 | 4011 / 959 | 959 / 160 |

Fitted issuance / settlement exponents for elapsed time were 1.025 / 1.276 for the numeric incumbent, 0.993 / 0.996 for standalone medians, 1.065 / 1.117 for standalone means, 0.842 / 1.13 for the public incumbent and 0.886 / 1.085 with arithmetic substituted. The visit exponents were 1.002 / 1.053 for both public variants and 0.999 / 1.006 for the standalone projection.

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
| splice | Complete | 61.686 / 78 | 63.433 / 63 | 1.028 | 0.808 |
| splice | Stream | 63.008 / 78 | 58.852 / 70.5 | 0.934 | 0.904 |
| splice | Scatter | 55.192 / 63 | 57.653 / 62.5 | 1.045 | 0.992 |
| with | Complete | 54.378 / 70.5 | 54.991 / 63 | 1.011 | 0.894 |
| with | Stream | 52.838 / 63 | 54.878 / 63 | 1.039 | 1 |
| with | Scatter | 54.453 / 62.5 | 54.833 / 70 | 1.007 | 1.12 |
| toReversed | Complete | 53.653 / 70.5 | 54.759 / 63 | 1.021 | 0.894 |
| toReversed | Stream | 54.085 / 78 | 58.829 / 70 | 1.088 | 0.897 |
| toReversed | Scatter | 53.668 / 78 | 56.378 / 78 | 1.051 | 1 |
| with after concat | Complete | 72.878 / 101.5 | 55.345 / 78 | 0.759 | 0.768 |
| with after concat | Stream | 57.544 / 78 | 55.43 / 78 | 0.963 | 1 |
| with after concat | Scatter | 60.257 / 85.5 | 58.536 / 78 | 0.971 | 0.912 |

## Composed edits and retained captures

[Review trials](README.md#composed-edits-and-retained-captures) exercise the pure engine outside the frozen cases. Each run includes all issued checkpoints. Each order counts one legal reader history. A matching sample earns no timing credit.

Refinement counts each follow-up as a separate program and each policy as a run. Interleavings uses 392 edit sequences with six combinations of outcomes and delivery order per sequence, 108 runs over moving or overlapping inputs, 126 runs over held property names and 144 checks of arity and control conversion.

| Controls | Program IDs | Runs | Reader orders | Effects | Exact questions | Required waits | Sample matches | Sample waits |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| [refinement](refinement.mjs) | 10476 | 15714 | 55679 | 61284 | 6039960 | 272920 | 1086950 | 228 |
| [interleavings](interleavings.mjs) | 2574 | 2730 | 7134 | 19596 | 874559 | 157257 | 141674 | 25 |

[Checkpoint refinement](checkpoints.mjs) compared 101212 composed histories against independent completions at 5585269 checkpoints. In 753028 single deliveries, no previously decided answer became pending. The samples can disprove early answers. Separate tests establish deadlines. [Selection bounds](composition-review.mjs) covered 21504 width intervals and signed cuts. [Credit](credit.mjs) compared 174 alternative selections and residual grants with the independent cursor. 10 checks accepted several residual bindings per grant. 3 checks distinguished the extra Error from a stored one.

[Cursor refinement](cursor-refinement.mjs) checked 27534 pull orders over 16398 runs. Each previously delivered field had to survive later control deliveries.

[Supplier checks](suppliers.mjs) visited 1 placement on a dense 100,000-cell pending write including one point read. A graph with 64 shared forks required 256 edit evaluations. Eleven reads before and after placement certification evaluated 2 edits. In 4 range cases, the pending reader released all unrequested and delivered slots before the next wake. In 4 length cases, the reader released the original Array and spent inputs while another input stayed pending. Both completion and cancellation released the final input.

[Overwrite](overwrite.mjs) checked 69786 literal cases and 6240 pairs of equivalent literal and compressed layouts, including sparse write destinations. It also checked 81312 intervals against native writes across all feasible widths.

The scalar and view driver made 19332 all-ready comparisons plus 3 alias checks. The compact test used up to 1000000000 repetitions and 536870912 pattern entries. It also checked 40 finite cycle expansions.

[Moving gaps](reports.mjs) checked 5811 edit and cut combinations with distinct leaves and 5811 with one repeated leaf. Each comparison uses all possible prefix widths and the failed endpoint. The compact contraction and insertion control used 536870912 source cells.

[Parked readers](supply.mjs) followed 3647 schedules through 11816 port checkpoints. They compared 165424 scalar fields and 47264 ranges against the issued scan. The live evaluator collapsed 3943 ports. These checks cover delivery given a changed input. The public kernel must still supply those notifications.

[Installed length readers](live-widths.mjs) use one chain of prefix cuts shared by 32 readers or one reader per retained prefix. Install the readers in the stated order before delivering any inputs. Input reads include installation. Updates count shared block edges. Checks count reconsidered groups of readers.

| Edit | N | Install | Deliver | Readers | Registrations | Input reads | Block joins | Updates | Checks | Deliveries |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| slice | 512 | shared | forward | 32 | 512 | 1536 | 511 | 4608 | 1 | 32 |
| slice | 512 | newest | forward | 512 | 512 | 1536 | 511 | 4608 | 2305 | 512 |
| slice | 512 | shared | reverse | 32 | 512 | 1536 | 511 | 4608 | 1 | 32 |
| slice | 512 | newest | reverse | 512 | 512 | 1536 | 511 | 4608 | 2305 | 512 |
| concat | 512 | oldest | forward | 512 | 512 | 1024 | 511 | 4608 | 2305 | 512 |
| concat | 512 | newest | forward | 512 | 512 | 1024 | 511 | 4608 | 2305 | 512 |
| concat | 512 | oldest | reverse | 512 | 512 | 1024 | 511 | 4608 | 4354 | 512 |
| concat | 512 | newest | reverse | 512 | 512 | 1024 | 511 | 4608 | 4354 | 512 |
| slice | 10000 | shared | forward | 32 | 10000 | 30000 | 9995 | 123456 | 5 | 32 |
| slice | 10000 | newest | forward | 10000 | 10000 | 30000 | 9995 | 123456 | 64613 | 10000 |
| slice | 10000 | shared | reverse | 32 | 10000 | 30000 | 9995 | 123456 | 5 | 32 |
| slice | 10000 | newest | reverse | 10000 | 10000 | 30000 | 9995 | 123456 | 64613 | 10000 |
| concat | 10000 | oldest | forward | 10000 | 10000 | 20000 | 9995 | 123456 | 64613 | 10000 |
| concat | 10000 | newest | forward | 10000 | 10000 | 20000 | 9995 | 123456 | 64613 | 10000 |
| concat | 10000 | oldest | reverse | 10000 | 10000 | 20000 | 9995 | 123456 | 124226 | 10000 |
| concat | 10000 | newest | reverse | 10000 | 10000 | 20000 | 9995 | 123456 | 124226 | 10000 |

After one cancellation and a zero-width proof, all other wakes left the input read count at 1025. 392 checkpoint comparisons included negative ends, failure, zero-width parts and overflow. 56 further checks distinguished a selected producer from a received failure. Closing and reopening readers exercised 2178 more prefix checks. 18380 mixed-history checkpoints used the issued evaluator as the independent scan. 8 focused checks covered supplied operands, reader conditions and failure.

Each run below retained every prefix. Slice endpoints decrease in issuance order. Push and pop insert one edit into a concat history. Shared and distinct producers stay open on supplied empty Arrays. Proof steps count descents to locate a failure.

| History | N | Deliver | Input reads | Registrations | Updates | Checks | Proof steps | Deliveries |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| slice | 256 | forward | 768 | 256 | 2048 | 2884 | 0 | 256 |
| slice | 256 | reverse | 768 | 256 | 2048 | 1922 | 0 | 256 |
| push | 256 | forward | 512 | 256 | 2040 | 1025 | 0 | 256 |
| push | 256 | reverse | 512 | 256 | 2040 | 1796 | 0 | 256 |
| pop | 256 | forward | 512 | 256 | 2040 | 1025 | 0 | 256 |
| pop | 256 | reverse | 512 | 256 | 2040 | 1796 | 0 | 256 |
| trimBy | 256 | forward | 512 | 256 | 2048 | 1025 | 0 | 256 |
| trimBy | 256 | reverse | 512 | 256 | 2048 | 1025 | 0 | 256 |
| shared | 256 | forward | 512 | 512 | 2048 | 256 | 0 | 256 |
| shared | 256 | reverse | 512 | 512 | 2048 | 2627 | 0 | 256 |
| distinct | 256 | forward | 512 | 512 | 2048 | 256 | 0 | 256 |
| distinct | 256 | reverse | 512 | 512 | 2048 | 2627 | 0 | 256 |
| slice | 512 | forward | 1536 | 512 | 4608 | 6767 | 0 | 512 |
| slice | 512 | reverse | 1536 | 512 | 4608 | 4354 | 0 | 512 |
| push | 512 | forward | 1024 | 512 | 4599 | 2305 | 0 | 512 |
| push | 512 | reverse | 1024 | 512 | 4599 | 4100 | 0 | 512 |
| pop | 512 | forward | 1024 | 512 | 4599 | 2305 | 0 | 512 |
| pop | 512 | reverse | 1024 | 512 | 4599 | 4100 | 0 | 512 |
| trimBy | 512 | forward | 1024 | 512 | 4608 | 2305 | 0 | 512 |
| trimBy | 512 | reverse | 1024 | 512 | 4608 | 2305 | 0 | 512 |
| shared | 512 | forward | 1024 | 1024 | 4608 | 512 | 0 | 512 |
| shared | 512 | reverse | 1024 | 1024 | 4608 | 6019 | 0 | 512 |
| distinct | 512 | forward | 1024 | 1024 | 4608 | 512 | 0 | 512 |
| distinct | 512 | reverse | 1024 | 1024 | 4608 | 6019 | 0 | 512 |
| slice | 1024 | forward | 3072 | 1024 | 10240 | 15247 | 0 | 1024 |
| slice | 1024 | reverse | 3072 | 1024 | 10240 | 9730 | 0 | 1024 |
| push | 1024 | forward | 2048 | 1024 | 10230 | 5121 | 0 | 1024 |
| push | 1024 | reverse | 2048 | 1024 | 10230 | 9220 | 0 | 1024 |
| pop | 1024 | forward | 2048 | 1024 | 10230 | 5121 | 0 | 1024 |
| pop | 1024 | reverse | 2048 | 1024 | 10230 | 9220 | 0 | 1024 |
| trimBy | 1024 | forward | 2048 | 1024 | 10240 | 5121 | 0 | 1024 |
| trimBy | 1024 | reverse | 2048 | 1024 | 10240 | 5121 | 0 | 1024 |
| shared | 1024 | forward | 2048 | 2048 | 10240 | 1024 | 0 | 1024 |
| shared | 1024 | reverse | 2048 | 2048 | 10240 | 13571 | 0 | 1024 |
| distinct | 1024 | forward | 2048 | 2048 | 10240 | 1024 | 0 | 1024 |
| distinct | 1024 | reverse | 2048 | 2048 | 10240 | 13571 | 0 | 1024 |

The retained port visited 10000 issued links cold and 0 after automatic collapse. The history test used 20000 held writes interleaved with appends.

| Source length | Point workload including early stop, slot reads | Narrow width and point workload, slot reads |
| --- | --- | --- |
| 1000 | 5 | 3 |
| 100000 | 5 | 3 |

Distinct reachable choice records after visiting every destination of a copy with a held source start

| Input length | Choice records |
| --- | --- |
| 128 | 704 |
| 256 | 1600 |
| 512 | 3584 |
| 1024 | 7936 |
| 2048 | 17408 |

Reachable weak targets on the removed splice port. Length and range readers share the live capture. The range can still select the second cell. The first cell and the inserted argument are already unreachable while the count is held. The same handle survives settlement.

| Stage | Argument | Excluded | Selected | Original edit binding |
| --- | --- | --- | --- | --- |
| issued | 0 | 0 | 1 | 1 |
| restricted | 0 | 0 | 1 | 0 |
| released | 0 | 0 | 0 | 0 |
