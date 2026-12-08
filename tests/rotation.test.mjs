// The Bloch tool animates each gate as a rotation; check every rotation equals the simulator's gate.
import { rotateVec, gateRotation } from '../src/three/blochModel.js';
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
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
