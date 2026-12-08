const fs = require("fs"), f = process.argv[2]
let s = fs.readFileSync(f, "utf8")
s = s.replace(/new Error\(\)\.stack\.split\("\r?\n"\)[^\r\n]*/g, 'globalThis.__stk())')
fs.writeFileSync(f, s)
