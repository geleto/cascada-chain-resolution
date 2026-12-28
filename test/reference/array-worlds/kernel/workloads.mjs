// Public inputs of the retained work fixtures. The model decides visible
// outcomes. Physical scans, allocation and time require separate real runs.
import assert from 'node:assert/strict'
import { worlds, specified, UNSAFE, REQUIRED, diagnostic, isDeepStrictEqual, bad, call, view, run, edit,
    literal, read, nativeExport, query, repair, command, failed, version } from '../index.mjs'
import { receipt, policies } from './evidence.mjs'

const range=n => Array.from({length:n},(_,i) => i)
function measurements(rows,questions,wait) {
    const answers={},pending=[]
    for (const [q,[select,why]] of Object.entries(questions)) {
        const v=specified(rows,select,why,isDeepStrictEqual,rows.length===1)
        if (v.timing===UNSAFE) pending.push(q)
        else assert.equal(v.timing,REQUIRED)
        answers[q]=diagnostic(v)
    }
    assert.deepEqual(pending,wait)
    return {answers,pending}
}
function healthy(mode,name,form,n) {
    const policy=policies[mode]
    const before=range(n)
    const source=view(literal(before),policy)
    const E=bad('input')
    const domain=form==='producer' ? [n,...range(n),n+1,-1,E] : form==='payload' ? [0,n,E] : [0]
    const rows=worlds({K:domain},({K}) => {
        let a=form==='producer' ? call(source,'slice',0,K) : form==='payload' ? view(literal(before.with(0,K)),policy) : source
        const base=a
        let ack, out=a
        if (name==='slice') out=call(a,'slice',0,2)
        if (name==='dense') out=call(a,'toReversed')
        if (name==='append' || name==='overwrite') {
            const r=name==='append' ? run(a,'push',[9]) : run(a,'assign',[0,9])
            ack=r.result
            a=out=r.after
        }
        const value=read(out,name==='append' ? n : 0)
        return {base,a,ack,out,value,size:name==='point' ? undefined : out.length,
            same:a===base,rear:call(a,'at',-1)}
    })
    const expected=[]
    if (form==='producer') {
        if (name==='append') expected.push('ack')
        expected.push('value')
        if (name!=='point') expected.push('length')
        if (name!=='append') expected.push('rear')
    } else if (form==='payload' && ['slice','point'].includes(name)) expected.push('value')
    const timing=measurements(rows,{ack:[r => r.ack,'assignment'],value:[r => r.value,'held'],
        length:[r => r.size,'bounds'],rear:[r => r.rear,'bounds'],same:[r => r.same,'identity']},expected)
    const {base,a,ack,out,value,size,same,rear}=rows[0].result
    const intended=before.slice()
    if (name==='append') intended.push(9)
    if (name==='overwrite') intended[0]=9
    const visible=name==='slice' ? before.slice(0,2) : name==='dense' ? before.toReversed() : intended
    const prescribedWrites=name==='append' ? ['index','length'] : name==='overwrite' ? ['index'] : []
    assert.deepEqual(nativeExport(base),before)
    assert.deepEqual(nativeExport(a),intended)
    assert.deepEqual(nativeExport(out),visible)
    assert.equal(same,prescribedWrites.length===0)
    assert.equal(ack,name==='append' ? n+1 : undefined)
    assert.equal(rear,intended.at(-1))
    assert.equal(size,name==='point' ? undefined : visible.length)
    assert.equal(value,name==='append' ? 9 : visible[0])
    const publication={pending:{point:expected.includes('value'),rear:expected.includes('rear'),identity:false},
        same,rear,before:[0,n],after:[intended[0],intended.length]}
    return {mode,name,form,n,worlds:rows.length,answers:timing.answers,prescribedWrites,
        publication,pending:expected.filter(q => q!=='rear'),inputs:Number(form!=='ready')}
}

const operators={splice:[32,64,'x'],toSpliced:[32,64,'x'],copyWithin:[1,0,127],toReversed:[],with:[40,33]}
function physical(mode,method,form) {
    const args=operators[method]
    const before=range(128)
    const a=view(literal(before),policies[mode])
    const r=run(a,method,args)
    const native=before.slice()
    const out=native[method](...args)
    assert.deepEqual(nativeExport(r.after),native)
    assert.deepEqual(nativeExport(r.result),out)
    assert.deepEqual(nativeExport(a),before)
    assert.equal(r.changed,method==='splice' || method==='copyWithin')
    assert.notEqual(edit(r.after,'assign',0,'later'),a)
    // Keep an independent label for every slot. Intersect the actual
    // consumed outputs only where ready inputs prove a slot is discarded.
    const guaranteed=form!=='start' && form!=='count'
    const missing=before.filter(i => !native.includes(i) && !out.includes(i))
    const exclude=guaranteed && (method==='toSpliced' || method==='with') ? before.filter(i => !out.includes(i)) : []
    if (method==='with' && guaranteed) assert.deepEqual(exclude,[40])
    if (method==='toSpliced' && guaranteed) assert.equal(exclude.length,64)
    assert.equal(missing.length,method==='copyWithin' ? 1 : 0)
    return {mode,method,form,args,changed:r.changed,valuesChecked:true,exclude,
        before:[before[0],before.at(-1)],after:[native[0],native.at(-1)],direct:[out[0],out.at(-1)]}
}

function pastEnd(policy,method) {
    const a=view(literal(['A','B','C','D']),policy)
    const rows=worlds({K:[0,1,2,3,4,bad('probe40'),Symbol()]},({K}) => {
        const spliced=edit(a,'splice',1,K)
        return method==='none' ? spliced : edit(spliced,method)
    })
    const key=method==='none' ? 4 : 3
    const timing=measurements(rows,{point:[v => read(v,key),'bounds'],control:[v => read(v,key-1),'held']},['control'])
    assert.equal(read(rows[1].result,key),undefined)
    return {id:'probe40-'+method,key,issue:'undefined',held:'undefined',final:'undefined',timing}
}
function broken(policy,kind) {
    const E=bad('probe29')
    const path=kind==='path',key=path ? 3 : 1
    const a=view(literal(path ? [1] : [1,,]),policy)
    const out=path ? command(a,[key],'assign',['x',1],{source:'probe29'}) :
        {result:E,after:version(a,{cells:a.cells.with(1,{...a.cells[1],flag:E})})}
    const old=query(out.after)
    const fixed=command(out.after,[key],'repair')
    const ordinary=repair(fixed.after)
    const data=nativeExport(fixed.after)
    assert.equal(out.after.length,a.length)
    assert.equal(fixed.after.cells[key]?.present ?? false,false)
    assert.equal(fixed.result,undefined)
    assert.equal(old.error.kind,path ? 'PropertyValidation' : 'OperationInputFailed')
    assert.equal(failed(data),path)
    assert.equal(query(ordinary),null)
    assert.deepEqual(nativeExport(ordinary),path ? [1] : [1,,])
    const describe=x => failed(x) ? receipt(x) : x===undefined ? 'undefined' : x
    const pending=kind==='pending'
    const issue=[pending ? 'pending' : describe(out.result),a.length,true,pending ? 'pending' : receipt(old),
        'undefined',path,path ? receipt(data) : [1,{$:'hole'}]]
    return {id:'probe29-'+kind,key,issue,old:receipt(old),length:fixed.after.length,present:false,healthy:!query(fixed.after)}
}
export function* workloadCases() {
    for (const [mode,policy] of Object.entries(policies)) {
        for (const name of ['point','slice','overwrite','append','dense']) for (const form of ['ready','payload','producer']) {
            for (const n of [4,8,16]) yield {group:'healthy',...healthy(mode,name,form,n)}
        }
        for (const method of Object.keys(operators)) {
            const forms=['ready']
            if (method!=='toReversed') forms.push('sync','start')
            if (['splice','toSpliced'].includes(method)) forms.push('count','item')
            for (const form of forms) yield {group:'physical',...physical(mode,method,form)}
        }
        const name={Complete:'Complete',Stream:'Sequential',Scatter:'Unordered'}[mode]
        for (const method of ['none','shift','pop']) yield {group:'historical',name,...pastEnd(policy,method)}
        for (const kind of ['path','ready','pending']) yield {group:'historical',name,...broken(policy,kind)}
    }
}
