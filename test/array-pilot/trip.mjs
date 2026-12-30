import assert from "node:assert/strict"
import { fork } from "node:child_process"
import { once } from "node:events"
import { lower } from "../../src/array/lower.js"

if (process.argv.includes("--child")) {
    assert.throws(()=>lower("child",0),/Unimplemented/)
    const r=await import("../../src/index.js")
    const ctx={execution:new r.Execution(),errorContext:"fallback"}
    const a=new r.Chain([7],ctx,r.CHAIN_MODE.Scatter)
    assert.equal(r.run(a,[],"at",[0],ctx,{}),7)
} else {
    const child=fork(new URL(import.meta.url),["--child"],{windowsHide:true})
    await assert.rejects(Promise.resolve().then(()=>lower("late",0)),/Unimplemented/)
    assert.deepEqual(await once(child,"exit"),[0,null])
}
