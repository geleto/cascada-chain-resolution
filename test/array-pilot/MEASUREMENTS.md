# Phase 2 measurements

Generated from the isolated [pilot trials](README.md) on 11th Gen Intel(R) Core(TM) i5-1135G7 @ 2.40GHz, Node v24.14.1. The [original run](baseline.json) fixes the budgets. Each public column takes the median of the three mode medians. A held payload is slot 0 and a held producer is the upstream slice end. A settled point has no write. The two copies preserve the receiver. Overwrite and append both write.

## Healthy calls

Each cell gives microseconds / sampled bytes per execution. The last columns list all five elapsed samples and all three allocation samples for the standalone pilot. The pilot constructs the pure input and evaluates held cases at both checkpoints. The public pair includes execution, reception, ownership and publication. See the [method and limits](../../docs/array-engine-architecture.md#healthy-path-budget).

Median slowest / fastest spread in time and allocation respectively was 1.221 and 1.066 for the calibration, 1.182 and 1.062 for the repeat and 1.301 and 1.185 for the pilot.

| Case | N | Calibration | Public repeat | Ceiling | Pilot | Time samples | Byte samples |
| --- | --- | --- | --- | --- | --- | --- | --- |
| point ready | 4 | 48.8 / 30213 | 66.2 / 30595 | 61 / 34744.95 | 3.9 / 2572 | 3.9 2.8 4.3 2.6 10 | 2317 2603 2572 |
| point ready | 8 | 45.9 / 37052 | 69.1 / 38903 | 57.375 / 42609.8 | 3.1 / 4247 | 3 3.3 3.1 3.6 2.9 | 4502 4247 3580 |
| point ready | 16 | 58.1 / 55600 | 86.5 / 58050 | 72.625 / 63940 | 5.4 / 6182 | 6.3 5.6 5.4 3.7 3.2 | 6182 5660 7077 |
| point payload | 4 | 62.9 / 43489 | 87.4 / 44118 | 78.625 / 50012.35 | 3.4 / 3354 | 3.4 3 3.3 3.4 4.1 | 3354 2831 3601 |
| point payload | 8 | 73.7 / 51017 | 111.7 / 51207 | 92.125 / 58669.55 | 3.6 / 4375 | 3.5 3.6 4.9 4.6 3.1 | 4501 4375 4243 |
| point payload | 16 | 84.4 / 71842 | 109.7 / 69770 | 105.5 / 82618.3 | 3.3 / 5924 | 3.2 3.3 4.4 3.5 3.1 | 6564 5924 5018 |
| point producer | 4 | 303.9 / 140618 | 347.7 / 140219 | 379.875 / 161710.7 | 12.6 / 9511 | 16.5 12.2 12.6 11.1 13 | 8887 9511 10023 |
| point producer | 8 | 298.9 / 149655 | 375.3 / 152126 | 373.625 / 172103.25 | 8.8 / 10780 | 8.8 8.6 9.7 9.1 8.8 | 10780 10281 12088 |
| point producer | 16 | 294 / 171633 | 378.6 / 172757 | 367.5 / 197377.95 | 14.8 / 13114 | 14.8 14.9 13.6 11.6 17.7 | 9900 13114 15166 |
| slice ready | 4 | 118 / 79242 | 145.4 / 78813 | 147.5 / 91128.3 | 7.9 / 5783 | 7.9 7.5 7.5 8.2 9.6 | 5783 5140 7195 |
| slice ready | 8 | 115.8 / 86716 | 152.6 / 87195 | 144.75 / 99723.4 | 6.6 / 6941 | 7.7 6.6 7 6.4 6.3 | 7198 6941 6169 |
| slice ready | 16 | 136.1 / 107086 | 180.6 / 107206 | 170.125 / 123148.9 | 6.7 / 9129 | 7.6 6.7 6.6 11.5 6.6 | 8230 9129 9387 |
| slice payload | 4 | 157.5 / 100653 | 188.4 / 102092 | 196.875 / 115750.95 | 8.2 / 9762 | 8.2 8.1 8.3 8.4 7.9 | 9245 11304 9762 |
| slice payload | 8 | 175.4 / 109834 | 190.9 / 109861 | 219.25 / 126309.1 | 7.7 / 8743 | 7.7 7.6 7.6 7.7 8.7 | 7582 8743 8866 |
| slice payload | 16 | 171.9 / 127059 | 210.8 / 126110 | 214.875 / 146117.85 | 8.3 / 11183 | 8.3 8.1 10.8 8.2 8.3 | 11184 10673 11183 |
| slice producer | 4 | 453 / 235769 | 544.7 / 235645 | 566.25 / 271134.35 | 14.5 / 13879 | 21.9 16.8 12.2 14.5 12.6 | 13879 15419 13490 |
| slice producer | 8 | 465.3 / 254207 | 553.9 / 235193 | 581.625 / 292338.05 | 13 / 15298 | 14.1 12.7 12.8 13 13.8 | 13618 16190 15298 |
| slice producer | 16 | 444.2 / 268830 | 552 / 270169 | 555.25 / 309154.5 | 16.5 / 14777 | 29.9 16.5 18.1 13.7 15.5 | 14005 14777 18766 |
| overwrite ready | 4 | 86.6 / 59838 | 103.9 / 58043 | 108.25 / 68813.7 | 8.5 / 6816 | 8.5 7.8 7.8 9.8 13.4 | 5279 7196 6816 |
| overwrite ready | 8 | 95.3 / 67831 | 117.7 / 67614 | 119.125 / 78005.65 | 6.5 / 6935 | 7.3 7.5 6.5 6.2 6.5 | 4883 10027 6935 |
| overwrite ready | 16 | 106.9 / 81981 | 134.6 / 86117 | 133.625 / 94278.15 | 6.4 / 9778 | 6.4 6.4 7.1 6.4 6.3 | 8104 11316 9778 |
| overwrite payload | 4 | 88.4 / 60586 | 121.7 / 64786 | 110.5 / 69673.9 | 9.2 / 9386 | 9.2 8.8 9.3 8.7 9.4 | 8996 10028 9386 |
| overwrite payload | 8 | 100.5 / 70262 | 124.6 / 71563 | 125.625 / 80801.3 | 9.8 / 11178 | 12.3 9.8 12.6 7.8 7.6 | 11178 9770 12855 |
| overwrite payload | 16 | 109 / 88127 | 142.9 / 88087 | 136.25 / 101346.05 | 10.3 / 13367 | 12.1 10.3 10.2 9.7 11.5 | 10542 15297 13367 |
| overwrite producer | 4 | 394.2 / 151537 | 376.3 / 152494 | 492.75 / 174267.55 | 19.9 / 13237 | 20.9 19.9 19.3 20.1 18.3 | 14519 13237 12720 |
| overwrite producer | 8 | 326.8 / 166217 | 389.5 / 173104 | 408.5 / 191149.55 | 19.9 / 16703 | 23.1 19.9 18.8 20.4 17.4 | 13878 17473 16703 |
| overwrite producer | 16 | 412 / 186708 | 412.6 / 185109 | 515 / 214714.2 | 21.2 / 19661 | 23.8 21 21.8 21.2 18.3 | 20305 19661 17988 |
| append ready | 4 | 145.1 / 77354 | 156.1 / 78788 | 181.375 / 88957.1 | 7.9 / 7196 | 10.1 7.9 7.9 7.7 9.3 | 6685 7712 7196 |
| append ready | 8 | 135.1 / 85655 | 166.9 / 88636 | 168.875 / 98503.25 | 9 / 7327 | 8.2 9 9.8 9.6 6.8 | 7327 7710 6686 |
| append ready | 16 | 147.5 / 102929 | 175.7 / 107032 | 184.375 / 118368.35 | 8.3 / 9005 | 12.5 8.2 8.3 8.5 7.7 | 8747 9384 9005 |
| append payload | 4 | 156.2 / 94300 | 196.8 / 97001 | 195.25 / 108445 | 13.3 / 10404 | 16.3 14.9 13 13.3 12 | 10149 10404 11564 |
| append payload | 8 | 152.4 / 104112 | 191.6 / 102743 | 190.5 / 119728.8 | 11.7 / 11826 | 10.9 12 12.6 11.7 10 | 12465 11826 10154 |
| append payload | 16 | 172.6 / 120961 | 213.5 / 121604 | 215.75 / 139105.15 | 11.8 / 13755 | 13.7 15.4 11.8 11.2 11.3 | 13755 12855 14141 |
| append producer | 4 | 408.5 / 207988 | 511.5 / 213182 | 510.625 / 239186.2 | 22.8 / 17083 | 24.4 22.8 23.1 20.4 21.4 | 13491 17083 18118 |
| append producer | 8 | 426.7 / 225183 | 551.6 / 228482 | 533.375 / 258960.45 | 21 / 19533 | 22.8 20.7 21 20.7 22.6 | 17343 20557 19533 |
| append producer | 16 | 455.7 / 240376 | 557 / 249961 | 569.625 / 276432.4 | 19.9 / 18246 | 22.1 19 19.9 21.1 18.7 | 18246 17607 20559 |
| dense ready | 4 | 110.7 / 63863 | 124 / 68120 | 138.375 / 73442.45 | 6.6 / 5785 | 6.6 6.3 6.3 8.2 7.2 | 6559 3728 5785 |
| dense ready | 8 | 116.2 / 73430 | 139.2 / 77429 | 145.25 / 84444.5 | 6.2 / 6171 | 6.2 6.5 6.3 5.3 5.1 | 5141 6171 6556 |
| dense ready | 16 | 119.3 / 97697 | 200.7 / 99234 | 149.125 / 112351.55 | 7.4 / 7591 | 8.6 8 5.9 6 7.4 | 7715 7591 7589 |
| dense payload | 4 | 159.8 / 93041 | 233.3 / 91985 | 199.75 / 106997.15 | 6.7 / 7073 | 6.7 6.7 6.7 7.5 7 | 7073 6422 7842 |
| dense payload | 8 | 174.3 / 104209 | 239.7 / 105501 | 217.875 / 119840.35 | 9.2 / 7460 | 8.9 9.3 9.3 9.2 9.1 | 7074 7460 8614 |
| dense payload | 16 | 186.5 / 128991 | 239.9 / 129886 | 233.125 / 148339.65 | 9.9 / 10026 | 12 9.9 10.4 8.4 7.7 | 10163 10026 9003 |
| dense producer | 4 | 384.8 / 206627 | 547.4 / 210191 | 481 / 237621.05 | 15.5 / 14266 | 16.9 17.3 15.5 15.5 15.4 | 13367 15430 14266 |
| dense producer | 8 | 411.1 / 218767 | 517.1 / 221888 | 513.875 / 251582.05 | 16.1 / 14903 | 16 16.8 16.1 15.3 17.4 | 14903 15042 14141 |
| dense producer | 16 | 423.4 / 243337 | 557.3 / 248050 | 529.25 / 279837.55 | 15.5 / 14792 | 15.1 15.5 15.6 15.4 16.7 | 17230 14792 13880 |

Standalone medians over a limit total 0 of 45. A public pass remains due at integration.

### Work and growth

Growth is pilot time / bytes at 16 cells relative to 4. The remaining columns give pilot work at 8, including initial construction. A held case includes one shared input contribution. Projection work and open questions count even when the input later succeeds. No trial constructs a structural set, marker, view projection, cursor or capacity monitor, or parks a reader on the pure scan.

| Case | Growth | Spans / branches | Transfers / links | Point / Shape | Blockers / choices | Ready at issue | Tail at issue |
| --- | --- | --- | --- | --- | --- | --- | --- |
| point ready | 1.385 / 2.404 | 8 / 7 | 0 / 1 | 1 / 0 | 0 / 0 | yes | 7 |
| point payload | 0.971 / 1.766 | 8 / 7 | 0 / 1 | 2 / 0 | 1 / 0 | waiting on value | 7 |
| point producer | 1.175 / 1.379 | 8 / 7 | 2 / 2 | 2 / 0 | 2 / 1 | waiting on value | pending |
| slice ready | 0.848 / 1.579 | 8 / 7 | 1 / 2 | 1 / 1 | 0 / 0 | yes | 7 |
| slice payload | 1.012 / 1.146 | 8 / 7 | 2 / 2 | 2 / 2 | 1 / 0 | waiting on value | 7 |
| slice producer | 1.138 / 1.065 | 8 / 7 | 4 / 3 | 2 / 2 | 2 / 1 | waiting on value, length | pending |
| overwrite ready | 0.753 / 1.435 | 9 / 12 | 1 / 3 | 1 / 1 | 0 / 0 | yes | 7 |
| overwrite payload | 1.12 / 1.424 | 10 / 17 | 2 / 3 | 2 / 2 | 1 / 0 | yes | 7 |
| overwrite producer | 1.065 / 1.485 | 9 / 12 | 4 / 4 | 2 / 2 | 3 / 1 | waiting on value, length | pending |
| append ready | 1.051 / 1.251 | 9 / 10 | 1 / 3 | 1 / 1 | 0 / 0 | yes | 9 |
| append payload | 0.887 / 1.322 | 10 / 13 | 2 / 3 | 2 / 2 | 1 / 0 | yes | 9 |
| append producer | 0.873 / 1.068 | 10 / 10 | 4 / 4 | 2 / 2 | 1 / 1 | waiting on value, length, ack | 9 |
| dense ready | 1.121 / 1.312 | 8 / 7 | 1 / 2 | 1 / 1 | 0 / 0 | yes | 7 |
| dense payload | 1.478 / 1.418 | 8 / 7 | 2 / 2 | 2 / 2 | 1 / 0 | yes | 7 |
| dense producer | 1 / 1.037 | 8 / 7 | 4 / 3 | 2 / 2 | 2 / 1 | waiting on value, length | pending |

## Rope, builder and rejoin

Times are median milliseconds per construction including the two restrictions and rejoin. The repeated case uses a single run and 50,000 calls per batch. Both implementations use the same placement inputs. Counts list joins, spans, branches and restrictions. Work and elapsed exponents are separate least-squares fits of log cost on log N.

| Data | N | Old ms | Pilot ms | Ratio | Old counts | Pilot counts |
| --- | --- | --- | --- | --- | --- | --- |
| dense | 10000 | 1.90826 | 1.42446 | 0.746 | 10021 10001 10020 34 | 10021 10000 10020 34 |
| dense | 30000 | 7.898433 | 6.2301 | 0.789 | 30017 30001 30016 37 | 30017 30000 30016 37 |
| dense | 100000 | 21.7785 | 13.5452 | 0.622 | 100023 100001 100022 40 | 100023 100000 100022 40 |
| repeated | 1000 | 0.000671 | 0.000525 | 0.782 | 2 5 1 2 | 2 4 1 2 |
| repeated | 1000000 | 0.000846 | 0.00057 | 0.674 | 2 5 1 2 | 2 4 1 2 |
| repeated | 1000000000 | 0.000723 | 0.000502 | 0.694 | 2 5 1 2 | 2 4 1 2 |

| Data | Elapsed old / new | Visits old / new |
| --- | --- | --- |
| dense | 1.054 / 0.973 | 0.999 / 0.999 |
| repeated | 0.005 / -0.003 | 0 / 0 |

## Shrinking widths

First compare with the incumbent numeric provider alone. It rejoins a projected suffix with its protected prefix using the original continuations, without public command or storage work. It retains all 2H answers and checks every value. Use the same sizes and delivery order as the standalone trial. Its medians cover 12 trials. The two additional public harnesses have identical propagation counters. For timing, the second takes its cut and slack arithmetic from the pilot. Both deliver each count on a separate turn. The public columns give medians over 20 runs per size and variant across two process orders. The standalone projection runs in isolation. After three warmups take the median across 12 batches of 256 histories at each size, alternating the order. Include all samples in both the per-call medians and the batch means. Each pair is issuance / settlement. Times are milliseconds. Visit counts include export in settlement.

| N | Numeric incumbent | Standalone median | Standalone mean | Public | Substitution | Public visits | Pure visits | Public / pure peaks | Pure notifications / batches |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 120 | 1.086 / 3.631 | 0.01 / 0.019 | 0.011 / 0.022 | 60.291 / 57.516 | 61.422 / 55.672 | 36320 / 26888 | 481 / 2371 | 1009 / 239 | 239 / 40 |
| 240 | 2.452 / 10.393 | 0.018 / 0.037 | 0.023 / 0.044 | 121.449 / 114.756 | 114.776 / 119.034 | 72800 / 55834 | 961 / 4765 | 2010 / 479 | 479 / 80 |
| 480 | 4.912 / 30.044 | 0.038 / 0.074 | 0.05 / 0.104 | 221.184 / 259.436 | 206.851 / 251.915 | 145760 / 115775 | 1921 / 9565 | 4011 / 959 | 959 / 160 |

Fitted issuance / settlement exponents for elapsed time were 1.089 / 1.524 for the numeric incumbent, 0.985 / 0.979 for standalone medians, 1.086 / 1.108 for standalone means, 0.938 / 1.087 for the public incumbent and 0.876 / 1.089 with arithmetic substituted. The visit exponents were 1.002 / 1.053 for both public variants and 0.999 / 1.006 for the standalone projection.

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
| splice | Complete | 68.825 / 86 | 60.132 / 63 | 0.874 | 0.733 |
| splice | Stream | 53.575 / 62.5 | 64.485 / 63 | 1.204 | 1.008 |
| splice | Scatter | 54.698 / 62 | 56.879 / 78 | 1.04 | 1.258 |
| with | Complete | 53.069 / 63 | 56.152 / 63 | 1.058 | 1 |
| with | Stream | 53.506 / 63 | 57.255 / 78 | 1.07 | 1.238 |
| with | Scatter | 53.421 / 62 | 55.309 / 78 | 1.035 | 1.258 |
| toReversed | Complete | 55.309 / 63 | 54.127 / 63 | 0.979 | 1 |
| toReversed | Stream | 53.114 / 62 | 53.281 / 62 | 1.003 | 1 |
| toReversed | Scatter | 52.698 / 63 | 53.875 / 63 | 1.022 | 1 |
| with after concat | Complete | 53.438 / 63 | 51.801 / 78.5 | 0.969 | 1.246 |
| with after concat | Stream | 58.449 / 78 | 55.51 / 94 | 0.95 | 1.205 |
| with after concat | Scatter | 61.111 / 78.5 | 56.279 / 78 | 0.921 | 0.994 |
