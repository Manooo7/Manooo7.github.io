// The hydrogen molecule at its usual bond length (0.735 Å), reduced to two qubits.
// These are the widely used textbook coefficients (in hartree) for that model:
//   H = g0 II + g1 ZI + g2 IZ + g3 ZZ + g4 XX
// The exact lowest energy of this H is about -1.8573 Ha.
import { State } from './quantum.js';

export const H2_TERMS = [
  { pauli: 'II', coef: -1.0523732 },
  { pauli: 'ZI', coef: 0.39793742 },
  { pauli: 'IZ', coef: -0.39793742 },
  { pauli: 'ZZ', coef: -0.0112801 },
  { pauli: 'XX', coef: 0.18093119 },
];

// The one-parameter trial circuit (the "ansatz"):
//   RY(theta) on qubit 0, CNOT 0 -> 1, then X on qubit 1
// It makes cos(theta/2)|01> + sin(theta/2)|10>, which can reach the ground state.
export function ansatz(theta) {
  return new State(2).ry(0, theta).cx(0, 1).x(1);
}

export function termValues(theta) {
  const s = ansatz(theta);
  return H2_TERMS.map((t) => ({ ...t, value: s.expectPauli(t.pauli) }));
}

export function vqeEnergy(theta) {
  return termValues(theta).reduce((e, t) => e + t.coef * t.value, 0);
}

// Exact ground energy of the 4x4 Hamiltonian (for comparison on the page).
export const H2_EXACT = -1.8572750;
