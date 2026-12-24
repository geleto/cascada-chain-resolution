# Source and witness index

Frozen tree `4699554a4582add923812ea3fd562e1e221cd980`. The source catalogue includes 5114 blocks. These are table rows, fenced programs, list items and prose paragraphs, including non-executable constraints. Each has a stable file alias and first line. Use `node test/array-cases/run.mjs --source plan:609` for the exact setup, control, contract and applicable caveat. A line inside a block selects the same case. `--source spec` returns a whole document’s cases. Only the separately recorded public programs are replays.

Document and test paths open the working tree. Line numbers, retrospective families and regression routes open the frozen revision. The runner reads the same frozen blobs from local Git history. Each section lists related comparison programs. An asterisk selects an ID prefix. Read the original case for the full proof or opposing example. Keep earlier modes, old recovery-window proposals, D30/D31/D32/D33 targets and the later streaming phase distinct.

Use [the §5.6 ledger](WITNESSES.md) for per-row execution status. These section ranges are navigation only.

## Documents

| Alias | Source | Lines | Blocks | Blob |
| --- | --- | ---: | ---: | --- |
| `spec` | [docs/array-method-specification.md](../../docs/array-method-specification.md) | 406 | 181 | `28b713c62ce8` |
| `iterate` | [iterate-plan.md](../../iterate-plan.md) | 1278 | 670 | `0fe3f588e511` |
| `poison` | [poison-policy-plan.md](../../poison-policy-plan.md) | 379 | 176 | `deeee6ba75d8` |
| `storage` | [docs/array-view.md](../../docs/array-view.md) | 156 | 69 | `0dfe87bafb59` |
| `bounds` | [docs/work-bounds.md](../../docs/work-bounds.md) | 71 | 27 | `3d02f87a2142` |
| `recovery` | [docs/array-recovery.md](../../docs/array-recovery.md) | 142 | 58 | `65c1561c1a76` |
| `scatter` | [docs/array-scatter.md](../../docs/array-scatter.md) | 770 | 348 | `6fd0913e01d0` |
| `views` | [docs/array-iteration-views.md](../../docs/array-iteration-views.md) | 188 | 81 | `739109d33529` |
| `assignment` | [docs/array-scatter-assignment.md](../../docs/array-scatter-assignment.md) | 209 | 90 | `56b30b68eea2` |
| `methods` | [docs/array-method-additions.md](../../docs/array-method-additions.md) | 147 | 77 | `ef03c0dfe81e` |
| `typed` | [docs/array-typed-thenables.md](../../docs/array-typed-thenables.md) | 544 | 244 | `326167d5ca8a` |
| `integration` | [docs/integration.md](../../docs/integration.md) | 292 | 136 | `5e20814bf760` |
| `data` | [docs/data-limitations.md](../../docs/data-limitations.md) | 554 | 249 | `4665fa8ca684` |
| `entry` | [docs/enter.md](../../docs/enter.md) | 182 | 73 | `e47a776d309f` |
| `plan` | [docs/array-rewrite-plan-claude.md](../../docs/array-rewrite-plan-claude.md) | 2084 | 1177 | `f6021aa40487` |
| `interaction` | [docs/array-interaction-audit.md](../../docs/array-interaction-audit.md) | 124 | 62 | `5717c8c08db3` |
| `structural` | [docs/array-structural-rewrite.md](../../docs/array-structural-rewrite.md) | 175 | 63 | `192fb15ba832` |
| `follow` | [docs/array-structural-follow-up.md](../../docs/array-structural-follow-up.md) | 104 | 41 | `0bb65ea2da04` |
| `handoff` | [docs/array-structural-follow-up-handoff.md](../../docs/array-structural-follow-up-handoff.md) | 125 | 59 | `53e816e6264c` |
| `retrospective` | [docs/array-iteration-retrospective.md](../../docs/array-iteration-retrospective.md) | 673 | 344 | `0c203e3c8fe6` |
| `simplify` | [simplifications.md](../../simplifications.md) | 405 | 102 | `ad4e3ce7877c` |
| `streaming` | [docs/streaming-compound-error-causes-plan.md](../../docs/streaming-compound-error-causes-plan.md) | 119 | 55 | `3dcac12f312f` |
| `repair` | [repair-simplification-plan.md](../../repair-simplification-plan.md) | 102 | 50 | `283edadf0cea` |
| `history` | [docs/array-rewrite-history.md](../../docs/array-rewrite-history.md) | 529 | 315 | `9a981bbd66b7` |
| `guardrails` | [AGENTS.md](../../AGENTS.md) | 593 | 367 | `c11db62e5b09` |

## Coverage and limits

### spec

Legacy specification. Preserve the named reduction and full outcome. Re-adjudicate mode, recovery and capacity changes in L0.

| First line | Contract | Related cases |
| ---: | --- | --- |
| [1](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-method-specification.md?plain=1#L1) | D20/D23 | `share-*`, `plain-*` |
| [62](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-method-specification.md?plain=1#L62) | §2 | `edge-*`, `reflect-*`, `conversion-*` |
| [102](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-method-specification.md?plain=1#L102) | §3 | `coord-*`, `probe32-*` |
| [130](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-method-specification.md?plain=1#L130) | §4 | `loss-*`, `insert-*` |
| [145](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-method-specification.md?plain=1#L145) | §5 | `remove-*`, `zero-splice-*`, `eq-rear-*` |
| [177](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-method-specification.md?plain=1#L177) | §6 | `copy-*`, `audit-f2-*` |
| [227](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-method-specification.md?plain=1#L227) | §7 | `sort-*`, `e8-*` |
| [261](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-method-specification.md?plain=1#L261) | §8 | `flat-*`, `native-cycle-*`, `self-capture` |
| [291](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-method-specification.md?plain=1#L291) | §9 | `search-*`, `audit-fg-*`, `separator-*` |
| [308](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-method-specification.md?plain=1#L308) | §10 | `role-*`, `flagged-hole-*` |
| [336](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-method-specification.md?plain=1#L336) | §11 | `alias-*`, `release-argument-*`, `handoff-*` |
| [368](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-method-specification.md?plain=1#L368) | §12 | `audit-f5-*`, `audit-f6-*` |
| [400](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-method-specification.md?plain=1#L400) | §13 | `eq-*` |

### iterate

Legacy mode, scheduling or issuer assertion. Phase 6 replaces mode entry. Compiler-only actions require the integration path.

| First line | Contract | Related cases |
| ---: | --- | --- |
| [1](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/iterate-plan.md?plain=1#L1) | D33 | `sparse-loop`, `view-default`, `save-*` |
| [106](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/iterate-plan.md?plain=1#L106) | D11 | `issuer-*` |
| [128](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/iterate-plan.md?plain=1#L128) | §2 | `edge-*`, `insert-*`, `held-final-*` |
| [217](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/iterate-plan.md?plain=1#L217) | D17 | `zero-splice-*`, `copy-self`, `search-*` |
| [252](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/iterate-plan.md?plain=1#L252) | §5 | `probe40-*`, `share-*` |
| [290](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/iterate-plan.md?plain=1#L290) | D23 | `plain-*`, `eq-*` |
| [331](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/iterate-plan.md?plain=1#L331) | D17 | `search-*` |
| [350](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/iterate-plan.md?plain=1#L350) | D30 | `key-*` |
| [356](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/iterate-plan.md?plain=1#L356) | D21 | `child-*`, `handoff-*`, `alias-*` |
| [415](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/iterate-plan.md?plain=1#L415) | D20 | `share-*`, `insert-*` |
| [480](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/iterate-plan.md?plain=1#L480) | D26 | `loss-*`, `role-*`, `skip-*` |
| [564](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/iterate-plan.md?plain=1#L564) | D33 | `sparse-loop`, `metadata-close`, `role-*` |
| [637](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/iterate-plan.md?plain=1#L637) | D33 | `effect`, `count-only`, `optional-*` |
| [701](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/iterate-plan.md?plain=1#L701) | E6 | `rank-*`, `skip-*`, `moving-*` |
| [763](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/iterate-plan.md?plain=1#L763) | D33 | `roles`, `ordinal`, `metadata-close` |
| [795](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/iterate-plan.md?plain=1#L795) | §5.8 | `release-argument-*`, `alias-*` |
| [867](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/iterate-plan.md?plain=1#L867) | D3 | `repair-*`, `child-*` |
| [877](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/iterate-plan.md?plain=1#L877) | §6 | `eq-*` |
| [971](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/iterate-plan.md?plain=1#L971) | §7.1 | `insert-*`, `sparse-loop`, `save-*` |
| [1075](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/iterate-plan.md?plain=1#L1075) | D21 | `sparse-loop`, `metadata-close` |
| [1089](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/iterate-plan.md?plain=1#L1089) | D12 | `resize-*`, `deferred-*`, `footer-*` |
| [1234](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/iterate-plan.md?plain=1#L1234) | D23 | `copy-self` |
| [1248](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/iterate-plan.md?plain=1#L1248) | D33 | `view-default`, `roles` |

### poison

Incumbent policy. Compare D26 recovery and D33 traversal separately. Old delivery modes cannot implement the target.

| First line | Contract | Related cases |
| ---: | --- | --- |
| [1](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/poison-policy-plan.md?plain=1#L1) | D33 | `view-default`, `save-*`, `insert-*` |
| [125](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/poison-policy-plan.md?plain=1#L125) | D12 | `footer-*`, `resize-*` |
| [151](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/poison-policy-plan.md?plain=1#L151) | D11 | `role-*`, `sort-*` |
| [169](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/poison-policy-plan.md?plain=1#L169) | D26 | `loss-*`, `split-*`, `repair-*` |
| [256](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/poison-policy-plan.md?plain=1#L256) | D21 | `narrow-*`, `role-*` |
| [270](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/poison-policy-plan.md?plain=1#L270) | D5 | `getErrors-*`, `hasError-*`, `issuer-*` |
| [296](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/poison-policy-plan.md?plain=1#L296) | D3 | `repair-*`, `flagged-hole-*` |
| [308](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/poison-policy-plan.md?plain=1#L308) | D11 | `skip-*`, `role-append`, `issuer-*` |

### storage

Representation and retention evidence. Private backing or lifetime checks need the original instrumentation.

| First line | Contract | Related cases |
| ---: | --- | --- |
| [1](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-view.md?plain=1#L1) | D21 | `alias-*`, `role-*`, `known-input` |
| [52](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-view.md?plain=1#L52) | §5.4 | `probe40-*`, `coord-*` |
| [68](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-view.md?plain=1#L68) | §5.8 | `release-backing-*`, `copy-*`, `alias-*` |
| [114](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-view.md?plain=1#L114) | §5.9 | `preparer-*`, `narrow-*` |

### bounds

Work obligation. Compare size series and live consumers, not just the scalar answer.

| First line | Contract | Related cases |
| ---: | --- | --- |
| [1](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/work-bounds.md?plain=1#L1) | §5.7 | `authority-*`, `preparer-*` |
| [21](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/work-bounds.md?plain=1#L21) | §5.7 | `audit-fa-*`, `audit-f5-*`, `audit-f6-*` |
| [57](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/work-bounds.md?plain=1#L57) | §5.8 | `release-argument-*`, `snapshot-*` |

### recovery

Revised D5 and recovery obligations. The incumbent lacks structural group and use transport.

| First line | Contract | Related cases |
| ---: | --- | --- |
| [1](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-recovery.md?plain=1#L1) | D26 | `loss-*`, `role-*`, `marker-proof` |
| [29](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-recovery.md?plain=1#L29) | D5 | `terminal-*`, `report-demand`, `getErrors-*` |
| [45](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-recovery.md?plain=1#L45) | D5 | `conversion-*`, `preparer-*` |
| [69](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-recovery.md?plain=1#L69) | D5 | `typed-selection`, `typed-copy` |
| [93](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-recovery.md?plain=1#L93) | D5 | `typed-converted`, `conversion-*` |
| [115](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-recovery.md?plain=1#L115) | D17 | `search-*`, `typed-search` |
| [134](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-recovery.md?plain=1#L134) | D11 | `issuer-*` |

### scatter

Unplaced support, split groups or structural roles require D26. Preserve explicit cells and gap tokens in L0.

| First line | Contract | Related cases |
| ---: | --- | --- |
| [1](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-scatter.md?plain=1#L1) | D26 | `split-*`, `footer-ties-*` |
| [63](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-scatter.md?plain=1#L63) | D26 | `surround-*`, `terminal-*` |
| [103](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-scatter.md?plain=1#L103) | D26 | `gaps-*`, `tie-*`, `split-*` |
| [159](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-scatter.md?plain=1#L159) | D26 | `collapse-*`, `empty-gap-*` |
| [207](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-scatter.md?plain=1#L207) | D26 | `empty-gap-*`, `share-*`, `tie-*` |
| [254](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-scatter.md?plain=1#L254) | D11 | `flat-*`, `role-*` |
| [285](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-scatter.md?plain=1#L285) | D23 | `copy-self`, `share-*` |
| [295](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-scatter.md?plain=1#L295) | D33 | `roles`, `program-six-*` |
| [342](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-scatter.md?plain=1#L342) | D33 | `zero-field`, `ordinal` |
| [359](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-scatter.md?plain=1#L359) | D3 | `repair-*`, `gap-collapse` |
| [391](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-scatter.md?plain=1#L391) | D33 | `ordinal`, `rank-*`, `optional-*` |
| [444](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-scatter.md?plain=1#L444) | D26 | `gaps-*`, `double-*` |
| [472](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-scatter.md?plain=1#L472) | §5.7 | `gap-collapse`, `ordinal` |
| [529](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-scatter.md?plain=1#L529) | §5.7 | `split-*`, `double-*`, `empty-gap-*` |
| [589](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-scatter.md?plain=1#L589) | §5.7 | `patterned`, `local-causes` |
| [656](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-scatter.md?plain=1#L656) | D26 | `split-*`, `repair-*`, `gaps-*` |
| [724](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-scatter.md?plain=1#L724) | D21 | `role-*`, `save-*`, `child-policy` |

### views

D33 policy is not a Chain constructor argument. Saved selection, count and compiler effects require the successor.

| First line | Contract | Related cases |
| ---: | --- | --- |
| [1](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-views.md?plain=1#L1) | D33 | `view-default`, `effect` |
| [40](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-views.md?plain=1#L40) | D21 | `save-*`, `view-type`, `view-failure`, `view-identity`, `view-capture`, `child-policy` |
| [62](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-views.md?plain=1#L62) | D33 | `roles`, `role-*`, `terminal-*` |
| [82](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-views.md?plain=1#L82) | D28 | `count-only`, `zero-field` |
| [100](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-views.md?plain=1#L100) | D33 | `optional-*`, `metadata-close` |
| [118](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-views.md?plain=1#L118) | D33 | `moving-*`, `held-final-*` |
| [140](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-views.md?plain=1#L140) | D33 | `metadata-close`, `ordinal`, `zero-field` |
| [172](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-views.md?plain=1#L172) | D33 | `collapse-*`, `program-six-*`, `admission-*`, `later-rank-*` |

### assignment

D30 replaces growth, D7, the empty D26 alternative and D29. Keep the incumbent observation separately.

| First line | Contract | Related cases |
| ---: | --- | --- |
| [1](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-scatter-assignment.md?plain=1#L1) | D30 | `key-*`, `old-end` |
| [43](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-scatter-assignment.md?plain=1#L43) | D30 | `signed-copy-*`, `erasure-*`, `typed-copy-root` |
| [63](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-scatter-assignment.md?plain=1#L63) | D30 | `path-*`, `probe29` |
| [71](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-scatter-assignment.md?plain=1#L71) | D30 | `bounds-*`, `zero-field` |
| [114](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-scatter-assignment.md?plain=1#L114) | D30 | `failed-*`, `after-cut-*`, `full-key` |
| [139](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-scatter-assignment.md?plain=1#L139) | D30 | `failed-*`, `discover-*`, `after-cut-*` |
| [165](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-scatter-assignment.md?plain=1#L165) | D30 | `key-*`, `key-release`, `empty-rejection`, `known-input` |
| [193](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-scatter-assignment.md?plain=1#L193) | D30 | `key-*`, `correct-*` |
| [199](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-scatter-assignment.md?plain=1#L199) | D30 | `payload-*`, `key-release` |
| [201](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-scatter-assignment.md?plain=1#L201) | D30 | `optional-key-*`, `empty-rejection` |

### methods

D31 entries do not exist. Check through the new API in Phase 6. Old signatures are compatibility controls.

| First line | Contract | Related cases |
| ---: | --- | --- |
| [1](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-method-additions.md?plain=1#L1) | D31 | `new-*`, `extra-*` |
| [35](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-method-additions.md?plain=1#L35) | D31 | `new-grow*`, `new-trim*`, `additional-*` |
| [57](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-method-additions.md?plain=1#L57) | D31 | `new-setAt!`, `new-deleteAt!`, `new-hasOwnAt`, `new-lengthAtLeast`, `new-lastOffsetOf` |
| [79](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-method-additions.md?plain=1#L79) | D31 | `new-sliceCount`, `new-fillCount!`, `new-copyWithinCount!`, `eq-batch*` |
| [115](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-method-additions.md?plain=1#L115) | D31 | `additional-*` |

### typed

Trusted use, domain and permission have no incumbent public entry. Keep ordinary handoff and compiled controls separate.

| First line | Contract | Related cases |
| ---: | --- | --- |
| [1](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-typed-thenables.md?plain=1#L1) | D32 | `typed-uses-*` |
| [33](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-typed-thenables.md?plain=1#L33) | D32 | `typed-convert-*`, `typed-compile` |
| [73](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-typed-thenables.md?plain=1#L73) | D32 | `typed-convert-*`, `typed-shape` |
| [106](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-typed-thenables.md?plain=1#L106) | D32 | `typed-operator`, `typed-handoff` |
| [146](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-typed-thenables.md?plain=1#L146) | D32 | `typed-selection`, `typed-permission`, `typed-handoff`, `handoff-*` |
| [187](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-typed-thenables.md?plain=1#L187) | D32 | `typed-copy`, `typed-selection`, `typed-boolean`, `typed-permission` |
| [233](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-typed-thenables.md?plain=1#L233) | D32 | `typed-shape`, `typed-control`, `typed-delete` |
| [322](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-typed-thenables.md?plain=1#L322) | D32 | `typed-twice-*`, `typed-converted` |
| [359](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-typed-thenables.md?plain=1#L359) | D32 | `typed-converted`, `conversion-*` |
| [389](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-typed-thenables.md?plain=1#L389) | D32 | `typed-nested`, `typed-authority`, `host-*` |
| [427](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-typed-thenables.md?plain=1#L427) | D32 | `typed-search`, `typed-moving` |
| [454](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-typed-thenables.md?plain=1#L454) | D32 | `typed-length`, `footer-*` |
| [470](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-typed-thenables.md?plain=1#L470) | D32 | `typed-shape`, `typed-boolean`, `typed-moving`, `typed-copy-root`, `typed-control` |
| [483](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-typed-thenables.md?plain=1#L483) | D32 | `typed-uses-*`, `typed-twice-*`, `typed-retirement` |
| [534](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-typed-thenables.md?plain=1#L534) | D32 | `typed-compile`, `typed-operator` |

### integration

The current kernel and sibling compiler do not yet share the proposed managed filter entry.

| First line | Contract | Related cases |
| ---: | --- | --- |
| [1](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/integration.md?plain=1#L1) | D33 | `view-default`, `count-only`, `effect`, `ordinal` |
| [45](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/integration.md?plain=1#L45) | D32 | `typed-compile`, `typed-handoff` |
| [61](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/integration.md?plain=1#L61) | D21 | `handoff-*`, `alias-*`, `snapshot-*`, `authority-*` |

### data

Boundary contract. Use the existing kernel admission, attribution, ownership and authority witnesses.

| First line | Contract | Related cases |
| ---: | --- | --- |
| [1](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/data-limitations.md?plain=1#L1) | D21 | `handoff-*`, `snapshot-*`, `alias-*` |
| [87](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/data-limitations.md?plain=1#L87) | D5 | `preparer-*`, `getErrors-*` |
| [176](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/data-limitations.md?plain=1#L176) | D21 | `share-*`, `handoff-*` |
| [341](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/data-limitations.md?plain=1#L341) | D23 | `plain-*`, `extra-*`, `role-*` |
| [377](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/data-limitations.md?plain=1#L377) | §5.9 | `host-*`, `authority-*`, `snapshot-*` |

### entry

Entry authority, capture and release depend on real kernel work, beyond pure layout.

| First line | Contract | Related cases |
| ---: | --- | --- |
| [1](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/enter.md?plain=1#L1) | D11 | `issuer-*`, `authority-*` |

### plan

Design or verification constraint. Retain the stated proof, opposing input and cost for the named phase.

| First line | Contract | Related cases |
| ---: | --- | --- |
| [1](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L1) | §2 | `edge-*` |
| [134](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L134) | §5.1 | `share-*`, `child-*` |
| [169](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L169) | §5.2 | `share-*`, `fixed-*`, `split-*` |
| [232](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L232) | D12 | `feedback-*` |
| [236](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L236) | §5.2 | `share-*`, `split-*` |
| [256](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L256) | D32 | `typed-shape`, `typed-converted` |
| [280](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L280) | §5.2 | `insert-*`, `share-*` |
| [351](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L351) | §5.3 | `flagged-hole-*`, `role-*` |
| [387](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L387) | §5.4 | `coord-*`, `coordinate-order-*` |
| [415](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L415) | §5.5 | `edge-*`, `rank-*` |
| [467](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L467) | §5.6 | `copy-*`, `erasure-*` |
| [500](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L500) | D17 | `edge-*`, `clip-*`, `probe40-*` |
| [506](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L506) | D32 | `typed-boolean`, `typed-shape` |
| [508](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L508) | §5.6 | `sort-*`, `erasure-*` |
| [514](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L514) | D26 | `gaps-*`, `collapse-*` |
| [516](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L516) | §5.6 | `erasure-*`, `copy-*` |
| [520](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L520) | E5 | `reflect-*`, `flagged-hole-*` |
| [522](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L522) | D26 | `insert-*`, `repair-*`, `search-ranks-*` |
| [527](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L527) | D33 | `release-zero-*`, `release-reject-*` |
| [528](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L528) | D3 | `child-*` |
| [529](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L529) | D33 | `terminal-*`, `roles` |
| [530](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L530) | D26 | `surround-*`, `footer-ties-*`, `double-*` |
| [537](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L537) | D26 | `empty-gap-*`, `gaps-*`, `tie-*` |
| [544](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L544) | D33 | `marker-proof`, `roles`, `view-capture` |
| [545](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L545) | D26 | `collapse-*`, `empty-gap-*`, `new-growTo!` |
| [552](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L552) | D26 | `patterned`, `local-causes`, `gap-collapse` |
| [555](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L555) | D33 | `ordinal`, `zero-field` |
| [560](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L560) | D26 | `split-*`, `double-*`, `gaps-*` |
| [563](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L563) | D26 | `fixed-*`, `split-*`, `surround-*` |
| [573](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L573) | D26 | `gaps-*`, `empty-gap-*`, `double-*` |
| [580](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L580) | D26 | `loss-*`, `split-*`, `gaps-*` |
| [583](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L583) | D11 | `flat-*`, `patterned` |
| [586](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L586) | D33 | `role-*`, `program-six-*`, `count-only` |
| [593](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L593) | D17 | `loss-*`, `clip-*`, `presence-*`, `probe32-*` |
| [601](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L601) | D12 | `footer-*`, `exports-*`, `independent-*`, `service-*`, `started-*`, `scope-*`, `late-call` |
| [609](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L609) | §5.4 | `coord-signed-*`, `coord-many-*` |
| [611](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L611) | D11/D12 | `flat-*`, `native-cycle-*`, `self-capture` |
| [617](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L617) | D17 | `independent-*`, `zero-splice-*`, `sort-*` |
| [623](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L623) | D30 | `failed-*`, `key-*`, `bounds-*`, `full-key`, `empty-rejection`, `after-cut-*` |
| [624](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L624) | D25 | `delete-length-*`, `nested-length-*`, `length-edit-*` |
| [626](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L626) | D30 | `failed-*`, `key-*`, `correct-*`, `optional-key-*` |
| [635](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L635) | D17 | `zero-splice-*`, `search-*` |
| [637](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L637) | D32 | `typed-search`, `typed-shape`, `typed-copy-root` |
| [640](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L640) | D30 | `failed-*`, `presence-*`, `path-*` |
| [645](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L645) | D11 | `flat-*`, `separator-*`, `issuer-*`, `remove-*` |
| [650](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L650) | D12 | `resize-*`, `deferred-*`, `splice!-*`, `toSpliced-*` |
| [656](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L656) | D26 | `gap-collapse`, `patterned` |
| [660](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L660) | D12 | `retired-capacity`, `late-call`, `flat-*`, `gap-collapse` |
| [666](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L666) | §5.6 | `erasure-*`, `sort-*`, `program-six-*`, `plain-*` |
| [674](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L674) | §5.7 | `audit-f5-*`, `audit-f6-*`, `patterned` |
| [713](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L713) | §5.8 | `release-argument-*`, `release-backing-*` |
| [738](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L738) | §5.9 | `handoff-*`, `narrow-*`, `share-*`, `child-*`, `authority-*`, `destination-*` |
| [776](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L776) | §5.10 | `ordinal`, `skip-*`, `effect` |
| [784](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L784) | §5.11 | `eq-*` |
| [811](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L811) | §5.12 | `share-*`, `audit-*` |
| [876](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L876) | §5.13 | `audit-*` |
| [895](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L895) | §5.14 | `probe29`, `probe40-*`, `e8-*`, `rank-*` |
| [911](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L911) | §5.15 | `share-*`, `alias-*`, `narrow-*` |
| [948](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L948) | §5.16 | `edge-*`, `search-*`, `optional-*` |
| [1016](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L1016) | §5.17 | `view-default`, `view-capture`, `child-policy` |
| [1068](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L1068) | D30 | `key-*` |
| [1082](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L1082) | D31 | `new-*` |
| [1090](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L1090) | D26 | `tie-*`, `gaps-*`, `loss-*` |
| [1131](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L1131) | D3 | `child-*`, `repair-*`, `roles` |
| [1186](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L1186) | D21 | `role-*`, `save-*`, `child-policy` |
| [1244](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L1244) | §6 | `eq-*`, `typed-uses-*` |
| [1252](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L1252) | D21 | `capture-slot-*` |
| [1253](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L1253) | D32 | `typed-uses-*`, `handoff-*` |
| [1254](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L1254) | D3 | `child-*`, `repair-*` |
| [1255](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L1255) | D17 | `narrow-*` |
| [1256](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L1256) | D21 | `alias-*`, `destination-*` |
| [1257](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L1257) | D26 | `empty-gap-*`, `gap-collapse` |
| [1258](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L1258) | D12 | `feedback-*`, `service-*`, `started-*`, `scope-*`, `footer-*` |
| [1259](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L1259) | D21 | `snapshot-*` |
| [1260](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L1260) | §5.9 | `authority-*` |
| [1261](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L1261) | E8 | `descriptor-*`, `e8-*` |
| [1262](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L1262) | §5.8 | `release-argument-*`, `release-backing-*` |
| [1264](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L1264) | §6 | `eq-*`, `typed-uses-*` |
| [1302](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L1302) | §6.routes | `eq-*`, `typed-uses-*`, `rel-*` |
| [1322](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L1322) | §6 | `eq-*`, `program-six-*` |
| [1401](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L1401) | §7.1 | `edge-*`, `program-six-*`, `share-*`, `two-engines`, `correlated-*`, `copy-*` |
| [1481](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L1481) | §8 | `audit-*` |
| [1583](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L1583) | §9 | `edge-*`, `effect` |
| [1618](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L1618) | §10 | `probe40-*`, `coord-*` |
| [1692](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-plan-claude.md?plain=1#L1692) | §11 | `edge-*`, `program-six-*` |

### interaction

Historical audit. Retain its named caller, opposition and reproducer at the reported revision.

| First line | Contract | Related cases |
| ---: | --- | --- |
| [1](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-interaction-audit.md?plain=1#L1) | §6 | `audit-*`, `eq-*` |

### structural

Historical structural experiment. The named source revisions and work instruments are distinct from this freeze.

| First line | Contract | Related cases |
| ---: | --- | --- |
| [1](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-structural-rewrite.md?plain=1#L1) | §5.7 | `audit-*`, `edge-*`, `rank-*` |

### follow

Historical bound and release evidence. Keep its original scale and lifetime controls.

| First line | Contract | Related cases |
| ---: | --- | --- |
| [1](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-structural-follow-up.md?plain=1#L1) | §5.8 | `release-backing-*`, `audit-*` |

### handoff

Historical ownership experiment. Reproduction requires the original revision and host lifetime observer.

| First line | Contract | Related cases |
| ---: | --- | --- |
| [1](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-structural-follow-up-handoff.md?plain=1#L1) | §5.8 | `release-backing-*`, `alias-*`, `audit-*` |

### retrospective

Historical comparison. Use the original report, regression route and named counter or public result.

| First line | Contract | Related cases |
| ---: | --- | --- |
| [1](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L1) | §8.1 | `audit-*` |

### simplify

Historical simplification decisions. Retain the stated failure or cost separately from the proposed implementation.

| First line | Contract | Related cases |
| ---: | --- | --- |
| [1](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/simplifications.md?plain=1#L1) | §5.15 | `share-*`, `audit-*` |

### streaming

Later streaming phase. Current delivery owes a completed Error. Preserve capture, membership and independent progress now.

| First line | Contract | Related cases |
| ---: | --- | --- |
| [1](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/streaming-compound-error-causes-plan.md?plain=1#L1) | D5 | `report-demand`, `terminal-*` |

### repair

Legacy repair and publication controls. D3 structural repair is shallow and does not visit indexed payloads.

| First line | Contract | Related cases |
| ---: | --- | --- |
| [1](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/repair-simplification-plan.md?plain=1#L1) | D3 | `child-*`, `repair-*` |

### history

Historical revision control. Never use a superseded alternative as an expected public result.

| First line | Contract | Related cases |
| ---: | --- | --- |
| [1](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-rewrite-history.md?plain=1#L1) | §8.1 | `local-causes`, `patterned`, `moving-*` |

### guardrails

Shared boundary rule or development constraint. No independent Array opcode.

| First line | Contract | Related cases |
| ---: | --- | --- |
| [1](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/AGENTS.md?plain=1#L1) | §5.1 | `authority-*`, `handoff-*`, `alias-*` |

## Retrospective

Each numbered row is itself a historical case. Its first link contains the failure, observation and repair. The second link names the regression route. The retained check comes from that row’s own regression advice. Preserve the linked witness, its measurements and control. No small replay is implied.

| Family | Regression route | Retained check | Original evidence |
| ---: | --- | --- | --- |
| [1](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L277) | [Scope, placement publication, failure evidence and result handoff](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L259) | Route every new kind of observation and mutation through that same captured gate. Check both the blocked and disjoint sibling. | `iterate-sequential-equivalence-review.md#kernel-follow-up` |
| [2](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L278) | [Scope, placement publication, failure evidence and result handoff](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L259) | Test every write, repair and replacement against the same predecessor transition. | `iterate-sequential-equivalence-review.md#kernel-follow-up` |
| [3](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L279) | [Cursors, searches and open issuers](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L261) | One table of producer effects can drive the public entry contract and its boundary tests. | `iterate-sequential-equivalence-review.md#independent-review-of-held-pending-histories-2026-11-25` |
| [4](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L280) | [Cursors, searches and open issuers](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L261) | Run one missing position, a run of them and an open earlier prefix against the same reference sequence. | `../simplifications.md#claude-review-follow-up-2026-11-24` |
| [5](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L281) | [Scope, placement publication, failure evidence and result handoff](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L259) | Exercise direct and deferred handoff once per public extraction or transfer boundary. | `../test/array-argument-demand.test.js` |
| [6](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L282) | [Splice cut, point, extent and retained ranges](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L258) | Make `at`, lookup, item binding and Error queries project the same selected placement. Test the distinct results each is entitled to observe. | `array-interaction-audit.md#independent-review-of-the-november-27-working-copy` |
| [7](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L283) | [Scope, placement publication, failure evidence and result handoff](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L259) | Exercise the same transfer through reversal, repeated copy, structural deletion and repair. | `iterate-sequential-equivalence-review.md#independent-review-of-the-november-25-working-tree` |
| [8](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L284) | [Interval mapping and argument demand](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L260) | Derive write occurrence, status, and consequent identity from the same source mapping. | `../simplifications.md#claude-review-follow-up-2026-11-24` |
| [9](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L285) | [Interval mapping and argument demand](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L260) | Keep one independently enumerated small-integer model of all interval formulas. | `../simplifications.md#claude-review-follow-up-2026-11-24` |
| [10](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L286) | [Splice cut, point, extent and retained ranges](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L258) | Require early export, later export, length, sparse presence and sorting to describe one captured region. | `../test/array-structural-work.test.js` |
| [11](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L287) | [Iterative history traversal and backing ranges](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L262) | Every backing representation must refine the same visibility interval under every shrinking edit. | `array-interaction-audit.md` |
| [12](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L288) | [Ownership, release and re-entry](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L263) | Compare root and child alias identity through later writes on an independent owner, across every storage route. | `../test/fixtures/array-sequence-lifetimes.mjs` |
| [13](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L289) | [Scope, placement publication, failure evidence and result handoff](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L259) | Pass only the producer's published placement and failure scope across a composition boundary. | `../test/array-partial-splice.test.js` |
| [14](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L290) | [Method-specific sort, flat and conversion rules](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L264) | Use the same partition to decide comparator demand and to build the permutation. | `iterate-sequential-equivalence-review.md#kernel-verification-after-the-reporting-decision` |
| [15](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L291) | [Method-specific sort, flat and conversion rules](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L264) | Use one occurrence-admission rule for finite and infinite depth, in every mode. | `iterate-sequential-equivalence-review.md#kernel-verification-after-the-reporting-decision` |
| [16](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L292) | [Method-specific sort, flat and conversion rules](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L264) | Test capture, comparator demand and exact-cause collection as one preparation rule. | `iterate-sequential-equivalence-review.md#kernel-verification-after-the-reporting-decision` |
| [17](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L293) | [Scope, placement publication, failure evidence and result handoff](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L259) | Give every mutator an explicit successor and direct-result obligation, including the zero-write case. | `../simplifications.md#claude-review-follow-up-2026-11-24` |
| [18](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L294) | [Method-specific sort, flat and conversion rules](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L264) | Keep generation and deduplication at the causal operation. Check identity along with messages. | `iterate-sequential-equivalence-review.md#kernel-verification-after-the-reporting-decision` |
| [19](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L295) | [Capacity and width](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L265) | Use the same clipping and cause rules across movement, handoff, deletion and repair. | `../test/array-capacity-layout.test.js` |
| [20](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L296) | [Capacity and width](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L265) | Apply the agreed simple fallback at entry to full consumption and exercise it at reduced and real limits. | `iterate-sequential-equivalence-review.md#kernel-verification-after-the-reporting-decision` |
| [21](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L297) | [Capacity and width](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L265) | Share one address decision between point reads, writes, deletes, metadata and exact repair. | `../test/array-capacity-layout.test.js` |
| [22](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L298) | [Method-specific sort, flat and conversion rules](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L264) | Retain native small-depth and independent capped-arithmetic checks for this genuinely specialized algorithm. | `../simplifications.md#finite-depth-array-flattening--2026-11-10` |
| [23](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L299) | [Cursors, searches and open issuers](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L261) | Interleave two cursors with different windows, closing and restarting pulls independently. | `../test/array-iteration.test.js` |
| [24](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L300) | [Cursors, searches and open issuers](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L261) | Require every host access to use the same failure boundary before and after suspension. | `../test/array-iteration.test.js` |
| [25](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L301) | [Iterative history traversal and backing ranges](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L262) | Make iterative descent and completion a construction rule for every history edge. Exercise activation, propagation and release in both directions. | `../test/fixtures/array-history-depth.mjs` |
| [26](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L307) | [Cursors, searches and open issuers](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L261) | Model the cursor with a finalized prefix, eligible window, outstanding pull and terminal obligation. Keep it separate for each cursor. | `../test/array-iteration.test.js` |
| [27](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L308) | [Cursors, searches and open issuers](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L261) | Feed the same obstruction proof to skip credits, search, metadata and status. Keep its point-specific cause available. | `iterate-sequential-equivalence-review.md#kernel-follow-up` |
| [28](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L309) | [Cursors, searches and open issuers](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L261) | Preserve both controls when entering nested issuers and when a missing marker consumes credit. | `iterate-sequential-equivalence-review.md#independent-review-of-held-pending-histories-2026-11-25` |
| [29](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L310) | [Cursors, searches and open issuers](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L261) | Derive candidate existence, rank bounds and exact rank as separate questions on the same occurrence. | `../test/array-partial-splice.test.js` |
| [30](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L311) | [Cursors, searches and open issuers](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L261) | Check the same version before and after subscribing an unrelated observer or revealing one more input. | `iterate-sequential-equivalence-review.md#independent-review-of-held-pending-histories-2026-11-25` |
| [31](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L312) | [Splice cut, point, extent and retained ranges](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L258) | Make every observer consume the current range proof and future refinements identically. | `array-interaction-audit.md#independent-review-of-the-november-27-working-copy` |
| [32](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L313) | [Splice cut, point, extent and retained ranges](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L258) | Reevaluate one cut and argument-demand decision whenever either control or source extent narrows. | `../test/array-argument-demand.test.js` |
| [33](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L314) | [Splice cut, point, extent and retained ranges](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L258) | Have `at`, lookup and range readers consume a common membership fact, retaining their different argument semantics. | `../test/array-argument-demand.test.js` |
| [34](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L315) | [Interval mapping and argument demand](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L260) | Derive search eligibility from the captured range with both directions, holes, early matches and failures. | `../test/array-argument-demand.test.js` |
| [35](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L316) | [Interval mapping and argument demand](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L260) | One per-method demand function should drive initial preparation and wake-up. Keep the required provisional protection for queued mutation inputs. | `../test/array-argument-demand.test.js` |
| [36](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L317) | [Interval mapping and argument demand](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L260) | Use the language's own numeric conversion and attribution, with a control that still requires conversion. | `../test/array-argument-demand.test.js` |
| [37](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L318) | [Interval mapping and argument demand](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L260) | Exhaustively compare the small signed domains, including failure and never-settling controls. | `../simplifications.md#claude-review-follow-up-2026-11-24` |
| [38](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L319) | [Scope, placement publication, failure evidence and result handoff](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L259) | Represent Boolean certainty once per capture and project it through queries, receipt into a new Chain and repair where authorized. | `../test/array-argument-demand.test.js` |
| [39](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L320) | [Method-specific sort, flat and conversion rules](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L264) | One validity transition should serve all whole-scope methods and retain each method's true demand boundary. | `iterate-sequential-equivalence-review.md#kernel-verification-after-the-reporting-decision` |
| [40](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L321) | [Scope, placement publication, failure evidence and result handoff](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L259) | Derive status and ordering from the same selected scope and prove both sides at the boundary. | `iterate-sequential-equivalence-review.md#kernel-follow-up` |
| [41](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L322) | [Ownership, release and re-entry](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L263) | Keep an independent parent-index and same-turn observation whenever a retired version re-enters. | `iterate-sequential-equivalence-review.md#independent-review-of-the-november-25-working-tree` |
| [42](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L323) | [Capacity and width](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L265) | Exact and threshold readers subscribe to their captured producer and may complete at different updates. | `../test/fixtures/array-pending-history.mjs` |
| [43](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L329) | [Cursors, searches and open issuers](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L261) | Give each occurrence one producer for its exact rank and its eligibility bounds. Count work for existing as well as fresh readers. | `iterate-sequential-equivalence-review.md#independent-review-of-held-pending-histories-2026-11-25` |
| [44](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L330) | [Iterative history traversal and backing ranges](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L262) | Propagate the consumed coordinate through each mapping once and retain only the portion still depending on it. | `iterate-sequential-equivalence-review.md#independent-review-of-held-pending-histories-2026-11-25` |
| [45](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L331) | [Iterative history traversal and backing ranges](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L262) | Test reverse twice, reads from either end and reversal interleaved with a real edit. | `iterate-sequential-equivalence-review.md#independent-review-of-the-november-25-working-tree` |
| [46](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L332) | [Iterative history traversal and backing ranges](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L262) | Exercise the same shared occurrence under overwrite, retirement and re-entry with a historical reader. | `iterate-sequential-equivalence-review.md#independent-review-of-the-november-25-working-tree` |
| [47](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L333) | [Iterative history traversal and backing ranges](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L262) | Give a determined fixed range the same representation-independent reuse rule when contents remain pending. | `iterate-sequential-equivalence-review.md#independent-review-of-the-november-25-working-tree` |
| [48](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L334) | [Iterative history traversal and backing ranges](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L262) | Compare one final export and many justified historical outputs, charging output size separately. | `iterate-sequential-equivalence-review.md#independent-review-of-the-november-25-working-tree` |
| [49](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L335) | [Cursors, searches and open issuers](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L261) | Use sparse and repeated spans at small and huge sizes, with interior flags, managed children and pending data. | `iterate-sequential-equivalence-review.md#independent-review-of-the-november-25-working-tree` |
| [50](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L336) | [Method-specific sort, flat and conversion rules](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L264) | Count physical visits separately from logical occurrences and include both same- and different-mask aliases. | `../test/array-structural-work.test.js` |
| [51](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L337) | [Cursors, searches and open issuers](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L261) | Compare expanded and batched sequences of skipped positions, their visible write indices, terminal Errors and repair. | `iterate-sequential-equivalence-review.md#kernel-follow-up` |
| [52](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L338) | [Method-specific sort, flat and conversion rules](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L264) | Test work against occupied positions and the string really produced, including smaller sparse fixtures. | `array-interaction-audit.md#independent-review-of-the-november-27-working-copy` |
| [53](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L339) | [Iterative history traversal and backing ranges](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L262) | Keep logical write identity and required host descriptor reads in the reference, so either physical route has the same behavior. | `../simplifications.md#claude-review-follow-up-2026-11-24` |
| [54](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L340) | [Iterative history traversal and backing ranges](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L262) | Check topology after every edit and instrument spurious parent publication separately from actual moves. | `array-interaction-audit.md` |
| [55](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L341) | [Iterative history traversal and backing ranges](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L262) | Cost the logical reads and writes of each backing as well as materialized native slots. | `array-interaction-audit.md#independent-review-of-the-november-27-working-copy` |
| [56](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L342) | [Iterative history traversal and backing ranges](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L262) | Derive one-to-one occurrence mappings from edits and check the counterexample with deliberate duplication. | `array-memory-implementation-handoff.md` |
| [57](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L343) | [Splice cut, point, extent and retained ranges](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L258) | Use the same decision for selected ranges wherever two complementary projections of a cut are consumed. | `array-memory-implementation-handoff.md` |
| [58](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L344) | [Capacity and width](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L265) | Keep historical threshold and exact readers as independent controls. This fix concerns length propagation. | `../test/fixtures/array-pending-history.mjs` |
| [59](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L345) | [Capacity and width](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L265) | Repeat one cause, alternate two, then overwrite one occurrence and compare old and new captures. | `iterate-sequential-equivalence-review.md#kernel-verification-after-the-reporting-decision` |
| [60](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L346) | [Ownership, release and re-entry](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L263) | Bound work on a fixed graph independently of N histories, and check a paired live-cycle and dead-cycle case. | `array-interaction-audit.md` |
| [61](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L347) | [Ownership, release and re-entry](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L263) | Keep the fast path tied to the existing producer and ordinary release rules. | `array-memory-implementation-handoff.md` |
| [62](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L348) | [Method-specific sort, flat and conversion rules](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L264) | Charge actual graph inspection, required occurrence processing and observable output separately. | `../simplifications.md#finite-depth-array-flattening--2026-11-10` |
| [63](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L354) | [Cursors, searches and open issuers](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L261) | Use operation-owner release for observation work, and separate the issued pull from the now-closed cursor. | `iterate-sequential-equivalence-review.md#independent-review-of-the-november-25-working-tree` |
| [64](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L355) | [Ownership, release and re-entry](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L263) | Pair each forced-GC assertion with a live snapshot or pending pull that must still recover its old child. | `array-memory-implementation-handoff.md` |
| [65](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L356) | [Ownership, release and re-entry](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L263) | Keep gate completion authoritative for releasing its temporary writer, subscriptions and owner reference. | `array-memory-implementation-handoff.md` |
| [66](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L357) | [Iterative history traversal and backing ranges](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L262) | Apply the same placement classification at admission and late delivery. Test a held child and a repairable flag beside the scalar. | `array-memory-implementation-handoff.md` |
| [67](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L358) | [Ownership, release and re-entry](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L263) | Make a numeric dependency incapable of retaining a child or an unrelated consumer context. | `../test/fixtures/array-sequence-lifetimes.mjs` |
| [68](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L359) | [Splice cut, point, extent and retained ranges](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L258) | Derive ownership of possible contents directly from the same selection used for publication. | `array-interaction-audit.md` |
| [69](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L360) | [Splice cut, point, extent and retained ranges](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L258) | One producer-set calculation for each retained point, checked under independent owner mutation and GC. | `../test/fixtures/array-sequence-lifetimes.mjs` |
| [70](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L361) | [Ownership, release and re-entry](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L263) | Make discarding successful output an explicit transition independent of collecting all required causes. | `../test/fixtures/array-sequence-lifetimes.mjs` |
| [71](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L362) | [Ownership, release and re-entry](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L263) | Give every lifetime test an explicit last possible observer and a later write through another owner. | `array-memory-implementation-handoff.md` |
| [72](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L363) | [Ownership, release and re-entry](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L263) | Use reachability from real roots as an independent model and check both directions for every new retention edge. | `array-interaction-audit.md` |
| [73](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L364) | [Ownership, release and re-entry](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L263) | Apply a source-free continuation boundary where closures escape. Retain the unformatted Error in the GC control. | `array-interaction-audit.md` |
| [74](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L365) | [Ownership, release and re-entry](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L263) | Repeat last-use controls across each shape observer, with another reader held indefinitely. | `../test/fixtures/array-pending-history.mjs` |
| [75](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L366) | [Scope, placement publication, failure evidence and result handoff](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L259) | Compare the slice inside and outside the new length, with independent snapshots and both settlement orders. | `../test/array-length.test.js` |
| [76](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L367) | [Iterative history traversal and backing ranges](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L262) | Drive source demand and private construction from the same selection. A throwing retained slot and a throwing excluded slot are opposite controls. | `../simplifications.md#claude-review-follow-up-2026-11-24` |
| [77](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L368) | [Scope, placement publication, failure evidence and result handoff](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L259) | Verify the published value, write identity, scope and repair with an accepting and a refusing cache. | `data-limitations.md#logical-arrays` |
| [78](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L369) | [Iterative history traversal and backing ranges](https://github.com/geleto/cascada-chain-resolution/blob/4699554a4582add923812ea3fd562e1e221cd980/docs/array-iteration-retrospective.md?plain=1#L262) | Give each captured selection one completion and test two observers re-entering in the same transition. |  |

## Archived audits

The [file index](evidence/audits.tsv) accounts for all 609 files at `95837f705ce715a9e246b541cb7221aa5fa858af`. Use `git archive --format=tar -o audits.tar 95837f705ce715a9e246b541cb7221aa5fa858af` and extract to a separate temporary directory, or read one exact file with `git show <blob>`. The [public archive branch](https://github.com/geleto/cascada-chain-resolution/tree/archive/array-audits) preserves this snapshot and historical kernel commits. Original checkout directories are absent. A historical script can import another tree by absolute path or require a previous API or fault hook. Do not run it as a current regression without checking the fixture. Original timings, counterexamples and withdrawals belong to that revision.

| Report and line | Recorded finding | Related comparison |
| --- | --- | --- |
| `3f8f77a3-claude-opus-20261201:12` | 1. Complete `splice` drops a pending inserted payload. Regression in 3f8f77a. High. | audit-payload-* · reverse the startup and payload deliveries |
| `3f8f77a3-claude-opus-20261201:39` | 2. `hasError` over a `reverse!` + `splice!` history is super-quadratic and runs out of memory. Pre-existing. High. | Retain the report’s reverse/splice scaling script and heap outcome |
| `3f8f77a3-claude-opus-20261201:62` | 3. `includes` and the unordered cursor rewalk point history over pending-start `fill!`/`copyWithin!`. Regression in 9242834. Medium-high. | Retain the pending-start fill/copyWithin rewalk counters and bounded reader |
| `3f8f77a3-claude-opus-20261201:80` | 4. Zero-reader `slice` chains settle quadratically. Regression in 9242834. Medium. | Retain the zero-reader slice settlement measurement |
| `3f8f77a3-claude-opus-20261201:94` | 5. Early readers miss facts that a fresh reader sees. Pre-existing on c35b001e through HEAD. Medium. | Retain each late versus early pair and their three source revisions |
| `3f8f77a3-claude-opus-20261201:151` | 6. An excluded child stays alive while an unrelated concat tail is pending. Pre-existing. Low-medium. | Retain the excluded-child collection test while the unrelated tail is still held |
| `3f8f77a3-claude-opus-20261201:171` | Lower-priority observations | O-1 compares a bounded pull without onSkip on ready and deferred tails against credited skips. O-2 measures issuance with an open mutable entry every 50 pushes. Keep the 2,000-edit stack control. |
| `3f8f77a3-claude-opus-20261201:181` | Simplification result | Rejected S-1 at line 183. Sending hasError through consumeArrayValue delays true for [E, A].concat(held T) and a failed splice start with held count. Keep both controls and the simplification receipt. |
| `5c340cc7:19` | F1 (MED, pre-existing): readers commit at issuance to a whole-layout route and are never re-routed | Retain the four distinct re-selection failures below |
| `5c340cc7:27` | F1a: rear take through the capacity projection (`src/array-sequence.js` `rangeSteps`, ~line 813, and `projectEdge`, ~line 1023) | Retain the rear-take capacity projection and prior parked demand |
| `5c340cc7:62` | F1b: front take on a pending selection with no `restrictChoice` (the `flat` copy) | Retain the flat copy lacking a restriction and the fresh front reader |
| `5c340cc7:82` | F1c: an outer drop composed over an inner take that later re-selects (entries followed by `push!`) | Retain the interleaved entry, appended item and drop over a re-selected take |
| `5c340cc7:106` | F1d: `at(-k)` commits to the exact length (`src/array-methods.js` `prepareAtIndex`, lines 141–157) | audit-revisit · rear demand with an earlier length held |
| `5c340cc7:125` | Retention consequence (LOW–MED, same decision sites) | While T is held, check reachability of the excluded child in [A, child, B].concat(T) after at(-1) or crops through toReversed and owner release. |
| `5c340cc7:145` | F2 (MED, pre-existing): an early `hasError` misses a structural Error behind a `fill` copy of a streaming `flat` copy | audit-flat-fill-* keeps incumbent copying fill and the D24 wrong-kind case. audit-flat-write-* uses fill! on a private result. Compare observer on/off, start 0/1 and held payload. test/array-partial-captures.test.js:434–453 |
| `5c340cc7:174` | F3 (HIGH, pre-existing): fatal stack overflow, and quadratic settlement below it, when held splice counts interleave with open entries | test/fixtures/array-history-depth.mjs:360–376 and array-pending-history.mjs:126–153 · splice, entry and no reader |
| `5c340cc7:207` | F4 (MED–HIGH, pre-existing): an early `hasError` on a concat chain is Θ(N²) in both streams | test/fixtures/array-pending-history.mjs:126–153 · concat, early hasError, opposite orders and counters |
| `5c340cc7:242` | Observations needing a policy decision | Keep Complete crop retention, open mutable entry retention of a sibling and optional progress on closed points or derived crops separate. The report left these as observations. |
| `6621710-claude-opus-20261205:27` | F2 — A windowed reader makes a pending `copyWithin` apply its copy twice and lose data permanently | audit-f2-* · cropped copy, both delivery orders |
| `6621710-claude-opus-20261205:58` | F6 — Settling one held count in a `copyWithin` history costs super-quadratic work; the documented depth-5000 check runs out of heap | audit-f6-* · small copy history. Retain the depth-5000 scaling experiment |
| `6621710-claude-opus-20261205:107` | F4 — An early `includes` over two reversals of an open concat never settles | audit-f4-* · early includes present or absent before double reversal settles |
| `6621710-claude-opus-20261205:137` | F5 — `reverse!` issuance is quadratic in history behind an open concat | audit-f5-* · short reversal history. Retain original issuance counts |
| `6621710-claude-opus-20261205:173` | F3 — A point reader issued first keeps a later `hasError` pending after an Error is guaranteed | audit-f3-* · switch point and Boolean reader order |
| `c4dcffc-claude-opus-20261205-r2:36` | H (new) — A bounded `includes` over an Unordered `toSpliced` with a held start and payload fails the whole execution | audit-fh-* · bounded search over a held toSpliced |
| `c4dcffc-claude-opus-20261205-r2:78` | G (new) — An early front reader of a reversed view strands that view's export, `hasError` and `getErrors` forever | audit-fg-* · prior front reader with export and queries |
| `c4dcffc-claude-opus-20261205-r2:145` | A (new) — A rear point read after each `push!` behind an open concat walks the whole append history on every issuance | audit-fa-* · sampled append points. Retain original growth counters |
| `c4dcffc-claude-opus-20261205-r2:180` | Persisting round-1 kernel findings (unchanged) | Repeat F3, F5 and F6 on round two. Preserve the F2 and F4 successes against their prior failures. |

## Test and fixture anchors

These are source counts at the freeze. A single test declaration can generate many Mocha cases. The getErrors fixture is included separately for reflection control. Use `node test/array-cases/run.mjs --tests` for all declaration lines and blob IDs.

| File | Lines | Blob |
| --- | ---: | --- |
| [test/array-argument-demand.test.js](../../test/array-argument-demand.test.js) | 550 | `98dfffa1b6bf` |
| [test/array-backing-producers.test.js](../../test/array-backing-producers.test.js) | 387 | `c27d18de5ea6` |
| [test/array-capacity-layout.test.js](../../test/array-capacity-layout.test.js) | 975 | `1688842f1b97` |
| [test/array-captured-status.test.js](../../test/array-captured-status.test.js) | 138 | `b6d7a92d5ec9` |
| [test/array-complete-collection.test.js](../../test/array-complete-collection.test.js) | 229 | `1bde63c5b806` |
| [test/array-consumption.test.js](../../test/array-consumption.test.js) | 106 | `3cf48aafe730` |
| [test/array-error-handoff.test.js](../../test/array-error-handoff.test.js) | 542 | `0c708f0db946` |
| [test/array-flat-contributions.test.js](../../test/array-flat-contributions.test.js) | 308 | `3081680730d0` |
| [test/array-flat-prefix.test.js](../../test/array-flat-prefix.test.js) | 135 | `7a9cd4ca92e6` |
| [test/array-flat-work.test.js](../../test/array-flat-work.test.js) | 18 | `8f1a09ed5d62` |
| [test/array-flat.test.js](../../test/array-flat.test.js) | 147 | `1324ccf94395` |
| [test/array-generated-failures.test.js](../../test/array-generated-failures.test.js) | 80 | `c6a021f71daf` |
| [test/array-history-storage.test.js](../../test/array-history-storage.test.js) | 70 | `83c6c2aec8b8` |
| [test/array-interaction-audit.test.js](../../test/array-interaction-audit.test.js) | 241 | `3acfe3ac754c` |
| [test/array-interval.test.js](../../test/array-interval.test.js) | 300 | `a869629ca603` |
| [test/array-intrinsic-boundaries.test.js](../../test/array-intrinsic-boundaries.test.js) | 140 | `23d75533c8f9` |
| [test/array-iteration.test.js](../../test/array-iteration.test.js) | 1091 | `dcbbf654236e` |
| [test/array-length.test.js](../../test/array-length.test.js) | 1166 | `24d60cd6553f` |
| [test/array-membership-history.test.js](../../test/array-membership-history.test.js) | 228 | `bab289b1159d` |
| [test/array-native-equivalence.test.js](../../test/array-native-equivalence.test.js) | 1254 | `abcd8870a991` |
| [test/array-open-append.test.js](../../test/array-open-append.test.js) | 730 | `3d2734b295b1` |
| [test/array-partial-captures.test.js](../../test/array-partial-captures.test.js) | 456 | `b05fc04600c3` |
| [test/array-partial-splice.test.js](../../test/array-partial-splice.test.js) | 752 | `646568235ea2` |
| [test/array-placement-remaps.test.js](../../test/array-placement-remaps.test.js) | 191 | `167c84d318f1` |
| [test/array-preparation.test.js](../../test/array-preparation.test.js) | 570 | `5cc1ec573d81` |
| [test/array-range-identity.test.js](../../test/array-range-identity.test.js) | 90 | `adf7001d0489` |
| [test/array-range-preparation.test.js](../../test/array-range-preparation.test.js) | 578 | `8488f9aa3e2b` |
| [test/array-range-recovery.test.js](../../test/array-range-recovery.test.js) | 75 | `287c19b091f4` |
| [test/array-range-work.test.js](../../test/array-range-work.test.js) | 16 | `29a7ccbca2dd` |
| [test/array-review-regressions.test.js](../../test/array-review-regressions.test.js) | 204 | `64b593d24e80` |
| [test/array-review-work.test.js](../../test/array-review-work.test.js) | 15 | `e388bc4317cd` |
| [test/array-search-ordering.test.js](../../test/array-search-ordering.test.js) | 178 | `2cf8bf04da42` |
| [test/array-search.test.js](../../test/array-search.test.js) | 529 | `195000bdab41` |
| [test/array-shared-diagnostics.test.js](../../test/array-shared-diagnostics.test.js) | 404 | `5bb5c9dbb2a9` |
| [test/array-sort-boundaries.test.js](../../test/array-sort-boundaries.test.js) | 370 | `8782ce066e55` |
| [test/array-splice-reference.test.js](../../test/array-splice-reference.test.js) | 621 | `16d8f6a4fc0c` |
| [test/array-structural-work.test.js](../../test/array-structural-work.test.js) | 1412 | `9cfcf68ba3c5` |
| [test/array-transition-capture.test.js](../../test/array-transition-capture.test.js) | 307 | `3ff63509c08a` |
| [test/array-view-action-boundaries.test.js](../../test/array-view-action-boundaries.test.js) | 66 | `7e1d71fda78c` |
| [test/array-view.test.js](../../test/array-view.test.js) | 672 | `c555b5de2651` |
| [test/fixtures/array-cursor-release.mjs](../../test/fixtures/array-cursor-release.mjs) | 307 | `c30a0d73fa39` |
| [test/fixtures/array-enumeration-work.js](../../test/fixtures/array-enumeration-work.js) | 145 | `1d494efcee87` |
| [test/fixtures/array-excluded-point.mjs](../../test/fixtures/array-excluded-point.mjs) | 251 | `1a017d671a4b` |
| [test/fixtures/array-failure-release.mjs](../../test/fixtures/array-failure-release.mjs) | 81 | `952afb8f9ab6` |
| [test/fixtures/array-flat-prefix-huge.mjs](../../test/fixtures/array-flat-prefix-huge.mjs) | 32 | `835174414b92` |
| [test/fixtures/array-flat-prefix-work.mjs](../../test/fixtures/array-flat-prefix-work.mjs) | 22 | `a5656845eb73` |
| [test/fixtures/array-flat-prefix.mjs](../../test/fixtures/array-flat-prefix.mjs) | 41 | `ffcfab0e1f0c` |
| [test/fixtures/array-flat-work.mjs](../../test/fixtures/array-flat-work.mjs) | 323 | `a9fe0a4bb8fb` |
| [test/fixtures/array-history-depth.mjs](../../test/fixtures/array-history-depth.mjs) | 394 | `53f9b7aa7c7b` |
| [test/fixtures/array-membership-history.mjs](../../test/fixtures/array-membership-history.mjs) | 67 | `df9e8dcf3d24` |
| [test/fixtures/array-pending-history.mjs](../../test/fixtures/array-pending-history.mjs) | 1172 | `ec957236aab4` |
| [test/fixtures/array-point-work.js](../../test/fixtures/array-point-work.js) | 49 | `6166600c7e31` |
| [test/fixtures/array-range-failure-retention.mjs](../../test/fixtures/array-range-failure-retention.mjs) | 79 | `57f35b3750d4` |
| [test/fixtures/array-range-work.js](../../test/fixtures/array-range-work.js) | 212 | `8a355ceb41e0` |
| [test/fixtures/array-reflection-release.mjs](../../test/fixtures/array-reflection-release.mjs) | 58 | `82dd40cc254c` |
| [test/fixtures/array-region-memory.mjs](../../test/fixtures/array-region-memory.mjs) | 372 | `2638c6d5c29e` |
| [test/fixtures/array-remap-failure-retention.mjs](../../test/fixtures/array-remap-failure-retention.mjs) | 87 | `88283e09e428` |
| [test/fixtures/array-review-work.mjs](../../test/fixtures/array-review-work.mjs) | 333 | `84a4b3d18013` |
| [test/fixtures/array-sequence-lifetimes.mjs](../../test/fixtures/array-sequence-lifetimes.mjs) | 714 | `9f1673d3afa4` |
| [test/fixtures/array-sequences.js](../../test/fixtures/array-sequences.js) | 534 | `8ecd7dc130a4` |
| [test/fixtures/array-surface.mjs](../../test/fixtures/array-surface.mjs) | 79 | `7adaf85c9fdd` |
| [test/fixtures/array-validation-retention.mjs](../../test/fixtures/array-validation-retention.mjs) | 175 | `6ae2f97a26ae` |
| [test/fixtures/array-view-failure-retention.mjs](../../test/fixtures/array-view-failure-retention.mjs) | 157 | `3660e2f56377` |
| [test/fixtures/finite-flat.mjs](../../test/fixtures/finite-flat.mjs) | 136 | `d7f083fa1b4d` |
| [test/fixtures/flat-completion.mjs](../../test/fixtures/flat-completion.mjs) | 184 | `04500d1f9a43` |
| [test/get-errors.test.js](../../test/get-errors.test.js) | 1015 | `ce2fce2d7a3d` |
