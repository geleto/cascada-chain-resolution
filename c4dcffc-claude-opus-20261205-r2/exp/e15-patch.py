import sys
p = sys.argv[1]
s = open(p, encoding='utf8').read()
old = "    suspend() { this.forward.points = undefined; this.unshare(); this.unwatch?.(); this.unwatch = undefined }"
new = ("    suspend() {\n        this.forward.points = undefined; this.unshare()\n"
       "        // EXPERIMENT: an unresolved selection keeps settling its data-free forward receipt.\n"
       "        if (this.resolve && this.choice?.pending) return\n"
       "        this.unwatch?.(); this.unwatch = undefined\n"
       "        if (this.resolve && this.child) this.activate(false)\n    }")
assert old in s
s = s.replace(old, new)
open(p, 'w', encoding='utf8', newline='').write(s)
