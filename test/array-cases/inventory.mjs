// Reconstruct the file/line inventory from immutable Git blobs, even after
// removing the corresponding implementation and moving the private tests.
import assert from "node:assert/strict"
import { readFileSync, writeFileSync } from "node:fs"
import { tree, blobs } from "./sources.mjs"
import { revision, original } from "./evidence.mjs"

const mixed = {
    authority: /\b(?:scopeEvidence|receiverOwnsFailure|publicationEvidence|narrowScope|onTargetCaptured|targetCaptured|controlledArray|installPlacementGate|completePlacementGate|preflight|beforeWait|preserveReceiverBaseline)\b/,
    evidence: /\b(?:[a-zA-Z]*Evidence|certainPoison|inspectArrayRange|observeArrayCallInput|observeInputFailure|_pendingErrorEvidence|PendingFailure|wholeRange|inspectTextArray|visitArrayRange|captureJoinParts)\b/,
    capacity: /\b(?:MAX_ARRAY_LENGTH|MAX_COUNT|consumeArrayValue|isKnownOversizedArray|capacityError|projectCapacity\w*|ArrayCapacityExceeded|InvalidArrayLength|0xffffffff)\b/i,
    presence: /\b(?:placementPresent|resolvePlacementPresence|resolvePresentPlacement|visiblePlacement|knownObstruction|structuralFailure|blockedPlacement)\b/,
    shape: /\b(?:ArrayView|isArrayView|isLogicalArray|arrayRange|lengthState|arrayLength|arrayBacking|backingRecord|captureLayout|captureSequence|layoutAt|captureOrder|LayoutBuilder|LayoutRegion|readSequenceLayout|captureRangeBaseline|visitMembers|implicitRanges|publishRegionCount|indexRegionPoint)\b/,
    snapshot: /\b(?:receiverCapture|captureExternalValue|assembleExternalSnapshot|readySnapshotPlacement|snapshotWindows|consumeRegion|assembleCapturedGraph|ManagedCapture)\b/,
    modes: /\b(?:_mode|CHAIN_MODE|bindingMode|bindingContext|capturePath(?:Core)?|chainFromPlacement|firstDynamicSegment)\b/,
    issuer: /\b(?:OpenAppend|_openAppend|_appendOnly|appendOnly|mayPoisonScope|mayEmitMissingOutput|maximumCount|remainingCount|onSkip|appendMissingOutput|missingOutput|missingOutputMarkers|skippedCause)\b/,
    repair: /\b(?:repair|repairPath|ownFailure|poisonPath|IdentityPublication|inheritIdentity|advanceEntryIdentity|reserveEntryIdentity)\b/
}

const fields = {
    probes: /docs\/phase5-probes\/|\b(?:ReviewHistoryUses|reviewHistoryCounts|peakBacking|peakOwners)\b/,
    hooks: /\b(?:registerHooks|instrumentRuntime|normalizeModuleURL|runtimeTransform|traceRuntime)\b|(?:^|\/)src\/[\w-]+\.js\b|(?:\.\/|\/)runtime-transform\.js/,
    length: /\b(?:lengthNotificationCount|LengthState|__countLengthNode|captureWidth|widthInRange|LinkedWidth|fixedWidth|projectedCount|captureLength|minimumLength|maximumLength|lengthState|_nextLayoutSlot)\b|\.(?:widths|widthQuestions|lengthQuestions|blocks|cuts|readers|notifications|questions|lossQuestions|baseQuestions)\b/,
    storage: /\b(?:arrayRange|arrayBacking|ArrayView|arrayViews|backingRecord|implicitRanges|layoutAt|LayoutRegion|LayoutBuilder|captureOrder|captureSequence|selectSequenceLayout|readSequenceLayout|placementCounts|publishLayout|requireRegion|regionKey|captureInRange)\b|\.(?:backing|borrowed|region|fixedStorage|fixedSlots|fixedHead|fixedCoordinates|overrides|producers|arrayLength|origins|layoutSource|layoutChild|pendingPresence|fixedResult)\b/,
    status: /\b(?:ownFailure|placementPresent|resolvePlacementPresence|structuralFailure|structuralError|_pendingErrorEvidence|pendingErrorEvidence|arrayIndexEvidence|wholeArrayEvidence|inspectArrayRange|captureIdentity|outgoingPlacements|placementsInitialized|sourceVersion|versionAt)\b/,
    anchors: /(?:array-[a-z-]+|iterate|error-evidence|property-versions|captured-identity)\.js\b|\b(?:__countLengthNode|lengthNotificationCount|__countArray\w+|__recordLength\w+)\b/,
    interface: /\b(?:CHAIN_MODE|_mode|bindingMode|bindingContext|onSkip|appendMissingOutput|capturePath|mayEmitMissingOutput|mayPoisonScope|maximumCount|firstDynamicSegment)\b/
}

function filesAt(rev, pattern) {
    const files = tree(rev).filter(f => pattern.test(f.path))
    const contents = blobs(files)
    return Object.fromEntries(files.map(({ path, blob }) => {
        const lines = contents.get(blob)
        return [path, lines.at(-1) === "" ? lines.slice(0, -1) : lines]
    }))
}

function ranges(numbers) {
    const result = []
    for (const n of numbers) {
        const last = result.at(-1)
        if (last && last[1] + 1 === n) last[1]++
        else result.push([n, n])
    }
    return result.map(([a, b]) => a === b ? a : a + "–" + b).join(", ")
}

function scan(lines, keys) {
    const result = {}
    for (const [key, regex] of Object.entries(keys)) {
        const hits = lines.flatMap((line, i) => regex.test(line) ? [i + 1] : [])
        if (hits.length) result[key] = ranges(hits)
    }
    return result
}

export function dependencies(lines) {
    const found = []
    const text = lines.join("\n")
    // These are literal imports in the pinned tests, including inline child
    // scripts. Computed loader and fault targets have a separate hooks column.
    const statics = /\b(import|export)\s+([^'";]+?)\s+from\s+["'](?:\.\.?\/)+src\/([^'"]+)\.js["']/g
    const dynamic = /(?:(?:const|let|var)\s+(\{[^}]+\}|\w+)\s*=\s*(?:await\s+)?)?\bimport\(\s*["'](?:\.\.?\/)+src\/([^'"]+)\.js["']\s*\)/g
    function add(m, kind, imported, module) {
        if (module === "index") return
        const names = (imported ?? "").replace(/[{}]/g, "").split(",").filter(s => s.trim())
            .map(name => name.trim().split(/\s+(?:as\s+)?|:\s*/).at(-1))
        const start = text.slice(0, m.index).split("\n").length
        const end = start + m[0].split("\n").length - 1
        const namesPattern = new RegExp("\\b(?:" + names.join("|") + ")\\b")
        const tail = text.slice(m.index + m[0].length).split("\n")
        const reads = names.length ? tail.flatMap((line, i) => namesPattern.test(line) ? [end + i] : []) : []
        found.push({ module, kind, names, start, end, reads: ranges(reads) })
    }
    for (const m of text.matchAll(statics)) add(m, m[1], m[2], m[3])
    for (const m of text.matchAll(dynamic)) add(m, "dynamic", m[1], m[2])
    return found.sort((a, b) => a.start - b.start)
}

// Count operators independently of physical lines and switch dispatch.
// The sole generic comparison in run.js tests invocation of "constructor".
function methodSites(lines) {
    const comparisons = [], labels = [], calls = []
    const dispatch = lines.some(l => l.includes("switch (work.method)"))
    for (const [i, line] of lines.entries()) {
        for (const m of line.matchAll(/\bmethod\s*[!=]==\s*"([^"]+)"/g))
            if (m[1] !== "constructor") comparisons.push(i + 1)
        if (/\brun\(chain, \[\], "push",/.test(line)) calls.push(i + 1)
        if (dispatch) for (let n = line.match(/case "[^"]+":/g)?.length ?? 0; n; n--) labels.push(i + 1)
    }
    const distinct = [...new Set(comparisons)]
    return { operators: comparisons.length, lines: distinct.length, sites: ranges(distinct),
        labels: labels.length, cases: ranges([...new Set(labels)]), calls: ranges(calls) }
}

export function inventory() {
    const before = filesAt(original, /^src\/.*\.js$/)
    const now = filesAt(revision, /^(?:(?:src|test)\/.*\.m?js|docs\/phase5-probes\/(?:lifetime-overflow|lifetime-remaps|work-histories)\.mjs)$/)
    const sources = [], tests = []
    for (const [path, lines] of Object.entries(now)) {
        if (path.startsWith("src/")) {
            const name = path.replace("array-flat-evaluator", "array-flat-stream")
            assert.equal(lines.length, before[name].length, path)
            const changes = lines.flatMap((line, i) => line === before[name][i] ? [] : [i + 1])
            const methods = methodSites(lines)
            assert.deepEqual(methods, methodSites(before[name]))
            sources.push({ path, name, methods, length: lines.length, changes: ranges(changes), ...scan(lines, { count: /\bMAX_COUNT\b/, present: /\bplacementPresent\b/ }), hits: scan(lines, mixed) })
        } else {
            const imports = dependencies(lines)
            const hits = scan(lines, fields)
            if (path.startsWith("docs/")) Object.assign(hits, scan(lines, { probe: /METHOD|\br\.(?:assignPath|run)\(|\.\.?\/test\// }))
            if (imports.length || Object.keys(hits).length ||
                /(?:ownership-work|runtime-loaders|completed-work-retention|internal-stage-failure|trace-runtime)/.test(path))
                tests.push({ path, length: lines.length, imports, hits })
        }
    }
    assert.equal(sources.length, Object.keys(before).length)
    return { sources, tests }
}

const code = value => "`" + value.replaceAll("|", "\\|") + "`"
const describe = obj => Object.entries(obj).map(([key, lines]) => "**" + key + "** " + lines).join(" • ")

export function siteReport({ sources, tests }) {
    const changed = sources.filter(s => s.changes)
    const array = sources.filter(s => s.path.startsWith("src/array-"))
    const privateTests = tests.filter(t => t.imports.length)
    const explicit = sources.filter(s => s.methods.calls).map(s => code(s.path + ":" + s.methods.calls))
    const methods = sources.filter(s => s.methods.lines || s.methods.labels)
    const sum = (sources, field) => sources.reduce((n, s) => n + s.methods[field], 0)
    const lines = [
        "# Freeze line index", "",
        "Generated by `node test/array-cases/run.mjs --sites --record` from `12d6ef4` and `4699554`. " +
        "Use [the component inventory](INVENTORY.md), [kernel migration](KERNEL.md) and [private test cutover](PRIVATE.md) for meaning and last callers. " +
        "These locations refer to immutable inputs. A line number here remains useful after a rename.", "",
        "## Reference check", "",
        "Compared " + sources.length + " source files line by line. " + array.length +
        " Array modules contain " + array.reduce((n, r) => n + r.length, 0).toLocaleString("en-US") + " lines at each revision. " +
        "All file lengths agree after mapping the flat evaluator. The " + changed.length + " files below contain every changed source line. " +
        "The second limit appears in " + sources.filter(s => s.count).length + " files including the definition.", "",
        "| Source at freeze | Reference name | Lines | Changed lines |", "| --- | --- | ---: | --- |",
        ...sources.filter(s => s.changes || s.path.startsWith("src/array-") || /\/(?:iterate|error-evidence)\.js$/.test(s.path))
            .map(s => "| " + code(s.path) + " | " + (s.name === s.path ? "same" : code(s.name)) +
                " | " + s.length + " | " + (s.changes || "—") + " |"),
        "", "## Method dispatch count for §5.13", "",
        "The historical 86 counts physical lines comparing Array method names in eight Array modules. " +
        "Those lines contain " + sum(array, "operators") + " equality or inequality operators. " +
        "Including kernel scope, result evidence and push-only routing brings the total to " + sum(methods, "operators") +
        " operators on " + sum(methods, "lines") + " lines in " + methods.length + " modules. " +
        "There are also " + sum(methods, "labels") + " switch labels. This matches both pinned revisions.", "",
        "| Source | Lines | Operators | Comparison lines | Dispatch labels and lines |", "| --- | ---: | ---: | --- | --- |",
        ...methods.map(({ path, methods: m }) => "| " + code(path) + " | " + m.lines + " | " + m.operators +
            " | " + m.sites + " | " + (m.labels ? m.labels + " on " + m.cases : "—") + " |"),
        "", "Count every literal comparison to a named Array operation, including multiple comparisons in one branch. " +
        "Exclude the generic constructor prohibition at `run.js:92`. Migrate the separately counted explicit `push` call in `appendMissingOutput` at " + explicit.join(", ") + ". " +
        "The ten cross-kernel tests are the four shape/result branches at `invocation.js:61–67` and the push-only check at line 81. " +
        "Keep the five switch labels visible separately when measuring future lowering.", "",
        "## Kernel and Array sites", "",
        "Search includes definitions, imports, branches, field reads and nearby named helpers. The separate `placementPresent` and `MAX_COUNT` columns include callback references as well as direct calls. " +
        "Lexical hits can include comments. They are an index into each operation, not evidence of a runtime path.", "",
        "| Source | placementPresent | MAX_COUNT | Related lines by concern |", "| --- | --- | --- | --- |",
        ...sources.filter(s => Object.keys(s.hits).length || s.count || s.present)
            .map(s => "| " + code(s.path.slice(4)) + " | " + (s.present || "—") + " | " +
                (s.count || "—") + " | " + describe(s.hits) + " |"),
        "", "## Private imports and field readers", "",
        "Scanned the freeze’s test JavaScript and the three scripts under `../docs/phase5-probes` loaded by `runtime-loaders.test.js:46–54,140–169`. " +
        privateTests.length + " files import a private source module. " +
        "Includes " + privateTests.flatMap(t => t.imports).filter(d => d.kind === "dynamic").length +
        " dynamic imports and the embedded publication child. Each entry names the import line, local bindings and subsequent matching lines. Public `index.js` imports are excluded. " +
        "Other entries retain direct field reads, mode arguments, loader strings and instrumentation even when there is no private import. " +
        "The patterns include general kernel neighbours, aliases and possible lexical matches. A hit alone never authorizes removing a whole test.", "",
        "| Under test/ | Private module and bindings → reader lines | Additional anchors and fields |",
        "| --- | --- | --- |",
        ...tests.map(s => "| " + code(s.path.startsWith("docs/") ? "../" + s.path : s.path.slice(5)) + " | " + (s.imports.map(d =>
            code((d.kind === "import" ? "" : d.kind + " ") + d.module + ":" + d.start + " " + d.names.join(", ")) + " → " + (d.reads || "import only"))
            .join("<br>") || "—") + " | " + (describe(s.hits) || "—") + " |")
    ]
    return lines.join("\n") + "\n"
}

export function checkSites(write = false) {
    const data = inventory()
    const file = new URL("SITES.md", import.meta.url)
    const result = siteReport(data)
    if (write) writeFileSync(file, result)
    else assert.equal(readFileSync(file, "utf8").replaceAll("\r", ""), result)
    return data
}
