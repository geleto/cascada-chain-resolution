import { pathToFileURL } from "node:url"
import fs from "node:fs"
const { SAFEGUARDS } = await import(pathToFileURL(process.cwd() + "/test/safeguards/registry.mjs").href)
for (const id of ["array-capture-follows-masked-spans", "array-copy-observes-surviving-markers"]) {
    const s = SAFEGUARDS.find(s => s.id === id)
    console.log(id, Object.keys(s), "faults", s.faults.length)
    for (const f of s.faults) {
        const text = fs.readFileSync(f.file, "utf8")
        console.log("  file", f.file, "keys", Object.keys(f), "found raw", text.includes(f.find), "found lf", text.replace(/\r\n/g, "\n").includes(f.find.replace(/\r\n/g, "\n")), "find:", JSON.stringify(f.find).slice(0, 160))
    }
}
