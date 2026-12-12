# VQE: H₂ on 4 qubits Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Switch the VQE page's hydrogen model to the 4-qubit, 15-term Jordan–Wigner Hamiltonian, with a 4-qubit ansatz whose two dials are θ₁ (double excitation) and θ₂ (changes the electron count), and limit typed Hamiltonians to 4 qubits.

**Architecture:**
- A committed Python script computes the coefficients; `src/lib/vqe.js` holds them as constants.
- The engine's general functions (`energy`, `estimateEnergy`, `groundState`, the landscape and the optimiser) already work for any n, so the changes are the H₂ constants, the H₂ circuits, the page copy and visuals, and a 4-qubit parse helper.

**Tech Stack:** as before (Vite 8, React 19, Three.js, Node test scripts); Python 3 with NumPy and SciPy for the script only.

**Spec:** `docs/superpowers/specs/2026-12-14-vqe-h2-four-qubits-design.md` (amends `2026-12-12-vqe-design.md`)

## Global Constraints

- Every number in the spec's "The model" section is binding (1e-6).
- Qubits: q0 = σg↑, q1 = σg↓, q2 = σu↑, q3 = σu↓; 1 = occupied; qubit 0 is the left letter.
- Chemistry wording: the mapping is **Jordan–Wigner**. θ₂ "adds or removes an electron". There is no second valley.
- Copy rules as before: typographic apostrophes, no "·" separators, no dashes in copy (the en dash in "Hartree–Fock" stays), and the Formwork theme.
- Never commit or push without Manohar's go-ahead; push to main deploys. Work on branch `feat/vqe-4q`.

## Review Focus

1. **Page copy left over from the 2-qubit model.** Anything still mentioning "parity", "|10⟩", "2 qubits", "5 terms", "two settings" or the "second valley" is wrong. Check: a grep in Task 3.
2. **Step 4's table with 14 rows on a phone.** It must scroll inside `.table-scroll`, not overflow the page. Check: browser in Task 3.
3. **Typed 5- or 6-qubit Hamiltonians in step 8.** Expected: a clear error, and no freeze. Test in Task 1 (`parseForVqe`).
4. **The step-7 composition.** Expected: the 4-qubit labels, every state above 0.1% listed, and no "mostly Hartree–Fock" line unless the run is inside chemical accuracy. Check: browser in Task 3.
5. **Four Bloch spheres at 375 px.** They should sit 2 × 2, or in one row with captions that stay readable. Check: browser in Task 3.

---

### Task 1: The 4-qubit model, ansatz and the 4-qubit cap (engine and tests)

**Files:**
- Create: `scripts/h2_hamiltonian.py` (the scratch script, cleaned: a docstring, prints the 15 terms, the basis energies, the lowest eigenvalue and the integrals)
- Modify: `src/lib/vqe.js`, `tests/vqe.test.mjs`, `tests/quantum.test.mjs` (`H2 terms list` → length 15)

**Interfaces:**
- **Produces (changed or new):**
  - `H2_TERMS`: 15 `{pauli, coef, meaning}` entries, in the spec's table order: IIII, then Z by qubit, then ZZ pairs, then XXYY, XYYX, YXXY, YYXX.
  - `H2_QUBITS = 4`.
  - `h2HartreeFock() → State(4)` (|1100⟩).
  - `h2Ansatz(t1, t2) → State(4)` (the spec's circuit).
  - `h2Columns(t1Label, t2Label) → ProtocolCircuit columns`, with steps 1 = HF, 2 = ansatz and 3 = measure, so the page reuses the existing done/now/later lighting.
  - `parseForVqe(text) → parseHamiltonian result`. When n > 4 it returns `{ ok: false, errors: ['This page takes up to 4 qubits (it runs in your browser). Yours needs N.'] }`. It also carries the identity-only message rewrite that currently lives in `VqeOwn.jsx`.
- **Unchanged:** `H2_EXACT`, `H2_NUCLEAR`, `H2_START`, `energy`, `estimateEnergy`, `measurementGroups` and the rest.

- [ ] **Step 1: Rewrite the Task 1 block of `tests/vqe.test.mjs`** for the 4-qubit model:
  - `terms order` (15 paulis, as above);
  - `basis energies` (the 11 values from the spec);
  - `hartree-fock is |1100>` (index 12);
  - `ansatz at 0,0 is hartree-fock`;
  - `exact ground` (−1.857275, degeneracy 1);
  - `ansatz reaches ground` (the minimum over a 361×361 grid is within 1e-4 of exact, at θ₂ = 0 and θ₁ = −13° ± 1°);
  - `ground composition` (0.9872 ± 1e-3 on |1100⟩ and 0.0128 ± 1e-3 on |0011⟩ at θ₁ = −0.22689);
  - `electron number stays 2` (⟨N⟩ = 2 within 1e-12 for 10 seeded θ₁ values with θ₂ = 0, where N = Σ (1 − Zᵢ)/2);
  - `theta2 removes an electron` (`energy(h2Ansatz(0, Math.PI))` is −1.256339);
  - `exchange weight` (4 × |XXYY coef| is 0.180931 ± 1e-6);
  - `groups for H2` (5 groups; the first holds the 10 Z-type indices and has basis 'ZZZZ'; the other four each hold one exchange term);
  - `parseForVqe cap` (a 5-qubit string gives `ok: false` with the message; '2 IIII' gives the constant-energy message; '-1 ZZ' is ok).

  Adapt Task 2's tests that assume 2 qubits:
  - `fH2`: unchanged signature.
  - `landscape grid`: max ≈ −0.2249 ± 0.01 still holds.
  - `stderr honest`: keep the same dials.
  - Drop `groups for H2`'s old 2-group expectation.
- [ ] **Step 2: Run and confirm RED.** Run `node tests/vqe.test.mjs`. Expected: failures on the 4-qubit tests.
- [ ] **Step 3: Implement it in `vqe.js`, and add the script.**
- [ ] **Step 4: Run and confirm GREEN.** Run `npm test`. Expected: everything reports 0 failed.

### Task 2: Page and diagram copy, visuals and step 8

**Files:**
- Modify: `src/pages/Vqe.jsx`, `src/pages/VqeOwn.jsx` (use `parseForVqe`; "H₂ again" = 15 terms, init 1100), `src/components/VqeDiagram.jsx`, `src/styles/vqe.css` (4 spheres: `--n: 4`, 2 × 2 at ≤ 700 px), `README.md`

- [ ] **Step 1: Make the spec's "Page changes".**
  - The circuit comes from `h2Columns`, with 4 wires: `q0 σg↑ |0⟩` and so on.
  - The spheres are named "q0: σg↑ filled?", "q1: σg↓ filled?", "q2: σu↑ filled?" and "q3: σu↓ filled?".
  - Step 4's table iterates over `H2_TERMS.slice(1)`.
  - Step 7 lists every basis state above 0.1% using `state.label(i)`.
- [ ] **Step 2: Grep for stale copy.** Run `grep -n -i "parity\|five terms\|5 terms\||10⟩\|two settings\|second valley\|2 qubits" src/pages/Vqe.jsx src/components/VqeDiagram.jsx`. Expected: only the step-1 maths line that mentions the 2-qubit reduction.

### Task 3: Verification

- [ ] **Step 1:** Run `npm test` and `npm run build`. Expected: both green.
- [ ] **Step 2:** Run sloplint on `/vqe/` as before. Expected: 0 new FAIL; the "Hartree–Fock" dash ruling still applies.
- [ ] **Step 3:** In the browser, at 1024 and 375 px:
  - step 2 shows −1.8370;
  - step 4 at 100k shots is within its error bars;
  - step 6 reaches chemical accuracy;
  - step 7 lists |1100⟩ and |0011⟩;
  - step 8 rejects 5 qubits, and "H₂ again" reaches exact;
  - the console has no errors;
  - Review Focus 2, 4 and 5 hold.
- [ ] **Step 4:** Run a fresh review of the diff (most capable model), and fix Critical and Important findings test-first.
- [ ] **Step 5:** Show Manohar before committing.
