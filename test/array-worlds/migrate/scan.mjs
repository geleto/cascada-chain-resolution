// Static inventory of the frozen *programs*. Expression locations include
// unreached code and generators. They do not measure executed branches.
import { parse } from "acorn"
import { revision } from "../../array-cases/evidence.mjs"
import { tree, blobs } from "../../array-cases/sources.mjs"

const callee = node => node?.name ?? node?.property?.name ?? node?.property?.value
const mutators = new Set(["push", "pop", "shift", "unshift", "splice", "reverse", "sort", "fill", "copyWithin"])
const observers = new Set(["at", "slice", "concat", "flat", "with", "toReversed", "toSpliced", "toSorted",
    "includes", "indexOf", "lastIndexOf", "join", "toString"])
const paths = new Set(["assignPath", "deletePath", "poisonPath", "repairPath", "enter"])
const symbols = new Set(["CHAIN_MODE", "bindingMode", "onSkip", "appendMissingOutput", "capturePath",
    "InvalidArrayOperation", "InvalidArrayLength"])
const indexed = key => typeof key?.value === "number" || /^\d+$/.test(key?.value)
function pathKind(path) {
    if (path?.type !== "ArrayExpression") return "expression"
    const keys = path.elements
    if (!keys.length) return "root"
    if (keys.at(-1)?.value === "length") return "length"
    if (keys.some(indexed)) return "index"
    return keys.every(key => typeof key?.value === "string") ? "named" : "expression"
}

function testDeclaration(callee) {
    if (callee.type === "MemberExpression" && ["only", "skip"].includes(callee.property.name ?? callee.property.value))
        callee = callee.object
    return callee.type === "Identifier" && (callee.name === "it" || callee.name === "test")
}

export function* inspect(file, lines) {
    const source = lines.join("\n")
    const text = n => !n ? "" : source.slice(n.start, n.end).replace(/\s+/g, " ")
    const program = parse(source, { ecmaVersion: "latest", sourceType: "module", locations: true })
    function* visit(n, title) {
        if (!n?.type) return
        const base = { file, line: n.loc.start.line, offset: n.start, title }
        if (n.type === "CallExpression") {
            const name = callee(n.callee), [receiver, path, method, , , options] = n.arguments
            if (testDeclaration(n.callee)) {
                title = n.loc.start.line
                yield { ...base, title, kind: "test", claim: text(receiver) }
            } else if (paths.has(name)) {
                const prefix = name === "deletePath" && path?.elements?.slice(0, -1).some(indexed)
                yield { ...base, kind: name, target: text(receiver), path: text(path), category: pathKind(path),
                    ...(prefix && { indexedPrefix: true }) }
            } else if (name === "run" && method) {
                const dynamic = method?.type !== "Literal" || options && (options.type !== "ObjectExpression" ||
                    options.properties.some(k => k.type === "SpreadElement" || k.computed && !k.key?.value))
                const scoped = !dynamic && options?.properties.some(k => (k.key?.name ?? k.key?.value) === "mutationScopeDepth")
                const observing = observers.has(method?.value)
                if (method?.type !== "Literal" || mutators.has(method.value) || observing && (scoped || dynamic)) {
                    yield { ...base, kind: "run", method: text(method), target: text(receiver), options: text(options),
                        category: dynamic ? "dynamic" : observing ? "observerWithScope" :
                            scoped ? "mutation" : "observation" }
                }
            }
        }
        if (n.type === "Identifier" && symbols.has(n.name)) yield { ...base, kind: n.name }
        for (const value of Object.values(n)) {
            if (Array.isArray(value)) {
                for (const x of value) if (x?.type) yield* visit(x, title)
            } else if (value?.type) yield* visit(value, title)
        }
    }
    yield* visit(program)
}

export function scan(ref = revision) {
    const scripts = tree(ref).filter(f => /^(?:test|docs\/phase5-probes)\/.*\.[cm]?js$/.test(f.path))
    const sources = blobs(scripts)
    const sites = scripts.flatMap(f => Array.from(inspect(f.path, sources.get(f.blob))))
    return { scripts, sites }
}
