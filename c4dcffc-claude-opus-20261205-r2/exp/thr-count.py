import sys
p = sys.argv[1]
s = open(p, encoding='utf8').read()
old = "        this.records = ranks.records\n        this.ctx = ranks.ctx\n"
new = old + "        globalThis.__thr = (globalThis.__thr ?? 0) + 1; globalThis.__thrRecords = (globalThis.__thrRecords ?? 0) + ranks.records.length\n"
assert s.count(old) == 1
s = s.replace(old, new)
open(p, 'w', encoding='utf8', newline='').write(s)
