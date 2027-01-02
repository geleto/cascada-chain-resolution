# Phase 2 measurements

Generated from the isolated [pilot trials](README.md) on 11th Gen Intel(R) Core(TM) i5-1135G7 @ 2.40GHz, Node v24.14.1. The [original run](baseline.json) fixes the budgets. Each public column takes the median of the three mode medians. A held payload is slot 0 and a held producer is the upstream slice end. A settled point has no write. The two copies preserve the receiver. Overwrite and append both write.

## Healthy calls

Each cell gives microseconds / sampled bytes per execution. The last columns list all five elapsed samples and all three allocation samples for the standalone pilot. The pilot constructs the pure input and evaluates held cases at both checkpoints. The public pair includes execution, reception, ownership and publication. See the [method and limits](../../docs/array-engine-architecture.md#healthy-path-budget).

Median slowest / fastest spread in time and allocation respectively was 1.221 and 1.066 for the calibration, 1.53 and 1.07 for the repeat and 1.632 and 1.127 for the pilot.

| Case | N | Calibration | Public repeat | Ceiling | Pilot | Time samples | Byte samples |
| --- | --- | --- | --- | --- | --- | --- | --- |
| point ready | 4 | 48.8 / 30213 | 57.2 / 29067 | 61 / 34744.95 | 5.4 / 3609 | 5.4 5.3 5.8 5 12.5 | 3728 3609 3476 |
| point ready | 8 | 45.9 / 37052 | 65.5 / 38961 | 57.375 / 42609.8 | 3.4 / 5274 | 3.3 4.4 3.4 5.3 2.9 | 5015 5274 5277 |
| point ready | 16 | 58.1 / 55600 | 77.9 / 55297 | 72.625 / 63940 | 5.1 / 6571 | 9.5 5.8 5.1 4.5 3.4 | 5146 8239 6571 |
| point payload | 4 | 62.9 / 43489 | 85.8 / 43080 | 78.625 / 50012.35 | 6.7 / 6434 | 6.6 9.8 6.7 6.2 9.3 | 6432 6689 6434 |
| point payload | 8 | 73.7 / 51017 | 92.4 / 50948 | 92.125 / 58669.55 | 5.1 / 7849 | 5 5.1 6.9 7.3 4.7 | 9395 7849 7466 |
| point payload | 16 | 84.4 / 71842 | 124.4 / 68194 | 105.5 / 82618.3 | 6.9 / 7595 | 10.9 9.2 5.5 5.1 6.9 | 7469 7595 7596 |
| point producer | 4 | 303.9 / 140618 | 373.9 / 139671 | 379.875 / 161710.7 | 28.5 / 14808 | 28.5 35.5 34.3 24.1 25.8 | 14808 14912 14523 |
| point producer | 8 | 298.9 / 149655 | 447.3 / 145814 | 373.625 / 172103.25 | 24.6 / 14398 | 32.7 16 24.6 16.4 27.7 | 14398 14527 14397 |
| point producer | 16 | 294 / 171633 | 416.8 / 169729 | 367.5 / 197377.95 | 20.3 / 17086 | 18.5 15 22.9 29.5 20.3 | 16072 19268 17086 |
| slice ready | 4 | 118 / 79242 | 157 / 79162 | 147.5 / 91128.3 | 11.9 / 7849 | 11.9 12.2 12.2 10.3 8.1 | 6303 7849 8233 |
| slice ready | 8 | 115.8 / 86716 | 199.6 / 88691 | 144.75 / 99723.4 | 10.6 / 8354 | 10.6 11.1 13.1 5.8 8.4 | 7590 8363 8354 |
| slice ready | 16 | 136.1 / 107086 | 222.7 / 103472 | 170.125 / 123148.9 | 7.6 / 11965 | 16.1 13.6 7.6 7.5 7.6 | 11965 12477 11184 |
| slice payload | 4 | 157.5 / 100653 | 230.4 / 101438 | 196.875 / 115750.95 | 15.9 / 11959 | 13.4 16.8 13.1 17.2 15.9 | 13111 11959 11952 |
| slice payload | 8 | 175.4 / 109834 | 231 / 108013 | 219.25 / 126309.1 | 16.7 / 12984 | 12.8 15.8 16.7 23.8 40.9 | 12860 12984 14535 |
| slice payload | 16 | 171.9 / 127059 | 265.3 / 129020 | 214.875 / 146117.85 | 14.2 / 15081 | 16.9 24.7 13.7 14.2 10.8 | 13765 15304 15081 |
| slice producer | 4 | 453 / 235769 | 646.9 / 237359 | 566.25 / 271134.35 | 24.9 / 19934 | 27 24.6 24.5 25.1 24.9 | 17487 20306 19934 |
| slice producer | 8 | 465.3 / 254207 | 684.1 / 250661 | 581.625 / 292338.05 | 30.6 / 20449 | 30.5 27.5 30.6 32.8 38.7 | 20696 19669 20449 |
| slice producer | 16 | 444.2 / 268830 | 621.5 / 269163 | 555.25 / 309154.5 | 31.7 / 21349 | 31.7 33.4 31.4 26.5 32.3 | 22103 21207 21349 |
| overwrite ready | 4 | 86.6 / 59838 | 114 / 54814 | 108.25 / 68813.7 | 17 / 7084 | 16.3 16.3 17 17.7 17.3 | 7084 7713 6304 |
| overwrite ready | 8 | 95.3 / 67831 | 110.7 / 64741 | 119.125 / 78005.65 | 10.8 / 9261 | 19.2 13.3 7 9.8 10.8 | 9261 9909 8753 |
| overwrite ready | 16 | 106.9 / 81981 | 179.7 / 82252 | 133.625 / 94278.15 | 9.6 / 10036 | 10.2 9.6 13 8.3 8.2 | 9653 10682 10036 |
| overwrite payload | 4 | 88.4 / 60586 | 118.5 / 62664 | 110.5 / 69673.9 | 12 / 13765 | 20.5 20.2 11.7 11.8 12 | 14784 13120 13765 |
| overwrite payload | 8 | 100.5 / 70262 | 129.2 / 69721 | 125.625 / 80801.3 | 35.6 / 16474 | 32.8 28 35.6 39.2 45.7 | 14533 16474 17374 |
| overwrite payload | 16 | 109 / 88127 | 163.2 / 87330 | 136.25 / 101346.05 | 30.3 / 21111 | 42.6 30.2 30.3 37.6 27 | 21731 21111 18149 |
| overwrite producer | 4 | 394.2 / 151537 | 484.2 / 155439 | 492.75 / 174267.55 | 47 / 21342 | 75 47 47 46.2 68.3 | 21342 22235 19795 |
| overwrite producer | 8 | 326.8 / 166217 | 439.3 / 164994 | 408.5 / 191149.55 | 43.8 / 20461 | 43.8 37.8 50.5 35.7 52.7 | 20182 20461 23538 |
| overwrite producer | 16 | 412 / 186708 | 442.5 / 183436 | 515 / 214714.2 | 49.5 / 25083 | 64.4 49.5 49.5 48.1 36.8 | 25581 24832 25083 |
| append ready | 4 | 145.1 / 77354 | 182 / 79540 | 181.375 / 88957.1 | 17.9 / 7342 | 22.6 16.7 25.2 17.9 16.3 | 7211 7342 8883 |
| append ready | 8 | 135.1 / 85655 | 171.5 / 84956 | 168.875 / 98503.25 | 11.3 / 7850 | 10.7 13.5 12.5 9.9 11.3 | 8236 7850 7072 |
| append ready | 16 | 147.5 / 102929 | 184.1 / 103867 | 184.375 / 118368.35 | 9.6 / 9948 | 9.6 9.7 7.9 8.4 10.8 | 9948 9914 11974 |
| append payload | 4 | 156.2 / 94300 | 244.4 / 96278 | 195.25 / 108445 | 16.9 / 15308 | 16.3 20.3 16.9 25.5 15.7 | 12984 15308 16706 |
| append payload | 8 | 152.4 / 104112 | 191.6 / 100507 | 190.5 / 119728.8 | 29.1 / 17645 | 29.1 22.4 40 23.6 29.3 | 18524 15584 17645 |
| append payload | 16 | 172.6 / 120961 | 240.8 / 120017 | 215.75 / 139105.15 | 29.7 / 18412 | 22.6 35.3 57 29.7 25.2 | 17247 19315 18412 |
| append producer | 4 | 408.5 / 207988 | 589.8 / 211048 | 510.625 / 239186.2 | 32.3 / 22365 | 32.3 33.3 37.7 28.5 27.6 | 20826 22365 24948 |
| append producer | 8 | 426.7 / 225183 | 500 / 223274 | 533.375 / 258960.45 | 40.6 / 24699 | 43.1 39.6 37.2 40.6 67.3 | 25327 24699 23441 |
| append producer | 16 | 455.7 / 240376 | 634 / 242262 | 569.625 / 276432.4 | 48.4 / 24288 | 54 52.3 25.6 48.4 38.5 | 23654 24288 26359 |
| dense ready | 4 | 110.7 / 63863 | 146.3 / 66625 | 138.375 / 73442.45 | 15.8 / 6436 | 9.7 15.8 16.8 15.4 18.5 | 3992 9259 6436 |
| dense ready | 8 | 116.2 / 73430 | 181.3 / 76866 | 145.25 / 84444.5 | 8.8 / 7210 | 14.8 15.3 8.7 8.8 7.6 | 6306 8998 7210 |
| dense ready | 16 | 119.3 / 97697 | 169.2 / 97237 | 149.125 / 112351.55 | 11.8 / 10049 | 12 6.8 11.8 14.1 11.7 | 12482 10040 10049 |
| dense payload | 4 | 159.8 / 93041 | 273.3 / 93082 | 199.75 / 106997.15 | 17.9 / 14295 | 20 17.9 15.8 17.2 20 | 14295 14540 13273 |
| dense payload | 8 | 174.3 / 104209 | 272.1 / 102682 | 217.875 / 119840.35 | 24.9 / 13512 | 18.6 24.9 17.7 31.2 30.2 | 10706 13512 14698 |
| dense payload | 16 | 186.5 / 128991 | 264.6 / 123020 | 233.125 / 148339.65 | 24.2 / 17870 | 32 24.2 16.2 16.2 24.5 | 14156 17870 20189 |
| dense producer | 4 | 384.8 / 206627 | 563.9 / 206120 | 481 / 237621.05 | 29.9 / 18934 | 41.5 26.6 29.4 29.9 30 | 21225 18902 18934 |
| dense producer | 8 | 411.1 / 218767 | 498.9 / 212919 | 513.875 / 251582.05 | 39.7 / 21599 | 39.1 40.5 46.7 39.7 34.2 | 19935 21986 21599 |
| dense producer | 16 | 423.4 / 243337 | 511.9 / 239614 | 529.25 / 279837.55 | 26.9 / 21216 | 26.9 34.6 29.8 26.1 26.2 | 21216 20589 21524 |

Of 45 matched rows, 0 exceeded a fixed limit in the standalone pilot. For the unchanged public repeat, 36 exceeded a time limit and 0 exceeded an allocation limit.

Median ratios across matched rows for elapsed time / sampled allocation were 1.391 / 0.993 for the public repeat relative to calibration and 0.07 / 0.117 for the standalone pilot relative to the public repeat. These are separate processes in one run. Applying the same multipliers to the public repeat for comparison gives 0 pilot time excesses and 0 allocation excesses. The fixed limits still govern. The public repeat measures session drift. The standalone pilot omits kernel work. An alternating comparison of both complete public routes remains due at integration.

### Work and growth

Growth is pilot time / bytes at 16 cells relative to 4. The remaining columns give pilot work at 8, including initial construction. A held case includes one shared input contribution. Projection work and open questions count even when the input later succeeds. No trial constructs a structural set, marker, view projection, cursor or capacity monitor, or parks a reader on the pure scan.

| Case | Growth | Spans / branches | Transfers / links | Point / Shape | Blockers / choices | Ready at issue | Tail at issue |
| --- | --- | --- | --- | --- | --- | --- | --- |
| point ready | 0.944 / 1.821 | 8 / 7 | 0 / 1 | 1 / 0 | 0 / 0 | yes | 7 |
| point payload | 1.03 / 1.18 | 8 / 7 | 0 / 1 | 2 / 0 | 1 / 0 | waiting on value | 7 |
| point producer | 0.712 / 1.154 | 8 / 7 | 2 / 2 | 2 / 0 | 2 / 1 | waiting on value | pending |
| slice ready | 0.639 / 1.524 | 8 / 7 | 1 / 2 | 1 / 1 | 0 / 0 | yes | 7 |
| slice payload | 0.893 / 1.261 | 8 / 7 | 2 / 2 | 2 / 2 | 1 / 0 | waiting on value | 7 |
| slice producer | 1.273 / 1.071 | 8 / 7 | 4 / 3 | 2 / 2 | 2 / 1 | waiting on value, length | pending |
| overwrite ready | 0.565 / 1.417 | 9 / 12 | 1 / 3 | 1 / 1 | 0 / 0 | yes | 7 |
| overwrite payload | 2.525 / 1.534 | 10 / 17 | 2 / 3 | 2 / 2 | 1 / 0 | yes | 7 |
| overwrite producer | 1.053 / 1.175 | 10 / 12 | 4 / 4 | 2 / 2 | 2 / 1 | waiting on value, length | pending |
| append ready | 0.536 / 1.355 | 9 / 10 | 1 / 3 | 1 / 1 | 0 / 0 | yes | 9 |
| append payload | 1.757 / 1.203 | 10 / 13 | 2 / 3 | 2 / 2 | 1 / 0 | yes | 9 |
| append producer | 1.498 / 1.086 | 10 / 10 | 4 / 4 | 2 / 2 | 1 / 1 | waiting on value, length, ack | 9 |
| dense ready | 0.747 / 1.561 | 8 / 7 | 1 / 2 | 1 / 1 | 0 / 0 | yes | 7 |
| dense payload | 1.352 / 1.25 | 8 / 7 | 2 / 2 | 2 / 2 | 1 / 0 | yes | 7 |
| dense producer | 0.9 / 1.121 | 8 / 7 | 4 / 3 | 2 / 2 | 2 / 1 | waiting on value, length | pending |

## Rope, builder and rejoin

Times are median milliseconds per construction including the two restrictions and rejoin. The repeated case uses a single run and 50,000 calls per batch. Both implementations use the same placement inputs. Counts list joins, spans, branches and restrictions. Work and elapsed exponents are separate least-squares fits of log cost on log N.

| Data | N | Old ms | Pilot ms | Ratio | Old counts | Pilot counts |
| --- | --- | --- | --- | --- | --- | --- |
| dense | 10000 | 2.75449 | 2.15626 | 0.783 | 10021 10001 10020 34 | 10021 10000 10020 34 |
| dense | 30000 | 9.1884 | 8.105167 | 0.882 | 30017 30001 30016 37 | 30017 30000 30016 37 |
| dense | 100000 | 20.0795 | 24.5237 | 1.221 | 100023 100001 100022 40 | 100023 100000 100022 40 |
| repeated | 1000 | 0.000599 | 0.000425 | 0.71 | 2 5 1 2 | 2 4 1 2 |
| repeated | 1000000 | 0.000641 | 0.000518 | 0.808 | 2 5 1 2 | 2 4 1 2 |
| repeated | 1000000000 | 0.000675 | 0.000446 | 0.661 | 2 5 1 2 | 2 4 1 2 |

| Data | Elapsed old / new | Visits old / new |
| --- | --- | --- |
| dense | 0.859 / 1.054 | 0.999 / 0.999 |
| repeated | 0.009 / 0.003 | 0 / 0 |

## Shrinking widths

First compare with the incumbent numeric provider alone. It rejoins a projected suffix with its protected prefix using the original continuations, without public command or storage work. It retains all 2H answers and checks every value. Use the same sizes and delivery order as the standalone trial. Its medians cover 12 trials. The two additional public harnesses have identical propagation counters. For timing, the second takes its cut and slack arithmetic from the pilot. Both deliver each count on a separate turn. The public columns give medians over 20 runs per size and variant across two process orders. The standalone projection runs in isolation. After three warmups take the median across 12 batches of 256 histories at each size, alternating the order. Include all samples in both the per-call medians and the batch means. Each pair is issuance / settlement. Times are milliseconds. Visit counts include export in settlement.

| N | Numeric incumbent | Standalone median | Standalone mean | Public | Substitution | Public visits | Pure visits | Public / pure peaks | Pure notifications / batches |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 120 | 1.247 / 4.309 | 0.009 / 0.021 | 0.012 / 0.029 | 75.169 / 70.363 | 87.943 / 78.621 | 36320 / 26888 | 481 / 2371 | 1009 / 239 | 239 / 40 |
| 240 | 2.351 / 9.941 | 0.018 / 0.041 | 0.022 / 0.052 | 132.021 / 125.336 | 167.918 / 158.453 | 72800 / 55834 | 961 / 4765 | 2010 / 479 | 479 / 80 |
| 480 | 4.849 / 22.757 | 0.035 / 0.082 | 0.046 / 0.11 | 234.071 / 281.528 | 298.506 / 359.725 | 145760 / 115775 | 1921 / 9565 | 4011 / 959 | 959 / 160 |

Fitted issuance / settlement exponents for elapsed time were 0.98 / 1.2 for the numeric incumbent, 0.963 / 0.982 for standalone medians, 0.949 / 0.969 for standalone means, 0.819 / 1 for the public incumbent and 0.882 / 1.097 with arithmetic substituted. The visit exponents were 1.002 / 1.053 for both public variants and 0.999 / 1.006 for the standalone projection.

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
| shrinking | yes | 5000 | 10000 | 129948 | 9 | 65348 | 14999 | 14999 | 1667 |

## Dense physical capture

The 100,000-cell public harness uses an untimed route check followed by 16 measurements per job and mode in two process orders. The mapping uses the same kernel copier and consumes the pilot destinations. Each pair gives median elapsed / CPU milliseconds. Elapsed and CPU ratios use the incumbent as denominator.

| Job | Mode | Incumbent | Mapping | Elapsed ratio | CPU ratio |
| --- | --- | --- | --- | --- | --- |
| splice | Complete | 66.512 / 94 | 64.104 / 78 | 0.964 | 0.83 |
| splice | Stream | 67.398 / 78 | 67.34 / 85.5 | 0.999 | 1.096 |
| splice | Scatter | 58.162 / 63 | 55.245 / 63 | 0.95 | 1 |
| with | Complete | 62.98 / 78 | 60.223 / 78 | 0.956 | 1 |
| with | Stream | 60.454 / 70 | 65.963 / 78 | 1.091 | 1.114 |
| with | Scatter | 55.603 / 63 | 57.893 / 63 | 1.041 | 1 |
| toReversed | Complete | 63.104 / 78 | 58.736 / 70.5 | 0.931 | 0.904 |
| toReversed | Stream | 61.038 / 70.5 | 59.281 / 77.5 | 0.971 | 1.099 |
| toReversed | Scatter | 61.776 / 86.5 | 63.433 / 70 | 1.027 | 0.809 |
| with after concat | Complete | 63.793 / 94 | 60.553 / 93.5 | 0.949 | 0.995 |
| with after concat | Stream | 64.071 / 79 | 63.251 / 94 | 0.987 | 1.19 |
| with after concat | Scatter | 63.039 / 94 | 59.944 / 94 | 0.951 | 1 |

## Composed edits and retained captures

[Review trials](README.md#composed-edits-and-retained-captures) exercise the pure engine outside the frozen cases. Each run includes all issued checkpoints. Each order counts one legal reader history. A matching sample earns no timing credit.

Refinement counts each follow-up as a separate program and each policy as a run. Interleavings uses 392 edit sequences with six combinations of outcomes and delivery order per sequence, 108 runs over moving or overlapping inputs, 126 runs over held property names and 144 checks of arity and control conversion.

| Controls | Program IDs | Runs | Reader orders | Effects | Exact questions | Required waits | Sample matches | Sample waits |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| [refinement](refinement.mjs) | 10476 | 15714 | 55679 | 61284 | 6039960 | 272920 | 1086950 | 228 |
| [interleavings](interleavings.mjs) | 2574 | 2730 | 7134 | 19596 | 877295 | 157257 | 139361 | 22 |

[Checkpoint refinement](checkpoints.mjs) compared 101212 composed histories against independent completions at 5585269 checkpoints. In 753028 single deliveries, no previously decided answer became pending. The samples can disprove early answers. Separate tests establish deadlines. [Selection bounds](composition-review.mjs) covered 21504 width intervals and signed cuts. [Credit](credit.mjs) compared 174 alternative selections and residual grants with the independent cursor. 10 checks accepted several residual bindings per grant. 3 checks distinguished the extra Error from a stored one.

[Longer histories](long-histories.mjs) exercised 6804 variations of reduced failures, 324 pairs of equivalent commands and 1500 seeded histories of four to seven edits. The seeded histories included 653 with sorting and 676 with reused captures. A further 500 histories held multiple arguments of one command. Across the reduced and seeded histories, 30952 checkpoints tracked 55484 accepted bindings in the three views.

[Cursor refinement](cursor-refinement.mjs) checked 38296 pull orders over 16491 runs. Each previously delivered field had to survive later control deliveries.

[Supplier checks](suppliers.mjs) visited 1 placement on a dense 100,000-cell pending write including one point read. A graph with 64 shared forks required 256 edit evaluations. Eleven reads before and after placement certification evaluated 2 edits. In 4 range cases, the pending reader released all unrequested and delivered slots before the next wake. In 4 length cases, the reader released the original Array and spent inputs while another input stayed pending. Both completion and cancellation released the final input.

[Overwrite](overwrite.mjs) checked 69786 literal cases and 6240 pairs of equivalent literal and compressed layouts, including sparse write destinations. It also checked 81312 intervals against native writes across all feasible widths.

The scalar and view driver made 19332 all-ready comparisons plus 3 alias checks. The compact test used up to 1000000000 repetitions and 536870912 pattern entries. It also checked 40 finite cycle expansions.

[Moving gaps](reports.mjs) checked 5811 edit and cut combinations with distinct leaves and 5811 with one repeated leaf. Each comparison uses all possible prefix widths and the failed endpoint. The compact contraction and insertion control used 536870912 source cells.

[Parked readers](supply.mjs) followed 3647 schedules through 11816 port checkpoints. They compared 165424 scalar fields and 47264 ranges against the issued scan. The live evaluator collapsed 3943 ports. These checks cover delivery given a changed input. The public kernel must still supply those notifications.

[Scalar reader work](observer-work.mjs) starts at [1] and inserts 7 at each held start. One reader observes each prefix. All starts settle at zero. Issue and wake counts measure actual edit evaluations. Questions include initial reads. Bands count ErrorBound visits. Attachments include every registration of a blocker on a reader. All active attachments return to zero. Consecutive readers can share one projection within a delivery. With forward delivery, installing newest first still gives cubic wake-time edit counts. Repeated blocker registrations grow cubically in either order.

| Reader | N | Install | Deliver | Issue edits | Wake edits | Questions | Bands | Attachments | Peak active |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| hasError | 16 | oldest | forward | 136 | 136 | 152 | 424 | 816 | 136 |
| hasError | 16 | newest | forward | 136 | 696 | 152 | 424 | 816 | 136 |
| hasError | 16 | oldest | reverse | 136 | 256 | 152 | 754 | 816 | 136 |
| hasError | 16 | newest | reverse | 136 | 256 | 152 | 754 | 816 | 136 |
| loopLength | 16 | oldest | forward | 136 | 149 | 136 | 0 | 800 | 135 |
| loopLength | 16 | newest | forward | 136 | 695 | 136 | 0 | 800 | 135 |
| loopLength | 16 | oldest | reverse | 136 | 359 | 136 | 0 | 800 | 135 |
| loopLength | 16 | newest | reverse | 136 | 359 | 136 | 0 | 800 | 135 |
| hasError | 32 | oldest | forward | 528 | 528 | 560 | 1616 | 5984 | 528 |
| hasError | 32 | newest | forward | 528 | 5488 | 560 | 1616 | 5984 | 528 |
| hasError | 32 | oldest | reverse | 528 | 1024 | 560 | 3042 | 5984 | 528 |
| hasError | 32 | newest | reverse | 528 | 1024 | 560 | 3042 | 5984 | 528 |
| loopLength | 32 | oldest | forward | 528 | 557 | 528 | 0 | 5952 | 527 |
| loopLength | 32 | newest | forward | 528 | 5487 | 528 | 0 | 5952 | 527 |
| loopLength | 32 | oldest | reverse | 528 | 1487 | 528 | 0 | 5952 | 527 |
| loopLength | 32 | newest | reverse | 528 | 1487 | 528 | 0 | 5952 | 527 |
| hasError | 64 | oldest | forward | 2080 | 2080 | 2144 | 6304 | 45760 | 2080 |
| hasError | 64 | newest | forward | 2080 | 43744 | 2144 | 6304 | 45760 | 2080 |
| hasError | 64 | oldest | reverse | 2080 | 4096 | 2144 | 12226 | 45760 | 2080 |
| hasError | 64 | newest | reverse | 2080 | 4096 | 2144 | 12226 | 45760 | 2080 |
| loopLength | 64 | oldest | forward | 2080 | 2141 | 2080 | 0 | 45696 | 2079 |
| loopLength | 64 | newest | forward | 2080 | 43743 | 2080 | 0 | 45696 | 2079 |
| loopLength | 64 | oldest | reverse | 2080 | 6047 | 2080 | 0 | 45696 | 2079 |
| loopLength | 64 | newest | reverse | 2080 | 6047 | 2080 | 0 | 45696 | 2079 |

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

After one cancellation and a zero-width proof, all other wakes left the input read count at 1025. 392 checkpoint comparisons included negative ends, failure, zero-width parts and overflow. 56 further checks distinguished a selected producer from a received failure. Closing and reopening readers exercised 2178 more prefix checks. 18380 mixed-history checkpoints used the issued evaluator as the independent scan. 15 focused checks covered supplied operands, reader conditions and failure. 21940 comparisons crossed nested links and 14 checked direct proof delivery and cancellation.

[Preserved widths](live-widths.mjs) count actual provider resolutions with one installed reader after every edit. Linked operands use a chain of N held concatenations. The second use of a shared operand contributes its full width. Delivery adds no further link resolutions.

| History | N | Initial state | Resolutions | Operand reads |
| --- | --- | --- | --- | --- |
| reverse | 500 | held slice | 1001 | – |
| reverse | 500 | fixed | 1000 | – |
| fill | 500 | held slice | 1001 | – |
| fill | 500 | fixed | 1000 | – |
| reverse | 1000 | held slice | 2001 | – |
| reverse | 1000 | fixed | 2000 | – |
| fill | 1000 | held slice | 2001 | – |
| fill | 1000 | fixed | 2000 | – |
| reverse | 2000 | held slice | 4001 | – |
| reverse | 2000 | fixed | 4000 | – |
| fill | 2000 | held slice | 4001 | – |
| fill | 2000 | fixed | 4000 | – |
| child | 256 | known link | 259 | 513 |
| shared child | 256 | known link | 261 | 514 |
| child | 256 | held link | 259 | 514 |
| shared child | 256 | held link | 261 | 515 |
| child | 1024 | known link | 1027 | 2049 |
| shared child | 1024 | known link | 1029 | 2050 |
| child | 1024 | held link | 1027 | 2050 |
| shared child | 1024 | held link | 1029 | 2051 |
| child | 4096 | known link | 4099 | 8193 |
| shared child | 4096 | known link | 4101 | 8194 |
| child | 4096 | held link | 4099 | 8194 |
| shared child | 4096 | held link | 4101 | 8195 |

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
