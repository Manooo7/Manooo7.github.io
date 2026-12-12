# Design: the VQE page

Status: draft for approval. Date: 2026-12-12.

## Intent

QCsaber teaches quantum computing visually to students with or without a physics background (CLAUDE.md).
VQE (the variational quantum eigensolver) is on the plan, and variational algorithms are Manohar's own
research (SHARC-based VQAs, PVQD, hybrid VMC on the home page's Research section), so this page also
shows his work. A visitor should come away able to say, in their own words:

1. A molecule's energy problem can be turned into a qubit Hamiltonian, a weighted sum of Pauli strings.
2. Hartree–Fock is a good first guess; a trial circuit (the ansatz) with dials can do better.
3. A quantum computer only estimates the energy, term by term, from measurement shots, so it is noisy.
4. A classical optimiser turns the dials downhill; the loop between the two computers is VQE.
5. The same loop works for any Hamiltonian, including one they type.

## Decided (by Manohar)

- The six-step hydrogen design, plus: **one picture of the whole algorithm** (molecule, mapping, initial
  Hartree–Fock state, ansatz, measurement, optimisation, loop), and an explanation of the ansatz.
- **Hydrogen molecule plus "your own Hamiltonian"**, with the own-Hamiltonian part as **the last step of the
  same page** (not its own page, not a toggle).

## Goals

- One page `vqe/`, steps in the pattern of the other step pages (`src/pages/Qpe.jsx`,
  `src/pages/Teleport.jsx`): numbered step dots, step text with "The maths" details, Back/Next, live
  visuals on the right.
- Every number on the page comes from the simulator or from the stated H₂ coefficients; nothing is
  hard-coded except those coefficients, the bond length and the nuclear repulsion.
- A real 3D energy landscape the visitor can turn.
- Works on desktop and phone, keyboard and screen reader, reduced motion.

## Non-goals

- Changing the H₂ bond length or other molecules (needs coefficients from a quantum-chemistry run; no
  trusted source in the project).
- Computing molecular integrals or the mapping in the browser: the mapping is explained, not computed.
- Hardware noise models beyond shot noise.
- Optimisers other than the one below (no menu of SPSA/COBYLA/Adam).

## Anti-goals

- Fake or rounded-to-look-nice chemistry numbers.
- Hiding shot noise, or implying VQE is exact.
- Claiming a quantum advantage for this example (a 2-qubit problem is trivial classically; say so).
- A generic "AI look": stay in the Formwork theme (`design.md`): ink, concrete, safety orange on the
  one thing that matters, radius 0, Oswald/Archivo/JetBrains Mono.

## Approaches considered (for where "your own Hamiltonian" lives)

1. **Last step of the VQE page (chosen).** The story ends with "now try any problem"; it shares the
   diagram, ansatz code, optimiser and landscape.
2. Its own page (`vqe-lab/`). Cleaner tool, but another header link in a full header.
3. A Hydrogen/Your-own toggle switching every step. Most general, but steps 1, 2 and 7 are chemistry and
   would need second versions.

## The hydrogen model (verified numerically on 2026-12-12)

Coefficients already in `src/lib/vqe-model.js` (H₂, STO-3G basis, bond length 0.735 Å, parity mapping
with the two-qubit symmetry reduction, as in standard textbook/Qiskit tutorials), in hartree:

`H = −1.0523732 II + 0.39793742 ZI − 0.39793742 IZ − 0.0112801 ZZ + 0.18093119 XX`

Qubit order as `State` (qubit 0 is the left letter). Checked values:

| State | Electronic energy (Ha) |
|---|---|
| \|10⟩ (Hartree–Fock) | −1.836968 |
| \|00⟩, \|11⟩ | −1.063653 |
| \|01⟩ (double excitation) | −0.245218 |
| Exact ground (lowest eigenvalue) | −1.857275 |

Nuclear repulsion at 0.735 Å: 1/R = 0.719968 Ha (R = 1.38898 bohr). Totals: Hartree–Fock −1.117000 Ha,
exact −1.137307 Ha; correlation energy 20.3 mHa. Chemical accuracy: 1.6 mHa (1 kcal/mol).

**Ansatz (two dials):** start |00⟩, X(q0) makes Hartree–Fock |10⟩, then RY(θ₁) on q1, CNOT(q1→q0),
RY(θ₂) on q0.
- θ₁ = θ₂ = 0 is exactly Hartree–Fock.
- θ₁ mixes in the double excitation: cos(θ₁/2)|10⟩ + sin(θ₁/2)|01⟩ (the chemistry move, like UCC).
- θ₂ mixes in the two single excitations |00⟩ and |11⟩. They have the other spatial symmetry (ungerade),
  so they never mix into the ground state, and the energy rises. (Corrected in review: with the parity
  two-qubit reduction every 2-qubit state has exactly one α and one β electron; the electron count never
  changes.)
- What each qubit means (usual Qiskit orbital ordering, which fits the coefficient signs): q0 = "the α
  electron is in the bonding orbital", q1 = "the β electron is in the antibonding orbital". So |10⟩ is
  Hartree–Fock (both electrons bonding), |01⟩ the double excitation (both antibonding), |00⟩ and |11⟩ the
  single excitations.
- Grid search found the minimum −1.85727 Ha at θ₁ ≈ −0.2269 rad (−13.0°), θ₂ = 0; ground state ≈
  0.9936|10⟩ − 0.1132|01⟩ (98.7% / 1.3%). Energy range over the grid: −1.857 to −0.225 Ha.

## The page

Title "Variational quantum eigensolver · QCsaber". H1 along the lines of "Find a molecule's energy by
turning dials".

### The algorithm picture (top of the page, always visible)

One SVG diagram, full width, above the steps:

```
 H₂ molecule ──► Mapping ─────────────────► Qubit Hamiltonian
 2 electrons,    4 spin-orbitals → 4 qubits   H = Σ cᵢ Pᵢ (5 terms)
 4 spin-orbitals (parity mapping),
                 symmetry → 2 qubits
 ┌──────── quantum computer ───────────────┐   ┌──── classical computer ─────┐
 │ |00⟩ → Hartree–Fock |10⟩ → ansatz U(θ) │ → │ E(θ) = Σ cᵢ⟨Pᵢ⟩ → optimiser │
 │        → measure each Pᵢ with shots      │   │        → new θ               │
 └─────────────────────────────────────────┘   └─────────────┬───────────────┘
          ▲──────────────────── repeat with new θ ◄───────────┘
```

- Each box is a `<button>` (keyboard reachable, labelled); clicking jumps to its step.
- The current step's boxes are outlined in safety orange; done ones in ink; later ones faded (same
  done/now/later language as the circuits).
- In step 8 the first three boxes read "Your Hamiltonian" instead of molecule/mapping.
- Mobile: the diagram stacks vertically (molecule → mapping → H → quantum box → classical box), with the
  loop arrow drawn on the side. It must stay one picture, not split into cards.

### Steps

1. **From molecule to qubits.** Two electrons in four spin-orbitals; the mapping turns each spin-orbital
   into a qubit. These coefficients use the parity mapping (Jordan–Wigner is the other common choice; it
   would keep 4 qubits). In the parity mapping the α and β electron counts sit on two qubits that never
   change, so those two qubits are removed, leaving 2 qubits and 5 Pauli terms. Show the terms as a table (Pauli, coefficient, one-line meaning).
   Maths: second-quantised H, the mapping in one line. Note that the coefficients come from a standard
   classical calculation (STO-3G, 0.735 Å).
2. **A first guess: Hartree–Fock.** Electrons fill the lowest orbitals: the state |10⟩. Its energy
   −1.8370 Ha (total −1.1170 Ha) is close but not exact; the missing 20.3 mHa is correlation. Bloch
   spheres: q0 down, q1 up.
3. **The ansatz.** The trial circuit with two dials (θ₁, θ₂ sliders, −180°…180°, plus "Back to
   Hartree–Fock" reset). Explain each gate in plain words (see Ansatz above). Live: circuit drawing with
   the dial values in the RY boxes, the state equation, both Bloch spheres (entangled arrows shrink), and
   the energy of this state (exact expectation).
4. **Measuring the energy.** A quantum computer can't read the energy; it measures. ZI, IZ, ZZ share one
   measurement setting (measure both qubits as they are); XX needs a second (a Hadamard on each first).
   Shots slider (logarithmic: 10, 100, 1 000, 10 000, 100 000) and "Measure" button. Show each term's
   estimate with its ± one-standard-error bar against the exact value, and the summed energy estimate.
   Text: halving the error needs four times the shots; chemical accuracy needs roughly ten thousand or
   more here. Maths: E = Σ cᵢ⟨Pᵢ⟩, standard error per term.
5. **The energy landscape.** A 3D surface of E(θ₁, θ₂) over −180°…180° on both axes. The current dials
   are an orange marker on the surface; the sliders from step 3 stay usable here. A "Zoom to the valley"
   toggle shows ±45° around the minimum with heights re-scaled (the 20 mHa dip is invisible at full
   scale). Drag to turn the surface.
6. **Let the computer turn the dials.** Gradient descent with the parameter-shift rule:
   ∂E/∂θ = [E(θ + π/2) − E(θ − π/2)] / 2, exact for these RY gates. Controls: Run (animates), Step,
   Reset; start point = the current dials (default start for this step if the dials are untouched:
   θ₁ = 120°, θ₂ = 60°); "Use shots" toggle (with the step-4 shot count). Visuals: the path drawn on the
   landscape, a ball at the current point, an energy-versus-iteration chart with the exact line and the
   chemical-accuracy band.
7. **The answer.** (Uses the latest step-6 run; if there was none, it runs the optimiser instantly from the
   default start, without shots.) Energy found vs exact, error in mHa, inside/outside chemical accuracy; the total
   energy with nuclear repulsion; Hartree–Fock vs VQE vs exact as three rows; the ground state as
   amplitudes (≈ 98.7% |10⟩, 1.3% |01⟩). One honest line: two qubits are easy classically; VQE matters
   because the same loop scales to molecules where exact methods can't.
8. **Your own Hamiltonian.** A text box using the Trotter page's syntax (`parseHamiltonian` in
   `src/lib/trotter.js`, up to 6 qubits, identity terms allowed), with example buttons (H₂ again, 2-qubit
   transverse-field Ising, 2-qubit Heisenberg, 3-qubit Ising chain). Controls:
   - Starting bit string (the "Hartree–Fock" analogue), default all zeros.
   - Ansatz: "RY layers" (real amplitudes, default) or "RY + RZ layers" (for Hamiltonians with complex
     ground states); layers 1–3. A layer is a rotation on every qubit then a CNOT chain q0→q1→…; a final
     rotation layer closes the circuit. The optimiser starts from small seeded-random dials (±0.1 rad),
     not all zeros, so it does not sit on a flat point (builder's call, settled in review).
   - Run / Step / Reset, Use shots (same slider).
   - Output: the ansatz circuit drawing, energy-vs-iteration chart with the exact lowest energy
     (diagonalised), final error, overlap with the exact ground state, number of dials.
   - **Landscape slice** (builder's call, settled in review: a general ansatz always has 4 or more dials,
     so "exactly 2 dials" never happens): the visitor picks any two dials (two selects, default the first
     two); the 3D landscape shows the energy over those two, −180°…180°, with every other dial held at
     its current value. The marker and path show those two dials. Text says it is a slice.
   - **Shots in step 8** (builder's call): "Use shots" here is capped at 1 000 shots per energy estimate
     (with a note), and the optimiser runs one iteration per animation frame, so a 6-qubit, 48-dial run
     stays responsive.
   - Errors from the parser are shown under the box, as on the Trotter page.

## Code structure

- `src/lib/vqe.js` (new, pure; absorbs `src/lib/vqe-model.js`, which is deleted after
  `tests/quantum.test.mjs` is moved to import from `vqe.js`):
  - `H2_TERMS`, `H2_EXACT`, `H2_NUCLEAR = 0.719968`, `H2_BOND = 0.735`, `CHEMICAL_ACCURACY = 0.0016`.
  - `h2Ansatz(t1, t2) → State` (the circuit above); `h2HartreeFock() → State`.
  - `energy(state, terms, shift = 0)` exact expectation.
  - `measurementGroups(terms)` → qubit-wise-commuting groups, each with its basis-change string.
  - `estimateEnergy(state, terms, shots, rand, shift = 0)` → `{ energy, terms: [{pauli, coef, value,
    stderr}] }` by sampling each group once with `shots` shots.
  - `hardwareAnsatz(n, { init, layers, rotations })` → `{ params, build(θ) → State, gates }` (gates in
    the `ProtocolCircuit` column format).
  - `paramShiftGradient(f, θ)`; `gradientDescent({ f, θ0, rate, steps })` → array of `{ θ, energy }`.
  - `groundState(terms, n, shift)` → `{ energy, vector }` (complex Hermitian, ≤ 64×64; e.g. Jacobi on the
    real 2N×2N embedding).
  - `landscape(f, range, size)` → height grid for the surface (any energy function of two angles; step 8
    passes a slice function).
- `src/three/landscape.js` (new): `createLandscape(canvas, container)` →
  `{ setSurface(grid, range), setMarker(θ), setPath(points), setZoom(on), dispose }`; drag to turn;
  wire-grid ink lines over a concrete surface, orange marker/path; renders only when something changes;
  no auto-rotation under reduced motion.
- `src/components/VqeDiagram.jsx` (new): the algorithm picture.
- Reuse: `ProtocolCircuit` (add an `RY`/`RZ` gate kind with an angle label), `createMultiBloch`,
  `LineChart` (`src/components/LineChart.jsx`), `steps.css`, `protocols.css` patterns.
- Page: `vqe/index.html`, `src/main-vqe.jsx`, `src/pages/Vqe.jsx`, `src/styles/vqe.css`.
- Wiring: `vite.config.js`, header `LINKS` (label "VQE"), footer, Home `TOOLS` ("Seven tools to try"),
  README.

## Tests (`tests/vqe.test.mjs`, added to `npm test`)

- The coefficient table reproduces the energies above to 1e-6 (HF, |00⟩, |01⟩, |11⟩) and `groundState`
  gives −1.857275 ± 1e-6.
- `h2Ansatz(0, 0)` equals Hartree–Fock; the minimum over a fine grid matches `groundState` to 1e-5, at
  θ₂ = 0.
- Parameter-shift gradient equals a finite difference to 1e-6 at random points.
- Gradient descent from (120°, 60°) without shots reaches within 1.6 mHa of exact in ≤ 100 steps.
- `estimateEnergy` with 100 000 shots is within 5 standard errors of the exact energy (seeded random);
  the stderr shrinks ≈ √10 from 1 000 to 10 000 shots.
- `measurementGroups` puts ZI, IZ, ZZ together and XX alone.
- `hardwareAnsatz` parameter counts; `groundState` against known small cases (TFIM 2 qubits,
  Heisenberg 2 qubits: −3 for X X + Y Y + Z Z); a Hamiltonian with Y terms reaches its ground energy with
  "RY + RZ".
- Existing tests still pass.

## Checks before shipping

`npm test`, `npm run build`, sloplint on the page (`--scope app`), browser at desktop, 1024 px and 375 px
(diagram readable and stacked on phone, no overflow, header fits with 9 links, landscape draggable),
reduced motion, keyboard (diagram boxes, sliders, Run/Step). Show Manohar before committing; a push to
`main` deploys.

## Left to the builder

- Exact copy per step (plain voice of the other step pages).
- Optimiser learning rate and animation speed (within the convergence test).
- Landscape mesh resolution, colours within the theme, camera.
- Whether the step-4 term estimates are bars or a table with error bars.
