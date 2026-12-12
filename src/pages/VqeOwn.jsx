// Step 8 of the VQE page: the same loop on a Hamiltonian you type.
// useOwnVqe holds the state; OwnControls sits in the step column, OwnOutputs in the visuals column.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { Switch } from '@astryxdesign/core/Switch';
import { TextArea } from '@astryxdesign/core/TextArea';
import { TextInput } from '@astryxdesign/core/TextInput';
import { NumberInput } from '@astryxdesign/core/NumberInput';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import ProtocolCircuit from '../components/ProtocolCircuit.jsx';
import LineChart from '../components/LineChart.jsx';
import { createLandscape } from '../three/landscape.js';
import { parseHamiltonian } from '../lib/trotter.js';
import {
  H2_TERMS, energy, estimateEnergy, descentStep, groundState, groundOverlap, hardwareAnsatz, seededStart, landscape, sliceDials,
  learningRate,
} from '../lib/vqe.js';

const SHOT_CAP = 1000;
const MAX_STEPS = 600;
const h2Text = H2_TERMS.map((t, i) => `${t.coef < 0 ? '-' : i ? '+' : ''} ${Math.abs(t.coef)} ${t.pauli}`).join(' ').trim();
export const EXAMPLES = [
  { name: 'H₂ again', text: h2Text, init: '10' },
  { name: 'Ising, 2 qubits', text: '-1 ZZ - 0.7 XI - 0.7 IX', init: '' },
  { name: 'Heisenberg, 2 qubits', text: 'XX + YY + ZZ', init: '' },
  { name: 'Ising chain, 3 qubits', text: '-1 Z0 Z1 - 1 Z1 Z2 - 0.7 X0 - 0.7 X1 - 0.7 X2', init: '' },
];
const wrap = (x) => ((((x + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
const ha = (e) => `${e < 0 ? '−' : ''}${Math.abs(e).toFixed(5)}`;
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function useOwnVqe({ shots, active }) {
  const [text, setText] = useState(EXAMPLES[1].text);
  const [initText, setInitText] = useState('');
  const [rotations, setRotations] = useState('ry');
  const [layers, setLayers] = useState(2);
  const [useShots, setUseShots] = useState(false);
  const [path, setPath] = useState([]);
  const [running, setRunning] = useState(false);
  const [dials, setDials] = useState([0, 1]);
  const [seed, setSeed] = useState(7);
  const [batch, setBatch] = useState(false);

  const parsed = useMemo(() => {
    const p = parseHamiltonian(text);
    // the Trotter page's wording ("a global phase") is about time evolution; here an identity term is a constant energy
    return p.ok ? p : { ...p, errors: p.errors.map((e) => (e.startsWith('Every term is the identity') ? 'Every term is the identity: that only shifts every energy by the same constant, so there is nothing to optimise. Add at least one X, Y or Z.' : e)) };
  }, [text]);
  const n = parsed.ok ? parsed.n : 0;
  const terms = useMemo(() => (parsed.ok ? [...parsed.terms, { pauli: 'I'.repeat(parsed.n), coef: parsed.identityShift }] : null), [parsed]);
  const initOk = /^[01]*$/.test(initText) && (initText === '' || initText.length === n);
  const init = initOk && initText ? initText : '0'.repeat(n);
  const ans = useMemo(() => (n ? hardwareAnsatz(n, { init, layers, rotations }) : null), [n, init, layers, rotations]);
  const exact = useMemo(() => (terms ? groundState(terms, n) : null), [terms, n]);
  const exactOf = useMemo(() => (ans && terms ? (th) => energy(ans.build(th), terms) : null), [ans, terms]);
  const effShots = Math.min(shots, SHOT_CAP);
  const f = useMemo(() => {
    if (!exactOf) return null;
    return useShots ? (th) => estimateEnergy(ans.build(th), terms, effShots).energy : exactOf;
  }, [exactOf, useShots, ans, terms, effShots]);
  const rate = terms ? learningRate(terms) : 0.4; // smaller steps for larger coefficients
  const step = (th) => descentStep(f, th, rate);

  // a new problem or circuit starts over from small seeded dials
  const start = useMemo(() => (ans ? seededStart(ans.count, seed) : []), [ans, seed]);
  useEffect(() => { setRunning(false); setBatch(false); setPath([]); }, [ans, terms, seed]);
  useEffect(() => { if (!active) { setRunning(false); setBatch(false); } }, [active]);
  const theta = path.length ? path[path.length - 1].theta : start;

  const pathRef = useRef(path);
  pathRef.current = path;
  const point = (th) => ({ theta: th, energy: exactOf(th) });
  const settled = (p) => p.length > MAX_STEPS || (p.length > 1 && Math.abs(p[p.length - 1].energy - p[p.length - 2].energy) < 1e-8);
  function run() {
    if (!f) return;
    const base = pathRef.current.length ? pathRef.current : [point(start)];
    pathRef.current = base;
    setPath(base);
    if (reducedMotion()) setBatch(true); else setRunning(true);
  }
  // reduced motion: compute the whole run in ~25 ms slices so the page never freezes, then show it at once
  useEffect(() => {
    if (!batch || !f) return;
    const p = pathRef.current.slice();
    let timer = 0, cancelled = false;
    const slice = () => {
      const t0 = performance.now();
      while (!settled(p) && performance.now() - t0 < 25) p.push(point(step(p[p.length - 1].theta)));
      if (cancelled) return;
      if (settled(p)) { setPath(p); setBatch(false); } else timer = setTimeout(slice, 0);
    };
    timer = setTimeout(slice, 0);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [batch, f]); // eslint-disable-line react-hooks/exhaustive-deps
  function stepOnce() {
    if (!f) return;
    setRunning(false);
    const base = pathRef.current.length ? pathRef.current : [point(start)];
    setPath([...base, point(step(base[base.length - 1].theta))]);
  }
  function reset() { setRunning(false); setBatch(false); setPath([]); }
  const newStart = () => setSeed((s) => s + 1);
  useEffect(() => {
    if (!running || !f) return;
    let raf = 0;
    const tick = () => {
      const old = pathRef.current, last = old[old.length - 1];
      const p = [...old, point(step(last.theta))];
      pathRef.current = p;
      setPath(p);
      if (settled(p)) { setRunning(false); return; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [running, f]);

  const sd = ans && ans.count >= 2 ? sliceDials(ans.count, dials) : [0, 1];
  // the slice is recomputed when the dials to show change or a run ends, not every frame
  const sliceTheta = running ? null : theta;
  const [grid, setGrid] = useState(null);
  useEffect(() => {
    if (!active || !exactOf || sliceTheta === null) return;
    const base = sliceTheta.slice();
    setGrid(landscape((a, b) => { base[sd[0]] = a; base[sd[1]] = b; return exactOf(base); }, { size: ans.count > 12 ? 25 : 41 }));
  }, [active, exactOf, sd[0], sd[1], sliceTheta]); // eslint-disable-line react-hooks/exhaustive-deps

  const psi = ans ? ans.build(theta) : null;
  const overlap = psi && exact ? groundOverlap(exact, psi) : null;

  return {
    text, setText, initText, setInitText, initOk, init, rotations, setRotations, layers, setLayers, useShots, setUseShots,
    parsed, n, terms, ans, exact, path, running, batch, run, stepOnce, reset, newStart, setRunning, theta, psi, overlap,
    dials: sd, setDials, grid, shots, effShots,
  };
}

export function OwnControls({ own, shotLabel }) {
  const { parsed, n, ans } = own;
  return (
    <>
      <p>VQE is not only for molecules. Type any Hamiltonian as Pauli strings, the same way as on the Trotterization page, up to 6 qubits. There is no mapping step: it is already written in qubits.</p>
      <div className="examples">
        {EXAMPLES.map((e) => <Button key={e.name} label={e.name} variant="ghost" size="sm" onClick={() => { own.setText(e.text); own.setInitText(e.init); }} />)}
      </div>
      <TextArea label="Hamiltonian" value={own.text} onChange={own.setText} rows={4} />
      {!parsed.ok && <ul className="errors">{parsed.errors.map((e) => <li key={e}>{e}</li>)}</ul>}
      {parsed.ok && <>
        <TextInput label={`Starting bits (${n}, blank for all 0): your “Hartree–Fock”`} value={own.initText} onChange={own.setInitText} placeholder={'0'.repeat(n)} />
        {!own.initOk && <p className="errors">Use exactly {n} digits, each 0 or 1. Starting from all 0 until then.</p>}
        <SegmentedControl label="Ansatz: rotations on every qubit, then CNOT links" value={own.rotations} onChange={own.setRotations}>
          <SegmentedControlItem value="ry" label="RY (real)" />
          <SegmentedControlItem value="ryrz" label="RY + RZ (complex)" />
        </SegmentedControl>
        <SegmentedControl label="Layers" value={String(own.layers)} onChange={(v) => own.setLayers(+v)}>
          {[1, 2, 3].map((k) => <SegmentedControlItem key={k} value={String(k)} label={String(k)} />)}
        </SegmentedControl>
        <p className="muted small">{ans.count} dials. The X gates that set your starting bits come last: with every dial at 0 the rest of the circuit does nothing, so it starts exactly on your bits. The optimiser starts from small random dials near there.</p>
        <div className="act">
          <Button label={own.running || own.batch ? 'Running…' : 'Run'} variant="primary" isDisabled={own.running || own.batch} onClick={own.run} />
          <Button label="One step" variant="secondary" onClick={own.stepOnce} />
          {own.running && <Button label="Stop" variant="secondary" onClick={() => own.setRunning(false)} />}
          <Button label="Reset" variant="ghost" isDisabled={!own.path.length && !own.running} onClick={own.reset} />
          <Button label="New random start" variant="ghost" onClick={own.newStart} />
          <Switch label={`Use shots (${own.shots > SHOT_CAP ? '1k' : shotLabel} per setting)`} value={own.useShots} onChange={own.setUseShots} />
        </div>
        {own.useShots && own.shots > SHOT_CAP && <p className="muted small">Shots are capped at 1 000 here, so a big circuit stays quick in your browser.</p>}
        <p>If the energy stops short of the exact line, there are two usual reasons. The circuit may not be able to make the ground state: try more layers, or RY + RZ when a term has an odd number of Y letters (then the ground state can be complex, which RY alone cannot make). Or the optimiser has settled in a local minimum: try a new random start. Telling these apart is a real research question in ansatz design.</p>
      </>}
    </>
  );
}

export function OwnOutputs({ own }) {
  const { parsed, ans, exact, path, overlap, theta, grid, dials, running } = own;
  const box = useRef(null), canvas = useRef(null), land = useRef(null);
  const showLand = parsed.ok && ans && ans.count >= 2;
  useEffect(() => {
    if (!showLand) return;
    land.current = createLandscape(canvas.current, box.current);
    return () => { land.current.dispose(); land.current = null; };
  }, [showLand]);
  useEffect(() => { if (grid) land.current?.setSurface(grid); }, [grid, showLand]);
  useEffect(() => { land.current?.setAxes([`dial ${dials[0] + 1}`, `dial ${dials[1] + 1}`]); }, [dials[0], dials[1], showLand]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!land.current || !grid) return;
    land.current.setMarker([wrap(theta[dials[0]]), wrap(theta[dials[1]])]);
    land.current.setPath(path.map((p) => [wrap(p.theta[dials[0]]), wrap(p.theta[dials[1]])]));
  }, [theta, path, dials, grid]);
  if (!parsed.ok) return <div className="panel"><p className="muted">Fix the Hamiltonian on the left to see the circuit and the run.</p></div>;

  const last = path.length ? path[path.length - 1].energy : null;
  const wires = Array.from({ length: own.n }, (_, q) => ({ label: `q${q} |${own.init[q]}⟩` }));
  return (
    <>
      <div className="panel plate">
        <div className="panel__head"><h2 className="h3">Your ansatz</h2><span className="label">{own.n} qubit{own.n > 1 ? 's' : ''}, {ans.count} dials</span></div>
        <div className="circuit-scroll"><ProtocolCircuit wires={wires} columns={ans.columns(theta)} stage={1} label={`Trial circuit on ${own.n} qubits with ${ans.count} dials`} /></div>
      </div>
      <div className="panel">
        <div className="panel__head"><h2 className="h3">The run</h2><span className="label">exact lowest energy {ha(exact.energy)}</span></div>
        {path.length > 1 ? (
          <LineChart xLabel="optimiser step" yLabel="energy"
            label={`Energy against optimiser step, from ${ha(path[0].energy)} to ${ha(last)}; exact ${ha(exact.energy)}`}
            series={[
              { name: 'energy at the dials', points: path.map((p, i) => [i, p.energy]), tone: 'signal' },
              { name: 'exact lowest', points: [[0, exact.energy], [path.length - 1, exact.energy]], tone: 'ink', dashed: true },
            ]} />
        ) : <p className="muted">Press Run or One step to start.</p>}
        <dl className="facts">
          <div><dt>Steps</dt><dd>{Math.max(0, path.length - 1)}{running ? ' (running)' : ''}</dd></div>
          <div><dt>Energy now</dt><dd className="mono">{last === null ? 'not run yet' : ha(last)}</dd></div>
          <div><dt>Above exact</dt><dd className="mono">{last === null ? 'not run yet' : (last - exact.energy).toExponential(2)}</dd></div>
          <div><dt>Overlap with the true ground state</dt><dd className="mono">{(overlap * 100).toFixed(1)}%{exact.degeneracy > 1 ? ` (the ground state is ${exact.degeneracy}-fold degenerate; this counts all of them)` : ''}</dd></div>
        </dl>
      </div>
      {showLand && (
        <div className="panel plate">
          <div className="panel__head"><h2 className="h3">A slice of the landscape</h2><span className="label">−180° to 180°; drag to turn</span></div>
          <div className="slice-dials">
            <NumberInput label="First dial" value={dials[0] + 1} min={1} max={ans.count} step={1} onChange={(v) => own.setDials([(v ?? 1) - 1, dials[1]])} />
            <NumberInput label="Second dial" value={dials[1] + 1} min={1} max={ans.count} step={1} onChange={(v) => own.setDials([dials[0], (v ?? 2) - 1])} />
          </div>
          <div className="land" ref={box}>
            <canvas ref={canvas} className="land__canvas" role="img" aria-label={`Energy over dials ${dials[0] + 1} and ${dials[1] + 1}, with the other dials held where the run is now`} />
          </div>
          <p className="muted small">With {ans.count} dials the full landscape has {ans.count} directions. This shows two of them, with every other dial held where it is now{running ? '; it updates when the run stops' : ''}.</p>
        </div>
      )}
    </>
  );
}
