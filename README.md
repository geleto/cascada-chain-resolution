# Cascada chain resolution

## Introduction

This project provides the execution engine for the next generation of Cascada.
It enables fine-grained concurrency and transparent array streaming.

### Concurrent execution, sequential semantics

Operations can run concurrently and finish out of order. The engine guarantees
the same observable results and effects as if all values had been available
from the start and every operation had run sequentially in script order.

### Work with incomplete data

Values can contain Promises at any depth. Scripts can issue new operations
without waiting for earlier Promises to settle. For example,
`items.includes(42)` can return `true` as soon as one element matches, even if
every other element is still pending.

### Unified variables and data channels

The engine makes it possible to unify `var` and `data` in Cascada, eliminating
the need for separate data channels and explicit `snapshot()` calls.

It tracks dependencies down to individual properties and array elements, even
in deeply nested data structures. This lets scripts read and modify different
parts of the same object concurrently.

Two operations can run concurrently and see the same data structure as it
existed at different points in the script. The engine automatically preserves
each version for as long as it's needed, even if later operations have already
transformed the data.

### Every array is a stream

The engine lets an ordinary `for` loop process array elements as they become
available, without extra keywords or streaming APIs. With **scatter execution**,
elements can arrive and be processed in any order while the final output
retains its intended order.

This model can extend to all JavaScript array methods. Even during structural
operations such as `splice`, `slice`, `concat` and `reverse`, the engine can
process elements before it knows their final positions or the length of the
resulting array.

For example, suppose a script inserts `"C"` into `["A", "B"]` while the
insertion index is still being calculated. With scatter execution, the next
loop can start processing `"A"` and `"B"` before it knows their final positions.

### Explicit mutation

Ordinary method calls leave their receiver unchanged. In Cascada,
`items.reverse()` returns a reversed copy, while `items.reverse!()` reverses
`items` itself. The engine isolates the change from other owners and preserves
previously captured versions.

The engine lets Cascada apply **explicit sequencing** (`!`) to local variables
and their properties. It also supports **passing arguments by reference**, so
functions can modify caller-owned variables and work with shared state.

### Fine-grained error handling

A failure in one property or array element leaves unrelated work free to
continue. Errors propagate through dependent operations and retain their
original cause and source, so Cascada can report which operation failed even
when the error surfaces elsewhere. Scripts can inspect errors, repair the
affected location or replace a failed value.

### Using the runtime kernel

A `Chain` holds a logical root value. Path operations read and update its graph,
Promise versions preserve the exact property versions captured by pending work,
and copy-on-write keeps mutations isolated between owners. Imported managed data is
never modified; explicit external mutation changes only its authorized owner.
A rejected data Promise poisons the affected value without stopping unrelated
work. Ordinary native Errors remain healthy data; recoverable failures use
`PoisonError` and record their causal source operation and kind.

The package is native ESM and needs no build step. Its implementation uses
standard JavaScript APIs and relative imports, so it can load directly in
browsers with native `Error.isError`. Node.js use requires version 24 or newer.

See [`docs/data-limitations.md`](docs/data-limitations.md) before passing application data or host APIs to Cascada. It consolidates the supported graph shape, managed-method restrictions, Array limitations, and external-state ownership rules.

```js
import * as cascada from "cascada-chain-resolution"

const execution = new cascada.Execution()
const operationContext = Object.freeze({ execution, errorContext: "example" })
const input = cascada.import(
    { profile: Promise.resolve({ name: "Ada" }) },
    operationContext,
)
const chain = new cascada.Chain(input, operationContext)

cascada.assignPath(chain, ["profile", "active"], true, operationContext)

console.log(await cascada.export(chain, [], operationContext))
// { profile: { name: "Ada", active: true } }
```

## API reference

Managed paths track their current value and their own poison flag separately.
Registered external paths also track poison at the affected scope and order
overlapping operations hierarchically.

```js
import {
    Chain,
    CHAIN_MODE,
    CompoundPoisonError,
    ContextChain,
    ERROR_KIND,
    Execution,
    FatalError,
    PoisonError,
    assignPath,
    deletePath,
    enter,
    externalState,
    export as exportValue,
    getErrors,
    hasError,
    import as importValue,
    isFatalError,
    isPoisonError,
    lookupPath,
    lookupPathForExpression,
    managedState,
    managedStateClass,
    repairPath,
    run,
} from "cascada-chain-resolution"
```

### Common behavior

A path is an array of property keys. An empty path (`[]`) selects the Chain
root. Records expose own enumerable string-keyed data properties; Arrays expose
canonical indexes and `length`. Missing final properties are valid, while a
missing or non-traversable intermediate property produces a language `Error`.

Operations do all available work synchronously. An observation or method call
returns a Promise only when its result depends on pending data. Operations
issued after it do not need to await that Promise: continuations are registered
in issue order and observe all earlier effects.

Managed records, Arrays, and class instances are traversable. Non-String
primitives and Functions are terminal values; poison propagates when consumed.
Strings expose character indexes and intrinsic length. Healthy native Errors
follow observation-only external access. External identities use native path
and invocation boundaries rather than managed graph traversal. Records and
Arrays default to managed; class instances default to external.

### `new Execution(reporter?)`

Creates runtime state shared by related Chains. Every operation context in one
execution carries this exact identity. The optional reporter is captured when
the execution is created and is called once with that execution's first fatal
`FatalError`; reporting is notification and cannot replace the failure.
`execution.fatalError` is a read-only query that is `null` until then.

Fatal failure rejects every operation result that is still pending.
Already completed results stay completed, and ready results remain synchronous.
Internal work simply stops when a common continuation next observes the failed
execution; source Promises are not cancelled and private gates are not settled
for shutdown.

### Operation context

Every Chain constructor and graph operation receives
`{ execution, errorContext }`. `execution` must match the Chain. `errorContext`
identifies the source operation and may differ for every call.

### Errors

`PoisonError` and `FatalError` directly extend native `Error`; `CompoundPoisonError` extends `PoisonError`. Use `isPoisonError` and `isFatalError` to recognize kernel outcomes. Trusted runtime code uses the factories from `cascada-chain-resolution`; direct construction is outside the supported API. Complete wrappers and compound child arrays are frozen.

A causal poison retains its exact native `.cause` when present, opaque `.errorContext`, and stable `.kind`. Later propagation preserves them. Compounds and `getErrors` flatten and deduplicate by cause, source-context identity, and kind, with unspecified order. Aggregate diagnostics follow the [common-source compound contract](docs/error-handling.md#compound-errors); exact causes follow the [diagnostic payload contract](docs/data-limitations.md#errors).

A graph **Error**, or **poison**, is an ordinary non-thenable native Error. Ready Error results can be inspected directly, and pending normalized graph operations fulfill with the same logical Error after required processing. A native Error supplied as data remains healthy and exact; throwing or rejecting with it creates poison at that causal boundary. Error classification precedes thenability recognition. FatalError stays non-thenable and is never graph data.

The graph result contract is `T | PoisonError | Promise<T | PoisonError>`. Error queries succeed with ordinary data and report a query failure separately. [Phase 9D-B](docs/first-principles-conformance-plan.md#phase-9d-b-separate-graph-errors-from-expression-failure-values) implements `lookupPathForExpression` and a separate `PoisonedValue` expression container: ready expression failure returns the container, and pending expression failure rejects directly with the ordinary Error.

Compiler mutation access trees drive atomic external identity registration and hierarchical ordering of overlapping native scopes. Observations copy mutable property results. A managed mutation that fails its whole scope discards its private writes and flags that scope. An Array operation in Stream or Scatter can publish independent writes in other regions. An external mutation may perform native effects before it fails and flags its scope. Those effects are visible after repair. See [mutation and observation](docs/mutation-and-observation.md) and [external ordering](docs/external-context-ordering.md).

### Higher-runtime integration

The source implements Phase 9D-B and the [public higher-runtime API](docs/integration.md). Cascada uses the documented root API for Chain operations, guarded composition, Error factories, and expression extraction. Graph values stay in operation Chains. Only synchronous expression failure uses the separate container; pending failure uses ordinary Promise rejection.

### `new Chain(initialValue, operationContext, mode = CHAIN_MODE.Scatter)`

The optional mode controls Array access through this Chain. A Stream cursor delivers occurrences in increasing index order. A Scatter cursor (the default) can scatter a guaranteed occurrence before its index settles. Copies and loop effects still follow logical order. Complete checks the captured Array for whole-Array failure before handing out an item. [Public mode constants](docs/integration.md#array-modes)

Creates a mutation-capable Chain rooted at an existing Cascada value. It prepares
fresh available structure and records parent placements without importing it;
pending branches continue preparation on delivery. Pass host-provided roots through
`import` first. Read-only and automatically closed Chains exist only inside
`enter`.

### `new ContextChain(initialValue, operationContext, mutationAccessTree = undefined, mode = CHAIN_MODE.Scatter)`

Imports a raw host context and filters a
compiler-provided tree of static mutation access prefixes into its external
mutation index. Every compiler node is a property map; endpoints use `{}`:

```js
new ContextChain(context, operationContext, { apis: { db: {}, cache: {} } })
```

Calls contribute receiver paths and property mutations contribute containing
paths, independently of their `!` poison scopes. Import follows only named
properties, records requested nested external scopes as well as their external
parents, and prunes routes that yield no scope. Every Promise or thenable stops discovery, including synchronous
delivery; ordinary import still consumes those values normally.

Omitting the tree means no requests. `{}` requests the context root itself and
does not search a managed subtree. The compiler retains ownership of its input;
the runtime builds a separate context-local tree without changing it. See
[compiler construction rules](docs/integration.md#compiler-construction-of-the-mutation-access-tree)
for path selection, static prefixes, merging, and root cases.

### `import(value, operationContext)`

Admits externally owned data and returns its logical root.

For an available root, including a custom thenable consumed synchronously, the
admitted logical root is returned synchronously after its reachable graph is classified.
An actually pending Promise root returns a Promise for the admitted result.
Nested possible Promises are consumed as reached; only returned pending chains
remain registered after the synchronous import segment.
Imported identities are protected by copy-on-write, so Cascada mutations never
modify their host representation. Application code must not mutate the imported
graph after admission.

A native Error supplied at the root or in a property remains healthy, exact
data. Rejected inputs become contextual poison; existing poison preserves its
source, with missing attribution supplied by the receiving operation.

### `assignPath(chain, path, value, operationContext, mutationScopeDepth = path.length)`

Assigns `value` to the selected property, creating a missing final property when
needed. An empty path replaces the root. Assignment uses copy-on-write whenever
the current logical value must be preserved for another owner.
`mutationScopeDepth` gives the depth of the compiler-selected `!` scope; by
default, only the target is selected in managed storage. Native property writes
use the deepest registered scope covering the containing receiver, capped by
the selected `!` prefix. The old final value does not select a narrower scope.

Successful issuance returns `undefined`, including when traversal must resume
after a Promise. A failure found synchronously is published at the failed
mutation location and returned as an `Error`; a failure found later is published
to the graph.

### `deletePath(chain, path, operationContext, mutationScopeDepth = path.length)`

Deletes the selected property. A missing final property is a no-op, deleting an
Array index preserves its length. An empty path on an entered Chain deletes
its selected placement; on an ordinary Chain it replaces the root with `null`. `mutationScopeDepth` has the same meaning as for `assignPath`.

Its return behavior matches `assignPath`: success and suspended issuance return
`undefined`, while a synchronous failed mutation publishes and returns its
`Error`.

### `lookupPath(chain, path, operationContext)`

Returns the value captured at `path`, directly unless traversal remains pending.
The result is an immediate handoff: receive it in a Chain or assignment for
continued managed use, or export it for host retention. A brief delivery lease
protects this transfer; lookup alone does not create a permanent owner.

```js
const retained = new Chain(lookupPath(source, ["child"], operationContext), operationContext);
const detached = exportValue(retained, [], operationContext);
```

See the [integration contract](docs/integration.md) for receiving and exporting
ready and pending results.

### `lookupPathForExpression(chain, path, operationContext)`

Selects through the same path semantics as lookupPath, accepting only strings,
numbers, booleans, and BigInts. Null, undefined, Symbols, and non-primitives
produce InvalidExpressionValue without coercion, descendant traversal, or
source mutation. A missing final property also fails this validation.

Success returns the selected value directly or a Promise fulfilling with it.
A synchronous failure returns a PoisonedValue containing the ordinary Error;
a pending failure rejects directly with that Error. Existing failures retain
their exact source and cause. Expression evaluation belongs to Cascada.

### `enter(chain, path, operationContext, entryMutable, onEntered)`

Reserve access to a branch and pass a temporary Chain to the callback. Entry supports Cascada reference arguments and delayed control flow, including mixed managed/external branches. It grants no mutation authority: contained operations still obey their bang scope restrictions. Entering a.x leaves a.y available.

Managed mutating entry installs a placement gate using ordinary path COW; managed read-only entry leases its capture. Covered external resources use exclusive reservations for mutating entry and observation reservations for read-only entry, including at an external root. Contained commands use the same ordering algorithm in private ordering state covered by the outer reservation. Entry is not a callback-wide rollback transaction. Runtime capture selects the narrowest available managed placement or registered external scope and retains any unconsumed suffix on the reference.

The callback's direct completion closes new issuance. Already-issued commands and nested entries remain valid. Managed publication and external effect completion retain separate lifetimes, preserving ready managed siblings while native children remain pending. Returned/admitted rejected poison completes the callback normally; an unexpected internal throw/rejection is fatal. [enter.md](docs/enter.md) specifies capture, reservation ownership, and publication.

### `export(chain, path, operationContext)`

Returns a host-ready snapshot of the branch captured at the operation's issue
position. Traversable data is deep-copied without runtime metadata while
preserving Arrays, holes, property order, aliases, and cycles. Managed class
instances preserve their admitted prototypes without running constructors;
observation-only external values retain their exact identities. Registered
mutable identities encountered in exported data produce `ExternalCapabilityEscape`,
including after Promise fulfillment; selecting an off-path resource alias fails
with `ExternalLocationConflict`. Managed graph export acquires no native phase;
exporting a property inside mutable external state captures its snapshot under
an observation reservation.

If the branch contains one language Error, that contextualized occurrence is
returned. Several leaves produce a `CompoundPoisonError`; nested compounds are
flattened and deduplicated by cause, source-context identity, and kind, with
unspecified Error order. A compound's message is `Multiple Errors`; its
`errorContext` is the common leaf source when all leaves share it, otherwise
`undefined`. Each leaf retains its own diagnostics.
The result is a Promise when the complete snapshot or Error set depends on
pending data. A language Error keeps the full scan running; a fatal
`FatalError` stops it.

### `hasError(chain, path, operationContext)`

Returns `true` when poison is reachable from the captured path value or supported
query reflection fails, and `false` otherwise. Healthy native Errors do not count
as poison. A broken required path counts as an Error. The result is
direct when it can be decided immediately and otherwise a Promise for a
Boolean.

### `getErrors(chain, path, operationContext)`

Returns null when no Error is found, the original Error
for one distinct leaf, or a CompoundPoisonError for several. It completes all
required collection and deduplicates by cause, source-context identity, and kind.
A broken required path contributes its path-access Error; a missing or healthy
primitive final value contributes nothing. The result is direct when ready;
a pending result fulfills with the same null or ordinary Error. Query-reflection
failure returns its own QueryReflectionFailed Error instead of a completed
collection. No PoisonedValue is created by this operation.

Contextual queries of registered external scopes include ordered own and descendant poison metadata without reading native properties. Observation-only external property queries receive the property's value through ordinary import. A strict-ancestor own poison blocks access; a selected managed guard terminates managed traversal while complete collection still includes its canonical resource metadata.

### `repairPath(chain, path, operationContext, firstDynamicSegment = path.length)`

Clears the selected path's own poison flag in issue order. On a managed path,
clearing the flag exposes the value currently held there. On a registered
external path, repair updates that path's poison metadata. Each flagged
descendant needs its own repair. For example, if both `["api"]` and
`["api", "child"]` are flagged, repair `["api"]` first so the child is
reachable, then repair `["api", "child"]`.

Successful repair returns `undefined`, including when the selected path has
no flag. It can complete while the selected value is still pending. If the
value itself is a stored `PoisonError`, reading it after repair yields that
same error. At a replaceable managed location, `assignPath` or `deletePath`
can replace or remove either a flagged value or a stored poison value.

A poisoned ancestor blocks repair below it. A failure to select the path,
obtain mutation authority, or publish the repair returns poison. If selection
or publication must wait, `repairPath` returns a Promise for the outcome.
A mutating `run` with `repair: true` clears the selected scope's flag and
invokes the method as one ordered operation. See the [repair contract](repair-simplification-plan.md#1-contract).

### Static path provenance and compiler entry selection

Every path operation accepts an optional final `firstDynamicSegment` argument,
defaulting to `path.length` (fully static). `run` carries it in its facts object.
The compiler supplies the index of the first computed key, even when that key
already holds a string or number. Every selected registered resource path must precede that index; computed unregistered native suffixes and ordinary managed paths remain supported.
Promise-valued path keys are supported and consumed only when reached. They end
the static prefix even when they deliver synchronously; resolved keys cannot
acquire native authority. See [Promise-valued paths](docs/promise-path-segments.md).

Pass the original target to `enter`. It captures a selectable anchor and retains any unavailable, intrinsic, or native suffix as the reference path, without consuming unused data. See the [entry handoff](docs/integration.md#entry-target-selection).

Inside mutable external state, assignment exports the RHS before writing native
storage and orders the complete write against conflicting ancestor/descendant scope work.
Neither assignment nor deletion reads the old native target. Registered mutable
identities and their connecting placements cannot be replaced, removed, or moved.

Mutable property lookup copies the selected graph under an observation phase.
A direct property Promise is supported; intermediate native Promises and nested
snapshot thenables are rejected without subscribing. The exact mutable identity
cannot be extracted. Observation-only external property results follow ordinary
declarations and defaults; declare a record or Array external before reception
when it requires native behavior.

### Data declarations

`externalState(value)` declares one exact record, Array, or class instance
external and returns it. The declaration is shallow.

`managedState(value)` declares a class instance managed and returns it. Given
unadmitted managed state, it also declares every currently reachable class
instance while preserving aliases and cycles.

`managedStateClass(...classes)` declares each exact class prototype managed for
instances admitted later and returns `undefined`. Class declarations are not
inherited, and an exact `externalState` declaration takes precedence.

Declarations must precede admission and never wait. Repeating the same
declaration is harmless; invalid or conflicting input returns a validation
`Error`. Later configuration cannot reclassify an already admitted identity;
other executions apply the configuration at their own admission. Managed
classes keep semantic state in own enumerable string-keyed
data properties. Prototype accessors are not Cascada methods, and a managed
prototype cannot expose a callable or accessor `then` or require private fields, Symbols, hidden mutable state, or native
internal slots.

### `run(chain, path, method, args, operationContext, { mutationScopeDepth, repair, firstDynamicSegment = path.length })`

Invokes a supported method on the receiver at `path`. `args` is the ordered
Array of explicit arguments. An absent or `undefined` `mutationScopeDepth`
selects observation; otherwise it selects mutation and gives the depth of the
`!` prefix, where `0` selects the root. Observation preserves the receiver;
managed mutation publishes through its selected scope. The required Boolean
`repair` is normally `false`; `true` requires mutation and performs repair-and-call
as one ordered transition, without exposing an intermediate cleared guard.

Supported receivers are:

- Strings, for native observations.
- Logical Arrays, for the controlled standard methods listed below. Custom
  Array methods are unsupported.
- Managed records, for own enumerable Function-valued methods.
- Managed class instances, for methods on their admitted prototype chain.
- External identities, using exact native receivers and exported arguments.
  Mutation requires their registered static context location. Native Arrays use
  native effects and ownership rules, including rejection of receiver escape.

Controlled Array and native String dispatch rejects unsupported calls before
boundary-specific conversion or export. Common ownership preparation is separate:
mutation calls prepare every argument before receiver-path traversal, and
observations waiting for a receiver may provisionally prepare arguments too.
This can inspect fresh surplus inputs or subscribe to pending roots even when
dispatch later rejects. Ready rejected observations leave arguments unconsumed;
ultimately unused inputs add no required wait or Error outcome. Method selection
and boundary-specific conversion/export remain receiver-first. Record and
managed-class members are resolved only after their required inputs are clean,
so input failure prevents member getters, Proxy traps, and prototype reflection.

The controlled Array methods are `at`, `concat`, `copyWithin`, `fill`, `flat`,
`includes`, `indexOf`, `join`, `lastIndexOf`, `pop`, `push`, `reverse`, `shift`,
`slice`, `sort`, `splice`, `toReversed`, `toSorted`, `toSpliced`, `toString`,
`unshift`, and `with`. Array callback methods such as `map`, `filter`, `reduce`,
and `forEach` are not supported. `sort` and `toSorted` support synchronous
comparators. Selected controlled algorithms consume only their required argument
positions, independently of provisional ownership preparation. Numeric and
string positions use Cascada conversion, while retained payloads
keep their logical values. A comparator receives exported element copies and
must return a Number. `concat` spreads only logical Arrays and ignores
`Symbol.isConcatSpreadable`.

For an Array mutator, a defined `mutationScopeDepth` updates the receiver and
returns the corresponding native mutator result. Without it, the receiver is
unchanged and the transformed Array is returned. Managed-record and
managed-class observations must not mutate their receiver; mutations may
mutate only their isolated receiver graph. Every explicit argument is exported.
A direct result Promise extends the managed invocation, while a Promise nested
inside a synchronous result is ordinary result data and must not later access
or expose the unexported receiver, or inspect exact external inputs. Exported
managed argument copies may be retained independently.

A managed Array containing registered mutable external resources cannot be a
mutation scope, including for `push`. Ordinary index assignment and `length`
growth remain valid when they preserve registered locations: their placement
scope differs from an explicit bang on the whole Array.
