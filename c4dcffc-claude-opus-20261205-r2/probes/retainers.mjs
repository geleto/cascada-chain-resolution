// Heap-snapshot retainer path finder. Usage: import { retainerPath } and call with a marker property name.
import v8 from "node:v8"
import fs from "node:fs"
import path from "node:path"
import os from "node:os"

export function retainerPath(markerKey, { maxPaths = 3, skipNames = [], skipEdge = [] } = {}) {
    globalThis.gc?.()
    const file = path.join(os.tmpdir(), `snap-${process.pid}-${Date.now()}.heapsnapshot`)
    v8.writeHeapSnapshot(file)
    const snap = JSON.parse(fs.readFileSync(file, "utf8"))
    fs.unlinkSync(file)
    const { node_fields, edge_fields, node_types, edge_types } = snap.snapshot.meta
    const NF = node_fields.length, EF = edge_fields.length
    const nTypeI = node_fields.indexOf("type"), nNameI = node_fields.indexOf("name"), nEdgeCountI = node_fields.indexOf("edge_count"), nIdI = node_fields.indexOf("id")
    const eTypeI = edge_fields.indexOf("type"), eNameI = edge_fields.indexOf("name_or_index"), eToI = edge_fields.indexOf("to_node")
    const nodes = snap.nodes, edges = snap.edges, strings = snap.strings
    const nodeTypes = node_types[0], edgeTypes = edge_types[0]
    const nodeCount = nodes.length / NF
    const firstEdge = new Uint32Array(nodeCount + 1)
    for (let i = 0, e = 0; i < nodeCount; i++) { firstEdge[i] = e; e += nodes[i * NF + nEdgeCountI] * EF; firstEdge[i + 1] = e }
    // reverse adjacency
    const revCount = new Uint32Array(nodeCount)
    for (let i = 0; i < nodeCount; i++) for (let e = firstEdge[i]; e < firstEdge[i + 1]; e += EF) {
        const t = edgeTypes[edges[e + eTypeI]]
        if (t === "weak") continue
        if (skipEdge.length && skipEdge.some(x => String(strings[edges[e + eNameI]]).includes(x))) continue
        revCount[edges[e + eToI] / NF]++
    }
    const revStart = new Uint32Array(nodeCount + 1)
    for (let i = 0; i < nodeCount; i++) revStart[i + 1] = revStart[i] + revCount[i]
    const revFrom = new Uint32Array(revStart[nodeCount]), revEdge = new Uint32Array(revStart[nodeCount])
    const fill = revStart.slice(0, nodeCount)
    for (let i = 0; i < nodeCount; i++) for (let e = firstEdge[i]; e < firstEdge[i + 1]; e += EF) {
        const t = edgeTypes[edges[e + eTypeI]]
        if (t === "weak") continue
        if (skipEdge.length && skipEdge.some(x => String(strings[edges[e + eNameI]]).includes(x))) continue
        const to = edges[e + eToI] / NF
        revFrom[fill[to]] = i; revEdge[fill[to]] = e; fill[to]++
    }
    const nodeName = i => `${nodeTypes[nodes[i * NF + nTypeI]]}:${strings[nodes[i * NF + nNameI]]}@${nodes[i * NF + nIdI]}`
    const edgeName = e => {
        const t = edgeTypes[edges[e + eTypeI]]
        const n = edges[e + eNameI]
        return t === "element" || t === "hidden" ? `${t}[${n}]` : `${t}.${strings[n]}`
    }
    // targets: objects with a property edge named markerKey
    const targets = []
    for (let i = 0; i < nodeCount; i++) for (let e = firstEdge[i]; e < firstEdge[i + 1]; e += EF)
        if (edgeTypes[edges[e + eTypeI]] === "property" && strings[edges[e + eNameI]] === markerKey) targets.push(i)
    const results = []
    for (const target of targets.slice(0, maxPaths)) {
        // BFS backwards to root (node 0)
        const prev = new Int32Array(nodeCount).fill(-1), prevEdge = new Int32Array(nodeCount).fill(-1)
        const queue = [target]; prev[target] = target
        let found = -1
        while (queue.length) {
            const n = queue.shift()
            if (n === 0) { found = n; break }
            for (let k = revStart[n]; k < revStart[n + 1]; k++) {
                const from = revFrom[k]
                if (prev[from] !== -1) continue
                const nm = nodeName(from)
                if (skipNames.some(s => nm.includes(s))) continue
                prev[from] = n; prevEdge[from] = revEdge[k]
                queue.push(from)
            }
        }
        if (found === -1) { results.push(`target ${nodeName(target)}: no path to root`); continue }
        const chain = []
        let n = 0
        while (n !== target) { chain.push(`${nodeName(n)} --${edgeName(prevEdge[n])}-->`); n = prev[n] }
        chain.push(nodeName(target))
        results.push(chain.join("\n  "))
    }
    return { count: targets.length, paths: results }
}
