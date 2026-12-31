# Phase 2 measurements

Generated from the isolated [pilot trials](README.md) on 11th Gen Intel(R) Core(TM) i5-1135G7 @ 2.40GHz, Node v24.14.1. The [original run](baseline.json) fixes the budgets. Each public column takes the median of the three mode medians. A held payload is slot 0 and a held producer is the upstream slice end. A settled point has no write. The two copies preserve the receiver. Overwrite and append both write.

## Healthy calls

Each cell gives microseconds / sampled bytes per execution. The last columns list all five elapsed samples and all three allocation samples for the standalone pilot. The pilot constructs the pure input and evaluates held cases at both checkpoints. The public pair includes execution, reception, ownership and publication. See the [method and limits](../../docs/array-engine-architecture.md#healthy-path-budget).

Median slowest / fastest spread in time and allocation respectively was 1.221 and 1.066 for the calibration, 1.534 and 1.066 for the repeat and 1.691 and 1.177 for the pilot.

| Case | N | Calibration | Public repeat | Ceiling | Pilot | Time samples | Byte samples |
| --- | --- | --- | --- | --- | --- | --- | --- |
| point ready | 4 | 48.8 / 30213 | 71.7 / 30285 | 61 / 34744.95 | 5.1 / 3690 | 5 5.1 6.4 4.6 11.4 | 3690 3473 3987 |
| point ready | 8 | 45.9 / 37052 | 54.7 / 39336 | 57.375 / 42609.8 | 3.1 / 4118 | 3.1 3.5 2.8 5.7 2.5 | 5148 4118 3991 |
| point ready | 16 | 58.1 / 55600 | 85.2 / 53391 | 72.625 / 63940 | 9.3 / 6177 | 10 9.3 9.8 8.4 8.9 | 5795 6177 6820 |
| point payload | 4 | 62.9 / 43489 | 108.9 / 43740 | 78.625 / 50012.35 | 7.6 / 5659 | 8.7 5 4.6 7.6 7.6 | 5532 7207 5659 |
| point payload | 8 | 73.7 / 51017 | 101.6 / 55527 | 92.125 / 58669.55 | 5.1 / 7202 | 8.7 5 6.4 5.1 5.1 | 7202 7974 6559 |
| point payload | 16 | 84.4 / 71842 | 114.8 / 67643 | 105.5 / 82618.3 | 7.7 / 9653 | 13.8 7.5 5 7.7 9.5 | 10299 7724 9653 |
| point producer | 4 | 303.9 / 140618 | 388.3 / 141307 | 379.875 / 161710.7 | 24.1 / 13105 | 30.8 21.2 24.1 25 14.4 | 12464 14130 13105 |
| point producer | 8 | 298.9 / 149655 | 400.1 / 148679 | 373.625 / 172103.25 | 18.7 / 15556 | 15.3 18.7 22.7 26.3 15.5 | 15036 15556 15809 |
| point producer | 16 | 294 / 171633 | 401 / 172644 | 367.5 / 197377.95 | 17.7 / 15939 | 15.4 15.3 24.6 29.2 17.7 | 17353 15939 14693 |
| slice ready | 4 | 118 / 79242 | 136.4 / 78258 | 147.5 / 91128.3 | 10.6 / 6945 | 11.6 10.6 10.8 10 9.5 | 6172 8226 6945 |
| slice ready | 8 | 115.8 / 86716 | 197.8 / 89214 | 144.75 / 99723.4 | 9.2 / 8748 | 9.2 11.6 12.4 8.8 9 | 9900 8483 8748 |
| slice ready | 16 | 136.1 / 107086 | 219.3 / 103958 | 170.125 / 123148.9 | 6.9 / 9263 | 6.3 6.2 6.9 9.8 6.9 | 9263 11318 9000 |
| slice payload | 4 | 157.5 / 100653 | 198.4 / 99302 | 196.875 / 115750.95 | 13.8 / 11948 | 13.7 15.7 13.6 13.8 16.5 | 13623 11948 11694 |
| slice payload | 8 | 175.4 / 109834 | 226.2 / 111523 | 219.25 / 126309.1 | 17.9 / 13369 | 12.9 16.5 22.2 17.9 20.8 | 13369 12853 15812 |
| slice payload | 16 | 171.9 / 127059 | 240.3 / 126166 | 214.875 / 146117.85 | 22.2 / 13892 | 24.7 25.4 22.2 15.1 12.4 | 13634 18511 13892 |
| slice producer | 4 | 453 / 235769 | 543.2 / 235467 | 566.25 / 271134.35 | 20.2 / 19475 | 43.9 21.1 19.9 20.2 19.3 | 21067 15671 19475 |
| slice producer | 8 | 465.3 / 254207 | 592.2 / 249229 | 581.625 / 292338.05 | 28.9 / 18375 | 28.9 29 24.7 19.9 31.5 | 18376 18375 16321 |
| slice producer | 16 | 444.2 / 268830 | 643.9 / 268225 | 555.25 / 309154.5 | 25.8 / 22405 | 23.2 25.8 26.5 23.8 30.9 | 20948 22405 22617 |
| overwrite ready | 4 | 86.6 / 59838 | 116.9 / 60304 | 108.25 / 68813.7 | 17 / 6820 | 17 18.2 17.5 14.6 13.6 | 7844 6820 6683 |
| overwrite ready | 8 | 95.3 / 67831 | 116 / 67610 | 119.125 / 78005.65 | 8.8 / 8229 | 14.2 8.8 9.1 8.2 5.6 | 8229 7714 8261 |
| overwrite ready | 16 | 106.9 / 81981 | 144.7 / 83494 | 133.625 / 94278.15 | 7.3 / 9522 | 8 7.2 10.5 7.3 6.9 | 8618 10548 9522 |
| overwrite payload | 4 | 88.4 / 60586 | 129.7 / 61245 | 110.5 / 69673.9 | 14.8 / 12090 | 22.8 25.1 12.2 11 14.8 | 12850 12090 11746 |
| overwrite payload | 8 | 100.5 / 70262 | 139.1 / 69747 | 125.625 / 80801.3 | 35.1 / 15176 | 44.6 36.3 35.1 21.7 25.9 | 14400 15306 15176 |
| overwrite payload | 16 | 109 / 88127 | 173.6 / 86407 | 136.25 / 101346.05 | 33 / 17489 | 46.6 28 33 28.9 36.9 | 15821 17489 17489 |
| overwrite producer | 4 | 394.2 / 151537 | 422.7 / 152423 | 492.75 / 174267.55 | 35.7 / 19791 | 35.7 31.2 30.3 51.9 40.1 | 20553 19791 18884 |
| overwrite producer | 8 | 326.8 / 166217 | 413.5 / 164427 | 408.5 / 191149.55 | 41.7 / 22106 | 32.5 32.5 47.6 41.7 47.8 | 22376 20942 22106 |
| overwrite producer | 16 | 412 / 186708 | 511.9 / 186153 | 515 / 214714.2 | 50.6 / 25842 | 47.7 53.7 50.6 39.4 51.2 | 24289 25842 28796 |
| append ready | 4 | 145.1 / 77354 | 177.6 / 79573 | 181.375 / 88957.1 | 18.2 / 8248 | 15.3 11.1 18.7 19.3 18.2 | 8248 9130 7457 |
| append ready | 8 | 135.1 / 85655 | 168 / 86767 | 168.875 / 98503.25 | 14.2 / 8889 | 14.2 16.8 13.3 12 14.6 | 9262 6303 8889 |
| append ready | 16 | 147.5 / 102929 | 177.2 / 108815 | 184.375 / 118368.35 | 11.1 / 11068 | 9 15.2 15.6 9.4 11.1 | 11068 12098 10041 |
| append payload | 4 | 156.2 / 94300 | 236.8 / 94353 | 195.25 / 108445 | 15.7 / 13623 | 17.8 15 14.9 25.2 15.7 | 13623 11572 14959 |
| append payload | 8 | 152.4 / 104112 | 198 / 105515 | 190.5 / 119728.8 | 15 / 16392 | 17.9 15 14.2 14.1 20 | 14535 17756 16392 |
| append payload | 16 | 172.6 / 120961 | 237.6 / 121235 | 215.75 / 139105.15 | 31.3 / 18933 | 31.3 39.3 30 48.4 24.2 | 18135 20472 18933 |
| append producer | 4 | 408.5 / 207988 | 530.2 / 215536 | 510.625 / 239186.2 | 28.9 / 21835 | 28.9 32 27.8 29.2 28.7 | 22620 21835 20691 |
| append producer | 8 | 426.7 / 225183 | 526.7 / 218052 | 533.375 / 258960.45 | 37.3 / 24825 | 29.5 45.1 39.9 30.1 37.3 | 24795 24825 25831 |
| append producer | 16 | 455.7 / 240376 | 483.6 / 248130 | 569.625 / 276432.4 | 51.5 / 24798 | 66.6 51.5 43.5 45.6 56.5 | 24798 22614 27253 |
| dense ready | 4 | 110.7 / 63863 | 129.2 / 68880 | 138.375 / 73442.45 | 14.9 / 6186 | 17.1 14.9 16.6 8 11.8 | 5787 7583 6186 |
| dense ready | 8 | 116.2 / 73430 | 145.5 / 76071 | 145.25 / 84444.5 | 7.2 / 6177 | 14.7 14 7.2 6.7 6.7 | 6177 6946 6171 |
| dense ready | 16 | 119.3 / 97697 | 179.4 / 96582 | 149.125 / 112351.55 | 7.7 / 9536 | 16.6 7.7 7.5 7.5 11.8 | 9519 9548 9536 |
| dense payload | 4 | 159.8 / 93041 | 171.7 / 90057 | 199.75 / 106997.15 | 12.6 / 10554 | 16 12.6 12.2 16.2 11.3 | 10430 10554 12352 |
| dense payload | 8 | 174.3 / 104209 | 284.4 / 104241 | 217.875 / 119840.35 | 17 / 13901 | 14.7 17 12.5 20.2 18.6 | 12862 13901 14416 |
| dense payload | 16 | 186.5 / 128991 | 234.1 / 129055 | 233.125 / 148339.65 | 17.8 / 13756 | 17.8 20.5 13.7 13.7 21.6 | 13756 13377 15681 |
| dense producer | 4 | 384.8 / 206627 | 478.1 / 207826 | 481 / 237621.05 | 21.4 / 18123 | 24.6 22.3 19.3 21.4 18.9 | 20171 17751 18123 |
| dense producer | 8 | 411.1 / 218767 | 519.1 / 216542 | 513.875 / 251582.05 | 21.8 / 19401 | 21.8 20.9 24.8 32.7 19.8 | 19911 19401 16586 |
| dense producer | 16 | 423.4 / 243337 | 547.1 / 253707 | 529.25 / 279837.55 | 27.2 / 21586 | 26.3 27.2 18.3 37.4 32.8 | 19173 21586 24821 |

Of 45 matched rows, 0 exceeded a fixed limit in the standalone pilot. For the unchanged public repeat, 31 exceeded a time limit and 0 exceeded an allocation limit.

Median ratios across matched rows for elapsed time / sampled allocation were 1.292 / 1.002 for the public repeat relative to calibration and 0.07 / 0.11 for the standalone pilot relative to the public repeat. These are separate processes in one run. The public repeat measures session drift. The standalone pilot omits kernel work. An alternating comparison of both complete public routes remains due at integration.

### Work and growth

Growth is pilot time / bytes at 16 cells relative to 4. The remaining columns give pilot work at 8, including initial construction. A held case includes one shared input contribution. Projection work and open questions count even when the input later succeeds. No trial constructs a structural set, marker, view projection, cursor or capacity monitor, or parks a reader on the pure scan.

| Case | Growth | Spans / branches | Transfers / links | Point / Shape | Blockers / choices | Ready at issue | Tail at issue |
| --- | --- | --- | --- | --- | --- | --- | --- |
| point ready | 1.824 / 1.674 | 8 / 7 | 0 / 1 | 1 / 0 | 0 / 0 | yes | 7 |
| point payload | 1.013 / 1.706 | 8 / 7 | 0 / 1 | 2 / 0 | 1 / 0 | waiting on value | 7 |
| point producer | 0.734 / 1.216 | 8 / 7 | 2 / 2 | 2 / 0 | 2 / 1 | waiting on value | pending |
| slice ready | 0.651 / 1.334 | 8 / 7 | 1 / 2 | 1 / 1 | 0 / 0 | yes | 7 |
| slice payload | 1.609 / 1.163 | 8 / 7 | 2 / 2 | 2 / 2 | 1 / 0 | waiting on value | 7 |
| slice producer | 1.277 / 1.15 | 8 / 7 | 4 / 3 | 2 / 2 | 2 / 1 | waiting on value, length | pending |
| overwrite ready | 0.429 / 1.396 | 9 / 12 | 1 / 3 | 1 / 1 | 0 / 0 | yes | 7 |
| overwrite payload | 2.23 / 1.447 | 10 / 17 | 2 / 3 | 2 / 2 | 1 / 0 | yes | 7 |
| overwrite producer | 1.417 / 1.306 | 10 / 12 | 4 / 4 | 2 / 2 | 2 / 1 | waiting on value, length | pending |
| append ready | 0.61 / 1.342 | 9 / 10 | 1 / 3 | 1 / 1 | 0 / 0 | yes | 9 |
| append payload | 1.994 / 1.39 | 10 / 13 | 2 / 3 | 2 / 2 | 1 / 0 | yes | 9 |
| append producer | 1.782 / 1.136 | 10 / 10 | 4 / 4 | 2 / 2 | 1 / 1 | waiting on value, length, ack | 9 |
| dense ready | 0.517 / 1.542 | 8 / 7 | 1 / 2 | 1 / 1 | 0 / 0 | yes | 7 |
| dense payload | 1.413 / 1.303 | 8 / 7 | 2 / 2 | 2 / 2 | 1 / 0 | yes | 7 |
| dense producer | 1.271 / 1.191 | 8 / 7 | 4 / 3 | 2 / 2 | 2 / 1 | waiting on value, length | pending |

## Rope, builder and rejoin

Times are median milliseconds per construction including the two restrictions and rejoin. The repeated case uses a single run and 50,000 calls per batch. Both implementations use the same placement inputs. Counts list joins, spans, branches and restrictions. Work and elapsed exponents are separate least-squares fits of log cost on log N.

| Data | N | Old ms | Pilot ms | Ratio | Old counts | Pilot counts |
| --- | --- | --- | --- | --- | --- | --- |
| dense | 10000 | 3.60546 | 3.21168 | 0.891 | 10021 10001 10020 34 | 10021 10000 10020 34 |
| dense | 30000 | 12.940633 | 10.664167 | 0.824 | 30017 30001 30016 37 | 30017 30000 30016 37 |
| dense | 100000 | 23.1974 | 20.9247 | 0.902 | 100023 100001 100022 40 | 100023 100000 100022 40 |
| repeated | 1000 | 0.000701 | 0.000653 | 0.932 | 2 5 1 2 | 2 4 1 2 |
| repeated | 1000000 | 0.000674 | 0.000464 | 0.688 | 2 5 1 2 | 2 4 1 2 |
| repeated | 1000000000 | 0.00069 | 0.000557 | 0.807 | 2 5 1 2 | 2 4 1 2 |

| Data | Elapsed old / new | Visits old / new |
| --- | --- | --- |
| dense | 0.803 / 0.81 | 0.999 / 0.999 |
| repeated | -0.001 / -0.012 | 0 / 0 |

## Shrinking widths

First compare with the incumbent numeric provider alone. It rejoins a projected suffix with its protected prefix using the original continuations, without public command or storage work. It retains all 2H answers and checks every value. Use the same sizes and delivery order as the standalone trial. Its medians cover 12 trials. The two additional public harnesses have identical propagation counters. For timing, the second takes its cut and slack arithmetic from the pilot. Both deliver each count on a separate turn. The public columns give medians over 20 runs per size and variant across two process orders. The standalone projection runs in isolation. After three warmups take the median across 12 batches of 256 histories at each size, alternating the order. Include all samples in both the per-call medians and the batch means. Each pair is issuance / settlement. Times are milliseconds. Visit counts include export in settlement.

| N | Numeric incumbent | Standalone median | Standalone mean | Public | Substitution | Public visits | Pure visits | Public / pure peaks | Pure notifications / batches |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 120 | 1.177 / 3.819 | 0.012 / 0.027 | 0.014 / 0.03 | 64.779 / 59.282 | 65.647 / 57.636 | 36320 / 26888 | 481 / 2371 | 1009 / 239 | 239 / 40 |
| 240 | 2.44 / 10.852 | 0.02 / 0.045 | 0.023 / 0.053 | 119.819 / 119.968 | 119.745 / 119.661 | 72800 / 55834 | 961 / 4765 | 2010 / 479 | 479 / 80 |
| 480 | 5.296 / 29.696 | 0.038 / 0.088 | 0.045 / 0.108 | 218.013 / 255.351 | 215.935 / 262.734 | 145760 / 115775 | 1921 / 9565 | 4011 / 959 | 959 / 160 |

Fitted issuance / settlement exponents for elapsed time were 1.085 / 1.479 for the numeric incumbent, 0.851 / 0.841 for standalone medians, 0.875 / 0.929 for standalone means, 0.875 / 1.053 for the public incumbent and 0.859 / 1.094 with arithmetic substituted. The visit exponents were 1.002 / 1.053 for both public variants and 0.999 / 1.006 for the standalone projection.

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
| splice | Complete | 78.937 / 78 | 63.999 / 86 | 0.811 | 1.103 |
| splice | Stream | 59.36 / 78 | 62.66 / 78 | 1.056 | 1 |
| splice | Scatter | 59.292 / 70.5 | 59.76 / 78 | 1.008 | 1.106 |
| with | Complete | 59.155 / 70.5 | 61.727 / 78 | 1.043 | 1.106 |
| with | Stream | 66.68 / 78.5 | 64.659 / 86.5 | 0.97 | 1.102 |
| with | Scatter | 63.787 / 78 | 66.363 / 78 | 1.04 | 1 |
| toReversed | Complete | 58.976 / 62.5 | 58.997 / 78 | 1 | 1.248 |
| toReversed | Stream | 63.722 / 78 | 54.299 / 62.5 | 0.852 | 0.801 |
| toReversed | Scatter | 70.283 / 93 | 69.665 / 78 | 0.991 | 0.839 |
| with after concat | Complete | 64.178 / 93.5 | 64.88 / 78 | 1.011 | 0.834 |
| with after concat | Stream | 65.444 / 93.5 | 65.992 / 94 | 1.008 | 1.005 |
| with after concat | Scatter | 64.851 / 93.5 | 71.85 / 101.5 | 1.108 | 1.086 |

## Composed edits and retained captures

[Review trials](README.md#composed-edits-and-retained-captures) exercise the pure engine outside the frozen cases. Each run includes all issued checkpoints. Each order counts one legal reader history. A matching sample earns no timing credit.

Refinement counts each follow-up as a separate program and each policy as a run. Interleavings uses 392 edit sequences. Its IDs include the outcome pair and delivery order, giving six runs per sequence.

| Controls | Program IDs | Runs | Reader orders | Effects | Exact questions | Required waits | Sample matches | Sample waits |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| [refinement](refinement.mjs) | 10476 | 15714 | 55679 | 61284 | 4690933 | 252960 | 822057 | 228 |
| [interleavings](interleavings.mjs) | 2352 | 2352 | 6472 | 17976 | 627571 | 126074 | 107164 | 0 |

[Overwrite](overwrite.mjs) checked 69786 literal cases and 6240 pairs of equivalent literal and compressed layouts, including sparse write destinations. It also checked 81312 intervals against native writes across all feasible widths.

The scalar and view driver made 19332 all-ready comparisons plus 3 alias checks. The compact test used up to 1000000000 repetitions and 536870912 pattern entries. It also checked 40 finite cycle expansions.

[Moving gaps](reports.mjs) checked 5811 edit and cut combinations with distinct leaves and 5811 with one repeated leaf. Each comparison uses all possible prefix widths and the failed endpoint. The compact contraction and insertion control used 536870912 source cells.

[Parked readers](supply.mjs) followed 3629 schedules through 11330 port checkpoints. They compared 147290 scalar fields and 45320 ranges against the issued scan. The live evaluator collapsed 3781 ports. These checks cover delivery given a changed input. The public kernel must still supply those notifications.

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
