// node tests/protocols.test.mjs
import {
  TELEPORT_STEPS, DENSE_STEPS, teleportState, teleportBranches, bobAverage, bobShown, matchWith, fixFor,
  denseState, aliceGate, bellName, correlations, arrowCaption, correlationGloss, bobNote, mixSentence,
} from '../src/lib/protocols.js';
import { seededRandom } from '../src/lib/quantum.js';

let pass = 0, fail = 0;
const near = (a, b, e = 1e-9) => Math.abs(a - b) < e;
const len = (v) => Math.hypot(...v);
const check = (n, ok, info = '') => { if (ok) pass++; else { fail++; console.log('FAIL', n, info); } };

const OUTCOMES = [[0, 0], [0, 1], [1, 0], [1, 1]];
const BITS = OUTCOMES;
const rand = seededRandom(7);
const msgs = [];
for (let i = 0; i < 200; i++) msgs.push({ theta: Math.acos(1 - 2 * rand()), phi: 2 * Math.PI * rand() });
for (const theta of [0, Math.PI / 2, Math.PI]) for (const phi of [0, Math.PI / 2, Math.PI, 3 * Math.PI / 2]) msgs.push({ theta, phi });

check('teleport has 6 steps', TELEPORT_STEPS.length === 6 && TELEPORT_STEPS[0] === 'message' && TELEPORT_STEPS[5] === 'fix');
check('dense has 5 steps', DENSE_STEPS.length === 5 && DENSE_STEPS[0] === 'pair' && DENSE_STEPS[4] === 'decode');

for (const m of msgs) {
  const tag = `θ=${m.theta.toFixed(3)} φ=${m.phi.toFixed(3)}`;
  // Bob ends with the message, whatever Alice measured
  for (const o of OUTCOMES) {
    const f = matchWith(teleportState(m, 5, o).bloch(2), m);
    check(`teleport fidelity ${tag} ${o}`, near(f, 1), f);
  }
  // after Alice mixes, each of her four readings has chance 1/4
  const p = teleportState(m, 2, [0, 0]).probabilities();
  for (let k = 0; k < 4; k++) check(`outcome probability ¼ ${tag} ${k}`, near(p[2 * k] + p[2 * k + 1], 0.25), p[2 * k] + p[2 * k + 1]);
  // averaged over Alice's readings, Bob's qubit has no direction
  check(`bob average is zero ${tag}`, len(bobAverage(m)) < 1e-9, bobAverage(m));
  // what Bob's lab sphere shows
  const o = [1, 1];
  check(`bobShown at measure is empty ${tag}`, len(bobShown(m, 3, o)) < 1e-9);
  const br = teleportBranches(m)[3].vector, shown4 = bobShown(m, 4, o);
  check(`bobShown at send is the branch ${tag}`, shown4.every((x, i) => near(x, br[i])));
  check(`bobShown at fix is the message ${tag}`, near(matchWith(bobShown(m, 5, o), m), 1));
  // the shared pair: no direction of its own, perfectly correlated
  const s1 = teleportState(m, 1, [0, 0]);
  check(`pair entangled ${tag}`, len(s1.bloch(1)) < 1e-9 && len(s1.bloch(2)) < 1e-9);
  const c1 = correlations(s1, 1, 2);
  check(`pair correlations ${tag}`, near(c1.XX, 1) && near(c1.YY, -1) && near(c1.ZZ, 1), JSON.stringify(c1));
  // after mixing, q0 is partly entangled and the pair's correlations go fractional
  const s2 = teleportState(m, 2, [0, 0]);
  check(`partial at mix: q0 length ${tag}`, near(len(s2.bloch(0)), Math.abs(Math.cos(m.theta))));
  const c2 = correlations(s2, 1, 2);
  check(`partial at mix: correlations ${tag}`, near(c2.ZZ, Math.cos(m.theta)) && near(c2.XX, 1) && near(c2.YY, -Math.cos(m.theta)), JSON.stringify(c2));
}

check('branches fixes', JSON.stringify(teleportBranches(msgs[0]).map((b) => b.fix)) === JSON.stringify(['none', 'X', 'Z', 'X then Z']));
check('branches bits', JSON.stringify(teleportBranches(msgs[0]).map((b) => b.bits)) === JSON.stringify(OUTCOMES));
check('fixFor', OUTCOMES.map(fixFor).join() === 'none,X,Z,X then Z');

// pure: same inputs give the same state, inputs untouched
{
  const m = { theta: 1.1, phi: 2.2 }, o = [1, 0];
  const a = teleportState(m, 5, o), b = teleportState(m, 5, o);
  check('teleportState pure', a.re.every((x, i) => x === b.re[i]) && a.im.every((x, i) => x === b.im[i]));
  check('teleportState leaves inputs alone', m.theta === 1.1 && m.phi === 2.2 && o[0] === 1 && o[1] === 0);
  const bits = [1, 1];
  const d1 = denseState(bits, 4), d2 = denseState(bits, 4);
  check('denseState pure', d1.re.every((x, i) => x === d2.re[i]) && d1.im.every((x, i) => x === d2.im[i]));
  check('denseState leaves inputs alone', bits[0] === 1 && bits[1] === 1);
}

// superdense coding
const NAMES = ['Φ+', 'Ψ+', 'Φ−', 'Ψ−'];
const GATESFOR = ['I', 'X', 'Z', 'ZX'];
const CORR = [[1, -1, 1], [1, 1, -1], [-1, 1, 1], [-1, -1, -1]]; // XX, YY, ZZ
BITS.forEach((b, k) => {
  const p = denseState(b, 4).probabilities();
  check(`dense decode ${b}`, near(p[2 * b[0] + b[1]], 1), Array.from(p));
  for (const st of [2, 3]) {
    const s = denseState(b, st);
    check(`dense hidden ${b} stage ${st}`, len(s.bloch(0)) < 1e-9 && len(s.bloch(1)) < 1e-9);
  }
  const s = denseState(b, 2);
  check(`bell name ${b}`, bellName(s) === NAMES[k], bellName(s));
  check(`alice gate ${b}`, aliceGate(b) === GATESFOR[k], aliceGate(b));
  const c = correlations(s, 0, 1);
  check(`bell correlations ${b}`, near(c.XX, CORR[k][0]) && near(c.YY, CORR[k][1]) && near(c.ZZ, CORR[k][2]), JSON.stringify(c));
});
check('dense pair is Φ+', bellName(denseState([1, 1], 0)) === 'Φ+' && bellName(denseState([1, 1], 1)) === 'Φ+');
check('bellName of a product state is null', bellName(denseState([0, 0], 4)) === null);

// captions
check('arrowCaption full', arrowCaption(1) === 'its own direction');
check('arrowCaption empty', arrowCaption(0) === 'entangled: no direction of its own');
check('arrowCaption partial', arrowCaption(0.6) === 'partly entangled: arrow 0.60 long', arrowCaption(0.6));
check('gloss +1', correlationGloss(1) === 'always agree');
check('gloss −1', correlationGloss(-1) === 'always disagree');
check('gloss 0', correlationGloss(0) === 'no pattern');
check('gloss 0.6', correlationGloss(0.6) === 'agree 80% of the time', correlationGloss(0.6));

// final review fixes: Bob only learns his state when the bits land
{
  const m = { theta: 1, phi: 2 }, o = [0, 1];
  check('bobShown before the bits land is empty', len(bobShown(m, 4, o, false)) < 1e-9);
  const landed = bobShown(m, 4, o, true), br = teleportBranches(m)[1].vector;
  check('bobShown after the bits land is the branch', landed.every((x, i) => near(x, br[i])));
  check('bobShown defaults to landed', bobShown(m, 4, o).every((x, i) => near(x, br[i])));
  check('bobNote at measure', bobNote(3) === 'unknown to Bob: the four cases average to no direction');
  check('bobNote while the bits travel', bobNote(4, false) === 'unknown to Bob: the four cases average to no direction');
  check('bobNote after landing', bobNote(4, true) === null && bobNote(2) === null && bobNote(5) === null);
}
// the mix-step sentence follows the real arrow length |cos θ|
check('mixSentence pole 0', mixSentence(0).startsWith('Your message sits at a pole'), mixSentence(0));
check('mixSentence pole π', mixSentence(Math.PI).startsWith('Your message sits at a pole'), mixSentence(Math.PI));
check('mixSentence equator', mixSentence(Math.PI / 2).startsWith('Your message sits on the equator'), mixSentence(Math.PI / 2));
check('mixSentence partial', mixSentence(Math.PI / 3) === 'The message arrow has shrunk to 0.50: it is now partly entangled with the other two.', mixSentence(Math.PI / 3));

console.log(`protocols: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
