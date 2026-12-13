# Composer Trajectories Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Each qubit's Bloch sphere in the composer draws the path its arrow takes through the circuit, including the dip inside the ball during entangling gates.

**Architecture:** A pure function `trajectories(circuit, uptoCol)` in `src/lib/circuit.js` runs each column's gates as U^t (t from 0 to 1, all gates of the column together) on the exact state vector and samples every qubit's reduced Bloch vector. `src/three/multiBloch.js` draws one line and step dots per sphere and can glide the arrows along the paths. `src/pages/Composer.jsx` wires it up and adds a Play button.

**Tech Stack:** Vite + React 19, Astryx `Button`, Three.js, plain Node test scripts.

**Spec:** `docs/superpowers/specs/2026-12-13-composer-trajectories-design.md`

## Global Constraints

- Qubit 0 is the top wire and the leftmost ket digit (existing convention).
- Single-qubit gates at fraction t: rotation about the gate's Bloch axis by t × its angle, the same axes and angles as `gateRotation` (Rx(270°) goes the long way).
- Two-qubit gates at fraction t: U^t = I + (e^{iπt} − 1) P with P = |1⟩⟨1|⊗|−⟩⟨−| (CNOT, control then target), |11⟩⟨11| (CZ), singlet projector (SWAP).
- 24 samples per column that has gates; empty columns add nothing. At t = 1 the path equals `simulate(circuit, col).bloch(q)`.
- Formwork copy rules: typographic apostrophes, no "·" separators, no dashes in copy.
- Reduced motion: no gliding, lines appear at once.
- Don't commit; the user commits and publishes.

## Review Focus

1. A 6-qubit, 12-column circuit full of gates: paths must stay quick to compute (≤ 12 × 24 state updates of 64 amplitudes) and the page must not stall while editing.
2. Editing a gate in the middle (not at the end) must redraw lines without a glide that starts from the wrong place.
3. Changing the qubit count or loading an example while a glide is running must not leave arrows stuck mid-path.
4. An entangled qubit whose vector reaches the centre: the arrow is replaced by the centre dot, and the line must still end there.
5. Moving the "Show the state after step" slider must cut the lines at that step and the arrows must sit at the line's end.

---

### Task 1: Pure rotation helpers

**Files:**
- Create: `src/lib/rotation.js`
- Modify: `src/three/blochModel.js` (remove `rotateVec`, `gateRotation`, `H_AXIS`; re-export them from `../lib/rotation.js`)
- Test: `tests/rotation.test.mjs` (unchanged; must still pass)

**Interfaces:**
- Produces: `rotateVec(v, axis, angle) -> [x,y,z]`, `gateRotation(type, angleDeg = 90) -> [axis, angle]`, `H_AXIS` from `src/lib/rotation.js`, no Three.js import.

- [ ] **Step 1:** Move the three definitions verbatim into `src/lib/rotation.js`; in `blochModel.js` add `export { rotateVec, gateRotation, H_AXIS } from '../lib/rotation.js';` and import what it uses internally.
- [ ] **Step 2:** Run `node tests/rotation.test.mjs`. Expected: all passed, 0 failed.

### Task 2: `trajectories` in the circuit model

**Files:**
- Modify: `src/lib/circuit.js`
- Test: `tests/composer.test.mjs`

**Interfaces:**
- Consumes: `gateRotation`, `rotateVec` from Task 1; `State.apply1`, `State.bloch`.
- Produces: `trajectories(circuit, uptoCol = COLUMNS - 1, samples = 24) -> { paths: [x,y,z][][] (one per qubit, all the same length), marks: number[][] (per qubit, path indices at the end of each column with a gate on that qubit's own wires g.q or g.target), steps: { col, start, end }[] (path index range of each column with gates) }`.

- [ ] **Step 1: Write the failing tests** (in `tests/composer.test.mjs`, before the summary line):
  - empty 2-qubit circuit: `paths` = `[[[0,0,1]],[[0,0,1]]]`, `marks` = `[[],[]]`, `steps` = `[]`.
  - for 30 seeded random circuits on 3 qubits using every gate type (angles 15° to 345°), for each `step` and qubit: `paths[q][step.end]` equals `simulate(circuit, step.col).bloch(q)` within 1e-9; all paths equal length.
  - continuity: consecutive points of every random path are closer than 2π/24 + 1e-9.
  - H at col 0 on |0⟩: 25 points, every point length 1 within 1e-9, point 12 equals `rotateVec([0,0,1], H_AXIS, Math.PI/2)`.
  - Rx(270°) at col 0: point 8 is (0, −1, 0), last point is (0, 1, 0).
  - H(q0) col 0, CX(0→1) col 1: last point of both qubits has length < 1e-9; q0 point 36 (half way through col 1) has length in (0.1, 0.9); q0 lengths in col 1 never increase.
  - H(q0) col 0, SWAP(0,1) col 1: ends q0 (0,0,1), q1 (1,0,0); q0 point 36 has length < 0.99.
  - H(q0), H(q1) col 0, CZ col 1: both ends length < 1e-9.
  - a single X at col 3: path length 25, `marks[0]` = `[24]`, `marks[1]` = `[]`, `steps` = `[{ col: 3, start: 0, end: 24 }]`.
  - H col 0, X col 1 on q0 with `uptoCol = 0`: path length 25.
- [ ] **Step 2:** Run `node tests/composer.test.mjs`. Expected: FAIL (`trajectories` is not exported).
- [ ] **Step 3: Implement** `trajectories`: start from `new State(n)`; for each column with gates (≤ uptoCol, ascending), keep the state at the column start; for k = 1..samples, t = k/samples, clone the start state and apply every gate of the column at fraction t (single: the 2×2 `[[c − i s n_z, −i s n_x − s n_y],[−i s n_x + s n_y, c + i s n_z]]` with c = cos(tθ/2), s = sin(tθ/2); CX: `apply1(target, X^t, [control])` with X^t = I + (e^{iπt} − 1)|−⟩⟨−|; CZ: `cphase(control, target, πt)`; SWAP: mix the |01⟩/|10⟩ amplitude pairs with the singlet projector); push each qubit's `bloch`. After the column, continue from the t = 1 state built with `applyGate` (exact endpoints).
- [ ] **Step 4:** Run `node tests/composer.test.mjs`. Expected: all passed, 0 failed.

### Task 3: Lines, dots and gliding in the sphere renderer

**Files:**
- Modify: `src/three/multiBloch.js`

**Interfaces:**
- Consumes: `trajectories` output; `toThree`, `COLORS` from `blochModel.js`.
- Produces: on the object returned by `createMultiBloch`: `setPaths(paths, marks)` (draws, no animation), `glide(fromIndex) -> void` (arrows move along every path from `fromIndex` to the end, about 25 ms per point, capped at 2.4 s; instant under reduced motion; a new `glide`, `setPaths`, `setCount` or `setVectors` cancels a running one and leaves arrows at the path ends).

- [ ] **Step 1:** Per sphere scene add a `THREE.Line` (signal colour, opacity 0.85) and a small group of ink dots (sphere meshes, radius 0.035) at the `marks` points; points use `toThree(v)` so inside points stay inside.
- [ ] **Step 2:** Implement `glide` with `requestAnimationFrame`, setting each model's vector to the sampled point (the model already shows the centre dot for a near-zero vector) and `needs = true` every frame.
- [ ] **Step 3:** Run `npm run build`. Expected: built, no errors.

### Task 4: Wire into the composer

**Files:**
- Modify: `src/pages/Composer.jsx`, `src/styles/composer.css` (only if the Play button needs placing)

**Interfaces:**
- Consumes: `trajectories` (Task 2), `setPaths` and `glide` (Task 3).

- [ ] **Step 1:** `const traj = useMemo(() => trajectories(circuit, runTo), [circuit, runTo]);` and an effect after the existing sphere effect calling `setPaths(traj.paths, traj.marks)`.
- [ ] **Step 2:** In `commit`, when the new circuit has exactly one more gate than the old, the added gate's column is ≥ every other gate's column and ≤ `runTo`, remember that column; after `setPaths`, call `glide(step.start)` for that column's step. Otherwise no glide.
- [ ] **Step 3:** In the spheres' `out__head`, add `<Button label="Play the paths" variant="ghost" size="sm" onClick={() => multi.current.glide(0)} />`, disabled when `traj.steps.length === 0`. Change the head hint to "drag to turn them; the orange line is each qubit’s path".
- [ ] **Step 4:** Run `npm test` and `npm run build`. Expected: every suite 0 failed; build OK.
- [ ] **Step 5: Browser check** (dev server via preview_start `vite`): load the Bell example: q0 traces H's half turn to |+⟩, then both lines sink to the centre during CNOT. Add an H on q0 at step 3: arrows glide along the new piece. Move the step slider to 1: lines end at step 1. Play replays. 6 qubits with full columns: no console errors. Phone width 375 px: no overflow. Screenshot for the user.

---

## Final checks

- `npm test` (all suites 0 failed), `npm run build` OK.
- sloplint on `/composer/` (`node $HOME/.claude/skills/hallmark/scripts/sloplint.mjs --scope app --url http://localhost:5173/composer/`): no new FAILs from this change.
- Fresh reviewer on the whole branch with the Review Focus above.
