// Power check: run gx.mjs under selected repo safeguard faults (in-memory, via the repo fault hook).
import { spawnSync } from "node:child_process"
import { pathToFileURL } from "node:url"
const SRC = "C:/Users/Gele/AppData/Local/Temp/cascada-array-audits/3f8f77a3-claude-opus-20261201/src-clone"
const { SAFEGUARDS } = await import(pathToFileURL(SRC + "/test/safeguards/registry.mjs"))
const lines = [67,74,81,115,121,127,139,146,160,167,173,199,218,224,243,249,256,263,269,276,283,296,636]
const ids = process.argv.slice(2).length ? process.argv.slice(2) : null
const hook = pathToFileURL(SRC + "/test/safeguards/fault-hook.mjs").href
const n = process.env.PN ?? "120"
for (const entry of SAFEGUARDS) {
    if (ids && !ids.includes(entry.id)) continue
    if (!ids && !lines.some(l => entry.guards && entry.__line === l)) {}
    if (!ids && !/^(A |An |Guaranteed|Even|Zero|Historical queries)/.test(entry.guards)) continue
    const env = { ...process.env, CASCADA_SAFEGUARD_FAULT: JSON.stringify(entry.faults), NOSTALL: process.env.STALLS ? "" : "1",
        NODE_OPTIONS: `--import=${hook}` }
    const t0 = Date.now()
    const out = spawnSync(process.execPath, ["gx.mjs", n, "1"], { env, encoding: "utf8", timeout: 600000 })
    const summary = (out.stdout || "").split("\n")[0]
    console.log(entry.id.padEnd(60), summary, out.status, ((Date.now() - t0) / 1000).toFixed(0) + "s", (out.stderr || "").includes("no longer matches") ? "STALE" : "")
}
