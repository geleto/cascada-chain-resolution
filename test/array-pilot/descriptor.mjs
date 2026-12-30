// Isolated executable interface experiment. Change only the normalized
// destination map in the incumbent descriptor copier. Its source guards,
// key enumeration, owner/backing precedence, overrides, private buffers,
// release and publication remain the real kernel implementations.
import { instrumentRuntime } from "../runtime-transform.js"

const ready=`    const { operationContext: ctx, method } = work
    const description=lower(method,2+inserted.length)
    const mapping=destinations(description,length,{i:at,j:at+cut},inserted.length)
    const {dense,reverse,batch:takeRemoved}=mapping`
const planned=`        const spans=mapping.spans
        for (let i=0;i<spans.length;i++) {
            const start=spans[i].from, first=i
            while (i+1<spans.length && spans[i].end===spans[i+1].from) i++
            copy(start,spans[i].end,first)
        }
        for (const span of mapping.inputs) for (let i=span.from;i<span.end;i++)
            place(output,mapping.index(span,i),inserted[i])`
// ArrayView and overlay enumeration supply keys in numeric order, even
// for a Proxy listing. An empty span can pass without a physical key.
const route=`            while (i>=segmentMap.end) segmentMap=mapping.spans[++position]
            const span=segmentMap.targets[0]
            const to=span.batch ? removed : output, index=mapping.index(span,i)`

const receipt=instrumentRuntime([["array-remap.js",[
    ["import { ERROR_KIND }",`import { lower } from "./array/lower.js"
import { destinations } from "./array/transfer.js"
import { ERROR_KIND }`],
    [/    const \{ operationContext: ctx, method \} = work\n    const dense =[\s\S]*?method === "splice"/g,ready],
    [/        const whole = removed[\s\S]*?if \(!whole\) copy\(after, length\)/g,planned],
    ["    function copy(first, end) {",`    function copy(first, end, position) {
        let segmentMap=mapping.spans[position]`],
    [/            let to = output, index = i[\s\S]*?index -= at \}/g,route]
]]])
process.once("beforeExit",()=>receipt("physical mapping"))
