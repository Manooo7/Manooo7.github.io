// The variational quantum eigensolver: the hydrogen molecule, energies, measurement with shots,
// the parameter-shift gradient, a simple optimiser, a general trial circuit and the exact answer.
// Pure functions over the State simulator; the VQE page only displays what these return.
//
// The hydrogen model: H2 in the STO-3G basis at a bond length of 0.735 Å, parity mapping with the
// two-qubit symmetry reduction (the standard textbook coefficients, in hartree). Qubit order follows
// State: qubit 0 is the left letter. q0 = "the α electron is in the bonding orbital",
// q1 = "the β electron is in the antibonding orbital", so |10⟩ is Hartree–Fock.
import { State, seededRandom } from './quantum.js';
import { hamMatrix } from './trotter.js';

export const H2_TERMS = [
  { pauli: 'II', coef: -1.0523732, meaning: 'A constant: the part of the energy that does not depend on the qubits.' },
  { pauli: 'ZI', coef: 0.39793742, meaning: 'Lowers the energy when the α electron sits in the bonding orbital (q0 = 1).' },
  { pauli: 'IZ', coef: -0.39793742, meaning: 'Lowers the energy when the β electron stays out of the antibonding orbital (q1 = 0).' },
  { pauli: 'ZZ', coef: -0.0112801, meaning: 'A small correction that depends on both qubits together.' },
  { pauli: 'XX', coef: 0.18093119, meaning: 'Moves both electrons between bonding and antibonding together: the correlation Hartree–Fock misses.' },
];

export const H2_EXACT = -1.857275; // lowest eigenvalue of H2_TERMS (electronic energy, Ha)
export const H2_NUCLEAR = 0.719968; // proton–proton repulsion at 0.735 Å (Ha)
export const H2_BOND = 0.735; // Å
export const CHEMICAL_ACCURACY = 0.0016; // Ha, about 1 kcal/mol
export const H2_START = [2 * Math.PI / 3, Math.PI / 3]; // the optimiser's default start: 120°, 60°

// Hartree–Fock: both electrons in the bonding orbital, |10⟩.
export function h2HartreeFock() {
  return new State(2).x(0);
}

// The two-dial trial circuit: Hartree–Fock, then RY(θ1) on q1 and CNOT(q1 → q0) mix in the double
// excitation |01⟩; RY(θ2) on q0 mixes in the single excitations |00⟩ and |11⟩ (wrong symmetry: the energy rises).
export function h2Ansatz(t1, t2) {
  return h2HartreeFock().ry(1, t1).cx(1, 0).ry(0, t2);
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

export function descentStep(f, theta, rate = 0.4) {
  const g = paramShiftGradient(f, theta);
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

// `layers` times: a rotation on every qubit (RY, or RY then RZ) and a CNOT chain q0 → q1 → …; then a closing
// rotation layer; then X on each '1' of init. Starting from |0…0⟩, every CNOT does nothing while the dials are 0,
// so with every dial at 0 the circuit gives exactly the starting bit string (the "Hartree–Fock" of your own
// problem). The X gates come last for that reason. (CZ links would also keep the bits, but RY + CZ cannot reach
// some real ground states, such as the 3-qubit Ising chain's.) count = (layers + 1) · n · (1 or 2) dials.
export function hardwareAnsatz(n, { init = '0'.repeat(n), layers = 1, rotations = 'ry' } = {}) {
  const per = rotations === 'ryrz' ? 2 : 1;
  const count = (layers + 1) * n * per;
  const ones = [...init].map((c, q) => (c === '1' ? q : -1)).filter((q) => q >= 0 && q < n);
  function build(theta) {
    const s = new State(n);
    let k = 0;
    for (let l = 0; l <= layers; l++) {
      for (let q = 0; q < n; q++) { s.ry(q, theta[k++]); if (per === 2) s.rz(q, theta[k++]); }
      if (l < layers) for (let q = 0; q + 1 < n; q++) s.cx(q, q + 1);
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
      cols.push({ step: 0, gates: ry });
      if (per === 2) cols.push({ step: 0, gates: rz });
      if (l < layers) for (let q = 0; q + 1 < n; q++) cols.push({ step: 0, gates: [{ kind: 'cx', control: q, wire: q + 1 }] });
    }
    if (ones.length) cols.push({ step: 0, gates: ones.map((q) => ({ kind: 'X', wire: q })) });
    return cols;
  }
  return { count, build, columns };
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

