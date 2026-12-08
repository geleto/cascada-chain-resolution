// probe31: the window rules before D15 (rule0) and with D15's split (rule2), side by side over
// probe24-seqwindow's states and arguments: soundness, facts gained or lost, and write-order dependence.
// Possible-worlds checker for the Sequential "window" model.
// Abstract state = template array of cells:
//   known token (string), 'ERR' (structural Error, established content),
//   'W' (window cell: position known, content unknown to Sequential),
//   'G' (gap: unknown count >= 0, unknown content). At most one G.
// Canonical form: all W/G cells form one contiguous hull; if the hull holds a G,
// the hull is a single G (count unknown).
// Concrete worlds: G -> g fresh unknown tokens, g in [0, GMAX]; W -> one fresh unknown.
// Each rule maps an abstract state to an abstract result. The checker applies the
// real JS operation to every world and every value of a failed control, then checks
// that every claim of the rule holds in all results (soundness) and reports facts
// that hold in all results but the rule does not claim (precision loss).

const GMAX = 9, FAIL = 'FAIL';
let fid = 0;
const unk = () => '?' + (fid++);
const isUnk = t => typeof t === 'string' && t[0] === '?';
const isWin = c => c === 'W' || c === 'G';

function canon(T) {
  if (!T.includes('G')) return T.map(c => c === 'W' ? 'ERR' : c);   // known count: no window, Error cells
  let a = T.findIndex(isWin), b = T.length - 1 - [...T].reverse().findIndex(isWin);
  if (a < 0) return T.slice();
  const hull = T.slice(a, b + 1);
  if (hull.includes('G')) return [...T.slice(0, a), 'G', ...T.slice(b + 1)];
  return [...T.slice(0, a), ...hull.map(() => 'W'), ...T.slice(b + 1)];
}
// origin of each fresh unknown token: 'WC' (an old window cell), 'ERR@k' (the Error cell at template index k), 'CAUSE'
const origin = new Map();
const unkFrom = o => { const t = unk(); origin.set(t, o); return t; };
function worldsOf(T) {
  const p = T.indexOf('G');
  const conc = (cells, off) => cells.map((c, i) => c === 'W' ? unkFrom('WC') : c === 'ERR' ? unkFrom('ERR@' + (i + off)) : c);
  if (p < 0) return [conc(T, 0)];
  const out = [];
  for (let g = 0; g <= GMAX; g++) out.push([...conc(T.slice(0, p), 0), ...Array.from({ length: g }, () => unkFrom('WC')), ...conc(T.slice(p + 1), p + 1)]);
  return out;
}

// ---------- concrete JS semantics on token arrays ----------
const norm = (L, n) => n < 0 ? Math.max(L + n, 0) : Math.min(n, L);
const C = {
  splice(a, s, d, items) { a = a.slice(); const r = d === undefined ? a.splice(s) : a.splice(s, d); a.splice(norm(a.length + r.length, s), 0, ...items); return { a, r: null, rm: r }; },
  push(a, items) { return { a: [...a, ...items], r: a.length + items.length }; },
  unshift(a, items) { return { a: [...items, ...a], r: a.length + items.length }; },
  pop(a) { return { a: a.slice(0, -1), r: a.length ? a[a.length - 1] : 'undef' }; },
  shift(a) { return { a: a.slice(1), r: a.length ? a[0] : 'undef' }; },
  reverse(a) { return { a: a.slice().reverse(), r: null }; },
  setLength(a, n) { return { a: n <= a.length ? a.slice(0, n) : [...a, ...Array(n - a.length).fill('H')], r: null }; },
  setIndex(a, i, v) { const b = a.slice(); while (b.length < i) b.push('H'); b[i] = v; return { a: b, r: null }; },
  fill(a, v, s, e) { const L = a.length, S = norm(L, s ?? 0), E = e === undefined ? L : norm(L, e); return { a: a.map((x, i) => i >= S && i < E ? v : x), r: null }; },
  slice(a, s, e) { const L = a.length, S = norm(L, s ?? 0), E = e === undefined ? L : norm(L, e); return { a: a.slice(S, Math.max(S, E)), r: null }; },
  at(a, i) { const L = a.length, k = i < 0 ? L + i : i; return { a, r: k >= 0 && k < L ? a[k] : 'undef' }; },
  length(a) { return { a, r: a.length }; },
  concat(a, parts) { return { a: [...a, ...parts.flat()], r: null }; },
  del(a, i) { const b = a.slice(); if (i < b.length) b[i] = 'H'; return { a: b, r: null }; },
  copyWithin(a, t, s, e) { return { a: a.slice().copyWithin(t, s, e), r: null }; },
  with(a, i, v) { const L = a.length, k = i < 0 ? L + i : i; if (k < 0 || k >= L) return { a: ['ROOTERR'], r: null }; const b = a.slice(); b[k] = v; return { a: b, r: null }; },
};
// Expand a failed control into its domain for one concrete world.
function concreteResults(op, args, w) {
  const L = w.length, dom = (lo, hi) => Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
  const outs = [];
  const expand = (vals, k, acc) => {
    if (k === vals.length) { outs.push(C[op](w, ...acc)); return; }
    const v = vals[k];
    if (v === FAIL) {
      const d = op === 'splice' && k === 1 ? dom(0, L + 1) : dom(-L - 1, L + 1);
      for (const x of d) expand(vals, k + 1, [...acc, x]);
    } else if (v && v.failedPart) {
      // failed concat part: an unknown non-Array value, or an Array of any length
      for (let n = 0; n <= GMAX; n++) { expand(vals, k + 1, [...acc, Array.from({ length: n }, () => unkFrom('CAUSE'))]); }
    } else expand(vals, k + 1, [...acc, v]);
  };
  if (op === 'concat') {
    const ps = args[0];
    const rec = (i, acc) => {
      if (i === ps.length) { outs.push(C.concat(w, acc)); return; }
      if (ps[i] === FAIL) { for (let n = 0; n <= GMAX; n++) rec(i + 1, [...acc, Array.from({ length: n }, () => unkFrom('CAUSE'))]); }
      else rec(i + 1, [...acc, ps[i]]);
    };
    rec(0, []);
    return outs;
  }
  expand(args, 0, []);
  return outs;
}

// ---------- the proposed window rules ----------
const W = n => Array(n).fill('W');
function rule0(op, args, T0) {
  const T = T0.slice(), p = T.indexOf('G'), q = p < 0 ? 0 : T.length - 1 - p;
  const known = p < 0, L = T.length;
  const R = (t, r = 'E') => ({ T: canon(t), r });
  const front = (s, d, items) => {             // splice anchored at front coordinate s >= 0
    if (known) { const a = T.slice(); d === undefined ? a.splice(s) : a.splice(s, d); a.splice(Math.min(s, a.length), 0, ...items); return a; }
    if (d === undefined) {
      if (s <= p) return [...T.slice(0, s), ...items];
      if (s <= p + q) return [...T.slice(0, p), ...W(s - p), ...items];
      return [...T.slice(0, p), 'G', ...items];
    }
    if (s + d <= p) { const a = T.slice(); a.splice(s, d, ...items); return a; }
    if (s <= p) return [...T.slice(0, s), ...items, 'G', ...T.slice(p + 1).slice(s + d - p)];
    if (s <= p + q) return [...T.slice(0, p), 'G', ...T.slice(p + 1).slice(s + d - p)];
    return [...T.slice(0, p), 'G'];
  };
  const back = (t, d, items) => {              // splice anchored at back offset t >= 0
    if (known) return front(Math.max(L - t, 0), d, items);
    const B = T.slice(p + 1), F = T.slice(0, p);
    if (t <= q) { const a = T.slice(); a.splice(L - t, d === undefined ? t : Math.min(d, t), ...items); return a; }
    if (t > p + q) return d === undefined ? ['G', ...items] : ['G'];
    const Fk = F.slice(0, p + q - t);
    if (d === undefined) return [...Fk, 'G', ...items];
    const dd = Math.min(d, t), after = t - dd;
    if (after <= q) return [...Fk, 'G', ...items, ...B.slice(q - after)];
    return [...Fk, 'G', ...B];
  };
  const coord = n => n < 0 ? { back: -n } : { front: n };
  switch (op) {
    case 'splice': {
      let [s, d, items] = args;
      // a count that reaches the end in every outcome acts as an omitted count
      if (d === Infinity) d = undefined;
      if (typeof d === 'number') {
        if (s !== FAIL && s < 0 && d >= -s) d = undefined;
        else if (known && (s === FAIL ? d >= L : d >= L - norm(L, s))) d = undefined;
      }
      if (s === FAIL || d === FAIL) {
        if (known) {
          if (s === FAIL && d !== FAIL) {
            if (L === 0) return R(items.slice());
            if (d === undefined) return R(['G', ...items]);
            if (d === 0) return R(items.length ? W(L + items.length) : T);
            return R(['G']);
          }
          const S = s === FAIL ? null : norm(L, s);
          if (S === null) return R(L === 0 ? items.slice() : ['G']);
          if (S === L) return R([...T, ...items]);
          return R([...T.slice(0, S), ...items, 'G']);
        }
        if (s === FAIL) return R(d === undefined ? ['G', ...items] : ['G']);
        const c = coord(s);
        if (c.front !== undefined) return R(c.front <= p ? [...T.slice(0, c.front), ...items, 'G'] : [...T.slice(0, p), 'G']);
        return R([...T.slice(0, c.back <= q ? p : Math.max(0, p + q - c.back)), 'G']);
      }
      const c = coord(s);
      return R(c.front !== undefined ? front(c.front, d, items) : back(c.back, d, items));
    }
    case 'push': { const t = back(0, 0, args[0]); return R(t, known ? L + args[0].length : 'E'); }
    case 'unshift': { const t = front(0, 0, args[0]); return R(t, known ? L + args[0].length : 'E'); }
    case 'pop': {
      if (known) return R(T.slice(0, -1), L ? (isWin(T[L - 1]) || T[L - 1] === 'ERR' ? 'E' : T[L - 1]) : 'undef');
      return R(back(1, 1, []), q >= 1 && !isWin(T[L - 1]) && T[L - 1] !== 'ERR' ? T[L - 1] : 'E');
    }
    case 'shift': {
      if (known) return R(T.slice(1), L ? (isWin(T[0]) || T[0] === 'ERR' ? 'E' : T[0]) : 'undef');
      return R(front(0, 1, []), p >= 1 && !isWin(T[0]) && T[0] !== 'ERR' ? T[0] : 'E');
    }
    case 'reverse': return R(T.slice().reverse());
    case 'setLength': {
      const [n] = args;
      if (known) return R(n <= L ? T.slice(0, n) : [...T, ...Array(n - L).fill('H')]);
      return R(n <= p ? T.slice(0, n) : [...T.slice(0, p), ...W(n - p)]);
    }
    case 'setIndex': {
      const [i, v] = args;
      if (known) { const a = T.slice(); while (a.length < i) a.push('H'); a[i] = v; return R(a); }
      if (i < p) { const a = T.slice(); a[i] = v; return R(a); }
      const B = T.slice(p + 1);
      if (i === p) return R([...T.slice(0, p), v, 'G', ...B.slice(1)]);
      return R([...T.slice(0, p), 'G', ...B.slice(i - p + 1)]);
    }
    case 'fill': {
      const [v, s, e] = args;
      if (s === FAIL || e === FAIL) {
        // uncertain range: every established cell that some range covers becomes ERR
        const res = T.map((c, idx) => c);
        const cells = cellCoords(T);
        for (const k of cells) {
          const st = coverStatus(T, k, s, e, true);
          if (st !== 'none') res[k.idx] = 'ERR';
        }
        return R(res);
      }
      const res = T.slice();
      const coords = p < 0 ? T.map((c, idx) => ({ c, idx, front: idx })) : cellCoords(T);
      for (const k of coords) {
        const st = coverStatus(T, k, s, e, false);
        if (st === 'all') res[k.idx] = v;
        else if (st === 'some') res[k.idx] = 'W';
      }
      return R(res);
    }
    case 'slice': {
      const [s, e] = args;
      if (known) return R(C.slice(T, s, e).a.map(c => c));
      const idxOf = (n, isEnd) => {
        if (n === undefined) return isEnd ? { i: L } : { i: 0 };
        if (n >= 0) return n <= p ? { i: n } : null;
        return -n <= q ? { i: L + n } : null;
      };
      const S = idxOf(s ?? 0, false), E = idxOf(e, true);
      const sameAnchorEmpty = e !== undefined && ((s ?? 0) >= 0) === (e >= 0) && e <= (s ?? 0);
      if (sameAnchorEmpty) return R([]);
      // both ends anchored at the same end and clamp-safe: known width, window cells inside
      const S0 = s ?? 0;
      if (S0 >= 0 && e !== undefined && e >= 0 && e > S0 && e <= p + q)
        return R(Array.from({ length: e - S0 }, (_, k) => S0 + k < p ? T[S0 + k] : 'W'));
      if (S0 < 0 && (e === undefined || e < 0) && -S0 <= p + q) {
        const eo = e === undefined ? 0 : -e, out = [];
        for (let o = -S0; o > eo; o--) out.push(o <= q ? T[L - o] : 'W');
        return R(out);
      }
      // otherwise: the prefix cells in range for every width (front start only), a window of
      // unknown width, and the suffix cells in range for every width (omitted or back end only)
      if (e === 0) return R([]);
      if (S0 < 0 && e !== undefined && e >= 0 && p + q + S0 >= e) return R([]);   // back start never before a front end
      const F = T.slice(0, p), B = T.slice(p + 1);
      const head = S0 >= 0 ? F.slice(S0, e === undefined || e >= 0 ? p : Math.max(0, Math.min(p, p + q + e))) : [];
      let tail = [];
      if (e === undefined || e < 0) {
        const eo = e === undefined ? 0 : -e, m = Math.min(q, S0 >= 0 ? p + q - S0 : -S0);
        if (m > eo) tail = B.slice(q - m, q - eo);
      }
      return R([...head, 'G', ...tail]);
    }
    case 'at': {
      const [i] = args;
      if (known) { const k = i < 0 ? L + i : i; return R(T, k >= 0 && k < L ? (isWin(T[k]) || T[k] === 'ERR' ? 'E' : T[k]) : 'undef'); }
      const cell = c => c === 'ERR' ? 'E' : c;
      if (i >= 0) return R(T, i < p ? cell(T[i]) : 'E');
      return R(T, -i <= q ? cell(T[L + i]) : 'E');
    }
    case 'length': return R(T, known ? L : 'E');
    case 'del': {
      const [i] = args;
      if (known) { const a = T.slice(); if (i < L) a[i] = 'H'; return R(a); }
      if (i < p) { const a = T.slice(); a[i] = 'H'; return R(a); }
      // a[i] = hole, except that delete never grows: with an empty suffix, index f may be past the end
      if (i === p && q >= 1) return R([...T.slice(0, p), 'H', 'G', ...T.slice(p + 2)]);
      return R([...T.slice(0, p), 'G', ...T.slice(p + 1).slice(i - p + 1)]);
    }
    case 'copyWithin': {
      const [t, s, e] = args;
      if (known) return R(T.slice().copyWithin(t, s, e));
      // count unknown: a cell keeps its content if no target range covers it in any length;
      // it takes a source cell if it is covered in every length and the source is the same
      // established cell in every length; otherwise it joins the window.
      const res = T.slice();
      for (const k of cellCoords(T)) {
        let all = true, any = false, src = undefined, same = true;
        for (let g = 0; g <= GMAX + 20; g++) {
          const L = p + q + g, pos = k.front !== undefined ? k.front : L - 1 - k.back;
          const tt = norm(L, t), ss = norm(L, s ?? 0), ee = e === undefined ? L : norm(L, e);
          const cnt = Math.min(ee - ss, L - tt), inside = cnt > 0 && pos >= tt && pos < tt + cnt;
          any ||= inside; all &&= inside;
          if (inside) {
            const sp = pos - tt + ss;                      // source front position at this length
            const idx = sp < p ? sp : (L - 1 - sp < q ? T.length - 1 - (L - 1 - sp) : -1);
            const cell = idx < 0 ? null : T[idx];
            if (src === undefined) src = idx; else if (src !== idx) same = false;
            if (cell === null || isWin(cell)) same = false;
          }
        }
        if (!any) continue;
        res[k.idx] = all && same ? T[src] : 'W';
      }
      return R(res);
    }
    case 'with': {
      const [i, v] = args;
      if (known) { const k = i < 0 ? L + i : i; if (k < 0 || k >= L) return R(['ROOTERR']); const a = T.slice(); a[k] = v; return R(a); }
      const valid = i >= 0 ? i < p + q : -i <= p + q;
      if (!valid) return R(['G']);                          // validity unknown -> root Error (represented as total loss)
      const a = T.slice();
      if (i >= 0 && i < p) a[i] = v;
      else if (i < 0 && -i <= q) a[L + i] = v;
      else if (i >= 0) {                                      // same as a[i] = v
        if (i === p) return R([...T.slice(0, p), v, 'G', ...T.slice(p + 2)]);
        return R([...T.slice(0, p), 'G', ...T.slice(p + 1).slice(i - p + 1)]);
      } else {                                                // the mirror: the suffix is untouched
        const t = -i, B = T.slice(p + 1);
        if (t === q + 1) return R([...T.slice(0, p - 1), 'G', v, ...B]);
        return R([...T.slice(0, Math.max(0, p + q - t)), 'G', ...B]);
      }
      return R(a);
    }
    case 'concat': {
      const parts = args[0].map(x => x === FAIL ? ['G'] : x);
      return R([...T, ...parts.flat()]);
    }
  }
  throw new Error(op);
}
// coordinates of established (non-window) cells
function cellCoords(T) {
  const p = T.indexOf('G');
  return T.map((c, idx) => ({ c, idx })).filter(k => !isWin(k.c)).map(k => p < 0 || k.idx < p ? { ...k, front: k.idx } : { ...k, back: T.length - 1 - k.idx });
}
// Is the cell inside [norm(s), norm(e)) in all / some / no lengths the state allows?
function coverStatus(T, k, s, e, failed) {
  const p = T.indexOf('G'), q = p < 0 ? 0 : T.length - 1 - p;
  const Ls = p < 0 ? [T.length] : Array.from({ length: GMAX + 20 }, (_, g) => p + q + g);
  let any = false, all = true;
  for (const L of Ls) {
    const pos = k.front !== undefined ? k.front : L - 1 - k.back;
    const sv = s === FAIL ? Array.from({ length: 2 * L + 3 }, (_, i) => i - L - 1) : [s ?? 0];
    const ev = e === FAIL ? Array.from({ length: 2 * L + 3 }, (_, i) => i - L - 1) : [e];
    for (const a of sv) for (const b of ev) {
      const S = norm(L, a), E = b === undefined ? L : norm(L, b);
      const inside = pos >= S && pos < E;
      any ||= inside; all &&= inside;
    }
  }
  return all ? 'all' : any ? 'some' : 'none';
}


// ---------- proposal: split the window at a certain front (or back) coordinate ----------
const ERRn = n => Array(n).fill('ERR');
function splitFront(T, pos) { const p = T.indexOf('G'); return [...T.slice(0, p), ...ERRn(pos - p), 'G', ...T.slice(p + 1).slice(pos - p)]; }
function splitBack(T, u) { const p = T.indexOf('G'), q = T.length - 1 - p; return [...T.slice(0, Math.max(0, p + q - u)), 'G', ...ERRn(u - q), ...T.slice(p + 1)]; }
function rule2(op, args, T) {
  const p = T.indexOf('G'); if (p < 0) return rule0(op, args, T);
  const q = T.length - 1 - p, g = p + q;
  switch (op) {
    case 'setIndex': { const [i, v] = args; if (i > p) return { T: canon([...T.slice(0, p), ...ERRn(i - p), v, 'G', ...T.slice(p + 1).slice(i - p + 1)]), r: 'E' }; break; }
    case 'del': { const [i] = args; if (i > p && i < g) return rule0(op, args, splitFront(T, i)); break; }
    case 'with': { const [i] = args; if (i >= 0 && i > p && i < g) return rule0(op, args, splitFront(T, i)); if (i < 0 && -i > q + 1 && -i <= g) return rule0(op, args, splitBack(T, -i - 1)); break; }
    case 'splice': { const [s] = args; if (s !== FAIL) { if (s >= 0 && s > p && s <= g) return rule0(op, args, splitFront(T, s)); if (s < 0 && -s > q && -s <= g) return rule0(op, args, splitBack(T, -s)); } break; }
    case 'fill': { const [v, s, e] = args; if (s !== FAIL && e !== FAIL) { const S = s ?? 0;
      if (S >= 0 && e !== undefined && e >= 0) { const end = Math.min(e, g); if (end > p && S < end) return rule0(op, args, splitFront(T, end)); }
      if (S < 0 && e !== undefined && e < 0) { const u = Math.min(-S, g); if (u > q && -e < u) return rule0(op, args, splitBack(T, u)); } } break; }
  }
  return rule0(op, args, T);
}
const rule = (op, args, T) => (globalThis.SPLIT ? rule2 : rule0)(op, args, T);
// ---------- checking ----------
// Compare a claimed layout RT against concrete arrays: soundness errors and unreported facts.
function compareLayout(RT, arrays) {
  const rp = RT.indexOf('G'), errs = [], lost = [];
  for (const a of arrays) {
    if (rp < 0) {
      if (a.length !== RT.length) { errs.push(`count ${RT.length} but world ${a.length}`); break; }
      RT.forEach((c, i) => { if (!isWin(c) && c !== 'ERR' && a[i] !== c) errs.push(`cell ${i}=${c} but world ${a[i]}`); });
    } else {
      const F = RT.slice(0, rp), B = RT.slice(rp + 1);
      if (a.length < F.length + B.length) { errs.push(`needs >= ${F.length + B.length} but world ${a.length}`); break; }
      F.forEach((c, i) => { if (c !== 'W' && c !== 'ERR' && a[i] !== c) errs.push(`front ${i}=${c} but ${a[i]}`); });
      B.forEach((c, j) => { const x = a[a.length - B.length + j]; if (c !== 'W' && c !== 'ERR' && x !== c) errs.push(`back cell ${j}=${c} but ${x}`); });
    }
    if (errs.length) break;
  }
  const lens = new Set(arrays.map(a => a.length)), minLen = Math.min(...lens);
  if (lens.size === 1 && rp >= 0) lost.push('count known');
  const claimF = rp < 0 ? RT : RT.slice(0, rp), claimB = rp < 0 ? [] : RT.slice(rp + 1);
  for (let i = 0; i < minLen; i++) {
    const v = arrays[0][i];
    if (isUnk(v) || !arrays.every(a => a[i] === v)) continue;
    if (rp < 0) { if (isWin(RT[i]) || RT[i] === 'ERR') lost.push(`cell ${i}=${v}`); }
    else if (lens.size === 1) { if (!(i < claimF.length && claimF[i] === v) && !(i >= minLen - claimB.length && claimB[claimB.length - (minLen - i)] === v)) lost.push(`front ${i}=${v}`); }
    else if (i >= claimF.length || claimF[i] !== v) lost.push(`front ${i}=${v}`);
  }
  if (lens.size > 1) for (let j = 0; j < minLen; j++) {
    const v = arrays[0][arrays[0].length - 1 - j];
    if (isUnk(v) || !arrays.every(a => a[a.length - 1 - j] === v)) continue;
    if (j >= claimB.length || claimB[claimB.length - 1 - j] !== v) lost.push(`back ${j}=${v}`);
  }
  return { errs, lost };
}
// splice's removed Array, claimed as the slice of the deleted range (doc §4.1, derived methods)
// Returns ['slice', s, e] or a literal layout.
function removedClaim(s, d, T) {
  if (d === Infinity) d = undefined;
  const p = T.indexOf('G'), q = p < 0 ? 0 : T.length - 1 - p, L = T.length;
  if (d === 0) return [];                                    // nothing is deleted in any world
  if (p < 0) { const S = norm(L, s); return rule('slice', [S, d === undefined ? undefined : S + d], T).T; }
  if (s >= 0) return rule('slice', [s, d === undefined ? undefined : s + d], T).T;
  const t = -s;
  if (t <= p + q) return rule('slice', [s, d === undefined || d >= t ? undefined : s + d], T).T;
  // the start may clamp to 0
  if (d === undefined || d >= t) return ['G', ...T.slice(p + 1)];   // to the end: the suffix is deleted in every outcome
  if (d <= p + q) return Array(d).fill('W');                       // the count is d in every outcome: Error cells
  return ['G'];
}
let removedChecked = 0, removedBad = 0, removedLost = 0;
const removedSamples = [];
function checkRemoved(args, T) {
  const [s, d] = args;
  if (s === FAIL || d === FAIL) return;              // the direct result reports the failure
  const claim = canon(removedClaim(s, d, T));
  const arrays = [];
  for (const w of worldsOf(T)) for (const o of concreteResults('splice', args, w)) arrays.push(o.rm);
  removedChecked++;
  const { errs, lost } = compareLayout(claim, arrays);
  if (errs.length) { removedBad++; if (removedBad <= 20) console.log('UNSOUND removed', JSON.stringify(args), 'on', `[${T.join(',')}]`, '->', `[${claim.join(',')}]`, '|', errs.slice(0, 2).join('; ')); }
  else if (lost.length) { removedLost++; removedSamples.push(`${JSON.stringify(args)} on [${T.join(',')}] -> [${claim.join(',')}] | lost ${lost.join(', ')}`); }
}
function check(op, args, T) {
  if (op === 'splice') checkRemoved(args, T);
  const ruleOut = rule(op, args, T);
  const results = [];
  for (const w of worldsOf(T)) for (const o of concreteResults(op, args, w)) results.push(o);
  const RT = ruleOut.T, rp = RT.indexOf('G');
  const errs = [], lost = [];
  // soundness of the receiver claim
  for (const { a } of results) {
    if (rp < 0) {
      if (a.length !== RT.length) { errs.push(`count ${RT.length} but world ${a.length}`); break; }
      RT.forEach((c, i) => { if (!isWin(c) && c !== 'ERR' && a[i] !== c) errs.push(`cell ${i}=${c} but world ${a[i]}`); });
    } else {
      const F = RT.slice(0, rp), B = RT.slice(rp + 1);
      if (a.length < F.length + B.length) { errs.push(`needs >= ${F.length + B.length} but world ${a.length}`); break; }
      F.forEach((c, i) => { if (c !== 'W' && c !== 'ERR' && a[i] !== c) errs.push(`front ${i}=${c} but ${a[i]}`); });
      B.forEach((c, j) => { const x = a[a.length - B.length + j]; if (c !== 'W' && c !== 'ERR' && x !== c) errs.push(`back cell ${j}=${c} but ${x}`); });
    }
    if (errs.length) break;
  }
  // soundness of the direct result
  if (ruleOut.r !== 'E' && ruleOut.r !== null) for (const o of results) if (o.r !== ruleOut.r) { errs.push(`result ${ruleOut.r} but ${o.r}`); break; }
  // precision: facts true in every world that the rule does not claim
  const lens = new Set(results.map(o => o.a.length)), minLen = Math.min(...lens);
  if (lens.size === 1 && rp >= 0) lost.push('count known');
  const claimF = rp < 0 ? RT : RT.slice(0, rp), claimB = rp < 0 ? [] : RT.slice(rp + 1);
  for (let i = 0; i < minLen; i++) {
    const v = results[0].a[i];
    if (isUnk(v) || !results.every(o => o.a[i] === v)) continue;
    if (lens.size === 1) { if (rp < 0 ? isWin(RT[i]) : true) { if (!(rp < 0) && !claimF[i] && !(i >= minLen - claimB.length && claimB[claimB.length - (minLen - i)] === v)) lost.push(`front ${i}=${v}`); else if (rp < 0 && isWin(RT[i])) lost.push(`cell ${i}=${v}`); } }
    else if (i >= claimF.length || claimF[i] !== v) lost.push(`front ${i}=${v}`);
  }
  if (lens.size > 1) for (let j = 0; j < minLen; j++) {
    const v = results[0].a[results[0].a.length - 1 - j];
    if (isUnk(v) || !results.every(o => o.a[o.a.length - 1 - j] === v)) continue;
    if (j >= claimB.length || claimB[claimB.length - 1 - j] !== v) lost.push(`back ${j}=${v}`);
  }
  const rs = new Set(results.map(o => o.r));
  if (ruleOut.r === 'E' && rs.size === 1) { const v = [...rs][0]; if (!isUnk(v) && v !== null) lost.push(`result ${v}`); }
  return { ruleOut, errs, lost };
}

// ---------- enumeration ----------
const states = [];
let tok = 0;
const toks = n => Array.from({ length: n }, () => 'x' + (tok++));
for (const f of [0, 1, 2, 3]) for (const b of [0, 1, 2, 3]) {
  states.push(canon([...toks(f), 'G', ...toks(b)]));
  for (const w of [1, 2]) states.push(canon([...toks(f), ...W(w), ...toks(b)]));
  if (f && b) states.push(['ERR', ...toks(f - 1), 'G', ...toks(b - 1), 'ERR']);
}
for (const n of [0, 1, 3]) states.push(toks(n));
const nums = [-6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6];
const ops = [];
for (const s of [...nums, FAIL]) for (const d of [undefined, 0, 1, 2, 3, 7, Infinity, FAIL]) for (const items of [[], ['I1'], ['I1', 'I2']]) ops.push(['splice', [s, d, items]]);
ops.push(['push', [['P1']]], ['push', [['P1', 'P2']]], ['unshift', [['U1']]], ['pop', []], ['shift', []], ['reverse', []], ['length', []]);
for (const n of [0, 1, 2, 3, 4, 5, 6]) ops.push(['setLength', [n]]);
for (const i of [0, 1, 2, 3, 4, 5, 6]) ops.push(['setIndex', [i, 'V']]);
for (const i of nums) ops.push(['at', [i]]);
for (const s of [undefined, ...nums, FAIL]) for (const e of [undefined, ...nums, FAIL]) { ops.push(['fill', ['V', s, e]]); if (s !== FAIL && e !== FAIL) ops.push(['slice', [s, e]]); }
for (const t of nums) for (const s2 of [undefined, ...nums]) for (const e of [undefined, -2, -1, 1, 3, 5]) ops.push(['copyWithin', [t, s2, e]]);
for (const i of nums) ops.push(['with', [i, 'V']]);
for (const i of [0, 1, 2, 3, 4, 5, 6]) ops.push(['del', [i]]);
ops.push(['concat', [[FAIL]]], ['concat', [[['C1']]]], ['concat', [[FAIL, ['C1', 'C2']]]], ['concat', [[['C1'], FAIL, ['C2']]]]);


let n = 0, bad = 0, gain = 0, worse = 0, changed = 0;
const gainByOp = {}, worseSamples = [], gainSamples = {};
for (const T of states) for (const [op, args] of ops) {
  n++;
  globalThis.SPLIT = false; const A = check(op, args, T);
  globalThis.SPLIT = true;  const Bc = check(op, args, T);
  if (Bc.errs.length) { bad++; if (bad <= 20) console.log('UNSOUND', op, JSON.stringify(args), `[${T.join(',')}] -> [${Bc.ruleOut.T.join(',')}]`, Bc.errs.slice(0, 2).join('; ')); }
  if (A.ruleOut.T.join() !== Bc.ruleOut.T.join()) changed++;
  const oldL = new Set(A.lost), newL = new Set(Bc.lost);
  const newlyLost = [...newL].filter(x => !oldL.has(x)), recovered = [...oldL].filter(x => !newL.has(x));
  if (newlyLost.length) { worse++; if (worseSamples.length < 12) worseSamples.push(`${op}(${JSON.stringify(args)}) on [${T.join(',')}]: old [${A.ruleOut.T.join(',')}] new [${Bc.ruleOut.T.join(',')}] newly lost ${newlyLost.join(', ')}`); }
  if (recovered.length) { gain++; gainByOp[op] = (gainByOp[op] || 0) + 1; (gainSamples[op] ||= []).push(`${op}(${JSON.stringify(args)}) on [${T.join(',')}]: old [${A.ruleOut.T.join(',')}] new [${Bc.ruleOut.T.join(',')}] recovers ${recovered.join(', ')}`); }
}
console.log(`checked ${n}; split rule unsound ${bad}; results changed ${changed}; cases recovering facts ${gain}; cases losing facts the old rule kept ${worse}`);
console.log('recovering cases by op', gainByOp);
for (const s of worseSamples) console.log('  WORSE', s);
for (const [op, l] of Object.entries(gainSamples)) for (const s of l.filter((_, i) => i % Math.ceil(l.length / 3) === 0).slice(0, 3)) console.log('  GAIN', s);

// remaining losses under the split rule, per op
globalThis.SPLIT = true;
const rem = {};
for (const T of states) for (const [op, args] of ops) { const r = check(op, args, T); if (r.lost.length) (rem[op] ||= []).push(`${op}(${JSON.stringify(args)}) on [${T.join(',')}] -> [${r.ruleOut.T.join(',')}] | lost ${r.lost.join(', ')}`); }
console.log('\nremaining cases with unreported facts, split rule:', Object.fromEntries(Object.entries(rem).map(([k, v]) => [k, v.length])));
globalThis.SPLIT = false;
const remOld = {};
for (const T of states) for (const [op, args] of ops) { const r = check(op, args, T); if (r.lost.length) (remOld[op] ||= []).push(1); }
console.log('remaining cases with unreported facts, current rules:', Object.fromEntries(Object.entries(remOld).map(([k, v]) => [k, v.length])));
for (const op of ['setIndex', 'del', 'with', 'splice', 'fill']) for (const s of (rem[op] || []).filter((_, i, a) => i % Math.ceil(a.length / 3) === 0).slice(0, 3)) console.log('  STILL', s);

// commutation of two writes at distinct front indexes
for (const mode of [false, true]) {
  globalThis.SPLIT = mode; let pairs = 0, differ = 0; const ex = [];
  for (const T of states) if (T.includes('G')) for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6; j++) if (i !== j) {
    pairs++;
    const ab = rule('setIndex', [j, 'Vj'], rule('setIndex', [i, 'Vi'], T).T).T.join();
    const ba = rule('setIndex', [i, 'Vi'], rule('setIndex', [j, 'Vj'], T).T).T.join();
    if (ab !== ba) { differ++; if (ex.length < 2) ex.push(`[${T.join(',')}] a[${i}],a[${j}] -> [${ab}] vs [${ba}]`); }
  }
  console.log(`${mode ? 'split' : 'current'}: write pairs ${pairs}, order-dependent ${differ}`, ex.join(' | '));
}
if (process.env.SHOWCASES) {
  const T = ['A', 'B', 'C', 'G', 'Z'];
  const show = (label, t) => console.log(label.padEnd(34), '->', `[${canon(t).join(',')}]`);
  show('slice(1, 3)', rule('slice', [1, 3], T).T);
  show('slice(1, 4)', rule('slice', [1, 4], T).T);
  show('slice(1, 5)', rule('slice', [1, 5], T).T);
  show('slice(-1)', rule('slice', [-1, undefined], T).T);
  show('splice!(1, 3) receiver', rule('splice', [1, 3, []], T).T);
  show('splice!(1, 3) removed', removedClaim(1, 3, T));
  show('splice!(1, 1) removed', removedClaim(1, 1, T));
  show('splice!(-1, 1) removed', removedClaim(-1, 1, T));
  show('splice!(-6, 2) removed', removedClaim(-6, 2, T));
  show('copyWithin!(0, 2)', rule('copyWithin', [0, 2, undefined], T).T);
  show('copyWithin!(0, 1, 2)', rule('copyWithin', [0, 1, 2], T).T);
  const p1 = rule('pop', [], T); console.log('pop()'.padEnd(34), '->', `[${p1.T.join(',')}] returns ${p1.r}`);
  const p2 = rule('pop', [], p1.T); console.log('pop() again'.padEnd(34), '->', `[${p2.T.join(',')}] returns ${p2.r}`);
}

// ---------- membership: which source cells can land in each window or Error cell ----------
const originOf = c => origin.has(c) ? origin.get(c) : (c === 'H' || c === 'undef' || c === 'ROOTERR') ? null : c;
function regionsOf(RT, a) {
  const rp = RT.indexOf('G'), out = [];
  if (rp < 0) { RT.forEach((c, i) => { if (c === 'ERR') out.push({ key: 'cell ' + i, pos: [i] }); }); return out; }
  const F = RT.slice(0, rp), B = RT.slice(rp + 1), wEnd = a.length - B.length;
  out.push({ key: 'window', pos: Array.from({ length: Math.max(0, wEnd - F.length) }, (_, k) => F.length + k) });
  F.forEach((c, i) => { if (c === 'ERR') out.push({ key: 'front ' + i, pos: [i] }); });
  B.forEach((c, j) => { if (c === 'ERR') out.push({ key: 'back ' + (B.length - j), pos: [wEnd + j] }); });
  return out;
}
function truthOf(RT, arrays) {
  const truth = new Map();
  for (const a of arrays) for (const r of regionsOf(RT, a)) {
    if (!truth.has(r.key)) truth.set(r.key, new Set());
    for (const i of r.pos) { const o = originOf(a[i]); if (o) truth.get(r.key).add(o); }
  }
  return truth;
}
// is a set of template origins one contiguous run of the template (WC stands at the window's index)?
function contiguous(T, set) {
  const p = T.indexOf('G');
  const idx = o => o === 'WC' ? p : o.startsWith('ERR@') ? +o.slice(4) : T.indexOf(o);
  const ii = [...set].map(idx).filter(i => i >= 0);
  if (!ii.length) return true;
  const lo = Math.min(...ii), hi = Math.max(...ii);
  for (let i = lo; i <= hi; i++) {
    const c = T[i], o = c === 'G' ? 'WC' : c === 'ERR' ? 'ERR@' + i : c;
    if (!set.has(o)) return false;
  }
  return true;
}
const stats = { cellCases: 0, cellWithValues: {}, cellSamples: {}, windowWithValues: {}, nonContig: 0, nonContigSamples: [] };
function membership(op, args, T, RT, arrays, label) {
  const truth = truthOf(RT, arrays);
  let cellHit = false, winHit = false;
  for (const [key, set] of truth) {
    const values = [...set].filter(o => o !== 'WC' && o !== 'CAUSE' && !o.startsWith('ERR@'));
    const tpl = new Set([...set].filter(o => o === 'WC' || o.startsWith('ERR@') || T.includes(o)));
    if (!contiguous(T, tpl)) { stats.nonContig++; if (stats.nonContigSamples.length < 8) stats.nonContigSamples.push(`${label} on [${T.join(',')}] -> [${RT.join(',')}] ${key}: {${[...set].join(',')}}`); }
    if (key === 'window') { if (values.length) winHit = true; continue; }
    if (values.length) { cellHit = true; (stats.cellSamples[label.split('(')[0]] ||= []).push(`${label} on [${T.join(',')}] -> [${RT.join(',')}] ${key} may hold {${[...set].join(',')}}`); }
  }
  const k = label.split('(')[0];
  if (cellHit) stats.cellWithValues[k] = (stats.cellWithValues[k] || 0) + 1;
  if (winHit) stats.windowWithValues[k] = (stats.windowWithValues[k] || 0) + 1;
}
for (const T of states) for (const [op, args] of ops) {
  const ruleOut = rule(op, args, T);
  const results = [];
  for (const w of worldsOf(T)) for (const o of concreteResults(op, args, w)) results.push(o);
  if (ruleOut.T.includes('G') || ruleOut.T.includes('ERR')) membership(op, args, T, ruleOut.T, results.map(o => o.a), `${op}(${JSON.stringify(args)})`);
  if (op === 'splice' && args[0] !== FAIL && args[1] !== FAIL) {
    const claim = canon(removedClaim(args[0], args[1], T));
    if (claim.includes('G') || claim.includes('ERR')) membership(op, args, T, claim, results.map(o => o.rm), `removed(${JSON.stringify(args)})`);
  }
}
console.log('\n=== membership ===');
console.log('non-contiguous source runs:', stats.nonContig); for (const x of stats.nonContigSamples) console.log('   ', x);
console.log('cases where an Error cell may hold a value from a known cell or an item, by op:', stats.cellWithValues);
for (const [k, l] of Object.entries(stats.cellSamples)) { console.log(' ', k); for (const x of l.filter((_, i) => i % Math.ceil(l.length / 3) === 0).slice(0, 3)) console.log('     ', x); }
console.log('cases where a window absorbs a known cell or an item, by op:', stats.windowWithValues);

// ---------- sharing: exact per-cell sets versus one shared set per failure ----------
// Worst case: every member value is an Error. Count distinct per-cell sets and total leaf references.
if (process.env.SHARING) {
  const cases = [];
  const sum = { cases: 0, regions: 0, distinct: 0, refs: 0, union: 0, maxDistinct: 0 };
  const tally = (op, args, T, RT, arrays) => {
    const truth = truthOf(RT, arrays);
    const cellSets = [...truth.entries()].filter(([k]) => k !== 'window').map(([, s]) => [...s].sort().join('|'));
    if (cellSets.length < 2) return;
    const distinct = new Set(cellSets).size, refs = cellSets.reduce((n, s) => n + s.split('|').length, 0);
    const union = new Set(cellSets.flatMap(s => s.split('|'))).size;
    sum.cases++; sum.regions += cellSets.length; sum.distinct += distinct; sum.refs += refs; sum.union += union;
    if (distinct > sum.maxDistinct) { sum.maxDistinct = distinct; cases.unshift(`${op}(${JSON.stringify(args)}) on [${T.join(',')}]: ${cellSets.length} Error cells, ${distinct} distinct sets, ${refs} references, union ${union}`); }
  };
  for (const T of states) for (const [op, args] of ops) {
    const ruleOut = rule(op, args, T), results = [];
    for (const w of worldsOf(T)) for (const o of concreteResults(op, args, w)) results.push(o);
    tally(op, args, T, ruleOut.T, results.map(o => o.a));
    if (op === 'splice' && args[0] !== FAIL && args[1] !== FAIL) { const c = canon(removedClaim(args[0], args[1], T)); tally('removed', args, T, c, results.map(o => o.rm)); }
  }
  console.log('\n=== sharing (every member treated as an Error) ===');
  console.log(`cases with 2+ Error cells: ${sum.cases}; Error cells ${sum.regions}; distinct exact sets ${sum.distinct}; leaf references ${sum.refs}; one shared set per failure would hold ${sum.union}`);
  for (const c of cases.slice(0, 3)) console.log('   worst:', c);
  // scaled: setLength over a window followed by a suffix of n cells
  for (const n of [4, 8]) {
    const T = ['x0', 'G', ...Array.from({ length: n }, (_, i) => 'y' + i)];
    const RT = rule('setLength', [1 + n], T).T, results = [];
    for (const w of worldsOf(T)) results.push(C.setLength(w, 1 + n).a);
    const truth = truthOf(RT, results), sets = [...truth.values()];
    console.log(`   a.length = ${1 + n} on [x0 │ window │ y0..y${n - 1}]: ${sets.length} Error cells, ${sets.reduce((k, s) => k + s.size, 0)} references exact, ${new Set(sets.flatMap(s => [...s])).size} shared`);
  }
}
