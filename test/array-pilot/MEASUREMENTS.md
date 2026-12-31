# Phase 2 measurements

Generated from the isolated [pilot trials](README.md) on 11th Gen Intel(R) Core(TM) i5-1135G7 @ 2.40GHz, Node v24.14.1. The [original run](baseline.json) fixes the budgets. Each public column takes the median of the three mode medians. A held payload is slot 0 and a held producer is the upstream slice end. A settled point has no write. The two copies preserve the receiver. Overwrite and append both write.

## Healthy calls

Each cell gives microseconds / sampled bytes per execution. The last columns list all five elapsed samples and all three allocation samples for the standalone pilot. The pilot constructs the pure input and evaluates held cases at both checkpoints. The public pair includes execution, reception, ownership and publication. See the [method and limits](../../docs/array-engine-architecture.md#healthy-path-budget).

Median slowest / fastest spread in time and allocation respectively was 1.221 and 1.066 for the calibration, 1.252 and 1.063 for the repeat and 1.662 and 1.169 for the pilot.

| Case | N | Calibration | Public repeat | Ceiling | Pilot | Time samples | Byte samples |
| --- | --- | --- | --- | --- | --- | --- | --- |
| point ready | 4 | 48.8 / 30213 | 226.3 / 27536 | 61 / 34744.95 | 16.6 / 4378 | 16.6 16.6 24.2 15.7 42.9 | 4601 2702 4378 |
| point ready | 8 | 45.9 / 37052 | 291.6 / 37416 | 57.375 / 42609.8 | 14.1 / 4629 | 13.5 17.4 14.1 20.9 10.9 | 4629 3858 5660 |
| point ready | 16 | 58.1 / 55600 | 297.4 / 56659 | 72.625 / 63940 | 14.9 / 5669 | 14.9 10.3 10.6 19.2 36.8 | 5669 5536 7465 |
| point payload | 4 | 62.9 / 43489 | 399.9 / 42460 | 78.625 / 50012.35 | 24.3 / 5402 | 32.9 24.3 16.5 20.8 37.5 | 5146 7330 5402 |
| point payload | 8 | 73.7 / 51017 | 420.8 / 49300 | 92.125 / 58669.55 | 22 / 6434 | 22 23 25.8 15.4 16.2 | 6431 8107 6434 |
| point payload | 16 | 84.4 / 71842 | 465.7 / 66910 | 105.5 / 82618.3 | 32.2 / 9653 | 36.1 30.1 23.6 38.6 32.2 | 6438 9653 9907 |
| point producer | 4 | 303.9 / 140618 | 1500.6 / 140080 | 379.875 / 161710.7 | 104.3 / 12208 | 139.1 107.3 101.4 104.3 89.1 | 12842 11055 12208 |
| point producer | 8 | 298.9 / 149655 | 1459.8 / 150324 | 373.625 / 172103.25 | 73.6 / 14911 | 64.6 76.7 92.1 73.6 48.8 | 13754 15939 14911 |
| point producer | 16 | 294 / 171633 | 1633.4 / 172721 | 367.5 / 197377.95 | 94.8 / 16066 | 117.7 79.8 102.5 70.3 94.8 | 15172 16208 16066 |
| slice ready | 4 | 118 / 79242 | 701.2 / 81016 | 147.5 / 91128.3 | 44.8 / 7716 | 44.8 45.9 36.7 31.8 52.5 | 7328 7716 9258 |
| slice ready | 8 | 115.8 / 86716 | 707.8 / 84679 | 144.75 / 99723.4 | 53.3 / 9125 | 53.3 53.7 54.9 33.5 39 | 7582 9125 9644 |
| slice ready | 16 | 136.1 / 107086 | 793.7 / 104058 | 170.125 / 123148.9 | 36 / 11186 | 34.9 41.5 50.9 36 30.9 | 11701 10164 11186 |
| slice payload | 4 | 157.5 / 100653 | 885.6 / 99280 | 196.875 / 115750.95 | 80.9 / 13235 | 90.3 80.9 94 76.4 78.5 | 13753 12467 13235 |
| slice payload | 8 | 175.4 / 109834 | 892.6 / 106926 | 219.25 / 126309.1 | 78.9 / 12984 | 78.9 98.9 77.8 102.4 75.3 | 12984 12465 16453 |
| slice payload | 16 | 171.9 / 127059 | 955.2 / 128864 | 214.875 / 146117.85 | 72.5 / 14274 | 83.1 116.3 67.7 72.5 55.6 | 14144 14662 14274 |
| slice producer | 4 | 453 / 235769 | 2395.6 / 236331 | 566.25 / 271134.35 | 117.2 / 18117 | 152.3 117.2 110.2 114.8 119.3 | 18117 19269 17986 |
| slice producer | 8 | 465.3 / 254207 | 2263.9 / 240543 | 581.625 / 292338.05 | 107.7 / 21716 | 94.3 108.6 107.7 114.2 92.1 | 19273 21846 21716 |
| slice producer | 16 | 444.2 / 268830 | 2370.2 / 263480 | 555.25 / 309154.5 | 132 / 23264 | 142.6 132 94.3 120.6 132 | 25325 22751 23264 |
| overwrite ready | 4 | 86.6 / 59838 | 489.4 / 58911 | 108.25 / 68813.7 | 45.9 / 7076 | 45.9 38.8 37 55.4 67.8 | 5931 7199 7076 |
| overwrite ready | 8 | 95.3 / 67831 | 497.3 / 65999 | 119.125 / 78005.65 | 38 / 9028 | 40.7 38 42.7 33.3 35.9 | 10047 9028 8743 |
| overwrite ready | 16 | 106.9 / 81981 | 546.1 / 84169 | 133.625 / 94278.15 | 41.2 / 10299 | 64.5 52.4 35.2 37.8 41.2 | 8494 10299 11063 |
| overwrite payload | 4 | 88.4 / 60586 | 482 / 60370 | 110.5 / 69673.9 | 58.5 / 15069 | 95.4 58.5 51.2 55.2 60.1 | 15069 15179 14815 |
| overwrite payload | 8 | 100.5 / 70262 | 533.4 / 69837 | 125.625 / 80801.3 | 120.8 / 16082 | 128.6 143.9 120.8 76.2 83.1 | 14909 16598 16082 |
| overwrite payload | 16 | 109 / 88127 | 604.4 / 86968 | 136.25 / 101346.05 | 103 / 17744 | 110.2 102.7 103 97.2 123.2 | 14281 17744 21488 |
| overwrite producer | 4 | 394.2 / 151537 | 1668.4 / 152362 | 492.75 / 174267.55 | 156.4 / 19656 | 156.4 162 148.1 149.4 161.2 | 19656 21708 17863 |
| overwrite producer | 8 | 326.8 / 166217 | 1794.2 / 160451 | 408.5 / 191149.55 | 117.2 / 19277 | 117.2 119.6 119.9 100.4 109.3 | 19277 21855 18790 |
| overwrite producer | 16 | 412 / 186708 | 1713.6 / 183063 | 515 / 214714.2 | 165.7 / 25102 | 173.3 172.8 161.3 164.2 165.7 | 22911 25102 25121 |
| append ready | 4 | 145.1 / 77354 | 652.8 / 81468 | 181.375 / 88957.1 | 51.7 / 6563 | 43 51.7 73.2 57.3 44.3 | 6563 6563 6831 |
| append ready | 8 | 135.1 / 85655 | 719 / 85888 | 168.875 / 98503.25 | 39.5 / 9013 | 39.5 56.3 49.8 39.3 33.6 | 9398 8622 9013 |
| append ready | 16 | 147.5 / 102929 | 832.8 / 100956 | 184.375 / 118368.35 | 50.4 / 9916 | 39.1 55.4 50.4 47.4 60 | 10164 8874 9916 |
| append payload | 4 | 156.2 / 94300 | 986.2 / 93500 | 195.25 / 108445 | 76.1 / 16461 | 76.1 69.4 85.5 57.9 92.3 | 12853 17887 16461 |
| append payload | 8 | 152.4 / 104112 | 924.5 / 100258 | 190.5 / 119728.8 | 70.1 / 16229 | 70.1 66.4 63.3 91.3 95.8 | 17763 16229 15369 |
| append payload | 16 | 172.6 / 120961 | 859.4 / 118321 | 215.75 / 139105.15 | 134.7 / 19718 | 158.2 150.4 134.7 99.6 64.4 | 16351 19718 21132 |
| append producer | 4 | 408.5 / 207988 | 2117.4 / 204149 | 510.625 / 239186.2 | 144.9 / 21727 | 145.5 169.2 144.9 97.2 82.5 | 21203 21727 23281 |
| append producer | 8 | 426.7 / 225183 | 2115.7 / 222149 | 533.375 / 258960.45 | 115.8 / 23548 | 107.6 143.2 164.7 99.1 115.8 | 21467 24876 23548 |
| append producer | 16 | 455.7 / 240376 | 2432 / 247376 | 569.625 / 276432.4 | 190 / 26376 | 190 206.1 151.4 108.6 194.9 | 27895 23646 26376 |
| dense ready | 4 | 110.7 / 63863 | 445 / 65401 | 138.375 / 73442.45 | 34.3 / 7073 | 38.3 33 30 34.3 51.2 | 7204 7073 5661 |
| dense ready | 8 | 116.2 / 73430 | 566 / 78297 | 145.25 / 84444.5 | 24.5 / 7848 | 59 46.3 15.1 24.5 21 | 6309 7848 7850 |
| dense ready | 16 | 119.3 / 97697 | 669.2 / 94962 | 149.125 / 112351.55 | 44.3 / 8892 | 49.6 24.1 24.4 44.3 46.1 | 7590 9151 8892 |
| dense payload | 4 | 159.8 / 93041 | 866.5 / 89091 | 199.75 / 106997.15 | 49.3 / 12215 | 59.8 45.7 39.4 49.3 49.4 | 12211 12215 14280 |
| dense payload | 8 | 174.3 / 104209 | 845 / 100817 | 217.875 / 119840.35 | 60.6 / 12214 | 47.8 60.6 75.8 63.5 54.3 | 12214 9386 12474 |
| dense payload | 16 | 186.5 / 128991 | 999.7 / 128164 | 233.125 / 148339.65 | 41.8 / 14918 | 58.3 49.3 41.8 40.2 40.2 | 14918 12878 15456 |
| dense producer | 4 | 384.8 / 206627 | 1936 / 205613 | 481 / 237621.05 | 89.6 / 19027 | 133.5 150.4 79.1 89.6 78.3 | 19027 19298 17217 |
| dense producer | 8 | 411.1 / 218767 | 1975.9 / 225444 | 513.875 / 251582.05 | 104.8 / 18899 | 104.8 77.3 78.5 114.1 126.6 | 18370 18899 20455 |
| dense producer | 16 | 423.4 / 243337 | 2277 / 245951 | 529.25 / 279837.55 | 130.4 / 20822 | 99.5 198.2 130.4 144.6 83.7 | 20822 23393 19796 |

Of 45 matched rows, 0 exceeded a fixed limit in the standalone pilot. For the unchanged public repeat, 45 exceeded a time limit and 0 exceeded an allocation limit.

Median ratios across matched rows for elapsed time / sampled allocation were 5.336 / 0.987 for the public repeat relative to calibration and 0.068 / 0.111 for the standalone pilot relative to the public repeat. These are separate processes in one run. Applying the same multipliers to the public repeat for comparison gives 0 pilot time excesses and 0 allocation excesses. The fixed limits still govern. The public repeat measures session drift. The standalone pilot omits kernel work. An alternating comparison of both complete public routes remains due at integration.

### Work and growth

Growth is pilot time / bytes at 16 cells relative to 4. The remaining columns give pilot work at 8, including initial construction. A held case includes one shared input contribution. Projection work and open questions count even when the input later succeeds. No trial constructs a structural set, marker, view projection, cursor or capacity monitor, or parks a reader on the pure scan.

| Case | Growth | Spans / branches | Transfers / links | Point / Shape | Blockers / choices | Ready at issue | Tail at issue |
| --- | --- | --- | --- | --- | --- | --- | --- |
| point ready | 0.898 / 1.295 | 8 / 7 | 0 / 1 | 1 / 0 | 0 / 0 | yes | 7 |
| point payload | 1.325 / 1.787 | 8 / 7 | 0 / 1 | 2 / 0 | 1 / 0 | waiting on value | 7 |
| point producer | 0.909 / 1.316 | 8 / 7 | 2 / 2 | 2 / 0 | 2 / 1 | waiting on value | pending |
| slice ready | 0.804 / 1.45 | 8 / 7 | 1 / 2 | 1 / 1 | 0 / 0 | yes | 7 |
| slice payload | 0.896 / 1.079 | 8 / 7 | 2 / 2 | 2 / 2 | 1 / 0 | waiting on value | 7 |
| slice producer | 1.126 / 1.284 | 8 / 7 | 4 / 3 | 2 / 2 | 2 / 1 | waiting on value, length | pending |
| overwrite ready | 0.898 / 1.455 | 9 / 12 | 1 / 3 | 1 / 1 | 0 / 0 | yes | 7 |
| overwrite payload | 1.761 / 1.178 | 10 / 17 | 2 / 3 | 2 / 2 | 1 / 0 | yes | 7 |
| overwrite producer | 1.059 / 1.277 | 10 / 12 | 4 / 4 | 2 / 2 | 2 / 1 | waiting on value, length | pending |
| append ready | 0.975 / 1.511 | 9 / 10 | 1 / 3 | 1 / 1 | 0 / 0 | yes | 9 |
| append payload | 1.77 / 1.198 | 10 / 13 | 2 / 3 | 2 / 2 | 1 / 0 | yes | 9 |
| append producer | 1.311 / 1.214 | 10 / 10 | 4 / 4 | 2 / 2 | 1 / 1 | waiting on value, length, ack | 9 |
| dense ready | 1.292 / 1.257 | 8 / 7 | 1 / 2 | 1 / 1 | 0 / 0 | yes | 7 |
| dense payload | 0.848 / 1.221 | 8 / 7 | 2 / 2 | 2 / 2 | 1 / 0 | yes | 7 |
| dense producer | 1.455 / 1.094 | 8 / 7 | 4 / 3 | 2 / 2 | 2 / 1 | waiting on value, length | pending |

## Rope, builder and rejoin

Times are median milliseconds per construction including the two restrictions and rejoin. The repeated case uses a single run and 50,000 calls per batch. Both implementations use the same placement inputs. Counts list joins, spans, branches and restrictions. Work and elapsed exponents are separate least-squares fits of log cost on log N.

| Data | N | Old ms | Pilot ms | Ratio | Old counts | Pilot counts |
| --- | --- | --- | --- | --- | --- | --- |
| dense | 10000 | 7.74835 | 7.31829 | 0.944 | 10021 10001 10020 34 | 10021 10000 10020 34 |
| dense | 30000 | 23.779467 | 23.056567 | 0.97 | 30017 30001 30016 37 | 30017 30000 30016 37 |
| dense | 100000 | 71.7029 | 55.6446 | 0.776 | 100023 100001 100022 40 | 100023 100000 100022 40 |
| repeated | 1000 | 0.00185 | 0.001359 | 0.735 | 2 5 1 2 | 2 4 1 2 |
| repeated | 1000000 | 0.001773 | 0.001193 | 0.673 | 2 5 1 2 | 2 4 1 2 |
| repeated | 1000000000 | 0.001838 | 0.00134 | 0.729 | 2 5 1 2 | 2 4 1 2 |

| Data | Elapsed old / new | Visits old / new |
| --- | --- | --- |
| dense | 0.966 / 0.879 | 0.999 / 0.999 |
| repeated | 0 / -0.001 | 0 / 0 |

## Shrinking widths

First compare with the incumbent numeric provider alone. It rejoins a projected suffix with its protected prefix using the original continuations, without public command or storage work. It retains all 2H answers and checks every value. Use the same sizes and delivery order as the standalone trial. Its medians cover 12 trials. The two additional public harnesses have identical propagation counters. For timing, the second takes its cut and slack arithmetic from the pilot. Both deliver each count on a separate turn. The public columns give medians over 20 runs per size and variant across two process orders. The standalone projection runs in isolation. After three warmups take the median across 12 batches of 256 histories at each size, alternating the order. Include all samples in both the per-call medians and the batch means. Each pair is issuance / settlement. Times are milliseconds. Visit counts include export in settlement.

| N | Numeric incumbent | Standalone median | Standalone mean | Public | Substitution | Public visits | Pure visits | Public / pure peaks | Pure notifications / batches |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 120 | 5.063 / 21.877 | 0.033 / 0.08 | 0.038 / 0.093 | 257.233 / 221.982 | 258.785 / 241.566 | 36320 / 26888 | 481 / 2371 | 1009 / 239 | 239 / 40 |
| 240 | 11.697 / 43.482 | 0.065 / 0.161 | 0.084 / 0.193 | 461.653 / 460.446 | 471.055 / 448.529 | 72800 / 55834 | 961 / 4765 | 2010 / 479 | 479 / 80 |
| 480 | 27.903 / 130.211 | 0.131 / 0.331 | 0.167 / 0.402 | 881.3 / 975.469 | 915.424 / 967.783 | 145760 / 115775 | 1921 / 9565 | 4011 / 959 | 959 / 160 |

Fitted issuance / settlement exponents for elapsed time were 1.231 / 1.287 for the numeric incumbent, 0.989 / 1.021 for standalone medians, 1.059 / 1.058 for standalone means, 0.888 / 1.068 for the public incumbent and 0.911 / 1.001 with arithmetic substituted. The visit exponents were 1.002 / 1.053 for both public variants and 0.999 / 1.006 for the standalone projection.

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
| splice | Complete | 234.755 / 265.5 | 224.014 / 273.5 | 0.954 | 1.03 |
| splice | Stream | 196.018 / 234.5 | 202.014 / 234.5 | 1.031 | 1 |
| splice | Scatter | 200.102 / 234 | 199.748 / 234 | 0.998 | 1 |
| with | Complete | 194.524 / 226.5 | 201.162 / 235 | 1.034 | 1.038 |
| with | Stream | 196.769 / 235 | 199.213 / 242.5 | 1.012 | 1.032 |
| with | Scatter | 196.086 / 234 | 200.977 / 235 | 1.025 | 1.004 |
| toReversed | Complete | 195.877 / 234 | 195.563 / 234.5 | 0.998 | 1.002 |
| toReversed | Stream | 200.711 / 235 | 201.462 / 226.5 | 1.004 | 0.964 |
| toReversed | Scatter | 207.993 / 242 | 204.061 / 250 | 0.981 | 1.033 |
| with after concat | Complete | 206.87 / 281 | 206.757 / 312 | 0.999 | 1.11 |
| with after concat | Stream | 206.528 / 282 | 219.964 / 313 | 1.065 | 1.11 |
| with after concat | Scatter | 223.643 / 304 | 211.862 / 297 | 0.947 | 0.977 |

## Composed edits and retained captures

[Review trials](README.md#composed-edits-and-retained-captures) exercise the pure engine outside the frozen cases. Each run includes all issued checkpoints. Each order counts one legal reader history. A matching sample earns no timing credit.

Refinement counts each follow-up as a separate program and each policy as a run. Interleavings uses 392 edit sequences with six combinations of outcomes and delivery order per sequence, plus 138 checks of arity and control conversion.

| Controls | Program IDs | Runs | Reader orders | Effects | Exact questions | Required waits | Sample matches | Sample waits |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| [refinement](refinement.mjs) | 10476 | 15714 | 55679 | 61284 | 5766997 | 272426 | 1033631 | 228 |
| [interleavings](interleavings.mjs) | 2490 | 2490 | 6472 | 18108 | 769457 | 149330 | 130390 | 0 |

[Checkpoint refinement](checkpoints.mjs) compared 78900 composed histories against independent completions at 2754960 checkpoints. The samples can disprove early answers. Separate tests establish deadlines. [Selection bounds](composition-review.mjs) covered 21504 width intervals and signed cuts. [Credit](credit.mjs) compared 174 alternative selections and residual grants with the independent cursor.

[Supplier checks](suppliers.mjs) visited 1 placement on a dense 100,000-cell pending write including one point read. A graph with 64 shared forks required 256 edit evaluations. In 4 range cases, the pending reader released all unrequested and delivered slots before the next wake. In 4 length cases, the reader released the original Array and spent inputs while another input stayed pending. Both completion and cancellation released the final input.

[Overwrite](overwrite.mjs) checked 69786 literal cases and 6240 pairs of equivalent literal and compressed layouts, including sparse write destinations. It also checked 81312 intervals against native writes across all feasible widths.

The scalar and view driver made 19332 all-ready comparisons plus 3 alias checks. The compact test used up to 1000000000 repetitions and 536870912 pattern entries. It also checked 40 finite cycle expansions.

[Moving gaps](reports.mjs) checked 5811 edit and cut combinations with distinct leaves and 5811 with one repeated leaf. Each comparison uses all possible prefix widths and the failed endpoint. The compact contraction and insertion control used 536870912 source cells.

[Parked readers](supply.mjs) followed 3647 schedules through 11816 port checkpoints. They compared 165424 scalar fields and 47264 ranges against the issued scan. The live evaluator collapsed 3943 ports. These checks cover delivery given a changed input. The public kernel must still supply those notifications.

[Installed length readers](live-widths.mjs) use one chain of prefix cuts shared by 32 readers or one reader per retained prefix. Install the readers in the stated order before delivering any inputs. Input reads include installation. Updates count shared block edges. Checks count reconsidered groups of readers.

| Edit | N | Install | Deliver | Readers | Registrations | Input reads | Block joins | Updates | Checks | Deliveries |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| slice | 512 | shared | forward | 32 | 512 | 1024 | 511 | 4608 | 1 | 32 |
| slice | 512 | newest | forward | 512 | 512 | 1024 | 511 | 4608 | 2305 | 512 |
| slice | 512 | shared | reverse | 32 | 512 | 1024 | 511 | 4608 | 1 | 32 |
| slice | 512 | newest | reverse | 512 | 512 | 1024 | 511 | 4608 | 2305 | 512 |
| concat | 512 | oldest | forward | 512 | 512 | 1024 | 511 | 4608 | 2305 | 512 |
| concat | 512 | newest | forward | 512 | 512 | 1024 | 511 | 4608 | 2305 | 512 |
| concat | 512 | oldest | reverse | 512 | 512 | 1024 | 511 | 4608 | 2305 | 512 |
| concat | 512 | newest | reverse | 512 | 512 | 1024 | 511 | 4608 | 2305 | 512 |
| slice | 10000 | shared | forward | 32 | 10000 | 20000 | 9995 | 123456 | 5 | 32 |
| slice | 10000 | newest | forward | 10000 | 10000 | 20000 | 9995 | 123456 | 64613 | 10000 |
| slice | 10000 | shared | reverse | 32 | 10000 | 20000 | 9995 | 123456 | 5 | 32 |
| slice | 10000 | newest | reverse | 10000 | 10000 | 20000 | 9995 | 123456 | 64613 | 10000 |
| concat | 10000 | oldest | forward | 10000 | 10000 | 20000 | 9995 | 123456 | 64613 | 10000 |
| concat | 10000 | newest | forward | 10000 | 10000 | 20000 | 9995 | 123456 | 64613 | 10000 |
| concat | 10000 | oldest | reverse | 10000 | 10000 | 20000 | 9995 | 123456 | 64613 | 10000 |
| concat | 10000 | newest | reverse | 10000 | 10000 | 20000 | 9995 | 123456 | 64613 | 10000 |

After one cancellation and a zero-width proof, all other wakes left the input read count at 513. 392 checkpoint comparisons included negative ends, failure, zero-width parts and overflow. 56 further checks distinguished a selected producer from a received failure. Closing and reopening readers exercised 2178 more prefix checks.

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
