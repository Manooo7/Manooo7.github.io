# Design: quantum teleportation and superdense coding pages

Status: draft for approval. Date: 2026-12-10.

## Intent

QCsaber teaches quantum computing visually to students with or without a physics background
(CLAUDE.md). Teleportation and superdense coding are two of the remaining topics in the plan. They
are the first two-party protocols on the site, and they are mirror images:

- **Teleportation:** a shared entangled pair + 2 ordinary bits sent → 1 qubit's state arrives at Bob.
- **Superdense coding:** a shared entangled pair + 1 qubit sent → 2 ordinary bits arrive at Bob.

The visitor should leave understanding three things they can see, not just read:

1. An entangled qubit has no direction of its own; the information sits in the pair.
2. Teleportation needs the two classical bits; without them Bob has nothing, so nothing travels
   faster than light, and Alice's original is destroyed (no copy).
3. Dense coding hides two bits in a change nobody can see on either qubit alone, and Bob reads both
   bits with certainty.

## Decided

- **Two separate pages**, `teleport/` and `dense-coding/`, each linking to the other with a short
  "mirror" note. (Chosen by Manohar over one combined page.)
- Same pattern as the phase estimation page (`src/pages/Qpe.jsx`): inputs at the top, numbered step
  dots, step text with Back/Next, a circuit that lights up per step, and real 3D Bloch spheres.

## Goals

- Step-by-step walk-throughs with live 3D spheres for every qubit.
- Alice's lab and Bob's lab shown as two places, with something visibly travelling between them.
- Every claim on the page is computed by the simulator, not hard-coded.
- Works on desktop and mobile, with keyboard and screen readers, and with reduced motion.

## Non-goals

- Noise, imperfect pairs, fidelity under decoherence.
- An eavesdropper simulation (one sentence of text only, in dense coding step 4).
- Entanglement swapping, multi-hop teleportation, editing the circuits.
- Sending circuits to the composer (the composer has no mid-circuit measurement or classical control).

## Anti-goals (failure even if it works)

- Implying anything travels faster than light, or that a copy of the qubit is made.
- Hiding the randomness of Alice's measurement.
- A generic "AI look": no pills, gradients, purple or decorative cards. Stay in the Formwork theme
  (ink, concrete, safety orange on the one thing that matters, square edges, Oswald/Archivo/JetBrains
  Mono). See `design.md`.

## Approaches considered

1. **Two pages, shared engine and circuit component (chosen).** Clean URLs, short pages, the mirror is
   made by cross-links and a shared first step. Cost: two entries in the header nav.
2. One combined page with a toggle between protocols. Shows the mirror side by side, but the page gets
   long and every control has to say which protocol it belongs to.
3. Extend the composer with presets. Cheapest, but the composer can't do mid-circuit measurement or
   classical corrections, and there is no place for the step-by-step teaching text.

## Physics and conventions

Qubit order follows `State` in `src/lib/quantum.js` (qubit 0 is the leftmost bit of a basis label).

**Teleportation**, 3 qubits: q0 = message (Alice), q1 = Alice's half of the pair, q2 = Bob's half.

| Step | Operation | State |
|---|---|---|
| 1 Message | q0 ← \|ψ⟩ = cos(θ/2)\|0⟩ + e^{iφ} sin(θ/2)\|1⟩ (via `fromBloch`) | \|ψ⟩\|00⟩ |
| 2 Share a pair | H(q1), CX(q1→q2) | \|ψ⟩ ⊗ (\|00⟩+\|11⟩)/√2 |
| 3 Alice mixes | CX(q0→q1), H(q0) | ½ Σ_{m1 m2} \|m1 m2⟩ ⊗ X^{m2} Z^{m1} \|ψ⟩ (up to phase) |
| 4 Alice measures | measure q0 → m1, q1 → m2 (each outcome has probability exactly ¼) | \|m1 m2⟩ ⊗ X^{m2} Z^{m1} \|ψ⟩ |
| 5 Send two bits | no quantum change; bits travel | same |
| 6 Bob fixes | X(q2) if m2 = 1, then Z(q2) if m1 = 1 | \|m1 m2⟩ ⊗ \|ψ⟩ |

**Superdense coding**, 2 qubits: q0 = Alice's half, q1 = Bob's half. Bits b1 b2.

| Step | Operation | Pair state |
|---|---|---|
| 1 Share a pair | H(q0), CX(q0→q1) | Φ+ = (\|00⟩+\|11⟩)/√2 |
| 2 Pick two bits | none | |
| 3 Alice encodes | X(q0) if b2 = 1, then Z(q0) if b1 = 1 | 00→Φ+, 01→Ψ+, 10→Φ−, 11→Ψ− |
| 4 Send one qubit | none; q0 moves to Bob | same |
| 5 Bob decodes | CX(q0→q1), H(q0), measure | \|b1 b2⟩ with certainty |

Correlations shown for the pair: ⟨ZZ⟩, ⟨XX⟩, ⟨YY⟩ via `State.expectPauli`. Φ+ = (+1, +1, −1),
Ψ+ = (+1, −1, +1) in (XX, ZZ, YY) order etc.; the engine computes them.

## Page: teleport/

Title "Quantum teleportation · QCsaber". H1 along the lines of "Send a qubit with two ordinary bits".

**Layout (desktop)**

```
[ Inputs: message θ/φ sliders + presets, outcome control ]
┌ Alice's lab ───────────────┐   ── bit m1, bit m2 ──▶   ┌ Bob's lab ──────┐
│ sphere q0 "message"        │   (classical channel)    │ sphere q2       │
│ sphere q1 "her half"       │                          │ "his half"      │
└────────────────────────────┘                          └─────────────────┘
 Step dots, step text, Back/Next   │  Circuit (columns light up)
                                   │  State / four-outcome panel
```

Mobile: labs stack vertically and the channel runs downwards between them.

**Inputs**
- Message: θ slider (0–180°), φ slider (0–359°), presets |0⟩, |1⟩, |+⟩, |−⟩, |+i⟩, Random. Changing the
  message at any step recomputes everything; the step stays.
- Outcome (used from step 4): "Measure" picks a random outcome (all four equally likely); a
  segmented control 00/01/10/11 lets the visitor pick one to compare. The chosen outcome stays until
  re-measured.

**Steps**
1. *The message.* Alice has a qubit in an unknown state and wants Bob to have it. She can't measure it
   and phone the result: measuring gives one bit and destroys the rest. Spheres: q0 shows the message,
   q1 and q2 point up.
2. *Share an entangled pair.* H then CNOT. One half stays with Alice, the other goes to Bob (done before
   the message exists, in practice). q1 and q2 lose their arrows. Correlations row for (q1, q2)
   appears: ZZ = +1, XX = +1.
3. *Alice mixes the message in.* CNOT then H on her two qubits. The state is regrouped into four terms,
   one per possible measurement. A **four-possibilities strip** shows, for each outcome m1 m2, a small
   sphere with Bob's version of the message (X^{m2} Z^{m1}|ψ⟩). Bob's real sphere still has no arrow.
4. *Alice measures.* Two bits come out at random. Alice's spheres snap to |0⟩/|1⟩. Bob's sphere in his
   lab still shows **what Bob knows**: the outcome-averaged state (`bobAverage`, length 0), so no
   arrow. The actual branch is highlighted in the four-possibilities strip, labelled "what Bob really
   holds, though he can't tell which yet".
5. *Send the two bits.* The bits visibly travel along the channel (CSS transform; reduced motion: they
   appear at Bob). When they land, Bob's sphere switches to the actual scrambled state (he now knows
   which of the four he has). Text: until the bits arrived, Bob's qubit averaged over all four outcomes
   had no direction, so no message travelled faster than the bits.
6. *Bob fixes it.* X if m2 = 1, Z if m1 = 1, named per outcome ("Your bits were 10, so Bob applies Z").
   Bob's sphere now matches the original; a match readout shows the computed fidelity (100%). Alice's q0
   is now just |m1⟩: the original is gone, so nothing was copied. A table of all four outcomes:
   bits → Bob before → fix → Bob after.

Each step gets a "The maths" `<details>` like the QPE page.

## Page: dense-coding/

Title "Superdense coding · QCsaber". H1 along the lines of "Send two bits with one qubit".

**Layout:** the same two labs, one sphere each (q0 in Alice's lab, q1 in Bob's). In step 4 q0's
sphere moves into Bob's lab (reduced motion: jumps).

**Inputs:** a 00/01/10/11 segmented control for the two bits. Changing it at any step recomputes.

**Steps**
1. *Share an entangled pair.* Same as teleportation step 2. Both arrows vanish; correlations appear.
2. *Pick two bits.* The visitor chooses; nothing in the qubits changes yet.
3. *Alice encodes.* She applies I, X, Z or ZX to her qubit only (named for the chosen bits). Neither
   sphere changes, but the correlation signs flip, and the panel names the Bell state. This is the
   point of the page: the bits are in the pair, not in either qubit.
4. *Send one qubit.* q0 travels to Bob. One sentence: someone who catches it on the way sees a qubit
   with no direction and learns nothing.
5. *Bob decodes.* CNOT then H, then he measures: both bits, every time (probability shown as 100%).
   A table of all four encodings: bits → Alice's gate → Bell state → Bob reads.

## Shared parts

- **Entangled spheres:** `blochModel.setVector` hides the arrow when its length is under 0.02. Add a
  visible marker for that case (e.g. a small ink dot at the centre). Each sphere's caption follows the
  arrow length L (builder's call, settled in review): L ≥ 0.98 "its own direction"; L ≤ 0.02
  "entangled: no direction of its own"; in between "partly entangled: arrow L long" (this happens to
  q0 in teleportation step 3, where L = |cos θ|).
- **Correlations panel:** ⟨ZZ⟩, ⟨XX⟩, ⟨YY⟩ for the pair, each as a signed value with a gloss: +1
  "always agree", −1 "always disagree", 0 "no pattern", other values "agree X% of the time"
  (X = (1 + value)/2). Shown while the pair is entangled: teleportation steps 2–3 for (q1, q2), where
  step 3 shows fractional values (ZZ = cos θ, XX = +1, YY = −cos θ); dense coding steps 1–4. Hidden once
  a measurement has broken the pair.
- **Four-possibilities strip (teleport):** sits inside Bob's lab, under his sphere, in the same
  `createMultiBloch` container as the lab spheres, so dragging turns Bob's sphere and the strip
  together. The sphere container spans only the labs row (Alice's lab, channel, Bob's lab); no buttons
  or step controls sit inside it, because it captures the pointer for dragging. The step-6 table of all
  four outcomes uses ket notation, not spheres.
- **Channel:** a strip between the labs carrying either bit tokens (teleport) or the qubit (dense
  coding).
- **Mirror note:** a short block at the end of each page linking to the other.

## Code structure

- `src/lib/protocols.js` (new, pure, testable):
  - `teleportState({ theta, phi }, stage, outcome)` → `State` after that stage.
  - `teleportBranches({ theta, phi })` → the four Bob vectors for the strip.
  - `bobAverage(...)` → the outcome-averaged Bloch vector of q2 (for step 5).
  - `denseState(bits, stage)` → `State`; `bellName(state)`; `decode(state)` → probabilities.
  - Stage name arrays like `STAGES` in `src/lib/qpe.js`.
- `src/components/ProtocolCircuit.jsx` (new): draws a circuit from a list of columns
  `{ gates, stage }` with the done/now/later lighting of `QpeCircuit.jsx`, including measurement boxes
  and classical (double) wires with classically controlled X/Z. Reusable for Grover later.
- `src/pages/Teleport.jsx`, `src/pages/DenseCoding.jsx`; `src/main-teleport.jsx`,
  `src/main-dense-coding.jsx`; `teleport/index.html`, `dense-coding/index.html` (copy the head of
  `qpe/index.html`: favicon, manifest, fonts, theme-color); `src/styles/protocols.css` shared by both,
  plus page-specific rules if needed.
- Spheres via `createMultiBloch` (one instance per page; the four-possibilities strip uses extra cells
  in the same instance).
- Wiring: `vite.config.js` inputs; `LINKS` in `src/components/Shell.jsx` (header and footer); `TOOLS` in
  `src/pages/Home.jsx`; README "Where things are".
- Order of tools in nav and on Home (learning order): Bloch sphere, Composer, Teleportation, Dense
  coding, Phase estimation, Trotterization.

## Tests

New `tests/protocols.test.mjs`, added to `npm test`:
- Teleportation: for many random (θ, φ) and all four outcomes, Bob's final q2 equals |ψ⟩ (fidelity
  1 − 1e-9); each outcome's probability after step 3 is ¼.
- Before correction, the outcome-averaged q2 Bloch vector has length < 1e-9.
- After step 2, q1 and q2 Bloch vectors have length < 1e-9.
- Dense coding: each of the four bit pairs decodes to itself with probability 1; after encoding, q0's
  and q1's Bloch vectors are length < 1e-9 for all four; the four Bell states have the expected
  correlation signs.
- The existing 1,397 tests still pass.

## Checks before shipping

`npm test`, `npm run build`, sloplint on both pages (`--scope app`, with the CSS), browser check at
desktop and mobile widths (no horizontal overflow, header nav fits with 8 links, spheres render), the
reduced-motion path, then a push to `main` to deploy.

## Left to the builder

- Exact copy for each step, in the plain voice of the QPE page (short sentences, no jargon without a
  gloss).
- The exact animation of the bit tokens and the travelling qubit, within the theme and with a
  reduced-motion fallback.
- If 8 nav links don't fit at common desktop widths, use short labels (`short:` in `LINKS`, e.g.
  "Teleport", "Dense") as QPE and Trotter already do.
