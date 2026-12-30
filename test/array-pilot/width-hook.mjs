// Pair the extracted arithmetic with the original kernel's propagation in
// a fresh process. Retain its MAX_COUNT convention just on this boundary.
import { instrumentRuntime } from "../runtime-transform.js"

const receipt=instrumentRuntime([["array-width.js",[
    ["import { MAX_COUNT }", 'import { cuts, allowance } from "./array/width.js"\nimport { MAX_COUNT }'],
    [/        this\.update\(Math\.max\(right\.low,[\s\S]*?right\.base, right\.high\)\)/g,
        `        const next=cuts(left,right)
        this.update(next.low,next.high,Math.min(MAX_COUNT,next.loss),pending,
            Math.min(MAX_COUNT,next.removed),next.base)`],
    [/function thresholdAllowance\(gap, rooms\) \{[\s\S]*?\n\}/g,"const thresholdAllowance = allowance"]
]]])
process.once("beforeExit",()=>receipt("substituted width arithmetic"))
