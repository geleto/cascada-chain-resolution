import assert from 'node:assert/strict'
import { REQUIRED, OPTIONAL, UNSAFE, SAMPLE, rules, views } from '../index.mjs'
import { oracle } from '../program/index.mjs'

const K = {control:'K'}, E = {error:'E'}, F = {error:'F'}
const never = {delivery:'never'}
const held = value => ({delivery:'held',value})
const input = (initial,commands,controls={},schedule=[]) => ({initial,commands,controls,schedule})
const first = p => oracle(p).timeline[0].values
const pending = (p,name) => {
    const point = first(p)[name]
    assert.equal(point.timing,UNSAFE)
    assert.equal(point.pair.length,2)
}

function hiddenInputs() {
    // A native observer can enumerate a record. The order distinguishes
    // both the pending exports and the selected delivery.
    const choices=[{first:1,last:2},{last:2,first:1}]
    for (const value of choices) {
        const p=input({a:[K]},[['q','export','a']],{K:{...held(value),choices}},['K'])
        const {timeline}=oracle(p)
        const q=timeline[0].values.q
        assert.equal(q.timing,UNSAFE)
        assert.deepEqual(q.pair.map(w => Object.keys(w.answer[0])),choices.map(Object.keys))
        assert.deepEqual(Object.keys(timeline.at(-1).values.q.value[0]),Object.keys(value))
    }

    pending(input({a:[]},[['b','concat','a',K],['q','read','b',5]],{K:never}),'q')
    for (const [a,commands,values] of [
        [[],[['n','set','a','length',K],['w','set','a',10,'Y'],['q','read','a',10]],
            [[0,{$:'undefined'}],[11,'Y']]],
        [[1],[['w','fill!','a',K],['b','flat','a'],['q','read','b','length']],
            [[0,1],[[5,6],2]]]
    ]) {
        let issued
        for (const [delivery,answer] of values) {
            const {timeline} = oracle(input({a},commands,{K:held(delivery)},['K']))
            const q = timeline[0].values.q
            assert.equal(q.timing,UNSAFE)
            if (issued) assert.deepEqual(q,issued)
            issued = q
            assert.deepEqual(timeline.at(-1).values.q.value,answer)
        }
    }

    const hole={$:'hole'}
    const pair=input({a:[K]},[['q','export','a']],{K:{
        ...held([hole,{...hole}]),choices:[[hole,hole]]
    }},['K'])
    assert.deepEqual(oracle(pair).timeline.at(-1).values.q.value,[[hole,hole]])

    // K borrows the issued version. The write after K has no path back
    // into the pending initial placement or the export captured before K.
    const child = {from:'child',path:[]}, slot = {from:'a',path:['arr']}
    const p = input({a:{arr:K},head:[1]},[
        ['child','slice','head'],['same','same','child',slot],
        ['pair','concat','head',[child,slot]],['out','export','pair'],
        ['held','export','a','arr']
    ],{K:held(child)},['K'])
    p.after = {K:[['push','push!','child',9],['latest','export','child']]}
    const {timeline} = oracle(p)
    const settled = timeline.find(t => t.when==='K').values
    assert.equal(settled.same.value,true)
    assert.deepEqual(settled.out.value,[1,[1],{reference:1}])
    assert.equal(settled.latest,undefined)
    assert.deepEqual(settled.held.value,[1])
    assert.deepEqual(timeline.at(-1).values.latest.value,[1,9])
    assert.deepEqual(timeline.at(-1).values.held.value,[1])
}

function references() {
    const src={from:'a',path:[]}
    const edit=['edit','set','a',0,2]
    const output=['out','export','b']
    const initial=input({a:[1],b:src},[edit,output])
    assert.deepEqual(first(initial).out.value,[1])
    const sync=input({a:[1],b:[]},[
        ['save','set','b',[],K],edit,output,['again','same','b',K],['fresh','same','a',K]
    ],{K:{delivery:'sync',value:src}})
    const {out,again,fresh}=oracle(sync).timeline.at(-1).values
    assert.deepEqual(out.value,[1])
    assert.equal(again.value,true)
    assert.equal(fresh.value,false)

    const delayed={...sync,commands:[['first','read','a',0]],parked:sync.commands}
    const {timeline:log}=oracle(delayed)
    assert.deepEqual(log.map(step => step.when),['issue','drained','callback.K.1','parked.issue','parked.drained'])
    assert.deepEqual(Object.keys(log[2].values),['first'])
    assert.equal(log.at(-1).values.again.value,true)

    // The label may be nested. Keep the captured input through a
    // replacement and a cycle even when the real width was unsampled.
    const shared={label:'cycle',value:[{alias:'cycle'},{label:'v',value:[K]}]}
    const p=input({a:shared,b:{alias:'v'}},[
        ['drop','set','a',[],[]],['f','flat','b'],['q','read','f',4]
    ],{K:held([3,5,6,7,9,13,14])},['K'])
    const {timeline}=oracle(p)
    assert.equal(timeline[0].values.q.coverage,SAMPLE)
    assert.equal(timeline.at(-1).values.q.value,9)

    const record={['__proto__']:[7]}
    assert.deepEqual(first(input({b:record},[output])).out.value,record)
}

function managedBindings() {
    // A public capture can be issued before the right to inspect its
    // value. Equal-looking managed values can be distinct identities.
    for (const policy of views) for (const shared of [false,true]) {
        const a=[{label:'first',value:[7]},shared ? {alias:'first'} : [7]]
        const p=input({a},[['s','sliceCount','a',K,1],['x','read','s',0],
            ['r','open','s'],['pull','pull','r']],{K:{...held(1),choices:[0,1]}},['K'])
        const {timeline,readers}=oracle(p,policy)
        const path=new Map(readers.r[0])
        const initial=path.get('drained')
        assert.equal(initial['r.0'].value,'bound')
        assert.equal(initial['r.0.index'].value,0)
        assert.equal(initial['r.0.value'].timing,shared ? REQUIRED : UNSAFE)
        assert.equal(initial['r.0.value'].timing,timeline[0].values.x.timing)
        if (!shared) {
            assert.deepEqual(initial['r.0.value'].pair,timeline[0].values.x.pair)
            assert.notEqual(initial['r.0.value'].pair[0].answer.identity,initial['r.0.value'].pair[1].answer.identity)
        }
        const value=timeline.at(-1).values.x.value
        assert.deepEqual(path.get('K')['r.0.value'].value,value)
        assert.deepEqual(path.get('order')['r.logical'].value,[value])
    }
    for (const choices of [[[1],[2]],[{n:1},{n:2}]]) {
        const p=input({a:[K]},[['x','read','a',0],['r','open','a'],['pull','pull','r']],
            {K:{...held(choices[1]),choices}},['K'])
        const {timeline,readers}=oracle(p)
        const path=new Map(readers.r[0])
        assert.equal(timeline[0].values.x.timing,UNSAFE)
        assert.equal(path.get('drained')['r.0.value'].timing,UNSAFE)
        assert.equal(path.get('K')['r.0.value'].timing,REQUIRED)
        assert.deepEqual(path.get('K')['r.0.value'].value,timeline.at(-1).values.x.value)
    }
}

function symbolBindings() {
    const symbol={$:'symbol',name:'s'}
    // Equal descriptions do not establish identity. Reading a single
    // supplied Symbol twice preserves it through copies and export.
    for (const shared of [false,true]) {
        const a=shared ? [{control:'P'},{control:'P'}] : [symbol,symbol]
        const p=input({a},[['s','sliceCount','a',K,1],['x','read','s',0],['out','export','s'],
            ['r','open','s'],['pull','pull','r']],{
            K:{...held(1),choices:[0,1]},...(shared && {P:{delivery:'ready',value:symbol}})
        },['K'])
        const {timeline,readers}=oracle(p)
        const path=new Map(readers.r[0])
        const {x,out}=timeline[0].values
        for (const point of [x,out,path.get('drained')['r.0.value']])
            assert.equal(point.timing,shared ? REQUIRED : UNSAFE)
        const value=timeline.at(-1).values.x.value
        assert.equal(value.identity,shared ? 'input.P' : 'original.a.1')
        assert.deepEqual(timeline.at(-1).values.out.value,[value])
        assert.deepEqual(path.get('K')['r.0.value'].value,value)
    }
    const p=input({a:[symbol,2],b:[K]},[['s','sort!','a',{compare:'ties'}]],{K:never})
    assert.equal(first({...p,actions:true})['host.count'].value,1)
}

function dispatch() {
    // An unused synchronous control adds no subscription obligation.
    const inputK=input({a:[1,2]},[['cut','splice!','a',2,K]],{K:{delivery:'sync',value:1}})
    const callback=oracle(inputK).timeline[0]
    assert.equal(callback.when,'callback.K.1')
    assert.deepEqual(callback.values,{})
    for (const [a,path] of [[[[1]],[0,0]],[[1],0]]) {
        const {q} = first(input({a},[['f','flag','a',path,E],['q','read','a',...[path].flat()]]))
        assert.equal(q.value.error,'E')
    }
    for (const [op,...scope] of [['scoped',1],['repairCall']]) {
        const commands = [['c',op,'a',...scope,[K],'push',2],['q','export','a']]
        const {timeline} = oracle(input({a:[[1]]},commands,{K:held(0)},['K']))
        assert.deepEqual(timeline.at(-1).values.q.value,[[1,2]])
    }
    for (const route of [['sort!'],['scoped',0,[],'sort'],['repairCall',[],'sort']]) {
        const symbol = {$:'symbol',name:'s'}
        for (const [a,compare,answer] of [
            [[2,1],'numeric',[1,2]],[['2','10'],'numeric',['2','10']],
            [[symbol,2],'numeric','ControlledCallbackFailed'],[[symbol,2],'ties',[{$:'symbol',name:'s',identity:'original.a.0'},2]]
        ]) {
            const [op,...args] = route
            const values = first({...input({a},[['c',op,'a',...args,{compare}],['q','export','a']]),actions:true})
            assert.equal(values['host.count'].value,1)
            assert.deepEqual(values.q.value.kind ?? values.q.value,answer)
        }
    }
}

function conditions() {
    for (const [signal,control,answer] of [
        [K,{delivery:'reject',value:E},['first']],[K,held(0),['first']],
        [K,held(1),['first','second']],[1,null,['first','second']]
    ]) {
        const commands = [['e','entry','a',2,'first',signal],['q','export','a']]
        const {timeline} = oracle(input({a:[]},commands,control ? {K:control} : {},control ? ['K'] : []))
        assert.equal(timeline[0].values.e.timing,UNSAFE)
        const {e,q} = timeline.at(-1).values
        if (control?.delivery==='reject') assert.equal(e.value.error,'E')
        assert.deepEqual(q.value,answer)
    }
}

function spentAllowance() {
    // The callback awaits K after its sole permitted push. The public
    // receiver, a completed copy and every cursor know the entire output.
    for (const policy of views) for (const signal of [never,{...held(0),choices:[0,false]}]) {
        const p=input({a:['A']},[
            ['e','entry','a',1,'B',K],['saved','capture','a'],['copy','slice','a'],
            ['n','read','a','length'],['all','export','a'],['point','export','a',1],
            ['prior','export','saved'],['out','export','copy'],['h','has','a'],
            ['read','read','e'],['done','export','e'],['r','open','a'],['pull','pull','r',3]
        ],{K:signal},signal===never ? [] : ['K'])
        const {timeline,readers}=oracle(p,policy)
        for (const {when,values} of timeline) {
            for (const q of ['e','read','done']) assert.equal(values[q].timing,when==='K' ? REQUIRED : UNSAFE)
            for (const [q,v] of Object.entries({n:2,'e.push':2,all:['A','B'],point:'B',
                prior:['A','B'],out:['A','B'],h:false})) {
                assert.equal(values[q].timing,REQUIRED,q)
                assert(!values[q].coverage,q)
                assert.deepEqual(values[q].value,v)
            }
        }
        for (const path of readers.r) {
            const values=new Map(path).get('drained')
            for (const key of ['r.0','r.1','r.2']) {
                assert.equal(values[key].value,key==='r.2' ? 'done' : 'bound')
                assert(!values[key].coverage)
            }
        }
    }
}

function remainingAllowance() {
    // The test can know the outcome of K without granting the runtime
    // any knowledge of the callback's next instruction.
    for (const policy of views) for (const [signal,extra] of [
        [{...held(0),choices:[0,false]},[]],
        [{...held(1),choices:[1]},['second']],
        [held({payload:'F'}),['second']],
        [{delivery:'reject',value:E},[]]
    ]) {
        const p=input({a:['A']},[
            ['e','entry','a',2,'B',K],['saved','capture','a'],['copy','slice','a'],
            ['head','slice','a',0,2],['first','export','a',0],['second','export','a',1],
            ['prefix','export','head'],['n','read','a','length'],['count','loopLength','a'],
            ['all','export','a'],['out','export','copy'],['past','read','a',3],
            ['r','open','saved'],['pull','pull','r',3],['later','push!','a','after'],
            ['last','at','a',-1],['now','export','a']
        ],{K:signal},['K'])
        const {timeline,readers}=oracle(p,policy)
        for (const {when,values} of timeline) {
            for (const [q,v] of Object.entries({first:'A',second:'B',prefix:['A','B'],
                past:{$:'undefined'},last:'after','e.push':2})) {
                assert.equal(values[q].timing,REQUIRED,q)
                assert(!values[q].coverage,q)
                assert.deepEqual(values[q].value,v)
            }
            if (when!=='K') {
                for (const q of ['e','n','count','all','out','later','now']) assert.equal(values[q].timing,UNSAFE,q)
                assert(!values['e.reserved'])
                // Even when all declared K choices agree, the witness can
                // vary only the future contribution at this checkpoint.
                const [a,b]=values.n.pair
                assert.deepEqual(a.controls.K,b.controls.K)
                assert.notDeepEqual(a.controls['e.remaining'],b.controls['e.remaining'])
                continue
            }
            const result=['A','B',...extra]
            assert.equal(values.n.value,result.length)
            assert.equal(values.count.value,result.length)
            assert.deepEqual(values.all.value,result)
            assert.deepEqual(values.out.value,result)
            assert.deepEqual(values.now.value,[...result,'after'])
            assert.equal(values['e.reserved']?.value,extra.length ? 3 : undefined)
        }
        for (const log of readers.r) {
            const path=new Map(log)
            const values=path.get('drained')
            for (const key of ['r.0','r.1']) {
                assert.equal(values[key].value,'bound')
                assert(!values[key].coverage)
                const i=values[key+'.index'].value
                assert.equal(values[key+'.value'].value,['A','B'][i])
                assert(!values[key+'.value'].coverage)
                assert.equal(values[key+'.last'].timing,i===0 ? REQUIRED : UNSAFE)
            }
            assert.equal(values['r.2'].timing,UNSAFE)
            assert.equal(path.get('K')['r.2'].value,extra.length ? 'bound' : 'done')
            assert.deepEqual(path.get('order')['r.logical'].value,['A','B',...extra])
        }
    }

    // A lookup is captured at issuance. Replacing x cannot release
    // its old first cell. A lookup of the second cell ignores K.
    for (const signal of [K,{from:'x',path:[0]},{from:'first'},{from:'x',path:[1]}]) {
        const waits=signal.path?.[0]!==1
        const p=input({a:[],x:[K,0]},[
            ['first','read','x',0],['e','entry','a',2,'B',signal],
            ['reset','set','x',[],[0]],['n','read','a','length'],['all','export','a']
        ],{K:{...held(0),choices:[0,false]}},['K'])
        const {timeline}=oracle(p)
        for (const q of ['e','n','all']) {
            const point=timeline[1].values[q]
            assert.equal(point.timing,waits ? UNSAFE : REQUIRED,q)
            assert(!point.coverage,q)
            assert.equal(timeline.at(-1).values[q].timing,REQUIRED,q)
        }
    }

    // A ready signal still crosses await. A larger declared allowance
    // can include more pushes than the test body ultimately issues.
    const {timeline}=oracle(input({a:[]},[['e','entry','a',3,'B',1],
        ['n','read','a','length'],['maybe','read','a',2],['past','read','a',3]]))
    assert.equal(timeline[0].values.n.timing,UNSAFE)
    assert.equal(timeline[0].values.maybe.timing,UNSAFE)
    assert.equal(timeline[0].values.past.timing,REQUIRED)
    assert.equal(timeline[1].values.n.value,2)
    assert.deepEqual(timeline[1].values.maybe.value,{$:'undefined'})
}

function retainedPrerequisites() {
    // All choices suppress the last append. Entry and full export still
    // owe the seal. A replacement has its own independent version.
    const choices=[0,false]
    const p=input({a:[]},[
        ['e','entry','a',2,'first',K],['old','export','a'],['done','export','e'],
        ['reset','set','a',[],'fresh'],['q','export','a']
    ],{K:{...held(0),choices}},['K'])
    const {timeline}=oracle(p)
    for (const {when,values} of timeline) {
        assert.equal(values.q.timing,REQUIRED)
        assert.equal(values.q.value,'fresh')
        for (const key of ['old','e','done']) assert.equal(values[key].timing,when==='K' ? REQUIRED : UNSAFE)
    }
    const key=first(input({a:[1]},[
        ['b','concat','a',K],['k','lengthKey','b'],['w','set','k',[],'fresh'],['q','export','k']
    ],{K:never}))
    assert.equal(key.k.timing,UNSAFE)
    assert.equal(key.q.timing,REQUIRED)
    assert.equal(key.q.value,'fresh')
    assert(!key.q.coverage)
    for (const a of [[E,1],[1,E]]) {
        const commands=[['b','concat','a',K],['s','slice','b',-4],['v','slice','s',-3],
            ['len','read','v','length'],['sc','sliceCount','v',0,0],
            ['n','has','len'],['none','has','sc']]
        for (const key of ['length',0.5,-1,'01']) commands.push(['direct'+key,'has','v',key])
        for (const [q,v] of Object.entries(first(input({a},commands,{K:never})))) {
            if (q==='n' || q==='none' || q.startsWith('direct')) {
                assert.equal(v.timing,REQUIRED,q)
                assert.equal(v.value,false,q)
            }
        }
    }
    const cut=first(input({a:[[[7]]]},[
        ['b','flat','a',K],['slice','slice','b',0,2],['n','read','slice','length']
    ],{K:never}))
    assert.equal(cut.n.timing,REQUIRED)
}

function pulls() {
    for (const policy of views) for (const wait of [false,true]) for (const parked of [false,true]) {
        const close = ['stop','close','r']
        const commands = [...wait ? [['b','slice','a',0,K]] : [],
            ['r','open',wait ? 'b' : 'a'],['p','pull','r'],...parked ? [] : [close]]
        const p = input({a:['T']},commands,wait ? {K:held(1)} : {},wait ? ['K'] : [])
        if (parked) p.parked = [close]
        for (const path of oracle(p,policy).readers.r) {
            const [,last] = path.at(-2)
            assert.equal(last['r.0'].value,'bound')
            assert.equal(last['r.0.value'].value,'T')
        }
    }
}

function deadlines() {
    // A public leaf name is not its identity. Selecting the same leaf
    // twice can be immediate. Two equally labelled failures need a pair.
    for (const same of [true,false]) {
        const a=[{error:'X',identity:'x'}, {error:'X',identity:same ? 'x' : 'y'}]
        const choices={K:{delivery:'never',choices:[0,1]}}
        const q=first(input({a},[['q','at','a',K]],choices)).q
        assert.equal(q.timing,same ? REQUIRED : UNSAFE)
        if (!same) assert.deepEqual(q.pair.map(p => p.answer.identity),['x','y'])
    }
    const compare={compare:'numeric'}
    const actions=first({...input({a:[2,1],b:[K]},[
        ['q','at','b',0],['s','sort!','a',compare]
    ],{K:never}),actions:true})
    assert.equal(actions['host.count'].value,1)
    assert.equal(actions['host.count'].coverage,undefined)
    assert.equal(actions['host.1'].coverage,undefined)

    for (const [method,n,expected] of [
        ['copyWithin!',2,REQUIRED],['copyWithin!',3,OPTIONAL],
        ['copyWithinCount!',1,REQUIRED],['copyWithinCount!',2,OPTIONAL]
    ]) {
        const p = input({a:[E,'A',F]},[['w',method,'a',K,1,n],['q','has','a']],{K:never})
        const {timing,value} = first(p).q
        assert.deepEqual([timing,value],[expected,true])
    }
    for (const neutral of [['copyWithin!',0,0,0],['fill!','X',0,0],['concat',[]]]) {
        const [op,...args]=neutral
        const src=op==='concat' ? 'again' : 'a'
        const p=input({a:[E,'A',E]},[
            ['copy','copyWithin!','a',K,1,3],['again',op,'a',...args],
            ['bool','has',src],['exact','errors',src],['out','export',src]
        ],{K:{...never,choices:[0,1,2]}})
        const values=first(p)
        for (const key of ['bool','exact','out']) {
            assert.equal(values[key].timing,OPTIONAL)
            assert.equal(values[key].clause,rules.optionalCopy)
        }
    }
    for (const discard of [[],['copy']]) {
        const p=input({a:[E,'A',F,{error:'outside'}]},[
            ['copy','copyWithin!','a',K,1,3],['whole','has','a'],
            ['part','slice','a',0,3],['partial','has','part'],
            ['reverse','toReversed','part'],['opposite','has','reverse']
        ],{K:never})
        const {whole,partial,opposite}=first({...p,discard})
        assert.equal(whole.timing,REQUIRED)
        for (const result of [partial,opposite]) {
            assert.equal(result.value,true)
            assert.equal(result.timing,OPTIONAL)
        }
    }

    for (const [a,commands,answer] of [
        [[0],[['q','includes','a',-0]],true],
        [[1,2,3],[['b','slice','a',-3],['c','slice','b',-1],['q','has','c']],false],
        [[[[1]]],[['r','set','a','length',0],['b','flat','a',K],['q','read','b','length']],0]
    ]) {
        const {timing,value} = first(input({a,other:[K]},commands,{K:never})).q
        assert.deepEqual([timing,value],[REQUIRED,answer])
    }
    const p = input({a:[[[7]]],other:[{control:'U'}]},[
        ['b','flat','a',K],['n','read','b','length']
    ],{K:held(1),U:never},['K'])
    const {timeline} = oracle(p)
    assert.equal(timeline[0].values.n.timing,OPTIONAL)
    assert.equal(timeline.at(-1).values.n.timing,REQUIRED)
}

export function programChecks() {
    hiddenInputs()
    references()
    managedBindings()
    symbolBindings()
    dispatch()
    conditions()
    spentAllowance()
    remainingAllowance()
    retainedPrerequisites()
    pulls()
    deadlines()
}
if (import.meta.main) programChecks()
