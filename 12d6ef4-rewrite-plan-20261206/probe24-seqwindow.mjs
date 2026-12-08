// Possible-worlds checker for the Sequential "window" model (with D15 and D16, 8 December 2026).
// RULES=v33 (default): v32, and a failed flat depth's window covers only elements whose cell count depends on the depth;
// an element with one cell at every depth (a scalar, or a chain of one-element Arrays ending in a scalar) whose content
// does depend on it becomes an Error cell in place, as D1 requires when the count is known (Codex, 8 December).
// RULES=v32: v31, and a failed flat depth's region keeps a least count that includes its nested Arrays
// (FLATDEEP=1 applies that count recursively to every nesting level instead of one).
// RULES=v31: D16's least length, and D15's mirror split for a fill from the end with an omitted end.
// RULES=v30: the rules of plan v30, with D15. RULES=pre15: before D15.
// Sections: least length, best representable, ready against failed controls, flat, routes (ROUTES=1),
// per-case claims for probe33 (DUMP=file), the example table (SHOWCASES=1), member sharing (SHARING=1).
// GMAX sets the widest window tried (default 20; at 9, some slice results look known only because of the cap).
// E11=1 compares one rule over every outcome with the decided rules; E11W=1 (with GMAX=40) checks that a few derived
// widths decide each window outcome; CELLSETS=1 counts D10's per-cell Errors as clarified on 8 December.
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

const GMAX = +(process.env.GMAX || 20), FAIL = 'FAIL';
const RULES = process.env.RULES || 'v33', V33 = RULES === 'v33', V32 = RULES === 'v32' || V33, V31 = RULES === 'v31' || V32, FLATDEEP = !!process.env.FLATDEEP;
let fid = 0;
const unk = () => '?' + (fid++);
const isUnk = t => typeof t === 'string' && t[0] === '?';
const isWin = c => c === 'W' || c === 'G';

function canon(T) {
  if (!T.includes('G')) return T.map(c => c === 'W' ? 'ERR' : c);   // known count: no window, Error cells
  if (V31) {
    // D16: a cell whose position certainly exists never joins the window; uncertain content makes it an Error cell.
    // Cells between two windows have no index from either end but certainly exist: Error cells after the prefix.
    const gs = T.map((c, i) => c === 'G' ? i : -1).filter(i => i >= 0), a = gs[0], b = gs[gs.length - 1];
    const mid = T.slice(a + 1, b).filter(c => c !== 'G').length;
    return [...T.slice(0, a), ...Array(mid).fill('ERR'), 'G', ...T.slice(b + 1)].map(c => c === 'W' ? 'ERR' : c);
  }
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
  origin.clear();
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
  sort(a) { return { a: a.slice().sort(), r: null }; },
  with(a, i, v) { const L = a.length, k = i < 0 ? L + i : i; if (k < 0 || k >= L) return { a: ['ROOTERR'], r: null }; const b = a.slice(); b[k] = v; return { a: b, r: null }; },
};
// Expand a failed control into its domain for one concrete world.
const PMAX = Math.min(GMAX, 8);
function concreteResults(op, args, w) {
  if (op === 'sort') {
    // values in the window are unknown, so they may sort anywhere: try them first and last.
    // A failed comparator gives some permutation: try three.
    if (args[0] === FAIL) return [w.slice(), w.slice().reverse(), [...w.slice(1), ...w.slice(0, 1)]].map(a => ({ a, r: null }));
    const k = x => isUnk(x) ? 0 : 1, by = (x, y) => x < y ? -1 : x > y ? 1 : 0;
    return [(x, y) => k(x) - k(y) || by(x, y), (x, y) => k(y) - k(x) || by(x, y)].map(f => ({ a: w.slice().sort(f), r: null }));
  }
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
      else if (ps[i].includes('G')) { const p = ps[i].indexOf('G'); for (let n = 0; n <= PMAX; n++) rec(i + 1, [...acc, [...ps[i].slice(0, p), ...Array.from({ length: n }, () => unkFrom('PW')), ...ps[i].slice(p + 1)]]); }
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
        let all = true, any = false, src = undefined, same = true, selfOnly = true;
        for (let g = 0; g <= GMAX + 20; g++) {
          const L = p + q + g, pos = k.front !== undefined ? k.front : L - 1 - k.back;
          const tt = norm(L, t), ss = norm(L, s ?? 0), ee = e === undefined ? L : norm(L, e);
          const cnt = Math.min(ee - ss, L - tt), inside = cnt > 0 && pos >= tt && pos < tt + cnt;
          any ||= inside; all &&= inside;
          if (inside) {
            const sp = pos - tt + ss;                      // source front position at this length
            const idx = sp < p ? sp : (L - 1 - sp < q ? T.length - 1 - (L - 1 - sp) : -1);
            const cell = idx < 0 ? null : T[idx];
            if (idx !== k.idx) selfOnly = false;
            if (src === undefined) src = idx; else if (src !== idx) same = false;
            if (cell === null || isWin(cell)) same = false;
          }
        }
        if (!any || (V31 && selfOnly)) continue;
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
    case 'sort': {
      // with a window, a window over everything; a failed comparator, or an Error cell to compare, makes every cell an Error cell
      if (!known) return R(['G']);
      if (V31 && L <= 1) return R(T);                                // no comparator runs: nothing to fail (D16)
      if (args[0] === FAIL || T.some(c => c === 'ERR' || c === 'W')) return R(W(L));
      return R(T.slice().sort());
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

// ---------- D15: split the window at a position that certainly exists ----------
// A write or edit there keeps its value: the skipped cells become Error cells and the window
// starts after it (from the end, the mirror). rule0 holds the rules before D15.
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
      // from the end: an omitted end counts from the end (v31 corrects v30, which split only for a negative end)
      if (S < 0 && (e === undefined ? V31 : e < 0)) { const u = Math.min(-S, g), eo = e === undefined ? 0 : -e; if (u > q && eo < u) return rule0(op, args, splitBack(T, u)); } } break; }
  }
  return rule0(op, args, T);
}

// ---------- D16: least length, calls that write nothing, back starts that may clamp to 0 ----------
// The least length is the new length at the shortest possible old length, f + b, minimized over the values a
// failed control may take: every new length grows with the old one, except a slice from the end to a front
// index, which shrinks to 0 as the Array grows. leastLenBrute checks this formula over every width.
const range = (lo, hi) => Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
const known_ = c => c !== 'G';
function lenAt(op, args, L, partWidth) {
  if (op === 'concat') return L + args[0].reduce((m, x) => m + (x === FAIL ? 0 : x.filter(known_).length + (x.includes('G') ? partWidth : 0)), 0);
  const dummy = Array(L).fill('d');
  const doms = args.map((a, k) => a === FAIL ? (op === 'splice' && k === 1 ? range(0, L + 1) : range(-L - 1, L + 1)) : [a]);
  let m = Infinity;
  const rec = (k, acc) => { if (k === args.length) { const o = C[op](dummy, ...acc); if (o.a[0] !== 'ROOTERR') m = Math.min(m, o.a.length); return; } for (const v of doms[k]) rec(k + 1, [...acc, v]); };
  rec(0, []);
  return m;
}
function leastLen(op, args, T) {
  const n = T.filter(known_).length;
  if (op === 'slice' && T.includes('G')) { const [s, e] = args; if (s !== undefined && s < 0 && e !== undefined && e >= 0) return 0; }
  if (op === 'concat') return lenAt(op, args, n, 0);
  return lenAt(op, args, n);
}
function leastLenBrute(op, args, T) {
  const n = T.filter(known_).length, Ls = T.includes('G') ? range(n, n + GMAX + 20) : [n];
  let m = Infinity;
  for (const L of Ls) for (const pw of op === 'concat' ? range(0, 4) : [0]) m = Math.min(m, lenAt(op, args, L, pw));
  return m;
}
// the removed Array of splice: the count removed at f + b
function removedLeast(s, d, T) { const n = T.filter(known_).length; return C.splice(Array(n).fill('d'), s, d, []).rm.length; }
function removedLeastBrute(s, d, T) { const n = T.filter(known_).length; let m = Infinity; for (const L of range(n, n + GMAX + 20)) m = Math.min(m, C.splice(Array(L).fill('d'), s, d, []).rm.length); return m; }
function pad(t, m) {
  const rp = t.indexOf('G');
  if (rp < 0 || !(m > t.length - 1)) return t;
  return [...t.slice(0, rp), ...ERRn(m - (t.length - 1)), ...t.slice(rp)];
}
function ruleV31(op, args, T) {
  const p = T.indexOf('G'), g = T.filter(known_).length;
  if (op === 'splice') {
    const [s, d, items] = args;
    if (d === 0 && items.length === 0) return { T: T.slice(), r: null };      // writes nothing, whatever the start
    if (p >= 0 && s !== FAIL && s < 0 && -s > g && typeof d === 'number' && d !== Infinity && d < -s) {
      // the start may clamp to 0: the cells behind the deletion keep their offsets from the end
      const q = T.length - 1 - p, k = Math.min(q, Math.max(0, g - d));
      return { T: pad(['G', ...T.slice(T.length - k)], leastLen(op, args, T)), r: 'E' };
    }
  }
  if (op === 'with' && p >= 0) { const [i] = args; if (!(i >= 0 ? i < g : -i <= g)) return rule2(op, args, T); }   // validity unknown: no Array
  const r = rule2(op, args, T);
  return { T: pad(r.T, leastLen(op, args, T)), r: r.r };
}
const rule = RULES === 'pre15' ? rule0 : RULES === 'v30' ? rule2 : ruleV31;
function removedLayout(s, d, T) { const c = canon(removedClaim(s, d, T)); return V31 ? pad(c, removedLeast(s, d, T)) : c; }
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
  else if (rp >= 0 && minLen > RT.length - 1) lost.push(`least length ${minLen}`);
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
  const claim = removedLayout(s, d, T);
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
  else if (rp >= 0 && minLen > RT.length - 1 && !results.some(o => o.a[0] === 'ROOTERR')) lost.push(`least length ${minLen}`);   // a with() that may be invalid has no Array in some outcomes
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
ops.push(['concat', [[['C1', 'G', 'C2']]]], ['concat', [[['C1', 'G'], ['G', 'C2']]]], ['concat', [[FAIL, ['G', 'C1']]]], ['concat', [[['C1', 'G', 'C2'], FAIL]]], ['concat', [[['G']]]]);
ops.push(['sort', []], ['sort', [FAIL]]);

let n = 0, bad = 0;
const lossByOp = {};
for (const T of states) for (const [op, args] of ops) {
  n++;
  const { ruleOut, errs, lost } = check(op, args, T);
  const show = `${op}(${JSON.stringify(args)}) on [${T.join(',')}] -> [${ruleOut.T.join(',')}] r=${ruleOut.r}`;
  if (errs.length) { bad++; if (bad <= 40) console.log('UNSOUND', show, '|', errs.slice(0, 2).join('; ')); }
  else if (lost.length) { (lossByOp[op] ||= []).push(`${show} | lost ${lost.join(', ')}`); }
}
console.log(`checked ${n}, unsound ${bad}`);
console.log(`removed Arrays: checked ${removedChecked}, unsound ${removedBad}, with unreported facts ${removedLost}`);
{ const noG = removedSamples.filter(x => !x.split(" on ")[1].split(" -> ")[0].includes("G")); console.log("removed losses with no window in the input:", noG.length); for (const x of noG.slice(0,6)) console.log("   ", x); const kinds = {}; for (const x of removedSamples) { const k = x.split(" | lost ")[1].replace(/[0-9]+=x[0-9]+/g, "N=x").replace(/[0-9]+/g,"N"); kinds[k] = (kinds[k]||0)+1 } console.log(kinds); for (const x of removedSamples.filter((_, i) => i % 130 === 0)) console.log("   ", x); }
for (const [op, l] of Object.entries(lossByOp)) { console.log(`\n${op}: ${l.length} cases lose facts; samples:`); for (const s of (process.env.ALL === op ? l : l.filter((_, i) => i % Math.ceil(l.length / 6) === 0).slice(0, 6))) console.log('  ', s); }
// ---------- D16's formula for the least length, against the minimum over every width ----------
{
  let n = 0, bad = 0, rn = 0, rbad = 0; const samples = [];
  for (const T of states) for (const [op, args] of ops) {
    n++;
    if (op === 'with' && T.includes('G')) { const g = T.length - 1, [i] = args; if (!(i >= 0 ? i < g : -i <= g)) continue; }   // validity unknown: a window over everything, no least length
    const a = leastLen(op, args, T), b = leastLenBrute(op, args, T);
    if (a !== b) { bad++; if (samples.length < 6) samples.push(`${op}(${JSON.stringify(args)}) on [${T.join(',')}]: formula ${a}, every width ${b}`); }
    if (op === 'splice' && args[0] !== FAIL && args[1] !== FAIL) { rn++; if (removedLeast(args[0], args[1], T) !== removedLeastBrute(args[0], args[1], T)) rbad++; }
  }
  console.log(`\n=== least length (D16) ===\nformula against every width: ${n} cases, ${bad} differ; removed Arrays: ${rn} cases, ${rbad} differ`);
  for (const s of samples) console.log('   ', s);
}

// ---------- best representable: could a state the model can express report strictly more? ----------
// Facts of a result set: exact length, or the least length plus the front and back cells every world agrees on.
function factsOf(arrays) {
  const lens = arrays.map(a => a.length), minLen = lens.reduce((m, l) => Math.min(m, l), Infinity), same = lens.every(l => l === lens[0]);
  const F = [], B = [];
  for (let i = 0; i < minLen; i++) { const v = arrays[0][i]; F.push(!isUnk(v) && arrays.every(a => a[i] === v) ? v : null); }
  for (let j = 0; j < minLen; j++) { const v = arrays[0][arrays[0].length - 1 - j]; B.push(!isUnk(v) && arrays.every(a => a[a.length - 1 - j] === v) ? v : null); }
  return { minLen, same, F, B };
}
const knownCell = c => c !== 'ERR' && c !== 'W' && c !== 'G';
function claimsOf(RT) {
  const rp = RT.indexOf('G'), out = new Set();
  if (rp < 0) { out.add('len=' + RT.length); RT.forEach((c, i) => knownCell(c) && out.add(`F${i}=${c}`)); return { out, len: RT.length, exact: true }; }
  const P = RT.slice(0, rp), Q = RT.slice(rp + 1);
  P.forEach((c, i) => knownCell(c) && out.add(`F${i}=${c}`));
  Q.forEach((c, j) => knownCell(c) && out.add(`B${Q.length - 1 - j}=${c}`));
  return { out, len: P.length + Q.length, exact: false };
}
function bestOf(f) {          // every split of the agreed facts between the two ends
  if (f.same) { const out = new Set(['len=' + f.minLen]); f.F.forEach((v, i) => v !== null && out.add(`F${i}=${v}`)); return [{ out, len: f.minLen, exact: true }]; }
  const res = [];
  for (let k = 0; k <= f.minLen; k++) {
    const out = new Set();
    for (let i = 0; i < k; i++) if (f.F[i] !== null) out.add(`F${i}=${f.F[i]}`);
    for (let j = 0; j < f.minLen - k; j++) if (f.B[j] !== null) out.add(`B${j}=${f.B[j]}`);
    res.push({ out, len: f.minLen, exact: false });
  }
  return res;
}
const covers = (a, b) => {    // does a report every claim of b, its count or least length included?
  if (b.exact && !a.exact) return false;
  if (a.len < b.len) return false;
  for (const x of b.out) if (!a.out.has(x)) {
    if (x[0] === 'B' && a.exact) { const [j, v] = x.slice(1).split('='); if (a.out.has(`F${a.len - 1 - +j}=${v}`)) continue; }
    return false;
  }
  return true;
};
const strictly = (a, b) => covers(a, b) && !covers(b, a);
{
  let n = 0, nb = 0; const by = {}, samples = {};
  for (const T of states) for (const [op, args] of ops) {
    const RT = rule(op, args, T).T, arrays = [];
    for (const w of worldsOf(T)) for (const o of concreteResults(op, args, w)) arrays.push(o.a);
    if (arrays.some(a => a[0] === 'ROOTERR')) continue;
    n++;
    const r = claimsOf(RT), best = bestOf(factsOf(arrays)).find(b => strictly(b, r));
    if (!best) continue;
    nb++;
    const key = op + (best.len > r.len || (best.exact && !r.exact) ? ' [length]' : '') + ([...best.out].some(x => !r.out.has(x) && x[0] !== 'l') ? ' [cells]' : '');
    by[key] = (by[key] || 0) + 1;
    if ((samples[key] ||= []).length < 3) samples[key].push(`${op}(${JSON.stringify(args)}) on [${T.join(',')}] -> [${RT.join(',')}]; could add ${[...best.out].filter(x => !r.out.has(x)).join(' ')}${best.len > r.len ? ' least length ' + best.len : ''}`);
  }
  console.log(`\n=== best representable ===\n${n} cases; a representable state reports strictly more in ${nb}:`, by);
  if (process.env.SAMPLES) for (const [k, l] of Object.entries(samples)) for (const s of l) console.log('   ', s);
}

// ---------- a ready control never reports less than the same call with that control failed ----------
{
  let n = 0, bad = 0; const by = {};
  const subs = (op, k) => op === 'splice' && k === 1 ? [0, 1, 2, 3, 7, undefined] : nums;
  for (const T of states) for (const [op, args] of ops) {
    if (op === 'concat' || op === 'sort') continue;
    const ks = args.map((a, k) => a === FAIL ? k : -1).filter(k => k >= 0);
    if (!ks.length) continue;
    const failed = claimsOf(rule(op, args, T).T);
    for (const k of ks) for (const v of subs(op, k)) {
      const a2 = args.slice(); a2[k] = v;
      if (a2.includes(FAIL)) continue;
      n++;
      if (!covers(claimsOf(rule(op, a2, T).T), failed)) { bad++; by[op] = (by[op] || 0) + 1; }
    }
  }
  console.log(`\n=== ready against failed controls ===\n${n} pairs; the ready call reports less in ${bad}`, by);
}

// ---------- flat ----------
// Top-level cells: scalars, nested Arrays {name, t} (their templates may hold a window and further nesting),
// failed nested elements {fail} and the receiver's window 'G'. Worlds choose every window's width (0-3), what the
// receiver's window cells are (scalars, empty Arrays, pairs, nested pairs, or a mix), and what a failed element
// would have been (a scalar or an Array of 0-2 cells).
{
  const D = [0, 1, 2, Infinity, FAIL];
  const isNest = c => c && typeof c === 'object' && c.t, isFail = c => c && typeof c === 'object' && c.fail;
  const isScalar = c => typeof c === 'string' && c !== 'G';
  let uid = 0;
  const mk = { x: () => 'x' + (uid++), N1: () => ({ name: 'N' + (uid++), t: ['a' + uid, 'b' + uid] }), N2: () => ({ name: 'N' + (uid++), t: ['c' + uid, 'G', 'd' + uid] }),
    N3: () => { const inner = { name: 'N' + (uid++), t: ['f' + uid, 'g' + uid] }; return { name: 'N' + (uid++), t: [inner, 'e' + uid] }; }, N4: () => ({ name: 'N' + (uid++), t: [] }), S1: () => ({ name: 'N' + (uid++), t: ['h' + uid] }),
    S2: () => { const inner = { name: 'N' + (uid++), t: ['k' + uid] }; return { name: 'N' + (uid++), t: [inner] }; }, FX: () => ({ fail: 'FX' + (uid++) }) };
  const kinds = Object.keys(mk), fstates = [];
  const seqs = [[]]; for (let len = 1; len <= 3; len++) for (const s of seqs.filter(s => s.length === len - 1)) for (const k of kinds) seqs.push([...s, k]);
  for (const s of seqs) for (let gp = -1; gp <= s.length; gp++) {
    if (!s.length && gp < 0) continue;
    const cells = s.map(k => mk[k]());
    if (gp >= 0) cells.splice(gp, 0, 'G');
    fstates.push(cells);
  }
  // worlds
  const slots = (cells, out = []) => { for (const c of cells) { if (c === 'G') out.push({ kind: 'G', ref: cells }); else if (isNest(c)) slots(c.t, out); else if (isFail(c)) out.push({ kind: 'F', ref: c }); } return out; };
  function* fworlds(T) {
    const ss = slots(T), choices = ss.map(sl => sl.kind === 'F' ? ['s', 0, 1, 2] : sl.ref === T ? [0, 1, 2, 3].flatMap(w => w ? ['s', 'e', 'p', 'n', 'm'].map(k => [w, k]) : [[0, 's']]) : [0, 1, 2, 3]);
    const pick = (i, acc) => function* () { if (i === ss.length) { yield acc; return; } for (const c of choices[i]) yield* pick(i + 1, [...acc, c])(); };
    for (const ch of pick(0, [])()) {
      const names = new Map(); let k = 0;
      const cell = kind => kind === 's' ? unk() : kind === 'e' ? [] : kind === 'p' ? [unk(), unk()] : kind === 'n' ? [[unk(), unk()]] : null;
      const mat = cells => { const out = []; for (const c of cells) {
        if (c === 'G') { const w = ch[k++]; if (cells === T) { const [n, kind] = w; for (let i = 0; i < n; i++) out.push(cell(kind === 'm' ? (i % 2 ? 'p' : 's') : kind)); } else for (let i = 0; i < w; i++) out.push(unk()); }
        else if (isNest(c)) { const a = mat(c.t); names.set(a, c.name); out.push(a); }
        else if (isFail(c)) { const v = ch[k++]; out.push({ failed: c.fail, v: v === 's' ? unk() : Array.from({ length: v }, () => unk()) }); }
        else out.push(c);
      } return out; };
      yield { arr: mat(T), names };
    }
  }
  const concFlat = ({ arr, names }, d) => {
    // a failed element is its Error where it is kept, and its would-be value where it is expanded; rebuilt Arrays keep their names
    const sub = (a, depth) => { const b = a.map(x => x && x.failed ? (depth >= 1 ? x.v : x.failed) : Array.isArray(x) ? sub(x, depth - 1) : x); if (names.has(a)) names.set(b, names.get(a)); return b; };
    const flat = sub(arr, d).flat(d);
    return flat.map(x => Array.isArray(x) ? (names.get(x) ?? unk()) : x);
  };
  // the rules
  const leastFlat = (cells, d) => cells.reduce((m, c) => m + (isScalar(c) ? 1 : c === 'G' ? 0 : isNest(c) ? (d >= 1 ? leastFlat(c.t, d - 1) : 1) : (d >= 1 ? 0 : 1)), 0);
  const expand = (cells, d) => cells.flatMap(c => isScalar(c) ? [c] : c === 'G' ? ['G'] : isNest(c) ? (d >= 1 ? expand(c.t, d - 1) : [c.name]) : (d >= 1 ? ['G'] : [c.fail]));
  function flatRule(T, d) {
    if (d === FAIL) {
      // v33: an element keeps one cell at every depth when it is a scalar or a one-element Array whose element does too.
      const one = c => isScalar(c) || (isNest(c) && c.t.length === 1 && one(c.t[0]));
      const dep = T.map(c => V33 ? !one(c) : !isScalar(c)), a = dep.indexOf(true), b = dep.lastIndexOf(true);
      const keep = cs => V33 ? cs.map(c => isScalar(c) ? c : 'ERR') : cs;
      if (a < 0) return keep(T);
      // a failed depth: a window from the first element whose contribution depends on the depth to the last, after
      // Error cells for the region's least count. v32: the smaller of its count at depth 0 (one cell per element, none
      // for a window) and a bound on its count at every larger depth: its scalars plus each nested Array's own scalars,
      // which every larger depth keeps (FLATDEEP: plus each nested Array's least count, recursively).
      // v31 (D16's exception): only the region's scalars count.
      const count0 = cs => cs.filter(c => c !== 'G').length, sc = cs => cs.filter(isScalar).length;
      const R = cs => Math.min(count0(cs), sc(cs) + cs.filter(isNest).reduce((m, x) => m + (FLATDEEP ? R(x.t) : sc(x.t)), 0));
      const region = T.slice(a, b + 1), inRegion = V32 ? R(region) : region.filter(isScalar).length;
      return [...keep(T.slice(0, a)), ...(V31 ? ERRn(inRegion) : []), 'G', ...keep(T.slice(b + 1))];
    }
    const r = canon(expand(T, d));
    return V31 ? pad(r, leastFlat(T, d)) : r;
  }
  let n = 0, bad = 0, gap = 0, gapFail = 0, nb = 0; const badS = [], nbS = [], by = {};
  const e11f = {}, e11fS = {};
  for (const T of fstates) {
    const ws = [...fworlds(T)];
    for (const d of D) {
      n++;
      const RT = flatRule(T, d), arrays = [];
      for (const w of ws) for (const dd of d === FAIL ? [0, 1, 2, 3, Infinity] : [d]) arrays.push(concFlat(w, dd));
      const { errs } = compareLayout(RT, arrays);
      const show = `flat(${d === FAIL ? 'failed' : d}) on [${T.map(c => isNest(c) ? c.name + JSON.stringify(c.t.map(x => isNest(x) ? x.name : x)) : isFail(c) ? c.fail : c).join(',')}] -> [${RT.join(',')}]`;
      if (errs.length) { bad++; if (badS.length < 8) badS.push(`${show} | ${errs.slice(0, 2).join('; ')}`); continue; }
      const minLen = arrays.reduce((m, a) => Math.min(m, a.length), Infinity), rp = RT.indexOf('G');
      if (rp >= 0 && minLen > RT.length - 1) { if (d === FAIL) gapFail++; else gap++; }
      const best = bestOf(factsOf(arrays)).find(b => strictly(b, claimsOf(RT)));
      if (best) { nb++; const key = (d === FAIL ? 'failed depth' : 'ready depth'); by[key] = (by[key] || 0) + 1; if (nbS.length < 6 && d !== FAIL) nbS.push(`${show}; could add ${[...best.out].filter(x => !claimsOf(RT).out.has(x)).join(' ')}${best.len > claimsOf(RT).len ? ' least length ' + best.len : ''}`); }
      if (process.env.E11) {
        const f = factsOf(arrays), r = claimsOf(RT), fin = T.includes('G') ? T.indexOf('G') : T.length, cs = [];
        if (f.same) { const out = new Set(['len=' + f.minLen]); f.F.forEach((v, i) => { if (v !== null) out.add(`F${i}=${v}`); }); cs.push({ out, len: f.minLen, exact: true, k: f.minLen }); }
        else for (let k = 0; k <= f.minLen; k++) { const out = new Set(); for (let i = 0; i < k; i++) if (f.F[i] !== null) out.add(`F${i}=${f.F[i]}`); for (let j = 0; j < f.minLen - k; j++) if (f.B[j] !== null) out.add(`B${j}=${f.B[j]}`); cs.push({ out, len: f.minLen, exact: false, k }); }
        const pickBy = cmp => cs.reduce((a, b) => cmp(b, a) > 0 ? b : a);
        const pols = { 'nearest the input prefix': pickBy((a, b) => a.out.size - b.out.size || Math.abs(b.k - fin) - Math.abs(a.k - fin) || b.k - a.k),
          'the longer prefix': pickBy((a, b) => a.out.size - b.out.size || a.k - b.k), 'the longer suffix': pickBy((a, b) => a.out.size - b.out.size || b.k - a.k) };
        for (const [name, c] of Object.entries(pols)) {
          const kind = covers(c, r) && covers(r, c) ? 'equal' : strictly(c, r) ? 'better' : strictly(r, c) ? 'worse' : 'incomparable';
          const key = `${name}: ${d === FAIL ? 'failed' : 'ready'} depth ${kind}`; e11f[key] = (e11f[key] || 0) + 1;
          if (kind === 'incomparable' && (e11fS[name] ||= []).length < 3) e11fS[name].push(`${show}; policy {${[...c.out].join(' ')}} vs rule {${[...r.out].join(' ')}}`);
        }
      }
    }
  }
  console.log(`\n=== flat (RULES=${RULES}) ===\n${n} cases over ${fstates.length} Arrays, unsound ${bad}; below the least length: ready depth ${gap}, failed depth ${gapFail}; a representable state reports more:`, by);
  for (const s of badS) console.log('   UNSOUND', s);
  if (process.env.SAMPLES) for (const s of nbS) console.log('   ', s);
  if (process.env.E11) { console.log('E11 on flat, most facts and then:', e11f); for (const [k, l] of Object.entries(e11fS)) for (const x of l) console.log('   ', k, 'incomparable:', x); }
}

// ---------- routes: sequences that give the same Array in every outcome should report the same facts ----------
if (process.env.ROUTES) {
  const rops = [];
  for (const i of [0, 1, 2, 3, 4, 5]) rops.push(['setIndex', [i, 'S' + i]], ['del', [i]]);
  for (const i of [-4, -3, -2, -1, 0, 1, 2, 3, 4]) rops.push(['with', [i, i >= 0 ? 'S' + i : 'N' + -i]]);
  for (const s of [-4, -2, -1, 0, 1, 2, 3, 4]) for (const d of [0, 1, undefined]) for (const items of [[], ['I' + s + '_' + d]]) rops.push(['splice', [s, d, items]]);
  for (const s of [undefined, -3, -1, 0, 1, 3]) for (const e of [undefined, -3, -1, 1, 3, 4]) rops.push(['fill', [(s >= 0 && e === s + 1) ? 'S' + s : 'F' + s + '_' + e, s, e]]);
  for (const [t, s, e] of [[0, 1, undefined], [1, 0, 2], [-1, 0, 1], [0, -1, undefined], [2, 2, 4], [-2, -2, undefined], [0, 2, 3]]) rops.push(['copyWithin', [t, s, e]]);
  rops.push(['push', [['P']]], ['unshift', [['U']]], ['pop', []], ['shift', []], ['reverse', []]);
  for (const n of [0, 1, 2, 3, 4]) rops.push(['setLength', [n]]);
  for (const [s, e] of [[0, 3], [1, undefined], [-2, undefined], [0, -1], [undefined, undefined]]) rops.push(['slice', [s, e]]);
  const name = ([op, a]) => `${op}(${a.map(x => JSON.stringify(x)).join(',')})`;
  const same = (a, b) => covers(a, b) && covers(b, a);
  const conc = (w, seq) => { let a = w; for (const [op, args] of seq) { a = C[op](a, ...args).a; if (a[0] === 'ROOTERR') return null; } return a; };
  const abs = (T, seq) => { let t = T; for (const [op, args] of seq) { if (op === 'with' && t.includes('G')) { const g = t.length - 1, [i] = args; if (!(i >= 0 ? i < g : -i <= g)) return null; } t = rule(op, args, t).T; } return t; };
  let seqs = 0, beaten = 0, pairs = 0, orderDep = 0, noop = 0; const byPair = {};
  for (const T of states.filter(T => T.includes('G'))) {
    const worlds = worldsOf(T), groups = new Map();
    const add = seq => {
      const res = worlds.map(w => conc(w, seq)); if (res.some(r => !r)) return;
      const t = abs(T, seq); if (!t) return;
      seqs++;
      const key = res.map(r => r.join(',')).join('|');
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push({ seq, c: claimsOf(t) });
    };
    add([]); for (const a of rops) add([a]); for (const a of rops) for (const b of rops) add([a, b]);
    for (const g of groups.values()) {
      if (g.length < 2) continue;
      for (const x of g) if (g.some(y => strictly(y.c, x.c))) beaten++;
      const bySeq = new Map(g.map(x => [x.seq.map(name).join(';'), x]));
      for (const x of g) if (x.seq.length === 2 && name(x.seq[0]) < name(x.seq[1])) {
        const y = bySeq.get([x.seq[1], x.seq[0]].map(name).join(';'));
        if (!y) continue;
        pairs++; const k = [x.seq[0][0], x.seq[1][0]].sort().join('+'); byPair[k] ||= [0, 0]; byPair[k][0]++;
        if (!same(x.c, y.c)) { orderDep++; byPair[k][1]++; }
      }
      const empty = g.find(x => !x.seq.length);
      if (empty) for (const x of g) if (x.seq.length === 1 && !covers(x.c, empty.c)) noop++;
    }
  }
  console.log(`\n=== routes (RULES=${RULES}) ===\n${seqs} sequences of up to two operations; ${beaten} report less than another route to the same Arrays`);
  console.log(`commuting pairs ${pairs}; facts depend on the order in ${orderDep}; single calls that change nothing but lose facts: ${noop}`);
  console.log('by pair:', Object.entries(byPair).filter(([, v]) => v[1]).sort((a, b) => b[1][1] - a[1][1]).map(([k, v]) => `${k} ${v[1]}/${v[0]}`).join(', '));
}

// ---------- per-case claims, for comparing rule sets (probe33) ----------
if (process.env.DUMP) {
  const out = [];
  for (const T of states) for (const [op, args] of ops) { const c = claimsOf(rule(op, args, T).T); out.push({ k: `${op}(${JSON.stringify(args)}) on [${T.join(',')}]`, t: rule(op, args, T).T.join(','), out: [...c.out], len: c.len, exact: c.exact }); }
  (await import('fs')).writeFileSync(process.env.DUMP, JSON.stringify(out));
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
// how many runs of the template a member set spans (WC stands at the window's index); items count as one more run
function runsOf(T, set) {
  const p = T.indexOf('G');
  const idx = o => o === 'WC' ? p : o.startsWith('ERR@') ? +o.slice(4) : T.indexOf(o);
  const ii = [...new Set([...set].map(idx).filter(i => i >= 0))].sort((a, b) => a - b);
  let runs = ii.length ? 1 : 0;
  for (let k = 1; k < ii.length; k++) if (ii[k] !== ii[k - 1] + 1) runs++;
  const items = [...set].some(o => /^(I|C|P|U|V)/.test(o));
  return runs + (items ? 1 : 0);
}
const runHist = {};
const stats = { cellCases: 0, cellWithValues: {}, cellSamples: {}, windowWithValues: {}, nonContig: 0, nonContigSamples: [] };
function membership(op, args, T, RT, arrays, label) {
  const truth = truthOf(RT, arrays);
  let cellHit = false, winHit = false;
  for (const [key, set] of truth) {
    const values = [...set].filter(o => o !== 'WC' && o !== 'PW' && o !== 'CAUSE' && !o.startsWith('ERR@'));
    const tpl = new Set([...set].filter(o => o === 'WC' || o.startsWith('ERR@') || T.includes(o)));
    { const r = runsOf(T, set); runHist[r] = (runHist[r] || 0) + 1; if (r >= 4 && (runHist['s' + r] ||= []).length < 3) runHist['s' + r].push(`${label} on [${T.join(',')}] -> [${RT.join(',')}] ${key}: {${[...set].join(',')}}`); }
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
    const claim = removedLayout(args[0], args[1], T);
    if (claim.includes('G') || claim.includes('ERR')) membership(op, args, T, claim, results.map(o => o.rm), `removed(${JSON.stringify(args)})`);
  }
}
console.log('\n=== membership ===');
console.log('runs per member set:', Object.fromEntries(Object.entries(runHist).filter(([k]) => k[0] !== 's'))); for (const [k, v] of Object.entries(runHist)) if (k[0] === 's') for (const x of v) console.log('   ', k.slice(1), 'runs:', x);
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
    if (op === 'splice' && args[0] !== FAIL && args[1] !== FAIL) { const c = removedLayout(args[0], args[1], T); tally('removed', args, T, c, results.map(o => o.rm)); }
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

// ---------- E11: one rule over every width and control value, against the decided rules (E11=1) ----------
// The generic rule keeps the least length and the cells every concrete result agrees on, split between the
// two ends by a policy. Each policy is compared with the decided rules, case by case.
if (process.env.E11) {
  const splits = f => {
    if (f.same) { const out = new Set(['len=' + f.minLen]); let nf = 0; f.F.forEach((v, i) => { if (v !== null) { out.add(`F${i}=${v}`); nf++; } }); return [{ out, len: f.minLen, exact: true, k: f.minLen, nf, nb: 0 }]; }
    const res = [];
    for (let k = 0; k <= f.minLen; k++) {
      const out = new Set(); let nf = 0, nb = 0;
      for (let i = 0; i < k; i++) if (f.F[i] !== null) { out.add(`F${i}=${f.F[i]}`); nf++; }
      for (let j = 0; j < f.minLen - k; j++) if (f.B[j] !== null) { out.add(`B${j}=${f.B[j]}`); nb++; }
      res.push({ out, len: f.minLen, exact: false, k, nf, nb });
    }
    return res;
  };
  const pick = (cs, cmp) => cs.reduce((a, b) => cmp(b, a) > 0 ? b : a);
  const policies = {
    'most facts, then the longer prefix': cs => pick(cs, (a, b) => a.out.size - b.out.size || a.k - b.k),
    'most facts, then the longer suffix': cs => pick(cs, (a, b) => a.out.size - b.out.size || b.k - a.k),
    'most front facts, then back facts': cs => pick(cs, (a, b) => a.nf - b.nf || a.nb - b.nb || a.k - b.k),
    'most back facts, then front facts': cs => pick(cs, (a, b) => a.nb - b.nb || a.nf - b.nf || b.k - a.k),
    'most facts, then nearest the input prefix': (cs, fin) => pick(cs, (a, b) => a.out.size - b.out.size || Math.abs(b.k - fin) - Math.abs(a.k - fin) || b.k - a.k),
  };
  const tally = {}, family = { equal: 0, better: 0, other: 0 }, samples = {}, familyOther = [];
  for (const name of Object.keys(policies)) tally[name] = { equal: 0, better: 0, worse: 0, incomparable: 0, byOp: {} };
  let cases = 0;
  const visit = (label, T, RT, arrays) => {
    if (arrays.some(a => a[0] === 'ROOTERR')) return;
    cases++;
    const r = claimsOf(RT), cs = splits(factsOf(arrays));
    if (cs.some(c => covers(c, r) && covers(r, c))) family.equal++;
    else if (cs.some(c => strictly(c, r))) family.better++;
    else { family.other++; if (familyOther.length < 6) familyOther.push(`${label} on [${T.join(',')}] -> [${RT.join(',')}]`); }
    for (const [name, pol] of Object.entries(policies)) {
      const fin = T.includes('G') ? T.indexOf('G') : T.length, c = pol(cs, fin), t = tally[name];
      const kind = covers(c, r) && covers(r, c) ? 'equal' : strictly(c, r) ? 'better' : strictly(r, c) ? 'worse' : 'incomparable';
      t[kind]++;
      if (kind !== 'equal') {
        const key = `${label.split('(')[0]} ${kind}`;
        t.byOp[key] = (t.byOp[key] || 0) + 1;
        if (((samples[name] ||= {})[key] ||= []).length < 2) samples[name][key].push(`${label} on [${T.join(',')}] -> rule [${RT.join(',')}]; policy keeps ${c.k} front cells: {${[...c.out].join(' ')}} vs rule {${[...r.out].join(' ')}}`);
      }
    }
  };
  for (const T of states) for (const [op, args] of ops) {
    const RT = rule(op, args, T).T, results = [];
    for (const w of worldsOf(T)) for (const o of concreteResults(op, args, w)) results.push(o);
    visit(`${op}(${JSON.stringify(args)})`, T, RT, results.map(o => o.a));
    if (op === 'splice' && args[0] !== FAIL && args[1] !== FAIL) visit(`removed(${JSON.stringify(args)})`, T, removedLayout(args[0], args[1], T), results.map(o => o.rm));
  }
  console.log(`\n=== E11: one rule over every outcome (${cases} cases) ===`);
  console.log(`some split equals the decided rule: ${family.equal}; some split reports strictly more: ${family.better}; neither: ${family.other}`);
  for (const x of familyOther) console.log('    neither:', x);
  for (const [name, t] of Object.entries(tally)) {
    console.log(`policy "${name}": equal ${t.equal}, strictly more ${t.better}, strictly less ${t.worse}, incomparable ${t.incomparable}`, t.byOp);
    if (process.env.SAMPLES) for (const l of Object.values(samples[name] || {})) for (const s of l) console.log('      ', s);
  }
}

// ---------- E11, bounded widths: do a few widths decide a window outcome? (E11W=1, run with GMAX=40) ----------
// For ready controls, compare the facts of every width 0..GMAX with those of a small set of widths derived from
// the control values and f and b alone: each breakpoint where a coordinate, or the sum or difference of two, can
// cross 0, f or f + w, and the next width. Breakpoints alone miss a coordinate sweeping several known cells, which a
// symbolic evaluator handles as a range of cells; so also check that no width beyond K = the largest control value,
// sum or difference + f + b + 2 changes any outcome.
if (process.env.E11W) {
  let checked = 0, differ = 0, maxSet = 0, differK = 0, maxK = 0; const diffs = [], diffsK = [];
  const same = (x, y) => x.minLen === y.minLen && x.same === y.same && JSON.stringify(x.F) === JSON.stringify(y.F) && JSON.stringify(x.B) === JSON.stringify(y.B);
  for (const T of states) {
    const p = T.indexOf('G'); if (p < 0) continue;
    const f = p, b = T.length - p - 1;
    for (const [op, args] of ops) {
      if (JSON.stringify(args).includes(FAIL) || op === 'sort' || op === 'concat') continue;
      const nums = [], walk = x => { if (typeof x === 'number' && Number.isFinite(x)) nums.push(x); else if (Array.isArray(x)) x.forEach(walk); };
      walk(args);
      if (op === 'splice' && Number.isFinite(args[0]) && Number.isFinite(args[1])) nums.push(args[0] + args[1]);
      const X = new Set([0]);
      const cs = [...nums]; for (const c1 of nums) for (const c2 of nums) cs.push(c1 + c2, c1 - c2);
      for (const c of cs) for (const x of [c, -c]) for (const y of [x, x - f, x - b, x - f - b]) X.add(y);
      const Wset = new Set();
      for (const x of X) for (const d of [0, 1]) if (x + d >= 0 && x + d <= GMAX) Wset.add(x + d);
      Wset.add(Math.min(GMAX, Math.max(...X) + 2));
      maxSet = Math.max(maxSet, Wset.size);
      const K = Math.min(GMAX, Math.max(...cs.map(Math.abs), 0) + f + b + 2); maxK = Math.max(maxK, K);
      const all = [], few = [], upToK = [];
      worldsOf(T).forEach((w, g) => { for (const o of concreteResults(op, args, w)) { all.push(o.a); if (Wset.has(g)) few.push(o.a); if (g <= K) upToK.push(o.a); } });
      checked++;
      if (!same(factsOf(all), factsOf(upToK))) { differK++; if (diffsK.length < 6) diffsK.push(`${op}(${JSON.stringify(args)}) on [${T.join(',')}] up to width ${K}`); }
      if (!same(factsOf(all), factsOf(few))) { differ++; if (diffs.length < 6) diffs.push(`${op}(${JSON.stringify(args)}) on [${T.join(',')}] with widths {${[...Wset].sort((a, b) => a - b).join(',')}}`); }
    }
  }
  console.log(`\n=== E11: bounded widths (GMAX ${GMAX}) ===\n${checked} ready cases over a window; the derived widths decide the facts in all but ${differ}; at most ${maxSet} widths per case`);
  for (const d of diffs) console.log('   ', d);
  console.log(`widths up to K = the largest control value, sum or difference + f + b + 2 (at most ${maxK}) decide every outcome in all but ${differK}`);
  for (const d of diffsK) console.log('   ', d);
}

// ---------- D10 as clarified on 8 December: each Error cell holds the cause and its own values' Errors (CELLSETS=1) ----------
// Worst case: every member value is an Error. Cells with equal sets share one compound; a compound refers to the
// largest smaller compound it contains, plus its other leaves. Compare with one reference per leaf per cell.
if (process.env.CELLSETS) {
  const sum = { cases: 0, cells: 0, perCell: 0, shared: 0, union: 0 }; let worst = null;
  const count = sets => {
    const distinct = [...new Map(sets.map(s => [[...s].sort().join('|'), s])).values()].sort((a, b) => a.size - b.size);
    let shared = 0;
    distinct.forEach((S, i) => {
      let inner = null;
      for (let j = 0; j < i; j++) { const U = distinct[j]; if (U.size < S.size && [...U].every(x => S.has(x)) && (!inner || U.size > inner.size)) inner = U; }
      shared += inner ? 1 + S.size - inner.size : 1 + S.size;   // the cause, or the inner compound that holds it
    });
    return { shared, perCell: sets.reduce((n, s) => n + 1 + s.size, 0), union: new Set(sets.flatMap(s => [...s])).size };
  };
  const tally = (label, T, RT, arrays) => {
    const truth = truthOf(RT, arrays);
    const sets = [...truth.entries()].filter(([k]) => k !== 'window').map(([, s]) => new Set([...s].filter(o => o !== 'CAUSE')));
    if (sets.length < 2) return;
    const c = count(sets);
    sum.cases++; sum.cells += sets.length; sum.perCell += c.perCell; sum.shared += c.shared; sum.union += c.union;
    const ratio = c.shared / (sets.length + c.union);
    if (!worst || ratio > worst.ratio) worst = { ratio, text: `${label} on [${T.join(',')}]: ${sets.length} cells, ${c.shared} references shared, ${c.perCell} one per leaf per cell, ${c.union} distinct leaves` };
  };
  for (const T of states) for (const [op, args] of ops) {
    const RT = rule(op, args, T).T, results = [];
    for (const w of worldsOf(T)) for (const o of concreteResults(op, args, w)) results.push(o);
    tally(`${op}(${JSON.stringify(args)})`, T, RT, results.map(o => o.a));
    if (op === 'splice' && args[0] !== FAIL && args[1] !== FAIL) tally(`removed(${JSON.stringify(args)})`, T, removedLayout(args[0], args[1], T), results.map(o => o.rm));
  }
  console.log('\n=== D10 per cell (every member treated as an Error) ===');
  console.log(`cases with 2+ Error cells: ${sum.cases}; cells ${sum.cells}; references with sharing ${sum.shared}; one per leaf per cell ${sum.perCell}; cells plus distinct leaves ${sum.cells + sum.union}`);
  console.log('   highest ratio of shared references to cells plus leaves:', worst.ratio.toFixed(2), worst.text);
  for (const n of [4, 8, 16]) {
    const T = ['x0', 'G', ...Array.from({ length: n }, (_, i) => 'y' + i)];
    const RT = rule('setLength', [1 + n], T).T, results = [];
    for (const w of worldsOf(T)) results.push(C.setLength(w, 1 + n).a);
    const sets = [...truthOf(RT, results).values()].map(s => new Set(s)), c = count(sets);
    console.log(`   a.length = ${1 + n} on [x0 │ window │ y0..y${n - 1}]: ${sets.length} Error cells, ${c.shared} references shared, ${c.perCell} one per leaf per cell`);
  }
}

// ---------- guaranteed members (GUARANTEED=1): values every outcome keeps, whose position the rule cannot name ----------
// Added on 8 December after Codex's review of plan v41: `includes` must find a value that every outcome keeps,
// even when the value sits in an Error cell or the window because its position became uncertain.
if (process.env.GUARANTEED) {
  const gs = { cases: 0, byOp: {}, outside: 0, outsideSamples: [], samples: {}, noWindow: 0, noWindowByOp: {} };
  const shownOf = RT => new Set(RT.filter(c => typeof c === 'string' && c !== 'G' && c !== 'ERR' && c !== 'W' && c !== 'H' && c !== 'undef' && !isUnk(c)));
  const valuesOf = a => new Set(a.map(originOf).filter(o => o && o !== 'WC' && o !== 'PW' && o !== 'CAUSE' && !o.startsWith('ERR@')));
  const look = (T, RT, arrays, label) => {
    if (!arrays.length || arrays.some(a => !Array.isArray(a) || a[0] === 'ROOTERR') || RT[0] === 'ROOTERR') return;
    let g = valuesOf(arrays[0]);
    for (const a of arrays.slice(1)) { const s = valuesOf(a); g = new Set([...g].filter(v => s.has(v))); }
    const shown = shownOf(RT), hidden = [...g].filter(v => !shown.has(v));
    if (!hidden.length) return;
    gs.cases++; const k = label === 'sort(["FAIL"])' ? 'sort(failed comparator)' : label.split('(')[0]; gs.byOp[k] = (gs.byOp[k] || 0) + 1;
    if (!RT.includes('G')) { gs.noWindow++; gs.noWindowByOp[k] = (gs.noWindowByOp[k] || 0) + 1; }
    (gs.samples[k] ||= []).push(`${label} on [${T.join(',')}] -> [${RT.join(',')}] keeps {${hidden.join(',')}}`);
    // every position such a value takes must be an Error cell or a window cell of the rule's result
    for (const a of arrays) {
      const allowed = new Set(regionsOf(RT, a).flatMap(r => r.pos));
      for (const v of hidden) {
        const i = a.findIndex(c => originOf(c) === v);
        if (!allowed.has(i)) { gs.outside++; if (gs.outsideSamples.length < 8) gs.outsideSamples.push(`${label} on [${T.join(',')}] -> [${RT.join(',')}] ${v} at ${i} of [${a.join(',')}]`); }
      }
    }
  };
  for (const T of states) for (const [op, args] of ops) {
    const ruleOut = rule(op, args, T);
    const results = [];
    for (const w of worldsOf(T)) for (const o of concreteResults(op, args, w)) results.push(o);
    look(T, ruleOut.T, results.map(o => o.a), `${op}(${JSON.stringify(args)})`);
    if (op === 'splice' && args[0] !== FAIL && args[1] !== FAIL) look(T, removedLayout(args[0], args[1], T), results.map(o => o.rm), `removed(${JSON.stringify(args)})`);
  }
  console.log(`\n=== guaranteed members: values every outcome keeps in an Error cell or the window ===`);
  console.log(`cases: ${gs.cases} (with no window in the result: ${gs.noWindow}`, gs.noWindowByOp, `); by op:`, gs.byOp);
  console.log(`positions outside the Error cells and the window: ${gs.outside}`); for (const x of gs.outsideSamples) console.log('   ', x);
  for (const [k, l] of Object.entries(gs.samples)) { console.log(' ', k); for (const x of l.filter((_, i) => i % Math.ceil(l.length / 3) === 0).slice(0, 3)) console.log('     ', x); }
}

// ---------- a bounded window (BOUND=1): plan v43, D1 revised from Codex's review of plan v41 ----------
// A window may carry a sound maximum width m. Its worlds are then the widths 0..m only. For each state with a
// window, each m in {1, 2, 3} and each operation whose outcomes stay bounded (no failed `concat` part, no part with
// its own window, no failed comparator, which v43 makes a whole-Array failure), compare the facts every bounded
// outcome shares with the facts every unbounded outcome shares (widths 0..GMAX).
const bestCount = f => {
  if (f.same) return 1 + f.F.filter(v => v !== null).length;
  let best = 0;
  for (let k = 0; k <= f.minLen; k++) {
    let c = 0;
    for (let i = 0; i < k; i++) if (f.F[i] !== null) c++;
    for (let j = 0; j < f.minLen - k; j++) if (f.B[j] !== null) c++;
    best = Math.max(best, c);
  }
  return best;
};
const boundedOp = (op, args) => !(op === 'sort' && args[0] === FAIL) && !(op === 'concat' && args[0].some(p => p === FAIL || (Array.isArray(p) && p.includes('G'))));
if (process.env.BOUND) {
  const st = { cases: 0, unbounded: 0, known: 0, knownByOp: {}, more: 0, moreByOp: {}, windowed: 0, maxOver: 0, samples: [], knownSamples: [] };
  for (const T of states) {
    const p = T.indexOf('G'); if (p < 0) continue;
    for (const m of [1, 2, 3]) for (const [op, args] of ops) {
      st.cases++;
      if (!boundedOp(op, args)) { st.unbounded++; continue; }
      const all = [], few = [];
      worldsOf(T).forEach((w, g) => { for (const o of concreteResults(op, args, w)) { if (!Array.isArray(o.a) || o.a[0] === 'ROOTERR') continue; all.push(o.a); if (g <= m) few.push(o.a); } });
      if (!few.length || !all.length) continue;
      const fa = factsOf(all), fb = factsOf(few), label = `${op}(${JSON.stringify(args)})`;
      const k = label.split('(')[0];
      // the bounded maximum never exceeds the maximum over every width
      const maxB = Math.max(...few.map(a => a.length)), maxA = Math.max(...all.map(a => a.length));
      if (maxB > maxA) st.maxOver++;
      if (fb.same && !fa.same) { st.known++; st.knownByOp[k] = (st.knownByOp[k] || 0) + 1; if (st.knownSamples.length < 6) st.knownSamples.push(`${label} on [${T.join(',')}], width at most ${m}: length ${fb.minLen} in every bounded outcome`); }
      else if (!fb.same) st.windowed++;
      if (bestCount(fb) > bestCount(fa) || (fb.same && !fa.same) || fb.minLen > fa.minLen) { st.more++; st.moreByOp[k] = (st.moreByOp[k] || 0) + 1; if (st.samples.length < 6 && !(fb.same && !fa.same)) st.samples.push(`${label} on [${T.join(',')}], width at most ${m}`); }
    }
  }
  console.log(`\n=== bounded window (BOUND=1, widths 0..m, m = 1, 2, 3) ===`);
  console.log(`cases: ${st.cases}; left unbounded (failed or windowed concat part, failed comparator): ${st.unbounded}`);
  console.log(`a bounded maximum above the unbounded one: ${st.maxOver}`);
  console.log(`one length in every bounded outcome, so Error cells and no window: ${st.known}`, st.knownByOp);
  for (const s of st.knownSamples) console.log('   ', s);
  console.log(`results that keep a bounded window, each answering absence past its maximum at once: ${st.windowed}`);
  console.log(`bounded facts strictly more than unbounded (count, least length or cells): ${st.more}`, st.moreByOp);
  for (const s of st.samples) console.log('   ', s);
}

// ---------- uniform window content (UNIFORM=1): plan v43, D5 revised from Codex's review of plan v41 ----------
// A window may carry one repeated value U: in every outcome, every window cell holds U. Its worlds put U in every
// window cell. For each state with a window and each operation, (1) does the result keep a uniform window, under
// some split of the least length, and (2) does that window answer more position reads than the best split without
// it? Also the witnesses of Codex's review.
if (process.env.UNIFORM) {
  const U = 'U';
  // Error cells hold unknown values, as in worldsOf
  const uworlds = T => { const p = T.indexOf('G'); const e = c => c === 'ERR' ? unk() : c; const out = []; for (let g = 0; g <= GMAX; g++) out.push([...T.slice(0, p).map(e), ...Array(g).fill(U), ...T.slice(p + 1).map(e)]); return out; };
  const uops = [...ops.filter(([op, args]) => boundedOp(op, args) || op === 'concat'), ['fill', [U]], ['fill', [U, 1]], ['fill', [U, 0, -1]], ['setIndex', [0, U]], ['setIndex', [2, U]], ['push', [[U]]], ['unshift', [[U]]]];
  const st = { cases: 0, kept: 0, broken: 0, noWindow: 0, keptByOp: {}, brokenByOp: {}, gained: 0, gainedByOp: {}, brokenSamples: [], gainedSamples: [] };
  for (const T of states) {
    const p = T.indexOf('G'); if (p < 0) continue;
    for (const [op, args] of uops) {
      st.cases++;
      const label = `${op}(${JSON.stringify(args)})`, k = label.split('(')[0];
      const ures = [];
      for (const w of uworlds(T)) for (const o of concreteResults(op, args, w)) if (Array.isArray(o.a) && o.a[0] !== 'ROOTERR') ures.push(o.a);
      if (!ures.length) continue;
      const f = factsOf(ures);
      if (f.same) { st.noWindow++; continue; }
      // some split of the least length into a prefix and a suffix leaves only U between them, in every outcome;
      // with that split, count the position reads the state answers: a front read inside the prefix and a back read
      // inside the suffix as usual, and a front read past the prefix only when U and every suffix cell that may sit
      // there agree (the mirror from the end). Without the repeated value, a read past either end reads the Error.
      let uniform = false, ureads = 0;
      for (let kf = 0; kf <= f.minLen; kf++) {
        const kb = f.minLen - kf;
        if (!ures.every(a => a.slice(kf, a.length - kb).every(c => c === U))) continue;
        uniform = true;
        const Pc = f.F.slice(0, kf), Sc = Array.from({ length: kb }, (_, t) => f.B[kb - 1 - t]);
        let r = 0;
        for (let i = 0; i < f.minLen; i++) r += i < kf ? (Pc[i] !== null) : Sc.slice(0, i - kf + 1).every(v => v === U);
        for (let j = 0; j < f.minLen; j++) r += j < kb ? (f.B[j] !== null) : Pc.slice(kf - 1 - (j - kb), kf).every(v => v === U);
        ureads = Math.max(ureads, r);
      }
      if (uniform && ureads > bestCount(f)) { st.gained++; st.gainedByOp[k] = (st.gainedByOp[k] || 0) + 1; if (st.gainedSamples.length < 6) st.gainedSamples.push(`${label} on [${T.join(',')}]: ${ureads} reads against ${bestCount(f)}`); }
      if (uniform) { st.kept++; st.keptByOp[k] = (st.keptByOp[k] || 0) + 1; }
      else { st.broken++; st.brokenByOp[k] = (st.brokenByOp[k] || 0) + 1; if (st.brokenSamples.length < 6) st.brokenSamples.push(`${label} on [${T.join(',')}]`); }
    }
  }
  console.log(`\n=== uniform window content (UNIFORM=1) ===`);
  console.log(`cases: ${st.cases}; results with no window: ${st.noWindow}`);
  console.log(`results whose window stays uniform: ${st.kept}`, st.keptByOp);
  console.log(`results whose window is no longer uniform: ${st.broken}`, st.brokenByOp);
  for (const s of st.brokenSamples) console.log('   ', s);
  console.log(`results where the repeated value answers more position reads than the best split without it: ${st.gained}`, st.gainedByOp);
  for (const s of st.gainedSamples) console.log('   ', s);
  // Codex's witnesses: [window | 9].fill!(0) reads 0 at a[0] and at(-1); a later a[0] = 7 leaves at(-1) undecided
  const T9 = ['G', 'x9'];
  const filled = worldsOf(T9).map(w => w.map(() => '0'));
  const a0 = new Set(filled.map(a => a[0])), last = new Set(filled.map(a => a[a.length - 1]));
  const after = filled.map(a => { const b = a.slice(); b[0] = '7'; return b; });
  const last2 = new Set(after.filter(a => a.length <= 2).map(a => a[a.length - 1]));
  console.log(`witness [window | 9].fill!(0): a[0] in {${[...a0]}}, at(-1) in {${[...last]}}; then a[0] = 7 at lengths 1 and 2: at(-1) in {${[...last2]}}`);
}
