// node tests/qpe.test.mjs
import { qpeState, countingState, readoutProbabilities, estimate, powerOf, kickOrder } from '../src/lib/qpe.js';
import { qpeDistribution } from '../src/lib/quantum.js';

let pass = 0, fail = 0;
const near = (a, b, e = 1e-9) => Math.abs(a - b) < e;
const check = (n, ok, info = '') => { if (ok) pass++; else { fail++; console.log('FAIL', n, info); } };

for (let t = 1; t <= 6; t++) {
  for (const phi of [0, 0.125, 0.25, 0.3, 1 / 3, 0.5, 0.625, 0.8125, 0.99]) {
    // the staged circuit ends where the reference QPE ends (the order of the commuting controlled gates does not matter)
    const a = readoutProbabilities(phi, t), b = Array.from(qpeDistribution(phi, t));
    check(`matches reference t=${t} phi=${phi}`, a.every((x, i) => near(x, b[i])));
    // the target stays |1> at every stage
    for (let st = 1; st <= 4; st++) {
      const s = qpeState(phi, t, st);
      check(`target stays |1> t=${t} phi=${phi} stage=${st}`, near(s.bloch(t)[2], -1));
      check(`counting register is normalised t=${t} stage=${st}`, near(Array.from(countingState(s, t).probabilities()).reduce((x, y) => x + y, 0), 1));
    }
    // after kickback each counting qubit is |+> turned by 2 pi phi 2^(t-1-j)
    const k = qpeState(phi, t, 'kickback');
    for (let j = 0; j < t; j++) {
      const ang = 2 * Math.PI * phi * powerOf(t, j);
      const v = k.bloch(j);
      check(`kickback angle t=${t} phi=${phi} j=${j}`, near(v[0], Math.cos(ang), 1e-9) && near(v[1], Math.sin(ang), 1e-9) && near(v[2], 0));
    }
    // partial kickback: only the first n gates (bottom wire first) have turned their qubits
    const n = Math.floor(t / 2);
    const part = qpeState(phi, t, 'kickback', n);
    const done = new Set(kickOrder(t).slice(0, n));
    for (let j = 0; j < t; j++) if (!done.has(j)) check(`untouched qubit stays |+> t=${t} j=${j}`, near(part.bloch(j)[0], 1));
  }
}

// exact phases give certain answers; 1/3 peaks at the nearest value
check('0.625 with 3 qubits reads 101 for certain', near(estimate(0.625, 3).pBest, 1) && estimate(0.625, 3).best === 5);
check('1/3 with 3 qubits peaks at 3 (0.375)', estimate(1 / 3, 3).best === 3);
for (let t = 1; t <= 6; t++) check(`nearest readout has at least 4/pi^2 chance t=${t}`, estimate(0.3, t).pNearest >= 4 / Math.PI ** 2 - 1e-9);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
