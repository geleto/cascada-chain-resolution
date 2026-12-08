import sys
p = sys.argv[1]
s = open(p, encoding='utf8').read()
old = "        let point = input.capturePoint?.(index, true)\n"
new = ("        // EXPERIMENT: a rear point inside the input's known tail needs no take over the history.\n"
       "        let point = input.node || index < input.tail.length ? captureSequencePoint(input, index, true, ctx) : input.capturePoint?.(index, true)\n")
assert s.count(old) == 1
s = s.replace(old, new)
open(p, 'w', encoding='utf8', newline='').write(s)
