// D33 migration inventory against the working tree. Keep the freeze
// inventory immutable. Include scripts, embedded children and public API
// checks separately from calls with an explicit mode argument.
import { existsSync,readFileSync,readdirSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { parse } from "acorn"
import { visit } from "../fixtures/array-dependencies.mjs"

const root=fileURLToPath(new URL("../../",import.meta.url))
const byName=new Map([["Chain",2],["ContextChain",3],["chainFromPlacement",2],
    ["capturePath",3],["capturePathCore",3]])
const rows=[]
for (const dir of ["src","test","docs","examples"]) {
    if (!existsSync(root+dir)) continue
    for (const entry of readdirSync(root+dir,{recursive:true}).sort()) {
        if (!/\.[cm]?js$/.test(entry)) continue
        const file=dir+"/"+entry.replaceAll("\\","/")
        if (file==="test/array-pilot/callers.mjs") continue
        const code=readFileSync(root+file,"utf8")
        if (!/\b(Chain|ContextChain|capturePath|chainFromPlacement|_mode|bindingMode|onSkip|appendMissingOutput|CHAIN_MODE)\b/.test(code)) continue
        const tree=parse(code,{sourceType:"module",ecmaVersion:"latest",locations:true})
        const aliases=new Map(), sites=[],review=new Set()
        visit(tree,node=>{
            if (node.type==="ImportSpecifier") aliases.set(node.local.name,node.imported.name)
            if (node.type==="CallExpression" || node.type==="NewExpression") {
                const fn=node.callee
                const local=fn.name ?? fn.property?.name ?? fn.property?.value
                const name=aliases.get(local) ?? local
                if (!byName.has(name)) return
                const args=node.arguments
                const mode=args[byName.get(name)]
                sites.push({name,line:node.loc.start.line,arguments:args.length,
                    mode:mode && code.slice(mode.start,mode.end),spread:args.some(a=>a.type==="SpreadElement")})
            }
            if (node.type==="TemplateElement" || node.type==="Literal" && typeof node.value==="string") {
                const source=code.slice(node.start,node.end)
                for (const match of source.matchAll(/\bnew\s+[\w.]*Chain\s*\(|\b(capturePath|chainFromPlacement)\s*\(/g))
                    review.add(node.loc.start.line+source.slice(0,match.index).split("\n").length-1)
            }
        })
        const lines={}
        for (const [i,line] of code.split("\n").entries()) {
            for (const m of line.matchAll(/\b(_mode|CHAIN_MODE|bindingMode|onSkip|appendMissingOutput)\b/g))
                (lines[m[1]] ??= new Set()).add(i+1)
        }
        rows.push({file,sites,embedded:[...review],names:Object.fromEntries(
            Object.entries(lines).map(([name,hits])=>[name,[...hits]]))})
    }
}
if (process.argv.includes("--table")) {
    const lines=[
        "# Mode argument callers",
        "",
        "Run `node test/array-pilot/callers.mjs --table` at the same revision. Without the flag the JSON also lists defaulted calls, the argument expressions and the mode, skip and marker references.",
        "",
        "The [coordinated change](../../docs/array-engine-architecture.md#cursor-and-view-selection) removes the mode argument, including explicit `undefined` before a dynamic boundary. Preserve `mutationAccessTree`, `firstDynamicSegment` and `bindingContext`. Lines are for review, one entry per parsed call. Embedded JavaScript needs a separate pass. The incumbent harness keeps its original arguments when replaying a historical checkout.",
        "",
        "| File | Chain | ContextChain | chainFromPlacement | capturePath | Embedded candidates |",
        "| --- | --- | --- | --- | --- | --- |"
    ]
    for (const row of rows) {
        const calls=row.sites.filter(x=>x.mode || x.spread)
        if (!calls.length && !row.embedded.length) continue
        const columns=["Chain","ContextChain","chainFromPlacement","capturePath"]
            .map(name=>calls.filter(x=>x.name===name).map(x=>x.line))
        const places=[...columns,row.embedded].map(xs=>xs.join(", ") || "—")
        lines.push("| ["+row.file+"](../../"+row.file+") | "+places.join(" | ")+" |")
    }
    console.log(lines.join("\n"))
} else console.log(JSON.stringify(rows))
