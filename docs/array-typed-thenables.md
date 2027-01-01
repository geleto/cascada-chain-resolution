# Typed thenables and skippable failures

**D32, approved 16 December 2026, revised 30 December.** [Plan v122](array-rewrite-plan-claude.md#typed-inputs-and-skipped-operations) uses this contract for all [iteration views](array-iteration-views.md). The [current kernel](integration.md#public-surface) does not implement it. Examples use Cascada syntax. As in [D31](array-method-additions.md#public-surface), `a.splice!` stands for `a!.splice`. Unless marked, controls in earlier plans have [ordinary input domains](#pending-controls).

## What the caller chooses

```js
a = ["A", "B"]
r = a.splice!(K | int, 0, "X")
```

On success insert X and return the removed Array. On a required filter failure E, skip the entire splice and return E. The new version still contains A and B and records E as a [repairable rejection](array-scatter-assignment.md#rejected-writes). `a[0]` gives A, `hasError(a)` is true, `isPoisoned(a)` is false and `repair(a)` acknowledges the rejection. With `K | int(0)` use start 0 on failure and perform the insertion. With an [ordinary start](#pending-controls) that fails, use Scatter recovery.

**Why a failed assertion vetoes the operation.** `K | int` asserts that every successful result is a safe integer. The runtime can already exclude a String match. If the assertion fails, choosing zero could insert, overwrite or delete at an unintended position. Reporting E alongside such a write would still perform it. The developer can choose that fallback explicitly with `int(0)`.

Observations need the same protection in all three views. In `x = ["A"].slice(0,K | int)[1]` the end determines whether the copy contains A. If the assertion fails with E, the slice fails at its root and x propagates E. Returning a damaged Array could give x a successful `undefined` and lose the only trace of E when the intermediate Array is discarded. On a clean `["A"].slice(1,K | int)[1]`, every end leaves the same empty copy. The end is irrelevant and x gives `undefined` now.

Use the filter syntax alone. There is no `&` modifier or separate `foresee` search. **The filter decides the value. The consumer decides what to do with that value.** An established successful type decides disjoint comparisons and scalar contributions independently of permission to skip. A default belongs to the expression wherever it is used, including assignments, returns and stored items. Only [controlled logical Array operations and the keys they own](#paths-repair-and-host-actions) have this recovery rule. [Host methods](#host-methods) retain ordinary preparation and scope failure. For a controlled operation apply these rules in order.

1. **Exclude irrelevant uses** under D17. Perform the agreed operation, including any prescribed effects.
2. **Identify payloads.** If the edit places them, store their Errors too. A [known scalar](#scalar-contributions) contributes one slot even on failed delivery. Deciding its role never authorizes a provisional write.
3. **Skip on any required skippable control failure.** Suppress the entire requested Array edit even if another control also fails ordinarily. A skipped mutation adds one [D30 rejection](#publication-and-repair) to the reached Array. A skipped observation or copy fails directly. The [direct failure is skippable on reuse](#skippability-of-a-result) only if all its required failures are skippable.
4. **Otherwise use ordinary semantics**, including validation of delivered values and defaults, ordinary failure recovery and actual capacity checks.

### One Error, three uses

Let `badE` carry one ordinary contextual Error E. Store all three expressions together in `uses = [badE, badE | int, badE | int(1)]`. All three slots are present. `getErrors(uses)` reports E once. For each row start with a fresh `a = ["A","B"]` and issue the **same** computed assignment `a[uses[i]] = "X"`.

| i | Stored expression | Value | `skippable` on this use | Receiver after assignment | After `repair(a)` |
| --- | --- | --- | --- | --- | --- |
| 0 | `badE` | Original E | `false` | `[E,E]` and a rejection under [D30](array-scatter-assignment.md#decide-the-write-once) | `[E,E]` |
| 1 | `badE \| int` | A failed Number use of E | `true` | `["A","B"]` and a rejection | `["A","B"]` |
| 2 | `badE \| int(1)` | 1 | No failure | `["A","X"]` | `["A","X"]` |

**E names the diagnostic throughout these examples.** Preserve the original contextualized E, including its source, kind, message and cause. The result of a pure transformation can be a different immutable Error. For example, `badE | int` can give a `CompoundPoisonError` with `[E]` as its children, Number as its successful domain and permission to skip. Storing or copying it preserves that use. Collecting it alone gives E itself. Filtering it again cannot change the first result or E. A successful default carries no failure or permission. See [Error identity and transport](#error-identity-and-transport).

## Filters and delivery

**Scalar pipes are pure.** Each evaluation computes a result without changing the operand, its diagnostic, its other uses or its Promise. Return a primitive on success or fallback. On failure create a fresh immutable failed use, including when the same filter is applied again. For `t = badE | number` and `u = t | number`, t and u are distinct results with the same diagnostic E, domain and permission. A transformation awaiting its input supplies its own delivery. Only the new result acquires the filter’s contract. Reading a pending decision gives the pipe no authority to settle or change it. See [Array views](array-iteration-views.md#capture-and-composition) for identity-preserving selections.

Use `int`, `number` and `string` for these contracts in CascadaScript and CascadaTemplate. `int` checks a safe integer and `string` converts primitives. There is no legacy overload selected by argument count or input type. See [compiler integration](#compiler-integration) for the Nunjucks differences and possible separate conversion filters.

| Expression | Pending contract | Recoverable input or conversion failure |
| --- | --- | --- |
| `K \| number` | `ExpectedNumber` | Skippable Error |
| `K \| number(0)` | `GuaranteedNumber` | Use 0 |
| `K \| int` | `ExpectedNumber` | Skippable Error |
| `K \| int(1)` | `GuaranteedNumber` | Use 1 |
| `K \| string` | `ExpectedString` | Skippable Error |
| `K \| string("")` | `GuaranteedString` | Use the empty String |

**Integer check.** Accept exactly a primitive Number satisfying `Number.isSafeInteger`, including −0. Use the same test with and without a default. A String such as `"23"`, a fraction such as 2.75, a Boolean, BigInt, `NaN`, infinity, an unsafe integer, a record, an Array or an Error cannot pass. Do not parse, truncate, inspect children or call an object conversion hook to make an integer. A failed assertion without a default gives a skippable Error. With `int(1)` every such input and every recoverable rejection supplies 1. Passing the check preserves the input. No integer class is needed.

**Defaults are checked literals.** In the initial scalar filters, accept no default or one literal of the destination type. Use a safe integer literal for `int`, a Number literal for `number` and a String literal for `string`. Allow signed numeric literals, 0 and `""`. Cascada rejects invalid, extra and dynamic defaults at compile time, even when the primary expression would always succeed. The kernel receives the result of the filter. It has no second input to await, convert, validate or subscribe to. A valid default always gives the guaranteed contract when pending. Omitting the default uses the expected contract unless a stronger guarantee is already proved.

- Without a default preserve the original diagnostic of a failed input or recoverable rejection, including compound causes. A fresh check or conversion failure creates `ScalarConversionFailed` at the filter. Make this use skippable. With a default use the literal on any of these failures. Do not publish an intermediate Error on the filtered use. Preserve other consumers of the original and all independently issued effects.
- A native Error received as healthy host data keeps its ordinary classification. No filter catches execution failure, a fatal rejection or a runtime defect. A typed thenable may remain pending indefinitely.
- `number` keeps its separate conversion rule. Preserve Numbers, including −0, `NaN` and infinities. For primitive Strings, trim as for JavaScript `Number`, require nonempty text and accept exactly a complete Number conversion other than `NaN`. Thus decimal exponents, `"0x10"` and `"Infinity"` work. `"NaN"`, whitespace alone, separators and partial parses fail. Use 1 and 0 for Boolean true and false. Reject BigInt as in [scalar conversion](../src/language-conversion.js#L38). Preserve an earlier [expression extraction](integration.md#public-surface) failure for null, undefined, Symbols or non-primitives. Never invoke an object coercion hook.
- `string` accepts the four primitive expression types. Preserve Strings exactly, including `""` and whitespace. Use ordinary JavaScript primitive String conversion for Numbers, Booleans and BigInts. Thus `-0` gives `"0"`, `NaN` gives `"NaN"`, `Infinity` gives `"Infinity"`, `false` gives `"false"` and `23n` gives `"23"`. Reject null, undefined, Symbols, records, Arrays, functions and other objects. Never call a coercion hook, traverse children to convert them, join an Array or synthesize `"[object Object]"`. Preserve any earlier extraction Error. This filter does not change intrinsic Array text conversion or host calls.
- Keep the [existing conversions of unfiltered controls](array-method-additions.md#issuance-and-results), including integer-or-infinity normalization. Apply these to successful filter results only. A failed check cannot become index zero through later normalization.

| Input | `number` | `int` | `number(0)` | `int(1)` |
| --- | --- | --- | --- | --- |
| `23` | 23 | 23 | 23 | 23 |
| `"23"` | 23 | Skippable conversion Error | 23 | 1 |
| `"2.75"` or `2.75` | 2.75 | Skippable conversion Error | 2.75 | 1 |
| `false` | 0 | Skippable conversion Error | 0 | 1 |
| `"123abc"` or `""` | Skippable conversion Error | Skippable conversion Error | 0 | 1 |
| `Infinity` | `Infinity` | Skippable conversion Error | `Infinity` | 1 |
| A record or an Array | Skippable Error | Skippable Error | 0 | 1 |
| Error E or rejection carrying E | Skippable E | Skippable E | 0 | 1 |

For `s = K | string`, a primitive 23 gives `"23"` and `[23]` gives a skippable failure. With `string("fallback")` the same inputs give `"23"` and `"fallback"`. A rejected K carrying E gives skippable E without a default and `"fallback"` with it. Check a hostile `toString` and `Symbol.toPrimitive` without invoking either. A native Error supplied as healthy data follows the object rule. Only language poison propagates its existing diagnostic.

For `u = K | int(1)` the pending result is a `GuaranteedNumber`. In a live execution `hasError(u)` is false immediately even while the Number is unknown. On failure `u` is 1, `[u]` has one healthy slot containing 1, and `a.splice!(u,0,"X")` inserts using 1. The original K and other uses can still report their own Errors. A held input may never settle. A fatal execution still fails. No recoverable failure escapes through this guaranteed result.

**Validation stays with the consumer.** On two positions, `1.5 | number(0)` supplies 1.5. `at` selects position 1, `sliceCount(0,1.5)` selects one position, `growBy!(1.5)` gives `InvalidArrayLength` and a bracket mutation at 1.5 follows the ordinary invalid-key rule. `-1 | int(0)` is valid for a rear point and invalid as a bracket index. A valid integer can still miss, and growth can still overflow. None of these new failures inherits permission to skip. Keep fractional `lengthAtLeast` thresholds.

### Defaults and failure certainty

`badE | int(0)` gives 0. `7 | int(0)` gives 7. Reject `int(someVar)`, `int(getValue())`, `int("1")`, `int(1.5)` and an out-of-safe-range integer default in the compiler. No fallback expression runs. A successful default can still fail the consumer's validation.

Select a valid fallback as soon as it is certain the input cannot pass. An exact cause can arrive later. With `j = [badE,P].join(",")`, `j | string("fallback")` gives `"fallback"` now because the root must fail. Let that answer release P. A separate `getErrors(j)` still needs P for E versus E and F. With `j | string` a required control can already veto an edit while its direct diagnostic is pending. A deep Error alone proves neither fact. Compare `[{x:badE},P].join(",") | string("fallback")`, which can produce healthy text. Keep the producer's own work and any other reader alive independently.

An independent proof uses the successful type. Even a healthy `join` can only supply a String, so `[P].join(",") | int(1)` gives 1 now. With `int` alone, distinguish a conversion failure from P's own Error before returning the exact cause. A pending Number of unknown integrality can still pass. Do not choose its default merely because it is pending.

## Type contracts

The names below describe delivery guarantees. Use **one [captured use](#error-identity-and-transport)** as their authority across Cascada and Chain. The hierarchy describes which promises imply which others. No concrete class per name is required. The ordinary result carries the facts needed at each stage of delivery. A consumer can ask a [narrower question](#answers-before-the-exact-type) even when no single family describes all outcomes.

```text
TypedThenable<T>
├── NumberThenable
│   └── ExpectedNumber
│       └── GuaranteedNumber
├── StringThenable
│   └── ExpectedString
│       └── GuaranteedString
└── ArrayThenable
    └── ExpectedArray
        └── GuaranteedArray
```

Each family has one successful type. The intermediate contract permits ordinary and skippable failures. `Expected` permits only skippable recoverable failures. `Guaranteed` delivers the promised type if it settles in a live execution. Expose the strongest proved contract. A use with an undecided type can already have a known failure and permission. All three contracts in a family establish the same successful type. For example, `NumberThenable` already rules out a String match and Array expansion, while `hasError` and use as a control may still need different answers.

Return ready successes directly, including synchronous delivery. Do not box a Number or String or allocate a Promise solely for typing. For pending kernel results keep the exact [native outward Promise](#native-promise-handoff). Thenability still represents availability. A compiler wrapper never becomes a language placement, a new data category or a distinct managed identity.

An Array guarantee covers successful delivery of the **Array root**. It implies no specific length, density, element type, deep health, Complete admission or export readiness. A pending producer that can still fail the root, including through [D12](array-rewrite-plan-claude.md#52-nodes), cannot promise this guarantee. Do not delay independent answers to obtain a stronger class.

Recognizing a trusted contract must not probe an arbitrary host value. An `instanceof` walk can invoke a Proxy trap before a supported synchronous thenable delivers. Ordinary `then`, `catch`, `finally`, host wrapping and Promise assimilation cannot certify arbitrary transformations. In particular `g.then(() => "s")` and `g.then(() => { throw err })` cannot inherit `GuaranteedNumber` from g. A trusted transformation establishes its own contract on its own result. It cannot relabel its input Promise.

### Pending controls

An arbitrary Promise without producer proof is **unclassified**. Preserve the use it delivers. While it is pending, wait only for answers that a possible veto can change or that still have another required dependency.

**Ordinary** is a proof about a use. This control can succeed or fail, but no failure of its required conversion can veto. Bare spelling, a missing Promise entry and a healthy Array root cannot establish that proof.

Take `x = ["A"].slice(0,K)[1]` and `T = badE | int`. The end is relevant because it can exclude A. An outside index distinguishes an existing copy from a failed root.

| K delivers | Converted end | x |
| --- | --- | --- |
| 1 | 1 | `undefined` |
| Ordinary E | Ordinary failure | `undefined` |
| T or `[T]` | Skippable failure | Failed use with diagnostic E |
| `[T,E]` | Ordinary failure, one distinct diagnostic | `undefined` |

A host `.then` can forward T as a value or rejection reason, or deliver `[T]`. Preserve the local failed use through each handoff. Apply the [usual conversion rule](#one-converted-argument) through nested Arrays. The mixed row above has two failed uses even though both report E. Narrow in the same transition as delivery.

For example `K = [0,1,badE].indexOf(P | int(9))` is an ordinary Number result. The checked default excludes needle failure. The only possible failure is ordinary E at index 2. Give x immediately. It can release P. Using an unclassified Promise for K can strand that feedback loop. Even `[T]` and `[T,E]` give different answers. Publishing `undefined` for both would be [incorrect](array-rewrite-plan-claude.md#516-early-answers-and-implementation-cost).

In the [reference model](../test/reference/array-worlds/README.md#finite-language-for-exhaustive-comparison), an ordinary K declares a restricted set of alternatives. A pure comparison can supply that domain before hiding the actual choice. A live caller needs evidence from the real producer or boundary, including the children consumed by Array conversion. The harness knowing what it will eventually send cannot establish that evidence for a host Promise. Use the index search above for a live positive control.

## Who preserves each fact

**Cascada** owns filters, expression operators and lowering. Pass the final expression’s value, Error or delivery directly through every argument, assignment, literal, computed key and temporary entering Chain. Establish the successful domain from the actual operator in the selected language. Then account for the required input failures and any new failure the operator can produce. A default protects only its own operand.

| Pending expression | Contract with the stated operand facts |
| --- | --- |
| `(x \| int(0)) + (y \| int(0))` | `GuaranteedNumber`. Two safe integers also give a Number under subtraction or multiplication. |
| `(x \| int) + 1` | `ExpectedNumber`. A failed check propagates and a successful addition cannot give `NaN`. |
| `(x \| number(1)) + (y \| number(0))`, or with either or both defaults omitted | `NumberThenable`. Opposite infinities can give a fresh `NaNResult`. |
| `(x \| number(0)) * 2` or `(x \| number) + 1` | `NumberThenable` while a primitive `NaN` can reach the arithmetic. `0 * Infinity` also produces `NaNResult` with two valid numeric operands. |
| `(x \| number(0)) + (s \| string(""))` | In CascadaScript two successful operands give `IncompatibleOperands`. In a template `+` can concatenate them as text. |
| Explicit `~` on supported text operands | String on success. Use the language’s concatenation and conversion rules. Promise `GuaranteedString` only if no recoverable failure remains. |
| Number plus an operand of unknown type | Keep the operator’s relevant alternatives until the other operand establishes the domain. No implicit mixed concatenation in scripts. |

Keep the safe-integer proof local to the checked expression. `Number.MAX_SAFE_INTEGER + 1` is a Number outside that range. A fresh arithmetic or validation failure is ordinary. If an operand failure prevents operator execution, propagate the required input failures with the [all rule](#skippability-of-a-result). Do not add a hypothetical arithmetic or type Error. A filter on the whole result can handle its failure. An arbitrary native transformation, host Promise or untracked `.then` chain supplies no advance proof. An [immediate `await`](#native-promise-handoff) receives the actual delivered value or rejection. A failure forwarded intact still carries its own use.

**Semantic type and progress.** Only a trusted filter, selected stored occurrence, established result signature or specified operator transfer supplies a domain on failure. Ready successes still compare by value. In `z = (badE | number) + P`, a successful numeric P establishes a numeric result domain, so `["s"].includes(z)` gives false. With a String P the template operation would concatenate, while the script operation has no compatible signature. In both cases the input failure E propagates and the search owes E. With P held the search waits. Check named and inline forms in both delivery orders. Constant folding can improve timing only if it preserves the failure answer.

For D17 use the declared family at the comparison, with the method's ordinary comparison and eligibility rules. `int` checks the input more strictly and communicates the same Number family as `number`. `[1.5].includes(badE | int)` and `[1.5].includes(badE | number)` both owe E. A finer search domain would change the language and require preservation through every handoff.

**Chain** owns reception, selection, storage, transfer and its own results from that point. Reuse the contract through capture, lookup, assignment, insertion, removal, copying, repeated runs, overlays, COW, collapse, loop bindings and handoff into another Chain. Apply [D21](array-rewrite-plan-claude.md#capture-and-extraction) to the captured version. The same rules cover an earlier capture after replacement and a later read after settlement.

- Preserve forwarded values. For a newly computed result, derive its **own** successful type and outstanding failures. For example, `length`, `push!` and searches returning an index or distance can produce Numbers, `join` can produce a String and a successful slice produces an Array. Check access, scope, conversion, width, comparison, publication and producer dependencies as applicable. A clean selected Number behind a fallible path does not guarantee the lookup will deliver a Number. A hole can supply `undefined`.
- `a[(K | number(1)) + 1]` receives one computed key. Chain normalizes its own controls once. In `a.sliceCount(K | int, 3)` the clipped end belongs to the [issued cut](array-method-additions.md#counted-ranges). Keep its captured length, anchor and control alternatives. No operator interpreter in Chain, synthetic end Promise or dependency on a public `length` read.
- One typed input does not correlate different argument positions. Preserve [one normalization per position](array-method-specification.md#3-unknown-lengths-and-shared-controls) and its shared uses within the edit.

Use the following successful domains for the controlled signatures. Check ordinary failure possibilities separately before promising a delivery class.

| Result | Successful domain |
| --- | --- |
| Indexed length, loop count, numeric searches, push and unshift counts | Number |
| Intrinsic joining and Array text | String |
| Controlled copies, removed batches, receiver-returning Array methods | Array root, independently of the deferred Array filter |
| Boolean observers | Boolean, without a new public thenable family |
| Selected `at`, `shift!`, `pop!` or indexed read | Forward the selected occurrence. Include possible absence. An index's type cannot establish its payload's type. |

Once an accessible receiver and dispatched operation establish a signature, keep that successful domain on ordinary, mixed and skippable result failures. `["A"].indexOf(badE | string)` and `["A"].indexOf(badE)` both fail as Number results. Reusing either as a needle in `["A"]` excludes the comparison. Only the first can veto a subsequent edit. A failed prefix, unselected receiver, denied call or unsupported method establishes no result signature. Never infer the selected payload’s type from its selector or from a hidden value under a blocker. Apply [D12](#capacity-and-typed-progress) at the actual proof boundary.

A dispatched [`loopLength()`](array-iteration-views.md#first-loss-and-admission) on a Complete view has Number domain. A possible structural refusal prevents a guarantee of success. Such a refusal is an ordinary failure on reuse. For `c = ["H"].concat(badE, [P]) | complete`, `c.loopLength()` fails with E without waiting for P. Using the result in `[].concat(c.loopLength())` stores one failed numeric payload. The new Array admits Complete.

### Error identity and transport

Keep the [existing result shapes](integration.md#public-surface). In particular, consuming `f(g())` requires just the result of g. No output parameter, companion value or Chain holder is required to convey its type or permission. Ordinary [retention of managed values](integration.md#immediate-reception-and-continued-use) still applies.

**Diagnostic identity.** A pure transformation can produce a new immutable failed value T. Its diagnostic D is the original contextualized leaf E or a completed ordinary compound. Preserve D through a change of use. If several failures contribute, determine D by ordinary [combination](error-handling.md#compound-errors). A single retained leaf is the actual leaf, even when another would compare equal for reporting. Preserving D imposes no requirement to reuse the input Error object as T. Never mutate E or add an Error class.

- **Forward.** An unmodified stored value, including an existing failed use, passes intact through capture, lookup, expression extraction, copying and removal. A plain E remains ordinary. A selected `pop!` item retains its use. An unresolved selection that already owes the same D can deliver a failed value carrying the remaining choice. Its eventual type or permission cannot change D. If even the selected diagnostic representative is undecided, give the independent answers and wait for that selection to deliver it. [Agreement on a failed use](array-recovery.md#agreement-on-a-failed-use)
- **Transform.** `badE | number` and `badE | string` preserve E and establish different uses. A dispatched numeric search failing ordinarily with E has Number domain and no veto. A skipped `a.at(i)` can permit a veto without establishing any domain for the missing payload. Keep the new result's own facts. A fresh failure cannot borrow an input's permission.
- **Report.** `getErrors(T)` gives D. Combining, inspecting or exporting diagnostics sees the original leaves even for a single input or a repeated complete compound. Reusing a completed diagnostic starts from its retained leaves. It cannot recover the other inputs of the operation that produced it. A synthesized report, blocker or failed host action carries no operand’s type or permission. The result of `getErrors(badE | int)` used as a control is ordinary. The stored value remains skippable.

The [proposed representation](array-engine-architecture.md#typed-handoff) uses the existing `CompoundPoisonError` for a transformed failure. For a singleton, `T.errors[0] === E`. For an already combined D use its flat frozen children. Repeated pipes add no child level or diagnostic cause. The raw compound has the usual summary. Language diagnostics and decisions never depend on the extra object's identity, message or child count.

**Comparison across schedules.** In the [shared copy](#selecting-a-use) below, L = 2 known at issue lets `b[0]` forward E. Delivery before that same choice settles can use a singleton T whose use becomes ordinary. A raw intermediate's class, summary and wrapper identity can therefore vary with readiness. Compare the selected diagnostic and each required use fact at its deadline. Preserve the selected representative, attribution and any value already delivered. Independent collections still compare by attributed membership.

**Independent answers.** Keep each domain paired with its relevant failures, live [D5 origins](array-recovery.md#failure-origins-and-reporting), [D12 dependencies](#capacity-and-typed-progress) and disposition. Failure certainty, the exact diagnostic and permission to skip can become known in any order consistent with their prerequisites. A ready T can carry a shared pending decision. An immutable reference to that decision suffices. Refinement continues in the producing execution. A different execution can receive the diagnostic without importing that execution’s decision. The producer cannot replace T or revise an established answer. No wait for permission on a diagnostic, default, disjoint comparison or scalar contribution that is already decided. No wait for complete diagnostics on an established veto.

**Graph and expression delivery.** A graph failure is ordinary non-thenable Error data. `Promise.resolve(T)` fulfills with T. A ready expression failure uses the existing [`PoisonedValue`](../src/poisoned-value.js#L1-L10) containing T. Assimilating it rejects with T. A pending expression rejects directly with T. Consumption of either input restores the failed use, including on synchronous rejection. The expression container never enters graph storage. Fatal outcomes follow their existing boundary.

A trusted [iteration view filter](array-iteration-views.md#capture-and-composition) forwards the selected failed use. For `(badE | int) | prefix` preserve E, Number and veto permission. A successful non-Array instead fails the view check with an ordinary `InvalidArrayOperation`. View selection supplies no new permission.

### Native Promise handoff

The kernel returns the **exact native Promise R** observed by its [delivery cleanup](../src/operation-result.js#L45-L59). Make the producer’s proved facts available on R before exposing it. A receiving operation captures them at issuance, before normalization or suspension. A failure delivered by R must itself preserve any remaining decision, even after transient Promise evidence has cleared. Preserve [immediate reception](integration.md#pending-delivery), including `R.then(receive)`, an immediate `await R` and `Promise.resolve(R).then(receive)` when `Promise.resolve(R) === R`. Replacing R with a delegating thenable, a subclass or a derived Promise can put the receiving continuation after the producer releases its lease. Extending the lease by counting extra microtasks would depend on the caller’s adoption chain.

Use this JavaScript interleaving with a held start. `run` returns the published Array on success. The first consumer takes its own holder immediately. The second schedules a write on the source.

```js
const p = Promise.withResolvers()
const a = new Chain([1, 3], ctx)
const R = run(a, [], "fill", [1, p.promise], ctx, { mutationScopeDepth: 0, repair: false })
const captured = (async () => new Chain(await R, ctx))()
R.then(() => queueMicrotask(() => assignPath(a, [0], 2, ctx)))
p.resolve(0)
```

After the write, exporting the holder obtained from `captured` gives `[1,1]` and exporting a gives `[2,1]`. Replace the async consumer with `R.then(value => new Chain(value, ctx))`, then with the corresponding `Promise.resolve(R).then(...)`. Test each route separately. A second successful capture could itself protect the value and hide a broken route. As a fault, expose `{ then: (...args) => R.then(...args) }` to both consumers in place of R. Direct subscription can still pass while immediate `await` and `Promise.resolve` lose the snapshot. Verify last-use release and a single outward fatal obligation. Ready handoff still requires synchronous receipt.

### Selecting a use

On a clean `a = ["A"]` after `a.push!(badE | string)`, `isPoisoned(a)` stays false, `isPoisoned(a[1])` and `hasError(a)` are true, and `getErrors(a)` and native export report E. Shallow repair of a preserves that stored Error. Replacing the slot clears this use only. Combine distinct causes under [D9 and D10](error-handling.md#compound-errors). Determine ordinary versus skippable uses **before** diagnostic deduplication. Diagnostics do not grant permission to skip. Ordinary and skippable uses of the same E can coexist.

```js
b = [badE | number, badE]        // one original leaf E
b.copyWithin!(0, 1, L | number(0))
a = ["A"]                         // Scatter
r = a.splice!(b[0], 0, "X")
```

For L = 0 the first use stays skippable. The splice leaves A and records E as a rejection. For L = 2 the ordinary E is copied over it. The ordinary failed start omits X and adds [D26 evidence](array-scatter.md#one-range-per-unplaced-contribution-split-as-needed) on a. Both change the identity of a, owe E directly and give E once through `getErrors(a)` and `getErrors(b)`. Both give A at index 0. The first difference is structural. `a.slice()` is clean on the skip and carries E on ordinary recovery. Complete admits only the first. Repair gives `["A"]` versus `["A",E]`. Check a temporary and a retained capture of b. A combined report cannot decide these outcomes.

```js
b = [badE | number]
i = K | int(0)
v = badE | string
b.splice!(i, 0, v)
x = b[0]
r = ["text"].includes(x)
```

The default protects the insertion index i. The new slot stores v. On rejection of K, i is 0 and the splice inserts v at the front. Thus `hasError(i)` is false and `hasError(x)` is true. Both answers and the singleton diagnostic for x are available while K is held. The search must wait. Index 0 selects the String use and gives E. Index 1 selects the old Number use and gives false. Both possible values of x have **the same E and the same permission**. Keep the selection for r even after another reader closes or a fresh overwrite supersedes b. Collapse by diagnostic identity and permission alone is unsound.

### Answers before the exact type

Use the selected alternatives above to answer **the consumer’s question**. An undecided family or failure disposition alone cannot make the answer wait. Use the declared domains on each eligible branch for disjointness and expansion. Consult permission for a required control or for propagation of a relevant failure. Evaluate a comparison or classify a part over the same captured alternatives. Release an answer when they agree under D17, D18, D19 and D12. Preserve each alternative’s domain together with its failure disposition, structural role, status and producer obligations. Combining independent sets of these fields can invent outcomes. Use the existing evaluator and compressed spans. No product of independent selectors, per-Array type index or general type solver is required.

With x from the preceding splice and K held, both candidates are skippable scalar uses of E. Use `M = 0xffffffff` for the capacity case.

| Consumer | Answer while K is held | Why |
| --- | --- | --- |
| `[true].includes(x)` and `[x].includes(true)` | `false` | Neither Number nor String can match Boolean. |
| `["text"].includes(x)` | Wait | A String failure matters. A Number failure does not. |
| `[].concat(x).length` and `[x].flat(1).length` | 1 | Every choice contributes one present payload. The selected slot keeps the use of x. |
| Loop over `[].concat(x) \| complete` | Admit | Neither choice produces a missing-part marker. The slot still owes E. |
| `full.concat(x)` on M indexed positions | `ArrayCapacityExceeded` | Every choice adds one slot. At M − 1 the result fits. |

Let an early answer release K. Replace v with `["A"].with(badE | int,"X")` on a fresh run. The exact E and permission still agree. Selecting v now yields an [absent Array copy](#scalar-contributions) and D11 applies. The length is still 1. Complete admission and prefix interruption wait for marker versus payload. A status masking the payload or a branch that cannot establish a scalar still matters.

For `y = [42].includes(P | int)` and for `y = [42].includes(P)`, the result of the dispatched search has Boolean domain. `[].concat(y).length` is 1 now in both cases. On rejection with E both store E, skippable in the first case and ordinary in the second. No public Boolean thenable family is needed. Contrast `[].concat(P)` where P itself could supply an Array.

A live selector can refine the type later. To forward a common use while its source position is undecided, apply [D5 agreement](array-recovery.md#agreement-on-a-failed-use).

**Same type, pending permission.** Use `b[0]` from the [shared-E copy](#selecting-a-use) as the needle in `q = [7].indexOf(b[0])`. Either choice fails with E. The result q has Number domain even though L still decides its permission. Give `["text"].includes(q) === false` and `[].concat(q).length === 1` now. Either answer can release L. On a fresh Scatter `a = ["A"]`, `a.splice!(q,0,"X")` can still leave a rejection or an unplaced insertion. Replacing q by the selected `b[0]` itself loses the common domain because the ordinary E in that copy has no declared type.

## Consumption and publication

Use ordinary receiver, dispatch, authority, ordering and capture rules at their own boundaries. A failed earlier prefix, a preflight denial or an invalid call still takes precedence over its unused arguments. Each row uses fresh data. The table assumes no independent blocker.

| Role of `x = badE \| int` | Example on a fresh healthy `["A","B"]` | Outcome |
| --- | --- | --- |
| Stored payload | `a[0] = x`, `a.push!(x)`, `a.fill!(x)`, `a.splice!(1,0,x)`, `a.with(0,x)` | Make the prescribed write or copy. Store E wherever x is placed. The push returns 3. A stored failure alone never fails the call. |
| Required control of a mutation | `a.splice!(x,0,"X")`, `a.copyWithin!(0,1,x)`, `a.setAt!(x,"X")` | Skip the requested edit. Record E once as a rejection on a. Return skippable E directly. |
| Required control of a read or copy | `a.at(x)`, `a.slice(x)`, `a.with(x,"X")` | Return skippable E. No result Array is constructed on that branch. |
| Required path key | `a[x] = 9`, `delete a[x]` | Publish only a rejection on a. The D20 acknowledgment remains `undefined`. |
| Required exact extent | `a.resize!(x)` | A veto fails the method result and publishes only a rejection on a. Preserve every slot and gap. |
| Unused control | `a.splice!(2,x,"X")` with no trailing gap | Append X and return `[]` immediately, even if x never settles. |

A rejected key and an assigned value have different roles. Discard an unplaced payload as soon as its destination is excluded. Preserve independent evaluation effects. Use the [D30 rejection contract](array-scatter-assignment.md#rejected-writes) for skipped Array mutations in all views, including `resize!`, deletion, signed and counted operations. A reached ordinary failure of a delivered value still follows its own validation rule.

**A returned Error does not decide whether a mutation ran.** On `a = [badE | int]`, `x = a.pop!()` removes the slot, leaves a clean empty Array and forwards skippable E. In a later `b.splice!(x,0,"X")` on `["B"]`, x is a required control and the call records a rejection on b. Never infer a veto from the direct return value. Likewise, a required stored element failing ordinary sort preparation still follows D6. Only a required skippable comparator argument can veto before the sort runs. A comparator that actually throws has its ordinary failure.

For a required comparator try `comparators = [ascending, descending]` and `[2,1].sort!(comparators.at(K | int))`. A successful selection can supply a Function. A failed check can veto the sort. Compare `sort!(42 | int)` where the filter succeeds and the comparator fails validation ordinarily. On a comparison-free input apply D17 first.

### Mutating methods

Classify a use by **the dispatched contract and argument position**. Do this once in the existing method description. Every call applies receiver, authority and dispatch checks in their usual order. The table describes controlled logical Array mutations. Resolve the value supplied by the filter independently of its role. A valid literal default leaves no skippable failure at that input. An unused argument makes no demand. A required skippable control failure prevents the entire requested Array edit before the first effect that depends on it.

| Dispatched mutation | Required controls or inputs that can prevent the edit | Values stored as data |
| --- | --- | --- |
| Logical Array `push!`, `unshift!` | None | All supplied items |
| `splice!` | Start and delete count when relevant | All subsequent items actually inserted |
| `fill!`, `fillCount!` | Required bounds or start and count | The value at every written slot |
| `copyWithin!`, `copyWithinCount!` | Target, start and end or count as required | Selected source slots, including Errors and holes |
| `setAt!`, `deleteAt!` | Signed point when relevant | The replacement on a hit for `setAt!` |
| `growTo!`, `growBy!`, `trimTo!`, `trimBy!` | Target or amount when relevant | No payload argument |
| `sort!` | Required comparator argument | Existing elements undergo the ordinary preparation and comparison rules |
| `pop!`, `shift!`, `reverse!` | No explicit control | Existing data follows the selected operation, including its own failures |

These rows include [D31](array-method-additions.md#public-surface). Preserve omission, ignored extras, ordinary validation, D17 and authority. Declare storage positions for any future controlled method. Dispatch by the selected contract. A method named `push` on a service and a registered external Array's native `push` are [host calls](#host-methods). Both can require a clean argument where logical Array `push!` stores E.

On fresh `["A","B"]` with `p = "23"`, `a.setAt!(p | int(1),"X")` writes X at position 1. The same call on `["A"]` has an ordinary bounds miss. Using `p | int` as the point prevents the requested edit. Using it as the second argument of `setAt!(0,p | int)` writes the Error. A default is a real input, including when it selects a different record or triggers an external action.

### Scalar contributions

```js
x = K | number
a = [].concat(x)
b = [].concat([x])
c = [x].flat(1)
```

In every view each fresh result has one present payload slot, with the same use of x. Each has its own copy identity. Apply this rule whenever every reached alternative establishes a scalar payload, including across different families and through ordinary or mixed failures. A declared Number, String or Boolean cannot supply an Array to expand. Establish the slot without demanding the value, permission or exact Error. Use the same rule at each reached depth and before and after settlement.

- With K held, length is 1, presence is true, `includes("text")` is false and Complete admission succeeds. A loop can bind the pending item and release K. A compatible search, the value, whole Error queries and export can still depend on K. Repeat with a String and numeric needle. Compare an actual Array x, for which `[].concat(x)` spreads the child and `[].concat([x])` retains it.
- On rejection get E at 0, `hasError` true and export failure E. No marker, gap or rejection arises. Shallow repair preserves the slot. Replace or remove it to clear the use. The same reasoning makes depth irrelevant in `[x].flat(D)` when nothing else depends on depth.
- An unclassified failed part, a missing Array result or an independent status preventing classification still follows [D11 and D12](array-rewrite-plan-claude.md#52-nodes). Preserve existing markers in their own role. At depth zero retain the child. A real Array at a spread boundary still expands. A late producer failure after selection keeps its D12 dependency.
- Count actual scalar slots for overflow. At length M, `a.concat(K | number)` exceeds capacity in **every** view even with K held. The same holds for an established ordinary numeric result. At M − 1 the scalar fits. A failed unclassified part also contributes one indexed slot, with a structural loss role. A failed control that prevents an edit from existing produces no indexed candidate.

**Ordinary numeric failure as data.** Capture `n = [7].indexOf(K)`. Even with K held, `[].concat(n)`, `[].concat([n])` and `[n].flat(1)` have length 1, presence at 0 and no loss marker. Complete admits each. On ordinary failure E of K the compatible comparison gives an ordinary Number failure. Its slot owes E to a point lookup, whole queries and export. Shallow repair of the result preserves the slot. Overwrite it with 42 to obtain `[42]` without changing an earlier capture. On fresh nonempty owners compare `b.splice!(n,0,"X")` with `b.splice!(n | int,0,"X")`. Only the explicit filter grants permission here. As a control, `[7].slice(0,badE).length` is the healthy Number 1. The Error remains on the selected marker.

**Same E, different part.** Take x from `b[0]` in the [shared-E copy](#error-identity-and-transport). `[].concat(x)` has length 1 and owes E immediately. With L = 0 the slot is a typed payload and Complete admits. With L = 2 it is a D11 marker and Complete refuses. Prefix binds an indexed payload versus a synthetic terminal. Both count 1. In all cases `[].concat([x])` keeps one payload. This is why the expansion decision can outlive the exact diagnostic.

**Absent copy.** With `x = ["A"].with(badE | int,"X")` there is no Array to expand. Its successful signature alone supplies no part. In `[].concat(x)` and `[x].flat(1)` use D11 for this missing part. In `[].concat([x])` and `[x].flat(0)` keep one failed payload. The part is not a control of the outer call. Compare the [late failure of an already selected spread](array-rewrite-plan-claude.md#52-nodes), which fails the dependent result under D12.

### Decision order

1. Apply [D17](array-rewrite-plan-claude.md#order-of-evaluation) to ordinary legal outcomes **before** recovery. Compare positions, presence, occupied gaps, identity, required writes and other effects across both outputs. Hold established successful arguments fixed. For unresolved and failed controls consider their legal alternatives. Exclude only uses that cannot affect any required duty. A trailing gap can make a count relevant. An ignored argument still permits prescribed writes.
2. Decide whether **any required control use** has a skippable failure. A required [intrinsic conversion](#one-converted-argument) contributes one result use at this boundary. One such failure vetoes the entire requested operation. An ordinary failure in another required control cannot reinstate it. No partial insertion, deletion, transfer, permutation, resize, length write, gap movement, new structural poison, hypothetical overflow or removed batch. A pure call fails directly with no copy. Record a [logical Array rejection](#publication-and-repair) on a skipped mutation. Successful controls, including defaults, still undergo ordinary validation. With no veto apply the method's ordinary recovery.
3. Collect every required cause under D9 and D10. Exclude unused controls, unplaced items and diagnostic obligations of hypothetical layouts. Derive [skippability on reuse](#skippability-of-a-result) from the required failed uses before diagnostic deduplication. This answer never changes whether the current edit was vetoed. A receiver rejection supplies reporting evidence only. Preserve method-specific preparation boundaries and earlier blockers.
4. Keep these alternatives in **one issued operation**. Release each agreed answer separately. Commit the veto once it is certain even if the complete causes or direct disposition are pending. A held control that might be irrelevant cannot veto early. Suppress only effects belonging to the prevented operation. Keep independently required actions and producer obligations. Apply D12 to actual candidates and [§5.16](array-rewrite-plan-claude.md#516-early-answers-and-implementation-cost) to each observation.

```js
a = ["A", "B"]
r = a.splice!(badE | int, P, "X")
```

The start is always required. The requested edit is already excluded. Give A and B, length 2, a changed identity, `hasError(a)` true, `isPoisoned(a)` false, a clean `a.slice()` and loop count 3 now. Bind the terminal report at its credit even while its diagnostic is pending. Let the clean selection release P.

| P | Direct failure on reuse | New rejection on a |
| --- | --- | --- |
| 0 | Skippable E | E |
| `badF` | Ordinary compound E and F | E and F |
| `badF \| int` | Skippable compound E and F | E and F |
| `badE \| int` | Skippable E | E once |
| Ordinary `badE` | Ordinary E | E once |

Reverse settlements. If F arrives first while the start might still succeed, preserve both ordinary recovery and the veto. Bare `splice!(badE,badF,"X")` still takes ordinary recovery, with one Scatter deletion marker owing both and the unplaced insertion owing E. Conversely, in `splice!(P,badF | int,"X")`, P = 2 makes the count irrelevant on the clean source and appends X. P = 1 makes it required and vetoes the edit. Never reject on arrival alone.

Use r as a required start in a **new** `b.splice!(r,0,"Y")` on fresh Scatter `["B"]`. A skippable r leaves a rejection on b. A mixed r takes ordinary failed-start recovery. Both leave B at 0. In the first case `b.slice()` is clean and `repair(b)` preserves `["B"]`. In the second, the unplaced insertion contributes a gap range over the original cell. The full slice carries it and repair gives `["B",Error]`. Compare P = `badE | int` with P = `badE`. The first edits agree and both have the same exact diagnostic E. The second edit needs the permission carried by r. In all rows the first splice was prevented and a still contains A and B.

For a held control with an exact cause, take P from `b[0]` in the [shared-E copy](#error-identity-and-transport) above. Use a fresh Array for the second splice. The direct diagnostic, receiver rejection and terminal report for the first splice all owe just E now. Reading those diagnostics can release L. The second splice must still distinguish L = 0 from L = 2. The receiver of the first splice may already be repaired or replaced by then.

Change the data to `a = [badG,"B"]` and issue `r = a.splice!(badE | int,badF,badV | int)`. The direct result and the new rejection owe E and F. Neither consumes G or places V. The whole Array owes G, E and F. A fresh `a.slice()` owes G alone. Shallow repair of a leaves G in its slot. Overwrite that slot to clear G. A retained pre-repair capture still owes all three. With a valid start and count of zero the insertion instead stores V, which survives shallow repair.

### Skippability of a result

Ask two questions about different operations. **Any** required skippable control failure vetoes the current controlled Array edit. **All** failures propagated by the direct result must be skippable to give that result permission to veto a later edit. Mixed means ordinary on reuse. The current edit never resumes when another cause arrives.

For a result that propagates input failures, use the following rule after relevance and selection. For each required failed **use**, consume its own disposition. A nested propagation, including an [implicit argument conversion](#one-converted-argument), supplies one shared answer. Keep each use distinct even when several refer to one diagnostic. This is a logical distinction, with no ordering barrier between deduplication and permission. Neither computation waits for the other solely to finish first. A required ordinary failure or a fresh failure of the operation makes the result ordinary. A success supplies no failed use. A healthy result has no permission. A selected stored value such as `pop!()`'s item simply forwards its own use. Exclude discarded or irrelevant inputs, other outputs, old receiver reports and failures of operations that never ran. Apply [ordinary host failure](#host-methods) at a host boundary.

| Evidence about this result | Answer available to a later control |
| --- | --- |
| A required ordinary failure is certain, even with further causes pending | Ordinary now |
| Root failure is certain and every failure that can still contribute is skippable | Skippable now, including when no individual cause is ready |
| Root failure is certain but an ordinary contribution is still possible and avoidable | Failure now, disposition pending |
| A successful result is still possible | Keep the success branch. A type may already exclude ordinary failure but cannot establish a veto. |

The test concerns failure of **this result**. A deep Error, a possible failure of a control that might be irrelevant, or the absence of an ordinary child so far cannot decide it. Use the [existing progress rules](array-rewrite-plan-claude.md#516-early-answers-and-implementation-cost) over the live alternatives. Establish the answer as soon as they agree. Do not construct a product of possible settlements. Independently preserve required effects, publication failures and [D12](#capacity-and-typed-progress).

`skippable` is a fact of a failed use. It can be a ready Boolean or, while undecided, a shared pending answer such as a Promise of a Boolean. A proven answer is available synchronously. Resolve it once from the same inputs as the edit or expression. A required ordinary contributor can settle false without waiting for every sibling. Once failure is certain, excluding every ordinary contributor settles true without waiting for exact membership. Neither the number of leaves nor the contents of `error.errors` determine permission. A consumer that needs only failure certainty or exact causes must not wait for permission. A held dependency can remain open. A completed diagnostic does not close an unresolved use and settling a disposition does not cancel exact collection.

Consider fresh Scatter Arrays in the following program.

```js
a = ["A","B"]
r = a.splice!(badE | int, P | int, "X")
b = ["B"]
b.splice!(r, 0, "Y")
clean = b.slice()
```

- With P held, E proves failure and the second filter admits only successes or skippable failures. In the absence of any other failure path, **both edits are already vetoed**. Export of `clean` gives `["B"]` and can release P. If P supplies 1, r owes E. If P rejects with F, r owes E and F and remains skippable. The two receiver rejections still owe the full result of their own attempts. An exact query that can gain F waits. A capture of either rejection keeps that duty through repair.
- Replace `P | int` by P. The first veto remains certain. The second edit’s recovery now depends on P. Give B at 0 immediately. Export of the full slice waits for a possible ordinary failure. Compare P = 1 with ordinary F. In the latter case the slice fails export with E and F. A second use filtered explicitly as `r | int` gives fresh permission on the known failure. With `r | int(0)` the second edit instead inserts Y at 0 immediately. Neither changes r.
- Use an ordinary failed start `badE` and a held `P | int` as the count on this nonempty source. The required ordinary start makes the direct failure ordinary immediately. Whether the first edit takes ordinary recovery or a veto can still depend on P. Keep its receiver and any promised effects ordered. Reverse the inputs' settlement order and check the same final decisions.

A fresh no-default filter on a failed value marks **that use of the whole failure** skippable, even for mixed causes. The original uses remain unchanged. A default handles the whole failure. A diagnostic obtained by `getErrors`, a synthesized report, a blocker or an ordinary newly created failure supplies no skip permission. A filter may mark a new use of such an Error. Keep typed scalar classification separate from the successful domain of an operation that produced no copy.

For example, take a mixed failure r with leaves E and F. Store `[r, r | int, r | int(0)]`. A whole query collects E and F once each. As required controls the first use invokes ordinary recovery, the second vetoes the edit and the third supplies 0. The filtered use does not change the status of the first use, E or F. Reversing evaluation and selection must preserve these decisions.

In this rewrite, [principle 8](array-rewrite-plan-claude.md#51-principles) still delivers completed Errors. Earlier facts are available from the exact pending result. The [later streaming phase](streaming-compound-error-causes-plan.md#producing-and-inspecting-a-compound-error) can return the actual failure with an open child list. Neither phase uses diagnostic membership to infer disposition.

### One converted argument

Dispatch establishes the argument’s role. Decide a control’s veto from **the result of its required conversion**. For a logical Array used as a numeric bound, the [implicit join](../src/language-conversion.js#L54-L65) combines the failures it actually consumes. The converted argument is skippable on failure only if **all** contributing failures are skippable. A new conversion or validation failure is ordinary. The enclosing edit then tests **any** required failed control for a veto. Never flatten the children of one conversion into separate controls of the edit.

```js
a = ["B"]
r = a.splice!(badE | int, badF, "Y")

u = [badE | int, badF]
b = ["B"]
s = b.splice!(u, 0, "Y")
```

The first call has two failed controls. It records a rejection. `a.slice()` is clean and repair leaves `["B"]`. The second has one mixed failed start and a successful count. Ordinary Scatter recovery leaves B and an unplaced insertion. `b.slice()` carries E and F and repair gives `[Error,"B"]`. Both direct results are ordinary failures with E and F. Repeating with ordinary E in place of F leaves **one** diagnostic and the same difference in recovery.

On fresh owners compare `b.splice!(u,0,"Y")` with `b.splice!(u.join(","),0,"Y")`. The following propagated causes are already contextualized. A newly created failure still belongs to the operation that caused it.

| u | Required converted start | Outcome for b |
| --- | --- | --- |
| `[badE \| int]` | Skippable E | Veto |
| `[badE \| int, badF \| int]` | Skippable E and F | Veto |
| `[badE \| int, badF]` | Ordinary E and F | Ordinary recovery |
| `[badE \| int, badE]` | Ordinary E | Ordinary recovery |

With `u = [badE | int,P | int]`, E proves failure and every remaining possible failure is skippable on this input. Veto now. Let export of the clean slice release P while exact collection can still gain F. With bare P, B at 0 is ready but the full slice can still change. A successful 0 leaves only the skippable E and the splice is vetoed. Ordinary F or ordinary E makes the converted use ordinary. Reverse settlement and try a captured u after replacement. An early signal of failed conversion alone cannot decide this edit.

A healthy sibling can also fail **during conversion**. For bare P compare 0, `4n`, `{}` and `undefined` with `Symbol()` and `Object.create(null)`. The first group leaves E alone. The second adds a fresh ordinary `ScalarConversionFailed` during text conversion and the enclosing splice takes ordinary recovery. Check both an implicit bound and an explicit join. A proof of skippability must exclude ordinary input failures and fresh failures of every still-required conversion. A guaranteed healthy root alone is insufficient.

Use the existing conversion once per required argument position. Carry the result’s failure certainty, disposition and diagnostic independently through [pending numeric conversion](../src/language-conversion.js#L112-L158). The explicit join is a reference case. Never issue an extra public join, re-read the source or re-run a conversion. Preserve D17, the [separator boundary](array-method-specification.md#9-searches-and-scalar-producers), cycle cuts, default sort preparation and ordinary host preparation. Only a required comparator argument can veto a sort. The primitive `int`, `number` and `string` filters retain their own rules.

### Publication and repair

Use one [D30 rejection](array-scatter-assignment.md#rejected-writes) on the reached Array version. Forward its captured indexed data, holes, flags, child versions, structural evidence, view and older rejections. Add only the current required causes. This **is a D23 write**, even for another use of an already reported leaf. Advance the Array and affected ancestor identities once. A retained earlier capture keeps its old identity and state. Neither root nor slot access waits solely for the rejection’s diagnostic.

- Whole queries and native export see the failure. The Array remains accessible. A rejection alone cannot obstruct a search, join, indexed read, subsequent edit or Complete admission. It contributes to the single terminal item after the indexed cells, together with all surviving unplaced losses. On an interrupted prefix the terminal item includes it. A refusal still owes only structural causes. A fresh data selection excludes it. A retained child and a view change preserve it.
- A successful retry is a new operation. Even a full drain leaves the rejection on this receiver. Clear it by shallow repair, successful `resize!(0)` or replacement on that owner. A skipped `resize!` cannot reset earlier rejections or trim a gap. Acknowledging a rejection occupies no slot and never repeats the attempted operation. Apply ordinary structural repair separately. A report already captured still owes its causes.
- Publish the diagnostic reference when its presence is known. Repair can drop that use without awaiting its exact payload where no outstanding decision affects the repaired version. A live direct result, a retained report or an earlier snapshot still receives the complete Error. Closing one reader does not cancel shared settlement. Release unused operands and private COW work at last use.
- A rejected mutation cannot block the receiver or undo a committed sibling write. See [publication of a rejected edit](array-engine-architecture.md#bounded-assignment-and-deletion).

### Paths, repair and host actions

Resolve consumed prefixes, dispatch requirements and authority in their ordinary order. A failed earlier prefix, unavailable authority or failed repair preflight retains its normal rule. A skippable failure of the **next required computed key** stops selection there. On an assignment, deletion or mutating call through an accessible logical Array record the rejection on that reached Array where it owns the failed key, including an intermediate `rows[K | int].items.push!("X")`. Neither visit the suffix nor choose a hypothetical child. A delivered invalid key, a successful selection of a broken prefix and a failed filter on an unreached key are different cases. An observation never adds a rejection. A failed repair, including `repair(rows[badE | int])`, reports its own failure without changing the prefix or adding a rejection.

Keep existing ordinary path failure outside logical Array ownership. Record selection, assignment and iteration are outside this redesign. On a reached logical Array, a pending final index in `a[K] = v` or `delete a[K]` uses the [bounded edit](array-scatter-assignment.md#required-progress). Publish the edit over its captured bounds. The key alone cannot gate a following append. Retain ordinary ordering for an unresolved receiver, a genuinely blocking ancestor, deeper selection and explicit broader scopes.

A valid broader `!` around a controlled logical Array edit publishes the child rejection and affected identities without poisoning the broader scope for the skip. Ordinary broader failure and independent publication failure retain their [own rules](array-rewrite-plan-claude.md#explicit-scope-and-receiver-recovery). Never grant additional mutation authority. In [repair-and-call](data-limitations.md#repair-transitions), repair commits first. A skipped call publishes its own rejection over the repaired version. A capture made before repair still reports the original failure. A failed repair suppresses the call.

### Host methods

**Retain the existing [host invocation](run.md#language-integration) and [scope transitions](error-handling.md#scope-transitions) for every host method.** This includes managed records and classes, registered external services and external native Arrays. A filter changes the supplied value. Failure in required preparation prevents invocation and fails the selected mutation scope in the ordinary blocking way. It has the same effect whether E arrives directly, inside data consumed during export, or through an expected input. An observation fails only its result. Leave assignment of a stored Error and independent result admission after a successful mutation under their existing contracts.

```js
x = badE | int
service.save!(x)           // ignore the direct result
old = getErrors(service)
service.save!(7)
repair(service)
service.save!(7)
```

Assume a healthy selected service and otherwise successful calls. Only the final body runs. The failed preparation publishes E on the selected scope. `isPoisoned(service)` and `hasError(service)` are true until repair. The first retry propagates the blocker. Repair clears it without replay. The captured query still gives E. With `save!([x])` or `save!(badE)` the same rule applies. With `save!(badE | int(0))` the bodies receive 0, 7 and 7 in order and the query is clean. With a nonmutating `service.read(x)` on a fresh service, only the direct result fails.

- A call failing at this boundary supplies an **ordinary** failure on reuse. Keep the original leaves. A different use of x remains skippable. For `service.save!(x,P)` with both inputs required, the body is already excluded. Preserve E and a possible F from P, in either settlement order. A type proof can exclude work only under the ordinary preparation rules. Do not infer a host signature, skip required receiver inspection or promise earlier publication because x is typed. Preserve getters, argument work, authority, managed gates and external reservation order. A successful default can still lead to a genuine host failure.
- On managed `o.service!.save(x)` the service placement blocks. On `o!.service.save(x)` the existing broader authority selects o. Keep the pre-call managed baseline under its status and discard failed private work. A registered external mutation keeps its ordered metadata, host identity and any effects that already ran. Recovery never rolls those effects back. An earlier blocker propagates without creating another. A failed repair preserves its ordinary preflight rule.
- With two aliases of a managed service in `rows`, `rows[0]!.save(x)` blocks that placement. The sibling at 1 stays usable. Whole queries see E. There is no terminal Array rejection. `repair(rows)` leaves the child blocked. `repair(rows[0])` clears its own status. Compare `rows[x] = 9` on a fresh logical Array, which rejects on rows, and `rows.push!(x)`, which stores E. A failure while preparing a host argument containing an Array rejection fails the host call ordinarily.

D30 reporting belongs to logical Array versions. A host mutation failure retains the ordinary blocking, capture and repair rules. Native adoption never transfers an additional hidden rejection.

## Search by type

Apply one disjoint-type test to comparisons already needed by `includes`, `indexOf`, `lastIndexOf` and `lastOffsetOf`. It works in both directions, for typed needles and stored payloads. Compare the [eligible alternatives](#answers-before-the-exact-type) even before one family is known. Successful Numbers, Strings and Booleans are pairwise disjoint. Compatible types alone cannot establish equality. Use ordinary SameValueZero, strict equality and managed identity where applicable.

For `x = getValue() | number`, `["hello"].includes(x)` gives false immediately even for an **ExpectedNumber**. No possible successful Number matches. A failure of that filtered use is irrelevant to this comparison. The filter still produces a Number or an Error for every consumer. In `[42].includes(x)` a match remains possible, so a failed x gives E. In `[x].includes("hello")` the answer is again false immediately, while `hasError([x])` still needs the success or failure of x. This is comparison relevance. It never skips the search or treats an Error as an ordinary comparable value.

A mismatch proved from the established successful domains removes that comparison and the failures belonging solely to it from **this search**. Ordinary, mixed and skippable failures follow the same rule. Preserve the declared domain after failure so rejection before issuance, synchronous delivery, later failure and a fresh search agree. The stored Error remains. A compatible comparison can still propagate its required failures under [D18 and D19](array-recovery.md#searches). Apply the all rule to those failures and the search’s own signature to its result. Keep independent obstructions.

| Search on a clean receiver unless shown | Answer with K held | If K fails with E |
| --- | --- | --- |
| `["A","B"].includes(K \| number)` | `false` | `false` |
| `["A","B"].includes(K \| string)` | Wait for a possible hit | Skippable E |
| `a = ["A"]` then `a.push!(K \| string)` then `a.includes(42)` | Push returns 2 and search returns `false` | Still `false`. Slot 1 and `getErrors(a)` give E. |
| Same a, `a.includes("hello")` | Wait | E |
| Same a, `a.includes("A")` | `true` | `true` |
| `[K \| string, 7].indexOf(7)` | 1 | 1 |
| `[K \| string, "X"].indexOf("X")` | Wait | E. The reverse search and `includes("X")` already succeed. |
| `[K].includes(42)` with ordinary K | Wait | E under D18 |
| `n = [7].indexOf(K)` then `["text"].includes(n)` or `[n].indexOf("text")` | `false` or −1 respectively | Same answers. `[1].includes(n)` instead owes ordinary E. |
| `j = [K].join(",")` then `[42].includes(j)` | `false` | Still `false`. A compatible search can require j’s Error. |

In the push example, `hasError(a)` needs K even though `includes(42)` does not. On a fresh copy, `a.push!(K | string(""))` guarantees a healthy String and `hasError(a)` is `false` immediately. The value can still be pending.

For `[42].includes([badE | int,badF].join(","))` the mixed join failure is ordinary and the result is `false`. Filtering F as well changes the permission of the join result but leaves the mismatch unchanged. A compatible String comparison still owes E and F. No comparison can borrow the type of hidden data through a path or slot blocker. Retain unclassified failures, structural loss and selected Scatter gaps. Apply presence, hole handling, direction, independent hits and exact collection as usual. If a slot can select an untyped failure, exclude only the branches that prove a mismatch.

Use ready values, existing captured categories and contracts on pending or failed uses. Check disjointness before demanding the needle or waiting on a payload solely to compare them. A mixed Array can exclude every candidate. Synchronous completion may still take a full ordinary search. Allow no extra classification scan. Never inspect an arbitrary host object or add a subscription just to classify it.

### Capacity and typed progress

An unresolved [D12 dependency](array-rewrite-plan-claude.md#52-nodes) prevents an unconditional delivery guarantee. Possible overflow **alone** cannot delay an otherwise owed mismatch. Retain this distinction across scalar results and compiler temporaries, using the existing producer dependency without another class. Test fresh receivers in all three views.

```js
a = [].concat(P, ["footer"])
n = a.length
r = ["text"].includes(n)
```

- In every view `n` has Number domain on the available Array. Deliver false now and let r release P. Do not promise `GuaranteedNumber` while this producer can overflow.
- On ordinary failure of P the recovered layout has a marker and length 2. Complete refuses, prefix ends with its terminal and `[2].includes(n)` gives true. Before settlement that search needs P. An empty part would leave only the footer. A fresh untyped P used directly as the needle can still match `"text"`.
- Deliver M positions for P. An actual proof takes precedence over still-dependent answers, including a pending n. Already delivered false stands. A fresh length read after proof encounters the failed receiver before establishing a Number result. That comparison sees the ordinary capacity Error. With M − 1 positions the footer fits. Repeat with synchronous delivery. Keep the same producer across named and inline forms.

**Extraction and filters.** With `a` above, evaluate `s = a | string` while the Array root is accessible. [Expression extraction](integration.md#public-surface) rejects the Array with `InvalidExpressionValue` before conversion. The filter preserves that Error as skippable. A committed s stands after a later overflow. A proof available before extraction, including in the same transition, supplies `ArrayCapacityExceeded` instead. A fresh evaluation after proof preserves that cause. In either case `a | string("fallback")` gives `"fallback"` as soon as neither the Array nor its possible failure can pass the filter. Keep the producer live for independent readers. Do not synthesize a second `ScalarConversionFailed`.

## Required progress

These are small independent cases for [§5.16](array-rewrite-plan-claude.md#516-early-answers-and-implementation-cost). Use healthy ordinary Arrays below capacity with no pre-existing gaps unless specified. Observe the receiver separately from the method result.

- **Moving match.** On `["A","X","B"]`, issue `a.copyWithin!(0,1,K | number)`. An end at most 1 after normalization leaves X at 1. An end of 2 or 3 copies it to 0. A skip retains X at 1. `includes("X")` must give `true` now by the single-edit copy-survival proof. `indexOf("X")` can return 0 or 1 and waits. The direct result can still fail. Contrast an ordinary failed end, whose damage can obstruct a hit. No general search over joint comparison outcomes is required.
- **Moving insertion.** On `["A","B"]`, `a.splice!(K | int(0),0,"X")` gives length 3 and `includes("X") === true` now. Its index waits. On rejection insert at 0. With `K | int` the indexed length can be 2 and X absent. Both observations wait. A survives in every outcome. The direct result owes E on a skip even though every successful removal would return `[]`. **Loop count is already 3** in either case, three cells or two and a terminal rejection. Count alone cannot authorize a binding for X or for a rejection that may never exist. Both outcomes advance identity. Contrast an existing rejection or an insertion of two items, where the loop counts can differ.
- **Chain-produced result.** In the expected-start case above capture `n = a.length` while K is held. The only lengths are 2 and 3 and neither branch can fail this lookup. Return the native Promise with the `GuaranteedNumber` contract on its trusted use. `["text"].includes(n)` gives `false` now, even through a named temporary. This answer can release K. A fresh untyped host Promise can still supply `"text"` and must wait. In the defaulted case return the primitive 3 immediately.
- **Fixed insertion, variable deletion.** On the same input `a.splice!(1,K | int,"X")` has successors `["A","X","B"]`, `["A","X"]` or, on a skip, `["A","B"]` with a rejection. Release position 0 now. Hold position 1. With `int(0)` position 1 is X now. Compare ordinary failed-count recovery, which still inserts X. Do not partially execute a skipped call.
- **Irrelevance and identity.** On the clean input `a.splice!(2,K | int,"X")` inserts immediately. `a.splice!(K | int,0)` returns `[]` and advances identity immediately. On empty Scatter with an occupied gap, `splice!(K | int,0,"X")` can order X on either side, so failure skips the insertion and records a rejection. On clean `[]` it always inserts. A rejection alone is no structural gap.
- **Publication without editing.** On an accessible fixed Array `a[K | int] = 9` guarantees a new identity now. A hit, miss, invalid key and skipped assignment all publish, even at M. A `delete a[K | int]` on `["A"]` can miss without publishing, delete A or record a rejection. On clean holes alone D17 excludes that integer key. In `delete a[K | string]` the key could address `length`. Reject a failed key once even on `[]` and preserve the slots on veto. With `a.resize!(badE | int)` preserve all cells, gaps and prior rejections and add E. With `int(0)` reset to zero.
- **Copy existence.** `b = ["A"].with(K | int,"X")` gives length 1 on a hit or a D30 miss. A skip gives root E and no b. Hold `b.length`, `hasError(b.slice(0,0))` and any body requiring b until that distinction is made. Likewise `["A"].slice(0,K | int)[1]` gives `undefined` on every success but E on failure. With a [proved ordinary K](#pending-controls) or `K | int(0)` give the `with` length and the outside `slice` read now. An unclassified K keeps both copies conditional. The indexed length of the slice can still depend on a successful end. Do not hold the source or a mutator's accessible receiver for its direct failure.
- **Capacity.** On M slots `splice!(K | int,0,"X")` can skip. Wait to prove overflow. A skip preserves M slots with a rejection, and on a clean input the full loop then has M + 1 items. A valid start or `int(0)` selects an oversized insertion. Compare the [established scalar](#scalar-contributions) that always occupies a slot.

## Verification by phase

### Phase 0 and L0

Keep the incumbent and future answers separate. Record filter, omitted or explicit fallback, successful domain, ordinary and skippable uses with a shared leaf, payload versus control, exact transfer, retained versions and both direct and published observations. Harvest ordinary controls, the native [immediate handoff](#native-promise-handoff) interleaving and the implicit versus explicit join traces before replacing the current API. Record both the returned value and the version actually captured. An untyped host Promise cannot stand in for a typed input. Preserve the first-preparer and duplicate-origin control for [D5](array-recovery.md#failure-origins-and-reporting). Record the original input occurrences before combining their diagnostics.

Before encoding expectations align the affected contracts in [Prompt 1](array-rewrite-plan-claude.md#prompt-1-l0-executable-contract). Hand-label a small domain of successes, ordinary failures and skippable uses. Apply native sparse edits on healthy inputs. For a veto leave the data alone and record an independent rejected attempt on the reached logical Array. Derive terminal membership, identity and later corrections from the resulting version. Keep tags on occurrences separately from diagnostic leaves. Check omitted and valid literal defaults and rejection of invalid or dynamic defaults by the compiler. Distinguish 23, "23", 2.75, a record, an Array, a rejected input and a later validation failure. Cover all four accepted String input families, rejected objects, literal defaults and zero coercion calls. Check assignment as well as controls. Include the mixed splice table, a later operation using its result, opposite settlements, equal leaves, overlapping status, full capacity and a retained earlier version. Test a failed point selector and the [gap-only control](array-scatter.md#splice-on-zero-indexed-cells) with and without a veto.

Check ready, synchronous, held, reversed, rejected and never-settling deliveries. Give each observation its own deadline. Have an answer owed now release its producer and contrast a genuinely dependent one. Reject injected faults that lose a tag at settlement, key permission by E, let an ordinary failure cancel a veto, introduce a partial insertion or length write, drop a rejection, block a controlled Array on its rejection, allow a failed host mutation to leave the selected scope usable, advance a true no-op, suppress an irrelevant splice, publish a missing copy, lose scalar classification, admit a fallible default as guaranteed, wait for permission on a disjoint typed use, narrow a compatible search, change an ordinary typed scalar to a D11 marker, promise a total operator when `NaNResult` is possible or treat possible capacity as ordinary failure. Each must change a named observation.

Run [one Error, three uses](#one-error-three-uses) in each view, including a rejection carrying E. Read the slots in opposite orders and repeat from a capture after overwriting the original. Check the exact original leaf E through collection, each stored use, each receiver’s cells and the post-repair state. The first two assignments both acknowledge with `undefined` and both receivers initially report E once. Neither observation alone detects a lost flag.

For [each mutating method boundary](#mutating-methods) record the argument role and owner. Model an Array rejection and an ordinary [host blocker](#host-methods) separately. Ignore the direct result, attempt a valid call, repair and try again. Include a retained query. A host body running between failure and repair and an intrinsic append blocked by a rejection are opposite failures. Preserve the current host baselines.

For the [two splices](#skippability-of-a-result), label the required failed **uses** before deduplicating. Independently tabulate success, ordinary failure and skippable failure of the second argument. Compare the first edit, direct use, new edit and both corrections. Check mixed versus all skippable with distinct causes and with E repeated. Require early true, early false, pending and exact-before-permission cases. Inject permission derived from any leaf, the first delivered cause, the set of unique leaves or the presence of an Array rejection. Force a wait for all causes and a wait for permission before exact collection. Each fault must fail a specific observation.

For [one converted argument](#one-converted-argument), label the actual uses inside the conversion first. Compare the two-control call and the nested call after slicing and repair. Force an incorrect veto from the first failed child. For [D5](array-recovery.md#agreement-on-a-failed-use) evaluate each live branch independently, track the payload use separately from the source index and check a later splice. Inject healthy-only agreement and agreement by E alone. For [narrower questions](#answers-before-the-exact-type) label the scalar or missing contribution and comparison for each selected branch. Block on exact type, or assume that every skippable E is scalar. The controls must detect both faults. Include a healthy but unconvertible sibling. Enumerate the [repeated failed searches](array-recovery.md#searching-a-repeated-failed-use) with and without a fixed occurrence. Change report deduplication while keeping original failures fixed. Require identical forwarding, veto, correction and retained-version outcomes.

### Phase 2 interfaces

Check the [proposed typed handoff](array-engine-architecture.md#typed-handoff) against [immediate native reception](#native-promise-handoff). Verify the separate times for root validity, type, permission, Error certainty, exact delivery and last use. With only the ordinary result, exercise a pending failure with permission already known, a delivered failure with permission still pending, and a result that crosses both stages. Receive before and after transient evidence clears. Compare inline arguments, compiler temporaries and retained versions. In [the join of q and a filtered P](array-engine-architecture.md#typed-handoff), let the known diagnostic release L and the known disposition release P on separate runs. Verify a receiver of the pending result and a receiver of the delivered Error. Test two different transformations of the same pending input. Compare an unclassified Promise with a producer that excludes a veto. Include direct and derived delivery of T, rejection with T, `[T]` and `[T,E]`. Pair the conditional outside read with the ordinary answer that releases P. Prove that a comparison mismatch and a scalar slot can progress without requesting permission. Check synchronous delivery and one outward failure boundary. On a rejected mutation, verify unchanged indexed geometry and occurrences, the absence of a new gap, whole-Array failure evidence, terminal credit and the D23 write even at zero cells. Repeat on ready, fresh and incremental paths.

Trace the two shared-E programs, [agreement across live alternatives](array-recovery.md#agreement-on-a-failed-use), the converted and separate mixed controls, a pure copy and capacity-dependent length through the adapter, collapse, a retained capture and a second consumer. Verify that the [Record re-entry fixture](#record-re-entry-in-group-6) needs only its ordinary fields at first preparation and again after retirement. For each transformed failure, compare storage with diagnostic collection as a subsequent control. Check lone, repeated and multi-leaf inputs, a complete compound reused by collection and repeated filters. Freeze the operands and verify that a new result changes neither the input nor a concurrent use of it. Preserve a flat child list and release spent selections. Check fully attributed, mixed and missing sources, including a reduction to one leaf and a local decision still pending. Compare repeated filters on an attributed multi-leaf diagnostic against the leaf visits during its construction. Derive comparison exclusion and scalar contribution over correlated alternatives without awaiting their exact family or disposition. Show which [failure contributions and diagnostic identities](array-recovery.md#failure-origins-and-reporting) remain live across singleton reduction and collapse. Check opposite join orders and the release of spent inputs. Price the shared and independently combined cases in the existing D5 experiment. A small set of possible types is an optional projection. It cannot substitute for the selected use. Count ordinary candidate visits, deferred comparisons, subscriptions, wakeups and retained references at N and 2N. Compare all Strings, one possible Number at the end, a repeated run and ordinary untyped inputs. Exclusion eliminates the wait. Repeat N vetoes with one shared E and with distinct causes, repair between batches and retain one old report. Use shared D10 references. Charge issued effects and distinct live causes separately. No allocation on ready successes solely for typing, per-cell growth for a repeated fact, copying an accumulated list per command or keeping spent data edits for diagnostics.

Keep [host methods](#host-methods) on existing preparation, publication and repair. Trace the selected Array key versus the selected child method, explicit authority and a registered external call. Preserve D30's [held-key progress](array-scatter-assignment.md#required-progress) at the kernel routing boundary. Measure N and 2N combined failures with shared and distinct leaves, two readers and an unrelated held cause. Count use decisions separately from leaf visits. A settled fact must release inputs needed only by that fact without dropping the other reader or retaining the history of a repaired receiver.

### Gate A

Use these small variants inside the [existing groups](array-rewrite-plan-claude.md#gate-a-checklist). Exercise the proposed boundary with real Chain calls and trusted test producers. Do not require a new Cascada parser for the kernel spike.

- **Group 2.** Run the moving insertion with proved ordinary, expected and guaranteed starts in all views, plus the irrelevant count. Repeat with [an unclassified start](#pending-controls). Compare timing, removed result, identity, terminal credit and receiver diagnostics. A proved hit releases the guaranteed start. Add the mixed splice with a held second argument and the conditional `slice` outside read. Check the clean projection can release P. In the [two splices](#skippability-of-a-result) make the second clean export release P when filtered. Verify that an ordinary P can change that export. Repeat with [one converted start](#one-converted-argument) containing both failures. Require ordinary recovery for mixed children, including a repeated E. Compare an ordinary start with a held expected count. Pair a healthy numeric sibling with a Symbol in the converted start. Exercise the [held final deletion](array-scatter-assignment.md#required-progress) beside assignment.
- **Group 5.** On a nested Array retain an earlier capture, issue an expected splice, capture again and write an independent sibling before rejection. On skip check the exact leaf E on both the direct result and the receiver rejection, intact slots, changed Array and affected ancestor identities at the second capture, no enclosing blocker and the later sibling write on the current owner. Compare success, narrow and broad authority. Repair the current receiver while an earlier report is live. Release one reader independently. Contrast a true no-write.
- **Group 6.** Run the [managed-result handoff](#native-promise-handoff) through the real result boundary with no extra argument or holder for typing. Reuse the incumbent `fill!` body if needed. Pass typed values through storage, lookup and a compiler-style temporary. Use the [equal-permission selection](#error-identity-and-transport), both comparison directions, a compatible case and a fresh search after settlement. Feed the selected failure back as a control. Check the Chain-produced length, early fallback from a proved root failure, unclassified host Promise forwarding T or `[T]`, ordinary transformation and ready primitive controls. Use the existing held `concat` route for a typed scalar and an unclassified part. With Number versus String selected by K, let a Boolean mismatch or length 1 release K. Verify the String comparison still needs K and the absent-copy control can change admission at the same length. Check evidence and fatal ownership through release. Feed back a failure with diagnostic E and pending permission through the [shared-E copy](#selecting-a-use). Let exact collection release L. In separate runs let a mismatch and the known scalar slot of q release L before permission. Test a mixed join as an ordinary String result. Pass an attributed singleton and the combined result from the [D5 origin control](array-recovery.md#failure-origins-and-reporting) through the same receiving path before comparing their uses. Add the [discarded-result service example](#host-methods) on a managed receiver and an authorized external one. Require no invocation through the blocker, an independent sibling, an old query surviving repair and exactly one successful retry after repair. Use a trusted guaranteed 0 as the positive control.
- **Group 7.** Add the [typed length comparison and extraction](#capacity-and-typed-progress) to the footer and late proof case. Let the disjoint search release P in all views. Require a compatible wait, then a hit at length 2 on ordinary failure, with a prefix interruption and a Complete refusal. Check committed and fresh filter evaluations with and without a default. Use trusted producers at the extraction boundary. Check the [one-slot proof](#answers-before-the-exact-type) for ordinary and skippable scalars at M and M − 1.

A missing decision, lost use or eager publication that the interface cannot represent requires revisiting Phase 2 under the existing stop rule. L1/L2 agreement cannot prove that the public boundary preserved the facts.

#### Record re-entry in group 6

Use one ordinary Record with three uses of the same E. Store `badE | int`, untyped `badE` and the direct result `r = a.splice!(badE | int,b[0],"X")` on `a = ["A","B"]`. Take `b[0]` from the [shared-E copy](#selecting-a-use) while L is held. Use `assignPath` and `lookupPath` with the ordinary values. Read the fields through the public API in opposite orders on separate runs. All three graph results are available now and give E through collection. `["text"].includes(x)` gives false for the Number use and E for the untyped use.

Reuse each field as the start of `splice!(x,0,"Y")` on a fresh Scatter `["B"]`. The typed failure gives a clean full slice and repair preserves `["B"]`. The ordinary failure leaves E on the slice and repair gives `["B",E]`. With r the choice still needs L. Let exact collection of the Record release L. For L = 0 require a rejection and a clean slice. For L = 2 require an unplaced E on the slice. Compare both repairs.

For the retirement run have a trusted test producer supply a fresh Record `{typed, ordinary, r}` through [common reception](integration.md#managed-value-reception-and-delivery). Use the actual failed values as its fields, with no accompanying references. Keep the producer’s original input unchanged. Remove its last holder with a root replacement and verify actual retirement. While L is held, have the producer supply the same input identity again in the same execution. Repeat the reads and reuse checks without reinspecting the input or registering another subscription. Follow the [retired input fixture](../test/fixtures/boundary-histories.js#L206-L250) for lifetime checks.

As a control, import a plain host Record containing three bare copies of E. No field acquires type or permission from E. Writing trusted fields later can isolate a new owner by copy-on-write. Reimporting the original host identity cannot test retirement of that copy. Never save an unprotected managed lookup result across intervening operations or inject private metadata to arrange re-entry.

### After Gate A

Run the full matrix through L1, L2, collapse, ready execution and integration. Include [agreed uses](array-recovery.md#agreement-on-a-failed-use) in both directions, mixed nested conversions, Boolean scalar delivery without a new class, direct reception and immediate `await` on separate owners, shared-E copy survival, masking, repair-and-call, failed intermediate keys, multiple rejections sharing terminal evidence, earlier captures, mixed controls, each signature role, managed class, external Array, nested export, partial authority, entry, repair with pending diagnostics, String primitive conversion, literal validation at compilation, `with`, `flat`, typed scalar overflow, authority, native preparation, loop binding, caller feedback and last-use release. At integration align the documented package API, in-tree callers and tests and supply the compiler handoff cases. Keep later work separate from the kernel checks.

### Compiler integration

Lower the trusted `int`, `number` and `string` bindings before generic filter invocation can propagate an input failure past the filter. Either bind the intrinsic statically or verify the selected binding through the compiler’s own environment contract. A custom filter with the same spelling cannot acquire a guarantee by name. Keep generic filters on their ordinary call path. Consume the input once, including a ready expression failure, synchronous rejection or later rejection. Preserve independently issued effects and fatal delivery. Capture pending facts before normalization. Publish the operator’s own facts on its ordinary result.

Preserve an earlier extraction or expression failure, including an already produced `NaNResult`, or use the checked default. If a primitive `NaN` actually reaches `number`, the filter preserves it. Do not reclassify an accepted Number on the way out of a guaranteed filter. Arithmetic that subsequently produces `NaN` has its own ordinary failure. Check the [operator table](#who-preserves-each-fact) in CascadaScript and in concurrent templates with real compiled expressions, ready and held inputs. A numeric default on each operand does not let `hasError` answer false or `includes("X")` assume insertion through a sum of opposite infinities. Compare the same splice with two safe-integer operands and with a default on the whole sum. Include a failed input reaching the filter and an environment override returning a String. A kernel test producer cannot prove compiler lowering.

At Cascada integration update the script conversion guidance and the CascadaTemplate differences guide (`docs/cascada/template.md` in Cascada and its published source). Only non-concurrent templates target Nunjucks compatibility. Document intentional differences there, including `"23" | int(1)` giving 1, rejection of radix and dynamic defaults, primitive-only `string`, and rejection or fallback on Arrays and objects. Cover script `+`, template `+` and explicit `~`. If the previous parsing or stringification filters remain useful, expose them under distinct names with their own documentation. The rewrite requires no aliases. Never give legacy conversions the new contracts by spelling.

## Deferred work

The Number and String filters, literal defaults and result contracts are in scope. Future String methods are separate. Chain can establish an Array root without requiring public Array wrappers in the pilot. Reserve the Array family and the proposed `K | array` and `K | array([])` forms. Settle their conversion, fallback identity and expansion semantics before enabling them. Keep the full Cascada operator table and any additional integer or range refinements for their own work. [Streaming Error delivery](streaming-compound-error-causes-plan.md) follows this rewrite. Preserve independent use facts in the rewrite regardless of when diagnostics can be delivered.
