# Teleportation and Superdense Coding Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Two new step-by-step pages, `teleport/` and `dense-coding/`, with live 3D Bloch spheres, a lit-up circuit, Alice's and Bob's labs and a channel between them.

**Architecture:** A pure engine (`src/lib/protocols.js`) computes every state from the existing `State` simulator. One shared circuit component and a few shared React pieces render it. The pages follow the pattern of `src/pages/Qpe.jsx`.

**Tech Stack:** Vite 8 multi-page (`base: './'`), React 19, Astryx (`@astryxdesign/core`), Three.js via `src/three/multiBloch.js`, plain Node test scripts (`tests/*.test.mjs`).

**Spec:** `docs/superpowers/specs/2026-12-10-teleport-dense-coding-design.md`

## Global Constraints

- Node is not on PATH: prefix commands with `export PATH="/c/Program Files/nodejs:$PATH"` (Bash).
- Inside tasks, "stage"/"step" numbers are 0-based indices into `TELEPORT_STEPS`/`DENSE_STEPS`; the spec's step numbers are 1-based (spec step 6 = index 5).
- Qubit order: qubit 0 is the leftmost bit of a basis label (`State.bit`).
- Teleport qubits: q0 message, q1 Alice's half, q2 Bob's half. Fix order: X if m2 = 1, then Z if m1 = 1.
- Dense coding qubits: q0 Alice's half, q1 Bob's half. Encode X if b2 = 1, then Z if b1 = 1. Decode CX(q0→q1), H(q0).
- Formwork theme only (tokens in `src/styles/tokens.css`, rules in `design.md`): radius 0, ink/concrete/safety orange, Oswald/Archivo/JetBrains Mono. No pills, gradients, purple, or decorative cards.
- Copy: plain short sentences in the voice of `src/pages/Qpe.jsx`.
- Each page must not pass anything faster than light: Bob's lab sphere shows the outcome-averaged state until the bits arrive.
- Never put the phone number, referees' details or `jinx40963@gmail.com` on the site. The site email stays `ghoshmano007@gmail.com`.
- Do not commit or push without Manohar's go-ahead; a push to `main` deploys the live site.

## Review Focus

1. **Message at the poles or on the equator** (θ = 0°, 180°, 90°, every φ): teleportation must still give fidelity 1, and the captions must not flicker between "partly" and "entangled". Test added in Task 1.
2. **Changing the message or bits mid-walk-through**: the engine must be pure (inputs not mutated) so the step can recompute. Test added in Task 1.
3. **A 375 px wide phone**: the labs stack, the channel runs downward, no horizontal overflow, and the spheres stay draggable without blocking page scroll elsewhere. Browser check in Task 6.
4. **Reduced motion**: bit tokens and the travelling qubit jump with no animation; nothing is hidden waiting for an animation that never runs. Browser check in Task 6.
5. **Keyboard only**: step dots, presets, outcome and bit controls, Back/Next are reachable and labelled. The sphere container contains no controls. Browser check in Task 6.

---

### Task 1: Protocol engine

**Files:**
- Create: `src/lib/protocols.js`
- Create: `tests/protocols.test.mjs`
- Modify: `package.json` (`test` script: append `&& node tests/protocols.test.mjs`)

**Interfaces:**
- Consumes: `State`, `fromBloch` from `src/lib/quantum.js`.
- Produces:
  - `TELEPORT_STEPS = ['message', 'pair', 'mix', 'measure', 'send', 'fix']`, `DENSE_STEPS = ['pair', 'pick', 'encode', 'send', 'decode']`
  - `teleportState(msg: {theta, phi}, stage: 0..5, outcome: [m1, m2]) → State(3)`. Stages 3 and later collapse q0 to m1 and q1 to m2 (via `collapse`); stage 5 applies the fix to q2.
  - `teleportBranches(msg) → Array<{ bits: [m1, m2], vector: [x,y,z], fix: 'none'|'X'|'Z'|'X then Z' }>` in order 00, 01, 10, 11; `vector` is q2 before the fix.
  - `bobAverage(msg) → [x,y,z]`: the mean of the four branch vectors.
  - `bobShown(msg, stage, outcome) → [x,y,z]`: the vector Bob's lab sphere displays. Stages 0–2: `teleportState(...).bloch(2)`; stage 3: `bobAverage(msg)`; stages 4–5: the actual q2.
  - `matchWith(vector, msg) → number`: (1 + v·m)/2, where m is the Bloch vector of msg.
  - `fixFor([m1, m2]) → 'none'|'X'|'Z'|'X then Z'`
  - `denseState(bits: [b1, b2], stage: 0..4) → State(2)`. Stage 0 is the pair; stage 1 is unchanged; stages 2–3 are encoded; stage 4 is decoded (before measurement).
  - `aliceGate([b1, b2]) → 'I'|'X'|'Z'|'ZX'`
  - `bellName(state: State(2)) → 'Φ+'|'Φ−'|'Ψ+'|'Ψ−'|null`, matched to within 1e-9 up to a global phase.
  - `correlations(state, a, b) → { XX, YY, ZZ }` for qubits a and b (Pauli strings built with `I` elsewhere and passed to `expectPauli`).
  - `arrowCaption(L) → string`: L ≥ 0.98 gives "its own direction"; L ≤ 0.02 gives "entangled: no direction of its own"; otherwise `partly entangled: arrow ${L.toFixed(2)} long`.
  - `correlationGloss(v) → string`: near +1 gives "always agree"; near −1 gives "always disagree"; near 0 gives "no pattern"; otherwise `agree ${Math.round(50 * (1 + v))}% of the time`. "Near" means within 1e-6.

- [ ] **Step 1: Write the failing tests** in `tests/protocols.test.mjs`, in the `pass`/`fail`/`near`/`check` style of `tests/qpe.test.mjs`. Messages: 200 seeded-random (θ, φ) (use `seededRandom` from quantum.js) plus every θ in {0, π/2, π} × φ in {0, π/2, π, 3π/2}.
  - `teleport fidelity`: for every message and every outcome, `matchWith(teleportState(m, 5, o).bloch(2), m)` is within 1e-9 of 1.
  - `outcome probability ¼`: after stage 2, each of the four values of (q0, q1) has probability 0.25 ± 1e-9 (sum `probabilities()` over q2).
  - `bob average is zero`: `Math.hypot(...bobAverage(m)) < 1e-9`.
  - `bobShown`: stage 3 is length < 1e-9; stage 4 equals `teleportBranches(m)[2*m1+m2].vector`; stage 5 matches m.
  - `pair entangled`: at stage 1, `bloch(1)` and `bloch(2)` have length < 1e-9, and `correlations(s, 1, 2)` is `{XX: 1, YY: -1, ZZ: 1}`.
  - `partial at mix`: at stage 2, `|bloch(0)|` equals `|cos θ|`; `correlations(s, 1, 2).ZZ` equals `cos θ`; `.XX` equals 1.
  - `branches`: the fixes are `['none', 'X', 'Z', 'X then Z']` in order.
  - `pure`: calling `teleportState` and `denseState` twice with the same inputs gives identical amplitudes, and the input objects are unchanged.
  - `dense decode`: for all four bit pairs, `denseState(b, 4).probabilities()[2*b1+b2]` equals 1 within 1e-9.
  - `dense hidden`: for all four, at stages 2–3, `bloch(0)` and `bloch(1)` have length < 1e-9.
  - `bell names`: 00 → Φ+, 01 → Ψ+, 10 → Φ−, 11 → Ψ−; `aliceGate` gives I, X, Z, ZX.
  - `bell correlations` (XX, YY, ZZ): Φ+ (1, −1, 1), Ψ+ (1, 1, −1), Φ− (−1, 1, 1), Ψ− (−1, −1, −1).
  - `captions`: `arrowCaption(1)`, `arrowCaption(0)`, `arrowCaption(0.6)` give "partly entangled: arrow 0.60 long"; `correlationGloss(1)`, `(-1)`, `(0)`, `(0.6)` give "agree 80% of the time".
  - The script ends `console.log(\`protocols: ${pass} passed, ${fail} failed\`); if (fail) process.exit(1);`, the same as the others.

- [ ] **Step 2: Run the tests and confirm they fail.** Run `node tests/protocols.test.mjs`. Expected: fails to import `../src/lib/protocols.js`.

- [ ] **Step 3: Implement `src/lib/protocols.js`** to the Interfaces above. Build the 3-qubit start state as the tensor product of `fromBloch(theta, phi)` with |00⟩ via `State.fromAmplitudes(3, …)`: amplitude index `a<<2` takes the message amplitude a.

- [ ] **Step 4: Run the tests and confirm they pass.** Run `npm test`. Expected: every script reports 0 failed, including the new `protocols: N passed, 0 failed`.

### Task 2: Shared circuit and lab pieces

**Files:**
- Create: `src/components/ProtocolCircuit.jsx`
- Create: `src/components/Labs.jsx` (exports `Correlations`, `SphereCaption`, `Channel`)
- Create: `src/styles/protocols.css`
- Modify: `src/three/blochModel.js:134-145` (centre marker)

**Interfaces:**
- Consumes: `arrowCaption` and `correlationGloss` from Task 1.
- Produces:
  - `<ProtocolCircuit wires={[{ label: string }]} columns={Column[]} stage={number} />`, where `Column = { step: number, gates: Gate[] }` and `Gate = { kind: 'H'|'X'|'Z'|'ZX'|'I'|'cx'|'measure'|'cX'|'cZ', wire: number, control?: number, classical?: number }`. A column is lit as `done` when `step < stage`, `now` when `step === stage`, and `later` otherwise. Use the class names and `ROW`/`COL` spacing of `src/components/QpeCircuit.jsx` (`qc-wire`, `qc-wire--classical`, …). `measure` turns that wire classical from its column onward. `cX`/`cZ` draw a double line from wire `classical`'s measurement.
  - `<Correlations values={{XX, YY, ZZ}} />`: a three-row `<dl>`, each row showing the signed value to 2 decimals and `correlationGloss`.
  - `<SphereCaption name={string} vector={[x,y,z]} />`: the name, plus `arrowCaption(length)`.
  - `<Channel items={[{ key, label }]} sent={boolean} direction="right" />`: tokens that move from the Alice end to the Bob end when `sent`. Use a CSS transform transition under `@media (prefers-reduced-motion: no-preference)`; otherwise they are placed at once. The channel is horizontal at ≥ 860 px and vertical below.
  - `blochModel`: a small ink sphere (radius ≈ 0.04 r) at the origin, visible only when `len ≤ 0.02`.

- [ ] **Step 1: Implement the four pieces and the CSS** (`.labs` grid: Alice | channel | Bob at ≥ 860 px, stacked below; `.lab` with its heading; `.channel`, `.token`; `.corr`). Reuse `.panel`, `.plate`, `.dots`, `.step`, `.deeper`, `.facts` from `src/styles/site.css` and `qpe.css`. Move any rule that both pages need from `qpe.css` into `site.css` rather than copying it.
- [ ] **Step 2: Check it builds.** Run `npm run build`. Expected: exit 0. (These pieces are checked visually in Tasks 3 and 4.)

### Task 3: Teleportation page

**Files:**
- Create: `teleport/index.html` (copy the head of `qpe/index.html`; title "Quantum teleportation · QCsaber"; description "Quantum teleportation step by step: share an entangled pair, send two ordinary bits, and watch Bob's qubit become the message.")
- Create: `src/main-teleport.jsx` (same as `src/main-qpe.jsx`, importing `protocols.css` and `Teleport.jsx`)
- Create: `src/pages/Teleport.jsx`
- Modify: `vite.config.js` (input `teleport`; update the header comment to list all pages)

**Interfaces:**
- Consumes: Task 1 (`teleportState`, `teleportBranches`, `bobShown`, `matchWith`, `fixFor`, `correlations`, `TELEPORT_STEPS`) and Task 2 (all components); `createMultiBloch`; Astryx `Slider`, `Button`, `SegmentedControl`.
- Produces: the page at `teleport/`; `SiteHeader page="teleport"`.

- [ ] **Step 1: Build the page to the spec's "Page: teleport/" section.**
  - **State:** `theta` and `phi` in degrees (default 60° and 45°), `step` (0–5), `outcome` (default `[1, 0]`, replaced by **Measure**), `sent` (true once step ≥ 4).
  - **Presets:** |0⟩ (0, 0), |1⟩ (180, 0), |+⟩ (90, 0), |−⟩ (90, 180), |+i⟩ (90, 90), Random.
  - **Spheres:** one `createMultiBloch` on the `.labs` container. Cells are q0 and q1 in Alice's lab, q2 in Bob's lab, then four strip cells under Bob's sphere (shown from step 2; at steps 3–4 the strip highlights `2*m1+m2`). Bob's cell uses `bobShown`.
  - **Panels:**
    - Correlations shown at steps 1–2 for (1, 2).
    - Circuit: 3 wires; columns H and CX at step 1; CX and H at step 2; measure ×2 at step 3; cX(q2 ← m2) and cZ(q2 ← m1) at step 5.
    - At index 5 (spec step 6): a match readout `matchWith` × 100 to 0 decimals, plus a four-row ket table (bits → Bob before → fix → Bob after).
  - **The maths** `<details>` on every step.
  - **Mirror note** at the end, linking to `../dense-coding/`.
- [ ] **Step 2: Check it in the browser.** Run `npm test && npm run build`. Then start the `vite` preview and open `http://localhost:5173/teleport/`. Go through all 6 steps with |+i⟩ and with outcome 11. Expected:
  - Bob's sphere has no arrow at step 3 and the scrambled arrow at step 4;
  - the match reads 100% at step 6;
  - the console shows no errors.

### Task 4: Superdense coding page

**Files:**
- Create: `dense-coding/index.html` (title "Superdense coding · QCsaber"; description "Superdense coding step by step: share an entangled pair, then send two bits by sending one qubit.")
- Create: `src/main-dense-coding.jsx`, `src/pages/DenseCoding.jsx`
- Modify: `vite.config.js` (input `denseCoding`: `dense-coding/index.html`)

**Interfaces:**
- Consumes: Task 1 (`denseState`, `aliceGate`, `bellName`, `correlations`, `DENSE_STEPS`) and Task 2.
- Produces: the page at `dense-coding/`; `SiteHeader page="dense"`.

- [ ] **Step 1: Build the page to the spec's "Page: dense-coding/" section.**
  - **State:** `bits` (default `[1, 0]`) from a 00/01/10/11 `SegmentedControl`; `step` (0–4).
  - **Spheres:** q0's sphere cell sits in Alice's lab for steps 0–2 and in Bob's lab from step 3. It moves with a FLIP transform under no-preference motion and jumps otherwise. Call `multi.refresh()` after the move.
  - **Panels:**
    - Correlations shown at steps 0–3, with the Bell state named from step 2;
    - Circuit: 2 wires; H and CX at step 0; the encode gate at step 2; CX, H and measure ×2 at step 4;
    - At index 4 (spec step 5): "Bob reads b1 b2" with 100%, plus a four-row table (bits → Alice's gate → Bell state → Bob reads).
  - **Mirror note** linking to `../teleport/`.
- [ ] **Step 2: Check it in the browser.** Run `npm test && npm run build`, then open `http://localhost:5173/dense-coding/` and go through all bits values and all steps. Expected:
  - the spheres never show an arrow at steps 0–3;
  - the correlation signs change with the bits at step 2;
  - Bob reads the chosen bits;
  - the console shows no errors.

### Task 5: Site wiring

**Files:**
- Modify: `src/components/Shell.jsx` (`LINKS` after Composer: `{ href: 'teleport/', key: 'teleport', label: 'Teleportation', short: 'Teleport' }`, `{ href: 'dense-coding/', key: 'dense', label: 'Dense coding', short: 'Dense' }`; the footer nav gets the same two links in the same order)
- Modify: `src/pages/Home.jsx` (`TOOLS` after Composer: Teleportation: "Send a qubit's state with one shared entangled pair and two ordinary bits, step by step."; Superdense coding: "Send two ordinary bits by sending one qubit of a shared entangled pair.")
- Modify: `README.md` ("Where things are": the two pages, `src/lib/protocols.js`, `src/components/ProtocolCircuit.jsx`, `Labs.jsx`)

- [ ] **Step 1: Make the edits.**
- [ ] **Step 2: Check the header fits.** In the browser at 1280, 1024 and 375 px wide, the header nav must not wrap or overflow. If it does at desktop widths, show the `short` labels from a wider breakpoint (`.nav-long`/`.nav-short` in `site.css`). Expected: one line at 1280 and 1024 px; the existing mobile nav behaviour at 375 px.

### Task 6: Verification

- [ ] **Step 1:** Run `npm test`. Expected: all scripts report 0 failed (1,397 existing tests plus the new ones).
- [ ] **Step 2:** Run `npm run build`. Expected: exit 0, and `dist/teleport/index.html` and `dist/dense-coding/index.html` exist.
- [ ] **Step 3:** Run sloplint on each page with `--scope app`, passing the HTML, page JSX, `Labs.jsx`, `ProtocolCircuit.jsx`, `site.css` and `protocols.css`, with `--url` set to the page. Expected: 0 FAIL.
- [ ] **Step 4:** Do the browser checks from Review Focus 3–5 on both pages (375 px, reduced motion via `?still` or emulation, keyboard Tab order). Also check that Home lists six tools and that each mirror link works. Expected: no overflow, no errors, and every control is reachable.
- [ ] **Step 5:** Show Manohar the result and ask before committing and pushing (a push deploys).
