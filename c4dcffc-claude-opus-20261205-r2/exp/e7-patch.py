import sys
p = sys.argv[1]
s = open(p, encoding='utf8').read()
old = r'''        const { promise, resolve } = Promise.withResolvers()
        Object.defineProperty(width, "length", { value: promise, writable: true, configurable: true })
        publishWidthLength(width, promise, ctx)
        width.observeExact(resolve)
        return promise'''
new = r'''        const { promise, resolve } = Promise.withResolvers()
        const root0 = width.root()
        const rec = { width, settled: false, at: new Error().stack.split("\n").slice(2, 10).map(x => x.trim().replace(/^at /, "").replace(/\(.*src\//, "(")).join(" <- "),
            createdMin: width.minimum, createdMax: width.maximum, rootIsSelf: root0 === width, rootKind: root0.constructor?.name, rootLen: typeof root0.length,
            rootMin: root0.minimum, rootMax: root0.maximum, low: width.low, high: width.high, offset: width.offset, root0 }
        ;(globalThis.__lazy ??= []).push(rec)
        Object.defineProperty(width, "length", { value: promise, writable: true, configurable: true })
        publishWidthLength(width, promise, ctx)
        const ret = width.observeExact(n => { rec.settled = true; rec.value = n; resolve(n) })
        rec.watching = typeof ret
        return promise'''
assert old in s
s = s.replace(old, new)
open(p, 'w', encoding='utf8', newline='').write(s)
