// Positive runtime claims over inputs that are still open. The result
// of a bounded experiment alone cannot discharge these assertions.
import assert from 'node:assert/strict'
import { REQUIRED, UNSAFE, SAMPLE, forRuntime } from '../index.mjs'
import { oracle } from '../program/index.mjs'

const K={control:'K'}, P={control:'P'}, E={error:'E'}, hole={$:'hole'}
const held=value => ({delivery:'held',value})
const never={delivery:'never'}
const ref=from => ({from,path:[]})
function program(initial,commands,controls={K:never}) {
    return oracle({initial,commands,controls,schedule:Object.keys(controls).filter(k => controls[k]!==never)})
}
function due(point,value) {
    assert.equal(forRuntime(point).timing,REQUIRED)
    assert.deepEqual(point.value,value)
}
function waits(point) { assert.equal(point.timing,UNSAFE) }

// Truncation releases the unknown payload. Keeping it still permits
// handle and width delivery, but cannot certify a deep answer.
for (const n of [0,1,2]) {
    const {values,effects}=program({a:[K]},[['x','resize!','a',n],['n','read','a','length'],
        ['h','has','a'],['e','errors','a'],['o','export','a']]).timeline[0]
    due(values.x,{$:'managed',identity:'x.receiver'})
    due(values.n,n)
    due(effects.x.writes,['length'])
    due(effects.x.identity,true)
    if (!n) {
        due(values.h,false)
        due(values.e,null)
        due(values.o,[])
    } else for (const q of ['h','e','o']) waits(values[q])
}

// Point reads and reader bindings expose the same managed handle.
// A descendant can still change its export or its collected diagnostics.
for (const child of [[K],{x:K}]) {
    const m=program({a:[child]},[['q','read','a',0],['item','at','a',0],['out','export','a',0],
        ['err','errors','a',0],['r','open','a'],['p','pull','r']])
    const {q,item,out,err}=m.timeline[0].values
    const path=new Map(m.readers.r[0])
    const handle={$:'managed',identity:'original.a.0'}
    for (const point of [q,item,path.get('drained')['r.0.value']]) due(point,handle)
    due(path.get('order')['r.logical'],[handle])
    waits(out)
    waits(err)
}

// Failure of a conversion fixes the omission and its footprint. The
// outstanding member can still contribute another diagnostic.
for (const bad of [E,{$:'symbol',name:'S'}]) for (const cut of ['inner','j']) {
    const {values,effects}=program({a:[1,2],inner:[K,bad]},[['j','join','inner',','],
        ['w','splice!','a',ref(cut),0,'X'],['n','read','a','length'],
        ['has','has','a'],['errors','errors','a']]).timeline[0]
    due(values.n,2)
    due(values.has,true)
    due(effects.w.writes,['length','evidence'])
    for (const q of ['j','w','errors']) waits(values[q])
}
{
    const {values}=program({a:[1,2,3,4]},[['w','toSpliced','a',E,3,K,'x'],
        ['h','has','w'],['hit','includes','w','k',4]]).timeline[0]
    due(values.h,true)
    due(values.hit,{error:'E',kind:'OperationInputFailed',source:'leaf:E'})
}

// An implicit repair at x can still fail before the push. Its parent
// is outside that scope and the sibling remains readable.
{
    const {values}=program({a:{x:K,other:7}},[['mark','flag','a','x',E],
        ['w','repairCall','a',['x'],'push',9],['q','read','a','other']]).timeline[0]
    waits(values.w)
    due(values.q,7)
}

// Publication, the particular writes and the returned value are
// independent obligations. Payloads need not be ready to decide a write.
for (const [a,args,writes] of [
    [{x:P},['set','x',K],['assign']],
    [[P],['flag',0,K],['flag:0']],
    [[P],['fill!',K],['slot:0']],
    [[P],['reverse!'],[]],
    [[P],['repair'],[]]
]) {
    const [op,...rest]=args
    const {effects,values}=program({a},[['w',op,'a',...rest]],{P:never,K:never}).timeline[0]
    due(effects.w.writes,writes)
    due(effects.w.identity,Boolean(writes.length))
    due(effects.w.owner,writes.length ? 'w.published' : 'original.a')
    if (op==='flag') waits(values.w)
}
{
    const {effects}=program({a:[1,2]},[['w','set','a',K,P]],{P:never,K:never}).timeline[0]
    waits(effects.w.writes)
    due(effects.w.identity,true)
    due(effects.w.owner,'w.published')
}

// A cut beyond all the sampled lengths can still leave two cells.
// The receiver handle and the earlier capture can both be issued.
// The identity seen through a subsequent holder can still change.
for (const [op,...rest] of [['reverse!'],['fill!',1]]) {
    const {timeline,readers}=program({a:[],bag:[]},[['c','concat','a',K],['b','slice','c',300],
        ['old','capture','b'],['w',op,'b',...rest],['q','read','b'],['before','read','old'],
        ['p','push!','bag',ref('b')],['v','at','bag',0],['r','open','bag'],['pull','pull','r']],
        {K:held(Array(302).fill(1))})
    const path=new Map(readers.r[0])
    const {effects,values}=timeline[0]
    due(values.before,{$:'managed',identity:'b'})
    due(values.w,{$:'managed',identity:'w.receiver'})
    for (const point of [...Object.values(effects.w),values.q,values.v,path.get('drained')['r.0.value']])
        assert.equal(point.coverage,SAMPLE)
    const last=timeline.at(-1)
    due(last.effects.w.identity,true)
    due(last.effects.w.writes,['slot:0','slot:1'])
    for (const point of [last.values.q,last.values.v,path.get('K')['r.0.value']])
        due(point,{$:'managed',identity:'w.published'})
}

// When a fixed part guarantees a write, an open part can change
// the list of slots but cannot change the identity decision.
for (const [op,...rest] of [['reverse!'],['fill!',9,0,-1]]) {
    const {effects,values}=program({a:[1,2]},[['b','concat','a',K],['old','capture','b'],
        ['w',op,'b',...rest],['q','read','b'],['same','same','b',ref('old')]]).timeline[0]
    due(effects.w.identity,true)
    due(effects.w.owner,'w.published')
    waits(effects.w.writes)
    due(values.q,{$:'managed',identity:'w.published'})
    due(values.same,false)
}

// Previous contents are needed only to compare the replacement.
for (const value of ['not-a-sample',0]) {
    const {timeline,counterexamples}=program({a:K},[['w','set','a',[],value],['w.identity','export','a']],{K:held(value)})
    const {identity,writes,owner}=timeline[0].effects.w
    if (value) {
        assert.equal(identity.coverage,SAMPLE)
        assert(counterexamples.some(c => c.channel==='effects' && c.q==='w.identity' && c.when==='K'))
    } else waits(identity)
    due(writes,['root'])
    due(owner,null)
    due(timeline[0].values['w.identity'],value)
    due(timeline.at(-1).effects.w.identity,false)
}

// Growth, an explicit resize and a splice all prescribe a publication.
// Whether the precise write list needs the input is a separate question.
{
    const {effects,values}=program({a:[1]},[['c','concat','a',K],['push','push!','c',9],
        ['q','at','c',-1],['resize','resize!','a',K],['cut','splice!','a',K,1]]).timeline[0]
    for (const id of ['push','resize','cut']) {
        due(effects[id].identity,true)
        due(effects[id].owner,id+'.published')
    }
    waits(values.push)
    due(values.q,9)
    due(effects.push.writes,['length','push#2:append.0'])
    waits(effects.resize.writes)
    waits(effects.cut.writes)
}

// The second producer awaits the first seal. Its first push and the
// preceding reserved push need the count but neither payload.
{
    const {timeline}=program({a:[]},[['e','entry','a',2,P,K],['f','entry','a',2,'F',ref('e')],
        ['tail','at','a',-1]],{K:held(1),P:never})
    for (const key of ['e','f','f.push']) waits(timeline[1].values[key])
    const {values}=timeline.at(-1)
    for (const key of ['e','f']) due(values[key],{$:'undefined'})
    due(values['e.reserved'],2)
    due(values['f.push'],3)
    due(values.tail,'F')
}

// The last indexed member survives either input. A managed part can
// bring an unplaced loss, even if every sampled host part was clean.
for (const value of [[7],ref('b')]) {
    const m=program({a:[],b:[1]},[['w','splice!','b',E,0,'lost'],
        ['c','concat','a',K,['T']],['r','open','c'],['p','pull','r']],{K:held(value)})
    const path=new Map(m.readers.r[0]), before=path.get('drained')
    due(before['r.0.value'],'T')
    due(before['r.0.source.last'],true)
    due(before['r.0.source.revindex0'],0)
    assert.equal(before['r.0.last'].coverage,SAMPLE)
    due(path.get('K')['r.0.last'],Array.isArray(value))
}

// A pending diagnostic has a fixed role. In an open producer, only the
// unconditional push can be used until the choice of a second push.
{
    const listen=[['r','open','a',{end:1}],['p','pull','r']]
    const m=program({a:[]},[['mark','missing','a',K],['tail','push!','a','T'],
        ['q','read','a',1],...listen])
    due(m.timeline[0].values.q,'T')
    const receipt=new Map(m.readers.r[0]).get('drained')
    due(receipt['r.0'],'bound')
    waits(receipt['r.0.value'])
    const open=program({a:[]},[['e','entry','a',2,'first',K],['n','read','a','length'],
        ['all','export','a'],...listen])
    const stage=new Map(open.readers.r[0]).get('drained')
    due(stage['r.0.value'],'first')
    waits(stage['r.0.last'])
    waits(open.timeline[0].values.n)
    waits(open.timeline[0].values.all)
}

// Reader proofs run after the whole schedule. The later value of K
// cannot narrow the earlier domain, even if no direct read requested
// the same proof at issuance. The 301st cell disproves one sampled Z.
for (const value of [0,1]) for (const withRead of [false,true]) {
    const m=program({empty:[],a:['Z']},[
        ['all','concat','empty',P],['tail','slice','all',300],['fallback','concat','tail',['Z']],
        ['item','read','fallback',0],['b','concat','a',[ref('item')]],['s','sliceCount','b',K,1],
        ...withRead ? [['x','read','s',0]] : [],['r','open','s'],['pull','pull','r']
    ],{K:{...held(value),choices:[0,1]},P:held(Array(301).fill('Y'))})
    const path=new Map(m.readers.r[0])
    const early=path.get('drained')
    due(early['r.0'],'bound')
    assert.equal(early['r.0.value'].coverage,SAMPLE)
    if (withRead) assert.equal(m.timeline[1].values.x.coverage,SAMPLE)
    const selected=path.get('K')['r.0.value']
    if (value) assert.equal(selected.coverage,SAMPLE)
    else due(selected,'Z')
    due(path.get('P')['r.0.value'],value ? 'Y' : 'Z')
}

// The last copy records the receipts already obtained. A pending
// payload or an unexamined tail cannot invalidate those receipts.
for (const policy of ['ordered','prefix','complete']) {
    const p={initial:{a:[1,K]},commands:[['r','open','a'],['p','pull','r',3]],
        controls:{K:never},schedule:[]}
    for (const log of oracle(p,policy).readers.r) {
        const t=new Map(log)
        const receipts=t.get('drained')
        const second=receipts['r.0.index'].value===1 ? 'r.0' : 'r.1'
        waits(receipts[second+'.value'])
        due(t.get('order')['r.logical'],[1,{$:'pending'}])
    }
}
{
    const p=program({a:['H']},[['b','concat','a',K],['r','open','b',{end:1}],['p','pull','r']])
    const order=new Map(p.readers.r[0]).get('order')
    due(order['r.byRank'],[[0,'r.0']])
    due(order['r.logical'],['H'])
}

// A fixed endpoint and the width of its remainder can ignore pending
// payloads. Removing that pending payload instead still needs its value.
for (const op of ['shift!','pop!']) {
    const a=op==='shift!' ? [hole,P] : [P,hole]
    const {values}=program({a},[['first',op,'a'],['n','read','a','length'],['held',op,'a']],{P:never}).timeline[0]
    due(values.first,{$:'undefined'})
    due(values.n,1)
    waits(values.held)
}

// A comparison-free singleton can carry an unresolved payload. Default
// sort can still require conversion but never calls a supplied comparator.
for (const op of ['sort!','toSorted']) {
    const p={initial:{a:[P],b:[2,P]},commands:[
        ['s',op,'a',K],['status','poisoned','s'],['n','read','s','length'],['out','export','s'],
        ['default',op,'b']
    ],controls:{K:never,P:never},schedule:[],actions:true}
    const {values}=oracle(p).timeline[0]
    due(values.s,{$:'managed',identity:op==='sort!' ? 's.receiver' : 's'})
    due(values.status,false)
    due(values.n,1)
    due(values['host.count'],0)
    waits(values.out)
    waits(values.default)
}

// A key may miss, reject or select a present cell or hole. No such
// assignment changes width. A repair can clear the rejection alone.
{
    const {values}=program({a:[1,hole,3]},[
        ['write','set','a',K,P],['fix','repair','a'],['n','read','a','length'],['at','read','a',1]
    ],{K:never,P:never}).timeline[0]
    due(values.fix,{$:'undefined'})
    due(values.n,3)
    waits(values.at)
}

// Keep the width bound through the intervening push. The last slice
// contains one slot, but the second insertion can still supply its value.
{
    const {values}=program({a:['A','B']},[
        ['one','splice!','a',K,0,'X'],['push','push!','a','T'],['two','splice!','a',P,0,'Y'],
        ['tail','slice','a',-1],['n','read','tail','length'],['at','read','tail',0]
    ],{K:never,P:never}).timeline[0]
    due(values.n,1)
    waits(values.at)
}

// Keep the other field live even after the first child is repaired.
// Clearing an explicit flag always changes this record's identity.
// A bare child can be healthy or carry independent repair work.
for (const flagged of [true,false]) {
    const commands=[
        ['lost','resize!','u',E],['child','concat','u',[9]],
        ...flagged ? [['mask','flag','a','x',E]] : [],
        ['old','capture','a'],['fix','repair','a','x'],['after','capture','a'],
        ['again','repair','a','x'],['repeated','same','a',ref('after')],
        ['same','same','a',ref('old')],['sibling','read','a','y'],['first','read','a','x',0],['tail','read','a','x',1]
    ]
    const m=program({a:{x:K,y:P},u:[]},commands,{K:held(ref('child')),P:never})
    const t=m.timeline[0].values
    due(t.fix,{$:'undefined'})
    due(t.again,{$:'undefined'})
    due(t.repeated,true)
    if (flagged) {
        due(t.mask,{error:'E',kind:'OperationInputFailed',source:'leaf:E'})
        due(t.same,false)
    } else waits(t.same)
    const settled=m.timeline.at(-1).values
    due(settled.same,false)
    due(settled.first,9)
    assert.equal(forRuntime(settled.tail).value.error,'E')
    waits(settled.sibling)
}

// All sampled cuts here are empty. A longer delivery exposes a real
// write. Capture and a mandatory length write have fixed identities.
for (const [op,...args] of [['reverse!'],['fill!',42],['splice!',0,0]]) {
    const m=program({a:[],box:[]},[
        ['s','concat','a',K],['b','slice','s',300],['old','capture','b'],
        ['prior','same','b',ref('old')],['edit',op,'b',...args],
        ['store','push!','box',ref('b')],['member','includes','box',ref('old')],
        ['same','same','b',ref('old')]
    ],{K:held(Array(303).fill(1))})
    const t=m.timeline[0].values
    due(t.prior,true)
    for (const q of ['same','member']) {
        if (op==='splice!') due(t[q],false)
        else assert.equal(t[q].coverage,SAMPLE)
        due(m.timeline.at(-1).values[q],false)
    }
}

// A bounded selector is exhausted independently of the unbounded
// payload. The same payload can still decide a neighboring selection.
{
    const {values}=program({a:[1]},[
        ['cut','slice','a',0,K],['b','concat','cut',[P,0,0]],
        ['q','read','b',2],['prior','read','b',1],['t','has','q']
    ],{K:never,P:never}).timeline[0]
    due(values.q,0)
    due(values.t,false)
    waits(values.prior)
}

// The ordinary host input can change the contents of a copy without
// vetoing its construction. Later cuts can still expose that uncertainty.
{
    const {values}=program({a:[P,1]},[
        ['cut','slice','a',0,K],['again','slice','cut',-1],['count','sliceCount','cut',0,1],
        ['changed','with','cut',0,'X'],['spliced','toSpliced','a',K,1,'X'],
        ['n','read','again','length'],['point','read','count',0],['item','at','spliced',-1]
    ],{K:never,P:never}).timeline[0]
    for (const id of ['cut','again','count','changed','spliced']) due(values[id],{$:'managed',identity:id})
    for (const id of ['n','point','item']) waits(values[id])
}
{
    const {values}=program({a:['H','I']},[
        ['b','concat','a',K,['S','T']],['front','slice','b',0,2],['back','slice','b',-2],
        ['inside','slice','b',1,-1],['f','export','front'],['t','export','back'],
        ['head','read','inside',0],['tail','at','inside',-1],['unknown','read','inside',1],
        ['write','fill!','inside','X'],['removed','splice!','inside',1,1]
    ]).timeline[0]
    due(values.f,['H','I'])
    due(values.t,['S','T'])
    due(values.head,'I')
    due(values.tail,'S')
    waits(values.unknown)
    due(values.write,{$:'managed',identity:'write.receiver'})
    due(values.removed,{$:'managed',identity:'removed'})
}

// D30. A hidden payload never enters a missed copy. An existing
// hidden member can enlarge the diagnostic of a failed selection.
{
    const {values}=program({a:['A'],b:['B',K]},[
        ['copy','with','a',5,K],['v','read','copy',0],['rejected','has','copy'],
        ['clean','repair','copy'],['out','export','copy'],
        ['s','slice','b',E],['f','read','s',0],['known','has','f'],['detail','errors','f']
    ]).timeline[0]
    due(values.v,'A')
    due(values.rejected,true)
    due(values.out,['A'])
    due(values.known,true)
    waits(values.detail)
}

// The placeholder can obstruct a search but cannot be a certain hit.
{
    const {values}=program({a:[K,'X']},[
        ['hit','includes','a','X',-2],['first','indexOf','a','X'],['last','lastIndexOf','a','X'],
        ['beyond','includes','a',K,2],['extra','slice','a',1,2,K],['out','export','extra']
    ]).timeline[0]
    due(values.hit,true)
    waits(values.first)
    due(values.last,1)
    due(values.beyond,false)
    due(values.out,['X'])
}

// The structural role of a hole and the pending cause masking it
// have different lifetimes. Repair restores the prior absence.
{
    const {values}=program({a:[hole,7]},[
        ['flag','flag','a',0,K],['has','has','a'],['wait','errors','a'],
        ['flat','flat','a',0],['out','export','flat'],
        ['repair','repair','a',0],['clean','has','a']
    ]).timeline[0]
    due(values.has,true)
    waits(values.wait)
    due(values.out,[7])
    due(values.clean,false)
}

// The minimum width protects a prefix from a rear cut or a suffix
// from a front cut. Moving the boundary by one restores a dependency.
for (const n of [2,3]) {
    const {values}=program({a:[1,2,3]},[
        ['b','concat','a',K],['w','fill!','b',0,0,-n],['copy','with','b',2,9],
        ['v','read','copy',0],['c','concat','a',K,['T']],['tail','slice','c',n],
        ['last','at','tail',-1]
    ]).timeline[0]
    if (n===2) due(values.v,0)
    else waits(values.v)
    due(values.last,'T')
}
for (const count of [1,2]) {
    const {values}=program({a:[1]},[
        ['b','concat','a',K,[9]],['cut','splice!','b',-3,count],['v','at','b',-1]
    ]).timeline[0]
    if (count===1) due(values.v,9)
    else waits(values.v)
}
