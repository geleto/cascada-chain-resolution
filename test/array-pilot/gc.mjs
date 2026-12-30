import assert from "node:assert/strict"
import { setImmediate as turn } from "node:timers/promises"

// Cross a job boundary after the last dereference. Keep positive controls
// live through the check so collecting the entire fixture cannot pass.
export async function survivors(groups) {
    assert(global.gc,"Run with --expose-gc")
    for (let i=0;i<6;i++) {
        await turn()
        global.gc()
    }
    return Object.fromEntries(Object.entries(groups).map(([key,refs]) =>
        [key,[].concat(refs).filter(ref => ref.deref() !== undefined).length]))
}
