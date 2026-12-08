// node tests/trotter.test.mjs
import {
  vec, applyPauli, expPauli, trotterEvolve, expmH, applyMatrix, fidelity, tfim, pauliExpCircuit, runCircuit,
  circuitMatrix, parseHamiltonian, trotterError, commute, magnetization, cloneVec, hamiltonianText,
} from '../src/lib/trotter.js';

let pass = 0, fail = 0;
const near = (a, b, e = 1e-9) => Math.abs(a - b) < e;
const check = (n, ok, info = '') => { if (ok) pass++; else { fail++; console.log('FAIL', n, info); } };
const sameVec = (a, b, e = 1e-9) => a.re.every((x, i) => near(x, b.re[i], e) && near(a.im[i], b.im[i], e));
const rand = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
function randomVec(n) {
  const v = vec(n); let norm = 0;
  for (let i = 0; i < v.re.length; i++) { v.re[i] = rand() - 0.5; v.im[i] = rand() - 0.5; norm += v.re[i] ** 2 + v.im[i] ** 2; }
  norm = Math.sqrt(norm); for (let i = 0; i < v.re.length; i++) { v.re[i] /= norm; v.im[i] /= norm; }
  return v;
}

// Pauli action on single qubits
{
  const one = vec(1, 0);
  const x = applyPauli(one, 'X'); check('X|0> = |1>', near(x.re[1], 1));
  const y = applyPauli(one, 'Y'); check('Y|0> = i|1>', near(y.im[1], 1) && near(y.re[1], 0));
  const y1 = applyPauli(vec(1, 1), 'Y'); check('Y|1> = -i|0>', near(y1.im[0], -1));
  const z1 = applyPauli(vec(1, 1), 'Z'); check('Z|1> = -|1>', near(z1.re[1], -1));
  const xz = applyPauli(vec(2, 3), 'XZ'); check('XZ|11> = -|01>', near(xz.re[1], -1));
  // P^2 = I on random states
  for (const p of ['XYZ', 'YYI', 'ZXY', 'IIY']) { const v = randomVec(3); check(`${p} squared is identity`, sameVec(applyPauli(applyPauli(v, p), p), v)); }
}

// e^{-i theta P} matches the matrix exponential
for (const p of ['X', 'Y', 'Z', 'XX', 'YY', 'ZZ', 'XYZ', 'ZIY']) {
  const n = p.length, v = randomVec(n), th = 0.731;
  const a = expPauli(cloneVec(v), p, th);
  const b = applyMatrix(expmH([{ coef: 1, pauli: p }], n, th), v);
  check(`expPauli ${p} equals expm`, sameVec(a, b, 1e-10));
}

// commuting terms: Trotter is exact
{
  const H = [{ coef: 0.7, pauli: 'ZZI' }, { coef: -0.4, pauli: 'IZZ' }, { coef: 0.3, pauli: 'ZIZ' }];
  const v = randomVec(3);
  check('commuting terms: one Trotter step is exact', sameVec(trotterEvolve(v, H, 1.3, 1, 1), applyMatrix(expmH(H, 3, 1.3), v), 1e-10));
  check('commute() spots commuting strings', commute('ZZI', 'IZZ') && !commute('XI', 'ZI') && commute('XX', 'ZZ') && !commute('XY', 'ZZ') === false);
}

// error scaling: first order ~ 1/n, second order ~ 1/n^2
{
  const H = [{ coef: 0.9, pauli: 'X' }, { coef: 0.6, pauli: 'Z' }];
  const U = expmH(H, 1, 2);
  const e1 = [trotterError(H, 1, 2, 10, 1, U), trotterError(H, 1, 2, 20, 1, U), trotterError(H, 1, 2, 40, 1, U)];
  const e2 = [trotterError(H, 1, 2, 10, 2, U), trotterError(H, 1, 2, 20, 2, U), trotterError(H, 1, 2, 40, 2, U)];
  check('first order halves when steps double', near(e1[0] / e1[1], 2, 0.15) && near(e1[1] / e1[2], 2, 0.1), e1.join());
  check('second order quarters when steps double', near(e2[0] / e2[1], 4, 0.3) && near(e2[1] / e2[2], 4, 0.15), e2.join());
  check('second order beats first order', e2[0] < e1[0]);
}

// the TFIM converges to the exact evolution
for (let n = 1; n <= 6; n++) {
  const H = tfim(n, 1, 0.8);
  check(`tfim n=${n} term count`, H.length === n - 1 + n);
  const v0 = vec(n, 0);
  const ex = applyMatrix(expmH(H, n, 1.5), v0);
  const f1 = fidelity(ex, trotterEvolve(v0, H, 1.5, 40, 1));
  const f2 = fidelity(ex, trotterEvolve(v0, H, 1.5, 40, 2));
  check(`tfim n=${n} first order close`, f1 > 0.99, f1);
  check(`tfim n=${n} second order closer`, f2 > 0.9999 && f2 >= f1 - 1e-12, f2);
  check(`tfim n=${n} magnetization starts at 1`, near(magnetization(v0), 1));
}
check('periodic chain adds one bond', tfim(4, 1, 1, true).length === 4 + 4 && tfim(2, 1, 1, true).length === 1 + 2);

// R_XX, R_YY, R_ZZ (and longer strings) from CNOTs and single-qubit gates equal e^{-i theta P}
for (const p of ['ZZ', 'XX', 'YY', 'XY', 'ZX', 'YZ', 'X', 'Y', 'Z', 'XYZ', 'ZIZ', 'YIX', 'ZZZZ', 'XYZYXZ']) {
  for (const th of [0.3, 1.1, -0.7]) {
    const n = p.length, v = randomVec(n);
    const a = runCircuit(pauliExpCircuit(p, th), v);
    const b = expPauli(cloneVec(v), p, th);
    check(`circuit for exp(-i ${th} ${p})`, sameVec(a, b, 1e-10));
  }
}
{
  // R_ZZ(phi) = diag(e^{-i phi/2}, e^{i phi/2}, e^{i phi/2}, e^{-i phi/2})
  const phi = 0.9, M = circuitMatrix(pauliExpCircuit('ZZ', phi / 2));
  check('R_ZZ is diagonal with the right phases', near(M.re[0], Math.cos(phi / 2)) && near(M.im[0], -Math.sin(phi / 2)) && near(M.im[5], Math.sin(phi / 2)) && near(M.re[1], 0));
}

// parser
{
  const a = parseHamiltonian('1.0 ZZI\n0.5 IZZ\n-0.8 XII');
  check('parse dense lines', a.ok && a.n === 3 && a.terms.length === 3 && near(a.terms[2].coef, -0.8));
  const b = parseHamiltonian('-1*Z0 Z1 - 0.5 X0 + 0.5*X1');
  check('parse indexed with signs', b.ok && b.n === 2 && b.terms.find((t) => t.pauli === 'ZZ').coef === -1 && b.terms.find((t) => t.pauli === 'XI').coef === -0.5);
  const c = parseHamiltonian('ZZ + ZZ + 2e-1 XX');
  check('combine repeats and read exponents', c.ok && c.terms.find((t) => t.pauli === 'ZZ').coef === 2 && near(c.terms.find((t) => t.pauli === 'XX').coef, 0.2));
  check('different lengths are an error', !parseHamiltonian('ZZ + XXX').ok);
  check('too many qubits is an error', !parseHamiltonian('XXXXXXX').ok);
  check('bad letters are an error', !parseHamiltonian('0.5 ZQ').ok);
  check('same qubit twice is an error', !parseHamiltonian('Z0 X0').ok);
  check('identity only is an error', !parseHamiltonian('3 II').ok);
  const d = parseHamiltonian('1.5 II + ZZ # comment');
  check('identity becomes a shift, comments ignored', d.ok && d.terms.length === 1 && near(d.identityShift, 1.5));
  check('lowercase works', parseHamiltonian('0.5 zz').ok);
  check('text round trip', hamiltonianText(tfim(3, 1, 0.5)) === '−ZZI − IZZ − 0.5 XII − 0.5 IXI − 0.5 IIX', hamiltonianText(tfim(3, 1, 0.5)));
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
