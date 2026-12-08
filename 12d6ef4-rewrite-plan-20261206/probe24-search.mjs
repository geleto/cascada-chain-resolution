// Search and slice-width rules for the Sequential window, checked over possible worlds.
// A window cell may hold the searched value X or anything else.
const GMAX = +(process.env.GMAX || 5), norm = (L, n) => n < 0 ? Math.max(L + n, 0) : Math.min(n, L)
const isWin = c => c === 'W' || c === 'G'
function worlds(T) {
  const p = T.indexOf('G'), out = []
  const expand = (cells, k, acc) => { if (k === cells.length) { out.push(acc); return } const c = cells[k]
    if (c === 'W' || c === 'U') { expand(cells, k + 1, [...acc, 'X']); expand(cells, k + 1, [...acc, '?' + k]) } else expand(cells, k + 1, [...acc, c]) }
  if (p < 0) expand(T, 0, [])
  else for (let g = 0; g <= GMAX; g++) expand([...T.slice(0, p), ...Array(g).fill('U'), ...T.slice(p + 1)], 0, [])
  return out
}
const C = {
  includes: (a, from) => a.includes('X', from),
  indexOf: (a, from) => a.indexOf('X', from),
  lastIndexOf: (a, from) => from === undefined ? a.lastIndexOf('X') : a.lastIndexOf('X', from),
  sliceLen: (a, s, e) => a.slice(s, e).length,
}
function rule(op, T, s, e) {
  const p = T.indexOf('G'), known = p < 0, L = T.length, q = known ? 0 : L - 1 - p
  if (op === 'sliceLen') {
    if (known) return Math.max(0, (e === undefined ? L : norm(L, e)) - norm(L, s ?? 0))
    const safe = n => n === undefined || (n >= 0 ? n <= p : -n <= p + q)   // position independent of the width
    const sameEnd = n => n === undefined ? 'b' : n >= 0 ? 'f' : 'b'
    const S = s ?? 0
    if (sameEnd(S) === 'f' && sameEnd(e) === 'f' && e <= S) return 0
    if (sameEnd(S) === 'b' && sameEnd(e) === 'b' && S >= 0 === false && (e === undefined ? 0 : -e) >= -S) return 0
    // both ends anchored at the same end and clamp-safe: the width is their difference
    if (sameEnd(S) === 'f' && sameEnd(e) === 'f' && e <= p + q) return e - S
    if (sameEnd(S) === 'b' && sameEnd(e) === 'b' && -S <= p + q) return -S - (e === undefined ? 0 : -e)
    if (S >= 0 && S <= p && sameEnd(e) === 'b' && (e === undefined ? 0 : -e) <= q) return 'E'   // spans the window
    return 'E'
  }
  // searches: established cells are tokens; 'X' never appears in T itself except as a test token
  const scan = (idxs) => { for (const i of idxs) { if (isWin(T[i])) return 'E'; if (T[i] === 'X') return i } return -1 }
  if (known) {
    const f0 = s === undefined ? 0 : norm(L, s)
    if (op === 'lastIndexOf') { const st = s === undefined ? L - 1 : (s < 0 ? L + s : Math.min(s, L - 1)); const r = scan([...Array(Math.max(0, st + 1)).keys()].reverse()); return r }
    const r = scan([...Array(L).keys()].slice(f0))
    if (op === 'indexOf') return r
    if (r === 'E') return T.slice(f0).some((c, i) => c === 'X') ? true : 'E'
    return r >= 0
  }
  const F = T.slice(0, p), B = T.slice(p + 1)
  if (op === 'includes') {
    // suffix cells inside the range for every width
    let inB = B
    if (s !== undefined && s >= 0) inB = B.filter((_, j) => p + j >= s)
    else if (s !== undefined && s < 0) inB = B.slice(Math.max(0, q + s))
    if (inB.includes('X')) return true
    if (s === undefined || (s >= 0 && s <= p)) { if (F.slice(s ?? 0).includes('X')) return true; return 'E' }
    if (s < 0 && -s <= q) return false                     // the range lies inside the suffix
    return 'E'
  }
  if (op === 'indexOf') {
    if (s === undefined || (s >= 0 && s < p)) { const k = F.indexOf('X', s ?? 0); return k >= 0 ? k : 'E' }
    if (s < 0 && -s <= q) return B.slice(q + s).includes('X') ? 'E' : -1
    return 'E'
  }
  if (op === 'lastIndexOf') {
    if (s !== undefined && s >= 0 && s < p) { for (let i = s; i >= 0; i--) if (F[i] === 'X') return i; return -1 }
    return 'E'
  }
}
let n = 0, bad = 0, lost = 0
const states = []
let t = 0
for (const f of [0, 1, 2, 3]) for (const b of [0, 1, 2, 3]) for (const xs of [[], ['F'], ['B'], ['F', 'B']]) {
  const Fc = Array.from({ length: f }, (_, i) => (xs.includes('F') && i === f - 1) ? 'X' : 'a' + (t++))
  const Bc = Array.from({ length: b }, (_, i) => (xs.includes('B') && i === 0) ? 'X' : 'z' + (t++))
  if (xs.includes('F') && !f || xs.includes('B') && !b) continue
  states.push([...Fc, 'G', ...Bc]); states.push([...Fc, 'W', ...Bc]); if (!b) states.push(Fc)
}
const args = [undefined, -6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6]
for (const T of states) for (const op of ['includes', 'indexOf', 'lastIndexOf', 'sliceLen']) for (const s of args) for (const e of op === 'sliceLen' ? args : [undefined]) {
  n++
  const r = rule(op, T, s, e), outs = new Set(worlds(T).map(w => op === 'sliceLen' ? C.sliceLen(w, s, e) : C[op](w, s)))
  if (r !== 'E' && (outs.size !== 1 || ![...outs].includes(r))) { bad++; if (bad < 15) console.log('UNSOUND', op, s, e, '[' + T + ']', 'rule', r, 'worlds', [...outs]) }
  if (r === 'E' && outs.size === 1) { lost++; if (lost < +(process.env.SHOW || 8)) console.log('lost', op, s, e, '[' + T + ']', [...outs]) }
}
console.log(`checked ${n}, unsound ${bad}, lost ${lost}`)
