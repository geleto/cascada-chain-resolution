// Plan §5.11. Parse the source graph without evaluating it. The original edge
// set is a ceiling for legacy cycles, never an exemption for a whole component.
import { parse } from "acorn"
import { readFileSync, readdirSync } from "node:fs"
import { posix } from "node:path"

const storage = ["array-view.js", "array-remap.js", "array-ancestry.js"]
const support = new Set(["meta", "parent-placements", "property-versions", "placement-structure",
    "language-properties", "language-values", "captured-identity", "internal-step", "error"].map(n => n + ".js"))
const clients = ["iterate.js", "array-search.js", "language-conversion.js", "observations.js", "export.js"]

// Register new/migrated files here by responsibility when they land. No
// default role for a new engine file. Keep the kernel graph in the traversal.
export const roles = new Map([
    ...storage.map(name => [name, "storage"]),
    ...clients.map(name => [name, "client"]),
    ["array/coordinates.js", "pure"],
    ["array/gap-blocks.js", "container"],
    ["array/cycles.js", "pure"],
    ["array/ranks.js", "pure"],
    ["array/overwrite.js", "indexed"],
    ["array/refine.js", "incremental"],
    ["array/width-index.js", "incremental"],
    ["array/incremental.js", "incremental"],
    ["array/capacity.js", "incremental"],
    ["array/traversal.js", "pure"],
    ["array/adapter.js", "adapter"],
    ["array/evaluate.js", "engine"],
    ["array/readers.js", "engine"],
    ["array/observe.js", "pure"],
    ["array/transfer.js", "engine"],
    ["array/flat.js", "pure"],
    ["array/sort.js", "pure"],
    ["array/recovery.js", "pure"],
    ["array/layout.js", "pure"],
    ["array/lower.js", "lowering"],
    ["array/describe.js", "engine"],
    ["array/edit.js", "indexed"],
    ["array/facts.js", "pure"],
    ["array/gap-points.js", "container"],
    ["array/scatter.js", "scatter"],
    ["array/container.js", "container"],
    ["array/gap-runs.js", "container"],
    ["array/evidence.js", "pure"],
    ["array/width.js", "pure"],
    ["array/rope.js", "indexed"],
])
const pure = ["pure", "scatter", "indexed", "container"]
const allowed = {
    pure, scatter: pure, indexed: pure, container: pure,
    engine: pure, incremental: ["engine", ...pure], lowering: ["engine"],
    adapter: ["lowering", "engine", "incremental", "storage", "kernel"],
    storage: ["storage", ...pure], kernel: ["kernel", "storage", "client", "adapter"],
    client: ["adapter"]
}

const methods = new Set(("at concat copyWithin fill flat includes indexOf join lastIndexOf pop push reverse " +
    "shift slice sort splice toReversed toSorted toSpliced toString unshift with resize growTo trimTo growBy trimBy " +
    "setAt deleteAt hasOwnAt lengthAtLeast lastOffsetOf sliceCount fillCount copyWithinCount loopLength").split(" "))

export function visit(node, inspect) {
    if (!node?.type) return
    inspect(node)
    for (const child of Object.values(node)) {
        if (Array.isArray(child)) child.forEach(n => visit(n, inspect))
        else if (child?.type) visit(child, inspect)
    }
}

// Compare literal method names at actual uses. A table containing a
// common word like "flat" is weak evidence until a method selector or
// handler lookup connects it to dispatch. Computed strings and indirect
// aliasing across scopes still require review.
const literal = node => node?.type === "TemplateLiteral" && !node.expressions.length ?
    node.quasis[0].value.cooked : node?.value
function name(node) {
    if (node?.type === "MemberExpression") return node.computed ? literal(node.property) : node.property.name
    return node?.name
}
const named = node => methods.has(literal(node))
const selector = node => /^(?:m|op|cmd|verb|command|operation|(?:get)?(?:fn|method)(?:Name)?)$/i
    .test(name(node?.type === "CallExpression" ? node.callee : node))
const handler = node => !!node && !["Literal", "TemplateLiteral"].includes(node.type)

function methodDispatch(ast) {
    const NONE = 0, NAMES = 1, HANDLERS = 2
    const tables = new Map(), constants = new Set(), invoked = new Set()
    function add(id, kind) {
        if (id?.type !== "Identifier" || !kind) return
        tables.set(id.name, Math.max(kind, tables.get(id.name) ?? NONE))
    }
    function kind(value) {
        if (value?.type === "Identifier") return tables.get(value.name) ?? NONE
        if (value?.type === "NewExpression" && ["Set", "Map"].includes(name(value.callee)) ||
            value?.type === "CallExpression" && ["freeze", "fromEntries"].includes(name(value.callee))) {
            return kind(value.arguments[0])
        }
        let result = NONE
        if (value?.type === "ArrayExpression") for (const x of value.elements) {
            if (named(x)) result = NAMES
            if (named(x?.elements?.[0])) {
                if (handler(x.elements[1])) return HANDLERS
                result = NAMES
            }
        }
        if (value?.type === "ObjectExpression") for (const p of value.properties) {
            if (!methods.has(literal(p.key) ?? p.key?.name)) continue
            if (handler(p.value)) return HANDLERS
            result = NAMES
        }
        return result
    }
    visit(ast, node => {
        if (node.type === "ImportDeclaration") {
            for (const spec of node.specifiers) add(spec.local, NAMES)
        }
        if (node.type === "VariableDeclaration") {
            for (const { id, init } of node.declarations) {
                if (id.type !== "Identifier") continue
                add(id, kind(init))
                if (node.kind === "const" && typeof literal(init) === "string") constants.add(id.name)
            }
        }
        if (node.type === "AssignmentExpression") {
            if (node.left.type === "Identifier") add(node.left, kind(node.right))
            if (node.left.type === "MemberExpression" && methods.has(name(node.left)))
                add(node.left.object, handler(node.right) ? HANDLERS : NAMES)
        }
        if (node.type === "CallExpression") invoked.add(node.callee)
        if (node.type === "CallExpression" && node.callee.type === "MemberExpression") {
            const op = name(node.callee), [key, value] = node.arguments
            if ((op === "set" || op === "add") && named(key)) add(node.callee.object, handler(value) ? HANDLERS : NAMES)
            if (op === "assign" && name(node.callee.object) === "Object") add(key, kind(value))
        }
    })
    function selects(table, key, lookup) {
        if (!key || literal(key) !== undefined) return false
        const id = name(table)
        const method = selector(key)
        const generic = ["key", "name"].includes(name(key))
        // A computed lookup with an arbitrary key is evidence only
        // when the result itself is invoked as a handler.
        if (!method && !generic && !invoked.has(lookup)) return false
        if (/^(?:arrayMethods|ARRAY_METHODS|handlers)$/.test(id)) return true
        const evidence = kind(table)
        return evidence === HANDLERS || method && evidence === NAMES
    }
    const dynamic = x => literal(x) === undefined &&
        (x.type !== "Identifier" || selector(x) || !constants.has(x.name))
    const cases = new Set()
    return node => {
        if (node.type === "SwitchStatement" && dynamic(node.discriminant)) {
            for (const item of node.cases) if (named(item.test)) cases.add(item)
        }
        if (cases.has(node)) return true
        if (node.type === "BinaryExpression") {
            if (node.operator === "in") return selects(node.right, node.left)
            if (["===", "!==", "==", "!="].includes(node.operator))
                return named(node.left) && dynamic(node.right) || named(node.right) && dynamic(node.left)
        }
        if (node.type === "MemberExpression" && node.computed) return selects(node.object, node.property, node)
        if (node.type === "CallExpression") {
            const op = name(node.callee)
            if (op === "hasOwn") return selects(node.arguments[0], node.arguments[1])
            return ["get", "has", "includes", "indexOf"].includes(op) &&
                selects(node.callee.object, node.arguments[0], node)
        }
        return false
    }
}

export function inspect(file, code) {
    const edges = new Set(), dispatch = [], access = []
    const generic = key => key === "reports" || key === "locate"
    const ast = parse(code, { ecmaVersion: "latest", sourceType: "module" })
    const dispatches = methodDispatch(ast)
    visit(ast, node => {
        if (["ImportDeclaration", "ExportNamedDeclaration", "ExportAllDeclaration", "ImportExpression"]
            .includes(node.type) && node.source) {
            const spec = literal(node.source)
            if (typeof spec !== "string" || !spec.startsWith(".")) throw Error(file + ": untraceable import " + spec)
            const target = posix.join(posix.dirname(file), spec)
            edges.add(target)
            for (const binding of node.specifiers ?? []) {
                access.push(binding.imported?.name ?? binding.local?.name)
            }
        }
        if (dispatches(node)) {
            const end = node.type === "SwitchCase" ? node.test.end : node.end
            dispatch.push(code.slice(node.start, end).replace(/\s+/g, " "))
        }
        if (node.type === "MemberExpression" && !generic(name(node))) access.push(name(node))
        if (node.type === "ObjectPattern") {
            for (const { key } of node.properties) if (key && !generic(key.name ?? literal(key))) access.push(key.name ?? literal(key))
        }
        // Plain record data and local utility functions often use
        // "reports" or "locate". Check imported operations and method calls.
        if (node.type === "CallExpression" && node.callee.type === "MemberExpression" && generic(name(node.callee)))
            access.push(name(node.callee))
        if (node.type === "CallExpression" && node.callee.type === "Identifier" && !generic(node.callee.name))
            access.push(node.callee.name)
    })
    return { edges: [...edges].sort(), dispatch, access }
}

export function scan(root = new URL("../../src/", import.meta.url)) {
    const files = readdirSync(root, { recursive: true }).filter(f => /\.[cm]?js$/.test(f))
    return Object.fromEntries(files.map(f => f.replaceAll("\\", "/")).sort().map(file =>
        [file, inspect(file, readFileSync(new URL(file, root), "utf8"))]))
}

export function snapshot(graph) {
    return Object.fromEntries(Object.entries(graph).map(([file, { edges, dispatch }]) =>
        [file, dispatch.length ? { edges, dispatch } : { edges }]))
}

function path(graph, from, to) {
    const queue = [[from]], seen = new Set()
    for (const nodes of queue) {
        const node = nodes.at(-1)
        if (node === to) return nodes
        if (seen.has(node)) continue
        seen.add(node)
        for (const next of graph[node]?.edges ?? []) queue.push([...nodes, next])
    }
}

// These are ownership checks for the named operations of §§5.11–5.12. Keep
// the list in step with the actual private interface as it is introduced.
const exclusive = new Map([
    ["reports", "scatter"], ["locate", "scatter"], ["firstGapGroups", "scatter"],
    ["countBeforeGap", "scatter"], ["countBeforeRank", "scatter"],
    ["indexedBounds", "indexed"], ["failedWriteSpan", "indexed"]
])

export function violations(graph, baseline, ownership = roles) {
    const role = file => {
        if (ownership.has(file)) return ownership.get(file)
        if (file.startsWith("array/") || !baseline[file] && /(^|\/)array[-./]/.test(file)) return
        return "kernel"
    }
    const issues = []
    for (const [file, { edges, dispatch, access }] of Object.entries(graph)) {
        const own = role(file), old = baseline[file]
        if (!allowed[own]) issues.push(file + ": missing layer")
        else if (!file.startsWith("array/") && !["kernel", "storage", "client"].includes(own))
            issues.push(file + ": engine module belongs in src/array/")
        for (const to of edges) {
            if (!Object.hasOwn(graph, to)) issues.push(file + ": unresolved " + to)
            const other = role(to)
            if (!old?.edges.includes(to)) {
                const back = path(graph, to, file)
                if (back) issues.push("cycle " + [file, ...back].join(" -> "))
                if (own !== other && !allowed[own]?.includes(other) && !(own === "storage" && support.has(to))) {
                    issues.push(file + " -> " + to + ": layer " + own + " -> " + other)
                }
            }
            if (other === "container" && own !== "scatter" && own !== "container") {
                issues.push(file + ": private Scatter container")
            }
        }
        if (own !== "lowering") {
            const remaining = old?.dispatch?.slice() ?? []
            for (const use of dispatch) {
                const i = remaining.indexOf(use)
                if (i < 0) issues.push(file + ": method dispatch " + use)
                else remaining.splice(i, 1)
            }
        }
        for (const name of access) {
            if (exclusive.has(name) && exclusive.get(name) !== own &&
                !(own === "container" && exclusive.get(name) === "scatter")) issues.push(file + ": private " + name)
        }
    }
    return issues
}
