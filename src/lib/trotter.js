// Trotterization: Pauli-string Hamiltonians, exact evolution, first- and second-order Trotter steps,
// the R_XX / R_YY / R_ZZ constructions and a parser for user Hamiltonians. Pure maths, no DOM.
//
// Conventions match the rest of the site: qubit 0 is the leftmost character of a Pauli string and the
// leftmost digit of a ket. A Hamiltonian is a list of terms { coef, pauli } with pauli like "ZZI".
// Every Pauli string P squares to the identity, so e^{-i theta P} = cos(theta) I - i sin(theta) P.
import { State } from './quantum.js';

export const MAX_QUBITS = 6;

// ---------- vectors ----------
export const vec = (n, basis = 0) => { const s = new State(n, basis); return { n, re: s.re, im: s.im }; };
export const cloneVec = (v) => ({ n: v.n, re: Float64Array.from(v.re), im: Float64Array.from(v.im) });

// P|v> for a Pauli string (no allocation tricks: clarity first, sizes are at most 64)
export function applyPauli(v, pauli) {
  const n = v.n, N = 1 << n;
  let flip = 0, zy = 0, ny = 0;
  for (let q = 0; q < n; q++) {
    const b = 1 << (n - 1 - q), c = pauli[q];
    if (c === 'X') flip |= b;
    else if (c === 'Y') { flip |= b; zy |= b; ny++; }
    else if (c === 'Z') zy |= b;
  }
  // i^ny
  const ir = [1, 0, -1, 0][ny % 4], ii = [0, 1, 0, -1][ny % 4];
  const re = new Float64Array(N), im = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    const sgn = popcount(i & zy) % 2 ? -1 : 1;
    const j = i ^ flip;
    const pr = sgn * ir, pi = sgn * ii; // phase = sgn * i^ny  (Y|b> = i(-1)^b |1-b>,  Z|b> = (-1)^b |b>)
    re[j] += pr * v.re[i] - pi * v.im[i];
    im[j] += pr * v.im[i] + pi * v.re[i];
  }
  return { n, re, im };
}
function popcount(x) { let c = 0; while (x) { x &= x - 1; c++; } return c; }

// v <- e^{-i theta P} v
export function expPauli(v, pauli, theta) {
  if (!/[XYZ]/.test(pauli)) { // identity: a global phase e^{-i theta}
    const c = Math.cos(theta), s = Math.sin(theta);
    for (let i = 0; i < v.re.length; i++) { const r = v.re[i], m = v.im[i]; v.re[i] = c * r + s * m; v.im[i] = c * m - s * r; }
    return v;
  }
  const p = applyPauli(v, pauli);
  const c = Math.cos(theta), s = Math.sin(theta);
  for (let i = 0; i < v.re.length; i++) {
    // cos * v  - i sin * Pv
    v.re[i] = c * v.re[i] + s * p.im[i];
    v.im[i] = c * v.im[i] - s * p.re[i];
  }
  return v;
}

// ---------- Trotter steps ----------
// order 1:  prod_j e^{-i c_j P_j dt}
// order 2:  prod_j e^{-i c_j P_j dt/2}  then the same in reverse order (symmetric Strang splitting)
export function trotterStep(v, H, dt, order = 1) {
  if (order === 1) { for (const t of H) expPauli(v, t.pauli, t.coef * dt); return v; }
  for (const t of H) expPauli(v, t.pauli, (t.coef * dt) / 2);
  for (let k = H.length - 1; k >= 0; k--) expPauli(v, H[k].pauli, (H[k].coef * dt) / 2);
  return v;
}

export function trotterEvolve(v0, H, t, steps, order = 1) {
  const v = cloneVec(v0);
  const dt = t / steps;
  for (let k = 0; k < steps; k++) trotterStep(v, H, dt, order);
  return v;
}

// ---------- dense matrices (complex, row-major) ----------
export function hamMatrix(H, n) {
  const N = 1 << n, re = new Float64Array(N * N), im = new Float64Array(N * N);
  for (let col = 0; col < N; col++) {
    const e = vec(n, col);
    for (const t of H) {
      const p = applyPauli(e, t.pauli);
      for (let row = 0; row < N; row++) { re[row * N + col] += t.coef * p.re[row]; im[row * N + col] += t.coef * p.im[row]; }
    }
  }
  return { N, re, im };
}

function matmul(A, B) {
  const N = A.N, re = new Float64Array(N * N), im = new Float64Array(N * N);
  for (let i = 0; i < N; i++) for (let k = 0; k < N; k++) {
    const ar = A.re[i * N + k], ai = A.im[i * N + k];
    if (ar === 0 && ai === 0) continue;
    for (let j = 0; j < N; j++) {
      const br = B.re[k * N + j], bi = B.im[k * N + j];
      re[i * N + j] += ar * br - ai * bi;
      im[i * N + j] += ar * bi + ai * br;
    }
  }
  return { N, re, im };
}

// U = e^{-i H t} by scaling and squaring a Taylor series (H is small: at most 64 x 64)
export function expmH(H, n, t) {
  const M = hamMatrix(H, n), N = M.N;
  const norm = H.reduce((s, x) => s + Math.abs(x.coef), 0) * Math.abs(t);
  let k = 0; while (norm / 2 ** k > 0.25) k++;
  const scale = t / 2 ** k;
  // A = -i H scale
  const A = { N, re: M.im.map((x) => x * scale), im: M.re.map((x) => -x * scale) };
  let U = { N, re: new Float64Array(N * N), im: new Float64Array(N * N) };
  for (let i = 0; i < N; i++) U.re[i * N + i] = 1;
  let term = { N, re: Float64Array.from(U.re), im: new Float64Array(N * N) };
  for (let m = 1; m <= 18; m++) {
    term = matmul(term, A);
    for (let i = 0; i < N * N; i++) { term.re[i] /= m; term.im[i] /= m; U.re[i] += term.re[i]; U.im[i] += term.im[i]; }
  }
  for (let s = 0; s < k; s++) U = matmul(U, U);
  return U;
}

export function applyMatrix(U, v) {
  const N = U.N, re = new Float64Array(N), im = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    let r = 0, m = 0;
    for (let j = 0; j < N; j++) {
      const ur = U.re[i * N + j], ui = U.im[i * N + j];
      r += ur * v.re[j] - ui * v.im[j];
      m += ur * v.im[j] + ui * v.re[j];
    }
    re[i] = r; im[i] = m;
  }
  return { n: v.n, re, im };
}

// ---------- measures ----------
export function fidelity(a, b) {
  let r = 0, m = 0;
  for (let i = 0; i < a.re.length; i++) { r += a.re[i] * b.re[i] + a.im[i] * b.im[i]; m += a.re[i] * b.im[i] - a.im[i] * b.re[i]; }
  return r * r + m * m;
}

export function expectZ(v, q) {
  const n = v.n, b = 1 << (n - 1 - q);
  let s = 0;
  for (let i = 0; i < v.re.length; i++) { const p = v.re[i] ** 2 + v.im[i] ** 2; s += i & b ? -p : p; }
  return s;
}
export const magnetization = (v) => Array.from({ length: v.n }, (_, q) => expectZ(v, q)).reduce((a, b) => a + b, 0) / v.n;

export function blochOf(v, q) {
  const s = new State(v.n); s.re.set(v.re); s.im.set(v.im);
  return s.bloch(q);
}

// Operator error || U_exact - U_trotter || (largest column norm, a cheap stand-in for the spectral norm)
export function trotterError(H, n, t, steps, order, Uexact = expmH(H, n, t)) {
  const N = 1 << n;
  let worst = 0;
  for (let col = 0; col < N; col++) {
    const v = trotterEvolve(vec(n, col), H, t, steps, order);
    let s = 0;
    for (let row = 0; row < N; row++) s += (Uexact.re[row * N + col] - v.re[row]) ** 2 + (Uexact.im[row * N + col] - v.im[row]) ** 2;
    worst = Math.max(worst, Math.sqrt(s));
  }
  return worst;
}

// Exact and Trotter trajectories sampled at the Trotter step times
export function trajectories(H, n, v0, t, steps, order) {
  const dt = t / steps;
  const Ustep = expmH(H, n, dt);
  let ex = cloneVec(v0), tr = cloneVec(v0);
  const out = [{ time: 0, exact: cloneVec(ex), trotter: cloneVec(tr) }];
  for (let k = 1; k <= steps; k++) {
    ex = applyMatrix(Ustep, ex);
    trotterStep(tr, H, dt, order);
    out.push({ time: k * dt, exact: cloneVec(ex), trotter: cloneVec(tr) });
  }
  return out;
}

// A smooth exact curve (more samples than steps) for drawing lines
export function exactCurve(H, n, v0, t, samples = 120) {
  const U = expmH(H, n, t / samples);
  let v = cloneVec(v0);
  const out = [{ time: 0, v: cloneVec(v) }];
  for (let k = 1; k <= samples; k++) { v = applyMatrix(U, v); out.push({ time: (k * t) / samples, v: cloneVec(v) }); }
  return out;
}

// ---------- the 1D transverse-field Ising model ----------
// H = -J sum_i Z_i Z_{i+1} - h sum_i X_i   (open chain, or periodic when asked and n >= 3)
export function tfim(n, J, h, periodic = false) {
  const H = [];
  const s = (q, a, r = null, b = null) => Array.from({ length: n }, (_, k) => (k === q ? a : k === r ? b : 'I')).join('');
  // even bonds first, then odd ones: each group commutes inside itself, so a step is two layers of R_ZZ (brickwork)
  for (const parity of [0, 1]) for (let i = parity; i < n - 1; i += 2) H.push({ coef: -J, pauli: s(i, 'Z', i + 1, 'Z') });
  if (periodic && n >= 3) H.push({ coef: -J, pauli: s(0, 'Z', n - 1, 'Z') });
  for (let i = 0; i < n; i++) H.push({ coef: -h, pauli: s(i, 'X') });
  return H.filter((t) => t.coef !== 0);
}

// ---------- circuits for e^{-i theta P} ----------
// Gates: { g: 'H'|'RX'|'RZ', q, angle? } and { g: 'CX', c, t }. RX(a) = e^{-i a X/2}, RZ(a) = e^{-i a Z/2}.
// Recipe: rotate every non-identity qubit into the Z basis (X: H, Y: RX(pi/2)), gather the parity onto the
// last of them with a CNOT ladder, RZ(2 theta) there, then undo the ladder and the basis changes.
export function pauliExpCircuit(pauli, theta) {
  const qs = [];
  for (let q = 0; q < pauli.length; q++) if (pauli[q] !== 'I') qs.push(q);
  if (!qs.length) return [];
  const pre = [], post = [];
  for (const q of qs) {
    if (pauli[q] === 'X') { pre.push({ g: 'H', q }); post.unshift({ g: 'H', q }); }
    if (pauli[q] === 'Y') { pre.push({ g: 'RX', q, angle: Math.PI / 2 }); post.unshift({ g: 'RX', q, angle: -Math.PI / 2 }); }
  }
  const ladder = [];
  for (let k = 0; k < qs.length - 1; k++) ladder.push({ g: 'CX', c: qs[k], t: qs[k + 1] });
  const last = qs[qs.length - 1];
  return [...pre, ...ladder, { g: 'RZ', q: last, angle: 2 * theta }, ...[...ladder].reverse(), ...post];
}

export function runCircuit(gates, v) {
  const s = new State(v.n); s.re.set(v.re); s.im.set(v.im);
  for (const x of gates) {
    if (x.g === 'H') s.h(x.q);
    else if (x.g === 'RX') s.rx(x.q, x.angle);
    else if (x.g === 'RZ') s.rz(x.q, x.angle);
    else if (x.g === 'CX') s.cx(x.c, x.t);
  }
  return { n: v.n, re: s.re, im: s.im };
}

// The matrix of a two-qubit gate list (4 x 4), column by column
export function circuitMatrix(gates, n = 2) {
  const N = 1 << n, re = new Float64Array(N * N), im = new Float64Array(N * N);
  for (let col = 0; col < N; col++) {
    const v = runCircuit(gates, vec(n, col));
    for (let row = 0; row < N; row++) { re[row * N + col] = v.re[row]; im[row * N + col] = v.im[row]; }
  }
  return { N, re, im };
}

// ---------- parsing a user Hamiltonian ----------
// Accepts terms separated by new lines or by + / -, each "coefficient [*] Pauli":
//   dense strings:   0.5 ZZI   or   -1.2*IXX   or   XYZ (coefficient 1)
//   indexed form:    0.8 Z0 Z1   or   -0.3 * X2
// All dense strings must have the same length; indexed terms take the largest index + 1 (or the dense length).
export function parseHamiltonian(text) {
  const errors = [];
  const src = (text || '').replace(/\r/g, '').replace(/#.*$/gm, '');
  // split into signed chunks: new lines always split; + and - split when they are not part of a number's exponent
  const chunks = [];
  for (const line of src.split('\n')) {
    let cur = '';
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if ((ch === '+' || ch === '-') && cur.trim() && !/[eE]$/.test(cur.trim())) { chunks.push(cur); cur = ch; }
      else cur += ch;
    }
    if (cur.trim()) chunks.push(cur);
  }
  const raw = [];
  for (const chunk0 of chunks) {
    const chunk = chunk0.trim();
    if (!chunk || chunk === '+' || chunk === '-') continue;
    const m = chunk.match(/^([+-])?\s*([0-9]*\.?[0-9]+(?:[eE][+-]?\d+)?)?\s*\*?\s*(.*)$/);
    if (!m) { errors.push(`Could not read "${chunk}".`); continue; }
    const sign = m[1] === '-' ? -1 : 1;
    const coef = sign * (m[2] !== undefined ? parseFloat(m[2]) : 1);
    const body = m[3].replace(/\s+/g, ' ').trim().toUpperCase();
    if (!body) { errors.push(`"${chunk}" has a number but no Pauli string.`); continue; }
    if (/^[IXYZ]+$/.test(body)) raw.push({ coef, dense: body, src: chunk });
    else if (/^([XYZ]\d+)( ?\*? ?[XYZ]\d+)*$/.test(body)) {
      const ops = [...body.matchAll(/([XYZ])(\d+)/g)].map((x) => [x[1], +x[2]]);
      const seen = new Set();
      let bad = false;
      for (const [, q] of ops) { if (seen.has(q)) bad = true; seen.add(q); }
      if (bad) { errors.push(`"${chunk}" acts twice on the same qubit; write it as one letter per qubit.`); continue; }
      raw.push({ coef, ops, src: chunk });
    } else errors.push(`"${chunk}" is not a Pauli string. Use the letters I, X, Y, Z (like ZZI) or indexed letters (like Z0 Z1).`);
  }
  const denseLens = [...new Set(raw.filter((r) => r.dense).map((r) => r.dense.length))];
  if (denseLens.length > 1) errors.push(`Pauli strings have different lengths (${denseLens.join(', ')}). Every string needs one letter per qubit.`);
  const maxIdx = Math.max(-1, ...raw.filter((r) => r.ops).flatMap((r) => r.ops.map((o) => o[1])));
  const n = Math.max(denseLens[0] || 0, maxIdx + 1);
  if (raw.length && n > MAX_QUBITS) errors.push(`That needs ${n} qubits; the limit here is ${MAX_QUBITS}.`);
  if (!raw.length && !errors.length) errors.push('Write at least one term, like 1.0 ZZ.');
  if (errors.length) return { ok: false, errors, n: 0, terms: [] };
  // build dense strings, combine repeats
  const map = new Map();
  for (const r of raw) {
    let p = r.dense;
    if (!p) { const a = Array(n).fill('I'); for (const [c, q] of r.ops) a[q] = c; p = a.join(''); }
    if (p.length < n) { errors.push(`"${r.src}" has ${p.length} letters but the Hamiltonian has ${n} qubits.`); continue; }
    map.set(p, (map.get(p) || 0) + r.coef);
  }
  if (errors.length) return { ok: false, errors, n: 0, terms: [] };
  const all = [...map.entries()].map(([pauli, coef]) => ({ pauli, coef })).filter((t) => Math.abs(t.coef) > 1e-12);
  const identity = all.filter((t) => !/[XYZ]/.test(t.pauli));
  const terms = all.filter((t) => /[XYZ]/.test(t.pauli));
  if (!terms.length) return { ok: false, errors: ['Every term is the identity, which only adds a global phase. Add at least one X, Y or Z.'], n: 0, terms: [] };
  return { ok: true, errors: [], n, terms, identityShift: identity.reduce((s, t) => s + t.coef, 0) };
}

// Do two Pauli strings commute? (they anticommute when they differ, both non-identity, on an odd number of qubits)
export function commute(a, b) {
  let k = 0;
  for (let q = 0; q < a.length; q++) if (a[q] !== 'I' && b[q] !== 'I' && a[q] !== b[q]) k++;
  return k % 2 === 0;
}

export const fmtCoef = (c) => (Math.abs(c - Math.round(c)) < 1e-9 ? String(Math.round(c)) : String(+c.toFixed(3)));

export function hamiltonianText(H) {
  return H.map((t, i) => {
    const a = Math.abs(t.coef), sign = t.coef < 0 ? '−' : '+';
    const mag = a === 1 ? '' : `${fmtCoef(a)} `;
    return `${i === 0 ? (t.coef < 0 ? '−' : '') : ` ${sign} `}${mag}${t.pauli}`;
  }).join('');
}
