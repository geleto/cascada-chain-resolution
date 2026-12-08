// Applies test/safeguards/run.mjs's own staleEdit rule to every registry entry, without running any fault.
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
const root = process.argv[2]
const { SAFEGUARDS } = await import(pathToFileURL(join(root, "test/safeguards/registry.mjs")).href)
const stale = []
for (const entry of SAFEGUARDS) for (const edit of entry.faults) {
    const source = readFileSync(join(root, edit.file), "utf8").replaceAll("\r\n", "\n")
    if (!source.includes(edit.find)) { stale.push(`${entry.id}  (${edit.file})`); break }
}
console.log(stale.join("\n"))
console.log(`${stale.length} stale of ${SAFEGUARDS.length} registered safeguards`)
