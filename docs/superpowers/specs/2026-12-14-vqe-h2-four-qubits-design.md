# Design: VQE page, H₂ on 4 qubits (15 terms) and a 4-qubit cap

Status: approved in conversation (θ₂ = "changes the electron count"). Date: 2026-12-14. Amends
`2026-12-12-vqe-design.md`.

## Intent

Show H₂ the way VQE work normally writes it: one qubit per spin-orbital, Jordan–Wigner mapping, 15 Pauli terms.
Limit "your own Hamiltonian" to 4 qubits. Explain clearly what each dial does.

## Decided (by Manohar)

- H₂ uses 4 qubits and 15 terms. Typed Hamiltonians are limited to at most 4 qubits.
- θ₁ is the double excitation. θ₂ "changes the electron count": an RY on one qubit, which adds or removes an
  electron. (Corrected in review: near Hartree–Fock this only raises the energy; near |0011⟩ it adds a third electron,
  |1011⟩ at −0.353325, which is slightly lower than |0011⟩.)

## My calls (stated in conversation, not contested)

- Replace the 2-qubit model everywhere; step 1's maths says symmetries can shrink it to 2 qubits.
- Coefficients come from a committed script, `scripts/h2_hamiltonian.py`, which computes the STO-3G integrals at
  0.735 Å and applies Jordan–Wigner. They are pasted into `src/lib/vqe.js` as constants (no runtime chemistry).
- The step-8 "H₂ again" example uses the 15-term form and starting bits 1100.

## The model (computed 2026-12-14; must match)

Qubits: q0 = σg↑, q1 = σg↓, q2 = σu↑, q3 = σu↓ (1 = occupied; qubit 0 is the left letter, as in `State`).

| Term | Coefficient (Ha) | Term | Coefficient (Ha) |
|---|---|---|---|
| IIII | −0.81054799 | IZIZ | 0.12091263 |
| ZIII | 0.17218394 | ZIIZ | 0.16614543 |
| IZII | 0.17218394 | IZZI | 0.16614543 |
| IIZI | −0.22575348 | ZIZI | 0.12091263 |
| IIIZ | −0.22575348 | XXYY | −0.04523280 |
| ZZII | 0.16892754 | XYYX | 0.04523280 |
| IIZZ | 0.17464342 | YXXY | 0.04523280 |
| | | YYXX | −0.04523280 |

Basis energies:
- |1100⟩ (Hartree–Fock) −1.836968;
- |0011⟩ −0.245218;
- |1010⟩ and |0101⟩ −1.244585;
- |1001⟩ and |0110⟩ −1.063653;
- |1000⟩ and |0100⟩ −1.256339 (one electron);
- |0000⟩ 0;
- |1110⟩ −1.160632;
- |1111⟩ 0.214278.

Lowest eigenvalue −1.857275 (a 2-electron state, not degenerate). Integrals: h_gg −1.256339, h_uu −0.471896,
J_gg 0.675710, J_uu 0.698574, J_gu 0.664582, K_gu 0.180931 (= the old 2-qubit XX weight; 4 × 0.0452328). Proton
repulsion 0.719969.

**Ansatz:**
1. RY(θ₁) on q2;
2. CNOT q2→q3;
3. X on q0 and on q1;
4. CNOT q2→q0 and CNOT q2→q1;
5. RY(θ₂) on q0.

What it gives:
- With θ₂ = 0 it is cos(θ₁/2)|1100⟩ + sin(θ₁/2)|0011⟩.
- At 0, 0 it is exactly Hartree–Fock.
- Over the grid the only minimum is −1.85727 at θ₁ = −13°, θ₂ = 0, which is 0.9936|1100⟩ − 0.1132|0011⟩. The maximum is −0.2249.
- θ₂ = 180° gives −1.256339 (an electron removed).
- Each dial sits in one RY, so the parameter-shift rule stays exact.
- There is **no second valley**, so step 6's local-minimum paragraph is removed.

## Page changes

- **Step 1:**
  - Jordan–Wigner: each spin-orbital is a qubit, 1 = occupied.
  - A 15-row term table with plain meanings: Z = an orbital's energy, ZZ = repulsion between two electrons, the four XXYY-type terms = both electrons hopping between σg and σu.
  - Maths: integrals to terms; one line that symmetries can reduce this to 2 qubits.
- **Step 2:** Hartree–Fock |1100⟩ = both electrons in σg (one spin up, one spin down); two X gates.
- **Step 3:** plain explanations of θ₁ ("both electrons jump to σu together") and θ₂ ("adds or removes an electron: a move chemistry forbids, so the energy only rises; trial circuits for molecules are built so it cannot happen"). Four Bloch spheres, named by spin-orbital.
- **Step 4:** 5 measurement settings (all 11 Z-type terms together, then one per exchange term); the table lists the 14 non-constant terms.
- **Step 6:** remove the second-valley paragraph.
- **Step 7:** probabilities of every basis state above 0.1%; the "ground state" sentence uses |1100⟩ and |0011⟩.
- **Diagram:**
  - Mapping box: "Jordan–Wigner: 4 spin-orbitals, 4 qubits".
  - Hamiltonian box: "15 terms".
  - Hartree–Fock box: "|0000⟩ → |1100⟩".
- **Step 8:**
  - More than 4 qubits gives the error "This page takes up to 4 qubits (it runs in your browser)".
  - "H₂ again" uses 15 terms with starting bits 1100.
  - The maximum is 32 dials.

## Tests

- **Model:** the table, the basis energies and the ground energy listed above, to 1e-6.
- **Ansatz:**
  - (0, 0) is Hartree–Fock;
  - the grid minimum is at (−13°, 0);
  - with θ₂ = 0 the electron number is exactly 2;
  - θ₂ = π gives −1.256339.
- **Measurement:** `measurementGroups(H2_TERMS)` returns 5 groups (the Z group first, with 14 − 4 = 10 Z-type indices plus nothing else).
- **Step 8:** the 4-qubit cap is enforced by a helper `parseForVqe(text)`.
- **Consistency:** K_gu = 4 × 0.0452328 = 0.180931, the 2-qubit XX weight.
- Existing VQE tests are adapted; everything else still passes.

## Non-goals

Bond-length slider (now possible from the script, but not asked for); other molecules.
