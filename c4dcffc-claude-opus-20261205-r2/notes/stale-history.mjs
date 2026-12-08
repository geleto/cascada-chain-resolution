// For each stale safeguard on the snapshot, find the newest commit (first-parent from 912589b) whose source still contains the anchor.
import { execFileSync } from "node:child_process"
import { pathToFileURL } from "node:url"
const [hist, snap] = process.argv.slice(2)
const { SAFEGUARDS } = await import(pathToFileURL(snap + "/test/safeguards/registry.mjs").href)
import fs from "node:fs"
const commits = execFileSync("git", ["-C", hist, "log", "--first-parent", "--format=%h %ad %s", "--date=short", "-200", "912589b"], { encoding: "utf8" }).trim().split("\n")
const show = (c, f) => { try { return execFileSync("git", ["-C", hist, "show", `${c}:${f}`], { encoding: "utf8", maxBuffer: 1 << 26, stdio: ["ignore", "pipe", "ignore"] }).replaceAll("\r\n", "\n") } catch { return "" } }
for (const s of SAFEGUARDS) {
    const stale = s.faults.find(f => !fs.readFileSync(snap + "/" + f.file, "utf8").replaceAll("\r\n", "\n").includes(f.find))
    if (!stale) continue
    let lastGood, firstBad
    for (const line of commits) {
        const c = line.split(" ")[0]
        if (show(c, stale.file).includes(stale.find)) { lastGood = line; break }
        firstBad = line
    }
    console.log(`${s.id}\n   stale file ${stale.file}; anchor last present at: ${lastGood ?? "not in last 200 commits"}\n   first commit without it: ${firstBad}`)
}
