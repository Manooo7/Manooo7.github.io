// Quantum teleportation and superdense coding, one stage at a time.
// Pure functions over the State simulator: the pages only display what these return.
//
// Teleportation qubits: q0 = message (Alice), q1 = Alice's half of the pair, q2 = Bob's half.
// Superdense coding qubits: q0 = Alice's half, q1 = Bob's half.
import { State } from './quantum.js';

export const TELEPORT_STEPS = ['message', 'pair', 'mix', 'measure', 'send', 'fix'];
export const DENSE_STEPS = ['pair', 'pick', 'encode', 'send', 'decode'];

const R = Math.SQRT1_2;

// Bloch vector of the message cos(θ/2)|0⟩ + e^{iφ} sin(θ/2)|1⟩.
const messageVector = ({ theta, phi }) => [Math.sin(theta) * Math.cos(phi), Math.sin(theta) * Math.sin(phi), Math.cos(theta)];

// The correction Bob applies for Alice's bits [m1, m2]: X if m2 = 1, then Z if m1 = 1.
export function fixFor([m1, m2]) {
  if (m1 && m2) return 'X then Z';
  if (m1) return 'Z';
  if (m2) return 'X';
  return 'none';
}

// The three-qubit state after `stage` (an index into TELEPORT_STEPS), for Alice's reading [m1, m2].
export function teleportState({ theta, phi }, stage, [m1, m2]) {
  const a = Math.cos(theta / 2), b = Math.sin(theta / 2);
  const s = State.fromAmplitudes(3, [[a, 0], 0, 0, 0, [b * Math.cos(phi), b * Math.sin(phi)], 0, 0, 0]);
  if (stage >= 1) s.h(1).cx(1, 2); // share a Bell pair
  if (stage >= 2) s.cx(0, 1).h(0); // Alice mixes the message into her half
  if (stage >= 3) s.collapse(0, m1).collapse(1, m2); // Alice measures (each reading has chance 1/4)
  if (stage >= 5) { if (m2) s.x(2); if (m1) s.z(2); } // Bob fixes
  return s;
}

// Bob's qubit for each of Alice's four readings, before he fixes it.
export function teleportBranches(msg) {
  return [[0, 0], [0, 1], [1, 0], [1, 1]].map((bits) => ({
    bits, vector: teleportState(msg, 3, bits).bloch(2), fix: fixFor(bits),
  }));
}

// Bob's qubit averaged over Alice's four equally likely readings: what Bob knows before the bits arrive.
export function bobAverage(msg) {
  const v = [0, 0, 0];
  for (const { vector } of teleportBranches(msg)) for (let i = 0; i < 3; i++) v[i] += vector[i] / 4;
  return v;
}

// Bob cannot know which of the four versions he holds from Alice's measurement until her bits land.
const bobUnaware = (stage, landed) => stage === 3 || (stage === 4 && !landed);

// The vector Bob's lab sphere shows: the real state, except between Alice's measurement and the
// moment her bits land, when Bob cannot yet know which of the four he holds.
export function bobShown(msg, stage, outcome, landed = true) {
  if (bobUnaware(stage, landed)) return bobAverage(msg);
  return teleportState(msg, stage, outcome).bloch(2);
}

// The caption for Bob's sphere while it shows the average: his qubit is not entangled then, only unknown to him.
export function bobNote(stage, landed = true) {
  return bobUnaware(stage, landed) ? 'unknown to Bob: the four cases average to no direction' : null;
}

// What happened to the message arrow when Alice mixed it in: its length becomes |cos θ|.
export function mixSentence(theta) {
  const L = Math.abs(Math.cos(theta));
  if (L >= 0.98) return 'Your message sits at a pole, so it does not mix in at all: its arrow turned but kept its full length.';
  if (L <= 0.02) return 'Your message sits on the equator, so it is now fully entangled with the other two: its arrow is gone.';
  return `The message arrow has shrunk to ${L.toFixed(2)}: it is now partly entangled with the other two.`;
}

// How closely a Bloch vector matches the message: 1 means identical, 0 means opposite.
export function matchWith(v, msg) {
  const m = messageVector(msg);
  return (1 + v[0] * m[0] + v[1] * m[1] + v[2] * m[2]) / 2;
}

// Alice's gate for the bits [b1, b2]: X if b2 = 1, then Z if b1 = 1.
export function aliceGate([b1, b2]) {
  if (b1 && b2) return 'ZX';
  if (b1) return 'Z';
  if (b2) return 'X';
  return 'I';
}

// The two-qubit state after `stage` (an index into DENSE_STEPS), for the bits [b1, b2].
export function denseState([b1, b2], stage) {
  const s = new State(2);
  s.h(0).cx(0, 1); // share a Bell pair
  if (stage >= 2) { if (b2) s.x(0); if (b1) s.z(0); } // Alice encodes
  if (stage >= 4) s.cx(0, 1).h(0); // Bob decodes (measuring then reads b1 b2)
  return s;
}

const BELL = [
  ['Φ+', [R, 0, 0, R]],
  ['Ψ+', [0, R, R, 0]],
  ['Φ−', [R, 0, 0, -R]],
  ['Ψ−', [0, R, -R, 0]],
];

// The Bell state a two-qubit state is (up to a global phase), or null.
export function bellName(state) {
  for (const [name, v] of BELL) {
    let re = 0, im = 0;
    for (let i = 0; i < 4; i++) { re += v[i] * state.re[i]; im += v[i] * state.im[i]; }
    if (Math.abs(Math.hypot(re, im) - 1) < 1e-9) return name;
  }
  return null;
}

// ⟨XX⟩, ⟨YY⟩, ⟨ZZ⟩ for qubits a and b.
export function correlations(state, a, b) {
  const pauli = (p) => Array.from({ length: state.n }, (_, q) => (q === a || q === b ? p : 'I')).join('');
  return { XX: state.expectPauli(pauli('X')), YY: state.expectPauli(pauli('Y')), ZZ: state.expectPauli(pauli('Z')) };
}

// Plain words for a Bloch arrow of length L.
export function arrowCaption(L) {
  if (L >= 0.98) return 'its own direction';
  if (L <= 0.02) return 'entangled: no direction of its own';
  return `partly entangled: arrow ${L.toFixed(2)} long`;
}

// Plain words for a correlation between −1 and +1.
export function correlationGloss(v) {
  if (Math.abs(v - 1) < 1e-6) return 'always agree';
  if (Math.abs(v + 1) < 1e-6) return 'always disagree';
  if (Math.abs(v) < 1e-6) return 'no pattern';
  return `agree ${Math.round(50 * (1 + v))}% of the time`;
}
