import assert from 'node:assert/strict'
import { M, filter, worlds, verdict, REQUIRED, OPTIONAL, UNSAFE, SAMPLE, rules, legal, forRuntime } from '../index.mjs'
import { words } from '../grammar.mjs'
import { prepare, questions, decide } from '../questions.mjs'
import { domains } from '../program/inputs.mjs'
import { oracle } from '../program/index.mjs'
import { arr, E } from './helpers.mjs'

const K={control:'K'}
const rows=worlds({K:[0,1]},() => 3)
assert.equal(verdict(rows,x => x).timing,OPTIONAL)
assert.equal(verdict(rows,x => x,() => undefined).timing,OPTIONAL)

// Keep concrete choices consistent. Independence is a sufficient test
// for deadlines, never an additional feasible history.
function checkWord(program,domains) {
    const method=program.at(-1)
    for (const word of words(program.length,[...new Set(program)],domains)) {
        if (word.program.join('/')!==program.join('/')) continue
        prepare(word.rows,method)
        return decide(word.rows,questions(method,word.rows,{history:true}))
    }
    assert.fail(program)
}
const repeated=checkWord(['growBy','trimBy'],{K:[0,1,2,E],P:[0]})
assert.equal(repeated.indexed.value,3)
assert.equal(repeated.indexed.timing,OPTIONAL)
assert.equal(repeated.indexed.clause,rules.optionalArguments)
assert(!repeated.indexed.pair)
assert.equal(forRuntime(repeated.actions).timing,REQUIRED)
assert.equal(forRuntime(repeated.indexed).timing,undefined)

// The same syntax receives different information about K. An ordinary
// rejected Promise can damage the copy. A D32 veto replaces it.
for (const [op,...args] of [['slice',0,K],['sliceCount',0,K],['with',K,1],['toSpliced',K,1,1]]) {
    const input={initial:{a:[1,2]},commands:[['b',op,'a',...args],['q','export','b']],
        controls:{K:{delivery:'reject',value:{error:'E'}}},schedule:['K']}
    const {timeline}=oracle(input)
    for (const {values} of timeline) {
        assert.equal(forRuntime(values.b).timing,REQUIRED)
        assert.equal(values.b.value.$,'managed')
    }
    assert.equal(timeline.at(-1).values.q.value.error,'E')
    const ordinary={K:[0,1,E],P:[1]}
    assert.equal(checkWord([op],ordinary).direct.timing,REQUIRED)
    const mixed={...ordinary,K:[...ordinary.K,filter('int',E)]}
    assert.equal(checkWord([op],mixed).direct.timing,UNSAFE)
}

// Outside a stated subgrammar a single new length, shape or boundary
// can disprove a plausible deadline. Pin both sides of each claim.
for (const [program,question,domain,added] of [
    [['splice'],'indexed',{K:[-1,0,1,E],P:[0]},{K:3}],
    [['growTo','pop','pop'],'direct',{K:[0,1,2,12,Infinity,undefined,E],P:[0]},{K:4}],
    [['pop','flat','reverse'],'changed',{K:[1],P:[0,undefined,E,arr()]},{P:arr(1,2)}],
    [['pop','flat','sort'],'actions',{K:[1],P:[0,undefined,E,arr()]},{P:arr(2,1)}],
    [['trimBy'],'has',{K:[-1,0,1,E],P:[E]},{K:3}],
    [['concat'],'indexed',{K:[-1,0,1],P:[0]},{K:arr()}]
]) {
    const name=program.join('/')+' '+question
    const predicted=checkWord(program,domain)[question]
    assert.equal(predicted.timing,REQUIRED,name)
    assert.equal(forRuntime(predicted).timing,undefined,name)
    assert.throws(() => legal(predicted,false),/Incomplete coverage/)
    const [key]=Object.keys(added)
    const wider={...domain,[key]:[...domain[key],added[key]]}
    const changed=checkWord(program,wider)[question]
    assert.equal(forRuntime(changed).timing,UNSAFE,name)
    assert.equal(changed.pair.length,2)
}

const resize={initial:{a:[1,2,3]},commands:[
    ['up','growBy!','a',K],['down','trimBy!','a',K],['n','read','a','length']
],controls:{K:{delivery:'held',value:1,choices:[0,1,2,{error:'E'}]}},schedule:['K']}
const trace=oracle(resize).timeline
assert.equal(trace[0].values.n.timing,OPTIONAL)
assert.equal(trace[0].values.n.clause,rules.optionalArguments)
assert.equal(trace.at(-1).values.n.timing,REQUIRED)
assert.equal(trace.at(-1).values.n.value,3)

// Reusing a raw token across different supplied positions is not a
// proof. The actual choice stays shared. A captured holder or alias
// retains its issued positions and does not create an additional use.
for (const [a,commands,value] of [
    [[K],[['q','includes','a',K]],true],
    [[0,0],[['w','set','a',K,1],['q','at','a',K]],1],
    [[0,0],[['w','set','a',[K],1],['q','read','a',K]],1],
    [[0,0],[['w','delete','a',K],['q','hasOwnAt','a',K]],false],
    [[0,0],[['w','set','a',K,K],['q','read','a',0]],0],
    [[0,0],[['w','scoped','a',0,[],'setAt',K,1],['q','at','a',K]],1],
    [[0,0],[['w','repairCall','a',[],'setAt',K,1],['q','at','a',K]],1],
    [[0,0],[['w','set','a','length',K],['q','lengthAtLeast','a',K]],true]
]) {
    const controls={K:{delivery:'held',value:1,choices:[0,1]}}
    const {timeline,worlds}=oracle({initial:{a},commands,controls,schedule:['K']})
    const point=timeline[0].values.q
    assert.equal(worlds,2)
    assert.equal(point.timing,OPTIONAL,JSON.stringify(commands))
    assert.equal(point.clause,rules.optionalArguments)
    assert.equal(point.value,value)
    assert.equal(timeline.at(-1).values.q.timing,REQUIRED)
    assert.equal(timeline.at(-1).values.q.value,value)
}
for (const [a,commands,value] of [
    [[1,1],[['w','set','a',K,1],['q','at','a',K]],1],
    [[K],[['b','capture','a'],['q','includes','b',{from:'a',path:[0]}]],true]
]) {
    const controls={K:{delivery:'never',choices:[0,1]}}
    const {q}=oracle({initial:{a},commands,controls,schedule:[]}).timeline[0].values
    assert.equal(q.timing,REQUIRED)
    assert.equal(q.value,value)
}

// 301 is outside the sampler's small numeric cuts. A raw observation
// remains ungraded on agreement until this particular dependency settles.
const supplied=Array(301).fill(7)
const p={initial:{a:[],other:[{control:'U'}]},commands:[
    ['c','concat','a',K],['q','read','c',300],['write','set','a',0,K]
],controls:{K:{delivery:'held',value:supplied},U:{delivery:'never'}},schedule:['K']}
const {timeline,counterexamples}=oracle(p)
const initial=timeline[0].values
assert.equal(initial.q.coverage,SAMPLE)
assert.equal(forRuntime(initial.q).timing,undefined)
assert.throws(() => legal(initial.q,false),/Incomplete coverage/)
assert.equal(forRuntime(initial.write).timing,REQUIRED)
assert.equal(forRuntime(timeline.at(-1).values.q).timing,REQUIRED)
assert.equal(timeline.at(-1).values.q.value,7)
assert.deepEqual(counterexamples.find(c => c.q==='q').pair.map(w => w.answer),[{$:'undefined'},7])
// No sampled part reaches this far, so the sampled reader appears
// exhausted. The real delivery still owes the outstanding pull. Closing
// before delivery cannot retract it or add it to the retained copy.
for (const close of [false,true]) {
    const commands=[['c','concat','a',K],['s','slice','c',300],['r','open','s'],['b','pull','r']]
    const input={...p,commands,parked:close ? [['return','close','r']] : undefined}
    const [path]=oracle(input).readers.r
    const stages=new Map(path)
    assert.equal(stages.get('drained')['r.0'].coverage,SAMPLE)
    assert.equal(stages.get('K')['r.0'].value,'bound')
    assert.equal(stages.get('K')['r.0.value'].value,7)
    assert.deepEqual(stages.get('order')['r.logical'].value,close ? [] : [7])
}
// A certified jump skips the known head. Pull 0 can no longer use
// that head to prove an answer about the unbounded region behind it.
{
    const commands=[['c','concat','a',K],['r','open','c'],['w','grant','r',300,301],['b','pull','r']]
    const input={...p,initial:{a:['H']},commands}
    const stages=new Map(oracle(input,'prefix').readers.r[0])
    assert.equal(stages.get('drained')['r.0'].coverage,SAMPLE)
    assert.equal(forRuntime(stages.get('K')['r.0']).value,'bound')
    assert.equal(stages.get('K')['r.0.source.index0'].value,300)
}
// A new pull *after* closing an unsampled source cannot be revived.
{
    const commands=[['c','concat','a',K],['r','open','c'],['return','close','r'],['b','pull','r']]
    const [path]=oracle({...p,commands,controls:{...p.controls,K:{delivery:'held',value:[999]}}}).readers.r
    const stages=new Map(path)
    for (const at of ['drained','K']) {
        const receipt=stages.get(at)
        assert.equal(forRuntime(receipt['r.0']).value,'done')
        assert(!('r.0.value' in receipt))
    }
    assert.deepEqual(forRuntime(stages.get('order')['r.logical']).value,[])
}
// The first sampled receipt can lose its slot under the old credit.
// That reopens the original request for disposal. A later request
// made after close must keep its own done receipt.
for (const policy of ['ordered','complete']) {
    const commands=[['c','concat','a',K],['s','slice','c',300],['d','concat','s',['Z']],
        ['r','open','d',{end:1}],['one','pull','r']]
    const parked=[['return','close','r'],['two','pull','r']]
    const stages=new Map(oracle({...p,commands,parked},policy).readers.r[0])
    assert.equal(stages.get('drained')['r.0'].coverage,SAMPLE)
    for (const at of ['parked.drained','K']) assert.equal(forRuntime(stages.get(at)['r.1']).value,'done')
    assert.equal(forRuntime(stages.get('K')['r.0.value']).value,7)
    assert.deepEqual(forRuntime(stages.get('order')['r.logical']).value,[])
}
// The sampled tail is in credit. An unsampled longer prefix moves it
// beyond the first grant, but a sufficiently wide grant keeps the tag.
for (const end of [8,400]) {
    const commands=[['c','concat','a',K,['T']],['r','open','c',{end}],['b','pull','r']]
    const paths=oracle({...p,commands}).readers.r
    assert.equal(paths.length,end===8 ? 8 : 1)
    for (const path of paths) {
        const stages=new Map(path)
        assert.equal(stages.get('drained')['r.0.value'].coverage,SAMPLE)
        assert.equal(stages.get('drained')['r.0.value'].value,'T')
        assert.equal(stages.get('K')['r.0.value'].value,end===8 ? 7 : 'T')
    }
}
// In ordered, full credit covers any number of leading cells or gaps.
// Neither a front nor a rear coordinate is needed to bind an interior survivor.
{
    const commands=[['b','concat','a',K,['C','D'],{control:'U'}],
        ['r','open','b',{fields:['first','last','length']}],['p','pull','r',2]]
    const input={...p,commands}
    const paths=oracle(input).readers.r
    assert.equal(paths.length,2)
    for (const log of paths) {
        const stages=new Map(log)
        const d=stages.get('drained')
        const keys=['r.0','r.1']
        assert.deepEqual(keys.map(k => d[k+'.value'].value).sort(),['C','D'])
        for (const k of keys) {
            for (const field of ['','.value','.source.present'])
                assert.equal(forRuntime(d[k+field]).timing,REQUIRED,k+field)
            for (const field of ['.index','.length','.source.revindex0'])
                assert.equal(d[k+field].timing,UNSAFE,k+field)
            const flag=d[k+'.value'].value==='C' ? 'last' : 'first'
            assert.equal(forRuntime(d[k+'.'+flag]).value,false)
            assert.equal(forRuntime(d[k+'.source.'+flag]).value,false)
            const after=stages.get('K')
            assert.equal(forRuntime(after[k+'.value']).value,d[k+'.value'].value)
            const index=supplied.length+(flag==='last' ? 0 : 1)
            assert.equal(forRuntime(after[k+'.index']).value,index)
            assert.equal(forRuntime(after[k+'.source.index0']).value,index)
            assert.equal(after[k+'.source.revindex0'].timing,UNSAFE)
        }
    }
    for (const policy of ['prefix','complete']) {
        const [log]=oracle(input,policy).readers.r
        assert.equal(new Map(log).get('drained')['r.0'].timing,UNSAFE)
    }
}

// A held payload cannot erase the progress proved by a closed choice
// of slices. Its own binding is due even though its value still waits.
for (const policy of ['ordered','complete']) {
    const input={initial:{a:['A','B',{control:'P'},'D','E','F','G']},
        commands:[['b','sliceCount','a',K,5],['r','open','b',{end:5}],['p','pull','r',5]],
        controls:{K:{delivery:'never',choices:[0,2]},P:{delivery:'never'}},schedule:[]}
    const paths=oracle(input,policy).readers.r
    assert.equal(paths.length,12)
    for (const path of paths) {
        const d=new Map(path).get('drained')
        const known=[]
        for (let j=0;j<5;j++) {
            const k='r.'+j
            assert.equal(forRuntime(d[k]).timing,REQUIRED,k)
            assert.equal(d[k+'.index'].timing,UNSAFE)
            const item=forRuntime(d[k+'.value'])
            if (item.timing===REQUIRED) known.push(item.value)
            else assert.equal(item.timing,UNSAFE)
        }
        assert.deepEqual(known.sort(),['D','E'])
    }
}
// Skipping A cannot skip T. Even the widest successful Array has
// at most M-1 items before T, even with unplaced evidence. K can
// supply a managed Array whose terminal follows that last indexed item.
{
    const end=M
    const commands=[['b','concat','a',K,['T']],['r','open','b',{end}],
        ['grant','grant','r',1,end],['pull','pull','r']]
    const [path]=oracle({...p,initial:{a:['A']},commands}).readers.r
    const stages=new Map(path)
    const d=stages.get('drained')
    assert.equal(forRuntime(d['r.0.value']).value,'T')
    assert.equal(forRuntime(d['r.0.source.last']).value,true)
    assert.equal(forRuntime(d['r.0.source.revindex0']).value,0)
    assert.equal(d['r.0.last'].coverage,SAMPLE)
    assert.equal(forRuntime(stages.get('K')['r.0.last']).value,true)
    assert.equal(d['r.0.index'].timing,UNSAFE)
}
// An unsampled resize can preserve a receiver rejection past an append.
// The appended cell stays source-last, but a report may follow in the loop.
{
    const commands=[['w','set','a',8,'X'],['c','concat','other',K],['s','slice','c',300],
        ['n','read','s','length'],['rz','set','a','length',{from:'n'}],['push','push!','a','Z'],
        ['r','open','a'],['p','pull','r']]
    const input={...p,initial:{a:[],other:[]},commands}
    const stages=new Map(oracle(input).readers.r[0])
    const d=stages.get('drained')
    assert.equal(forRuntime(d['r.0.value']).value,'Z')
    assert.equal(forRuntime(d['r.0.source.last']).value,true)
    assert.equal(d['r.0.last'].coverage,SAMPLE)
    assert.equal(stages.get('K')['r.0.last'].value,false)
}
p.controls.K.choices=[[],supplied]
assert.equal(forRuntime(oracle(p).timeline[0].values.q).timing,UNSAFE)
p.controls.K.choices=[[],[1,2]]
assert.throws(() => oracle(p),/outside the declared domain/)

// Suggested references stay independent through every possible cut.
for (const stage of ['before','after']) {
    const input={initial:{a:[K],b:[1]},commands:[
        ['c','slice','b'],['d','slice','b'],['r','export','a']
    ],controls:{K:{delivery:'never'},J:{delivery:'held',value:1}},schedule:['J'],
    [stage]:{J:[['w','set','c',0,{from:'a',path:[0]}]]}}
    assert.deepEqual(domains(input).K.filter(x => x?.from),[{from:'d',path:[]}])
    assert.equal(oracle(input).timeline.at(-1).values.r.timing,UNSAFE)
}
// A copy can rebind an initial name, just as a mutation can publish
// another version. A child of that new holder cannot supply its own K.
for (const stage of ['commands','parked']) {
    const input={initial:{a:[1]},commands:[['old','slice','a'],['a','concat','a',K]],
        controls:{K:{delivery:'never'}},schedule:[]}
    input[stage]??=[]
    input[stage].push(['saved','slice','a'],['q','read','saved',0])
    assert.deepEqual(domains(input).K.filter(x => x?.from),[{from:'old',path:[]}])
    assert.equal(forRuntime(oracle(input).timeline.at(-1).values.q).value,1)
}
// Raw depths reach every distinction in these small, acyclic inputs.
for (const [a,timing] of [[[[7]],REQUIRED],[[{error:'E'}],REQUIRED],[[[[7]]],OPTIONAL]]) {
    const commands=[['b','flat','a',K],['n','read','b','length'],['r','open','b'],['p','pull','r']]
    const m=oracle({initial:{a},commands,controls:{K:{delivery:'held',value:1}},schedule:['K']})
    const t=new Map(m.readers.r[0])
    assert.equal(forRuntime(m.timeline[0].values.n).timing,timing)
    assert.equal(forRuntime(t.get('drained')['r.0']).timing,timing)
    assert.equal(t.get('drained')['r.0.value'].timing,UNSAFE)
    assert.equal(t.get('K')['r.0'].timing,REQUIRED)
}
// A known edge is available even when extra lookahead would be
// needed to prove the position, the other item or the full count.
for (const [a,end,edge,due] of [
    [['done',[[7]]],2,0,true],[[[[7]],3],undefined,1,true],[[[[7]],3],2,1,false]
]) {
    const commands=[['b','flat','a',K],['r','open','b',{end}],['pull','pull','r',2]]
    const m=oracle({initial:{a},commands,controls:{K:{delivery:'held',value:1}},schedule:['K']})
    for (const log of m.readers.r) {
        const d=new Map(log).get('drained')
        for (const key of ['r.0','r.1']) {
            const onEdge=d[key+'.index'].value===edge
            const timing=onEdge && due ? REQUIRED : OPTIONAL
            assert.equal(forRuntime(d[key]).timing,timing)
            if (onEdge) {
                assert.equal(d[key+'.value'].timing,timing)
                assert.equal(d[key+'.value'].value,a[edge])
                assert.equal(d[key+(edge ? '.source.last' : '.index')].timing,timing)
            }
            assert.equal(d[key+'.length'].timing,OPTIONAL)
            assert.equal(new Map(log).get('K')[key+'.length'].timing,REQUIRED)
        }
    }
}
const raw={initial:{a:[1,2,3,4]},controls:{K:{delivery:'never'}},schedule:[]}
const keys=domains({...raw,commands:[['r','receive','a',[K]]]}).K
assert(keys.includes('length') && keys.includes('01'))
const needles=domains({...raw,initial:{a:[-0,NaN]},commands:[['r','includes','a',K]]}).K
for (const value of [-0,0,NaN]) assert.equal(needles.filter(x => Object.is(value,x)).length,1)
// An open path suffix cannot delay an already broken prefix. A
// healthy container still consumes the key, even if its value is held.
for (const [v,kind] of [[1,'ScalarLookup'],[null,'NullLookup'],[{error:'E'},'OperationInputFailed']]) {
    const commands=[['q','read','a',0,K]]
    const {q}=oracle({...raw,initial:{a:[v]},commands}).timeline[0].values
    assert.equal(forRuntime(q).timing,REQUIRED)
    assert.equal(q.value.kind,kind)
    assert.equal(q.value.source,kind==='OperationInputFailed' ? 'leaf:E' : 'q')
}
const {q:healthy}=oracle({...raw,initial:{a:[[1,2]]},commands:[['q','read','a',0,K]]}).timeline[0].values
assert.equal(healthy.timing,UNSAFE)

// No knowledge of either payload is needed to issue two bindings.
// A structural alternative on the first input has a different deadline.
for (const policy of ['ordered','prefix','complete']) {
    const listen=[['r','open','a',{end:2}],['pull','pull','r',2]]
    const pair={initial:{a:[K,{control:'J'}]},controls:{...raw.controls,J:{delivery:'never'}},
        commands:[['n','read','a','length'],...listen],schedule:[]}
    const {readers,timeline}=oracle(pair,policy)
    assert.equal(forRuntime(timeline[0].values.n).value,2)
    for (const log of readers.r) {
        const receipt=new Map(log).get('drained')
        for (const key of ['r.0','r.1']) {
            assert.equal(forRuntime(receipt[key]).value,'bound')
            assert.equal(forRuntime(receipt[key+'.length']).value,2)
            assert.equal(receipt[key+'.value'].timing,UNSAFE)
        }
    }
    const fixed=oracle({...pair,initial:{a:[K,'Z']}},policy)
    for (const log of fixed.readers.r) {
        const receipt=new Map(log).get('drained')
        const key=receipt['r.0.source.index0'].value===1 ? 'r.0' : 'r.1'
        assert.equal(forRuntime(receipt[key+'.value']).value,'Z')
    }
    // With only the end deletions B is certain. Its receipt releases
    // the other binding before either rank or the other value is known.
    for (const choices of [[0,2],[0,1,2]]) for (const value of choices) {
        const input={initial:{a:['A','B','C']},commands:[['gone','splice!','a',K,1],...listen],
            controls:{K:{delivery:'held',value,choices}},schedule:['K']}
        for (const path of oracle(input,policy).readers.r) {
            const stages=new Map(path)
            const receipt=stages.get('drained')
            if (policy==='prefix') {
                for (const n of [0,1]) assert.equal(receipt['r.'+n+'.index'].value,n)
            } else if (choices.length===3) assert.equal(receipt['r.0'].timing,UNSAFE)
            else {
                assert.equal(receipt['r.0.value'].value,'B')
                assert.equal(forRuntime(receipt['r.1']).value,'bound')
                assert.equal(receipt['r.1.value'].timing,UNSAFE)
                assert.equal(receipt['r.1.source.present'].value,true)
                for (const n of [0,1]) assert.equal(receipt['r.'+n+'.index'].timing,UNSAFE)
            }
            assert.deepEqual(stages.get('order')['r.logical'].value,input.initial.a.toSpliced(value,1))
        }
    }
    const parts={initial:{x:[]},commands:[['a','concat','x',K,['B']],...listen],
        controls:{K:{delivery:'never',choices:[['A'],{error:'E'}]}},schedule:[]}
    const flat={initial:{x:[[7],3]},commands:[['a','flat','x',K],...listen],
        controls:raw.controls,schedule:[]}
    for (const [input,tail] of [[parts,'B'],[flat,3]]) {
        const first=new Set()
        for (const log of oracle(input,policy).readers.r) {
            const receipt=new Map(log).get('drained')
            if (policy!=='ordered') {
                assert.equal(receipt['r.0'].timing,UNSAFE)
                continue
            }
            first.add(receipt['r.0.index'].value)
            for (const key of ['r.0','r.1']) {
                assert.equal(forRuntime(receipt[key]).value,'bound')
                assert.equal(forRuntime(receipt[key+'.length']).value,2)
                if (receipt[key+'.index'].value===1) assert.equal(forRuntime(receipt[key+'.value']).value,tail)
                else assert.equal(receipt[key+'.value'].timing,UNSAFE)
            }
        }
        if (policy==='ordered') assert.deepEqual(first,new Set([0,1]))
    }
}
const splice=['splice','splice!','a',K,1,'X']
const n=['n','read','a','length']
for (const growth of [['g','push!','a',5,6,7,8,9],['g','growBy!','a',5],
    ['g','scoped','a',0,[],'unshift',1,2,3,4,5]]) {
    const p={...raw,commands:[growth,splice,n]}
    assert(domains(p).K.includes(9))
    assert.equal(oracle(p).timeline[0].values.n.timing,UNSAFE)
}
// One normalized address on a literal Array covers every hit, both
// miss classes and rejection. Even a repeated use cannot affect
// the length after a bounded edit. It can affect a point value.
for (const op of ['set','delete']) {
    const commands=[['w',op,'a',K,7],n,['out','export','a']]
    const {timeline}=oracle({...raw,commands,controls:{K:{delivery:'held',value:[0,1]}},schedule:['K']})
    assert.equal(forRuntime(timeline[0].values.n).value,4)
    assert.equal(timeline.at(-1).values.out.value.kind,'InvalidPathSegment')
}
for (const commands of [[['w','set','a',K,K],n],[['w','copyWithin!','a',K,0,K],n]]) {
    const {values}=oracle({...raw,commands:[...commands,['second','read','a',1]]}).timeline[0]
    assert.equal(forRuntime(values.n).value,4)
    assert.equal(values.second.timing,UNSAFE)
}
// The value proof crosses an ordinary record handoff. A caller can
// release an arbitrary part from the suffix. Exact shape remains open.
for (const value of [supplied,[],{error:'E'}]) {
    const handoff={initial:{a:[1,2,3],o:{}},schedule:['K'],controls:{K:{delivery:'held',value}},commands:[
        ['b','concat','a',K,[5,6]],['w','set','o','saved',{from:'b',path:[]}],['x','move','o','saved'],
        ['q','at','x',-1],['slice','slice','x',-2],['copy','export','slice'],['len','read','x','length']
    ]}
    const stages=oracle(handoff).timeline
    for (const {values} of stages) {
        assert.equal(forRuntime(values.q).value,6)
        assert.deepEqual(forRuntime(values.copy).value,[5,6])
    }
    assert.equal(stages[0].values.len.timing,UNSAFE)
}
const suffix=[['b','concat','a',K,[7,{error:'E'}]],['r','toReversed','b'],
    ['x','at','r',0],['h','has','x'],['k','read','r',1],['m','read','r',2]]
const proven=oracle({...raw,commands:suffix}).timeline[0].values
assert.equal(forRuntime(proven.h).value,true)
assert.equal(forRuntime(proven.k).value,7)
assert.equal(proven.m.timing,UNSAFE)
const throughEdit=[...suffix.slice(0,2),['drop','shift!','r'],['q','read','r',0]]
assert.equal(oracle({...raw,commands:throughEdit}).timeline[0].values.q.coverage,SAMPLE)
