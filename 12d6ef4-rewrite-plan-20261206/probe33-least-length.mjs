// probe33: D16 (8 December 2026) against the rules of plan v30, case by case.
// Runs probe24-seqwindow.mjs (v8) under RULES=v30 and RULES=v31 with DUMP, then checks that no case
// reports fewer facts under v31 (cells from either end, the exact count or the least length), and counts
// the cases that report more. Usage: node probe33-least-length.mjs   (GMAX as for probe24, default 20)
import { execFileSync } from 'child_process';
import { readFileSync, mkdtempSync } from 'fs';
import { join, dirname } from 'path';
import { tmpdir } from 'os';
import { fileURLToPath } from 'url';

const here = dirname(fileURLToPath(import.meta.url)), probe = join(here, 'probe24-seqwindow.mjs');
const dir = mkdtempSync(join(tmpdir(), 'probe33-'));
const dump = rules => {
  const f = join(dir, rules + '.json');
  execFileSync(process.execPath, ['--max-old-space-size=8192', probe], { env: { ...process.env, RULES: rules, DUMP: f, ROUTES: '', SHOWCASES: '', SHARING: '' }, stdio: ['ignore', 'ignore', 'inherit'] });
  return JSON.parse(readFileSync(f, 'utf8'));
};
const covers = (a, b) => {     // does a report every claim of b, its count or least length included?
  if (b.exact && !a.exact) return false;
  if (a.len < b.len) return false;
  const has = new Set(a.out);
  for (const x of b.out) if (!has.has(x)) {
    if (x[0] === 'B' && a.exact) { const [j, v] = x.slice(1).split('='); if (has.has(`F${a.len - 1 - +j}=${v}`)) continue; }
    return false;
  }
  return true;
};
const v30 = dump('v30'), v31 = dump('v31');
if (v30.length !== v31.length) throw new Error('case lists differ');
let fewer = 0, more = 0, longer = 0; const byOp = {}, fewerS = [], moreS = [];
for (let i = 0; i < v30.length; i++) {
  const a = v30[i], b = v31[i];
  if (a.k !== b.k) throw new Error('case order differs at ' + i);
  if (!covers(b, a)) { fewer++; if (fewerS.length < 10) fewerS.push(`${a.k}: v30 [${a.t}], v31 [${b.t}]`); continue; }
  if (!covers(a, b)) {
    more++; if (b.len > a.len && !a.exact) longer++;
    const op = a.k.slice(0, a.k.indexOf('(')); byOp[op] = (byOp[op] || 0) + 1;
    if (moreS.length < 12 && more % 997 === 1) moreS.push(`${a.k}: v30 [${a.t}], v31 [${b.t}]`);
  }
}
console.log(`${v30.length} cases; v31 reports fewer facts than v30 in ${fewer}, more in ${more} (a larger least length in ${longer})`);
console.log('more, by operation:', byOp);
for (const s of fewerS) console.log('   FEWER', s);
for (const s of moreS) console.log('   ', s);
