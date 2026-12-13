// The circuit model behind the composer: a grid of up to 6 wires and COLUMNS time steps.
// Pure functions, no DOM, so node tests can check exactly what the page shows.
//
// A circuit is { qubits, gates: [{ id, type, col, q, target?, angle? }] }.
//   single-qubit: q is the wire.
//   two-qubit (CX, CZ, SWAP): q is the control (or first wire), target is the other wire.
// Qubit 0 is the top wire and the LEFTMOST digit of every ket: |q0 q1 ... q(n-1)>.
import { State, rx, ry, rz } from './quantum.js';
import { gateRotation } from './rotation.js';

export const MAX_QUBITS = 6;
export const COLUMNS = 12;

export const GATE_INFO = {
  H: { label: 'H', name: 'Hadamard', kind: 'single', blurb: 'Swaps |0⟩ with |+⟩: an even superposition.' },
  X: { label: 'X', name: 'Pauli X (NOT)', kind: 'single', blurb: 'Flips |0⟩ and |1⟩: half a turn about the x axis.' },
  Y: { label: 'Y', name: 'Pauli Y', kind: 'single', blurb: 'Half a turn about the y axis.' },
  Z: { label: 'Z', name: 'Pauli Z', kind: 'single', blurb: 'Half a turn about the z axis: flips the phase of |1⟩.' },
  S: { label: 'S', name: 'S (phase 90°)', kind: 'single', blurb: 'A quarter turn about the z axis.' },
  SDG: { label: 'S†', name: 'S dagger', kind: 'single', blurb: 'A quarter turn back about the z axis.' },
  T: { label: 'T', name: 'T (phase 45°)', kind: 'single', blurb: 'An eighth of a turn about the z axis.' },
  TDG: { label: 'T†', name: 'T dagger', kind: 'single', blurb: 'An eighth of a turn back about the z axis.' },
  RX: { label: 'Rx', name: 'Rotation about x', kind: 'single', angle: true, blurb: 'Turns the arrow by your angle about the x axis.' },
  RY: { label: 'Ry', name: 'Rotation about y', kind: 'single', angle: true, blurb: 'Turns the arrow by your angle about the y axis.' },
  RZ: { label: 'Rz', name: 'Rotation about z', kind: 'single', angle: true, blurb: 'Turns the arrow by your angle about the z axis.' },
  CX: { label: 'CNOT', name: 'Controlled NOT', kind: 'double', blurb: 'Flips the target when the control is 1. Makes entanglement.' },
  CZ: { label: 'CZ', name: 'Controlled Z', kind: 'double', blurb: 'Flips the phase of |11⟩.' },
  SWAP: { label: 'SWAP', name: 'Swap', kind: 'double', blurb: 'Exchanges two qubits.' },
};

export const isDouble = (type) => GATE_INFO[type]?.kind === 'double';

// The wires a gate touches (for a two-qubit gate, every wire between control and target is blocked).
export function wiresOf(g) {
  if (!isDouble(g.type)) return [g.q];
  const lo = Math.min(g.q, g.target), hi = Math.max(g.q, g.target);
  return Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
}

export function isFree(circuit, col, wires, ignoreId = null) {
  return !circuit.gates.some((g) => g.id !== ignoreId && g.col === col && wiresOf(g).some((w) => wires.includes(w)));
}

let nextId = 1;
export function addGate(circuit, gate) {
  const g = { id: `g${nextId++}`, ...gate };
  if (g.col < 0 || g.col >= COLUMNS) return circuit;
  if (g.q < 0 || g.q >= circuit.qubits) return circuit;
  if (isDouble(g.type) && (g.target === undefined || g.target === g.q || g.target < 0 || g.target >= circuit.qubits)) return circuit;
  if (!isFree(circuit, g.col, wiresOf(g))) return circuit;
  return { ...circuit, gates: [...circuit.gates, g] };
}

export function removeGate(circuit, id) {
  return { ...circuit, gates: circuit.gates.filter((g) => g.id !== id) };
}

export function updateGate(circuit, id, patch) {
  return { ...circuit, gates: circuit.gates.map((g) => (g.id === id ? { ...g, ...patch } : g)) };
}

// Changing the qubit count drops gates on wires that no longer exist.
export function setQubits(circuit, n) {
  n = Math.max(1, Math.min(MAX_QUBITS, n));
  return { qubits: n, gates: circuit.gates.filter((g) => wiresOf(g).every((w) => w < n) && (!isDouble(g.type) || g.target < n)) };
}

export function applyGate(state, g) {
  const a = ((g.angle ?? 90) * Math.PI) / 180;
  switch (g.type) {
    case 'H': return state.h(g.q);
    case 'X': return state.x(g.q);
    case 'Y': return state.y(g.q);
    case 'Z': return state.z(g.q);
    case 'S': return state.s(g.q);
    case 'SDG': return state.sdg(g.q);
    case 'T': return state.t(g.q);
    case 'TDG': return state.tdg(g.q);
    case 'RX': return state.apply1(g.q, rx(a));
    case 'RY': return state.apply1(g.q, ry(a));
    case 'RZ': return state.apply1(g.q, rz(a));
    case 'CX': return state.cx(g.q, g.target);
    case 'CZ': return state.cz(g.q, g.target);
    case 'SWAP': return state.swap(g.q, g.target);
    default: return state;
  }
}

// Run the circuit column by column (left to right); within a column gates touch different wires, so order does not matter.
export function simulate(circuit, uptoCol = COLUMNS - 1) {
  const s = new State(circuit.qubits);
  const ordered = [...circuit.gates].filter((g) => g.col <= uptoCol).sort((a, b) => a.col - b.col || a.q - b.q);
  for (const g of ordered) applyGate(s, g);
  return s;
}

// ---------- each qubit's path through the circuit ----------
// Every column runs smoothly from "not started" (t = 0) to "done" (t = 1), all its gates together, and each
// qubit's Bloch vector is sampled on the way. A single-qubit gate turns the arrow about its own axis by t times
// its angle (the same turn the Bloch sphere page draws). A two-qubit gate is U = exp(iπP) for a projector P,
// so its fraction is U^t = I + (e^{iπt} − 1) P; when it entangles, the qubits' arrows pull into the ball.

// cos(θ/2) I − i sin(θ/2) n·σ as a 2x2 matrix of [re, im] entries
function rotationMatrix([nx, ny, nz], theta) {
  const c = Math.cos(theta / 2), s = Math.sin(theta / 2);
  return [[[c, -s * nz], [-s * ny, -s * nx]], [[s * ny, -s * nx], [c, s * nz]]];
}

// X^t = I + (e^{iπt} − 1)|−⟩⟨−|, with |−⟩⟨−| = [[1, −1], [−1, 1]] / 2
function xPower(t) {
  const er = (Math.cos(Math.PI * t) - 1) / 2, ei = Math.sin(Math.PI * t) / 2;
  return [[[1 + er, ei], [-er, -ei]], [[-er, -ei], [1 + er, ei]]];
}

// SWAP^t = I + (e^{iπt} − 1) |S⟩⟨S| with the singlet |S⟩ = (|01⟩ − |10⟩)/√2: mixes each |…0…1…⟩, |…1…0…⟩ pair
function swapPower(state, a, b, t) {
  const ba = state.bit(a), bb = state.bit(b);
  const fr = (Math.cos(Math.PI * t) - 1) / 2, fi = Math.sin(Math.PI * t) / 2; // (e^{iπt} − 1)/2
  const { re, im } = state;
  for (let i = 0; i < state.size; i++) {
    if (!(i & ba) || (i & bb)) continue; // i has a = 1, b = 0
    const j = (i & ~ba) | bb;            // j has a = 0, b = 1
    // the singlet part of (amp_j |01⟩ + amp_i |10⟩) is (amp_j − amp_i)/√2; add (e^{iπt} − 1)/2 (amp_j − amp_i) (1, −1)
    const dr = re[j] - re[i], di = im[j] - im[i];
    const kr = fr * dr - fi * di, ki = fr * di + fi * dr;
    re[j] += kr; im[j] += ki;
    re[i] -= kr; im[i] -= ki;
  }
  return state;
}

function applyFraction(state, g, t) {
  switch (g.type) {
    case 'CX': return state.apply1(g.target, xPower(t), [g.q]);
    case 'CZ': return state.cphase(g.q, g.target, Math.PI * t);
    case 'SWAP': return swapPower(state, g.q, g.target, t);
    default: {
      const [axis, angle] = gateRotation(g.type, g.angle ?? 90);
      return state.apply1(g.q, rotationMatrix(axis, angle * t));
    }
  }
}

export function trajectories(circuit, uptoCol = COLUMNS - 1, samples = 24) {
  const n = circuit.qubits;
  const s = new State(n);
  const paths = Array.from({ length: n }, (_, q) => [s.bloch(q)]);
  const marks = Array.from({ length: n }, () => []);
  const steps = [];
  const cols = [...new Set(circuit.gates.filter((g) => g.col <= uptoCol).map((g) => g.col))].sort((a, b) => a - b);
  for (const col of cols) {
    const gates = circuit.gates.filter((g) => g.col === col);
    const start = paths[0].length - 1;
    for (let k = 1; k < samples; k++) {
      const mid = s.clone();
      for (const g of gates) applyFraction(mid, g, k / samples);
      for (let q = 0; q < n; q++) paths[q].push(mid.bloch(q));
    }
    for (const g of gates) applyGate(s, g); // the exact end of the step
    for (let q = 0; q < n; q++) paths[q].push(s.bloch(q));
    const end = paths[0].length - 1;
    steps.push({ col, start, end });
    for (const g of gates) {
      marks[g.q].push(end);
      if (isDouble(g.type)) marks[g.target].push(end);
    }
  }
  return { paths, marks, steps };
}

// A point part way along a path: `at` counts sample positions (1.5 is half way from point 1 to point 2).
// Positions before the start or past the end clamp to the ends, so an animation can never read outside the path.
export function pointAlong(path, at) {
  if (!path.length) return null;
  const x = Math.max(0, Math.min(at, path.length - 1));
  const i = Math.floor(x), f = x - i;
  const a = path[i], b = path[Math.min(i + 1, path.length - 1)];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}

// ---------- formatting the state for people ----------

const EPS = 1e-9;
const SPECIAL = [
  [1, '1'], [Math.SQRT1_2, '1/√2'], [0.5, '1/2'], [1 / Math.sqrt(8), '1/(2√2)'], [0.25, '1/4'],
  [1 / Math.sqrt(32), '1/(4√2)'], [0.125, '1/8'], [Math.sqrt(3) / 2, '√3/2'],
];

// A real number as a short exact form when it is one of the common values, else 3 decimals.
export function niceReal(v) {
  const a = Math.abs(v);
  for (const [val, txt] of SPECIAL) if (Math.abs(a - val) < 1e-6) return (v < 0 ? '−' : '') + txt;
  return (v < 0 ? '−' : '') + a.toFixed(3);
}

// A complex amplitude as text: "1/√2", "−i/2", "0.354 + 0.354i", "e^{iπ/4}/2"-style is avoided for clarity.
export function niceComplex(re, im) {
  const r = Math.abs(re) < 1e-6 ? 0 : re, m = Math.abs(im) < 1e-6 ? 0 : im;
  if (m === 0) return niceReal(r);
  if (r === 0) {
    const t = niceReal(m);
    return t === '1' ? 'i' : t === '−1' ? '−i' : t.includes('/') ? t.replace(/^(−?)1\//, '$1i/') : `${t}i`;
  }
  if (Math.abs(Math.abs(r) - Math.abs(m)) < 1e-6) {
    // equal parts: (±1 ± i) times a common size
    const size = niceReal(Math.abs(r));
    const sign = (x) => (x < 0 ? '−' : '');
    return `(${sign(r)}1 ${m < 0 ? '−' : '+'} i)·${size}`;
  }
  return `${niceReal(r)} ${m < 0 ? '−' : '+'} ${Math.abs(m).toFixed(3)}i`;
}

export function terms(state, { all = false } = {}) {
  const out = [];
  for (let i = 0; i < state.size; i++) {
    const re = state.re[i], im = state.im[i];
    const p = re * re + im * im;
    if (!all && p < EPS) continue;
    out.push({ index: i, bits: state.label(i), re, im, p, text: niceComplex(re, im) });
  }
  return out;
}

// The whole state as one line: |ψ⟩ = a|00⟩ + b|11⟩
export function equation(state, opts = {}) {
  const all = terms(state, opts);
  if (!all.length) return '|ψ⟩ = 0';
  // max: show only the first few terms, then say how many more there are
  const t = opts.max && all.length > opts.max ? all.slice(0, opts.max) : all;
  const more = all.length - t.length;
  const name = opts.name || '|ψ⟩';
  return name + ' = ' + t.map((x, i) => {
    let c = x.text;
    const compound = /[+]| − /.test(c) && !c.startsWith('(');
    // a single negative term (−1/√2, −i/2) moves its minus into the sum; a compound one keeps it inside brackets
    const neg = !compound && c.startsWith('−');
    if (neg) c = c.slice(1);
    const wrapped = compound ? `(${c})` : c;
    const coef = wrapped === '1' ? '' : wrapped;
    const sign = i === 0 ? (neg ? '−' : '') : neg ? ' − ' : ' + ';
    return `${sign}${coef}|${x.bits}⟩`;
  }).join('') + (more ? ` + … (${more} more terms)` : '');
}

// URL-safe sharing: "3;H0.0;CX1.0.1;RY2.2.45"
export function encode(circuit) {
  return [circuit.qubits, ...circuit.gates.map((g) => [g.type + g.col, g.q, g.target ?? '', g.angle ?? ''].join('.'))].join(';');
}
export function decode(text) {
  try {
    const [n, ...parts] = text.split(';');
    let c = { qubits: Math.max(1, Math.min(MAX_QUBITS, parseInt(n, 10) || 2)), gates: [] };
    for (const p of parts) {
      const [head, q, target, angle] = p.split('.');
      const m = head.match(/^([A-Z]+)(\d+)$/);
      if (!m || !GATE_INFO[m[1]]) continue;
      const g = { type: m[1], col: +m[2], q: +q };
      if (target !== '' && target !== undefined) g.target = +target;
      if (angle !== '' && angle !== undefined) g.angle = +angle;
      c = addGate(c, g);
    }
    return c;
  } catch { return null; }
}
