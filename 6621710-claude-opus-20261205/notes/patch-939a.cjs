// Revert only the knownInterval copyWithin hunk of 939afc2 (restore the parent's overwrite-only branch).
const fs = require("fs"), f = process.argv[2] + "/src/array-interval.js"
let s = fs.readFileSync(f, "utf8")
const crlf = s.includes("\r\n")
s = s.replace(/\r\n/g, "\n")
const head = '    if (selection.method === "copyWithin" && target >= 0 && start >= 0 && end >= start) {'
const tail = "        return finishRange(partitionInterval(source, clipped, selection, payload, ctx))\n    }\n"
const a = s.indexOf(head)
const b = s.indexOf(tail, a)
if (a < 0 || b < 0) throw new Error("anchor")
s = s.slice(0, a) + `    if (selection.method === "copyWithin" && target >= 0 && start >= 0 && end >= start &&
        end <= source.minimum && end - start <= source.minimum - target)
        return overwriteSequence(source, { at: target, first: start, count: end - start }, ctx)
` + s.slice(b + tail.length)
fs.writeFileSync(f, crlf ? s.replace(/\n/g, "\r\n") : s)
