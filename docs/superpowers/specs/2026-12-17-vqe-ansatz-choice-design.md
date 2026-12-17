# VQE step 3: choose the ansatz (two-dial, two-local with entanglement patterns, UCCSD)

## Intent

Students should see that the trial circuit is a choice, and what the choice costs: a hardware-efficient two-local circuit (many dials, ignores chemistry) against UCCSD (few dials, keeps electron count and spin). The choice is made in step 3 of the H₂ walkthrough and carries through steps 4 to 7.

## Goals

- Step 3 offers "Two-dial circuit" (today's, the default, unchanged), "Two-local" and "UCCSD".
- Two-local: rotations RY or RY + RZ, layers 1 to 3, entanglement Linear, Reverse linear, Circular, Full, Pairwise (Qiskit's names and orders); X gates for |1100⟩ last, so all dials at 0 give Hartree–Fock.
- UCCSD from |1100⟩ with qubits as spin-orbitals ↑↓↑↓: singles q0→q2, q1→q3 and the double q0,q1→q2,q3 (3 dials), each exp(θ(T − T†)) with Jordan–Wigner signs; drawn as labelled boxes.
- One slider per dial (compact grid when many).
- Steps 4 to 7 use the chosen circuit: measuring, a landscape slice over two chosen dials (the two-dial circuit keeps its full landscape), the optimiser over all dials, the answer; the run reports dials used and mHa above exact.
- Exact gradients: two-term shift for rotations, four-term shift for excitations: E′ = D(π/4) + (1 − √2)/2 · D(π/2), D(s) = E(θ+s) − E(θ−s).

## Non-goals

Step 8 unchanged in behaviour (its CNOT chain is two-local with linear entanglement). No new Hamiltonians.

## Anti-goals

Copy that claims two-local keeps electron number; the two-dial walkthrough's text changing when the default is chosen.

## Approaches

1. Choice in step 3, carried through steps 4 to 7 (chosen by Manohar).
2. Choice in step 8 only (proposed; declined: the user wants it in the walkthrough).
3. Choice shown in step 3 only, later steps on the two-dial circuit (confusing; rejected).

## Left to the builder

Copy wording, slider layout, default starts (two-dial: today's; two-local: small seeded dials; UCCSD: Hartree–Fock).
