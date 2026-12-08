import sys
p = sys.argv[1]
s = open(p, encoding='utf8').read()
old = "function omitClippedEdge(source, count, back, ctx) {\n    const path = []\n    let part = source, result\n    for (;;) {\n"
new = "function omitClippedEdge(source, count, back, ctx) {\n    const path = []\n    let part = source, result\n    globalThis.__omitCalls = (globalThis.__omitCalls ?? 0) + 1\n    for (;;) {\n        globalThis.__omitSteps = (globalThis.__omitSteps ?? 0) + 1\n"
assert old in s
s = s.replace(old, new)
open(p, 'w', encoding='utf8', newline='').write(s)
