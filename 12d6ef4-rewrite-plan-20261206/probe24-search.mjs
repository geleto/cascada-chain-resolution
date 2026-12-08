// Search and slice-width rules for the Sequential window, checked over possible worlds.
// v2 (8 December 2026, after Codex's review of plan v41): Error cells in the prefix and the suffix beside a window,
// fromIndex +Infinity and -Infinity, and the ordinary directional search rule after selecting the eligible range.
// A window cell or an Error cell may hold the searched value X or anything else.
const GMAX = +(process.env.GMAX || 5), norm = (L, n) => n < 0 ? Math.max(L + n, 0) : Math.min(n, L)
const unknown = c => c === 'W' || c === 'E'                      // content unknown: may be X
function worlds(T) {
  const p = T.indexOf('G'), out = []
  const expand = (cells, k, acc) => { if (k === cells.length) { out.push(acc); return } const c = cells[k]
    if (unknown(c) || c === 'U') { expand(cells, k + 1, [...acc, 'X']); expand(cells, k + 1, [...acc, '?' + k]) } else expand(cells, k + 1, [...acc, c]) }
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
// the first X or obstruction met when scanning these cells in order: an index, 'E', or -1
const scan = (T, idxs) => { for (const i of idxs) { if (unknown(T[i]) || T[i] === 'G') return 'E'; if (T[i] === 'X') return i } return -1 }
const range = n => [...Array(Math.max(0, n)).keys()]
function rule(op, T, s, e) {
  const p = T.indexOf('G'), known = p < 0, L = T.length, q = known ? 0 : L - 1 - p
  if (op === 'sliceLen') {
    if (known) return Math.max(0, (e === undefined ? L : norm(L, e)) - norm(L, s ?? 0))
    const sameEnd = n => n === undefined ? 'b' : n >= 0 ? 'f' : 'b'
    const S = s ?? 0
    if (sameEnd(S) === 'f' && sameEnd(e) === 'f' && e <= S) return 0
    if (sameEnd(S) === 'b' && sameEnd(e) === 'b' && S >= 0 === false && (e === undefined ? 0 : -e) >= -S) return 0
    if (sameEnd(S) === 'f' && sameEnd(e) === 'f' && e <= p + q) return e - S
    if (sameEnd(S) === 'b' && sameEnd(e) === 'b' && -S <= p + q) return -S - (e === undefined ? 0 : -e)
    return 'E'
  }
  // Empty ranges in every outcome: a front start at or past the native limit, or, for lastIndexOf, a start
  // more than the native limit before the end. A start that far before the end acts as 0 for forward searches.
  if (s === Infinity && op !== 'lastIndexOf') return op === 'includes' ? false : -1
  if (s === -Infinity && op === 'lastIndexOf') return -1
  if (s === -Infinity) s = 0
  if (s === Infinity) s = undefined                               // lastIndexOf(x, +Infinity) scans from the end
  if (known) {
    if (op === 'lastIndexOf') { const st = s === undefined ? L - 1 : (s < 0 ? L + s : Math.min(s, L - 1)); return scan(T, range(st + 1).reverse()) }
    const f0 = s === undefined ? 0 : norm(L, s), r = scan(T, range(L).slice(f0))
    if (op === 'indexOf') return r
    if (r === 'E') return T.slice(f0).includes('X') ? true : 'E'   // a hit anywhere in range wins; a miss owes every obstruction
    return r >= 0
  }
  const F = T.slice(0, p), B = T.slice(p + 1)
  if (op === 'includes') {
    // cells inside the range for every width
    let inF = [], inB = B
    if (s === undefined || (s >= 0 && s <= p)) inF = F.slice(s ?? 0)
    if (s !== undefined && s >= 0) inB = B.filter((_, j) => p + j >= s)
    else if (s !== undefined && s < 0) inB = B.slice(Math.max(0, q + s))
    if (inF.includes('X') || inB.includes('X')) return true
    if (s !== undefined && s < 0 && -s <= q) return inB.some(unknown) ? 'E' : false   // the range lies inside the suffix
    return 'E'
  }
  if (op === 'indexOf') {
    if (s === undefined || (s >= 0 && s < p)) { const r = scan(F, range(p).slice(s ?? 0)); return r === -1 ? 'E' : r }   // the scan reaches the window
    if (s < 0 && -s <= q) return B.slice(q + s).some(c => c === 'X' || unknown(c)) ? 'E' : -1
    return 'E'
  }
  if (op === 'lastIndexOf') {
    if (s !== undefined && s >= 0 && s < p) return scan(F, range(s + 1).reverse())
    return 'E'
  }
}
let n = 0, bad = 0, lost = 0
const states = []
let t = 0
for (const f of [0, 1, 2, 3]) for (const b of [0, 1, 2, 3]) for (const xs of [[], ['F'], ['B'], ['F', 'B']]) for (const es of [[], ['F'], ['B'], ['F', 'B']]) {
  // an X at the end of the prefix or the start of the suffix; an Error cell at the start of the prefix or the end of the suffix
  const cell = (side, i, n) => side === 'F'
    ? (xs.includes('F') && i === n - 1 ? 'X' : es.includes('F') && i === 0 ? 'E' : 'a' + (t++))
    : (xs.includes('B') && i === 0 ? 'X' : es.includes('B') && i === n - 1 ? 'E' : 'z' + (t++))
  if (xs.includes('F') && !f || xs.includes('B') && !b || es.includes('F') && !f || es.includes('B') && !b) continue
  if (xs.includes('F') && es.includes('F') && f < 2 || xs.includes('B') && es.includes('B') && b < 2) continue
  const Fc = Array.from({ length: f }, (_, i) => cell('F', i, f)), Bc = Array.from({ length: b }, (_, i) => cell('B', i, b))
  states.push([...Fc, 'G', ...Bc]); states.push([...Fc, 'W', ...Bc]); if (!b) states.push(Fc)
}
const args = [undefined, -Infinity, -6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6, Infinity]
const lostSamples = []
for (const T of states) for (const op of ['includes', 'indexOf', 'lastIndexOf', 'sliceLen']) for (const s of args) for (const e of op === 'sliceLen' ? args.filter(Number.isFinite) : [undefined]) {
  if (op === 'sliceLen' && !(s === undefined || Number.isFinite(s))) continue
  n++
  const r = rule(op, T, s, e), outs = new Set(worlds(T).map(w => op === 'sliceLen' ? C.sliceLen(w, s, e) : C[op](w, s)))
  if (r !== 'E' && (outs.size !== 1 || ![...outs].includes(r))) { bad++; if (bad < 15) console.log('UNSOUND', op, s, e, '[' + T + ']', 'rule', r, 'worlds', [...outs]) }
  if (r === 'E' && outs.size === 1) { lost++; if (lostSamples.length < +(process.env.SHOW || 8)) lostSamples.push(`lost ${op} ${s} ${e} [${T}] ${[...outs]}`) }
}
for (const x of lostSamples) console.log(x)
console.log(`checked ${n}, unsound ${bad}, lost ${lost}`)
