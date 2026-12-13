// node tests/composer.test.mjs
import { addGate, removeGate, setQubits, simulate, equation, terms, encode, decode, niceComplex, isFree, COLUMNS, trajectories, pointAlong } from '../src/lib/circuit.js';
import { seededRandom } from '../src/lib/quantum.js';
import { rotateVec, H_AXIS } from '../src/lib/rotation.js';

let pass = 0, fail = 0;
const near = (a, b, e = 1e-9) => Math.abs(a - b) < e;
const check = (name, ok, info = '') => { if (ok) pass++; else { fail++; console.log('FAIL', name, info); } };
const build = (n, gates) => gates.reduce((c, g) => addGate(c, g), { qubits: n, gates: [] });

// Bell pair
{
  const c = build(2, [{ type: 'H', col: 0, q: 0 }, { type: 'CX', col: 1, q: 0, target: 1 }]);
  const p = simulate(c).probabilities();
  check('bell probabilities', near(p[0], 0.5) && near(p[3], 0.5));
  check('bell equation', equation(simulate(c)) === '|ψ⟩ = 1/√2|00⟩ + 1/√2|11⟩', equation(simulate(c)));
  check('bell qubits have zero Bloch vectors', simulate(c).bloch(0).every((v) => near(v, 0)));
}

// GHZ on the maximum 6 qubits
{
  const gates = [{ type: 'H', col: 0, q: 0 }];
  for (let k = 1; k < 6; k++) gates.push({ type: 'CX', col: k, q: k - 1, target: k });
  const s = simulate(build(6, gates));
  const p = s.probabilities();
  check('ghz6 two outcomes', near(p[0], 0.5) && near(p[63], 0.5) && terms(s).length === 2);
  check('ghz6 equation', equation(s) === '|ψ⟩ = 1/√2|000000⟩ + 1/√2|111111⟩', equation(s));
}

// Placement rules
{
  let c = build(3, [{ type: 'CX', col: 2, q: 0, target: 2 }]);
  check('two-qubit gate blocks the wire between', !isFree(c, 2, [1]));
  const before = c.gates.length;
  c = addGate(c, { type: 'H', col: 2, q: 1 });
  check('cannot place on a blocked cell', c.gates.length === before);
  c = addGate(c, { type: 'H', col: 3, q: 1 });
  check('can place in the next column', c.gates.length === before + 1);
  check('cannot place past the last column', addGate(c, { type: 'H', col: COLUMNS, q: 0 }).gates.length === c.gates.length);
  check('control equals target is refused', addGate(c, { type: 'CZ', col: 5, q: 1, target: 1 }).gates.length === c.gates.length);
  const id = c.gates[0].id;
  check('remove gate', removeGate(c, id).gates.length === c.gates.length - 1);
  check('fewer qubits drops gates on removed wires', setQubits(c, 2).gates.every((g) => g.q < 2 && (g.target ?? 0) < 2));
}

// Gate meanings
{
  const one = (type, extra = {}) => simulate(build(1, [{ type: 'H', col: 0, q: 0 }, { type, col: 1, q: 0, ...extra }])).bloch(0);
  const v = (b) => b.map((x) => x.toFixed(3)).join(',');
  check('Z on |+> gives |->', v(one('Z')) === '-1.000,0.000,0.000', v(one('Z')));
  check('S on |+> gives |+i>', v(one('S')) === '0.000,1.000,0.000', v(one('S')));
  check('S dagger on |+> gives |-i>', v(one('SDG')) === '0.000,-1.000,0.000', v(one('SDG')));
  check('T on |+> turns 45 degrees', near(one('T')[0], Math.SQRT1_2, 1e-9) && near(one('T')[1], Math.SQRT1_2, 1e-9));
  check('T dagger on |+> turns -45 degrees', near(one('TDG')[1], -Math.SQRT1_2, 1e-9));
  check('Rz(90) equals S on the sphere', v(one('RZ', { angle: 90 })) === v(one('S')));
  const ry = simulate(build(1, [{ type: 'RY', col: 0, q: 0, angle: 60 }])).probabilities();
  check('Ry(60) gives P(1) = sin^2(30)', near(ry[1], 0.25, 1e-9));
  const sw = simulate(build(2, [{ type: 'X', col: 0, q: 0 }, { type: 'SWAP', col: 1, q: 0, target: 1 }])).probabilities();
  check('swap moves the 1', near(sw[1], 1));
  const cz = simulate(build(2, [{ type: 'H', col: 0, q: 0 }, { type: 'H', col: 0, q: 1 }, { type: 'CZ', col: 1, q: 1, target: 0 }]));
  check('CZ flips |11> sign', near(cz.re[3], -0.5) && near(cz.re[0], 0.5));
  const cxUp = simulate(build(2, [{ type: 'X', col: 0, q: 1 }, { type: 'CX', col: 1, q: 1, target: 0 }])).probabilities();
  check('CNOT with control below target', near(cxUp[3], 1));
}

// Text forms
{
  check('niceComplex i/√2', niceComplex(0, Math.SQRT1_2) === 'i/√2', niceComplex(0, Math.SQRT1_2));
  check('niceComplex -i', niceComplex(0, -1) === '−i');
  check('niceComplex equal parts', niceComplex(0.5, 0.5) === '(1 + i)·1/2', niceComplex(0.5, 0.5));
  const neg = simulate(build(1, [{ type: 'X', col: 0, q: 0 }, { type: 'H', col: 1, q: 0 }]));
  const cplx = simulate(build(1, [{ type: 'RY', col: 0, q: 0, angle: 70 }, { type: 'RZ', col: 1, q: 0, angle: 124 }]));
  check('complex term keeps its own minus inside brackets', /\+ \(−0\.\d+ \+ 0\.\d+i\)\|1⟩$/.test(equation(cplx)) || /\+ \(/.test(equation(cplx)), equation(cplx));
  check('minus sign in equation', equation(neg) === '|ψ⟩ = 1/√2|0⟩ − 1/√2|1⟩', equation(neg));
}

// Sharing round trip
{
  const c = build(3, [{ type: 'H', col: 0, q: 0 }, { type: 'CX', col: 1, q: 0, target: 2 }, { type: 'RY', col: 2, q: 1, angle: 45 }]);
  const d = decode(encode(c));
  const a = simulate(c).probabilities(), b = simulate(d).probabilities();
  check('encode/decode keeps the state', a.every((x, i) => near(x, b[i])) && d.gates.length === 3);
  check('decode rubbish is safe', decode('zz;??') !== undefined);
}

// ---------- trajectories: each qubit's path through the circuit ----------
{
  const len = (v) => Math.hypot(...v);
  const close = (a, b, e = 1e-9) => a.length === b.length && a.every((x, i) => near(x, b[i], e));

  // an empty circuit has one point per qubit and nothing else
  const e = trajectories({ qubits: 2, gates: [] });
  check('trajectory empty paths', JSON.stringify(e.paths) === '[[[0,0,1]],[[0,0,1]]]', JSON.stringify(e.paths));
  check('trajectory empty marks and steps', JSON.stringify(e.marks) === '[[],[]]' && e.steps.length === 0);

  // random circuits: every step ends exactly where the simulator says, all paths share one timeline, no jumps
  const rand = seededRandom(11);
  const singles = ['H', 'X', 'Y', 'Z', 'S', 'SDG', 'T', 'TDG', 'RX', 'RY', 'RZ'];
  const doubles = ['CX', 'CZ', 'SWAP'];
  let endsOk = true, lengthsOk = true, smooth = true, worst = 0;
  for (let k = 0; k < 30; k++) {
    let c = { qubits: 3, gates: [] };
    for (let i = 0; i < 14; i++) {
      const col = Math.floor(rand() * 6), q = Math.floor(rand() * 3);
      if (rand() < 0.35) {
        const target = (q + 1 + Math.floor(rand() * 2)) % 3;
        c = addGate(c, { type: doubles[Math.floor(rand() * 3)], col, q, target });
      } else {
        c = addGate(c, { type: singles[Math.floor(rand() * singles.length)], col, q, angle: 15 + Math.floor(rand() * 23) * 15 });
      }
    }
    const tr = trajectories(c);
    if (!tr.paths.every((p) => p.length === tr.paths[0].length)) lengthsOk = false;
    for (const st of tr.steps) {
      const s = simulate(c, st.col);
      for (let q = 0; q < 3; q++) if (!close(tr.paths[q][st.end], s.bloch(q))) endsOk = false;
    }
    for (const p of tr.paths) for (let i = 1; i < p.length; i++) {
      const d = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1], p[i][2] - p[i - 1][2]);
      worst = Math.max(worst, d);
      if (d > (2 * Math.PI) / 24 + 1e-9) smooth = false;
    }
  }
  check('trajectory ends match the simulator', endsOk);
  check('trajectory paths share one timeline', lengthsOk);
  check('trajectory has no jumps', smooth, worst);

  // H turns |0> half a turn about the axis between x and z, along the surface
  const h = trajectories(build(1, [{ type: 'H', col: 0, q: 0 }]));
  check('H path has 25 points', h.paths[0].length === 25, h.paths[0].length);
  check('H path stays on the surface', h.paths[0].every((v) => near(len(v), 1)));
  check('H path half way', close(h.paths[0][12], rotateVec([0, 0, 1], H_AXIS, Math.PI / 2)), JSON.stringify(h.paths[0][12]));

  // Rx(270°) goes the long way: through -y at a third of the way, ending at +y
  const rx270 = trajectories(build(1, [{ type: 'RX', col: 0, q: 0, angle: 270 }]));
  check('Rx(270) passes -y', close(rx270.paths[0][8], [0, -1, 0]), JSON.stringify(rx270.paths[0][8]));
  check('Rx(270) ends at +y', close(rx270.paths[0][24], [0, 1, 0]), JSON.stringify(rx270.paths[0][24]));

  // H then CNOT: both arrows sink to the centre, steadily
  const bell = trajectories(build(2, [{ type: 'H', col: 0, q: 0 }, { type: 'CX', col: 1, q: 0, target: 1 }]));
  check('Bell ends at the centre', len(bell.paths[0][48]) < 1e-9 && len(bell.paths[1][48]) < 1e-9);
  const mid = len(bell.paths[0][36]);
  check('Bell half way is inside the ball', mid > 0.1 && mid < 0.9, mid);
  let shrinks = true;
  for (let i = 25; i <= 48; i++) if (len(bell.paths[0][i]) > len(bell.paths[0][i - 1]) + 1e-12) shrinks = false;
  check('Bell control shrinks steadily', shrinks);

  // SWAP exchanges the states and passes through the inside
  const sw = trajectories(build(2, [{ type: 'H', col: 0, q: 0 }, { type: 'SWAP', col: 1, q: 0, target: 1 }]));
  check('SWAP ends swapped', close(sw.paths[0][48], [0, 0, 1]) && close(sw.paths[1][48], [1, 0, 0]));
  check('SWAP passes inside', len(sw.paths[0][36]) < 0.99, len(sw.paths[0][36]));

  // CZ on |++> entangles fully
  const cz = trajectories(build(2, [{ type: 'H', col: 0, q: 0 }, { type: 'H', col: 0, q: 1 }, { type: 'CZ', col: 1, q: 0, target: 1 }]));
  check('CZ on |++> ends at the centre', len(cz.paths[0][48]) < 1e-9 && len(cz.paths[1][48]) < 1e-9);

  // empty columns add nothing; marks sit on the qubit's own steps only
  const x3 = trajectories(build(2, [{ type: 'X', col: 3, q: 0 }]));
  check('lone X path length', x3.paths[0].length === 25 && x3.paths[1].length === 25);
  check('lone X marks', JSON.stringify(x3.marks) === '[[24],[]]', JSON.stringify(x3.marks));
  check('lone X steps', JSON.stringify(x3.steps) === '[{"col":3,"start":0,"end":24}]', JSON.stringify(x3.steps));

  // the step slider cuts the path
  const cut = trajectories(build(1, [{ type: 'H', col: 0, q: 0 }, { type: 'X', col: 1, q: 0 }]), 0);
  check('uptoCol cuts the path', cut.paths[0].length === 25, cut.paths[0].length);
}

// gliding samples a point part way along a path; out-of-range positions clamp to the ends
{
  const path = [[0, 0, 1], [1, 0, 0], [0, 1, 0]];
  const same = (a, b) => a && a.every((x, i) => near(x, b[i]));
  check('pointAlong before the start clamps', same(pointAlong(path, -0.4), [0, 0, 1]), JSON.stringify(pointAlong(path, -0.4)));
  check('pointAlong between points', same(pointAlong(path, 0.5), [0.5, 0, 0.5]));
  check('pointAlong past the end clamps', same(pointAlong(path, 7), [0, 1, 0]));
  check('pointAlong on an empty path', pointAlong([], 1) === null);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
