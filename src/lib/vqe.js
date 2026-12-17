// The variational quantum eigensolver: the hydrogen molecule, energies, measurement with shots,
// the parameter-shift gradient, a simple optimiser, a general trial circuit and the exact answer.
// Pure functions over the State simulator; the VQE page only displays what these return.
//
// The hydrogen model: H2 in the STO-3G basis at a bond length of 0.735 Å, Jordan–Wigner mapping, one qubit per
// spin-orbital: q0 = σg↑, q1 = σg↓, q2 = σu↑, q3 = σu↓ (1 = occupied; qubit 0 is the left letter, as in State).
// The coefficients are computed from scratch by scripts/h2_hamiltonian.py (integrals, then the mapping).
import { State, seededRandom } from './quantum.js';
import { hamMatrix, parseHamiltonian } from './trotter.js';

const HOP = 'With the other three XY terms: moves both electrons between σg and σu at once (the correlation Hartree–Fock misses), or swaps the spins of one electron in each (exchange).';
export const H2_TERMS = [
  { pauli: 'IIII', coef: -0.81054799, meaning: 'A constant: the part of the energy that does not depend on the qubits.' },
  { pauli: 'ZIII', coef: 0.17218394, meaning: 'Mostly the bonding orbital’s energy: filling σg with the spin-up electron lowers the energy.' },
  { pauli: 'IZII', coef: 0.17218394, meaning: 'Filling σg with the spin-down electron lowers it by the same amount.' },
  { pauli: 'IIZI', coef: -0.22575348, meaning: 'Mostly the antibonding orbital’s energy: putting the spin-up electron in σu raises the energy.' },
  { pauli: 'IIIZ', coef: -0.22575348, meaning: 'Putting the spin-down electron in σu raises it by the same amount.' },
  { pauli: 'ZZII', coef: 0.16892754, meaning: 'Mostly the repulsion between the two electrons when both sit in σg.' },
  { pauli: 'ZIZI', coef: 0.12091263, meaning: 'Mostly the repulsion between two spin-up electrons in σg and σu (Coulomb minus exchange).' },
  { pauli: 'ZIIZ', coef: 0.16614543, meaning: 'Mostly the repulsion between a spin-up electron in σg and a spin-down one in σu.' },
  { pauli: 'IZZI', coef: 0.16614543, meaning: 'Mostly the repulsion between a spin-down electron in σg and a spin-up one in σu.' },
  { pauli: 'IZIZ', coef: 0.12091263, meaning: 'Mostly the repulsion between two spin-down electrons in σg and σu (Coulomb minus exchange).' },
  { pauli: 'IIZZ', coef: 0.17464342, meaning: 'Mostly the repulsion between the two electrons when both sit in σu.' },
  { pauli: 'XXYY', coef: -0.0452328, meaning: HOP },
  { pauli: 'XYYX', coef: 0.0452328, meaning: HOP },
  { pauli: 'YXXY', coef: 0.0452328, meaning: HOP },
  { pauli: 'YYXX', coef: -0.0452328, meaning: HOP },
];

export const H2_QUBITS = 4;
export const H2_EXACT = -1.857275; // lowest eigenvalue of H2_TERMS (electronic energy, Ha)
export const H2_NUCLEAR = 0.719969; // proton–proton repulsion at 0.735 Å (Ha)
export const H2_BOND = 0.735; // Å
export const CHEMICAL_ACCURACY = 0.0016; // Ha, about 1 kcal/mol
export const H2_START = [2 * Math.PI / 3, Math.PI / 3]; // the optimiser's default start: 120°, 60°

// Hartree–Fock: both electrons in the bonding orbital σg, one spin up and one spin down: |1100⟩.
export function h2HartreeFock() {
  return new State(4).x(0).x(1);
}

// The two-dial trial circuit. From Hartree–Fock, RY(θ1) on q2 and three CNOTs move both electrons from σg to σu
// together: cos(θ1/2)|1100⟩ + sin(θ1/2)|0011⟩ (the double excitation). RY(θ2) on q0 then adds or removes the
// spin-up σg electron: a wrong electron count. Near Hartree–Fock that only raises the energy (θ2 = π gives H2⁺);
// near |0011⟩ it adds a third electron (H2⁻, |1011⟩), which can lower it slightly.
export function h2Ansatz(t1, t2) {
  return h2HartreeFock().ry(2, t1).cx(2, 3).cx(2, 0).cx(2, 1).ry(0, t2);
}

// The same circuit as ProtocolCircuit columns: step 1 = Hartree–Fock, 2 = the ansatz, 3 = measurement.
export function h2Columns(t1Label, t2Label) {
  return [
    { step: 1, gates: [{ kind: 'X', wire: 0 }, { kind: 'X', wire: 1 }] },
    { step: 2, gates: [{ kind: 'RY', wire: 2, label: t1Label }] },
    { step: 2, gates: [{ kind: 'cx', control: 2, wire: 3 }] },
    { step: 2, gates: [{ kind: 'cx', control: 2, wire: 0 }] },
    { step: 2, gates: [{ kind: 'cx', control: 2, wire: 1 }] },
    { step: 2, gates: [{ kind: 'RY', wire: 0, label: t2Label }] },
    { step: 3, gates: [0, 1, 2, 3].map((q) => ({ kind: 'measure', wire: q })) },
  ];
}

// Read a typed Hamiltonian for the VQE page: at most 4 qubits (it all runs in the browser), and an
// identity-only input explained as a constant energy shift.
export const VQE_MAX_QUBITS = 4;
export function parseForVqe(text) {
  const p = parseHamiltonian(text);
  const cap = (n) => ({ ok: false, n: 0, terms: [], errors: [`This page takes up to ${VQE_MAX_QUBITS} qubits (it runs in your browser). Yours needs ${n}.`] });
  if (p.ok) return p.n > VQE_MAX_QUBITS ? cap(p.n) : p;
  const big = p.errors.map((e) => e.match(/That needs (\d+) qubits/)).find(Boolean);
  if (big) return cap(+big[1]);
  return { ...p, errors: p.errors.map((e) => (e.startsWith('Every term is the identity') ? 'Every term is the identity: that only shifts every energy by the same constant, so there is nothing to optimise. Add at least one X, Y or Z.' : e)) };
}

// The exact expectation ⟨ψ|H|ψ⟩ of H = Σ coef · pauli. Identity strings count as their coefficient.
export function energy(state, terms) {
  let e = 0;
  for (const t of terms) e += t.coef * (/[XYZ]/.test(t.pauli) ? state.expectPauli(t.pauli) : 1);
  return e;
}

// The one-dial energy (θ2 = 0), kept for the simulator tests.
export const vqeEnergy = (theta) => energy(h2Ansatz(theta, 0), H2_TERMS);

// The lowest eigenvalue and eigenvector of H (complex Hermitian, at most 64 × 64).
// H = A + iB is embedded as the real symmetric [[A, −B], [B, A]] and diagonalised by cyclic Jacobi;
// an eigenvector [x; y] of the embedding gives the complex eigenvector x + iy.
export function groundState(terms, n) {
  const M = hamMatrix(terms.map(({ pauli, coef }) => ({ pauli, coef })), n);
  const N = M.N, D = 2 * N;
  const a = new Float64Array(D * D), v = new Float64Array(D * D);
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const re = M.re[i * N + j], im = M.im[i * N + j];
    a[i * D + j] = re; a[(i + N) * D + j + N] = re;
    a[i * D + j + N] = -im; a[(i + N) * D + j] = im;
  }
  for (let i = 0; i < D; i++) v[i * D + i] = 1;
  for (let sweep = 0; sweep < 100; sweep++) {
    let off = 0;
    for (let p = 0; p < D; p++) for (let q = p + 1; q < D; q++) off += a[p * D + q] ** 2;
    if (off < 1e-24) break;
    for (let p = 0; p < D; p++) for (let q = p + 1; q < D; q++) {
      const apq = a[p * D + q];
      if (Math.abs(apq) < 1e-300) continue;
      const theta = (a[q * D + q] - a[p * D + p]) / (2 * apq);
      const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
      const c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < D; k++) { // rotate columns p and q
        const akp = a[k * D + p], akq = a[k * D + q];
        a[k * D + p] = c * akp - s * akq; a[k * D + q] = s * akp + c * akq;
      }
      for (let k = 0; k < D; k++) { // rotate rows p and q
        const apk = a[p * D + k], aqk = a[q * D + k];
        a[p * D + k] = c * apk - s * aqk; a[q * D + k] = s * apk + c * aqk;
      }
      for (let k = 0; k < D; k++) {
        const vkp = v[k * D + p], vkq = v[k * D + q];
        v[k * D + p] = c * vkp - s * vkq; v[k * D + q] = s * vkp + c * vkq;
      }
    }
  }
  let m = 0;
  for (let i = 1; i < D; i++) if (a[i * D + i] < a[m * D + m]) m = i;
  const e0 = a[m * D + m], tol = 1e-8 * Math.max(1, Math.abs(e0));
  // every eigenvector at the lowest energy, made complex and orthonormal (the embedding lists each one twice)
  const vectors = [];
  for (let c = 0; c < D; c++) {
    if (a[c * D + c] > e0 + tol) continue;
    const re = new Float64Array(N), im = new Float64Array(N);
    for (let i = 0; i < N; i++) { re[i] = v[i * D + c]; im[i] = v[(i + N) * D + c]; }
    for (const u of vectors) { // remove the part along u: x -= <u|x> u
      let pr = 0, pi = 0;
      for (let i = 0; i < N; i++) { pr += u.re[i] * re[i] + u.im[i] * im[i]; pi += u.re[i] * im[i] - u.im[i] * re[i]; }
      for (let i = 0; i < N; i++) { re[i] -= pr * u.re[i] - pi * u.im[i]; im[i] -= pr * u.im[i] + pi * u.re[i]; }
    }
    let norm = 0;
    for (let i = 0; i < N; i++) norm += re[i] ** 2 + im[i] ** 2;
    if (norm < 1e-12) continue;
    norm = Math.sqrt(norm);
    for (let i = 0; i < N; i++) { re[i] /= norm; im[i] /= norm; }
    vectors.push({ re, im });
  }
  return { energy: e0, vector: vectors[0], vectors, degeneracy: vectors.length };
}

// How much of a state lies in the ground space: Σ |⟨g|ψ⟩|² over every ground vector (1 = a true ground state,
// also when the ground state is degenerate).
export function groundOverlap(gs, state) {
  let total = 0;
  for (const g of gs.vectors) {
    let re = 0, im = 0;
    for (let i = 0; i < state.size; i++) { re += g.re[i] * state.re[i] + g.im[i] * state.im[i]; im += g.re[i] * state.im[i] - g.im[i] * state.re[i]; }
    total += re * re + im * im;
  }
  return total;
}

// ---------- measuring the energy with shots ----------

// Group the terms so that each group can be measured with one setting: terms that agree, qubit by qubit,
// on the letter they need (or have I there). Greedy, in input order. Identity-only terms need no measurement.
// basis: the letter to measure each qubit in (Z where every term in the group has I).
export function measurementGroups(terms) {
  const groups = [];
  terms.forEach((t, k) => {
    if (!/[XYZ]/.test(t.pauli)) return;
    const g = groups.find((gr) => [...t.pauli].every((c, q) => c === 'I' || gr.need[q] === 'I' || gr.need[q] === c));
    if (g) { g.indices.push(k); g.need = g.need.map((c, q) => (c === 'I' ? t.pauli[q] : c)); }
    else groups.push({ need: [...t.pauli], indices: [k] });
  });
  return groups.map((g) => ({ basis: g.need.map((c) => (c === 'I' ? 'Z' : c)).join(''), indices: g.indices }));
}

// Estimate ⟨H⟩ the way a quantum computer must: per group, turn each qubit into its measurement basis,
// take `shots` measurements, and average the ±1 products. stderr is one standard error.
export function estimateEnergy(state, terms, shots, rand = Math.random) {
  const out = terms.map((t) => ({ pauli: t.pauli, coef: t.coef, value: 1, stderr: 0 }));
  let energyVar = 0;
  for (const g of measurementGroups(terms)) {
    const s = state.clone();
    [...g.basis].forEach((c, q) => { if (c === 'X') s.h(q); else if (c === 'Y') s.sdg(q).h(q); });
    const counts = s.sample(shots, rand);
    for (const k of g.indices) {
      const qs = [...terms[k].pauli].map((c, q) => (c === 'I' ? -1 : q)).filter((q) => q >= 0);
      let sum = 0;
      counts.forEach((c, idx) => {
        if (!c) return;
        let sign = 1;
        for (const q of qs) if (idx & s.bit(q)) sign = -sign;
        sum += sign * c;
      });
      const v = sum / shots;
      out[k].value = v;
      out[k].stderr = Math.sqrt(Math.max(0, 1 - v * v) / shots);
    }
    // the group's terms come from the same shots, so they are correlated: take the spread of each shot's
    // whole contribution Σ coef · sign, not the terms' errors added as if independent
    const signs = g.indices.map((k) => [...terms[k].pauli].map((c, q) => (c === 'I' ? 0 : s.bit(q))).reduce((m, b) => m | b, 0));
    let mean = 0, sq = 0;
    counts.forEach((c, idx) => {
      if (!c) return;
      let val = 0;
      g.indices.forEach((k, j) => { let par = idx & signs[j], sign = 1; while (par) { sign = -sign; par &= par - 1; } val += terms[k].coef * sign; });
      mean += c * val; sq += c * val * val;
    });
    mean /= shots;
    const variance = shots > 1 ? Math.max(0, (sq - shots * mean * mean) / (shots - 1)) : 0;
    energyVar += variance / shots;
  }
  return {
    energy: out.reduce((e, t) => e + t.coef * t.value, 0),
    stderr: Math.sqrt(energyVar),
    terms: out,
  };
}

// ---------- the optimiser ----------

// The parameter-shift rule: exact for rotation gates RY, RZ (generator eigenvalues ±1/2).
export function paramShiftGradient(f, theta) {
  return theta.map((_, i) => {
    const a = theta.slice(), b = theta.slice();
    a[i] += Math.PI / 2; b[i] -= Math.PI / 2;
    return (f(a) - f(b)) / 2;
  });
}

// A step size that suits the Hamiltonian's scale: 0.4 for H₂-sized problems, smaller as Σ|cᵢ| grows
// (a fixed step overshoots and diverges on larger coefficients).
export function learningRate(terms) {
  const scale = terms.reduce((s, t) => s + (/[XYZ]/.test(t.pauli) ? Math.abs(t.coef) : 0), 0);
  return 0.4 / Math.max(1, scale);
}

// An angle brought into (−π, π].
export function wrapAngle(x) {
  let y = ((((x + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
  if (y <= -Math.PI + 1e-12) y += 2 * Math.PI;
  return y;
}

// The four-term shift rule for an excitation gate exp(θ(T − T†)): it turns a pair of states by θ and leaves the
// rest alone, so the energy has frequencies 1 and 2 in θ and two evaluations are not enough. With
// D(s) = E(θ + s) − E(θ − s):  E′(θ) = D(π/4) + (1 − √2)/2 · D(π/2), exactly.
function excitationDerivative(f, theta, i) {
  const D = (s) => { const a = theta.slice(), b = theta.slice(); a[i] += s; b[i] -= s; return f(a) - f(b); };
  return D(Math.PI / 4) + ((1 - Math.SQRT2) / 2) * D(Math.PI / 2);
}

// The exact gradient for a circuit whose dials are rotations ('rot', two-term rule) or excitations ('exc').
export function shiftGradient(f, theta, kinds) {
  if (!kinds || kinds.every((k) => k !== 'exc')) return paramShiftGradient(f, theta);
  const two = paramShiftGradient(f, theta);
  return theta.map((_, i) => (kinds[i] === 'exc' ? excitationDerivative(f, theta, i) : two[i]));
}

export function descentStep(f, theta, rate = 0.4, kinds) {
  const g = shiftGradient(f, theta, kinds);
  return theta.map((t, i) => t - rate * g[i]);
}

export function gradientDescent({ f, theta0, rate = 0.4, steps }) {
  const path = [{ theta: theta0.slice(), energy: f(theta0) }];
  let th = theta0.slice();
  for (let k = 0; k < steps; k++) { th = descentStep(f, th, rate); path.push({ theta: th, energy: f(th) }); }
  return path;
}

// ---------- a general trial circuit for any Hamiltonian ----------

const deg = (r) => `${Math.round((r * 180) / Math.PI)}°`;

// The entangling links of one layer, as [control, target] pairs, in Qiskit's orders:
//   linear q0→q1→…, reverse_linear the same pairs backwards, circular linear plus a link from the last qubit to the
//   first (placed first), full every pair, pairwise the even pairs (0,1), (2,3), … then the odd ones (1,2), ….
export const ENTANGLEMENTS = ['linear', 'reverse_linear', 'circular', 'full', 'pairwise'];
export function entanglementLinks(n, pattern = 'linear') {
  const chain = Array.from({ length: Math.max(0, n - 1) }, (_, q) => [q, q + 1]);
  switch (pattern) {
    case 'reverse_linear': return chain.slice().reverse();
    case 'circular': return n > 2 ? [[n - 1, 0], ...chain] : chain;
    case 'full': { const out = []; for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) out.push([a, b]); return out; }
    case 'pairwise': return [...chain.filter(([a]) => a % 2 === 0), ...chain.filter(([a]) => a % 2 === 1)];
    default: return chain;
  }
}

// A two-local (hardware-efficient) trial circuit. `layers` times: a rotation on every qubit (RY, or RY then RZ)
// and the CNOT links of the entanglement pattern; then a closing rotation layer; then X on each '1' of init.
// Starting from |0…0⟩, every CNOT does nothing while the dials are 0, so with every dial at 0 the circuit gives
// exactly the starting bit string (the X gates come last for that reason). It does not keep the electron count.
// count = (layers + 1) · n · (1 or 2) dials, all rotations. Columns carry step 1 (the X gates) and 2 (the rest).
export function twoLocal(n, { init = '0'.repeat(n), layers = 1, rotations = 'ry', entanglement = 'linear' } = {}) {
  const per = rotations === 'ryrz' ? 2 : 1;
  const count = (layers + 1) * n * per;
  const links = entanglementLinks(n, entanglement);
  const ones = [...init].map((c, q) => (c === '1' ? q : -1)).filter((q) => q >= 0 && q < n);
  function build(theta) {
    const s = new State(n);
    let k = 0;
    for (let l = 0; l <= layers; l++) {
      for (let q = 0; q < n; q++) { s.ry(q, theta[k++]); if (per === 2) s.rz(q, theta[k++]); }
      if (l < layers) for (const [c, t] of links) s.cx(c, t);
    }
    for (const q of ones) s.x(q);
    return s;
  }
  function columns(theta) {
    const cols = [];
    let k = 0;
    for (let l = 0; l <= layers; l++) {
      const ry = [], rz = [];
      for (let q = 0; q < n; q++) {
        ry.push({ kind: 'RY', wire: q, label: deg(theta[k++]) });
        if (per === 2) rz.push({ kind: 'RZ', wire: q, label: deg(theta[k++]) });
      }
      cols.push({ step: 2, gates: ry });
      if (per === 2) cols.push({ step: 2, gates: rz });
      if (l < layers) for (const [c, t] of links) cols.push({ step: 2, gates: [{ kind: 'cx', control: c, wire: t }] });
    }
    if (ones.length) cols.push({ step: 1, gates: ones.map((q) => ({ kind: 'X', wire: q })) });
    return cols;
  }
  return { count, kinds: new Array(count).fill('rot'), build, columns };
}

// Step 8's circuit: two-local with linear links (kept under its old name).
export function hardwareAnsatz(n, opts = {}) { return twoLocal(n, { ...opts, entanglement: 'linear' }); }

// ---------- UCCSD ----------

// The excitations from a Hartree–Fock bit string: electrons in the '1' spin-orbitals move into '0' ones.
// Qubits are spin-orbitals alternating ↑, ↓ (q0 ↑, q1 ↓, …), as in the H₂ model; only moves that keep each
// electron's spin. Singles first, then doubles (pairs that keep the total spin).
export function uccsdExcitations(n, init) {
  const occ = [], vir = [];
  for (let q = 0; q < n; q++) (init[q] === '1' ? occ : vir).push(q);
  const spin = (q) => q % 2;
  const out = [];
  for (const i of occ) for (const a of vir) if (spin(i) === spin(a)) out.push({ from: [i], to: [a] });
  for (let x = 0; x < occ.length; x++) for (let y = x + 1; y < occ.length; y++)
    for (let u = 0; u < vir.length; u++) for (let v = u + 1; v < vir.length; v++) {
      const [i, j, a, b] = [occ[x], occ[y], vir[u], vir[v]];
      const sIn = [spin(i), spin(j)].sort().join(), sOut = [spin(a), spin(b)].sort().join();
      if (sIn === sOut) out.push({ from: [i, j], to: [a, b] });
    }
  return out;
}

// Jordan–Wigner: apply annihilators (from) then creators (to) to basis state x (qubit 0 = leftmost bit).
// Returns [y, sign] or null when the operator gives zero.
function moveElectrons(x, n, from, to) {
  let y = x, sign = 1;
  const bit = (q) => 1 << (n - 1 - q);
  const parityBefore = (state, q) => { let c = 0; for (let k = 0; k < q; k++) if (state & bit(k)) c++; return c & 1 ? -1 : 1; };
  for (const q of from.slice().reverse()) { if (!(y & bit(q))) return null; sign *= parityBefore(y, q); y &= ~bit(q); }
  for (const q of to.slice().reverse()) { if (y & bit(q)) return null; sign *= parityBefore(y, q); y |= bit(q); }
  return [y, sign];
}

// exp(θ(T − T†)) for T = a†_to … a_from …: each state the excitation reaches is turned by θ with its partner.
function applyExcitation(s, ex, theta) {
  const c = Math.cos(theta), sn = Math.sin(theta);
  const { re, im } = s;
  for (let x = 0; x < s.size; x++) {
    const hit = moveElectrons(x, s.n, ex.from, ex.to);
    if (!hit) continue;
    const [y, sg] = hit; // T|x⟩ = sg|y⟩, T†|y⟩ = sg|x⟩
    const xr = re[x], xi = im[x], yr = re[y], yi = im[y];
    re[x] = c * xr - sg * sn * yr; im[x] = c * xi - sg * sn * yi;
    re[y] = c * yr + sg * sn * xr; im[y] = c * yi + sg * sn * xi;
  }
  return s;
}

// The unitary coupled-cluster ansatz with singles and doubles: Hartree–Fock, then one excitation gate per dial.
// It keeps the electron count and each spin. Columns: step 1 the X gates, step 2 one labelled box per excitation.
export function uccsd(n, init) {
  const excitations = uccsdExcitations(n, init);
  const count = excitations.length;
  const ones = [...init].map((c, q) => (c === '1' ? q : -1)).filter((q) => q >= 0);
  const hf = () => { const s = new State(n); for (const q of ones) s.x(q); return s; };
  function build(theta) {
    const s = hf();
    excitations.forEach((ex, k) => applyExcitation(s, ex, theta[k]));
    return s;
  }
  function columns(theta) {
    const cols = ones.length ? [{ step: 1, gates: ones.map((q) => ({ kind: 'X', wire: q })) }] : [];
    excitations.forEach((ex, k) => {
      const wires = [...ex.from, ...ex.to];
      const name = ex.from.length === 1 ? 'single' : 'double';
      cols.push({ step: 2, gates: [{ kind: 'block', wires, wire: Math.min(...wires), label: `${name} ${ex.from.join(',')}→${ex.to.join(',')} (${deg(theta[k])})` }] });
    });
    return cols;
  }
  return { count, kinds: new Array(count).fill('exc'), excitations, build, columns };
}

// ---------- the circuits step 3 offers for H₂ ----------

// 'two-dial' (the walkthrough's circuit), 'two-local' (opts: layers, rotations, entanglement) or 'uccsd'.
// Each: { count, kinds, build(theta), columns(theta), start }.
export function h2Circuit(choice, opts = {}) {
  if (choice === 'two-local') {
    const a = twoLocal(4, { init: '1100', layers: 1, rotations: 'ry', entanglement: 'linear', ...opts });
    return { ...a, start: seededStart(a.count) };
  }
  if (choice === 'uccsd') {
    const a = uccsd(4, '1100');
    return { ...a, start: new Array(a.count).fill(0) };
  }
  return {
    count: 2, kinds: ['rot', 'rot'], start: H2_START.slice(),
    build: (t) => h2Ansatz(t[0], t[1]),
    columns: (t) => h2Columns(deg(t[0]), deg(t[1])).filter((c) => c.step !== 3),
  };
}

// Small seeded starting dials (±0.1 rad): not all zero, so the optimiser does not sit on a flat point.
export function seededStart(count, seed = 7) {
  const r = seededRandom(seed);
  return Array.from({ length: count }, () => (r() * 2 - 1) * 0.1);
}

// ---------- the energy landscape ----------

// Heights of f2(a, b) on a size × size grid over range², row-major: z[i * size + j] = f2(a_i, b_j).
export function landscape(f2, { range = [-Math.PI, Math.PI], size = 61 } = {}) {
  const z = new Float64Array(size * size);
  const at = (i) => range[0] + ((range[1] - range[0]) * i) / (size - 1);
  let min = Infinity, max = -Infinity;
  for (let i = 0; i < size; i++) for (let j = 0; j < size; j++) {
    const v = f2(at(i), at(j));
    z[i * size + j] = v;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return { size, range, z, min, max };
}

// Two distinct dial indices in 0..count−1 for a landscape slice (count ≥ 2).
export function sliceDials(count, [i, j]) {
  const c = (x) => Math.max(0, Math.min(count - 1, x | 0));
  const a = c(i);
  let b = c(j);
  if (a === b) b = a + 1 < count ? a + 1 : a - 1;
  return [a, b];
}

