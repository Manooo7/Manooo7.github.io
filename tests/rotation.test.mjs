// The Bloch tool animates each gate as a rotation; check every rotation equals the simulator's gate.
import { rotateVec, gateRotation } from '../src/three/blochModel.js';
import { gatePath } from '../src/lib/rotation.js';
import { State } from '../src/lib/quantum.js';
import { fromBloch } from '../src/lib/quantum.js';
import { applyGate } from '../src/lib/circuit.js';
let pass = 0, fail = 0;
const types = ['X', 'Y', 'Z', 'H', 'S', 'SDG', 'T', 'TDG', 'RX', 'RY', 'RZ'];
for (let k = 0; k < 40; k++) {
  const th = (k * 0.37) % Math.PI, ph = (k * 1.13) % (2 * Math.PI);
  for (const t of types) {
    const angle = 17 + k * 7;
    const s = fromBloch(th, ph);
    const want = applyGate(s.clone(), { type: t, q: 0, angle }).bloch(0);
    const [axis, a] = gateRotation(t, angle);
    const got = rotateVec(s.bloch(0), axis, a);
    const ok = got.every((x, i) => Math.abs(x - want[i]) < 1e-9);
    if (ok) pass++; else { fail++; if (fail < 5) console.log('FAIL', t, got, want); }
  }
}
// gatePath: the Bloch page's whole route, one piece per gate
{
  const check = (n, ok, info = '') => { if (ok) pass++; else { fail++; console.log('FAIL', n, info); } };
  const close = (a, b) => a.every((x, i) => Math.abs(x - b[i]) < 1e-9);
  const e = gatePath([0, 0, 1]);
  check('gatePath empty', e.path.length === 1 && close(e.path[0], [0, 0, 1]) && e.marks.length === 0);
  const h = gatePath([0, 0, 1], [{ type: 'H' }]);
  check('gatePath H length and end', h.path.length === 25 && close(h.path[24], [1, 0, 0]) && JSON.stringify(h.marks) === '[24]', JSON.stringify(h.path[24]));
  const seq = [{ type: 'H' }, { type: 'T' }, { type: 'H' }];
  const hth = gatePath([0, 0, 1], seq);
  const s = new State(1);
  for (const g of seq) applyGate(s, { ...g, q: 0 });
  check('gatePath H T H ends where the simulator says', close(hth.path[hth.path.length - 1], s.bloch(0)), JSON.stringify(hth.path.at(-1)));
  check('gatePath H T H marks', JSON.stringify(hth.marks) === '[24,48,72]', JSON.stringify(hth.marks));
  const rx = gatePath([0, 0, 1], [{ type: 'RX', angle: 270 }]);
  check('gatePath Rx(270) goes the long way', close(rx.path[8], [0, -1, 0]), JSON.stringify(rx.path[8]));
  const short = gatePath([0, 0, 1], seq.slice(0, -1));
  check('gatePath undo is a prefix', short.path.every((v, i) => close(v, hth.path[i])) && short.path.length === 49);
  const start = [0.6, 0, 0.8];
  check('gatePath keeps its start', close(gatePath(start, [{ type: 'X' }]).path[0], start));
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
