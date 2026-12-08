// In-memory counter injection (review-only). COUNT_SRC selects the tree root.
import { registerHooks } from "node:module"
const root = (process.env.SRC ?? "C:/Users/Gele/AppData/Local/Temp/cascada-array-audits/3f8f77a3-claude-opus-20261201/src-clone").replaceAll("\\", "/").toLowerCase()
const edits = [
  ["/src/internal-step.js", "function continueGraphTransition(value, operationContext, onFulfilled, onRejected = unexpectedRejection, owner) {",
   "function continueGraphTransition(value, operationContext, onFulfilled, onRejected = unexpectedRejection, owner) {\n    globalThis.__work.transitions++"],
  ["/src/array-sequence.js", "while (value instanceof PointReference) {", "while (value instanceof PointReference) {\n            globalThis.__work.pointHops++"],
  ["/src/array-region.js", "            while (work.open && todo.length) {\n                const [part, first, end] = todo.pop()",
   "            while (work.open && todo.length) {\n                const [part, first, end] = todo.pop()\n                globalThis.__work.membershipScans++"],
]
globalThis.__work = { transitions: 0, pointHops: 0, membershipScans: 0 }
registerHooks({ load(url, context, next) {
  const result = next(url, context)
  const u = decodeURIComponent(url).replaceAll("\\", "/").toLowerCase()
  for (const [file, find, repl] of edits) if (u.endsWith(file) && u.includes(root.replace(/^[a-z]:/, ""))) {
    let source = String(result.source).replaceAll("\r\n", "\n")
    if (source.includes(find)) source = source.replace(find, repl); else console.error("hook: no match", file)
    return { ...result, source }
  }
  return result
} })
process.on("exit", () => console.log("WORK", JSON.stringify(globalThis.__work)))
