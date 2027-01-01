# Runtime contract

This document defines the observable contract of Cascada Kernel. Implementation details live in [`import-processing.md`](import-processing.md), [`counters-implementation.md`](counters-implementation.md), and [`work-bounds.md`](work-bounds.md).

`ContextChain(initialValue, operationContext, mutationAccessTree = undefined)` accepts a compiler-owned tree of static access prefixes and `{}` endpoints. Omission means no requests; `{}` requests only the root. The kernel preserves the input and filters named original placements into context-local registered external scope records, including requested nested native scopes, pruning non-external endpoints without searching managed subtrees. The compiler contract is defined in [integration.md](integration.md#compiler-construction-of-the-mutation-access-tree).

Logical Arrays use the [rewrite contract](data-limitations.md#logical-arrays). See the [live API and compiler transition](integration.md#array-modes) for the incumbent signatures.

The accepted hierarchical external design orders conflicting ancestor/descendant scopes while siblings overlap. Mixed entry remains valid, while managed bang scopes exclude canonical registered mutable external locations. Inert aliases elsewhere do not forbid controlled managed writes; native managed receiver preparation still rejects registered mutable identities. Native-suffix entry captures its enclosing static scope without consuming the suffix; contained commands perform validation. These contracts are defined in [external-context-ordering.md](external-context-ordering.md). Mutable resource selection and entry use static source paths; actual operations retain their source-staticness facts independently of the constructor tree. Dynamic managed and observation-only external paths remain supported.

## Values

The runtime recognizes these value categories:

- **Primitive:** `null`, `undefined`, strings, numbers, booleans, symbols, and
  bigints.
- **Promise:** a supported thenable consumed for availability after preserving
  Error, Function, and admitted-category semantics.
- **Error value:** a recoverable `PoisonError` or `CompoundPoisonError`, both
  synchronously recognizable ordinary non-thenable Errors. A returned or fulfilled
  native Error is healthy exact data; a host throw or rejection is contextualized
  at its causal boundary. Fatal `FatalError` is excluded from language data.
- **Managed value:** an Array, record, managed class instance, or internal
  `ArrayView`. Managed values have traversable language properties.
- **External value:** any other non-null non-Promise object. It retains exact
  identity but has no traversable language properties.
- **Function:** stored as terminal data and executable only in a supported call
  position.

A successful non-Promise language-data result must be safe under native Promise
resolution. Assignment and Promise-backed publication reject an ordinary
callable own `then` placement as `PropertyValidation`. Completed managed mutation
uses the same placement-value rule with `InvalidManagedReceiver` and rejects
newly encountered stored thenables without subscribing. It does not rescan
admitted identities' hidden properties or prototype chains. Managed-class
declaration and snapshot adoption reject callable or accessor `then` on the
retained prototype chain, which must remain safe and stable. Any replacement
prototype chosen before admission must independently satisfy that contract.
Installing unsafe native `then` outside language placements is unsupported.
Standard prototypes remain stable. Exact
Functions and external identities used as successful non-Promise values must
have a stable native `then` lookup that safely yields a non-callable value from
first use onward; read-only-after-admission alone is insufficient. Unsafe exact
values are outside the host contract, without recurring probes or an extra
result wrapper. Non-callable data `then` remains ordinary, and hidden properties
do not become language placements. These source restrictions preserve sequential
equivalence across ready and pending native Promise transport.

Prototype methods on managed class instances are outside the language-property
surface.

Language-visible object properties are own enumerable string-keyed data
properties. Own accessors, non-enumerables, inherited properties, Symbols,
and prototypes are outside the graph and are never invoked by graph access. Arrays
instead expose canonical Array-index strings and the special `length`
property; other string properties are outside their language surface and
cannot be assigned or deleted through Cascada.

Managed COW, exact class-prototype preservation, and managed-record and
managed-class methods are implemented. Construction remains outside the
runtime. Invocation is defined in [`run.md`](run.md) and
[`managed-invocation.md`](managed-invocation.md).

## Chain roots

An `Execution` owns the graph metadata, property versions, and external identity
facts shared by related Chains. Supported thenables own their subscriptions,
settlement, and FIFO delivery. Each constructor and operation receives an operation
context `{ execution, errorContext }`; its execution must match the Chain, while
its error context identifies that operation's source.

This Chain/context pairing is trusted kernel integration control supplied by the
higher runtime, even though the package exports the kernel surface. A malformed
root integration call may throw an ordinary JavaScript programming error. A
cross-execution binding or new operation through a closed entered Chain remains
fatal before graph access. Script data cannot supply these control facts; a
separate general host-facing facade would validate its own invocation before
calling the kernel rather than adding another kernel execution path.

Every public path operation receives a `Chain`. Its private `_state.value`
property is the mutable root location. The holder itself is runtime state, not
language data; other `Chain` fields are never walked, copied, indexed, marked,
or validated by the kernel.

An empty path targets `_state.value`. This stable parent/key location lets a
root Promise use the same Promise-version machinery as any nested property. A
pending initial root establishes that Promise version and registers its resolver with the
initialization operation context in the continuation closure; later operations
reuse the captured version rather than becoming its source.

Assignment and deletion acknowledge issuance with `undefined` on every recoverable path. Observe causal failure through publication. Values are
observed through `lookupPath`, `export`, `hasError`, `getErrors`, and the
restricted standard-method [`run`](run.md) operation.

## Program order

The only Array exception to all-ready execution is [actual output overflow](data-limitations.md#array-capacity). Preserve earlier deliveries, started actions and committed independent sibling writes. Apply a current proof before the next dependent effect. Keep each issued version's outstanding dependency through capture, even inside another owner.

Operations on one `Chain` are issued sequentially without awaiting between
calls. Each operation:

1. runs its synchronous prefix immediately;
2. commits every synchronous change;
3. registers all continuations needed at its current program position; and
4. returns before unresolved data is available.

Native Promises with standard behavior and supported ordered custom thenables
provide their own settlement, subscriptions, FIFO delivery, and chaining. Each
required Cascada continuation subscribes through the common helper at its
program position. Its closure carries the registering operation context, which a
causal boundary uses when it creates a new failure. An already-ready custom
thenable may invoke the continuation synchronously, and Cascada preserves that
synchronous progress. A later ready subscription cannot overtake an earlier
registered callback still awaiting delivery. A callback delivered before its
own subscription returns lets its throw escape that call. A callback delivered
after its subscription returned pending rejects its own chain on failure. A
subscription may synchronously invoke only its newly supplied callback; older
callbacks must be delivered separately while preserving FIFO. A
pending subscription returns the chain supplied by the source. Only such a
pending returned chain participates in aggregate waits, protection lifetimes,
or outward fatal-result delivery. The kernel keeps no captured callable, thenability cache, canonical
Promise, first-settlement record, subscriber queue, Promise-species path, or
thenable-cycle mechanism. A supported custom thenable supplies a final,
non-thenable fulfillment value and owns nested assimilation. Later consumers
preserve an already contextualized Error.

The `then` call is a trusted scheduling protocol, not a general host callback;
its body may re-enter Cascada only through the supplied continuation. Raw input
recognition still preserves Error, Function, and fixed admitted-category
semantics before it reads `then`.

The first ordinary property read normalizes a newly reached placement. A ready
outcome uses direct storage where writable, or the existing fixed overlay where
physical storage must be preserved. Only pending work creates a changing Promise version.
Indexing and remapping read these logical versions without a separate resolver
installation path. Validation that forbids retained thenables inspects the
logical data without consuming it.

The returned transition result is the readiness test. A transition consumes any
further possible thenable before returning. Therefore, after Error, Function,
and fixed admitted-category precedence, a thenable remaining in this trusted
result position is actually pending. Callback execution and writes into versions, aggregate slots, receivers, or query state
are semantic effects, not readiness flags. The runtime adds no separate
callback-ran or backwrite-observed state.

Readiness is scoped to the required dependency. A path that has selected its
target does not acquire prefix protection because the target operation returns
an independent pending result; completed receiver publication or source capture
likewise has no lifetime to extend. Retain one path-local `pathSelectionComplete`
fact, set immediately before invoking the selected target operation, or reuse a
retained selected target with exactly that meaning. It identifies the owner of
pending work rather than callback execution or result readiness. Before a
subscription can invoke its callback synchronously, initialize callback-visible
staging, captured versions, and publication required regardless of readiness.
Install pending-only gates, Promise versions, leases, and registrations after
the subscription returns pending and before the issuing stack returns.
Run-to-completion excludes asynchronous delivery in that interval. Semantic
entry protection still precedes `onEntered` regardless of its result readiness.

Every consumer of a Promise-backed property registers through that property's
captured Promise version, so its synchronous continuation observes all earlier
consumers and none issued later.

An operation describes the state at its own issue position. A later overwrite,
deletion, or copy-on-write transition cannot change the result captured by an
earlier observation. A continuation for a property version that is no longer
live may finish privately but cannot write into the replacement property.

Runtime operations are ordinary functions, not `async` functions. An
observation returns a direct result when its answer is available synchronously
and a Promise only when resolution or settlement is required.

## Ownership

Every published managed container has complete incoming placements. A write preserves imported storage, independently held placements, read leases, recovery dependencies, and off-path aliases. COW decisions derive from those current facts; there is no permanent sharing flag.

`lookupPath` returns an immediate handoff. Receive it in a Chain, assignment, call, or export before an intervening command. Pending captures protect their delivered value before later source writers; fresh ready outputs use a brief delivery lease. Source-held ready lookups need no extra lease. See [managed-value reception](integration.md#managed-value-reception-and-delivery).

Removing a placement or releasing a lease reconsiders the affected region. A node remains live only through a root holder, an independent retained use, or a path from one; internal cycle edges do not keep a detached component live. Retirement removes reverse references and optional indexes, preserving authoritative forward state for supported re-entry. Root clearing is an ordinary placement replacement, with no separate disposal API.

Non-extensible managed data must enter through import. Its imported ownership,
rather than its physical shape, causes copy-on-write.

## Copy-on-write

Mutation through a protected branch shallow-copies each node on the target path. Reused off-path children acquire the copy's placements, and Promise-backed properties receive independent versions at the copy's program position. Assignment protects its captured right-hand value before changing the destination: `x.self = x` links old `x` into the successor, rather than creating a new self-cycle. Native managed methods retain ordinary JavaScript alias semantics inside their fully isolated receiver.

The copy contains only language-visible keys:

- arrays, including subclasses and cross-realm arrays, become local ordinary
  arrays with the same length and enumerable indexed keys;
- records and managed class instances retain their admitted prototype,
  including cross-realm and null prototypes;
- holes in sparse arrays remain holes; and
- runtime metadata is never copied as language data.

Records and Arrays default to managed; class instances default to external.
`externalState` and `managedState` declare identity overrides, while
`managedStateClass` declares exact class prototypes for later admission.
Declarations neither modify nor admit values. First admission fixes an
identity's category and prototype permanently. See
[`data-classes.md`](data-classes.md).

Structural classification is required work. Failed host reflection produces
poison at the consuming boundary and leaves the identity unadmitted; it cannot
silently select the external category. Explicit external declarations bypass
structural inspection. A fatal established during execution-bound reflection
still wins. Declaration thenability recognition is contextless and direct: it
preserves Error values, rejects callable thenables with `DeclarationValidation`,
and returns `DeclarationReflectionFailed` poison when required inspection fails.
These diagnostics initially lack a source; their receiving runtime operation
supplies it. Internal defects throw `FatalError`. Declarations create no
execution state, thenability cache, Promise, or synthetic thenable.

Arrays without an explicit external identity declaration retain their managed
path regardless of realm or subclass; their subclass prototypes and methods
are deliberately normalized away.
External classes, declared external records/Arrays, and native internal-slot
objects are identity leaves. The graph does not traverse, index, or copy their
state. Path operations and `run` enter native state through its ordered external
boundary; mutable property results are detached managed snapshots.
Managed-class export creates
an independent metadata-free object with the admitted prototype without
invoking its constructor.

Imported attribution remains attached to retained imported children. Newly
copied path nodes are language-owned. If the copied source was already
ref-indexed, the copy receives counters reconstructed from its own logical
properties rather than cloned totals or parent links.

## Imported data

Every host-provided root must pass through:

```js
runtime.import(value, operationContext)
```

`operationContext` carries the execution and source-error information as trusted
compiler/runtime control state. A malformed root integration call produces an
ordinary JavaScript programming error without constructing a contextless fatal
outcome. A defect escaping work under a valid operation context enters its fatal
guard normally. Chain/execution mismatch remains fatal before graph access.

For a ready root, including a custom thenable consumed synchronously, import
returns its admitted logical value after one transactional synchronous walk.
For an actually pending Promise root, one operation Promise performs the same
work on fulfillment before exposing the result; a raw rejection is
contextualized to the import operation.

Import:

- records origin and protects newly imported managed storage from mutation;
- reuses already prepared managed identities without changing their value, identity, origin, or pending producers; cached re-entry restores retired relationships from maintained forward state, and method-result preparation stops at prepared references after its direct boundary checks;
- consumes nested possible Promises and retains continuations only for returned pending work; and
- does not build subtree counters.

Newly reached host objects receive external metadata recording their admitted
category and origin. Ordinary import traverses only new managed identities and stops at
external identities, Functions, and Errors. A nested native Error remains healthy
exact data. Failed container enumeration leaves that identity unadmitted and
reuses its poison within the preparation. A failed placement descriptor instead
installs fixed poison at that key, with no unknown physical edge; successfully
captured siblings still commit. A nested pending Promise property is not replaced: its Promise version keeps the logical value
while imported storage retains the Promise. A synchronously consumed custom
thenable likewise remains physical host data, but its final value uses a fixed
overlay rather than a Promise version. Frozen imported managed data
therefore follows the same path as writable imported managed data.

Synchronous custom delivery reuses the segment's staging walk and identity map.
Each preparation container has one staged/published/discarded delivery authority. Publication
commits its incoming occurrences, logical versions, and preparation completion.
Discarded initialization performs no later destination work; published versions
still settle after detachment. A subscription cannot drain older callbacks or
start a competing initialization. Current synchronous delivery shares the staged
identity walk; later delivery starts a new segment.
Commit performs no further discovery or subscription. Initial relationships use
final private storage or captured host entries, without duplicate edge buffers;
ready-only construction needs no delivery authority.
Release staging collections after commit or discard, keeping observed reactions
handled without cancelling their source. Later delivery starts a new segment.
Initial external-tree discovery instead follows original inputs and staged
admission facts. Every Promise or thenable stops discovery, even when ordinary
import delivers it synchronously. Discovery neither subscribes nor commits early;
later delivery creates no tree leaves.

External code must not mutate an imported graph after import. Native code must
receive traversable Cascada data through `export`, not through a direct runtime
identity.

## Managed identity revision

The [managed identity contract](data-limitations.md#managed-identity) is write-based. Every command publication separates the affected identity, even an equal-value write. Only commands that publish nothing are no-ops. Protection and representation copies inherit their captured identity; fresh results stay distinct. Prepared managed method results preserve their existing identity and pending producers. Entry preserves contained command publications, which cannot cancel by restoring old contents.

Searches and export use shared identity, immutable lineage separation, and settled publication outcomes, with no correlated evidence, evidence sharing, or cyclic proof solver. Unrelated lineages compare unequal immediately. Assembly waits only to fix the equality partition among its captured keys. A required pending publication, including its prerequisite validation, may delay identity comparison; an overwritten pending value is not awaited to compare old and new contents. Same-value writes separate aliases for searches and export. The semantic boundary determines the committed effect after restoration or fallback, independently of its returned result; shared completion settles identity before exposing readiness. Method-result preparation stops at prepared managed references after its direct boundary checks, with no validation copies or completion verdicts. The [runtime evolution plan](runtime-evolution-plan.md#production-cutover) records the integration and validation.

## Cycles

Runtime-owned and imported graphs may both be cyclic. Ref-index construction
cuts DFS back edges from its projection. A later edge entering an indexed
container is cut exactly when the maintained reverse-parent graph shows that it
would close a cycle.

- Finite lookup and mutation paths follow the raw value.
- Ref-indexing contributes one `frontierCount` and installs no reverse parent
  edge through the cut, then indexes its target as an independent component.
- `hasError` and `getErrors` report only ordinary Errors, including those
  reached beyond a cut through that component's counters.
- `export` reconstructs aliases and cycles in metadata-free output.

Replacing or deleting a selected property removes that placement's cut.
Copy-on-write reconstructs placement state instead of copying cuts blindly.
See [`cycles-as-data.md`](cycles-as-data.md).

## Path rules

Every path is a complete target path. The final segment is the target property;
every preceding segment is required.

When a required intermediate is:

- a language Error, the same contextualized occurrence is propagated;
- missing, `null`, `undefined`, or primitive, a path-access Error is produced;
- a Promise, the operation registers at that property's program position and
    continues from the state captured by its Promise version; or
- traversable, traversal continues.

An ordinary mutation installs a new path failure at its first broken intermediate unless a reached broader scope or the bounded Array rule below owns it. Repair preserves failed selection. An observation returns its Error.

The final target has operation-specific behavior:

| Target state | Assignment | Deletion | Lookup | Export | `hasError` | `getErrors` |
| --- | --- | --- | --- | --- | --- | --- |
| Missing | Create it within the permitted extent | No-op | `undefined` | `undefined` | `false` | `null` |
| Primitive, `null`, or healthy native Error | Replace it | Delete it | Return it | Return it | `false` | `null` |
| Poison | Replace it | Delete it | Return it | Return it | `true` | `error` |
| Tracked | Replace it | Delete it | Return it | Copy, one Error, or combined Errors | Query branch | Query branch |

An empty assignment path replaces the root. An empty deletion path replaces
the root with `null`.

Deleting an array index removes the own property and preserves array length.

A logical Array uses [bounded assignment](array-scatter-assignment.md). `a.resize!(6)` followed by `a[5] = x` fills a hole. Appending uses `a.push!(x)`. Array `length` is read-only. Assignment to a known non-index name or a definite indexed miss records a rejection on the reached Array. Deleting `length` or any method also records a rejection. A broken prefix beyond the end never creates a slot. In range it can flag a hole. An ordinary failed final assignment key gives present Error cells at possible destinations and a rejection when it could miss. These are separate writes for identity purposes even if the same leaf was already reported. A skipped mutation adds one rejection alone. Rejections stay through receiver edits, including a drain. They reach whole queries, native export and terminal loop reporting. Only shallow Array repair, successful `resize!(0)` or replacement clears them. A fresh data selection omits the source's rejections. [Scope and structural effects](error-handling.md#managed-structural-effects)

## Property writes

A missing eligible target key is created as an own enumerable, writable, configurable
data property. This applies to `__proto__`, so the inherited legacy setter is
never invoked and the object's prototype is unchanged.

An accessor or non-enumerable property is logically absent. Final assignment
materializes an ordinary runtime-owned container and creates a placement that
shadows it; final deletion is a no-op. Traversal through it produces the same
path Error as any other missing segment. No getter or setter runs.

A physical restriction such as non-writability, non-configurability,
non-extensibility, or blocked Array length change causes the mutation path to
materialize ordinary writable storage before committing. It is not a language
failure. If the selected representation still cannot perform a preflighted
commit, the violated runtime invariant is fatal.

Managed storage may use a host-supplied Proxy under the
[managed-storage contract](data-limitations.md#proxies-in-managed-storage).
Each primitive write, definition, or deletion implements the requested operation
on success and leaves the represented graph unchanged on failure. Storage work
precedes placement-version and refcount commit. This is a trusted restriction,
without Proxy detection or inverse trap replay. The enclosing managed mutation protects its baseline and discards failed working changes; external mutation retains completed native effects.

## Placement versions

A placement version retains a logical value separately from physical storage.
A Promise version is created when consumption of a thenable remains pending.
Its `promiseBacked` discriminator stays true after settlement; its `value` may
already be ready. A fixed placement version retains a ready logical value over
unchanged physical storage, such as placement poison or the result
of synchronous thenable consumption. Both use the same parent-key map.

A version may update a placement only while it is the exact version installed
there. Publication before installation or after detachment updates only the
captured version's logical value. Validation, admission, and required retention
still run; the restriction concerns placement writeback and its refcount edge.
Initial publication commits the current staged value through the ordinary
property transition, retaining a Promise version or fixed placement version
only where required. The staged value may still be pending.

This installation-identity rule covers synchronous preparation, live settlement,
and settlement after replacement without another lifecycle flag. Import also
retains its transaction staging: admission and initial placement installation
must commit together after validation of the imported graph.

One Promise version represents one placement at one program position.
Assigning the same pending Promise again, copying the property, or retaining it
in a distinct ArrayView creates a new Promise version at that operation's FIFO position.
ArrayViews may still share the property's physical backing slot. A custom
thenable consumed synchronously publishes its final value directly in
runtime-owned storage. Imported storage remains physically unchanged and uses a
fixed placement version for that final value; neither case installs a Promise version.

The Promise version's `value` field is the property version's authoritative logical
value. Its first resolver's continuation closure captures the import operation
context and policy. The source Promise, identity metadata, Chain, and placement versions
store no attribution. On settlement the Promise version receives the logical
value; a resulting Error carries its own context and kind. Later continuations
use FIFO readiness and read that published value instead of reinterpreting the
raw settlement payload. A live runtime-owned version normally
writes through to its physical property. If writeback reflection fails, its
Error remains logical in the Promise version and the previous physical value is preserved,
whether it is still a Promise or was published by an earlier transition. An
imported pending version always preserves the external Promise.

A fork subscribes to the source Promise version through the common FIFO continuation path
and reads that Promise version at the fork position. Retained ArrayView properties have
distinct versions even when they share a physical backing slot, so their logical
edges and later operations remain independent.

A later overwrite or deletion detaches the live overlay. A detached Promise version keeps
its current value; resolvers already registered for that property version
continue against it and cannot affect a replacement property. The Promise version stores
no source Promise, parent, key, import context, or import policy.

## Errors and fatal failures

Normalized kernel results have shape `T | PoisonError | Promise<T | PoisonError>`. Ordinary Errors safely fulfill Promises. The separate immutable non-Error `PoisonedValue` stores one `.error` and supplies sync-first rejection only for expression transport. Native await rejects with that ordinary Error; returning the Error from a rejection handler can fulfill successfully. Its `then` returns itself without a callable rejection handler, otherwise directly returns the handler result and lets throws escape. `FatalError` remains non-thenable and never enters language data.

The causal runtime implementation uses one private exact-action escape marker between physical host reflection and its owning query/import/export/mutation boundary. Its consumer catches only that marker; native intrinsics running runtime remap logic do not turn internal defects into recoverable Errors. `continueOperation` and `continueGraphTransition` share guarded continuation registration; the latter also owns the receiving graph transition. `receiveValue`, property-version advancement, and `collectInputs` use these helpers. `prepareInputs` composes complete collection with the clean-input requirement. Each causal recovery runs inside the semantic continuation it protects, before an exact external escape can reach the fatal envelope. Export shares capture and one semantic Error accumulator across all required roots. See [trusted integration](integration.md) for composition and the single outward-result boundary.

A raw failure is contextualized under the [Error contract](data-limitations.md#errors).
`PoisonError` stores its opaque `errorContext` and stable `kind`; a wrapped host
failure is retained in `cause`. An existing contextual Error propagates unchanged.
A poison leaf with no source acquires its consuming operation's context without
modifying the original diagnostic. Existing causes remain exact; a causeless
diagnostic becomes the contextualized leaf's cause for deduplication. Compounds
fill only missing leaf sources and retain the common-source summary rule.
Separate introductions may construct distinct immutable wrappers, including within
one preparation. Collection deduplicates matching raw cause, source context and kind;
physical wrapper identity is not a cross-construction guarantee. Source attribution
follows the [reporting contract](data-limitations.md#deterministic-error-reporting),
including its first-actual-preparation exception for imports. The public `ERROR_KIND`
object defines the shared Cascada failure-kind vocabulary.

Runtime construction uses shared factories. Semantic recognition first establishes native
Error identity with `Error.isError`, then uses ordinary `instanceof` inheritance. This avoids
prototype traversal for arbitrary non-Error Proxies; standard Error prototype chains must remain
unmodified. Trusted factories receive the authoritative kind and source directly rather
than revalidating trusted internal calls. The programming API adds no token or registry to defend against deliberate direct
construction, subclassing, or prototype mutation. Each factory-produced Error is frozen;
compound child arrays are copied and frozen first, and arbitrary cause properties are not
copied into a wrapper. Precise predicates distinguish poison, `FatalError`,
and an unclassified native Error before ordinary thenability recognition. Kernel Errors
expose only `name`, unformatted `message`, opaque `errorContext`, optional exact
`cause`, poison `kind`, and compound-only `.errors`; source presentation belongs
to a separate higher-runtime diagnostic view.

The `combineErrors(errors)` factory expands direct compound inputs to their already-flat
children and shares collection-local raw-cause/source-context/kind deduplication
with `getErrors`. An input compound representing the complete collection returns
unchanged; otherwise a sole distinct leaf returns unchanged
and several leaves require a new compound. Its constructor trusts and freezes the finalized
leaf-only `.errors` array; the factory freezes the complete compound. Recursive
flattening is unnecessary. The compound message is always `Multiple Errors`, and its
`errorContext` is the common leaf context only when every leaf has that same opaque
handle or value, otherwise `undefined`. Its kind is the common leaf kind or `Multiple`.
Callers supply neither an aggregate message nor a context; leaves retain their exact
source, kind, cause and message. Collected child order is temporarily unspecified.
Different contexts or kinds remain distinct; the import-source exception can therefore
affect deduplication and compound diagnostics under the
[reporting contract](data-limitations.md#deterministic-error-reporting).
Existing contextualized Errors propagate by reference. No persistent Error cache
or cross-construction wrapper identity is required.

Synchronous failures from supported user code and exact reflection hooks become
language Errors at those boundaries. One narrow external-boundary helper catches
only the exact action, checks fatal state, and preserves or contextualizes its
outcome; the owning semantic boundary then applies the graph effect. Adjacent
runtime work remains outside that catch and is fatal. Explicit conservative
probes are different: their local catch returns only the specified opaque or
validation outcome and never constructs poison or hides execution fatality.
A language-outcome transition preserves poison only when its contract admits a
language Error. A poison escaping cleanup, scheduling, bookkeeping, or another
fatal-on-escape transition is a fatal trusted-contract violation.
A direct poison result, throw or rejection means its boundary failed. A mutating
boundary applies its receiver-failure effect in those cases. Returning or
fulfilling with an ordinary native Error succeeds as exact opaque external data.
Supported external code must not synchronously re-enter the same execution. The
outer transition has not yet published an ordering point, so attempted
same-execution re-entry is a fatal host-contract violation. A separate execution
may start immediately. Compiler-controlled script calls and recursion are
internal work rather than external actions.

A raw data-Promise rejection is contextualized once in the first import,
Promise version, validation, or publication continuation already required by its causal
boundary. That continuation closure captures the context and kind until it runs.
Later native Promise propagation preserves that exact Error, while graph
consumers use FIFO readiness and read the earlier Promise version publication. No
attribution is persisted on the source Promise or metadata, and no forwarding
Promise exists only to attach it.

Internal failures become `FatalError`, retain the owning operation's context,
and are reported once by each execution they close. They are never admitted or
queried as language data. A
`FatalError` physically received by return, fulfillment, throw, rejection, or
graph traversal is submitted to the current execution before success handling.
Continuation failures, invariant violations, and rejected internal aggregate
waits follow this path. `FatalError` has no callable `then` under the supported
stable standard Error prototype contract; the runtime does not harden shared
Error prototypes against deliberate modification.

[`error-handling.md`](error-handling.md) is authoritative for the fatal lifecycle,
operation-result delivery, reporter behavior, Error surface, and Promise ownership.
The runtime consequences are deliberately small:

- One private nullable `fatalError` slot is both an execution's live/failed fact
  and its authoritative first fatal outcome. Fatal commit stores it, rejects and
  clears only the outward operation results currently pending, and then invokes the
  execution's captured reporter as best-effort notification. It walks no task,
  owner, gate, phase, aggregate, or internal wait and creates no asynchronous
  global throw. The public query is a read-only class getter over the private
  state. Deliberate property redefinition or prototype replacement of this
  trusted control object is unsupported.
- Public entry throws an already-stored fatal synchronously. A transition that
  detects a new fatal submits and propagates it; a later continuation that merely
  observes failed execution returns. Checks occur only at public entry, common
  continuation resumption, external-boundary exit, and scheduler dispatch. Synchronous
  JavaScript is not interrupted, and source Promises are neither cancelled nor
  awaited by shutdown.
- Every ready operation result stays direct. Only an actually pending direct result
  receives one outward wrapper and removable fatal-reject action. Normal
  outward settlement unregisters it before delivery. Internal source settlement
  only queues that transition, so a fatal committed before it runs rejects the
  still-pending wrapper; once it runs, later fatality cannot alter the delivered
  result. Fatal commit also rejects when the ordinary dependency never settles.
  The native outward Promise executor owns bridge-subscription failure, so no
  rejected wrapper is lost before it can be returned. Constructors instead use
  public entry and the common host/subscription checks, with no outward wrapper.
  There is no shared fatal Promise, result history,
  root-only special case, final return check, execution-idle counter, or
  quiescence barrier. Cascada calls the documented public API; each kernel
  operation owns its pending result. Guarded composition helpers register none.
  A higher-runtime operation with additional required work owns its separate
  final completion, and aliases delegate an existing result unchanged. No
  dynamic public/internal mode is passed into a graph operation.
- A direct result remains pending for all boundary processing and publication
  that can still change the operation's specified outcome. Fire-and-register
  returns are issuance outcomes whose gates order later dependent operations;
  nested result Promises and short-circuited siblings are independent once they
  cannot change that outcome. Script completion uses common export before the
  outward wrapper, so reachable nested availability and Error collection remain
  in the final result. A late fatal from independent work is stored and reported
  but cannot revise an already delivered result.
- Operation owners remain local open/closed facts for finishing one live
  operation and releasing its operation-only resources. They are never registered
  with the execution. If fatality makes a gate, phase, or aggregate unobservable,
  it may remain pending; any still-pending outward result fails independently.
- A `FatalError` may close and report independently in another execution. Every
  execution failure commits through execution-bound `failExecution`.
  Contextless declarations return source-less poison for validation or
  inspection failure; reception supplies the consuming operation's source.
  An internal configuration defect throws `FatalError`
  without creating an execution; a receiving execution fails normally.

## Operations

### `assignPath(chain, path, value, operationContext, mutationScopeDepth = path.length)`

Use the issued target and payload. Consume synchronous delivery directly and publish a Promise version only for remaining pending work. Preserve COW, validation and index maintenance. A ready failure and a deferred failure both publish at their causal boundary. Return `undefined` on issuance, including recoverable failure. Ordinary Error assignment stores data.

### `deletePath(chain, path, operationContext, mutationScopeDepth = path.length)`

Delete the target or replace the root with `null` for an empty path. Preserve missing-target no-ops, index maintenance and the same `undefined` acknowledgement. Deleting Array `length` or a supported method publishes a non-blocking `PropertyValidation` rejection. Deleting any other non-index name leaves the Array unchanged. Records retain ordinary deletion.

### `lookupPath(chain, path, operationContext)`

Extracts the value captured at the path under the immediate-handoff contract above. The result is synchronous unless path resolution crosses a Promise.

### `lookupPathForExpression(chain, path, operationContext)`

Define `ExpressionValue` as `string | number | boolean | bigint`. Reuse ordinary path observation and return `ExpressionValue | PoisonedValue | Promise<ExpressionValue>`. Accept String, Number, Boolean, and BigInt primitives. Preserve an existing Error and convert it at the outward expression boundary; otherwise null, undefined, a Symbol, or a non-primitive produces `InvalidExpressionValue` at this operation without coercion, deep export, descendant inspection, or source mutation. An absent final placement therefore produces InvalidExpressionValue; ordinary lookupPath still returns undefined. Pending failure rejects directly with an ordinary Error without creating a PoisonedValue, and ready failure returns its non-Error PoisonedValue container. Required processing precedes final settlement. The compiler selects this API for all graph results entering primitive expressions. BigInt stays exact. Cascada owns expression implementation and operator semantics. This is the only Chain operation returning a ready PoisonedValue.

Forward the [captured use](array-typed-thenables.md#native-promise-handoff) with the exact delivery, including the selected original failures, successful domain and permission. A trusted filter receives failed input before generic propagation. A checked literal can supply a default before exact collection. A later validation failure after success is ordinary. Keep graph and expression failure transport separate.

### `run(chain, path, method, args, operationContext, { mutationScopeDepth, repair })`

Invokes a supported operation through one common lifecycle after classifying
the receiver. `args` contains the ordered explicit arguments.
`mutationScopeDepth` is absent or `undefined` for observation; otherwise it
selects mutation and identifies the `!` prefix. Mutation publishes through the
normal mutation path; observation preserves the receiver. See
[`run.md`](run.md) for dispatch, argument, ordering, and result contracts.
`repair` is an exact Boolean. `true` requires a mutation scope and performs
repair-and-call on the selected retained managed scope or external boundary.

Apply [scope transitions](error-handling.md#scope-transitions). Discard failed private writes, publish prescribed Array recovery and any required outer failure atomically. An independent result failure preserves a successful mutation. On a veto publish one Array rejection and fail the direct method result. On required failed preparation of a host mutation block that scope. A method result left unused requires explicit `!` in Cascada. Entry and command sequences retain their independent effects.

### `repairPath(chain, path, operationContext)`

Preflight selection, authority and required publication. Failure preserves status and returns the causal Error. On success clear selected own status and apply [shallow repair](error-handling.md#repair-ordering) to the captured baseline, possibly pending. Return `undefined` at ordered commitment even when ordinary Error data remains. Such data can still block repair-and-call. On Arrays clear receiver rejections and preserve every existing position. If unplaced loss survives and a slot is free, append its combined Error as one ordinary payload and consume that loss. At capacity retain all the unplaced evidence until a later edit or explicit repair. Clear canonical external own poison under ordinary metadata ordering without native access. Preserve descendants and older captures. A rejected context import grants no authority.

Registered external scopes may be nested. Resolve native selection through static source provenance and the deepest relevant tree node, not a first-boundary-only rule. Canonical metadata queries and repair also accept computed keys. Repair creates no registration, identity transfer, or native rollback. See [scope transitions](error-handling.md#scope-transitions).

### `export(chain, path, operationContext)`

Collect all owed Errors, including unplaced and rejected contributions on every retained logical Array. Do not invoke a host consumer on failed export. A rejection alone supplies a terminal item on a full loop and never refuses Complete. In `ordered` all surviving unplaced loss and receiver rejections share [one terminal](array-scatter.md#one-terminal-report) after the indexed items. The extra item has `loop.structuralError = true` in every view. Indexed items always give false. The [view](array-iteration-views.md) controls traversal and `loopLength()` only.

Returns host-ready data for the branch captured at its issue position.

- Primitive and missing terminals return directly.
- One contextual language Error occurrence returns unchanged.
- A successful result is always a metadata-free deep copy preserving arrays,
  holes, own-key order, aliases, cycles, admitted prototypes, enumerable
  `__proto__`, and captured Promise-property values.
- A traversable branch starts one identity-aware boundary copy-or-collect walk
  immediately; export does not build a ref index, mark ownership, or pin.
- The first reachable Error disables further output allocation and writes, but
  traversal continues through every captured Promise so the result is complete.
- Several Errors return a `CompoundPoisonError`. Direct compounds expand to their
  invariant leaf arrays and raw-cause/source-context/kind equivalence is
  deduplicated. Different contexts or kinds remain distinct. Collection uses established
  producer contexts under the [reporting contract](data-limitations.md#deterministic-error-reporting);
  collected leaf order is temporarily unspecified.
- Cycle cuts alone do not prevent successful output.

The result is direct when complete synchronously and otherwise a Promise. A
pending export fulfills with its final single or combined ordinary Error.
Final native script delivery applies its explicit failure conversion after export. A synchronous reflection failure returns a contextual export Error. Other unexpected
traversal failures and rejected internal readiness become fatal `FatalError`.
Rejected data Promises retain the source boundary that introduced them.

### `hasError(chain, path, operationContext)`

**External metadata:** contextual metadata-only hasError/getErrors and repair permit computed canonical registered targets. Queries capture the ordered poison view. Valid repair unconditionally publishes an empty selected metadata subtree without waiting for earlier native poison outcomes it overwrites. Required selection and managed publication retain completion/Error reporting, failures preserve prior state, and actual native reservations remain active. Earlier captures keep their own versions and canonical bindings remain unchanged. The first valid registration remains valid; any later context claiming that identity fails its own import atomically before committing admission, topology or registrations. Rejected contexts add no poison or shared conflict state to earlier contexts. Collection of the original canonical location does not permit rebinding; registration membership needs no back-link that retains or resolves that location. Actual native access still requires static provenance and canonical authority, with live membership checks for retained noncanonical roots, intermediates and receivers after suspension. The [metadata protocol](external-context-ordering.md#poison-and-repair) defines these boundaries and their pending publication lifetimes.

Returns a Boolean indicating reachable poison or a recoverable failure to inspect the issue-time branch.

- A broken required prefix or existing path Error returns `true`.
- A missing or primitive terminal returns `false`.
- A positive indexed `errorCount` returns `true` immediately.
- A cut-free settled zero-error branch returns `false` once no required contextual external-scope observation remains.
- Otherwise a counter-fenced walk follows only subtrees with Promise, Error, or
  cycle-cut work.
- At an actual cycle cut, its independently indexed target resumes the same
  fenced traversal.

The operation never marks or pins the branch.

`hasError` completes as soon as one Error is proved. Promise versions already captured by its search still perform shared Promise version, publication, and ref-index settlement, but their closed query continuations do not inspect the values they reveal.

Supported user-controlled reflection failure creates operation-local
`QueryReflectionFailed` poison, which proves `true` just like reachable poison.
The query completes immediately without waiting for unrelated branches and without
poisoning the inspected graph. Ready and pending queries use the same Boolean
contract. Internal traversal, refcounting and indexing defects remain fatal.

At a mutable external scope, contextual queries consume ordered tree metadata without native reflection: collect own and descendant Errors at the selected subtree, including when its root owns poison. Strict-ancestor own poison blocks access; derived sibling summaries do not. A managed guard hides retained managed contents from traversal. The [collection rule](data-limitations.md#contextual-error-collection) also collects the selected canonical resource metadata alongside that guard. Preserve original null/single/compound results and captured query results after recursive repair.

An observation-only external root stays opaque. Selecting one of its properties
for `hasError` or `getErrors` reads and imports that value through the same boundary
as lookup, then queries the received graph. Root availability and required graph
work may suspend. Release the native source after reception; getter and import
poison retain their causal kind and source.

### `getErrors(chain, path, operationContext)`

After complete collection, returns null when no Error is found, the original Error when it already represents the complete collection, or a new CompoundPoisonError for a union not represented by any input. Deduplicate by raw cause, source-context identity, and kind through the common combination factory. Each retained leaf keeps its attribution. Collected child order is temporarily unspecified; compound diagnostics follow the reporting rules above, including the import-source exception. The result is direct when ready and otherwise a Promise fulfilling with that same null or ordinary Error. Finding Errors does not reject or create a PoisonedValue.

- A broken required prefix contributes its path-access Error.
- Missing and healthy primitive terminals return null.
- A counter-fenced walk prunes managed subtrees with no Promise, Error, or cycle-cut work; the contextual external-scope frontier remains independent of these summaries.
- At an actual cycle cut, its independently indexed target resumes the same walk; the cut itself contributes nothing.
- Promise waits recursively extend the captured issue-time frontier.
- Finalize once after all required collection: an empty collector returns null; nonempty collection uses the existing combineErrors factory without duplicate normalization or singleton compounds.

The operation never marks or pins the branch.

`getErrors` remains open until every Promise in its recursively captured frontier has been exhausted. Each query has independent operation-local state; the placement-version and refcount state it observes remains shared. Supported reflection failure on a user-controlled identity is the query's `QueryReflectionFailed` outcome, instead of a completed collection: a ready query returns that poison directly and a pending query fulfills with that ordinary Error. Failure of internal traversal, refcounting, or indexing is fatal; it closes the execution, and query continuations simply return at their fatal checks.

## Ref-index contract

Subtree counters are created lazily at the path value reached by `hasError` or
`getErrors`. Index presence means every raw-reachable traversable value is
indexed, including targets of cycle cuts. Construction captures logical property
versions and stages new counters, cuts, and reverse-edge additions through all
fallible reflection and normalization. Later synchronous subscriptions may
advance captured versions; discover those values before counting. Commit only a
complete region in one synchronous hook-free transition. A failed build leaves
existing indexes valid and publishes no partial descendant index.
Ordinary properties connect components through reverse child edges; pending
Promise placements and cycle cuts are propagation frontiers and install no
such edge. Initial DFS back edges and later cycle-closing publications become
cuts, so the reverse-parent projection remains acyclic. Export does not use
subtree counters.

Each indexed node stores `frontierCount` and `errorCount` as counts of immediate
contributing placements. The frontier summary combines pending-Promise and
cycle-cut reachability; a child containing both contributes once per parent key. An indexed child contributes
one per nonzero summary through each parent key. Later transitions propagate
zero/nonzero changes with exact local parent multiplicity, never descendant-path
multipliers. These summaries are bounded by immediate storage. A missing counter anywhere in an
indexed raw-reachable graph is a fatal invariant failure.

The complete implementation is specified in
[`counters-implementation.md`](counters-implementation.md).

## Language integration

The compiler and host layer must:

- wrap every host-provided root with `import(value, operationContext)`;
- immediately receive managed results through an owning placement, a call's lease, or independent export;
- retain values needed across subsequent commands in explicit holders and clear those holders at last use;
- send traversable output to native code only through `export`;
- evaluate assignment right-hand sides before mutating their destinations; and
- treat fatal kernel exceptions as fatal integration failures rather than
  language Error values.

The kernel relies on these rules instead of validating trusted data for aliases
or cycles.

Controlled Array methods consume only their declared logical inputs. Captured
intrinsics receive property-placement remaps, prepared scalars, or exact retained
payload in positions that store without inspection. The wrapper owns
classification, ownership, Promise versions, and bookkeeping. It never exposes
ArrayView backing or dispatches through custom Array properties or prototypes.
Controlled Array table lookup and trusted native String data-method lookup occur
during internal dispatch and invoke no application hook. Unsupported names and
modes fail without boundary-specific conversion or export. Common ownership
preparation precedes a mutation's receiver walk and an observation's receiver
wait; it may inspect fresh inputs and subscribe before rejection. A ready
observational rejection leaves arguments unconsumed. Rejection never waits for
unused arguments or collects their Errors. Record and managed-class
member reflection instead occurs once after their required inputs are clean.
Ordinary native calls instead export explicit arguments as one batch. Export
captures available state synchronously through exact Promise versions and uses
no source lease. Other pending preparation leases only identities it must read
again. One common invocation lifetime stops unused Array work after a local final
result without cancelling settlement needed by the still-live execution. An
execution-fatal resumption stops before settlement as well as Array work.

A managed-record or managed-class call exports every explicit argument and
captures its complete receiver graph. It resolves the method once after clean
preparation and invokes it on a fresh detached receiver copy in either mode.
Source protection ends after capture; a direct result Promise retains the native
working copy until required finalization, while a nested result Promise is
ordinary imported data. A mutation validates and admits the
completed receiver before publishing it through the ordinary transition. It
returns the published receiver for `this`; every other result is imported, and
common method-result import preserves their admission and relationships, with result delivery retaining them through direct reception.

A `sort` or `toSorted` comparator remains executable control outside the graph.
When comparison is possible, the wrapper exports every sortable value as one
dense snapshot, preserving aliases and cycles across calls, then sorts internal
placement records. The comparator may mutate or retain exported managed copies but
must treat exact Functions and external identities as read-only. It must return
a synchronous Number; an Error, Promise, or other result aborts sorting.
