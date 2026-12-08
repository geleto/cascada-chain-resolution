import sys, re
p = sys.argv[1]
s = open(p, encoding='utf8').read()
# drop any previously broken suspend instrumentation line
s = re.sub(r'    suspend\(\) \{ this\.__log\?\.push\("suspend unwatch=" \+ Boolean\(this\.unwatch\)[^\n]*\n(?:[^\n]*\n)?', '', s, count=1) if 'FROM' in s else s
STACK = r'''new Error().stack.split("\n").slice(2, 13).map(x => x.trim().replace(/^at /, "").replace(/\(.*src\//, "(")).join(" <- ")'''
old = r'''    suspend() { this.__log?.push("suspend unwatch=" + Boolean(this.unwatch)); this.forward.points = undefined;'''
new = r'''    suspend() { this.__log?.push("suspend unwatch=" + Boolean(this.unwatch) + " uses=" + this.uses + "/" + this.readUses + " FROM " + ''' + STACK + r'''); this.forward.points = undefined;'''
assert old in s, "suspend anchor"
s = s.replace(old, new)
old2 = r'''        this.__log?.push("activate(" + initial + ") resolve="'''
new2 = r'''        this.__log?.push("uses=" + this.uses + "/" + this.readUses + " activate(" + initial + ") FROM " + ''' + STACK + r''' + " resolve="'''
assert old2 in s, "activate anchor"
s = s.replace(old2, new2)
open(p, 'w', encoding='utf8', newline='').write(s)
