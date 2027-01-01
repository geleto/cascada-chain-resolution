// Pure side of the storage boundary. A handle is a captured output, not
// the mutable owner it came from. Selecting a view starts no traversal.
import * as D from "./describe.js"
import * as E from "./evaluate.js"
import { observe } from "./readers.js"
import { lower } from "./lower.js"

function questions(link,provider,work) {
    const ask=(q,take,batch)=>E.evaluate(link,q,provider,work,take,batch)
    if (provider.link) ask.project=(q,index)=>E.plainWidth(q) && q.threshold===undefined &&
        index(link,provider,work)
    if (provider.link) ask.retain=q=>{
        const target=E.retained(link,q,provider)
        return target===link ? ask : questions(target,provider,work)
    }
    return ask
}

export function handle(link,view,provider=E.scan,work) {
    const ask=questions(link,provider,work)
    const captured=Object.freeze({
        view,ask,
        observe(description,inputs=[],sink) {
            if (description.operation===D.VIEW) return captured.select(description.policy)
            const {roles}=description
            const uses=provider.use===E.scan.use ? inputs :
                inputs.slice(0,roles.length).map((x,i)=>provider.use(x,roles[i]))
            if (description.operation===D.AT_LEAST) return observe(ask,view,description,uses)
            const {value}=E.read(link,provider,work)
            return observe((q,take)=>E.ask(value,q,E.scan,work,take),view,description,uses,sink)
        },
        width:threshold=>ask({kind:D.SHAPE,threshold}),
        traversal:()=>ask({kind:D.SHAPE,policy:view}),
        cursor:lookup=>ask({kind:D.SHAPE,policy:view,cursor:true,lookup}),
        select:policy=>policy===view ? captured : handle(link,policy,provider,work),
        issue(description,uses,context) {
            const {output,result}=E.issue(description,link,uses,context,provider.link)
            const value=handle(output,view,provider,work)
            return {output:value,result:output===result ? value : handle(result,view,provider,work)}
        }
    })
    return captured
}

export function prepare(name,arity) {
    return lower(name,arity)
}
