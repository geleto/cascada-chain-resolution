import assert from 'node:assert/strict'

const [revision,mode='Unordered',order='payloads-first']=process.argv.slice(2)
const r=await import(new URL('../'+revision+'/src/index.js',import.meta.url))
const tick=()=>new Promise(setImmediate)
let cases=0
for(const name of ['undefined','null','false','zero','negative-zero','NaN','bigint','symbol','string','record','cycle','reject']){
    const ctx={execution:new r.Execution(),errorContext:'mixed placement history'}
    const bind=x=>new r.Chain(x,ctx,r.CHAIN_MODE[mode])
    const symbol=Symbol('payload'), cycle={v:21};cycle.self=cycle
    const values={undefined:undefined,null:null,false:false,zero:0,'negative-zero':-0,NaN:NaN,bigint:2n,symbol,string:'v',record:{v:17},cycle}
    const v=values[name], reason=new TypeError('stored input')
    const anArray=new Array(4);anArray[0]='A';anArray[3]='D'
    const source=bind(anArray), width=Promise.withResolvers(), item=Promise.withResolvers()
    const mut={mutationScopeDepth:0}
    r.run(source,[],'splice',[1,width.promise],ctx,mut)
    const oldLength=r.run(source,[],'push',[item.promise],ctx,mut)
    const snapshot=bind(r.lookupPath(source,[],ctx))
    const before=r.lookupPath(snapshot,[3],ctx)
    const laterWrite=r.assignPath(source,[3],99,ctx)
    function deliver(){if(name==='reject')item.reject(reason);else item.resolve(v)}
    if(order==='width-first')width.resolve(1);else deliver()
    await tick()
    if(order==='width-first')deliver();else width.resolve(1)
    await tick()
    assert.equal(await oldLength,4)
    await laterWrite
    const current=await r.export(source,[],ctx)
    assert.equal(current.length,4);assert.equal(1 in current,false);assert.equal(current[3],99)
    if(name==='reject'){
        assert.equal((await r.getErrors(snapshot,[],ctx)).cause,reason)
        const old=await before;assert.equal(old.cause,reason)
    }else{
        const old=await before, out=await r.export(snapshot,[],ctx)
        assert.equal(out.length,4);assert.equal(1 in out,false);assert.equal(3 in out,true)
        if(name==='cycle'){assert.equal(out[3].self,out[3]);assert.equal(old.self,old);assert.equal(out[3].v,21)}
        else if(name==='record'){assert.deepEqual(out[3],{v:17});assert.notEqual(out[3],v)}
        else {assert(Object.is(old,v));assert(Object.is(out[3],v))}
    }
    assert.equal(ctx.execution.fatalError,null)
    cases++
}
console.log(JSON.stringify({revision,mode,order,cases}))
