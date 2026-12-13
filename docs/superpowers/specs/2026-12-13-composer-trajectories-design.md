# Composer: each qubit's path on its Bloch sphere

## Intent

On the circuit composer, each qubit's Bloch sphere shows only where the qubit ends up. Students should see how it got there: a line that follows the arrow through every gate, so a circuit reads as motion. The most important case is entanglement: during a CNOT the arrow pulls into the ball, which is the clearest picture of what entangling does to one qubit.

## Goals

- One line per qubit, from |0⟩ through every step up to the "Show the state after step" slider.
- Single-qubit gates trace their real turn on the surface (H: half a turn about the axis between x and z; Rx, Ry, Rz by the gate's own angle, so Rx(270°) goes the long way).
- Two-qubit gates (CNOT, CZ, SWAP) run smoothly too; the line dips inside the ball when qubits become entangled.
- Gates in one column run together (they happen at the same moment).
- An ink dot marks the end of each step that moved the qubit.
- A new gate added at the end of the circuit makes the arrows glide along the new piece; a Play button replays the whole path; reduced motion shows lines without animation.

## Non-goals

- No change to the Bloch sphere page or other pages.
- No new gates, no change to the link format.

## Anti-goals

- No straight chords between step endpoints (they cut through the ball and are not a path).
- No jumping at two-qubit gates (it would hide entanglement).

## Approaches

1. **Run each step continuously and track every qubit (chosen).** Each column's gates are run as U^t for t from 0 to 1, all together, and each qubit's reduced Bloch vector is sampled. Exact and honest; the path is the real one for a smooth implementation of the gate.
2. Chords between step endpoints: cheap, but not a path.
3. Arcs for single-qubit gates only, a jump at two-qubit gates: inconsistent and hides entanglement.

## Decided

- Single-qubit gate at fraction t: the rotation about the gate's Bloch axis by t times its angle (same axes and angles as the Bloch sphere page's `gateRotation`), as the 2×2 matrix cos(tθ/2) I − i sin(tθ/2) n·σ.
- Two-qubit gates at fraction t, each U = exp(iπP) for a projector P, so U^t = I + (e^{iπt} − 1) P:
  CNOT: P = |1⟩⟨1| ⊗ |−⟩⟨−| (controlled X^t); CZ: P = |11⟩⟨11| (controlled phase πt); SWAP: P = the singlet projector.
- At t = 1 every path ends exactly at the simulator's state for that step.
- Empty columns add no points. 24 samples per column with gates.
- Line in the signal colour (orange), step dots in ink. Dragging turns lines with their spheres.

## Left to the builder

Glide timing, line opacity, dot size, Play button label and placement.
