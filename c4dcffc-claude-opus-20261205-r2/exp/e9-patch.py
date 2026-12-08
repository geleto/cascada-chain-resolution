import sys
p = sys.argv[1]
s = open(p, encoding='utf8').read()
old = r'''        this.forward = { signal: { pending: promise }, project: node => node, selection: this }
        this.resolve = resolve
    }'''
new = r'''        this.forward = { signal: { pending: promise }, project: node => node, selection: this }
        this.resolve = resolve
        this.__id = (globalThis.__sel ??= []).push(this) - 1
        this.__at = new Error().stack.split("\n").slice(2, 9).map(x => x.trim().replace(/^at /, "").replace(/\(.*src\//, "(")).join(" <- ")
        this.__log = []
    }'''
assert old in s
s = s.replace(old, new)
# log activate / suspend / wake / build
s = s.replace(r'''    activate(initial = true) {
        if (!this.resolve) return''', r'''    activate(initial = true) {
        this.__log?.push("activate(" + initial + ") resolve=" + Boolean(this.resolve) + " choicePending=" + Boolean(this.choice?.pending) + " child=" + Boolean(this.child))
        if (!this.resolve) return''')
s = s.replace(r'''    suspend() { this.forward.points = undefined;''', r'''    suspend() { this.__log?.push("suspend unwatch=" + Boolean(this.unwatch)); this.forward.points = undefined;''')
s = s.replace(r'''        if (signal?.pending) this.unwatch = watchSignal(signal, this.wake, this.ctx)''', r'''        if (signal?.pending) { this.unwatch = watchSignal(signal, this.wake, this.ctx); this.__log.push("watch " + (signal === this.choice ? "choice" : "child-signal") + " -> " + typeof this.unwatch) }''')
open(p, 'w', encoding='utf8', newline='').write(s)
