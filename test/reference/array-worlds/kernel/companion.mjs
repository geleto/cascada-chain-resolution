// Analogues of the separately versioned compiler exercises. Model only
// language obligations. Keep generator pacing and host observations for
// the real integration run. A custom filter is never a trusted intrinsic.
import assert from 'node:assert/strict'
import { operator, bad, failed, filter, checkDefault, extract, literal, traversal, effects,
    worlds, specified, UNSAFE, REQUIRED, diagnostic, isDeepStrictEqual } from '../index.mjs'
const E=bad('input','ContextValueFailed')
const invalid={failed:'compile'}
const examples=[
    ['mixed','+',1,'2'],['text','~',1,'2'],['opposites','+',Infinity,-Infinity],['product','*',0,Infinity],
    ['nan','+',NaN,1],['unsafe','+',Number.MAX_SAFE_INTEGER,1],
    ['int-string','int','23',1],['int-fraction','int',2.75,1],['int-parse','extra','ff'],
    ['int-variable','dynamic','bad'],['int-override','custom',23,1],['int-reject','int',E,1],
    ['int-override-reject','custom',E,1],['number','number',23,1],['string','string',literal([1,2])],
    ['template-default','string',false,'none'],['propagation','+',E,1],['filter','custom',23],
    ['same-spelling','custom',23],['complete-reject','custom',E]
]
function expression(language,[name,op,x,y],delivery) {
    const evaluate=K => {
        let v
        const calls=[]
        if (op==='extra' || op==='dynamic') {
            const args=op==='extra' ? [{literal:true,value:1},{literal:true,value:16}] : [{literal:false,value:9}]
            assert(!checkDefault('int',args))
            return {answer:invalid,calls}
        }
        if (op==='custom') {
            if (failed(K)) v=K
            else {
                calls.push(y===undefined ? [K] : [K,y])
                v='custom'
            }
        } else if (['+','~','*'].includes(op)) v=operator(language,op,K,y)
        else v=filter(op,extract(K),...y===undefined ? [] : [y])
        return {answer:failed(v) ? {failed:v.error.kind} : language==='script' ? v : String(v),calls}
    }
    const rows=worlds({K:delivery==='ready' ? [x] : [x,E,1,2,'text',true]},({K}) => evaluate(K))
    const result=rows[0].result
    const before=specified(rows,r => r,'type',isDeepStrictEqual)
    const compile=result.answer===invalid
    assert.equal(before.timing,compile || delivery==='ready' ? REQUIRED : UNSAFE,name)
    assert.equal(result.calls.length,Number(op==='custom' && !failed(x)))
    if (['int-string','int-fraction','int-reject'].includes(name)) assert.equal(result.answer,language==='script' ? 1 : '1')
    if (['opposites','product','nan'].includes(name)) assert.equal(result.answer.failed,'NaNResult')
    return {id:[language,name,delivery].join('-'),group:'expressions',language,delivery,
        before:{answer:before.timing===UNSAFE ? {$:'pending'} : result.answer,
            calls:before.timing===UNSAFE ? 0 : result.calls.length},...result,progress:diagnostic(before)}
}
function loop(language,pace,source) {
    const custom=!['direct','reverse'].includes(source)
    const generator=source.startsWith('generator')
    const empty=source==='empty',hasElse=language==='template' || pace!=='each'
    const failed=source==='throw' || source==='generator-throw'
    const sequence=traversal(literal(empty || source==='throw' ? [] : ['H','T']))
    const ordered=effects(sequence)
    const normal=ordered.otherwise && hasElse ? 'empty' : ordered.bodies.join('')
    const output=failed ? {failed:source==='throw' ? 'InvocationFailed' : 'IteratorFailed'} : normal
    const metadata=generator || failed ? undefined : sequence.items.map(item =>
        [item.value,item.loop.index0,item.loop.length,item.loop.last])
    if (metadata?.length) assert.deepEqual(metadata,[['H',0,2,false],['T',1,2,true]])
    return {id:[language,'loop',pace,source].join('-'),group:'loops',language,source,pace,
        output,calls:Number(custom),pulls:generator ? 2 : 0,metadata,
        otherwise:!failed && ordered.otherwise && hasElse,
        progress:source==='reverse' ? 'No visible T before H. Compare final HT, independent of pure helper order.' :
            generator ? 'Non-Array iteration. Keep the compiler-specific metadata probe separate.' : 'Capture before dispatch.'}
}
function control(pace,first,exit) {
    const order=traversal(literal(['H','T']))
    const got=effects(order,exit ? {returnAt:0} : {})
    const output=exit ? got.bodies[0] : got.bodies.join('')
    assert.equal(output,exit ? 'H' : 'HT')
    const rows=worlds(first ? {H:['H','W'],T:['T']} : {H:['H'],T:['T','W']},({H,T}) => exit ? H : H+T)
    const visible=specified(rows,v => v,'credit')
    assert.equal(visible.timing,exit && first===0 ? REQUIRED : UNSAFE)
    return {id:['control',pace,first,exit ? 'return' : 'write'].join('-'),group:'controls',pace,first,exit,
        returned:visible.timing===REQUIRED,output,progress:diagnostic(visible)}
}
export function* companionCases() {
    for (const language of ['script','template']) {
        for (const e of examples) for (const delivery of ['ready','held']) yield expression(language,e,delivery)
        for (const pace of ['for','each',1,2]) {
            for (const kind of ['direct','array','generator','reverse','throw','empty','generator-throw']) yield loop(language,pace,kind)
        }
    }
    for (const pace of ['for','each',1,2]) for (const first of [0,1]) for (const exit of [false,true]) yield control(pace,first,exit)
}
