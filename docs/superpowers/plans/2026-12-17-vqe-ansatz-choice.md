# VQE Ansatz Choice Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Step 3 of the VQE page offers the two-dial circuit, two-local (five entanglement patterns) and UCCSD; steps 4 to 7 use the choice.

**Spec:** `docs/superpowers/specs/2026-12-17-vqe-ansatz-choice-design.md`

## Global Constraints

- Every circuit gives |1100⟩ with all dials at 0. Qubit 0 is the leftmost ket digit.
- Copy rules: typographic apostrophes, no "·", no dashes in copy (en dash only in Hartree–Fock, Jordan–Wigner). Don't commit.

## Review Focus

1. Switching the ansatz mid-run or after a run: stale paths, dial arrays of the wrong length, the landscape slice indices out of range.
2. UCCSD must keep electron number 2 and Sz at every dial setting; two-local copy must not claim it does.
3. The four-term rule must match a finite difference for every UCCSD dial at random points.
4. The two-dial default must look and behave exactly as before (same text, same landscape, same start 120°, 60°).
5. Many dials (two-local, RY + RZ, 3 layers = 32): sliders and the landscape slice stay usable and quick.

---

### Task 1: library (`src/lib/vqe.js`, tests in `tests/vqe.test.mjs`)
**Produces:** `ENTANGLEMENTS`; `entanglementLinks(n, pattern) -> [control, target][]`; `twoLocal(n, { init, layers, rotations, entanglement }) -> { count, kinds, build, columns }` (`hardwareAnsatz` = linear wrapper); `uccsdExcitations(n, init)`; `uccsd(n, init) -> { count, kinds, excitations, build, columns }`; `shiftGradient(f, theta, kinds)`; `descentStep(f, theta, rate, kinds)`; `h2Circuit(choice, opts)` with `start`.
- [ ] Tests first: link lists for n = 4 (all five) and n = 2; counts; |1100⟩ at zero dials for every pattern and UCCSD; UCCSD excitations list; norm, electron number and Sz kept at random dials; the double alone gives cos θ|1100⟩ ± sin θ|0011⟩; both gradient rules match finite differences; the UCCSD optimiser from Hartree–Fock reaches H2_EXACT within 1e-6 with the singles staying 0; existing tests unchanged. FAIL, implement, PASS.

### Task 2: circuit drawing (`src/components/ProtocolCircuit.jsx`)
- [ ] `block` kind: a labelled box spanning `wires` (min to max). Build OK.

### Task 3: the page (`src/pages/Vqe.jsx`, `src/styles/vqe.css`, `src/components/VqeDiagram.jsx` if its ansatz line must change)
- [ ] Dials become an array; the ansatz choice and two-local settings in step 3; per-choice copy; steps 4 to 7 use `h2Circuit`; landscape slice for non-default; result line with dials and mHa above exact.
- [ ] `npm test`, `npm run build`, browser: each choice and pattern, run to the end, switch mid-run, 375 px; screenshots.

## Final checks
`npm test`, `npm run build`, sloplint on `/vqe/`, fresh reviewer with the Review Focus.
