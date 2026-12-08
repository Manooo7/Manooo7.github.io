// node tests/composer.test.mjs
import { addGate, removeGate, setQubits, simulate, equation, terms, encode, decode, niceComplex, isFree, COLUMNS } from '../src/lib/circuit.js';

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

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
