// Count layout derivations and range walks (scratch instrumentation for F6).
const fs = require("fs"), dir = process.argv[2] + "/src/"
function patch(file, anchor, insert) {
    const f = dir + file
    let s = fs.readFileSync(f, "utf8")
    const crlf = s.includes("\r\n")
    s = s.replace(/\r\n/g, "\n")
    const at = s.indexOf(anchor)
    if (at < 0) throw new Error("anchor " + file + ": " + anchor)
    s = s.slice(0, at + anchor.length) + insert + s.slice(at + anchor.length)
    fs.writeFileSync(f, crlf ? s.replace(/\n/g, "\r\n") : s)
}
patch("array-sequence-layout.js", "function deriveSequenceLayout(output, left, right, project, ctx, prerequisite) {",
    "\n    globalThis.__f6 && globalThis.__f6.derive++")
patch("array-sequence.js", "export function* rangeSteps(source, count, back, take, ctx, uncapped) {",
    "\n    globalThis.__f6 && globalThis.__f6.range++")
