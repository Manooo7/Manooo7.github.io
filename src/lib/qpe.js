// Quantum phase estimation, stage by stage, for the /qpe/ page.
//
// U is a phase gate: U|1> = e^{2 pi i phi}|1>, so |1> is its eigenstate and phi is the hidden phase.
// Register: t counting qubits (qubit 0 = most significant digit of the answer), then the target qubit t.
// Counting qubit j controls U^(2^(t-1-j)). The controlled gates are applied from the bottom wire up
// (U^1 first, then U^2, U^4, ...), as in most textbooks.
import { State } from './quantum.js';

export const STAGES = ['problem', 'prepare', 'hadamard', 'kickback', 'iqft', 'measure'];

export const powerOf = (t, j) => 2 ** (t - 1 - j);

// The order the controlled gates are applied in: wire t-1 (U^1) first, wire 0 (U^(2^(t-1))) last.
export const kickOrder = (t) => Array.from({ length: t }, (_, k) => t - 1 - k);

// The full register after a stage. `kicks` = how many controlled gates are applied in the kickback stage.
export function qpeState(phi, t, stage, kicks = t) {
  const s = new State(t + 1);
  const st = typeof stage === 'string' ? STAGES.indexOf(stage) : stage;
  if (st >= 1) s.x(t);
  if (st >= 2) for (let j = 0; j < t; j++) s.h(j);
  if (st >= 3) {
    const n = st === 3 ? kicks : t;
    for (const j of kickOrder(t).slice(0, n)) s.cphase(j, t, 2 * Math.PI * phi * powerOf(t, j));
  }
  if (st >= 4) s.qft([...Array(t).keys()], true);
  return s;
}

// The counting register on its own. The target stays exactly |1> (it is an eigenstate), so the
// counting register is the amplitudes with the target bit = 1, which is a pure t-qubit state.
export function countingState(s, t) {
  const c = new State(t);
  c.re.fill(0);
  for (let i = 0; i < c.size; i++) { c.re[i] = s.re[(i << 1) | 1]; c.im[i] = s.im[(i << 1) | 1]; }
  return c;
}

// The chance of reading each t-bit number y.
export function readoutProbabilities(phi, t) {
  return Array.from(countingState(qpeState(phi, t, 'iqft'), t).probabilities());
}

// The best t-bit estimate and how good it is.
export function estimate(phi, t) {
  const Q = 2 ** t;
  const p = readoutProbabilities(phi, t);
  let best = 0;
  for (let y = 1; y < Q; y++) if (p[y] > p[best] + 1e-12) best = y;
  const nearest = Math.round(phi * Q) % Q;
  return { best, pBest: p[best], nearest, pNearest: p[nearest], estimate: best / Q, error: Math.abs(best / Q - phi), exact: Math.abs(phi * Q - Math.round(phi * Q)) < 1e-9 };
}

export const toBinaryFraction = (y, t) => '0.' + y.toString(2).padStart(t, '0');
