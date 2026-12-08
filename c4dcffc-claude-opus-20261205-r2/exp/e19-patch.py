import sys
p = sys.argv[1]
s = open(p, encoding='utf8').read()
old = """            threshold = use.threshold = new InsertionThreshold(this, bound)
            releaseOnClose(work, () => threshold.close())"""
new = """            threshold = use.threshold = new InsertionThreshold(this, bound)
            // EXPERIMENT: a later caller of the shared use must not reuse a threshold closed with its first work.
            releaseOnClose(work, () => { threshold.close(); if (use.threshold === threshold) use.threshold = undefined })"""
assert s.count(old) == 1
s = s.replace(old, new)
open(p, 'w', encoding='utf8', newline='').write(s)
