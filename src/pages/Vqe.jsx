import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { Slider } from '@astryxdesign/core/Slider';
import { Switch } from '@astryxdesign/core/Switch';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { NumberInput } from '@astryxdesign/core/NumberInput';
import { SiteHeader, SiteFooter } from '../components/Shell.jsx';
import ProtocolCircuit from '../components/ProtocolCircuit.jsx';
import VqeDiagram from '../components/VqeDiagram.jsx';
import LineChart from '../components/LineChart.jsx';
import { SphereCaption } from '../components/Labs.jsx';
import { createMultiBloch } from '../three/multiBloch.js';
import { createLandscape } from '../three/landscape.js';
import { equation } from '../lib/circuit.js';
import {
  H2_TERMS, H2_EXACT, H2_NUCLEAR, H2_BOND, CHEMICAL_ACCURACY,
  h2HartreeFock, h2Ansatz, energy, estimateEnergy, descentStep, landscape, wrapAngle,
  h2Circuit, ENTANGLEMENTS, sliceDials,
} from '../lib/vqe.js';
import { useOwnVqe, OwnControls, OwnOutputs } from './VqeOwn.jsx';

const D = Math.PI / 180;
const STEP_TITLES = ['From molecule to qubits', 'A first guess: Hartree–Fock', 'The ansatz', 'Measuring the energy', 'The energy landscape', 'Let the computer turn the dials', 'The answer', 'Your own Hamiltonian'];
const SHOTS = [10, 100, 1000, 10000, 100000];
const SHOT_LABELS = ['10', '100', '1k', '10k', '100k'];
const WIRES = [{ label: 'q0 σg↑ |0⟩' }, { label: 'q1 σg↓ |0⟩' }, { label: 'q2 σu↑ |0⟩' }, { label: 'q3 σu↓ |0⟩' }];
const SPHERES = ['q0: σg↑ filled?', 'q1: σg↓ filled?', 'q2: σu↑ filled?', 'q3: σu↓ filled?'];
const E_HF = energy(h2HartreeFock(), H2_TERMS);
const deg = (r) => `${Math.round(r / D)}°`;
const ha = (e, digits = 4) => `${e < 0 ? '−' : ''}${Math.abs(e).toFixed(digits)} Ha`;
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const MAX_STEPS = 200;

const wrapAll = (th) => th.map(wrapAngle);
// One optimiser step as a path point (angles kept in −180°…180°): `measured` is what f saw (shots or exact).
const makeNext = (circuit, f) => (th) => {
  const n = wrapAll(descentStep(f, th, 0.4, circuit.kinds));
  return { theta: n, energy: energy(circuit.build(n), H2_TERMS), measured: f(n) };
};
const settled = (p) => p.length > MAX_STEPS || (p.length > 1 && Math.abs(p[p.length - 1].energy - p[p.length - 2].energy) < 1e-7);

// The trial circuits step 3 offers, and what to call each dial.
const CHOICES = [['two-dial', 'Two-dial circuit'], ['two-local', 'Two-local'], ['uccsd', 'UCCSD']];
const ENT_LABELS = { linear: 'Linear', reverse_linear: 'Reverse linear', circular: 'Circular', full: 'Full', pairwise: 'Pairwise' };
const ENT_LINES = {
  linear: 'Linear: a chain, q0 to q1, q1 to q2, q2 to q3.',
  reverse_linear: 'Reverse linear: the same chain, run backwards from q2 to q3 down to q0 to q1.',
  circular: 'Circular: the chain, plus a link from the last qubit back to the first.',
  full: 'Full: every pair of qubits is linked, six CNOTs per layer.',
  pairwise: 'Pairwise: the pairs (q0, q1) and (q2, q3) first, then (q1, q2).',
};
function dialNames(choice, tl) {
  if (choice === 'two-dial') return ['θ₁', 'θ₂'];
  if (choice === 'uccsd') return ['single ↑ (q0 to q2)', 'single ↓ (q1 to q3)', 'double (q0, q1 to q2, q3)'];
  const out = [];
  for (let l = 0; l <= tl.layers; l++) for (let q = 0; q < 4; q++) {
    out.push(`RY q${q}, layer ${l + 1}`);
    if (tl.rotations === 'ryrz') out.push(`RZ q${q}, layer ${l + 1}`);
  }
  return out;
}
// Run to the end without animating, in slices of ~25 ms so the page never freezes; onDone gets the whole path.
function runInSlices(next, base, onDone) {
  const p = base.slice();
  let cancelled = false, timer = 0;
  const slice = () => {
    const t0 = performance.now();
    while (!settled(p) && performance.now() - t0 < 25) p.push(next(p[p.length - 1].theta));
    if (cancelled) return;
    if (settled(p)) onDone(p); else timer = setTimeout(slice, 0);
  };
  timer = setTimeout(slice, 0);
  return () => { cancelled = true; clearTimeout(timer); };
}

export default function Vqe() {
  const [step, setStep] = useState(0);
  const [choice, setChoice] = useState('two-dial');
  const [tl, setTl] = useState({ layers: 1, rotations: 'ry', entanglement: 'linear' });
  const circuit = useMemo(() => h2Circuit(choice, tl), [choice, tl]);
  const names = useMemo(() => dialNames(choice, tl), [choice, tl]);
  const [dialState, setDialDeg] = useState([0, 0]); // degrees, one per dial
  // right after a switch the stored dials may still belong to the old circuit: read Hartree–Fock until they catch up
  const dialDeg = dialState.length === circuit.count ? dialState : new Array(circuit.count).fill(0);
  const t1 = dialDeg[0] ?? 0, t2 = dialDeg[1] ?? 0;
  const [shotIdx, setShotIdx] = useState(2);
  const [est, setEst] = useState(null);
  const [path, setPath] = useState([]);
  const [running, setRunning] = useState(false);
  const [useShots, setUseShots] = useState(false);
  const [zoom, setZoom] = useState(false);
  const [slice, setSlice] = useState([0, 1]); // the two dials a landscape slice shows

  const theta = useMemo(() => dialDeg.map((d) => d * D), [dialDeg]);
  const state = useMemo(() => circuit.build(theta), [circuit, theta]);
  const E = energy(state, H2_TERMS);
  const shots = SHOTS[shotIdx];
  const own = useOwnVqe({ shots, active: step === 7 });
  const fExact = useMemo(() => (th) => energy(circuit.build(th), H2_TERMS), [circuit]);
  // with many dials every optimiser step measures many settings: cap the shots so the page stays quick
  const runShots = circuit.count > 3 ? Math.min(shots, 1000) : shots;
  const f = useMemo(() => (useShots ? (th) => estimateEnergy(circuit.build(th), H2_TERMS, runShots).energy : fExact), [useShots, runShots, circuit, fExact]);
  const next = useMemo(() => makeNext(circuit, f), [circuit, f]);

  // a new dial setting or shot count makes the last measurement stale
  useEffect(() => { setEst(null); }, [dialDeg, shots]);
  // a new circuit starts at Hartree–Fock (every dial 0) with no run
  useEffect(() => { setRunning(false); setBatch(false); setPath([]); setDialDeg(new Array(circuit.count).fill(0)); setSlice(choice === 'uccsd' ? [2, 0] : [0, 1]); setAnswerPath(null); }, [circuit]); // eslint-disable-line react-hooks/exhaustive-deps

  const go = (i) => { setRunning(false); setStep(Math.max(0, Math.min(STEP_TITLES.length - 1, i))); };

  // ---------- the optimiser ----------
  const setDials = (th) => setDialDeg(th.map((x) => wrapAngle(x) / D));
  // at Hartree–Fock (every dial 0) a run starts from the circuit's own start: 120°, 60° for the two-dial circuit,
  // small random dials for two-local, Hartree–Fock itself for UCCSD; otherwise from the dials as they are
  const startPoint = () => (theta.every((x) => Math.abs(x) < 1e-9) ? circuit.start.slice() : theta);
  const basePath = () => (path.length ? path : [{ theta: startPoint(), energy: fExact(startPoint()), measured: f(startPoint()) }]);
  const [batch, setBatch] = useState(false); // a reduced-motion run computing in the background
  function run() {
    const base = basePath();
    pathRef.current = base;
    setPath(base);
    if (reducedMotion()) setBatch(true); else setRunning(true);
  }
  useEffect(() => {
    if (!batch) return;
    if (pathRef.current[0]?.theta.length !== circuit.count) return; // a run from the circuit before a switch
    return runInSlices(next, pathRef.current, (p) => { setPath(p); setDials(p[p.length - 1].theta); setBatch(false); });
  }, [batch, next]); // eslint-disable-line react-hooks/exhaustive-deps
  function stepOnce() {
    setRunning(false);
    const base = basePath();
    const pt = next(base[base.length - 1].theta);
    setPath([...base, pt]);
    setDials(pt.theta);
  }
  function reset() { setRunning(false); setBatch(false); setPath([]); setDials(circuit.start); }
  // moving a dial by hand starts a fresh run from there
  const moveDial = (i) => (v) => { setRunning(false); setBatch(false); setPath([]); setDialDeg((d) => d.map((x, k) => (k === i ? v : x))); };
  const toHartreeFock = () => { setRunning(false); setBatch(false); setPath([]); setDialDeg(new Array(circuit.count).fill(0)); };
  const pathRef = useRef(path);
  pathRef.current = path;
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      const old = pathRef.current, last = old[old.length - 1];
      if (!last) return;
      const nextPath = [...old, next(last.theta)];
      pathRef.current = nextPath;
      setPath(nextPath);
      setDials(nextPath[nextPath.length - 1].theta);
      if (settled(nextPath)) setRunning(false);
    }, 120);
    return () => clearInterval(id);
  }, [running, next]);

  // the answer uses the last run, or runs one now from the default start
  // with no run, step 7 runs one from the circuit's start, in slices so the page never freezes
  const [answerPath, setAnswerPath] = useState(null);
  useEffect(() => {
    if (step !== 6 || path.length || answerPath) return;
    return runInSlices(makeNext(circuit, fExact), [{ theta: circuit.start.slice(), energy: fExact(circuit.start) }], setAnswerPath);
  }, [step, path.length, answerPath, circuit, fExact]);
  const answer = useMemo(() => {
    if (step !== 6) return null;
    const p = path.length ? path : answerPath;
    if (!p) return null;
    const last = p[p.length - 1];
    return { theta: last.theta, energy: fExact(last.theta), steps: p.length - 1, state: circuit.build(last.theta) };
  }, [step, path, answerPath, circuit, fExact]);

  // ---------- the spheres (steps 2–4 and 7) ----------
  const showSpheres = step >= 1 && step <= 3;
  const vectors = useMemo(() => [0, 1, 2, 3].map((q) => state.bloch(q)), [state]);
  const sBox = useRef(null), sCanvas = useRef(null), sCells = useRef([]), multi = useRef(null);
  useEffect(() => {
    if (!showSpheres) return;
    multi.current = createMultiBloch(sCanvas.current, sBox.current);
    return () => { multi.current.dispose(); multi.current = null; };
  }, [showSpheres]);
  useEffect(() => {
    if (!multi.current) return;
    multi.current.setCount(4, sCells.current.slice(0, 4));
    multi.current.setVectors(vectors);
  }, [vectors, showSpheres]);

  // ---------- the landscape (steps 5–6) ----------
  const showLand = step === 4 || step === 5;
  const twoDial = choice === 'two-dial';
  const fullGrid = useMemo(() => landscape((a, b) => energy(h2Ansatz(a, b), H2_TERMS), { size: 61 }), []);
  const zoomGrid = useMemo(() => landscape((a, b) => energy(h2Ansatz(a, b), H2_TERMS), { range: [-Math.PI / 4, Math.PI / 4], size: 61 }), []);
  // other circuits: a slice over two dials, the rest held where they are (recomputed when a run is not moving them)
  const sd = circuit.count >= 2 ? sliceDials(circuit.count, slice) : [0, 0];
  const sliceAt = running || batch ? null : theta;
  const [sliceGrid, setSliceGrid] = useState(null);
  useEffect(() => {
    if (twoDial || !showLand || sliceAt === null || circuit.count < 2) return;
    // wait until the dials stop moving, so dragging a slider stays smooth
    const timer = setTimeout(() => {
      const base = sliceAt.slice();
      setSliceGrid(landscape((a, b) => { base[sd[0]] = a; base[sd[1]] = b; return fExact(base); }, { size: circuit.count > 12 ? 25 : 41 }));
    }, 180);
    return () => clearTimeout(timer);
  }, [twoDial, showLand, sliceAt, sd[0], sd[1], circuit, fExact]); // eslint-disable-line react-hooks/exhaustive-deps
  const lBox = useRef(null), lCanvas = useRef(null), land = useRef(null);
  useEffect(() => {
    if (!showLand) return;
    land.current = createLandscape(lCanvas.current, lBox.current);
    return () => { land.current.dispose(); land.current = null; };
  }, [showLand]);
  useEffect(() => {
    if (!land.current) return;
    if (twoDial) { land.current.setSurface(zoom ? zoomGrid : fullGrid); land.current.setAxes(['θ₁', 'θ₂']); }
    else if (sliceGrid) { land.current.setSurface(sliceGrid); land.current.setAxes([names[sd[0]], names[sd[1]]]); }
  }, [zoom, showLand, fullGrid, zoomGrid, twoDial, sliceGrid, names, sd[0], sd[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!land.current) return;
    const pick = (th) => (twoDial ? th : [wrapAngle(th[sd[0]]), wrapAngle(th[sd[1]])]);
    land.current.setMarker(pick(theta));
    land.current.setPath(step === 5 ? path.map((p) => pick(p.theta)) : []);
  }, [theta, path, step, showLand, zoom, twoDial, sliceGrid, sd[0], sd[1]]); // eslint-disable-line react-hooks/exhaustive-deps

  const columns = [...circuit.columns(theta), { step: 3, gates: [0, 1, 2, 3].map((q) => ({ kind: 'measure', wire: q })) }];

  const atHF = dialDeg.every((d) => d === 0);
  const dials = twoDial ? (
    <div className="act act--dials">
      <Slider label="θ₁: both electrons jump to σu" min={-180} max={180} step={1} value={Math.round(t1)} valueDisplay="text" formatValue={(v) => `${v}°`} onChange={moveDial(0)} />
      <Slider label="θ₂: add or remove an electron" min={-180} max={180} step={1} value={Math.round(t2)} valueDisplay="text" formatValue={(v) => `${v}°`} onChange={moveDial(1)} />
      <Button label="Back to Hartree–Fock" variant="secondary" size="sm" isDisabled={atHF} onClick={toHartreeFock} />
    </div>
  ) : (
    <div className="act act--dials">
      <div className={`dial-grid${circuit.count > 4 ? ' dial-grid--many' : ''}`}>
        {names.map((nm, i) => (
          <Slider key={`${choice}-${i}`} label={nm} min={-180} max={180} step={1} value={Math.round(dialDeg[i] ?? 0)} valueDisplay="text" formatValue={(v) => `${v}°`} onChange={moveDial(i)} />
        ))}
      </div>
      <Button label="Back to Hartree–Fock" variant="secondary" size="sm" isDisabled={atHF} onClick={toHartreeFock} />
    </div>
  );
  // mHa above the exact energy (never below it; a tiny negative is rounding)
  const above = (e) => Math.max(0, (e - H2_EXACT) * 1000).toFixed(2);

  const chartPts = path.map((p, i) => [i, p.energy]);
  const xMax = Math.max(1, path.length - 1);

  return (
    <>
      <SiteHeader page="vqe" root="../" />
      <main id="main" className="proto vqe">
        <div className="wrap">
          <header className="proto__head">
            <h1 className="h2">Find a molecule’s energy by turning dials</h1>
            <p className="lead">The variational quantum eigensolver, VQE, splits the work: a quantum computer prepares and measures a trial state, and a classical computer turns its dials until the energy is as low as it goes. Follow it on the hydrogen molecule, then try your own problem.</p>
          </header>

          <section className="plate vqe__picture" aria-label="The whole algorithm">
            <div className="panel__head"><h2 className="h3">The whole algorithm</h2><span className="label">click a box to jump to its step</span></div>
            <VqeDiagram step={step} own={step === 7} onPick={go} />
          </section>

          <div className="proto__grid">
            <section className="proto__steps" aria-label="Steps">
              <ol className="dots">
                {STEP_TITLES.map((s, i) => (
                  <li key={s}><button type="button" className={`dot${i === step ? ' is-on' : ''}${i < step ? ' is-done' : ''}`} aria-current={i === step ? 'step' : undefined} aria-label={`Step ${i + 1}: ${s}`} onClick={() => go(i)}>{i + 1}</button></li>
                ))}
              </ol>

              <article className="step" aria-live="polite">
                <h2 className="h3 step__title">{STEP_TITLES[step]}</h2>

                {step === 0 && <>
                  <p>A hydrogen molecule is two protons {H2_BOND} Å apart, sharing two electrons. Chemistry asks: what is its lowest energy? That number decides how strongly the atoms bond.</p>
                  <p>The electrons can sit in four spin-orbitals: the bonding orbital σg or the antibonding σu, each with spin up (↑) or down (↓). The <b>Jordan–Wigner mapping</b> gives each spin-orbital its own qubit: 1 means an electron is there, 0 means it is empty. So H₂ needs <b>4 qubits</b>, and its energy becomes <b>15 weighted Pauli terms</b>.</p>
                  <p>The terms read roughly like this: a lone Z is mostly an orbital’s energy, a pair of Zs is mostly two electrons repelling each other, and the four XY terms either move both electrons between σg and σu together or swap the spins of one electron in each (exchange).</p>
                  <details className="deeper"><summary>The maths</summary>
                    <p className="math">H = Σ<sub>pq</sub> h<sub>pq</sub> a<sub>p</sub><sup>†</sup>a<sub>q</sub> + ½ Σ<sub>pqrs</sub> h<sub>pqrs</sub> a<sub>p</sub><sup>†</sup>a<sub>q</sub><sup>†</sup>a<sub>r</sub>a<sub>s</sub> &nbsp;→&nbsp; Σ<sub>i</sub> c<sub>i</sub> P<sub>i</sub></p>
                    <p>The h numbers come from a standard classical calculation (STO-3G basis, bond length {H2_BOND} Å); the site computes them with a short script. Jordan–Wigner writes a<sub>p</sub> = Z…Z (X + iY)/2 on qubit p, with Z on every qubit before it. Using the molecule’s symmetries, H₂ can be shrunk to 2 qubits, or even 1; here every spin-orbital keeps its qubit, so you can see each electron.</p>
                  </details>
                </>}

                {step === 1 && <>
                  <p>The simplest guess puts both electrons in the lowest orbital, the bonding σg, one with spin up and one with spin down. On these qubits that is <b className="mono">|1100⟩</b>: q0 and q1 filled, q2 and q3 empty. Two X gates make it from |0000⟩.</p>
                  <p>Its energy is {ha(E_HF)}, or {ha(E_HF + H2_NUCLEAR)} once the two protons’ repulsion is added. Close, but not exact: Hartree–Fock treats each electron as moving in the average field of the other, and misses about 20 mHa of <b>correlation</b>. VQE starts here and goes looking for it.</p>
                </>}

                {step === 2 && <>
                  <div className="seg-scroll">
                    <SegmentedControl label="Trial circuit" value={choice} onChange={setChoice}>
                      {CHOICES.map(([v, l]) => <SegmentedControlItem key={v} value={v} label={l} />)}
                    </SegmentedControl>
                  </div>
                </>}

                {step === 2 && choice === 'two-local' && <>
                  <p>A <b>two-local</b> circuit is built from what quantum hardware does easily, not from chemistry. Each layer turns every qubit with its own dial, then links qubits with CNOTs. A closing layer of turns ends it, and two X gates set Hartree–Fock last, so with every dial at 0 it gives exactly |1100⟩.</p>
                  <div className="act">
                    <SegmentedControl label="Turns on every qubit" value={tl.rotations} onChange={(v) => setTl((x) => ({ ...x, rotations: v }))}>
                      <SegmentedControlItem value="ry" label="RY" />
                      <SegmentedControlItem value="ryrz" label="RY + RZ" />
                    </SegmentedControl>
                    <SegmentedControl label="Layers" value={String(tl.layers)} onChange={(v) => setTl((x) => ({ ...x, layers: +v }))}>
                      {[1, 2, 3].map((k) => <SegmentedControlItem key={k} value={String(k)} label={String(k)} />)}
                    </SegmentedControl>
                  </div>
                  <div className="seg-scroll">
                    <SegmentedControl label="Entanglement: which qubits each layer links" value={tl.entanglement} onChange={(v) => setTl((x) => ({ ...x, entanglement: v }))}>
                      {ENTANGLEMENTS.map((e) => <SegmentedControlItem key={e} value={e} label={ENT_LABELS[e]} />)}
                    </SegmentedControl>
                  </div>
                  <p className="muted small">{ENT_LINES[tl.entanglement]} {circuit.count} dials.</p>
                  <p>It pays for its simplicity. It needs many dials, and nothing in it keeps the electron count: its turns can leave a state with the wrong number of electrons, which a neutral H₂ cannot have, and only the energy steers the optimiser back. Which qubits it links matters too: run it in step 6 with Linear, then with Full and one layer, and compare.</p>
                  {dials}
                  <p className="result mono">Energy of this state: {ha(E)}</p>
                </>}

                {step === 2 && choice === 'uccsd' && <>
                  <p><b>UCCSD</b>, unitary coupled cluster with singles and doubles, is built from chemistry. It starts at Hartree–Fock and has one dial for each way electrons can move from the filled spin-orbitals into the empty ones, keeping each electron’s spin:</p>
                  <p><b>Two singles:</b> one electron moves up from σg to σu, the ↑ one (q0 to q2) or the ↓ one (q1 to q3).</p>
                  <p><b>One double:</b> both electrons move together (q0, q1 to q2, q3), the move the two-dial circuit’s θ₁ makes.</p>
                  <p>Every gate is built to keep two electrons, one of each spin, whatever the dials. That is why it needs only 3 dials and still reaches the exact ground state. One more thing to watch in step 6: at Hartree–Fock the singles feel no pull at all (Brillouin’s theorem), and H₂’s symmetry keeps it that way, so only the double moves.</p>
                  {dials}
                  <p className="result mono">Energy of this state: {ha(E)}</p>
                  <details className="deeper"><summary>The maths</summary>
                    <p className="math">|ψ(θ)⟩ = e<sup>θ₃(T₃ − T₃<sup>†</sup>)</sup> e<sup>θ₂(T₂ − T₂<sup>†</sup>)</sup> e<sup>θ₁(T₁ − T₁<sup>†</sup>)</sup> |1100⟩, &nbsp; T₁ = a<sub>2</sub><sup>†</sup>a<sub>0</sub>, T₂ = a<sub>3</sub><sup>†</sup>a<sub>1</sub>, T₃ = a<sub>3</sub><sup>†</sup>a<sub>2</sub><sup>†</sup>a<sub>1</sub>a<sub>0</sub></p>
                    <p>Each factor turns pairs of basis states into each other by its angle (Jordan–Wigner decides the signs) and leaves the rest alone. On a real device each would become a ladder of CNOTs and turns; here each is drawn as one box. The singles and the double are applied one after another: a first-order Trotterised (or “disentangled”) UCCSD rather than one exponential of their sum. For H₂ this loses nothing, since the singles stay at 0.</p>
                  </details>
                </>}

                {step === 2 && choice === 'two-dial' && <>
                  <p>The ansatz is a trial circuit with dials. Ours starts at Hartree–Fock and has two:</p>
                  <p><b>The first dial, θ₁, moves both electrons at once.</b> It turns q2 with RY, and three CNOTs then empty σg and fill σu wherever q2 is filled. The result mixes |1100⟩ (both electrons in σg) with |0011⟩ (both in σu): the double excitation, the move chemistry expects. At θ₁ = 0 nothing moves; at 180° both electrons sit in σu.</p>
                  <p><b>The second dial, θ₂, adds or removes an electron.</b> It turns q0 alone, so it can empty or fill σg↑ without the electron coming from or going anywhere. A neutral H₂ cannot do that. Near Hartree–Fock this only raises the energy: from Hartree–Fock, θ₂ = 180° leaves H₂⁺, an ion with one electron. Far from it, where both electrons sit in σu, θ₂ adds a third electron instead (H₂⁻), and that can even lower the energy a little. Trial circuits for real molecules are built so the electron count cannot change. Here θ₂ gives the landscape a second direction to explore.</p>
                  {dials}
                  <p className="result mono">Energy of this state: {ha(E)}</p>
                  <details className="deeper"><summary>The maths</summary>
                    <p className="math">|ψ(θ)⟩ = RY<sub>0</sub>(θ₂) CNOT<sub>2→1</sub> CNOT<sub>2→0</sub> CNOT<sub>2→3</sub> RY<sub>2</sub>(θ₁) X<sub>1</sub> X<sub>0</sub> |0000⟩</p>
                    <p>With θ₂ = 0: |ψ⟩ = cos(θ₁/2)|1100⟩ + sin(θ₁/2)|0011⟩, and the number of electrons is exactly 2 for every θ₁. Chemists would call this a one-parameter unitary coupled cluster circuit.</p>
                  </details>
                </>}

                {step === 3 && <>
                  <p>A quantum computer cannot read the energy off. It can only measure qubits, and each measurement gives bits. So the energy is estimated term by term, from many runs, called <b>shots</b>.</p>
                  <p>All ten Z terms can share one setting (the constant needs no measurement): measure the four qubits as they are. With only single-qubit turns before measuring, each of the four XY terms needs its own setting: a Hadamard (for X) or S† then a Hadamard (for Y) on each qubit. Five settings cover all 15 terms. The XY terms commute, so a short entangling circuit could read them in one setting; real experiments use tricks like that.</p>
                  <div className="act">
                    <SegmentedControl label="Shots per setting" value={String(shotIdx)} onChange={(v) => setShotIdx(+v)}>
                      {SHOT_LABELS.map((l, i) => <SegmentedControlItem key={l} value={String(i)} label={l} />)}
                    </SegmentedControl>
                    <Button label="Measure" variant="primary" onClick={() => setEst(estimateEnergy(state, H2_TERMS, shots))} />
                  </div>
                  <p>To halve the error you need four times the shots. Reaching chemical accuracy, {CHEMICAL_ACCURACY * 1000} mHa, takes about ten thousand shots or more here.</p>
                  <details className="deeper"><summary>The maths</summary>
                    <p className="math">E ≈ Σ<sub>i</sub> c<sub>i</sub> ⟨P<sub>i</sub>⟩, &nbsp; error of ⟨P<sub>i</sub>⟩ ≈ √((1 − ⟨P<sub>i</sub>⟩²) / shots)</p>
                  </details>
                </>}

                {step === 4 && twoDial && <>
                  <p>Every setting of the two dials has an energy. Drawn over all of them, the energies form a landscape. The orange ball is your current dials; move them and it moves.</p>
                  <p>The deep valley runs along θ₂ = 0. Its lowest point is near θ₁ = −13°, just next to Hartree–Fock at the centre. That small step is the 20 mHa of correlation. Zoom in to see it.</p>
                  {dials}
                  <Switch label="Zoom to the valley (±45°)" value={zoom} onChange={setZoom} />
                </>}
                {step === 4 && !twoDial && <>
                  <p>Every setting of the dials has an energy. With {circuit.count} dials that landscape has {circuit.count} directions, too many to draw. So the picture shows a <b>slice</b>: two dials you pick, swept from −180° to 180°, with every other dial held where it is now. Move a dial and the slice changes.</p>
                  <div className="slice-dials">
                    <NumberInput label="First dial" value={sd[0] + 1} min={1} max={circuit.count} step={1} onChange={(v) => setSlice([(v ?? 1) - 1, sd[1]])} />
                    <NumberInput label="Second dial" value={sd[1] + 1} min={1} max={circuit.count} step={1} onChange={(v) => setSlice([sd[0], (v ?? 2) - 1])} />
                  </div>
                  <p className="muted small">Showing {names[sd[0]]} and {names[sd[1]]}.</p>
                  {dials}
                </>}

                {step === 5 && <>
                  <p>Now the classical computer takes over. It needs to know which way is downhill, so it asks the quantum computer for the energy at each dial nudged by +90° and −90°. Half the difference is the exact slope: the <b>parameter-shift rule</b>. Then it steps downhill, and repeats.{choice === 'uccsd' ? ' UCCSD’s excitation gates need two more energies per dial, nudged by ±45°, for the slope to stay exact.' : ''}</p>
                  <div className="act">
                    <Button label={running || batch ? 'Running…' : 'Run'} variant="primary" isDisabled={running || batch} onClick={run} />
                    <Button label="One step" variant="secondary" onClick={stepOnce} />
                    {running && <Button label="Stop" variant="secondary" onClick={() => setRunning(false)} />}
                    <Button label="Reset" variant="ghost" isDisabled={!path.length && !running} onClick={reset} />
                    <Switch label={`Use shots (${runShots < shots ? '1k' : SHOT_LABELS[shotIdx]} per setting)`} value={useShots} onChange={setUseShots} />
                  </div>
                  {useShots && runShots < shots && <p className="muted small">With {circuit.count} dials, every step measures many settings, so shots are capped at 1 000 per setting here and your browser stays quick.</p>}
                  {path.length > 0 && <p className="result mono">Step {path.length - 1}: {ha(path[path.length - 1].energy)}, {above(path[path.length - 1].energy)} mHa above exact{twoDial ? '' : `, ${circuit.count} dials`}</p>}
                  <p>With shots on, every energy the optimiser sees is noisy, so its path wanders. More shots, calmer path, slower computer.</p>
                  {twoDial && <p>This landscape has a single valley, so from almost any start, downhill finds the bottom. Bigger molecules are not so kind: their landscapes can have <b>local minima</b> where an optimiser gets stuck, one of the real difficulties of VQE.</p>}
                  {choice === 'uccsd' && <p>Watch the dials: with exact energies the two singles stay at 0° and only the double moves, a few steps to the exact energy. (With shots, noise nudges the singles a little.) A circuit that matches the chemistry has a short, easy road.</p>}
                  {choice === 'two-local' && <p>The run starts from small random dials near Hartree–Fock. Linear and Circular find the bottom. With one or two layers the others stop at the Hartree–Fock energy, about 20 mHa above exact, for two different reasons. Pairwise cannot go lower at all: no setting of its dials makes a better state, a limit of what the circuit can <b>express</b>. Full and Reverse linear could go lower, but from a start near Hartree–Fock the optimiser lands on a flat spot and stops, a problem of <b>training</b>. Telling these two apart, and choosing circuits that avoid both, is a large part of research on VQE.</p>}
                  <details className="deeper"><summary>The maths</summary>
                    <p className="math">∂E/∂θ<sub>k</sub> = ½ [E(θ + π/2 e<sub>k</sub>) − E(θ − π/2 e<sub>k</sub>)], &nbsp; θ ← θ − 0.4 ∇E</p>
                    <p>The rule is exact for rotation gates like RY, not an approximation like a finite difference.</p>
                    <p className="math">excitation gates: ∂E/∂θ<sub>k</sub> = D(π/4) + (1 − √2)/2 · D(π/2), &nbsp; D(s) = E(θ + s e<sub>k</sub>) − E(θ − s e<sub>k</sub>)</p>
                    <p>An excitation gate turns a pair of states and leaves the rest alone, so the energy holds two frequencies of its dial, and it takes four energies to get the slope exactly.</p>
                  </details>
                </>}

                {step === 6 && !answer && <p className="result mono">Running the optimiser from the circuit’s start…</p>}
                {step === 6 && answer && <>
                  {twoDial
                    ? <p>{path.length ? `After ${answer.steps} steps` : `Run from 120°, 60° (you skipped step 6), after ${answer.steps} steps`}, the dials are θ₁ = {deg(answer.theta[0])}, θ₂ = {deg(answer.theta[1])}.</p>
                    : <p>{path.length ? `After ${answer.steps} steps` : `Run from the circuit’s start (you skipped step 6), after ${answer.steps} steps`}, with the {choice === 'uccsd' ? 'UCCSD' : `two-local (${ENT_LABELS[tl.entanglement]}, ${tl.layers} layer${tl.layers > 1 ? 's' : ''})`} circuit and its {circuit.count} dials.</p>}
                  <p className="big">{Math.abs(answer.energy - H2_EXACT) < CHEMICAL_ACCURACY ? 'Inside chemical accuracy' : 'Not yet within chemical accuracy'}</p>
                  <div className="table-scroll">
                    <table className="cases">
                      <thead><tr><th scope="col">Method</th><th scope="col">Electronic</th><th scope="col">With proton repulsion</th><th scope="col">Above exact</th></tr></thead>
                      <tbody>
                        <tr><td>Hartree–Fock</td><td>{ha(E_HF)}</td><td>{ha(E_HF + H2_NUCLEAR)}</td><td>{((E_HF - H2_EXACT) * 1000).toFixed(1)} mHa</td></tr>
                        <tr className="is-hit"><td>VQE</td><td>{ha(answer.energy)}</td><td>{ha(answer.energy + H2_NUCLEAR)}</td><td>{Math.max(0, (answer.energy - H2_EXACT) * 1000).toFixed(3)} mHa</td></tr>
                        <tr><td>Exact</td><td>{ha(H2_EXACT)}</td><td>{ha(H2_EXACT + H2_NUCLEAR)}</td><td>0</td></tr>
                      </tbody>
                    </table>
                  </div>
                  {(() => {
                    const pr = Array.from(answer.state.probabilities());
                    const parts = pr.map((p, i) => [p, i]).filter(([p]) => p > 0.001).sort((a, b) => b[0] - a[0]).map(([p, i]) => `${(p * 100).toFixed(1)}% |${answer.state.label(i)}⟩`);
                    const good = Math.abs(answer.energy - H2_EXACT) < CHEMICAL_ACCURACY;
                    return <p>The state VQE found is {parts.join(', ')}. {good
                      ? 'That is the ground state: mostly Hartree–Fock |1100⟩, with a small share of both electrons in σu, |0011⟩.'
                      : 'That is not the ground state: the run settled somewhere else, in a local minimum or before it finished. Go back a step and run again from other dials.'}</p>;
                  })()}
                  <p>Honestly: four qubits are easy for an ordinary computer. The hope behind VQE is that the same loop, on more qubits, can handle molecules where exact classical methods run out of memory. Whether it beats the best classical methods is an open research question.</p>
                </>}

                {step === 7 && <OwnControls own={own} shotLabel={SHOT_LABELS[shotIdx]} />}
              </article>

              <div className="step-nav">
                <Button label="Back" variant="secondary" isDisabled={step === 0} onClick={() => go(step - 1)} />
                {step < STEP_TITLES.length - 1 && <Button label={`Next: ${STEP_TITLES[step + 1].toLowerCase()}`} variant="primary" onClick={() => go(step + 1)} />}
              </div>
            </section>

            <section className="proto__viz" aria-label="What the computers are doing">
              {step === 0 && (
                <div className="panel plate">
                  <div className="panel__head"><h2 className="h3">The qubit Hamiltonian</h2><span className="label">hartree</span></div>
                  <div className="table-scroll">
                    <table className="cases terms">
                      <thead><tr><th scope="col">Term</th><th scope="col">Weight</th><th scope="col">What it does</th></tr></thead>
                      <tbody>{H2_TERMS.map((t) => <tr key={t.pauli}><td>{t.pauli}</td><td>{t.coef.toFixed(5)}</td><td className="terms__meaning">{t.meaning}</td></tr>)}</tbody>
                    </table>
                  </div>
                </div>
              )}

              {step >= 1 && step <= 3 && (
                <div className="panel plate">
                  <div className="panel__head"><h2 className="h3">Circuit</h2><span className="label">{twoDial ? '4 qubits' : `4 qubits, ${circuit.count} dials`}</span></div>
                  <div className="circuit-scroll"><ProtocolCircuit wires={WIRES} columns={columns} stage={step} label={twoDial
                    ? `The VQE circuit: X on q0 and q1 for Hartree–Fock, RY ${deg(theta[0])} on q2, CNOTs from q2 to q3, q0 and q1, RY ${deg(theta[1])} on q0, then measurement of all four`
                    : choice === 'uccsd'
                      ? 'The VQE circuit: X on q0 and q1 for Hartree–Fock, then the single on q0 to q2, the single on q1 to q3 and the double on q0, q1 to q2, q3, then measurement of all four'
                      : `The VQE circuit: ${tl.layers} two-local layer${tl.layers > 1 ? 's' : ''} with ${ENT_LABELS[tl.entanglement].toLowerCase()} links and ${circuit.count} turns, X on q0 and q1 last, then measurement of all four`} /></div>
                </div>
              )}

              {showSpheres && (
                <div className="panel">
                  <div className="panel__head"><h2 className="h3">Each qubit</h2><span className="label">drag to turn them</span></div>
                  <div className="spheres" ref={sBox} style={{ '--n': 4 }}>
                    <canvas ref={sCanvas} className="spheres__canvas" aria-hidden="true" />
                    {SPHERES.map((name, q) => (
                      <figure className="sphere" key={q}>
                        <div className="sphere__view" ref={(el) => { sCells.current[q] = el; }} role="img" aria-label={`${name} x ${vectors[q][0].toFixed(2)}, y ${vectors[q][1].toFixed(2)}, z ${vectors[q][2].toFixed(2)}`} />
                        <SphereCaption name={name} vector={vectors[q]} />
                      </figure>
                    ))}
                  </div>
                  <p className="state-eq">{equation(state, { name: '|ψ⟩' })}</p>
                </div>
              )}

              {step === 3 && (
                <div className="panel">
                  <div className="panel__head"><h2 className="h3">Measured terms</h2><span className="label">{est ? `${SHOT_LABELS[shotIdx]} shots per setting` : 'press Measure'}</span></div>
                  <div className="table-scroll">
                    <table className="cases meas">
                      <thead><tr><th scope="col">Term</th><th scope="col">Measured</th><th scope="col">Exact</th><th scope="col" aria-label="On a scale from −1 to +1">−1 to +1</th></tr></thead>
                      <tbody>
                        {H2_TERMS.slice(1).map((t, k) => {
                          const exact = state.expectPauli(t.pauli), m = est?.terms[k + 1];
                          const pos = (v) => `${((v + 1) / 2) * 100}%`;
                          return (
                            <tr key={t.pauli}>
                              <td>{t.pauli}</td>
                              <td>{m ? `${m.value.toFixed(3)} ± ${m.stderr.toFixed(3)}` : 'not yet'}</td>
                              <td>{exact.toFixed(3)}</td>
                              <td><span className="scale">
                                <i className="scale__exact" style={{ left: pos(exact) }} />
                                {m && <i className="scale__err" style={{ left: pos(Math.max(-1, m.value - m.stderr)), width: `${(Math.min(1, m.value + m.stderr) - Math.max(-1, m.value - m.stderr)) * 50}%` }} />}
                                {m && <i className="scale__dot" style={{ left: pos(m.value) }} />}
                              </span></td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <p className="result mono">{est ? `Energy ≈ ${ha(est.energy)} ± ${(est.stderr * 1000).toFixed(1)} mHa (exact for these dials: ${ha(E)})` : `Exact for these dials: ${ha(E)}`}</p>
                </div>
              )}

              {showLand && (
                <div className="panel plate">
                  <div className="panel__head"><h2 className="h3">{twoDial ? 'Energy over both dials' : 'A slice of the landscape'}</h2><span className="label">{twoDial && zoom ? '±45°, heights rescaled' : '−180° to 180°'}; drag to turn</span></div>
                  <div className="land" ref={lBox}>
                    <canvas ref={lCanvas} className="land__canvas" role="img" aria-label={twoDial
                      ? `Energy landscape over θ₁ and θ₂. Lowest point ${ha(H2_EXACT)} near θ₁ −13°, θ₂ 0°. Your dials: θ₁ ${Math.round(t1)}°, θ₂ ${Math.round(t2)}°, energy ${ha(E)}.`
                      : `Energy over ${names[sd[0]]} and ${names[sd[1]]}, every other dial held where it is now. Energy now ${ha(E)}.`} />
                  </div>
                  <p className="muted small">Dark is low energy, light is high. The orange ball is the dials{step === 5 ? ', the orange line the optimiser’s path' : ''}. Now: {ha(E)}.</p>
                </div>
              )}

              {step === 7 && <OwnOutputs own={own} />}

              {step === 5 && path.length > 0 && (
                <div className="panel">
                  <div className="panel__head"><h2 className="h3">Energy at each step</h2><span className="label">hartree</span></div>
                  <LineChart xLabel="optimiser step" yLabel="energy (Ha)"
                    label={`Energy against optimiser step, from ${ha(path[0].energy)} to ${ha(path[path.length - 1].energy)}; exact ${ha(H2_EXACT)}`}
                    series={[
                      { name: 'energy at the dials', points: chartPts, tone: 'signal' },
                      ...(useShots ? [{ name: 'what the shots measured', points: path.map((p, i) => [i, p.measured]), tone: 'phase', dots: true, dotsOnly: true }] : []),
                      { name: 'exact', points: [[0, H2_EXACT], [xMax, H2_EXACT]], tone: 'ink', dashed: true },
                    ]} />
                  <p className="muted small">Chemical accuracy means landing within {CHEMICAL_ACCURACY * 1000} mHa of the dashed line.</p>
                </div>
              )}
            </section>
          </div>
        </div>
      </main>
      <SiteFooter root="../" />
    </>
  );
}
