// node tests/vqe.test.mjs
import {
  H2_TERMS, H2_EXACT, H2_NUCLEAR, H2_BOND, CHEMICAL_ACCURACY, H2_START,
  h2HartreeFock, h2Ansatz, energy, groundState, vqeEnergy, H2_QUBITS, h2Columns, parseForVqe,
  measurementGroups, estimateEnergy, paramShiftGradient, descentStep, gradientDescent,
  hardwareAnsatz, seededStart, landscape, sliceDials, learningRate, wrapAngle, groundOverlap,
  ENTANGLEMENTS, entanglementLinks, twoLocal, uccsd, shiftGradient, h2Circuit,
} from '../src/lib/vqe.js';
import { State, seededRandom } from '../src/lib/quantum.js';
import { hamMatrix, parseHamiltonian } from '../src/lib/trotter.js';

let pass = 0, fail = 0;
const near = (a, b, e = 1e-9) => Math.abs(a - b) < e;
const check = (n, ok, info = '') => { if (ok) pass++; else { fail++; console.log('FAIL', n, info); } };

// ---------- Task 1: the hydrogen model and the exact ground state ----------
check('constants', H2_BOND === 0.735 && near(H2_NUCLEAR, 0.719969, 1e-6) && CHEMICAL_ACCURACY === 0.0016 && near(H2_START[0], 2 * Math.PI / 3) && near(H2_START[1], Math.PI / 3) && H2_QUBITS === 4);
check('terms order', H2_TERMS.map((t) => t.pauli).join() === 'IIII,ZIII,IZII,IIZI,IIIZ,ZZII,ZIZI,ZIIZ,IZZI,IZIZ,IIZZ,XXYY,XYYX,YXXY,YYXX'
  && H2_TERMS.every((t) => typeof t.meaning === 'string' && t.meaning.length > 10), H2_TERMS.map((t) => t.pauli).join());
const COEF = { IIII: -0.81054799, ZIII: 0.17218394, IZII: 0.17218394, IIZI: -0.22575348, IIIZ: -0.22575348, ZZII: 0.16892754, IIZZ: 0.17464342,
  IZIZ: 0.12091263, ZIIZ: 0.16614543, IZZI: 0.16614543, ZIZI: 0.12091263, XXYY: -0.0452328, XYYX: 0.0452328, YXXY: 0.0452328, YYXX: -0.0452328 };
check('coefficients', H2_TERMS.every((t) => near(t.coef, COEF[t.pauli], 1e-8)));

const BASIS = { '1100': -1.836968, '0011': -0.245218, '1010': -1.244585, '0101': -1.244585, '1001': -1.063653, '0110': -1.063653,
  '1000': -1.256339, '0100': -1.256339, '0000': 0, '1110': -1.160632, '1111': 0.214278 };
for (const [b, e] of Object.entries(BASIS)) {
  const v = energy(new State(4, parseInt(b, 2)), H2_TERMS);
  check(`basis energy |${b}>`, near(v, e, 1e-6), v);
}

const hf = h2HartreeFock();
check('hartree-fock is |1100>', hf.n === 4 && near(hf.re[0b1100], 1));
const a00 = h2Ansatz(0, 0);
check('ansatz at 0,0 is hartree-fock', Array.from({ length: 16 }, (_, i) => i).every((i) => near(a00.re[i], hf.re[i], 1e-12) && near(a00.im[i], hf.im[i], 1e-12)));

const g = groundState(H2_TERMS, 4);
check('exact ground', near(g.energy, -1.857275, 1e-6) && near(H2_EXACT, -1.857275, 1e-9) && g.degeneracy === 1, `${g.energy} ${g.degeneracy}`);

{
  let best = [Infinity, 0, 0];
  const N = 360;
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
    const a = -Math.PI + (2 * Math.PI * i) / N, b = -Math.PI + (2 * Math.PI * j) / N;
    const e = energy(h2Ansatz(a, b), H2_TERMS);
    if (e < best[0]) best = [e, a, b];
  }
  check('ansatz reaches ground', near(best[0], g.energy, 1e-4), best[0]);
  check('minimum location', Math.abs(best[2]) < 1e-2 && Math.abs(best[1] * 180 / Math.PI + 13) < 1, best.slice(1).join());
  const p = h2Ansatz(-0.22689, 0).probabilities();
  check('ground composition', near(p[0b1100], 0.9872, 1e-3) && near(p[0b0011], 0.0128, 1e-3), Array.from(p).join());
}
{
  const r = seededRandom(5);
  let worst = 0;
  for (let k = 0; k < 10; k++) {
    const st = h2Ansatz((r() * 2 - 1) * Math.PI, 0);
    const nOp = [0, 1, 2, 3].reduce((acc, q) => acc + (1 - st.expectPauli('IIII'.slice(0, q) + 'Z' + 'IIII'.slice(q + 1))) / 2, 0);
    worst = Math.max(worst, Math.abs(nOp - 2));
  }
  check('electron number stays 2', worst < 1e-12, worst);
}
check('theta2 removes an electron', near(energy(h2Ansatz(0, Math.PI), H2_TERMS), -1.256339, 1e-6), energy(h2Ansatz(0, Math.PI), H2_TERMS));
{
  // the facts the step-3 and step-6 copy states
  const D = Math.PI / 180, E = (a, b) => energy(h2Ansatz(a * D, b * D), H2_TERMS);
  let worst = Infinity;
  for (let a = -60; a <= 60; a += 5) for (let b = -180; b <= 180; b += 5) worst = Math.min(worst, E(a, b) - E(a, 0));
  check('theta2 only raises the energy near Hartree-Fock', worst > -1e-12, worst);
  check('far from Hartree-Fock theta2 can add an electron and lower the energy', E(180, 180) < E(180, 0) && near(E(180, 180), -0.353325, 1e-5), `${E(180, 0)} ${E(180, 180)}`);
  const N = 72, z = [];
  for (let i = 0; i < N; i++) { z.push([]); for (let j = 0; j < N; j++) z[i].push(E(-180 + (360 * i) / N, -180 + (360 * j) / N)); }
  let minima = 0;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    let isMin = true;
    for (const [di, dj] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) if (z[(i + di + N) % N][(j + dj + N) % N] < z[i][j]) isMin = false;
    if (isMin) minima++;
  }
  check('the H2 landscape has a single valley', minima === 1, minima);
}
check('exchange weight', near(4 * Math.abs(H2_TERMS.find((t) => t.pauli === 'XXYY').coef), 0.180931, 1e-6));
check('totals', near(H2_EXACT + H2_NUCLEAR, -1.137306, 2e-6) && near(energy(hf, H2_TERMS) + H2_NUCLEAR, -1.116999, 2e-6));
check('vqeEnergy is the one-dial energy', near(vqeEnergy(0.7), energy(h2Ansatz(0.7, 0), H2_TERMS), 1e-12));
{
  const cols = h2Columns('0°', '0°');
  check('h2Columns', Array.isArray(cols) && cols.every((c) => Array.isArray(c.gates) && [1, 2, 3].includes(c.step)) && cols.some((c) => c.step === 3 && c.gates.length === 4));
}
{
  const big = parseForVqe('1 ZZZZZ');
  check('parseForVqe cap', !big.ok && big.errors[0].startsWith('This page takes up to 4 qubits') && big.errors[0].includes('5'), JSON.stringify(big.errors));
  const id = parseForVqe('2 IIII');
  check('parseForVqe identity', !id.ok && id.errors[0].includes('constant'), JSON.stringify(id.errors));
  const ok = parseForVqe('-1 ZZ');
  check('parseForVqe ok', ok.ok && ok.n === 2);
}

// groundState on small known cases; the vector satisfies H v = E v
function residual(terms, n, gs) {
  const M = hamMatrix(terms, n), N = M.N;
  let r = 0;
  for (let i = 0; i < N; i++) {
    let re = 0, im = 0;
    for (let k = 0; k < N; k++) {
      const ar = M.re[i * N + k], ai = M.im[i * N + k], br = gs.vector.re[k], bi = gs.vector.im[k];
      re += ar * br - ai * bi; im += ar * bi + ai * br;
    }
    re -= gs.energy * gs.vector.re[i]; im -= gs.energy * gs.vector.im[i];
    r += re * re + im * im;
  }
  return Math.sqrt(r);
}
const CASES = [
  { name: 'heisenberg', n: 2, terms: [{ pauli: 'XX', coef: 1 }, { pauli: 'YY', coef: 1 }, { pauli: 'ZZ', coef: 1 }], e: -3 },
  { name: 'field plus XX', n: 2, terms: [{ pauli: 'ZI', coef: 1 }, { pauli: 'IZ', coef: 1 }, { pauli: 'XX', coef: 0.5 }], e: -Math.sqrt(4.25) },
  { name: 'single Y', n: 1, terms: [{ pauli: 'Y', coef: 1 }], e: -1 },
  { name: 'H2', n: 4, terms: H2_TERMS, e: -1.857275 },
];
for (const c of CASES) {
  const gs = groundState(c.terms, c.n);
  check(`groundState ${c.name}`, near(gs.energy, c.e, 1e-6), gs.energy);
  check(`groundState vector ${c.name}`, residual(c.terms, c.n, gs) < 1e-8, residual(c.terms, c.n, gs));
  const norm = Array.from(gs.vector.re).reduce((s, x, i) => s + x * x + gs.vector.im[i] ** 2, 0);
  check(`groundState normalised ${c.name}`, near(norm, 1, 1e-9), norm);
}
{
  const gs = groundState([{ pauli: 'Y', coef: 1 }], 1);
  check('single Y ground is complex', Array.from(gs.vector.im).some((x) => Math.abs(x) > 0.1));
}

// ---------- Task 2: measurement, optimiser, general trial circuit, landscapes ----------
{
  const gr = measurementGroups(H2_TERMS);
  check('groups for H2', gr.length === 5 && gr[0].basis === 'ZZZZ' && JSON.stringify(gr[0].indices) === JSON.stringify([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    && gr.slice(1).every((x, k) => x.indices.length === 1 && x.indices[0] === 11 + k && x.basis === H2_TERMS[11 + k].pauli), JSON.stringify(gr));
  const g3 = measurementGroups([{ pauli: 'XX', coef: 1 }, { pauli: 'YY', coef: 1 }, { pauli: 'ZZ', coef: 1 }]);
  check('groups with Y', g3.length === 3 && g3[1].basis === 'YY', JSON.stringify(g3));
  const gi = measurementGroups([{ pauli: 'ZI', coef: 1 }, { pauli: 'IX', coef: 1 }]);
  check('qubit-wise commuting share a group', gi.length === 1 && gi[0].basis === 'ZX', JSON.stringify(gi));
}
{
  const st = h2Ansatz(-0.2269, 0), exact = energy(st, H2_TERMS);
  const big = estimateEnergy(st, H2_TERMS, 100000, seededRandom(3));
  check('estimate converges', Math.abs(big.energy - exact) < 5 * big.stderr && big.stderr < 0.002, `${big.energy} ${exact} ${big.stderr}`);
  check('identity term exact', big.terms[0].value === 1 && big.terms[0].stderr === 0);
  const s1 = estimateEnergy(h2Ansatz(1, 0.5), H2_TERMS, 1000, seededRandom(4)).stderr;
  const s2 = estimateEnergy(h2Ansatz(1, 0.5), H2_TERMS, 10000, seededRandom(5)).stderr;
  check('stderr scales', s1 / s2 > 2.5 && s1 / s2 < 4.0, s1 / s2);
  const tiny = estimateEnergy(h2Ansatz(1, 0.5), H2_TERMS, 10, seededRandom(6));
  check('shots 10', Number.isFinite(tiny.energy) && tiny.terms.every((t) => t.value >= -1 && t.value <= 1 && Number.isFinite(t.stderr)));
  // a Y-basis term is estimated correctly
  const ys = new State(1).h(0).s(0); // |+i>: <Y> = 1
  check('Y basis estimate', near(estimateEnergy(ys, [{ pauli: 'Y', coef: 1 }], 2000, seededRandom(8)).energy, 1, 1e-12));
}
const fH2 = (th) => energy(h2Ansatz(th[0], th[1]), H2_TERMS);
const ising3 = parseHamiltonian('-1 Z0 Z1 - 1 Z1 Z2 - 0.7 X0 - 0.7 X1 - 0.7 X2');
{
  const r = seededRandom(11);
  const hw = hardwareAnsatz(3, { layers: 2, rotations: 'ryrz' });
  const fHw = (th) => energy(hw.build(th), ising3.terms);
  let worst = 0;
  for (let k = 0; k < 20; k++) {
    for (const [f, cnt] of [[fH2, 2], [fHw, hw.count]]) {
      const th = Array.from({ length: cnt }, () => (r() * 2 - 1) * Math.PI);
      const gr = paramShiftGradient(f, th);
      gr.forEach((gv, i) => {
        const a = th.slice(), b = th.slice(); a[i] += 1e-5; b[i] -= 1e-5;
        worst = Math.max(worst, Math.abs(gv - (f(a) - f(b)) / 2e-5));
      });
    }
  }
  check('param shift matches finite difference', worst < 1e-6, worst);
}
{
  const path = gradientDescent({ f: fH2, theta0: H2_START, steps: 100 });
  check('descent includes start', path[0].theta[0] === H2_START[0] && near(path[0].energy, fH2(H2_START)));
  check('H2 descent reaches chemical accuracy', path.some((p) => p.energy - H2_EXACT < CHEMICAL_ACCURACY), path.at(-1).energy);
  const one = descentStep(fH2, H2_START);
  check('descentStep goes downhill', fH2(one) < fH2(H2_START));
}
{
  check('hardware count 2x1', hardwareAnsatz(2, { layers: 1 }).count === 4);
  check('hardware count 6x3 ryrz', hardwareAnsatz(6, { layers: 3, rotations: 'ryrz' }).count === 48);
  const h = hardwareAnsatz(3, { init: '101', layers: 1 });
  const z = h.build(new Array(h.count).fill(0));
  check('zero dials keep the starting bits', near(Math.abs(z.re[0b101]), 1), Array.from(z.re).join());
  const h2 = hardwareAnsatz(3, { init: '011', layers: 3, rotations: 'ryrz' });
  check('zero dials keep the starting bits, 3 layers', near(h2.build(new Array(h2.count).fill(0)).probabilities()[0b011], 1));
  const cols = h.columns(new Array(h.count).fill(0));
  check('columns are ProtocolCircuit columns', Array.isArray(cols) && cols.every((c) => Array.isArray(c.gates)));
  const st = seededStart(10);
  check('seededStart', st.length === 10 && st.every((x) => Math.abs(x) <= 0.1) && JSON.stringify(st) === JSON.stringify(seededStart(10)));
}
function runOwn(text, opts, steps) {
  const p = parseHamiltonian(text);
  const terms = [...p.terms, { pauli: 'I'.repeat(p.n), coef: p.identityShift }];
  const hw = hardwareAnsatz(p.n, opts);
  const f = (th) => energy(hw.build(th), terms);
  const path = gradientDescent({ f, theta0: seededStart(hw.count), steps, rate: learningRate(terms) });
  return { best: Math.min(...path.map((q) => q.energy)), exact: groundState(terms, p.n).energy };
}
{
  const c = runOwn('-1 Z0 Z1 - 1 Z1 Z2 - 0.7 X0 - 0.7 X1 - 0.7 X2', { layers: 2 }, 600);
  check('own descent 3-qubit Ising chain with RY', c.best - c.exact < 1e-3, `${c.best} ${c.exact}`);
  const a = runOwn('-1 ZZ - 0.7 XI - 0.7 IX', { layers: 2 }, 300);
  check('own descent real', a.best - a.exact < 1e-3, `${a.best} ${a.exact}`);
  const b = runOwn('0.5 XX + 0.5 YY + 0.3 ZI - 0.3 IZ', { layers: 2, rotations: 'ryrz' }, 400);
  check('own descent complex', b.best - b.exact < 1e-3, `${b.best} ${b.exact}`);
}
{
  const L = landscape((a, b) => energy(h2Ansatz(a, b), H2_TERMS), { size: 61 });
  check('landscape grid', L.size === 61 && L.z.length === 61 * 61 && L.min - H2_EXACT < 2e-3 && near(L.max, -0.225, 0.01), `${L.min} ${L.max}`);
  check('landscape row-major', near(L.z[0 * 61 + 30], energy(h2Ansatz(-Math.PI, 0), H2_TERMS), 1e-12));
}
check('sliceDials', JSON.stringify(sliceDials(4, [5, 5])) === '[3,2]' && JSON.stringify(sliceDials(4, [0, 0])) === '[0,1]' && JSON.stringify(sliceDials(2, [1, 3])) === '[1,0]',
  JSON.stringify([sliceDials(4, [5, 5]), sliceDials(4, [0, 0]), sliceDials(2, [1, 3])]));
{
  const ring = parseHamiltonian('1 ZZIIII\n1 IZZIII\n1 IIZZII\n1 IIIZZI\n1 IIIIZZ\n1 ZIIIIZ\n0.9 XIIIII\n0.9 IXIIII\n0.9 IIXIII\n0.9 IIIXII\n0.9 IIIIXI\n0.9 IIIIIX');
  const hw = hardwareAnsatz(6, { layers: 3, rotations: 'ryrz' });
  const f = (th) => energy(hw.build(th), ring.terms);
  const t0 = performance.now();
  paramShiftGradient(f, seededStart(hw.count));
  const ms = performance.now() - t0;
  check('48-dial gradient is fast', ms < 200, `${ms.toFixed(0)} ms`);
}

// ---------- final-review fixes ----------
check('learning rate for H2', near(learningRate(H2_TERMS), 0.4 / H2_TERMS.slice(1).reduce((x, t) => x + Math.abs(t.coef), 0), 1e-12));
check('learning rate scales down', near(learningRate([{ pauli: 'ZZ', coef: -3 }, { pauli: 'XI', coef: -2 }, { pauli: 'IX', coef: -2 }, { pauli: 'II', coef: 100 }]), 0.4 / 7, 1e-12));
{
  const s1 = runOwn('-3 ZZ - 2 XI - 2 IX', { layers: 2 }, 600);
  check('scaled Ising converges', s1.best - s1.exact < 1e-3, `${s1.best} ${s1.exact}`);
  const s2 = runOwn('-10 ZZ - 7 XI - 7 IX', { layers: 2 }, 600);
  check('scaled Ising x10 converges', s2.best - s2.exact < 1e-3, `${s2.best} ${s2.exact}`);
  const s3 = runOwn('2 ZZ + 1.5 XI', { layers: 2 }, 600);
  check('2 ZZ + 1.5 XI converges', s3.best - s3.exact < 1e-4, `${s3.best} ${s3.exact}`);
}
{
  // the reported error must match the real spread of repeated estimates (correlated terms in one setting)
  for (const [a, b] of [[90, 0], [45, 30], [-13, 0]]) {
    const st = h2Ansatz(a * Math.PI / 180, b * Math.PI / 180), r = seededRandom(21);
    const xs = [], ss = [];
    for (let k = 0; k < 600; k++) { const e = estimateEnergy(st, H2_TERMS, 1000, r); xs.push(e.energy); ss.push(e.stderr); }
    const mean = xs.reduce((x, y) => x + y, 0) / xs.length;
    const sd = Math.sqrt(xs.reduce((x, y) => x + (y - mean) ** 2, 0) / (xs.length - 1));
    const rep = ss.reduce((x, y) => x + y, 0) / ss.length;
    check(`stderr honest at ${a},${b}`, rep / sd > 0.88 && rep / sd < 1.12, (rep / sd).toFixed(3));
  }
}
check('wrapAngle', near(wrapAngle(347 * Math.PI / 180), -13 * Math.PI / 180, 1e-12) && near(wrapAngle(-Math.PI), Math.PI, 1e-12) && near(wrapAngle(0.5), 0.5, 1e-12) && near(wrapAngle(-7), -7 + 2 * Math.PI, 1e-12));
{
  const zz = groundState([{ pauli: 'ZZ', coef: 1 }], 2);
  check('degenerate ground space', zz.degeneracy === 2 && near(zz.energy, -1, 1e-9), zz.degeneracy);
  check('overlap with degenerate ground space', near(groundOverlap(zz, new State(2, 1)), 1, 1e-9) && near(groundOverlap(zz, new State(2, 2)), 1, 1e-9) && near(groundOverlap(zz, new State(2, 0)), 0, 1e-9));
  const h = groundState(H2_TERMS, 4);
  check('H2 ground is not degenerate', h.degeneracy === 1 && near(groundOverlap(h, h2Ansatz(-0.22689, 0)), 1, 1e-4));
  const y = groundState([{ pauli: 'Y', coef: 1 }], 1);
  check('complex ground overlap', y.degeneracy === 1 && near(groundOverlap(y, new State(1).h(0).sdg(0)), 1, 1e-9));
}

// ---------- choosing the ansatz (step 3): two-local with entanglement patterns, and UCCSD ----------
{
  const L = (n, p) => JSON.stringify(entanglementLinks(n, p));
  check('entanglement patterns', JSON.stringify(ENTANGLEMENTS) === '["linear","reverse_linear","circular","full","pairwise"]');
  check('linear 4', L(4, 'linear') === '[[0,1],[1,2],[2,3]]', L(4, 'linear'));
  check('reverse linear 4', L(4, 'reverse_linear') === '[[2,3],[1,2],[0,1]]', L(4, 'reverse_linear'));
  check('circular 4', L(4, 'circular') === '[[3,0],[0,1],[1,2],[2,3]]', L(4, 'circular'));
  check('full 4', L(4, 'full') === '[[0,1],[0,2],[0,3],[1,2],[1,3],[2,3]]', L(4, 'full'));
  check('pairwise 4', L(4, 'pairwise') === '[[0,1],[2,3],[1,2]]', L(4, 'pairwise'));
  check('circular 2 is a single link', L(2, 'circular') === '[[0,1]]', L(2, 'circular'));
  check('pairwise 3', L(3, 'pairwise') === '[[0,1],[1,2]]', L(3, 'pairwise'));

  const hf = h2HartreeFock();
  const sameState = (a, b) => Math.abs(groundOverlap({ vectors: [b], degeneracy: 1, energy: 0 }, a) - 1) < 1e-9;
  for (const ent of ENTANGLEMENTS) for (const rotations of ['ry', 'ryrz']) for (const layers of [1, 2, 3]) {
    const a = twoLocal(4, { init: '1100', layers, rotations, entanglement: ent });
    const okCount = a.count === (layers + 1) * 4 * (rotations === 'ryrz' ? 2 : 1) && a.kinds.length === a.count && a.kinds.every((k) => k === 'rot');
    check(`two-local ${ent} ${rotations} ${layers}: count`, okCount, a.count);
    check(`two-local ${ent} ${rotations} ${layers}: zero dials give |1100⟩`, sameState(a.build(new Array(a.count).fill(0)), hf));
    const links = a.columns(new Array(a.count).fill(0)).flatMap((c) => c.gates).filter((g) => g.kind === 'cx').map((g) => [g.control, g.wire]);
    check(`two-local ${ent} ${rotations} ${layers}: links drawn`, JSON.stringify(links) === JSON.stringify(Array.from({ length: layers }, () => entanglementLinks(4, ent)).flat()));
  }
  // the old step-8 circuit is two-local with linear links
  const old = hardwareAnsatz(3, { layers: 2, rotations: 'ryrz' }), lin = twoLocal(3, { layers: 2, rotations: 'ryrz', entanglement: 'linear' });
  const th = seededStart(old.count, 3);
  check('hardwareAnsatz is linear two-local', sameState(old.build(th), lin.build(th)));

  // UCCSD on H2: two singles that keep spin, one double
  const u = uccsd(4, '1100');
  check('UCCSD excitations', JSON.stringify(u.excitations) === '[{"from":[0],"to":[2]},{"from":[1],"to":[3]},{"from":[0,1],"to":[2,3]}]', JSON.stringify(u.excitations));
  check('UCCSD count and kinds', u.count === 3 && JSON.stringify(u.kinds) === '["exc","exc","exc"]');
  check('UCCSD zero dials give |1100⟩', sameState(u.build([0, 0, 0]), hf));
  check('no electrons, no excitations', uccsd(2, '00').count === 0 && uccsd(2, '11').count === 0);
  const rnd = seededRandom(5);
  let kept = true;
  for (let k = 0; k < 40; k++) {
    const s = u.build([0, 1, 2].map(() => (rnd() * 2 - 1) * Math.PI));
    let norm = 0;
    for (let i = 0; i < 16; i++) {
      const p = s.re[i] ** 2 + s.im[i] ** 2;
      norm += p;
      const bits = i.toString(2).padStart(4, '0');
      const up = +bits[0] + +bits[2], down = +bits[1] + +bits[3];
      if (p > 1e-20 && (up !== 1 || down !== 1)) kept = false; // one ↑ and one ↓ electron, always
    }
    if (!near(norm, 1, 1e-12)) kept = false;
  }
  check('UCCSD keeps 2 electrons, one of each spin, and the norm', kept);
  const d = u.build([0, 0, 0.7]);
  check('the double alone: cos|1100⟩ and sin|0011⟩', near(Math.abs(d.re[0b1100]), Math.cos(0.7)) && near(Math.abs(d.re[0b0011]), Math.sin(0.7)));

  // exact gradients: two-term for rotations, four-term for excitations, against finite differences
  const fd = (f, t, i, h = 1e-5) => { const a = t.slice(), b = t.slice(); a[i] += h; b[i] -= h; return (f(a) - f(b)) / (2 * h); };
  const fu = (t) => energy(u.build(t), H2_TERMS);
  let gu = true;
  for (let k = 0; k < 10; k++) {
    const t = [0, 1, 2].map(() => (rnd() * 2 - 1) * Math.PI);
    const g = shiftGradient(fu, t, u.kinds);
    g.forEach((gi, i) => { if (!near(gi, fd(fu, t, i), 1e-6)) gu = false; });
  }
  check('four-term rule matches finite differences (UCCSD)', gu);
  const tl = twoLocal(4, { init: '1100', layers: 1, rotations: 'ryrz', entanglement: 'full' });
  const ft = (t) => energy(tl.build(t), H2_TERMS);
  const t0 = seededStart(tl.count, 9).map((x) => x * 10);
  check('two-term rule matches finite differences (two-local)', shiftGradient(ft, t0, tl.kinds).every((gi, i) => near(gi, fd(ft, t0, i), 1e-6)));
  check('shiftGradient defaults to the two-term rule', JSON.stringify(shiftGradient(ft, t0)) === JSON.stringify(paramShiftGradient(ft, t0)));

  // UCCSD optimised from Hartree–Fock: the singles feel no pull (Brillouin), the double finds the exact energy
  const gHF = shiftGradient(fu, [0, 0, 0], u.kinds);
  check('Brillouin: no pull on the singles at Hartree–Fock', near(gHF[0], 0, 1e-12) && near(gHF[1], 0, 1e-12) && Math.abs(gHF[2]) > 1e-3, JSON.stringify(gHF));
  let t = [0, 0, 0];
  for (let k = 0; k < 300; k++) t = descentStep(fu, t, 0.4, u.kinds);
  check('UCCSD reaches the exact H2 energy', near(fu(t), H2_EXACT, 1e-6), fu(t));
  check('UCCSD singles stay at 0', near(t[0], 0, 1e-9) && near(t[1], 0, 1e-9), JSON.stringify(t));

  // the circuits the page offers
  check('h2Circuit two-dial', h2Circuit('two-dial').count === 2 && JSON.stringify(h2Circuit('two-dial').start) === JSON.stringify(H2_START));
  check('h2Circuit two-dial is the walkthrough circuit', sameState(h2Circuit('two-dial').build([0.3, 0.2]), h2Ansatz(0.3, 0.2)));
  check('h2Circuit uccsd starts at Hartree–Fock', JSON.stringify(h2Circuit('uccsd').start) === '[0,0,0]');
  const c2 = h2Circuit('two-local', { layers: 2, rotations: 'ry', entanglement: 'circular' });
  check('h2Circuit two-local count and start', c2.count === 12 && c2.start.length === 12 && c2.start.every((x) => Math.abs(x) <= 0.1));
  check('h2Circuit columns carry steps', c2.columns(c2.start).every((col) => [1, 2].includes(col.step)) && c2.columns(c2.start).some((col) => col.step === 1));
}

console.log(`vqe: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
