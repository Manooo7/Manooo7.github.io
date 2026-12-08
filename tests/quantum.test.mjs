// Run with: node tests/quantum.test.mjs
import { State, qpeDistribution, fromBloch, gcd, modPow, periodFindingDistribution, classicalPeriod, convergents, seededRandom } from '../src/lib/quantum.js';
import { H2_TERMS, vqeEnergy } from '../src/lib/vqe-model.js';

let failed = 0, passed = 0;
const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;
function check(name, ok, detail = '') {
  if (ok) passed++; else { failed++; console.log(`FAIL ${name} ${detail}`); }
}
const vec = (v) => v.map((x) => x.toFixed(4)).join(', ');

// Bloch vectors of the six cardinal states
{
  const cases = [
    ['|0>', new State(1), [0, 0, 1]],
    ['|1>', new State(1).x(0), [0, 0, -1]],
    ['|+>', new State(1).h(0), [1, 0, 0]],
    ['|->', new State(1).x(0).h(0), [-1, 0, 0]],
    ['|+i>', new State(1).h(0).s(0), [0, 1, 0]],
    ['|-i>', new State(1).h(0).sdg(0), [0, -1, 0]],
  ];
  for (const [n, s, want] of cases) {
    const b = s.bloch(0);
    check(`bloch ${n}`, b.every((x, i) => near(x, want[i])), vec(b));
  }
  const s = fromBloch(1.1, 2.3).bloch(0);
  check('fromBloch round trip', near(s[2], Math.cos(1.1)) && near(Math.atan2(s[1], s[0]), 2.3), vec(s));
}

// Qubit 0 is the leftmost digit
{
  const s = new State(2).x(1);
  check('x on qubit 1 gives |01> (index 1)', near(s.probabilities()[1], 1));
}

// Bell state and entanglement shrinks each Bloch vector to zero
{
  const s = new State(2).h(0).cx(0, 1);
  const p = s.probabilities();
  check('Bell probabilities', near(p[0], 0.5) && near(p[3], 0.5) && near(p[1], 0) && near(p[2], 0));
  const b = s.bloch(0);
  check('Bell qubit has zero Bloch vector', b.every((x) => near(x, 0)), vec(b));
}

// Dense coding: each pair of bits is decoded exactly
{
  const encode = { '00': [], '01': ['x'], '10': ['z'], '11': ['z', 'x'] };
  for (const [bits, ops] of Object.entries(encode)) {
    const s = new State(2).h(0).cx(0, 1);
    for (const op of ops) s[op](0);
    s.cx(0, 1).h(0);
    const idx = parseInt(bits, 2);
    check(`dense coding ${bits}`, near(s.probabilities()[idx], 1), Array.from(s.probabilities()).map((v) => v.toFixed(2)).join(' '));
  }
}

// Teleportation: Bob's qubit ends with the input's Bloch vector for every measurement outcome
{
  const theta = 1.234, phi = 4.321;
  const want = fromBloch(theta, phi).bloch(0);
  for (const m0 of [0, 1]) for (const m1 of [0, 1]) {
    const s = new State(3);
    s.ry(0, theta).rz(0, phi); // global phase only differs from fromBloch
    s.h(1).cx(1, 2);
    s.cx(0, 1).h(0);
    s.collapse(0, m0).collapse(1, m1);
    if (m1) s.x(2);
    if (m0) s.z(2);
    const got = s.bloch(2);
    check(`teleport outcome ${m0}${m1}`, got.every((x, i) => near(x, want[i], 1e-9)), `${vec(got)} vs ${vec(want)}`);
  }
}

// Grover on 3 qubits: two rounds give about 94.5% on the marked item
{
  const n = 3, marked = 5;
  const s = new State(n);
  for (let q = 0; q < n; q++) s.h(q);
  for (let k = 0; k < 2; k++) s.flipSigns([marked]).invertAboutMean();
  const p = s.probabilities()[marked];
  check('grover 3 qubits, 2 rounds', near(p, 0.9453125, 1e-6), p.toFixed(6));
  // invertAboutMean equals H^n (2|0><0| - I) H^n
  const a = new State(n); for (let q = 0; q < n; q++) a.h(q); a.flipSigns([marked]);
  const b = a.clone();
  a.invertAboutMean();
  for (let q = 0; q < n; q++) b.h(q);
  for (let i = 1; i < b.size; i++) { b.re[i] = -b.re[i]; b.im[i] = -b.im[i]; }
  for (let q = 0; q < n; q++) b.h(q);
  let same = true;
  for (let i = 0; i < a.size; i++) if (!near(a.re[i], b.re[i]) || !near(a.im[i], b.im[i])) same = false;
  check('diffusion as gates', same);
}

// QFT then inverse QFT returns the input
{
  const s = new State(4, 11).h(2).t(1);
  const before = s.clone();
  s.qft([0, 1, 2, 3]).qft([0, 1, 2, 3], true);
  let same = true;
  for (let i = 0; i < s.size; i++) if (!near(s.re[i], before.re[i]) || !near(s.im[i], before.im[i])) same = false;
  check('qft round trip', same);
  // QFT of |0...0> is uniform
  const u = new State(3).qft([0, 1, 2]).probabilities();
  check('qft of zero is uniform', Array.from(u).every((v) => near(v, 1 / 8)));
}

// Phase estimation: exact phases land on one outcome
const qpe = qpeDistribution;
{
  for (const [phi, t, y] of [[0.25, 3, 2], [0.625, 3, 5], [0.125, 3, 1], [0.3125, 4, 5]]) {
    const d = qpe(phi, t);
    check(`qpe phi=${phi} t=${t}`, near(d[y], 1, 1e-9), Array.from(d).map((v) => v.toFixed(2)).join(' '));
  }
  const d = qpe(1 / 3, 3);
  const best = d.indexOf(Math.max(...d));
  check('qpe 1/3 peaks at 3 (0.375)', best === 3, Array.from(d).map((v) => v.toFixed(3)).join(' '));
}

// Shor's period finding for N = 15
{
  check('gcd', gcd(48, 18) === 6);
  check('modPow', modPow(7, 4, 15) === 1 && modPow(2, 10, 1000) === 24);
  check('classical period of 7 mod 15', classicalPeriod(7, 15) === 4);
  const p = periodFindingDistribution(7, 15, 8);
  const sum = p.reduce((a, b) => a + b, 0);
  check('period distribution sums to 1', near(sum, 1, 1e-9), sum);
  check('period 4 gives peaks at 0, 64, 128, 192', [0, 64, 128, 192].every((y) => near(p[y], 0.25, 1e-9)));
  const c = convergents(192, 256, 15);
  check('continued fraction of 192/256 reaches 3/4', c.some((f) => f.num === 3 && f.den === 4), JSON.stringify(c));
}

// VQE for the hydrogen molecule: the lowest energy over the ansatz is the known ground energy
{
  let best = Infinity;
  for (let i = 0; i <= 20000; i++) {
    const th = (i / 20000) * 2 * Math.PI;
    best = Math.min(best, vqeEnergy(th));
  }
  check('H2 ground energy about -1.8573 Ha', near(best, -1.857275, 1e-4), best.toFixed(6));
  check('H2 terms list', H2_TERMS.length === 5);
}

// Sampling respects probabilities
{
  const s = new State(1).ry(0, 2 * Math.acos(Math.sqrt(0.8)));
  const c = s.sample(20000, seededRandom(7));
  check('sampling about 80/20', Math.abs(c[0] / 20000 - 0.8) < 0.01, c.join('/'));
}

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
