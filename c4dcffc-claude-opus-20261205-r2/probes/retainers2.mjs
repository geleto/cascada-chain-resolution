// Ephemeron-aware forward reachability from GC roots; prints the shortest valid path to a marker object.
// WeakMap table edges "... part of key (T @K) -> value (U @V) pair ..." are followed only once node id K is reached.
import v8 from "node:v8"
import fs from "node:fs"
import path from "node:path"
import os from "node:os"

export function forwardPath(markerKey, { maxPaths = 1 } = {}) {
    globalThis.gc?.()
    const file = path.join(os.tmpdir(), `snap2-${process.pid}-${Date.now()}.heapsnapshot`)
    v8.writeHeapSnapshot(file)
    const snap = JSON.parse(fs.readFileSync(file, "utf8"))
    fs.unlinkSync(file)
    const { node_fields, edge_fields, node_types, edge_types } = snap.snapshot.meta
    const NF = node_fields.length, EF = edge_fields.length
    const nTypeI = node_fields.indexOf("type"), nNameI = node_fields.indexOf("name"), nEdgeCountI = node_fields.indexOf("edge_count"), nIdI = node_fields.indexOf("id")
    const eTypeI = edge_fields.indexOf("type"), eNameI = edge_fields.indexOf("name_or_index"), eToI = edge_fields.indexOf("to_node")
    const { nodes, edges, strings } = snap
    const nodeTypes = node_types[0], edgeTypes = edge_types[0]
    const nodeCount = nodes.length / NF
    const firstEdge = new Uint32Array(nodeCount + 1)
    for (let i = 0, e = 0; i < nodeCount; i++) { firstEdge[i] = e; e += nodes[i * NF + nEdgeCountI] * EF; firstEdge[i + 1] = e }
    const idToIndex = new Map()
    for (let i = 0; i < nodeCount; i++) idToIndex.set(nodes[i * NF + nIdI], i)
    const nodeName = i => `${nodeTypes[nodes[i * NF + nTypeI]]}:${strings[nodes[i * NF + nNameI]]}@${nodes[i * NF + nIdI]}`
    const edgeIsString = t => !(t === "element" || t === "hidden")
    const edgeName = e => {
        const t = edgeTypes[edges[e + eTypeI]], n = edges[e + eNameI]
        return edgeIsString(t) ? `${t}.${strings[n]}` : `${t}[${n}]`
    }
    const prev = new Int32Array(nodeCount).fill(-1), prevEdge = new Int32Array(nodeCount).fill(-1)
    const waiting = new Map()  // key node index -> [{from, e}]
    const queue = [0]; prev[0] = 0
    const visit = (from, e, to) => { if (prev[to] === -1) { prev[to] = from; prevEdge[to] = e; queue.push(to) } }
    for (let q = 0; q < queue.length; q++) {
        const n = queue[q]
        const pend = waiting.get(n)
        if (pend) { waiting.delete(n); for (const { from, e, to } of pend) visit(from, e, to) }
        for (let e = firstEdge[n]; e < firstEdge[n + 1]; e += EF) {
            const t = edgeTypes[edges[e + eTypeI]]
            if (t === "weak") continue
            const to = edges[e + eToI] / NF
            if (edgeIsString(t)) {
                const name = strings[edges[e + eNameI]]
                if (typeof name === "string" && name.includes("part of key")) {
                    const m = name.match(/part of key \([^@]*@(\d+)\) -> value/)
                    if (!m) continue  // edge to the key itself: weak
                    const key = idToIndex.get(Number(m[1]))
                    if (key === undefined) continue
                    if (prev[key] !== -1) visit(n, e, to)
                    else { if (!waiting.has(key)) waiting.set(key, []); waiting.get(key).push({ from: n, e, to }) }
                    continue
                }
            }
            visit(n, e, to)
        }
    }
    const targets = []
    for (let i = 0; i < nodeCount; i++) for (let e = firstEdge[i]; e < firstEdge[i + 1]; e += EF)
        if (edgeTypes[edges[e + eTypeI]] === "property" && strings[edges[e + eNameI]] === markerKey) targets.push(i)
    const out = []
    for (const target of targets.slice(0, maxPaths)) {
        if (prev[target] === -1) { out.push(`${nodeName(target)}: unreachable under ephemeron semantics`); continue }
        const chain = []
        for (let n = target; n !== 0; n = prev[n]) chain.push(`--${edgeName(prevEdge[n])}--> ${nodeName(n)}`)
        out.push("(root)\n  " + chain.reverse().join("\n  "))
    }
    return { count: targets.length, paths: out }
}
