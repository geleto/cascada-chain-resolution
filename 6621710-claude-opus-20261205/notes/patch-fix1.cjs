const fs = require("fs"), f = process.argv[2]
let s = fs.readFileSync(f, "utf8")
const nl = s.includes("\r\n") ? "\r\n" : "\n"
const a = "            const refine = window && (() => {"
if (!s.includes(a)) throw new Error("missing")
s = s.replace(a, a + nl + "                if (chosen) return chosen")
fs.writeFileSync(f, s)
