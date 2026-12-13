# Bloch Sphere Page Trajectory Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** The Bloch sphere page keeps the whole path of every gate applied since the path's start, as one orange line with ink dots at each gate's end, growing behind the arrow, with Undo, Reset and a Play button.

**Architecture:** A pure `gatePath(start, gates, samples)` in `src/lib/rotation.js` gives the sampled path and the gate-end indices. `src/three/blochStage.js` draws it (`setPath`) and animates the arrow with the line growing behind it (`animatePath`). `src/pages/Bloch.jsx` keeps the start vector and the gate list and draws the path whenever they change.

**Spec:** the design approved in chat on 2026-12-13 (follows `docs/superpowers/specs/2026-12-13-composer-trajectories-design.md`): one line per route; start at |0⟩, a "Start from" state, or wherever the ball is dragged or the θ/φ sliders put it (which clears the gate list); Undo removes the last piece; Reset clears; "Play the path" replays with the line growing, hidden under reduced motion.

## Global Constraints

- Gate turns use `gateRotation` (Rx(270°) goes the long way); 24 samples per gate; each gate's end is exactly `rotateVec(previous end, axis, angle)`.
- Copy rules: typographic apostrophes, no "·", no dashes in copy. Don't commit.

## Review Focus

1. Dragging the ball while a gate animates, or during Play: animation stops, line clears, gate list clears.
2. Undo during or right after Play: arrow and line agree with the shortened gate list.
3. A long session (50+ gates): the line keeps every piece (no 240-point cap) and stays quick.
4. Moving a θ/φ slider starts a new path from the slider's point.
5. Reduced motion: each gate's piece appears at once; no Play button.

---

### Task 1: `gatePath`
**Files:** `src/lib/rotation.js`, test `tests/rotation.test.mjs`
**Produces:** `gatePath(start, gates = [], samples = 24) -> { path: [x,y,z][], marks: number[] }`, gates as `{ type, angle }`.
- [ ] Tests first: empty gives `[start]` and `[]`; H from |0⟩ has 25 points ending at (1,0,0) with marks `[24]`; H, T, H from |0⟩ ends where `applyGate` on a `State` says and marks are `[24, 48, 72]`; Rx(270°) point 8 is (0,−1,0); path for `gates.slice(0, −1)` is a prefix of the full path; path[0] is the start. Run, see FAIL, implement, run, PASS.

### Task 2: stage drawing and animation
**Files:** `src/three/blochStage.js`
**Produces:** `setPath(path, marks)` (draw, no animation), `animatePath(path, marks, from) -> Promise` (line grows from `from` with the arrow; instant under reduced motion; `set`, drag or a new call stops it). Remove the old single-gate trail and `rotate`.
- [ ] Implement; `npm run build` OK.

### Task 3: page wiring
**Files:** `src/pages/Bloch.jsx`
- [ ] `start` state; history items `{ label, type, angle, before }`; `useMemo` path; effect calls `setPath` when not animating; `apply` animates the new piece then appends; presets, Reset, sliders and drags (`onChange` with `fromUser`) set `start` and clear history; Play button (hidden under reduced motion, disabled with no gates or while busy).
- [ ] `npm test`, `npm run build`, browser check (H → T → H route, Undo, drag clears, slider clears, Play, 375 px), screenshot.

## Final checks
`npm test`, `npm run build`, sloplint on `/bloch/`, fresh reviewer with the Review Focus.
