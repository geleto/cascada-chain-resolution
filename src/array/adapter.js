// Pure side of the storage boundary. A handle is a captured output, not
// the mutable owner it came from. Selecting a view starts no traversal.
import * as D from "./describe.js"
import * as E from "./evaluate.js"
import { lower } from "./lower.js"

export function handle(link,view,provider=E.scan,work) {
    function ask(question,take) {
        return E.evaluate(link,question,provider,work,take)
    }
    const captured=Object.freeze({
        view,ask,
        width:threshold=>ask({kind:D.SHAPE,threshold}),
        traversal:()=>ask({kind:D.SHAPE,policy:view}),
        select:policy=>policy===view ? captured : handle(link,policy,provider,work),
        issue(description,uses,context) {
            const {output,result}=E.issue(description,link,uses,context)
            const value=handle(output,view,provider,work)
            return {output:value,result:output===result ? value : handle(result,view,provider,work)}
        }
    })
    return captured
}

export function prepare(name,arity) {
    return lower(name,arity)
}
