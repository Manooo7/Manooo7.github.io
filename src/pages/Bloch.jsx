import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { Slider } from '@astryxdesign/core/Slider';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { NumberInput } from '@astryxdesign/core/NumberInput';
import { Switch } from '@astryxdesign/core/Switch';
import { SiteHeader, SiteFooter } from '../components/Shell.jsx';
import { createBlochStage } from '../three/blochStage.js';
import { gatePath } from '../lib/rotation.js';
import { equation } from '../lib/circuit.js';
import { State } from '../lib/quantum.js';

const deg = (r) => (r * 180) / Math.PI;
const rad = (d) => (d * Math.PI) / 180;

function anglesOf([x, y, z]) {
  const len = Math.hypot(x, y, z) || 1;
  const theta = Math.acos(Math.max(-1, Math.min(1, z / len)));
  let phi = Math.atan2(y, x);
  if (phi < 0) phi += 2 * Math.PI;
  if (Math.sin(theta) < 1e-6) phi = 0;
  return { theta, phi };
}
const vecOf = (theta, phi) => [Math.sin(theta) * Math.cos(phi), Math.sin(theta) * Math.sin(phi), Math.cos(theta)];
const clean = (v) => (Math.abs(v) < 5e-4 ? 0 : v);

const GATES = [
  { type: 'X', label: 'X', name: 'Pauli X: half a turn about x' },
  { type: 'Y', label: 'Y', name: 'Pauli Y: half a turn about y' },
  { type: 'Z', label: 'Z', name: 'Pauli Z: half a turn about z' },
  { type: 'H', label: 'H', name: 'Hadamard: half a turn about the x+z diagonal' },
  { type: 'S', label: 'S', name: 'S: a quarter turn about z' },
  { type: 'SDG', label: 'S†', name: 'S dagger: a quarter turn back about z' },
  { type: 'T', label: 'T', name: 'T: an eighth of a turn about z' },
  { type: 'TDG', label: 'T†', name: 'T dagger: an eighth of a turn back about z' },
];
const PRESETS = [
  { label: '|0⟩', v: [0, 0, 1] }, { label: '|1⟩', v: [0, 0, -1] },
  { label: '|+⟩', v: [1, 0, 0] }, { label: '|−⟩', v: [-1, 0, 0] },
  { label: '|+i⟩', v: [0, 1, 0] }, { label: '|−i⟩', v: [0, -1, 0] },
];

export default function Bloch() {
  const canvasRef = useRef(null);
  const stageRef = useRef(null);
  const [vec, setVec] = useState([0, 0, 1]);
  // the route: where it starts (|0⟩, a "Start from" state, or wherever the arrow was dragged or slid) and the gates since
  const [start, setStart] = useState([0, 0, 1]);
  const [history, setHistory] = useState([]); // [{ label, type, angle, before }]
  const [axis, setAxis] = useState('RY');
  const [angle, setAngle] = useState(45);
  const [guides, setGuides] = useState(true);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  // with reduced motion nothing glides, so there is nothing for a Play button to do
  const [reduceMotion] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);

  useEffect(() => {
    const stage = createBlochStage(canvasRef.current, {
      onChange: (v, fromUser) => {
        setVec(v.slice());
        if (fromUser) { setStart(v.slice()); setHistory([]); } // a drag starts a new route
      },
      onDragState: setDragging,
    });
    stageRef.current = stage;
    return () => stage.dispose();
  }, []);

  const { theta, phi } = anglesOf(vec);
  const pz = (1 + vec[2]) / 2;
  const alpha = Math.cos(theta / 2);
  const beta = [Math.sin(theta / 2) * Math.cos(phi), Math.sin(theta / 2) * Math.sin(phi)];

  // moving the sliders also starts a new route from the point they set
  const startAt = useCallback((v) => { stageRef.current?.set(v); setStart(v); setHistory([]); }, []);
  const setAngles = useCallback((t, p) => startAt(vecOf(rad(t), rad(p))), [startAt]);

  const route = useMemo(() => gatePath(start, history), [start, history]);
  // draw the whole route whenever it changes (animations draw their own frames while they run)
  useEffect(() => { if (!busy) stageRef.current?.setPath(route.path, route.marks); }, [route, busy]);

  async function apply(type, label, a) {
    if (busy) return;
    const before = stageRef.current.vector;
    const gate = { label, type, angle: a, before };
    const next = gatePath(start, [...history, gate]);
    setBusy(true);
    const done = await stageRef.current.animatePath(next.path, next.marks, route.path.length - 1);
    if (done) setHistory((h) => [...h, gate]);
    setBusy(false);
  }
  async function play() {
    if (busy || !history.length) return;
    setBusy(true);
    await stageRef.current.animatePath(route.path, route.marks, 0);
    setBusy(false);
  }
  function undo() {
    const last = history[history.length - 1];
    if (!last) return;
    stageRef.current.set(last.before);
    setHistory((h) => h.slice(0, -1));
  }
  function reset() { startAt([0, 0, 1]); }

  const eq = equation(State.fromAmplitudes(1, [[alpha, 0], beta]));

  return (
    <>
      <SiteHeader page="bloch" root="../" />
      <main id="main" className="tool">
        <div className="wrap tool__grid">
          <section className="tool__stage plate" aria-label="3D Bloch sphere">
            <canvas ref={canvasRef} className="tool__canvas" aria-label={`Bloch sphere. The qubit points at theta ${Math.round(deg(theta))} degrees, phi ${Math.round(deg(phi))} degrees.`} role="img" />
            <div className="tool__hint" aria-hidden="true">
              <span className={dragging ? 'is-on' : ''}>Drag the ball to set the qubit</span>
              <span>Drag outside it to turn the view</span>
            </div>
            <div className="tool__stage-actions">
              <Button label="Reset view" variant="secondary" size="sm" onClick={() => stageRef.current?.resetView()} />
            </div>
          </section>

          <section className="tool__panel" aria-label="State and controls">
            <header className="tool__head">
              <h1 className="h2">Bloch sphere</h1>
              <p className="lead">A qubit is an arrow in a ball. Drag it, slide its angles, or turn it with gates, and read the state it stands for.</p>
            </header>

            <div className="panel-block" aria-live="polite">
              <h2 className="blk">State</h2>
              <p className="eq">{eq}</p>
              <p className="eq-sub">= cos(θ/2)|0⟩ + e<sup>iφ</sup>sin(θ/2)|1⟩ &nbsp;with θ = {deg(theta).toFixed(1)}°, φ = {deg(phi).toFixed(1)}°</p>
            </div>

            <div className="panel-block">
              <h2 className="blk">Chance of each result</h2>
              <div className="probs">
                {[['0', pz], ['1', 1 - pz]].map(([k, p]) => (
                  <div className="prob" key={k}>
                    <span className="prob__k ket">|{k}⟩</span>
                    <span className="prob__bar"><span style={{ transform: `scaleX(${p.toFixed(4)})` }} /></span>
                    <span className="prob__v mono">{(p * 100).toFixed(1)}%</span>
                  </div>
                ))}
              </div>
              <dl className="coords"><div><dt>x</dt><dd className="mono">{clean(vec[0]).toFixed(3)}</dd></div><div><dt>y</dt><dd className="mono">{clean(vec[1]).toFixed(3)}</dd></div><div><dt>z</dt><dd className="mono">{clean(vec[2]).toFixed(3)}</dd></div></dl>
            </div>

            <div className="panel-block panel-block--grid">
              <Slider label="Tilt θ (from |0⟩)" min={0} max={180} step={1} value={Math.round(deg(theta))} valueDisplay="text"
                      formatValue={(v) => `${v}°`} onChange={(v) => setAngles(v, deg(phi))} isDisabled={busy} />
              <Slider label="Phase φ (around z)" min={0} max={359} step={1} value={Math.round(deg(phi)) % 360} valueDisplay="text"
                      formatValue={(v) => `${v}°`} onChange={(v) => setAngles(deg(theta), v)} isDisabled={busy} />
            </div>

            <div className="panel-block">
              <h2 className="blk">Gates</h2>
              <div className="gate-row">
                {GATES.map((g) => (
                  <Button key={g.type} label={g.label} tooltip={g.name} variant="secondary" onClick={() => apply(g.type, g.label)} isDisabled={busy} />
                ))}
              </div>
              <div className="rot-row">
                <SegmentedControl label="Rotation axis" value={axis} onChange={setAxis} size="md">
                  <SegmentedControlItem value="RX" label="Rx" />
                  <SegmentedControlItem value="RY" label="Ry" />
                  <SegmentedControlItem value="RZ" label="Rz" />
                </SegmentedControl>
                <NumberInput label="Angle" value={angle} onChange={(v) => setAngle(v ?? 0)} min={-360} max={360} step={5} units="°" />
                <Button label={`Apply ${axis[0]}${axis[1].toLowerCase()}(${angle}°)`} variant="primary" onClick={() => apply(axis, `${axis[0]}${axis[1].toLowerCase()}(${angle}°)`, angle)} isDisabled={busy} />
              </div>
            </div>

            <div className="panel-block">
              <h2 className="blk">Start from</h2>
              <div className="gate-row">
                {PRESETS.map((p) => (
                  <Button key={p.label} label={p.label} variant="ghost" onClick={() => startAt(p.v)} isDisabled={busy} />
                ))}
              </div>
            </div>

            <div className="panel-block">
              <div className="hist-head">
                <h2 className="blk">Gates applied</h2>
                <div className="hist-actions">
                  {!reduceMotion && <Button label="Play the path" variant="secondary" size="sm" onClick={play} isDisabled={!history.length || busy} />}
                  <Button label="Undo" variant="secondary" size="sm" onClick={undo} isDisabled={!history.length || busy} />
                  <Button label="Reset to |0⟩" variant="secondary" size="sm" onClick={reset} isDisabled={busy} />
                </div>
              </div>
              <p className="hist mono">{history.length ? history.map((h) => h.label).join(' → ') : 'None yet. Press a gate: the orange line keeps every gate’s path.'}</p>
              <Switch label="Show the θ and φ guides" value={guides} onChange={(on) => { setGuides(on); stageRef.current?.setGuides(on); }} />
            </div>
          </section>
        </div>
      </main>
      <SiteFooter root="../" />
    </>
  );
}
