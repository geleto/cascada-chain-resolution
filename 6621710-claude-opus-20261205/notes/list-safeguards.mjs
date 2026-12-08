import { pathToFileURL } from "node:url"
import fs from "node:fs"
const { SAFEGUARDS } = await import(pathToFileURL(process.cwd() + "/test/safeguards/registry.mjs").href)
const re = new RegExp(process.argv[2] ?? ".", "i")
for (const s of SAFEGUARDS) {
    if (!re.test(s.id + " " + s.faults.map(f => f.file).join())) continue
    const stale = s.faults.some(f => !fs.readFileSync(f.file, "utf8").replace(/\r\n/g, "\n").includes(f.find))
    console.log((stale ? "STALE " : "") + s.id, s.faults.map(f => f.file).join(","), "| w:", s.witnesses.slice(0, 1).join("").slice(0, 90))
}
