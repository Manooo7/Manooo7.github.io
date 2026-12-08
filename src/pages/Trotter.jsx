import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { Slider } from '@astryxdesign/core/Slider';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { Switch } from '@astryxdesign/core/Switch';
import { TextArea } from '@astryxdesign/core/TextArea';
import { TextInput } from '@astryxdesign/core/TextInput';
import { SiteHeader, SiteFooter } from '../components/Shell.jsx';
import LineChart from '../components/LineChart.jsx';
import GateCircuit from '../components/GateCircuit.jsx';
import { createTrotterSphere } from '../three/trotterSphere.js';
import { rotateVec } from '../three/blochModel.js';
import { niceComplex } from '../lib/circuit.js';
import {
  vec, cloneVec, expPauli, trotterError, expmH, trajectories, exactCurve, fidelity, magnetization, expectZ,
  tfim, pauliExpCircuit, circuitMatrix, parseHamiltonian, hamiltonianText, commute, fmtCoef,
} from '../lib/trotter.js';

const STEPS = ['Why we need it', 'First-order formula', 'Second-order formula', 'Building R_XX, R_YY, R_ZZ', 'Example: transverse-field Ising', 'Your Hamiltonian'];

// ---------- one qubit, H = a X + b Z, drawn on the sphere ----------
function singleQubitPaths(a, b, t, steps, order) {
  const r = Math.hypot(a, b) || 1e-9;
  const axis = [a / r, 0, b / r];
  const exact = Array.from({ length: 181 }, (_, k) => rotateVec([0, 0, 1], axis, (2 * r * t * k) / 180));
  const dt = t / steps;
  const AX = { X: [1, 0, 0], Z: [0, 0, 1] };
  const factors = order === 1
    ? [['X', a * dt], ['Z', b * dt]]
    : [['X', (a * dt) / 2], ['Z', b * dt], ['X', (a * dt) / 2]];
  let v = [0, 0, 1];
  const trotter = [v];
  const sub = Math.max(2, Math.ceil(60 / steps));
  for (let s = 0; s < steps; s++) {
    for (const [p, th] of factors) {
      for (let k = 1; k <= sub; k++) trotter.push(rotateVec(v, AX[p], (2 * th * k) / sub));
      v = rotateVec(v, AX[p], 2 * th);
    }
  }
  return { exact, trotter, axis };
}

function Sphere({ paths }) {
  const ref = useRef(null), sph = useRef(null);
  useEffect(() => { sph.current = createTrotterSphere(ref.current); return () => sph.current.dispose(); }, []);
  useEffect(() => { sph.current?.set(paths); }, [paths]);
  return (
    <div className="tsphere">
      <canvas ref={ref} className="tsphere__canvas" role="img" aria-label="Bloch sphere: the exact path in ink, the Trotter path in red, the rotation axis dashed" />
      <ul className="tsphere__key" aria-hidden="true">
        <li className="is-exact">exact evolution</li>
        <li className="is-trotter">Trotter steps</li>
        <li className="is-axis">axis of H</li>
      </ul>
    </div>
  );
}

const Math_ = ({ children }) => <p className="math">{children}</p>;

function Matrix({ M }) {
  const N = M.N;
  return (
    <table className="mat" aria-label="The 4 by 4 matrix of the circuit">
      <tbody>
        {Array.from({ length: N }, (_, i) => (
          <tr key={i}>{Array.from({ length: N }, (_, j) => <td key={j} className={Math.hypot(M.re[i * N + j], M.im[i * N + j]) < 1e-9 ? 'is-zero' : ''}>{Math.hypot(M.re[i * N + j], M.im[i * N + j]) < 1e-9 ? '0' : niceComplex(M.re[i * N + j], M.im[i * N + j])}</td>)}</tr>
        ))}
      </tbody>
    </table>
  );
}

const EXAMPLES = [
  { name: 'Heisenberg XYZ, 3 qubits', text: '# one term per line: coefficient, then a Pauli string\n1.0 XXI\n1.0 IXX\n0.8 YYI\n0.8 IYY\n0.6 ZZI\n0.6 IZZ' },
  { name: 'Ising chain, 4 qubits', text: '-1 Z0 Z1 - 1 Z1 Z2 - 1 Z2 Z3 - 0.7 X0 - 0.7 X1 - 0.7 X2 - 0.7 X3' },
  { name: 'XY model with a field, 2 qubits', text: '0.5 XX + 0.5 YY + 0.3 ZI - 0.3 IZ' },
  { name: 'A 6-qubit ring', text: '1 ZZIIII\n1 IZZIII\n1 IIZZII\n1 IIIZZI\n1 IIIIZZ\n1 ZIIIIZ\n0.9 XIIIII\n0.9 IXIIII\n0.9 IIXIII\n0.9 IIIXII\n0.9 IIIIXI\n0.9 IIIIIX' },
];

// One Trotter step as blocks, one per term (the order a first-order step applies them in)
const termBlocks = (H, dt) => H.map((t, k) => {
  const qs = [...t.pauli].map((c, q) => (c === 'I' ? -1 : q)).filter((q) => q >= 0);
  return { g: 'BOX', qs, label: t.pauli.replace(/I/g, ''), key: k, theta: t.coef * dt };
});

export default function Trotter() {
  const [step, setStep] = useState(0);
  const go = (i) => setStep(Math.max(0, Math.min(STEPS.length - 1, i)));

  // steps 1 to 3: one qubit
  const [a, setA] = useState(1);
  const [b, setB] = useState(0.8);
  const [t1, setT1] = useState(2);
  const [n1, setN1] = useState(4);
  const order1 = step === 2 ? 2 : 1;
  const steps1 = step === 0 ? 1 : n1;
  const paths = useMemo(() => singleQubitPaths(a, b, t1, steps1, order1), [a, b, t1, steps1, order1]);
  const H1 = useMemo(() => [{ coef: a, pauli: 'X' }, { coef: b, pauli: 'Z' }], [a, b]);
  const U1 = useMemo(() => expmH(H1, 1, t1), [H1, t1]);
  const err1 = useMemo(() => trotterError(H1, 1, t1, steps1, order1, U1), [H1, t1, steps1, order1, U1]);
  const errCurves = useMemo(() => {
    const ns = [1, 2, 4, 8, 16, 32, 64, 128, 256];
    return {
      first: ns.map((n) => [n, trotterError(H1, 1, t1, n, 1, U1)]),
      second: ns.map((n) => [n, trotterError(H1, 1, t1, n, 2, U1)]),
    };
  }, [H1, t1, U1]);

  // step 4: two-qubit rotations
  const [pp, setPP] = useState('ZZ');
  const [phi, setPhi] = useState(90);
  const rpp = useMemo(() => {
    const gates = pauliExpCircuit(pp, (phi * Math.PI) / 360); // R_PP(phi) = e^{-i phi/2 PP}
    const M = circuitMatrix(gates, 2);
    let diff = 0;
    for (let col = 0; col < 4; col++) {
      const e = expPauli(vec(2, col), pp, (phi * Math.PI) / 360);
      for (let row = 0; row < 4; row++) diff = Math.max(diff, Math.hypot(M.re[row * 4 + col] - e.re[row], M.im[row * 4 + col] - e.im[row]));
    }
    return { gates, M, diff };
  }, [pp, phi]);

  // step 5: the transverse-field Ising chain
  const [nI, setNI] = useState(4);
  const [J, setJ] = useState(1);
  const [h, setH] = useState(0.8);
  const [tI, setTI] = useState(3);
  const [stepsI, setStepsI] = useState(8);
  const [orderI, setOrderI] = useState(1);
  const [periodic, setPeriodic] = useState(false);
  const [expandI, setExpandI] = useState(false);
  const HI = useMemo(() => tfim(nI, J, h, periodic), [nI, J, h, periodic]);
  const ising = useMemo(() => {
    if (!HI.length) return null;
    const v0 = vec(nI, 0);
    const traj = trajectories(HI, nI, v0, tI, stepsI, orderI);
    const curve = exactCurve(HI, nI, v0, tI, 120);
    return {
      mExact: curve.map((p) => [p.time, magnetization(p.v)]),
      mTrot: traj.map((p) => [p.time, magnetization(p.trotter)]),
      fid: traj.map((p) => [p.time, fidelity(p.exact, p.trotter)]),
      final: fidelity(traj[traj.length - 1].exact, traj[traj.length - 1].trotter),
    };
  }, [HI, nI, tI, stepsI, orderI]);
  const isingCircuit = useMemo(() => {
    const dt = tI / stepsI;
    const zz = HI.filter((t) => t.pauli.includes('Z'));
    const xs = HI.filter((t) => t.pauli.includes('X'));
    const zzBlock = (scale) => zz.flatMap((t) => {
      const qs = [...t.pauli].map((c, q) => (c === 'Z' ? q : -1)).filter((q) => q >= 0);
      return expandI ? pauliExpCircuit(t.pauli, t.coef * dt * scale) : [{ g: 'BOX', qs, label: 'Rzz' }];
    });
    const xLayer = (scale) => xs.map((t) => ({ g: 'RX', q: t.pauli.indexOf('X'), angle: 2 * t.coef * dt * scale }));
    return orderI === 1 ? [...zzBlock(1), ...xLayer(1)] : [...zzBlock(0.5), ...xLayer(1), ...zzBlock(0.5)];
  }, [HI, tI, stepsI, orderI, expandI]);

  // step 6: the user's Hamiltonian
  const [text, setText] = useState(EXAMPLES[0].text);
  const parsed = useMemo(() => parseHamiltonian(text), [text]);
  const nU = parsed.ok ? parsed.n : 0;
  const [init, setInit] = useState('');
  const [tU, setTU] = useState(2);
  const [stepsU, setStepsU] = useState(10);
  const [orderU, setOrderU] = useState(1);
  const [qU, setQU] = useState(0);
  const [selTerm, setSelTerm] = useState(0);
  const initBits = (init || '').replace(/[^01]/g, '');
  const initOk = !init || (initBits.length === nU && initBits === init.trim());
  const user = useMemo(() => {
    if (!parsed.ok) return null;
    const H = parsed.terms, n = parsed.n;
    const basis = initOk && initBits.length === n ? parseInt(initBits, 2) : 0;
    const v0 = vec(n, basis);
    const traj = trajectories(H, n, v0, tU, stepsU, orderU);
    const curve = exactCurve(H, n, v0, tU, 100);
    const U = expmH(H, n, tU);
    const ns = [1, 2, 4, 8, 16, 32];
    const q = Math.min(qU, n - 1);
    return {
      n, H, q,
      zExact: curve.map((p) => [p.time, expectZ(p.v, q)]),
      zTrot: traj.map((p) => [p.time, expectZ(p.trotter, q)]),
      fid: traj.map((p) => [p.time, fidelity(p.exact, p.trotter)]),
      final: fidelity(traj[traj.length - 1].exact, traj[traj.length - 1].trotter),
      errs1: ns.map((k) => [k, trotterError(H, n, tU, k, 1, U)]),
      errs2: ns.map((k) => [k, trotterError(H, n, tU, k, 2, U)]),
      allCommute: H.every((x) => H.every((y) => commute(x.pauli, y.pauli))),
    };
  }, [parsed, tU, stepsU, orderU, qU, initOk, initBits]);
  useEffect(() => { setSelTerm(0); setQU(0); }, [text]);
  const dtU = tU / stepsU;

  return (
    <>
      <SiteHeader page="trotter" root="../" />
      <main id="main" className="trot">
        <div className="wrap">
          <header className="trot__head">
            <h1 className="h2">Trotterization, step by step</h1>
            <p className="lead">Run e<sup>−iHt</sup> with simple gates, and watch the error shrink.</p>
          </header>

          <nav className="trot__steps" aria-label="Steps">
            <ol>
              {STEPS.map((s, i) => (
                <li key={s}>
                  <button type="button" className={`tstep${i === step ? ' is-on' : ''}${i < step ? ' is-done' : ''}`} aria-current={i === step ? 'step' : undefined} onClick={() => go(i)}>
                    <span className="tstep__n">{i + 1}</span><span className="tstep__t">{s.replace('R_XX, R_YY, R_ZZ', 'two-qubit gates')}</span>
                  </button>
                </li>
              ))}
            </ol>
          </nav>

          {step <= 2 && (
            <div className="trot__grid">
              <section className="trot__text" aria-live="polite">
                {step === 0 && <>
                  <h2 className="h3 t-title">Why we need Trotterization</h2>
                  <p>To simulate a physical system we need its time evolution, the operator e<sup>−iHt</sup>. A quantum computer has gates for simple pieces, such as a turn about x or about z, but not for a whole Hamiltonian.</p>
                  <p>So the obvious idea is to run the pieces one after the other. Here H = aX + bZ. The black path is the true evolution; the red path runs all of the X part, then all of the Z part. They end in different places.</p>
                  <Math_>e<sup>−i(A+B)t</sup> ≠ e<sup>−iAt</sup> e<sup>−iBt</sup> &nbsp;whenever&nbsp; [A, B] = AB − BA ≠ 0</Math_>
                  <details className="deeper"><summary>The maths</summary>
                    <p>The Baker-Campbell-Hausdorff formula shows the leftover:</p>
                    <Math_>e<sup>−iAt</sup>e<sup>−iBt</sup> = e<sup>−i(A+B)t − ½[A,B]t² + O(t³)</sup></Math_>
                    <p>Here [X, Z] = −2iY, so the error grows like t². The fix: cut t into many short slices, where t² is tiny.</p>
                  </details>
                </>}
                {step === 1 && <>
                  <h2 className="h3 t-title">The first-order formula</h2>
                  <p>Cut the time into n short steps Δt = t/n and alternate the pieces in every step. Each slice makes an error of order Δt², and there are n of them, so the total error shrinks like t²/n.</p>
                  <Math_>e<sup>−iHt</sup> ≈ ( e<sup>−iaXΔt</sup> e<sup>−ibZΔt</sup> )<sup>n</sup></Math_>
                  <p>Raise n and watch the red zigzag close in on the black path.</p>
                  <details className="deeper"><summary>For any number of terms</summary>
                    <Math_>e<sup>−i(H₁+…+H_m)t</sup> = ( ∏<sub>j</sub> e<sup>−iH_jt/n</sup> )<sup>n</sup> + O(t²/n)</Math_>
                  </details>
                </>}
                {step === 2 && <>
                  <h2 className="h3 t-title">The second-order formula</h2>
                  <p>Make each step symmetric: half of X, all of Z, the other half of X. The first-order errors of neighbouring halves cancel, so the error now shrinks like t³/n². Doubling n cuts it by four instead of two.</p>
                  <Math_>e<sup>−iHt</sup> ≈ ( e<sup>−iaXΔt/2</sup> e<sup>−ibZΔt</sup> e<sup>−iaXΔt/2</sup> )<sup>n</sup></Math_>
                  <p>The chart compares both formulas on a log scale. The second-order line falls twice as steeply.</p>
                  <details className="deeper"><summary>For any number of terms</summary>
                    <Math_>S₂(Δt) = ∏<sub>j=1..m</sub> e<sup>−iH_jΔt/2</sup> ∏<sub>j=m..1</sub> e<sup>−iH_jΔt/2</sup>, &nbsp; error O(t³/n²)</Math_>
                    <p>It costs almost nothing extra: neighbouring halves of the last term merge, and so do halves of the first term across steps.</p>
                  </details>
                </>}

                <div className="knobs">
                  <Slider label="a, the X coefficient" min={-2} max={2} step={0.05} value={a} valueDisplay="text" onChange={setA} />
                  <Slider label="b, the Z coefficient" min={-2} max={2} step={0.05} value={b} valueDisplay="text" onChange={setB} />
                  <Slider label="Total time t" min={0.2} max={6} step={0.1} value={t1} valueDisplay="text" onChange={setT1} />
                  {step > 0 && <Slider label="Trotter steps n" min={1} max={40} step={1} value={n1} valueDisplay="text" onChange={setN1} />}
                </div>
                <p className="readout mono">Error ‖U<sub>exact</sub> − U<sub>Trotter</sub>‖ = {err1.toExponential(2)}{step === 0 ? ' with a single step' : ` with n = ${n1}`}</p>
              </section>
              <section className="trot__viz">
                <div className="panel plate"><Sphere paths={paths} /></div>
                {step === 2 && (
                  <div className="panel">
                    <h3 className="h3">Error against the number of steps</h3>
                    <LineChart logX logY xLabel="Trotter steps n" yLabel="error"
                      label="Error against steps on log axes: first order falls with slope 1, second order with slope 2"
                      series={[
                        { name: 'first order', points: errCurves.first, tone: 'ink', dots: true },
                        { name: 'second order', points: errCurves.second, tone: 'signal', dots: true },
                      ]} />
                  </div>
                )}
              </section>
            </div>
          )}

          {step === 3 && (
            <div className="trot__grid">
              <section className="trot__text" aria-live="polite">
                <h2 className="h3 t-title">Building R<sub>XX</sub>, R<sub>YY</sub>, R<sub>ZZ</sub></h2>
                <p>Most Hamiltonians have two-qubit terms like Z₁Z₂. Their Trotter factors are two-qubit rotations, R<sub>PP</sub>(φ) = e<sup>−iφ PP/2</sup>, built from CNOTs and single-qubit gates.</p>
                {pp === 'ZZ' && <p><b>R<sub>ZZ</sub>:</b> the first CNOT writes the parity of the two qubits onto the second. R<sub>z</sub>(φ) turns by an angle that depends on that parity, and the second CNOT puts the parity back.</p>}
                {pp === 'XX' && <p><b>R<sub>XX</sub>:</b> a Hadamard turns X into Z, so wrap R<sub>ZZ</sub> in Hadamards on both qubits: H X H = Z.</p>}
                {pp === 'YY' && <p><b>R<sub>YY</sub>:</b> R<sub>x</sub>(π/2) turns Y into Z, so wrap R<sub>ZZ</sub> in R<sub>x</sub>(π/2) before and R<sub>x</sub>(−π/2) after.</p>}
                <div className="knobs">
                  <SegmentedControl label="Which gate" size="lg" value={pp} onChange={setPP}>
                    <SegmentedControlItem value="XX" label="R_XX" />
                    <SegmentedControlItem value="YY" label="R_YY" />
                    <SegmentedControlItem value="ZZ" label="R_ZZ" />
                  </SegmentedControl>
                  <Slider label="Angle φ" min={-360} max={360} step={5} value={phi} valueDisplay="text" formatValue={(v) => `${v}°`} onChange={setPhi} />
                </div>
                <p className="readout mono">Largest difference between this circuit and e<sup>−iφ{pp}/2</sup>: {rpp.diff.toExponential(1)}</p>
                <details className="deeper"><summary>In a Trotter step</summary>
                  <p>A term c·P₁P₂ in H over a step Δt is e<sup>−icΔt P₁P₂</sup> = R<sub>PP</sub>(2cΔt). The same recipe works for longer strings such as XYZ: change basis on each qubit, gather the parity with a ladder of CNOTs, turn with R<sub>z</sub>, then undo.</p>
                </details>
              </section>
              <section className="trot__viz">
                <div className="panel">
                  <h3 className="h3">Circuit for R<sub>{pp}</sub>({phi}°)</h3>
                  <div className="scroll-x"><GateCircuit n={2} gates={rpp.gates} label={`R ${pp} built from CNOTs and single-qubit gates`} /></div>
                </div>
                <div className="panel">
                  <h3 className="h3">Its matrix</h3>
                  <div className="scroll-x"><Matrix M={rpp.M} /></div>
                  <p className="muted small">Rows and columns in the order |00⟩, |01⟩, |10⟩, |11⟩.</p>
                </div>
              </section>
            </div>
          )}

          {step === 4 && (
            <div className="trot__grid">
              <section className="trot__text" aria-live="polite">
                <h2 className="h3 t-title">Example: the transverse-field Ising chain</h2>
                <p>Spins in a line. Neighbours want to line up along z with strength J; a field h along x tries to flip them. The two parts do not commute, so this is a natural first Trotter test.</p>
                <Math_>H = −J Σ<sub>i</sub> Z<sub>i</sub>Z<sub>i+1</sub> − h Σ<sub>i</sub> X<sub>i</sub></Math_>
                <p className="mono small ham">H = {hamiltonianText(HI) || '0'}</p>
                <div className="knobs">
                  <SegmentedControl label="Qubits" size="lg" value={String(nI)} onChange={(v) => setNI(+v)}>
                    {[1, 2, 3, 4, 5, 6].map((k) => <SegmentedControlItem key={k} value={String(k)} label={String(k)} />)}
                  </SegmentedControl>
                  <Slider label="Coupling J" min={-2} max={2} step={0.05} value={J} valueDisplay="text" onChange={setJ} />
                  <Slider label="Field h" min={-2} max={2} step={0.05} value={h} valueDisplay="text" onChange={setH} />
                  <Slider label="Total time t" min={0.2} max={8} step={0.1} value={tI} valueDisplay="text" onChange={setTI} />
                  <Slider label="Trotter steps n" min={1} max={40} step={1} value={stepsI} valueDisplay="text" onChange={setStepsI} />
                  <SegmentedControl label="Formula" value={String(orderI)} onChange={(v) => setOrderI(+v)}>
                    <SegmentedControlItem value="1" label="First order" />
                    <SegmentedControlItem value="2" label="Second order" />
                  </SegmentedControl>
                  {nI >= 3 && <Switch label="Join the ends into a ring" value={periodic} onChange={setPeriodic} />}
                </div>
                <p className="readout mono">{ising ? `Fidelity with the exact state at t = ${tI}: ${(ising.final * 100).toFixed(3)}%` : 'Set J or h to something other than 0.'}</p>
              </section>
              <section className="trot__viz">
                <div className="panel">
                  <div className="panel__head">
                    <h3 className="h3">One Trotter step</h3>
                    <Switch label="Show CNOTs" value={expandI} onChange={setExpandI} />
                  </div>
                  <div className="scroll-x"><GateCircuit n={nI} gates={isingCircuit} label="One Trotter step of the Ising chain" /></div>
                  <p className="muted small">Each Rzz is R<sub>ZZ</sub>(−2JΔt{orderI === 2 ? '/2' : ''}); each Rx is R<sub>x</sub>(−2hΔt) with Δt = {fmtCoef(tI / stepsI)}. Repeated {stepsI} times.</p>
                </div>
                {ising && <>
                  <div className="panel">
                    <h3 className="h3">Average magnetisation ⟨Z⟩, starting from |{'0'.repeat(nI)}⟩</h3>
                    <LineChart xLabel="time" yLabel="⟨Z⟩" yDomain={[-1, 1]} label="Magnetisation over time: exact curve and Trotter points"
                      series={[{ name: 'exact', points: ising.mExact, tone: 'ink' }, { name: 'Trotter', points: ising.mTrot, tone: 'signal', dots: true }]} />
                  </div>
                  <div className="panel">
                    <h3 className="h3">Fidelity with the exact state</h3>
                    <LineChart xLabel="time" yLabel="fidelity" label="Fidelity of the Trotter state over time"
                      series={[{ name: 'Trotter vs exact', points: ising.fid, tone: 'phase', dots: true }]} />
                  </div>
                </>}
              </section>
            </div>
          )}

          {step === 5 && (
            <div className="trot__grid">
              <section className="trot__text">
                <h2 className="h3 t-title">Your Hamiltonian</h2>
                <p>Write any Hamiltonian on up to 6 qubits as a sum of Pauli strings. Each term is a number and a string of I, X, Y, Z, one letter per qubit; qubit 0 is the first letter.</p>
                <pre className="syntax" aria-label="Example input">{`# one term per line
1.0  ZZI
0.5  IZZ
-0.8 XII

# or on one line, with indices
-1*Z0 Z1 + 0.5 X0 - 0.5 Y2`}</pre>
                <TextArea label="Hamiltonian" value={text} onChange={setText} rows={7}
                  status={parsed.ok ? undefined : { type: 'error', message: parsed.errors[0] }} />
                <div className="examples">
                  {EXAMPLES.map((e) => <Button key={e.name} label={e.name} variant="ghost" size="sm" onClick={() => setText(e.text)} />)}
                </div>
                {parsed.ok && <>
                  <div className="knobs">
                    <TextInput label={`Starting state (${nU} bits, blank for all 0)`} value={init} onChange={setInit} placeholder={'0'.repeat(nU)}
                      status={initOk ? undefined : { type: 'error', message: `Write ${nU} digits, each 0 or 1.` }} />
                    <Slider label="Total time t" min={0.2} max={6} step={0.1} value={tU} valueDisplay="text" onChange={setTU} />
                    <Slider label="Trotter steps n" min={1} max={40} step={1} value={stepsU} valueDisplay="text" onChange={setStepsU} />
                    <SegmentedControl label="Formula" value={String(orderU)} onChange={(v) => setOrderU(+v)}>
                      <SegmentedControlItem value="1" label="First order" />
                      <SegmentedControlItem value="2" label="Second order" />
                    </SegmentedControl>
                  </div>
                  <p className="readout mono">
                    {user && `${nU} qubits, ${user.H.length} terms. Fidelity at t = ${tU}: ${(user.final * 100).toFixed(3)}%.`}
                    {user?.allCommute && ' Every term commutes with every other, so Trotter is exact here.'}
                    {parsed.identityShift ? ` The identity part (${fmtCoef(parsed.identityShift)}) only adds a global phase and is left out.` : ''}
                  </p>
                </>}
              </section>
              {user && (
                <section className="trot__viz">
                  <div className="panel">
                    <h3 className="h3">One first-order step, one block per term</h3>
                    <div className="scroll-x"><GateCircuit n={user.n} gates={termBlocks(user.H, dtU)} onSelect={setSelTerm} selected={selTerm} label="One Trotter step: a block for each Pauli term" /></div>
                    <p className="muted small">Click a block to see it as gates.</p>
                  </div>
                  {user.H[selTerm] && (
                    <div className="panel">
                      <h3 className="h3">The term {fmtCoef(user.H[selTerm].coef)}·{user.H[selTerm].pauli} as gates</h3>
                      <div className="scroll-x"><GateCircuit n={user.n} gates={pauliExpCircuit(user.H[selTerm].pauli, user.H[selTerm].coef * dtU)} label={`Gates for the term ${user.H[selTerm].pauli}`} /></div>
                      <p className="muted small">e<sup>−iθ{user.H[selTerm].pauli}</sup> with θ = cΔt = {fmtCoef(user.H[selTerm].coef * dtU)}: basis changes, a CNOT ladder, R<sub>z</sub>(2θ), and back.</p>
                    </div>
                  )}
                  <div className="panel">
                    <div className="panel__head">
                      <h3 className="h3">⟨Z⟩ of one qubit over time</h3>
                      <SegmentedControl label="Qubit" value={String(user.q)} onChange={(v) => setQU(+v)}>
                        {Array.from({ length: user.n }, (_, k) => <SegmentedControlItem key={k} value={String(k)} label={`q${k}`} />)}
                      </SegmentedControl>
                    </div>
                    <LineChart xLabel="time" yLabel={`⟨Z${user.q}⟩`} yDomain={[-1, 1]} label="Expectation of Z on the chosen qubit: exact curve and Trotter points"
                      series={[{ name: 'exact', points: user.zExact, tone: 'ink' }, { name: 'Trotter', points: user.zTrot, tone: 'signal', dots: true }]} />
                  </div>
                  <div className="panel">
                    <h3 className="h3">Error against the number of steps</h3>
                    <LineChart logX logY xLabel="Trotter steps n" yLabel="error" label="Error against steps for your Hamiltonian, both formulas"
                      series={[{ name: 'first order', points: user.errs1, tone: 'ink', dots: true }, { name: 'second order', points: user.errs2, tone: 'signal', dots: true }]} />
                  </div>
                </section>
              )}
            </div>
          )}

          <div className="trot__nav">
            <Button label="Back" variant="secondary" isDisabled={step === 0} onClick={() => go(step - 1)} />
            {step < STEPS.length - 1 && <Button label={`Next: ${STEPS[step + 1].replace('R_XX, R_YY, R_ZZ', 'two-qubit gates').toLowerCase()}`} variant="primary" onClick={() => go(step + 1)} />}
          </div>
        </div>
      </main>
      <SiteFooter root="../" />
    </>
  );
}
