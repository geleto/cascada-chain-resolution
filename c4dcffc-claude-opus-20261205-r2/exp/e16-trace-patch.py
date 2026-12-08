import sys, re
p = sys.argv[1]
s = open(p, encoding='utf8').read()
# remove a previously broken trace line if present
s = re.sub(r"    if \(globalThis\.__omitCalls === 50[^\n]*\n(?:[^\n]*\n)?(?=        globalThis|    for)", "", s)
old = "    globalThis.__omitCalls = (globalThis.__omitCalls ?? 0) + 1\n"
new = old + r"""    if (globalThis.__omitCalls === 50 && globalThis.__trace) console.log(new Error().stack.split("\n").slice(1, 24).map(x => x.trim().replace(/\(.*src\//, "(")).join("\n  "))
"""
assert s.count(old) == 1
s = s.replace(old, new)
open(p, 'w', encoding='utf8', newline='').write(s)
