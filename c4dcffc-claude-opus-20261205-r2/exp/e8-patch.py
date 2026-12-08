import sys
p = sys.argv[1]
s = open(p, encoding='utf8').read()
old = r'''    if (owner && !owner.open) return undefined
    return languageValues.thenValue(value, fulfillGuarded, rejectGuarded, operationContext,
        { onFulfilled, onRejected, owner, run })'''
new = r'''    if (owner && !owner.open) return undefined
    if (value && (typeof value === "object" || typeof value === "function") && typeof value.then === "function" && !(value instanceof Error)) {
        const rec = { value, called: false, owner, at: new Error().stack.split("\n").slice(3, 11).map(x => x.trim().replace(/^at /, "").replace(/\(.*src\//, "(")).join(" <- ") }
        ;(globalThis.__waits ??= []).push(rec)
        const f = onFulfilled, r = onRejected
        onFulfilled = v => { rec.called = "fulfilled"; return f(v) }
        onRejected = e => { rec.called = "rejected"; return r(e) }
        const out = languageValues.thenValue(value, fulfillGuarded, rejectGuarded, operationContext, { onFulfilled, onRejected, owner, run })
        rec.out = out
        return out
    }
    return languageValues.thenValue(value, fulfillGuarded, rejectGuarded, operationContext,
        { onFulfilled, onRejected, owner, run })'''
assert old in s
s = s.replace(old, new)
open(p, 'w', encoding='utf8', newline='').write(s)
