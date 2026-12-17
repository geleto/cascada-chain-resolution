# Cascada Kernel

[Quick start](#using-cascada-kernel) · [API overview](#api-overview) · [API reference](#api-reference)

## Introduction

Cascada Kernel powers fine-grained concurrency and transparent array streaming
in the next generation of Cascada.

Every Cascada variable has a `Chain` that holds its value, including parts
that are still pending. The kernel handles reads, writes, method calls and
iteration as operations on these Chains. It tracks dependencies down to
individual properties and array elements, so independent work can run
concurrently while conflicting reads and mutations take effect in script order.

The kernel manages ownership and versioning, propagates errors to dependent
operations and isolates each execution's state, even when several executions
import the same data.

Cascada on GitHub: [github.com/geleto/cascada](https://github.com/geleto/cascada)<br>
Cascada Web Page: [cascada.dev](https://cascada.dev/)

### Concurrent execution, sequential semantics

**Every Chain operation returns control without waiting for pending data.**
The kernel does all available work synchronously. The caller can issue the
next operation immediately.

Operations can finish out of order. The observable results and effects are
the same as if all the data had been available from the start and the script
had run sequentially.

### Unified variables and data channels

The kernel lets Cascada unify `var` and `data`. Scripts can read and modify
different parts of a nested object concurrently without separate data
channels or explicit `snapshot()` calls.

### Versions

Two operations on the same variable can run concurrently even if the script
completely reshapes the data between them.

An operation's position in the script determines which version it sees.
A version captures which properties exist, how objects are nested, the
length and element order of each array, and the values at every path.

A variable that holds an earlier version can keep changing it independently.
Versions share unchanged data through copy-on-write. The kernel releases
each version as soon as no variable or operation needs it.

### Work with incomplete data

Values can contain Promises at any depth. **An observation returns its result
directly when it's ready, or a Promise when it depends on pending data.**
Assignments and deletions return as soon as they're issued, even if the
change takes effect later.

| Cascada operation | What can happen while data is pending |
| --- | --- |
| `user.profile.name` | The read can return `"Ada"` immediately while `user.profile.photo` is loading. |
| `user.profile.name = "Ada"` | Later reads can see `"Ada"` immediately. Earlier reads still receive the original name when it arrives. |
| `users[id].name` | [The key can be a Promise](docs/promise-path-segments.md). If `id` resolves to `7`, the lookup sees the name `users[7]` had when the read was issued. |
| `items.includes(42)` | One match proves `true` even if every other element is still pending. |

**A mutation can take effect before its return value is ready.** If the last
item is pending, `items.pop!()` can shorten the array immediately and return
a Promise for that item. If the length is unknown, `items.push!("done")`
can return a Promise for the new length while the next `items.pop!()` returns
`"done"` immediately.

### Explicit mutation

In Cascada, a method call needs `!` to modify its receiver. For example,
`items.reverse()` returns a reversed copy, while `items.reverse!()` reverses
`items` itself.

The kernel lets Cascada use `!` to sequence access to local variables and
their properties. A function can also modify a caller's variable through
a **reference parameter**.

### Concurrency across control flow

A function or conditional block can [reserve the part of an object it may
change](#enter) before it knows whether it will write anything.

Suppose an `if` block may apply a discount to `order.total`. While the
condition is pending, the script can use `order.address` to plan a delivery.
A later read of `order.total` returns a Promise for the final price.

### Every array is a stream

An ordinary Cascada `for` loop can process elements as they become available.
With **scatter execution**, elements can arrive and be processed in any
order while the output retains its intended order.

This works across [array methods](#run) such as `splice`, `slice`, `concat`
and `reverse`, even before the final length or positions are known. If a
script inserts `"C"` into `["A", "B"]` at a pending index, the next loop
can already start processing `"A"` and `"B"`.

### Streaming between producers and consumers

**One loop can consume an array while another is still building it.** The
kernel can expose items early when the compiler establishes that the
producer only appends items and cannot invalidate the whole array.

The consumer can process the first batch while the producer fetches the
next. Both batches belong to the version the consumer captured when it
started. A separate `push!()` after the consuming loop in the script belongs
to a later version.

### External state and side effects

The kernel manages records and arrays by default. Objects such as database
clients and caches can stay under host control. Once you [register a
client](#new-contextchain), the kernel orders access to it within the execution.

Reads can overlap. A later read on the same client cannot overtake a write,
even if the write is still waiting for its arguments.

An independent cache can continue serving requests. If the client and cache
belong to a registered service, a reset of the whole service waits for
earlier work on both.

### Fine-grained error handling

A failed property or array element leaves unrelated work free to continue.
Errors retain their original cause and source as they propagate. Scripts can
[detect a failure](#haserror) as soon as one is known or [collect all distinct
errors](#geterrors) in a branch.

If a mutating method on a managed object throws, the kernel discards its
changes. [Repair](#repairpath) makes the previous state available again.
On external resources, repair clears the failure flag. Effects the host
already performed remain visible.

### Using Cascada Kernel

The package uses native ES modules and needs no build step. It runs on
Node.js 24 or newer and in browsers with native `Error.isError`.

This JavaScript example issues a write and an export before the profile
arrives. Only the final line needs to await the result.

```js
import * as cascada from "cascada-kernel"

const execution = new cascada.Execution()
const at = errorContext => Object.freeze({ execution, errorContext })
const profile = Promise.withResolvers()
const input = cascada.import({ profile: profile.promise }, at("input"))
const user = new cascada.Chain(input, at("user"))

cascada.assignPath(user, ["profile", "active"], true, at("activate"))
const result = cascada.export(user, [], at("export"))

profile.resolve({ name: "Ada" })
console.log(await result) // { profile: { name: "Ada", active: true } }
```

The kernel protects imported managed data from script mutations. An
[exported copy](#export) preserves shared references, cycles, array holes
and managed class prototypes. See the [data and host-code requirements](docs/data-limitations.md)
before integrating host APIs.

## API overview

### Initialization

| API | Description |
| --- | --- |
| [`new Execution()`](#new-execution) | Creates an execution shared by related Chains. |
| [`new Chain()`](#new-chain) | Creates a Chain holding a logical value. |
| [`new ContextChain()`](#new-contextchain) | Imports the host context and establishes external mutation permissions. |

### Data transfer

| API | Description |
| --- | --- |
| [`import()`](#import) | Imports external data into the execution. |
| [`export()`](#export) | Produces a resolved, detached result for external use. |
| [`importMethodResult()`](#importmethodresult) | Imports the result of an external invocation. |

### Chain operations

| API | Description |
| --- | --- |
| [`lookupPath()`](#lookuppath) | Reads a value at a path. |
| [`lookupPathForExpression()`](#lookuppathforexpression) | Reads and validates a primitive expression value. |
| [`capturePath()`](#capturepath) | Captures a path's current version in an independent Chain. |
| [`assignPath()`](#assignpath) | Assigns a value at a path or replaces the root. |
| [`deletePath()`](#deletepath) | Deletes a property or clears the root. |
| [`run()`](#run) | Invokes a method, optionally with mutation authority. |
| [`enter()`](#enter) | Reserves a branch and provides temporary access by reference. |

### Array iteration

| API | Description |
| --- | --- |
| [`iterate()`](#iterate) | Creates an iterator over a captured array version. |
| [`appendMissingOutput()`](#appendmissingoutput) | Records missing output caused by a failed iteration. |

The returned iterator exposes these methods.

| Method | Description |
| --- | --- |
| [`next()`](#next) | Retrieves the next available element. |
| [`return()`](#return) | Closes iteration and releases resources. |
| [`setWindow()`](#setwindow) | Advances the range of positions eligible for scatter execution. |

### Error inspection and recovery

| API | Description |
| --- | --- |
| [`isPoisoned()`](#ispoisoned) | Checks whether the selected value or path is poisoned. |
| [`hasError()`](#haserror) | Checks for errors anywhere in the selected subtree. |
| [`getErrors()`](#geterrors) | Collects all distinct errors in the selected subtree. |
| [`poisonPath()`](#poisonpath) | Marks a path as failed while preserving its underlying data. |
| [`repairPath()`](#repairpath) | Clears the selected path's own failure flag. |

### Data declarations

| API | Description |
| --- | --- |
| [`managedState()`](#managedstate) | Declares data and reachable class instances as managed. |
| [`managedStateClass()`](#managedstateclass) | Registers classes whose instances should be managed. |
| [`externalState()`](#externalstate) | Declares an individual object as externally managed. |

### Error and expression utilities

| API | Description |
| --- | --- |
| [`createPoisonError()`](#createpoisonerror) | Creates a contextualized recoverable error. |
| [`validationError()`](#validationerror) | Creates a validation error. |
| [`combineErrors()`](#combineerrors) | Combines and deduplicates multiple errors. |
| [`isPoisonError()`](#ispoisonerror) | Recognizes a recoverable runtime error. |
| [`isFatalError()`](#isfatalerror) | Recognizes a fatal execution error. |
| [`createPoisonedValue()`](#createpoisonedvalue) | Wraps a synchronous expression failure. |
| [`isPoisonedValue()`](#ispoisonedvalue) | Recognizes a wrapped expression failure. |

### Runtime integration

| API | Description |
| --- | --- |
| [`runInternalStep()`](#runinternalstep) | Executes trusted runtime work under fatal-error protection. |
| [`continueOperation()`](#continueoperation) | Continues an operation synchronously or after settlement. |
| [`runExternalBoundary()`](#runexternalboundary) | Executes external code with appropriate error handling. |
| [`isPending()`](#ispending) | Checks whether a normalized operation result is pending. |
| [`returnOperationResult()`](#returnoperationresult) | Exposes an operation result with execution-wide fatal handling. |
| [`failExecution()`](#failexecution) | Terminates the execution with a fatal error. |

## API reference

Run any reference example with the [shared setup](#new-execution) below.
A trailing `?` marks an optional argument in a signature.

- **Context** — Each operation's immutable `ctx` contains the Chain's
  `execution` and an `errorContext` identifying the source operation.
- **Paths** — Use `[]` for the root or a sequence of keys such as
  `["orders", 0, "price"]` for a nested value. A key can be a string, a
  number or a supported thenable delivering either. The kernel consumes
  keys only as it reaches them.
- **Results** — A graph operation typically returns
  `T | PoisonError | Promise<T | PoisonError>`. A recoverable failure,
  called *poison*, travels as a value. Use [`isPoisonError()`](#ispoisonerror)
  to recognize it. [Expression lookup](#lookuppathforexpression) and
  [iteration](#next) have their own failure rules.

### Initialization

#### `new Execution()`

`new cascada.Execution(reporter?)`

Create one execution for related Chains. It owns their data, ordering and
failure state. The examples use two local helpers. `at()` labels an operation
and `fromHost()` imports a JavaScript value into a new Chain.

```js
import * as cascada from "cascada-kernel"

const execution = new cascada.Execution()
const at = errorContext => Object.freeze({ execution, errorContext })

function fromHost(value) {
    const input = cascada.import(value, at("import"))
    return new cascada.Chain(input, at("create chain"))
}
```

The optional `reporter` receives the first `FatalError` once. The read-only
`execution.fatalError` starts as `null` and then holds that error. Fatal failure
rejects pending operation results. Completed results stay settled and source
Promises continue independently.

#### `new Chain()`

`new cascada.Chain(initialValue, ctx, mode?)`

Creates a mutable holder for a Cascada value. The Chain is available
immediately, even when its root or nested values are pending. Use
[`import()`](#import) first for host data or [`capturePath()`](#capturepath)
to retain a branch of an existing Chain.

When using the kernel directly, clear a temporary Chain's root after its
last use with [`deletePath(chain, [], ctx)`](#deletepath). Dropping the
JavaScript variable alone can leave the root registered. Clearing the root
lets the kernel release unused data while pending operations keep the
versions they need. See [ownership](docs/runtime-spec.md#ownership).

The optional `mode` controls array access through this Chain. The
[`iterate()`](#iterate) cursor uses it to decide when to deliver each item.

| `CHAIN_MODE` | Delivery |
| --- | --- |
| `Scatter` (default) | Deliver an item once its presence is certain, even if its index is pending. |
| `Stream` | Deliver items in increasing index order, waiting at the first unresolved position. |
| `Complete` | Rule out failure of the array as a whole before delivering items in index order. |

In every mode, an item's value can still be pending. Copies and observable
loop effects follow logical order. See [array modes](docs/integration.md#array-modes).

#### `new ContextChain()`

`new cascada.ContextChain(initialValue, ctx, mutationAccessTree?, mode?)`

Imports a raw host context and registers the external objects that the script
may mutate. The optional tree describes the compiler's static access paths.
For example, this context allows mutations on the two named services.

```js
class Service {}
const host = { apis: { db: new Service(), cache: new Service() } }
const context = new cascada.ContextChain(host, at("context"), {
    apis: { db: {}, cache: {} },
})
```

The tree names method receivers and the objects that contain properties
being assigned or deleted. The kernel registers external objects along
those paths, including external parents. Each mutable object needs one
canonical location. Registration stops at a thenable, even when it settles
synchronously. Ordinary import still consumes it.

Omitting the tree requests no external mutation access. An empty tree `{}`
requests the root alone. The `mode` defaults to `CHAIN_MODE.Scatter`.
See [building the mutation access tree](docs/integration.md#compiler-construction-of-the-mutation-access-tree)
and [ordering external operations](docs/external-context-ordering.md).

### Data transfer

#### `import()`

`cascada.import(value, ctx)`

Brings host data into this execution. A ready root returns immediately, even
when it contains pending children. A pending root produces a Promise. Pass
the result straight into a Chain to retain it.

```js
const input = cascada.import({ items: [Promise.resolve(3), 42] }, at("input"))
const order = new cascada.Chain(input, at("order"))
console.log(cascada.lookupPath(order, ["items", 1], at("second item"))) // 42
```

Copy-on-write protects imported managed data. The host must also leave it
unchanged after admission. A native `Error` supplied as data keeps its
identity. A rejection creates poison at the affected location and preserves
any existing source attribution.

#### `export()`

`cascada.export(chain, path, ctx, firstDynamicSegment?)`

Captures a branch at the point of the call. Returns a host-ready snapshot or
a Promise if copying the data or collecting errors requires more input.
Later writes through the Chain leave the snapshot unchanged.

```js
const cart = fromHost({ items: [Promise.resolve(3), 42] })
const snapshot = cascada.export(cart, ["items"], at("export items"))
cascada.assignPath(cart, ["items", 1], 99, at("change item"))
console.log(await snapshot)
// [3, 42]
```

The copy preserves holes, property order, shared references, cycles and
managed class prototypes. It contains no runtime metadata and runs no
constructors. Observation-only external objects keep their identity. A
registered mutable object cannot escape in a snapshot
(`ExternalCapabilityEscape`). Access through an unauthorized alias fails
with `ExternalLocationConflict`. Reading a property inside mutable external
state captures it under an ordered observation.

A failed export returns the single error or a
[`CompoundPoisonError`](#combineerrors) covering all distinct failures.
To transfer managed data between executions, export it here and import the
snapshot into the other execution.

#### `importMethodResult()`

`cascada.importMethodResult(value, ctx)`

Use this when the embedding runtime invokes a host function itself. It
admits the returned value or Promise using the same protection as
[`import()`](#import). A rejected call result gets the failure kind
`ERROR_KIND.InvocationFailed`. [`run()`](#run) already handles its own results.

### Chain operations

Choose how long you need the value and whether changes should reach the source.

| Goal | Call |
| --- | --- |
| Pass a value to the next operation | [`lookupPath()`](#lookuppath) |
| Keep an independent version for later use | [`capturePath()`](#capturepath) |
| Work through a reference to the original branch | [`enter()`](#enter) |
| Hand a resolved snapshot to JavaScript | [`export()`](#export) |

Records expose their own enumerable string-keyed data properties. Arrays
expose indexes and `length`. Strings expose character indexes and `length`.
A missing final property reads as `undefined`. Trying to traverse through a
missing property, a function or a non-string primitive produces poison.

The compiler sets `firstDynamicSegment` to the index of the first computed
key. It defaults to `path.length`. Native access to a registered object
requires a static route, even if a computed key already holds the right
name. Promise keys also end the static prefix. Managed paths and
unregistered suffixes can use computed keys.
See [Promise-valued paths](docs/promise-path-segments.md).

#### `lookupPath()`

`cascada.lookupPath(chain, path, ctx, firstDynamicSegment?)`

Reads the selected value as of this operation. A pending path or value
produces a Promise. Unrelated pending properties leave the read synchronous.

```js
const photo = Promise.withResolvers()
const profile = fromHost({ name: "Ada", photo: photo.promise })
const image = cascada.lookupPath(profile, ["photo"], at("photo"))
console.log(cascada.lookupPath(profile, ["name"], at("name"))) // Ada
photo.resolve("ada.png")
console.log(await image) // ada.png
```

Pass a raw managed result [directly to its consumer](docs/integration.md#immediate-reception-and-continued-use).
For longer use, [capture the path](#capturepath) or [export a copy](#export).

A read inside mutable external state copies the selected property under an
observation reservation. The property itself may be a Promise. Intermediate
native Promises and thenables nested in the snapshot are rejected without
subscription. Observation-only external properties follow ordinary import
rules.

#### `lookupPathForExpression()`

`cascada.lookupPathForExpression(chain, path, ctx, firstDynamicSegment?)`

Reads a string, number, boolean or bigint for use in an expression. Other
values, including missing properties, produce `InvalidExpressionValue`
without coercion or traversal of the selected object.

On success the result is the primitive or a Promise for it. A ready failure
returns a [`PoisonedValue`](#createpoisonedvalue). A pending failure rejects
with the underlying `PoisonError`. Existing errors keep their cause and source.

#### `capturePath()`

`cascada.capturePath(chain, path, ctx, mode?, firstDynamicSegment?)`

Returns an independent Chain immediately. It keeps the selected version,
including its pending values, pending writes and failure status. Later writes
and repairs through either Chain leave the other version intact.

```js
const source = fromHost({ items: [3, 42] })
const earlier = cascada.capturePath(source, ["items"], at("save items"))
cascada.assignPath(source, ["items", 1], 99, at("change item"))

console.log(await cascada.export(earlier, [], at("before"))) // [3, 42]
console.log(await cascada.export(source, ["items"], at("after"))) // [3, 99]
cascada.deletePath(earlier, [], at("release items"))
```

The new Chain inherits the source mode unless you pass `mode`. If an earlier
part of the path fails, that error becomes the new Chain's root value.

#### `assignPath()`

`cascada.assignPath(chain, path, value, ctx, mutationScopeDepth?, firstDynamicSegment?)`

Sets a property, creating it if missing. An empty path replaces the root.
The kernel preserves other owners' values through copy-on-write.

`mutationScopeDepth` specifies the depth of the `!` prefix. It defaults to
`path.length`, selecting just the target. A depth of `0` selects the root.
Inside mutable external state, the kernel exports the new value before the
native write and orders it against conflicting operations. Native writes
use the deepest registered scope covering the receiver, limited by the
selected prefix.

The call returns `undefined` once issued, even if the write must wait. An
immediate failure returns poison and records it in the graph. A later failure
appears in the graph when the write resolves.

#### `deletePath()`

`cascada.deletePath(chain, path, ctx, mutationScopeDepth?, firstDynamicSegment?)`

Removes a property. Deleting a missing property has no effect. Deleting an
array index leaves a hole and preserves the length. With `[]`, an ordinary
Chain's root becomes `null`. On a Chain obtained from [`enter()`](#enter),
`[]` deletes the referenced location.

Scope and return behavior match [`assignPath()`](#assignpath). Neither
operation reads the previous native property value. Registered mutable
objects and the links that locate them cannot be replaced, deleted or moved.

#### `run()`

`cascada.run(chain, path, method, args, ctx, facts)`

Calls `method` on the receiver at `path` with the ordered arguments in
`args`. The compiler supplies these fields in `facts`.

| Field | Meaning |
| --- | --- |
| `mutationScopeDepth` | Omit for observation. Supply the depth of the `!` prefix for mutation, with `0` selecting the root. |
| `repair` | Required boolean. Use `false` normally. With mutation, `true` repairs the selected scope and invokes the method in one ordered operation. |
| `firstDynamicSegment` | First computed key in the receiver path. Defaults to `path.length`. |

For a managed array mutator, observation returns the transformed copy.
Mutation updates the receiver and returns the usual JavaScript method
result, possibly through a Promise.

```js
const items = fromHost([3, 99])
const reversed = new cascada.Chain(
    cascada.run(items, [], "reverse", [], at("reverse copy"), { repair: false }),
    at("keep copy"),
)
console.log(await cascada.export(reversed, [], at("copy"))) // [99, 3]
console.log(await cascada.export(items, [], at("original"))) // [3, 99]

const size = cascada.run(items, [], "push", [7], at("append"), {
    mutationScopeDepth: 0,
    repair: false,
})
console.log(await size) // 3
```

| Receiver | Supported calls |
| --- | --- |
| String | Native observations. |
| Managed array | The standard methods listed below. |
| Managed record | Own enumerable function-valued properties. |
| Managed class instance | Methods on the admitted prototype chain. |
| External object | Native methods with the exact receiver and exported arguments. Mutation requires the registered static location. |

Managed arrays support `at`, `concat`, `copyWithin`, `fill`, `flat`, `includes`,
`indexOf`, `join`, `lastIndexOf`, `pop`, `push`, `reverse`, `shift`, `slice`,
`sort`, `splice`, `toReversed`, `toSorted`, `toSpliced`, `toString`, `unshift`
and `with`. Custom methods and callback methods such as `map`, `filter` and
`reduce` are unsupported. Comparators for `sort` and `toSorted` receive
exported element copies and must return a number synchronously. `concat`
spreads only managed arrays and ignores `Symbol.isConcatSpreadable`.

Controlled array methods wait only for the arguments they need. For methods
on managed records and class instances, the kernel gathers the full receiver
and all explicit arguments before method lookup. It passes exported copies
of the arguments to the method. See [input preparation](docs/integration.md#immediate-reception-and-continued-use)
and [method dispatch](docs/run.md).

Observations must leave the receiver unchanged. A [managed mutation](docs/data-limitations.md#managed-method-contract)
can change only its isolated receiver graph. A directly returned Promise
extends the invocation. A Promise nested in a returned object is data and
cannot keep accessing the private receiver or exact external inputs.

A [managed array](docs/data-limitations.md#logical-arrays) containing
registered mutable resources cannot itself be a mutation scope. Index
writes and length growth are allowed when they preserve registered locations.

#### `enter()`

`cascada.enter(chain, path, ctx, entryMutable, onEntered, firstDynamicSegment?)`

Reserves a branch for a callback and passes it a temporary Chain rooted at
that branch. Pass `false` for read-only access or `true` for mutable access.
Each command still needs its own mutation authority. This is how a function
can receive a reference to one branch while siblings remain available.

```js
const basket = fromHost({ items: [3, 42] })
await cascada.enter(basket, ["items"], at("edit items"), true, branch => {
    return cascada.assignPath(branch, [0], 5, at("update first item"))
})
console.log(await cascada.export(basket, ["items"], at("updated"))) // [5, 42]
```

Pass the original path. The kernel reserves the narrowest available branch
and leaves any unused suffix unresolved. A mutable entry orders conflicting
access until the callback publishes its changes. A read-only entry preserves
its captured version. External access uses shared observation or exclusive
mutation reservations.

The call returns the callback's result, possibly through a Promise. Once
the callback settles, the temporary Chain closes to new commands. Commands
already issued and nested entries can finish. Each mutation has its own
failure scope. The callback can return poison or reject with it. Unexpected
throws and other rejections are fatal.

For a push-only array reference the compiler can supply an access record
instead of a boolean. Its `maximumCount`, `mayPoisonScope` and
`mayEmitMissingOutput` describe all possible appends and failures, including
nested calls. See [entry and publication](docs/enter.md).

### Array iteration

#### `iterate()`

`cascada.iterate(chain, path, ctx, facts?)`

Returns an async iterator over the managed array captured at this point in
the script. Later edits to the array leave the iterator's view unchanged.
Each delivered value is a Chain, so its contents can still be pending.

```js
const letters = fromHost(["A", "B"])
const position = Promise.withResolvers()
const edit = cascada.run(
    letters, [], "splice", [position.promise, 0, "C"], at("insert"),
    { mutationScopeDepth: 0, repair: false },
)

const iterator = cascada.iterate(letters, [], at("loop"))
const first = await iterator.next() // The insertion index is still unknown.
const letter = cascada.lookupPath(first.value, [], at("read letter"))

position.resolve(1)
await edit
console.log(letter, await first.index) // A possible result is A 0.
await iterator.return()
```

The final array is `["A", "C", "B"]`. In Scatter mode, use each item's final
index to order visible effects and output. Delivery order can differ.
Stream and Complete deliver in index order. See [mode selection](#new-chain).

The optional `facts` object controls the binding and the iteration window.

| Field | Meaning |
| --- | --- |
| `bindingContext`, `bindingMode` | Context and mode for each item Chain. Defaults are `ctx` and `CHAIN_MODE.Scatter`. Both contexts must share an execution. |
| `firstDynamicSegment` | First computed key in the array path. Defaults to `path.length`. |
| `metadata` | Requested fields on each step. Choose from `index0`, `index`, `first`, `length`, `last`, `revindex0` and `revindex`. Each field can settle independently. |
| `windowEnd` | Initial exclusive upper bound for bounded Scatter iteration. |
| `onSkip` | Receives `(first, end, cause, count, markers)` for skipped positions. The count can be available before the indexes or cause. |

#### `appendMissingOutput()`

`cascada.appendMissingOutput(chain, cause, ctx, markers?)`

Records output lost when an iteration cannot run. Call this on the output
array at the skipped position's turn in logical order. For a group of skipped
items, pass `cause` and the opaque `markers` from `onSkip` unchanged. Omitting
`markers` records one missing output.

Stream and Scatter append a structural marker per missing position and
return the new length on success. Complete retains the array, flags it and
returns the first missing output's error. Either result can be pending.
A push-only entry that may emit these markers must declare
`mayEmitMissingOutput: true`.
See [iteration and missing output](docs/integration.md#public-surface).

#### `next()`

`iterator.next()`

Returns a Promise for `{ done: false, value }` or `{ done: true }`. Allow one
outstanding pull per iterator. A hole binds `undefined`. In Scatter mode,
the step also includes a zero-based `index`, which may be a Promise.
Requested fields appear under `step.metadata`, where `index` is one-based
and `index0` is zero-based.

A stored error travels in the item Chain. A structural failure blocks the
item itself. In index order, the blocked step rejects. Scatter skips blocked
positions, continues delivering eligible items and rejects with the
collected causes at exhaustion.

#### `return()`

`iterator.return()`

Closes the iterator to future pulls and returns a Promise for
`{ done: true }`. An outstanding pull can still finish. The iterator releases
unread source data once that pull no longer needs it.

#### `setWindow()`

`iterator.setWindow(first, end)`

Advances the eligible Scatter range to `[first, end)`. Both bounds can only
move forward. Advancing `first` confirms that all earlier positions are
final. Increasing `end` can unblock a pending `next()`. The call returns
`undefined`.

### Error inspection and recovery

A stored error and a failure flag require different recovery steps.

| Condition | Example | Recovery |
| --- | --- | --- |
| The value is a `PoisonError`. | An input Promise rejected. | [Replace](#assignpath) or [delete](#deletepath) the value. |
| A flag blocks access to the underlying data. | A mutating method threw. | [Repair](#repairpath) the flagged location to expose the data. |

Both can apply to the same path. Clearing a flag leaves the underlying
value intact, even if that value is an error. Stream and Scatter can still
publish independent array changes outside a failed region.

Queries on registered external scopes use ordered failure metadata without
reading native properties. A native `Error` supplied as ordinary data counts
as healthy. See [failure scopes](docs/error-handling.md#scope-transitions).

#### `isPoisoned()`

`cascada.isPoisoned(chain, path, ctx, firstDynamicSegment?)`

Checks the path and the selected value without searching its children.
Returns a boolean or a Promise for one. A missing final key is healthy.
A failed intermediate step, a stored poison value or a failure flag makes
the result `true`.

#### `hasError()`

`cascada.hasError(chain, path, ctx, firstDynamicSegment?)`

Checks the selected branch, including its descendants. Returns a boolean
or a Promise for one. A single failure proves `true` even while unrelated
children are pending. A `false` result requires the entire branch to be
healthy. A recoverable inspection failure yields `true` and leaves the
inspected data unchanged.

```js
const account = fromHost({
    name: "Ada",
    photo: Promise.reject(new Error("Offline")),
})

console.log(await cascada.isPoisoned(account, [], at("root"))) // false
console.log(await cascada.hasError(account, [], at("subtree"))) // true
console.log(await cascada.lookupPath(account, ["name"], at("name"))) // Ada

cascada.assignPath(account, ["photo"], "default.png", at("fallback"))
console.log(await cascada.hasError(account, [], at("after fallback"))) // false
```

#### `getErrors()`

`cascada.getErrors(chain, path, ctx, firstDynamicSegment?)`

Collects all distinct failures in the captured branch. Returns `null` for
none, the original `PoisonError` for one or a [`CompoundPoisonError`](#combineerrors)
for several. Pending collection fulfills with the same outcomes. A broken
intermediate path contributes its own error.

If the query itself cannot inspect the branch, it returns
`QueryReflectionFailed` poison in place of a collection. It leaves the
source unchanged.

#### `poisonPath()`

`cascada.poisonPath(chain, path, cause, ctx, firstDynamicSegment?)`

Flags a location in script order while preserving its data. Supply a
`PoisonError` or a Promise for one. The call returns the error blocking the
path, possibly through a Promise. An existing flag keeps its original cause.
For registered external state the failure lives in the execution's metadata.

#### `repairPath()`

`cascada.repairPath(chain, path, ctx, firstDynamicSegment?)`

Clears only the selected location's failure flag. It preserves the current
value, any pending delivery and all descendant flags. Repair a failed
ancestor before trying to reach a child. To replace a stored poison value,
use [`assignPath()`](#assignpath) or [`deletePath()`](#deletepath).

Here a managed method changes the stock count and then throws. The kernel
discards the private change. Repair exposes the original count.

```js
const inventory = fromHost({
    stock: 1,
    reserve(count) {
        this.stock -= count
        if (this.stock < 0) throw new Error("Out of stock")
    },
})
const failure = await cascada.run(inventory, [], "reserve", [2], at("reserve"), {
    mutationScopeDepth: 0,
    repair: false,
})
console.log(cascada.isPoisonError(failure)) // true

await cascada.repairPath(inventory, [], at("repair"))
console.log(await cascada.lookupPath(inventory, ["stock"], at("stock"))) // 1
```

Success returns `undefined`, even if the flag was already clear. Failure to
select or repair the target returns poison. Either result can be pending.
Repair leaves completed external effects in place. Use [`run()`](#run)
with `repair: true` to repair and call a mutating method in one ordered step.
See [repair behavior](docs/data-limitations.md#repair).

### Data declarations

Records and arrays default to managed data. Class instances default to
external state. Make declarations before the first import of an object.
Each execution fixes the object's category on first admission, even if
host configuration changes later.

Declarations are synchronous. Repeating a declaration is harmless. Invalid
input or a conflict returns `DeclarationValidation` poison. Failed inspection
returns `DeclarationReflectionFailed` poison. These calls take no execution
context, so the first receiving operation supplies the error source. See
[classification and declarations](docs/data-limitations.md#classification-and-declarations).

#### `managedState()`

`cascada.managedState(value)`

Declares the supplied object and reachable class instances as managed and
returns the original value. The walk preserves aliases and cycles and stops
at explicitly external children. It commits declarations only after the
entire walk succeeds. Pass available data without Promises or thenables.

#### `managedStateClass()`

`cascada.managedStateClass(...classes)`

Registers the exact prototypes of the supplied classes for future admissions.
A successful call returns `undefined`. Subclasses need their own declaration.

```js
class Point {
    constructor(x, y) {
        this.x = x
        this.y = y
    }
    distance() {
        return Math.hypot(this.x, this.y)
    }
}

cascada.managedStateClass(Point)
const point = fromHost(new Point(3, 4))
console.log(await cascada.run(point, [], "distance", [], at("distance"), {
    repair: false,
})) // 5
```

Keep semantic state in own enumerable string-keyed data properties. Managed
methods cannot depend on private fields, symbol properties, hidden state or
native internal slots. A managed prototype chain must remain stable and
cannot expose a callable or accessor `then`.
See [managed records and classes](docs/data-limitations.md#managed-records-and-classes).

#### `externalState()`

`cascada.externalState(value)`

Declares one record, array or class instance external and returns that exact
object. The declaration is shallow and takes precedence over class-wide
registration. To authorize mutations, register its location through
[`new ContextChain()`](#new-contextchain).

### Error and expression utilities

The package exports `PoisonError`, `CompoundPoisonError` and `FatalError`
for inspection. Use the factories below to create recoverable errors. The
runtime freezes its error wrappers and compound error lists. The original
cause, when present, retains its identity. See the
[error contract](docs/data-limitations.md#errors).

#### `createPoisonError()`

`cascada.createPoisonError(reason, ctx, kind)`

Converts a thrown or rejected value into a `PoisonError`. Its `cause` holds
the original reason, `errorContext` identifies the operation and `kind`
comes from `ERROR_KIND`. Existing poison keeps its kind and any source it
already has. A fatal reason fails the execution.

#### `validationError()`

`cascada.validationError(message, ctx, kind)`

Creates a `PoisonError` for a failed language check. Supply the message,
operation context and failure kind directly. This form needs no underlying
exception.

```js
const invalid = cascada.validationError(
    "Expected a number",
    at("quantity"),
    cascada.ERROR_KIND.IncompatibleOperands,
)
```

#### `combineErrors()`

`cascada.combineErrors(errors)`

Accepts a nonempty iterable of poison errors. It flattens nested compounds
and deduplicates leaves by cause, source identity and kind. One distinct
leaf is returned directly. Several produce a `CompoundPoisonError` with
message `Multiple Errors` and an `errors` array in unspecified order.

The compound retains a common `errorContext` if all leaves share it,
otherwise `undefined`. It keeps a shared kind or uses `ERROR_KIND.Multiple`
for mixed kinds. Each leaf keeps its own diagnostics.
See [compound errors](docs/error-handling.md#compound-errors).

#### `isPoisonError()`

`cascada.isPoisonError(value)`

Returns `true` for a single or compound recoverable error. Use it on a graph
result before consuming the result as successful data. It returns `false`
for ordinary JavaScript errors, fatal errors and expression wrappers.

#### `isFatalError()`

`cascada.isFatalError(value)`

Returns `true` for a runtime `FatalError`. A fatal error ends the execution
and cannot be stored as graph data or cleared by [`repairPath()`](#repairpath).

#### `createPoisonedValue()`

`cascada.createPoisonedValue(error)`

Wraps a completed synchronous expression failure. The frozen wrapper exposes
the original `PoisonError` as `.error`. Its `then` calls the rejection handler
synchronously. For a pending expression, reject with the original error
directly. See [expression lookup](#lookuppathforexpression).

#### `isPoisonedValue()`

`cascada.isPoisonedValue(value)`

Returns `true` for a synchronous expression failure wrapper. Use
[`isPoisonError()`](#ispoisonerror) for the underlying error or
[`isPoisoned()`](#ispoisoned) to inspect a path.

### Runtime integration

These helpers let the embedding runtime compose operations with the same
failure and completion rules as the kernel. Ordinary Chain calls already
apply those rules. The following example exports arguments, calls a host
function and imports its result as one operation.

```js
function callHost(fn, args, ctx) {
    const result = cascada.runInternalStep(ctx, () => {
        const inputs = cascada.export(args, [], ctx)
        return cascada.continueOperation(inputs, ctx, values => {
            if (cascada.isPoisonError(values)) return values
            const output = cascada.runExternalBoundary(
                ctx, cascada.ERROR_KIND.InvocationFailed, () => fn(...values),
            )
            return cascada.importMethodResult(output, ctx)
        })
    })
    return cascada.returnOperationResult(ctx, result)
}

const numbers = fromHost([3, 4])
console.log(await callHost(Math.hypot, numbers, at("hypot"))) // 5
```

#### `runInternalStep()`

`cascada.runInternalStep(ctx, work, value?)`

Runs trusted runtime code as `work(value)` and returns its result. It throws
the execution's existing fatal error before starting. An exception escaping
the synchronous body becomes fatal. Use [`continueOperation()`](#continueoperation)
for work that resumes later.

#### `continueOperation()`

`cascada.continueOperation(value, ctx, onFulfilled, onRejected?, owner?)`

Runs the appropriate callback immediately for a ready result or when a
pending result settles. Returns the callback result or its pending delivery.
A fulfilled poison value follows `onFulfilled`. An unhandled rejection from
trusted work is fatal.

The continuation skips work after execution failure. An optional operation
owner with `open` set to `false` also stops its local work. Closing the owner
leaves shared settlement available to other consumers.

#### `runExternalBoundary()`

`cascada.runExternalBoundary(ctx, kind, action)`

Invokes `action()` synchronously after required inputs have been exported.
A host throw becomes poison of the supplied kind. A returned native `Error`
is healthy data. The guard prevents synchronous re-entry into this execution
and ends when the action returns or throws. Pass a host call result through
[`importMethodResult()`](#importmethodresult) to handle later rejection.

#### `isPending()`

`cascada.isPending(value, ctx)`

Returns `true` when a normalized kernel result is Promise-backed. This
checks the form of the result, so a settled Promise still returns `true`.
For raw host inputs, use [`import()`](#import).

#### `returnOperationResult()`

`cascada.returnOperationResult(ctx, result)`

Exposes the completed result of a distinct higher-level operation. Ready
values return synchronously. A pending result gets a Promise that also
rejects if the execution fails before settlement. Use this once for work
the caller owns. When simply forwarding an existing public operation, return
its result directly.

#### `failExecution()`

`cascada.failExecution(ctx, reason)`

Records and throws the execution's first `FatalError`. The execution reports
it once, rejects outstanding operation results and refuses further work.
Subsequent failures throw the same error. Use this for fatal defects.
Recoverable language failures use [`createPoisonError()`](#createpoisonerror)
or [`validationError()`](#validationerror).

See the [integration contract](docs/integration.md) for the complete rules
on receiving values, handling errors and composing operations.
