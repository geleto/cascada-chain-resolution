import sys
p = sys.argv[1]
s = open(p, encoding='utf8').read()
old = "    suspend() { this.forward.points = undefined; this.unshare(); this.unwatch?.(); this.unwatch = undefined }"
new = "    suspend() {\n        this.forward.points = undefined; this.unshare()\n        // EXPERIMENT: an undecided choice keeps its data-free watcher so its forward receipt settles.\n        if (this.resolve && this.choice?.pending) return\n        this.unwatch?.(); this.unwatch = undefined\n    }"
assert old in s
s = s.replace(old, new)
open(p, 'w', encoding='utf8', newline='').write(s)
