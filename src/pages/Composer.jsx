import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { NumberInput } from '@astryxdesign/core/NumberInput';
import { Switch } from '@astryxdesign/core/Switch';
import { Slider } from '@astryxdesign/core/Slider';
import { SiteHeader, SiteFooter } from '../components/Shell.jsx';
import {
  GATE_INFO, COLUMNS, MAX_QUBITS, isDouble, wiresOf, isFree,
  addGate, removeGate, updateGate, setQubits, simulate, equation, terms, encode, decode, trajectories,
} from '../lib/circuit.js';
import { createMultiBloch } from '../three/multiBloch.js';

const PALETTE = ['H', 'X', 'Y', 'Z', 'S', 'SDG', 'T', 'TDG', 'RX', 'RY', 'RZ', 'CX', 'CZ', 'SWAP'];

const EXAMPLES = {
  bell: { name: 'Bell pair', make: () => build(2, [{ type: 'H', col: 0, q: 0 }, { type: 'CX', col: 1, q: 0, target: 1 }]) },
  ghz: { name: 'GHZ on 3', make: () => build(3, [{ type: 'H', col: 0, q: 0 }, { type: 'CX', col: 1, q: 0, target: 1 }, { type: 'CX', col: 2, q: 1, target: 2 }]) },
  plus: { name: 'Equal superposition on 4', make: () => build(4, [0, 1, 2, 3].map((q) => ({ type: 'H', col: 0, q }))) },
  phase: { name: 'Phase kickback', make: () => build(2, [{ type: 'H', col: 0, q: 0 }, { type: 'X', col: 0, q: 1 }, { type: 'H', col: 1, q: 1 }, { type: 'CX', col: 2, q: 0, target: 1 }, { type: 'H', col: 3, q: 0 }]) },
};
function build(n, gates) { return gates.reduce((c, g) => addGate(c, g), { qubits: n, gates: [] }); }

function initial() {
  const h = decodeURIComponent(location.hash.replace(/^#c=/, ''));
  if (h && location.hash.startsWith('#c=')) { const c = decode(h); if (c) return c; }
  return EXAMPLES.bell.make();
}

export default function Composer() {
  const [circuit, setCircuit] = useState(initial);
  const [past, setPast] = useState([]);
  const [tool, setTool] = useState('H');
  const [angle, setAngle] = useState(90);
  const [pending, setPending] = useState(null); // { type, col, q } waiting for a target
  const [selected, setSelected] = useState(null); // gate id
  const [showAll, setShowAll] = useState(false);
  const [upto, setUpto] = useState(COLUMNS - 1);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState('');
  // with reduced motion the arrows never glide, so there is nothing for a Play button to do
  const [reduceMotion] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);

  const n = circuit.qubits;
  const lastCol = circuit.gates.reduce((m, g) => Math.max(m, g.col), -1);
  const runTo = Math.min(upto, COLUMNS - 1);
  const state = useMemo(() => simulate(circuit, runTo), [circuit, runTo]);
  const probs = useMemo(() => Array.from(state.probabilities()), [state]);
  const blochs = useMemo(() => Array.from({ length: n }, (_, q) => state.bloch(q)), [state, n]);
  const eq = useMemo(() => equation(state), [state]);
  const table = useMemo(() => terms(state, { all: true }), [state]);
  const selGate = circuit.gates.find((g) => g.id === selected);

  useEffect(() => { history.replaceState(null, '', `#c=${encodeURIComponent(encode(circuit))}`); }, [circuit]);

  function commit(next) {
    if (next === circuit) return false;
    // a gate added at the end of the circuit: the arrows glide along its new piece of path
    const added = next.gates.length === circuit.gates.length + 1 ? next.gates.find((g) => !circuit.gates.some((o) => o.id === g.id)) : null;
    const lastBefore = circuit.gates.reduce((m, g) => Math.max(m, g.col), -1);
    glideCol.current = added && added.col >= lastBefore && added.col <= runTo ? added.col : null;
    setPast((p) => [...p.slice(-60), circuit]);
    setCircuit(next);
    return true;
  }
  function undo() {
    const prev = past[past.length - 1];
    if (!prev) return;
    setCircuit(prev); setPast((p) => p.slice(0, -1)); setSelected(null); setPending(null);
  }

  function place(type, col, q) {
    setSelected(null);
    if (isDouble(type)) {
      if (!pending || pending.col !== col || pending.type !== type) {
        if (!isFree(circuit, col, [q])) { setNotice('That cell is taken. Pick an empty one.'); return; }
        setPending({ type, col, q });
        setNotice(`${GATE_INFO[type].name}: now click the ${type === 'SWAP' ? 'second' : 'target'} wire in the same column.`);
        return;
      }
      if (q === pending.q) { setPending(null); setNotice(''); return; }
      const ok = commit(addGate(circuit, { type, col, q: pending.q, target: q }));
      setNotice(ok ? '' : 'Something is already in the way in that column.');
      setPending(null);
      return;
    }
    const ok = commit(addGate(circuit, { type, col, q, ...(GATE_INFO[type].angle ? { angle } : {}) }));
    setNotice(ok ? '' : 'That cell is taken.');
  }

  function cellClick(col, q) {
    const g = circuit.gates.find((x) => x.col === col && wiresOf(x).includes(q));
    if (g && !pending) { setSelected(g.id === selected ? null : g.id); return; }
    place(pending ? pending.type : tool, col, q);
  }

  // keyboard: Delete removes the selected gate, Escape cancels
  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest('input, textarea')) return;
      if ((e.key === 'Delete' || e.key === 'Backspace') && selected) { commit(removeGate(circuit, selected)); setSelected(null); e.preventDefault(); }
      if (e.key === 'Escape') { setPending(null); setSelected(null); setNotice(''); }
      if ((e.ctrlKey || e.metaKey) && e.key === 'z') { undo(); e.preventDefault(); }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  });

  // the six Bloch spheres
  const sphereBox = useRef(null), sphereCanvas = useRef(null), cellRefs = useRef([]), multi = useRef(null), glideCol = useRef(null);
  useEffect(() => {
    multi.current = createMultiBloch(sphereCanvas.current, sphereBox.current);
    return () => multi.current.dispose();
  }, []);
  useEffect(() => {
    multi.current.setCount(n, cellRefs.current.slice(0, n));
    multi.current.setVectors(blochs);
  }, [n, blochs]);
  // each qubit's path through the circuit, up to the step the slider shows
  const traj = useMemo(() => trajectories(circuit, runTo), [circuit, runTo]);
  useEffect(() => {
    multi.current.setPaths(traj.paths, traj.marks);
    const col = glideCol.current;
    glideCol.current = null;
    const step = col === null ? null : traj.steps.find((st) => st.col === col);
    if (step) multi.current.glide(step.start);
  }, [traj]);

  async function copyLink() {
    try { await navigator.clipboard.writeText(location.href); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { setNotice('Copy the address bar to share this circuit.'); }
  }

  const gateLabel = (g) => (GATE_INFO[g.type].angle ? `${GATE_INFO[g.type].label}(${g.angle ?? 90}°)` : GATE_INFO[g.type].label);
  const dense = n >= 5;

  return (
    <>
      <SiteHeader page="composer" root="../" />
      <main id="main" className="comp">
        <div className="wrap">
          <header className="comp__head">
            <div>
              <h1 className="h2">Circuit composer</h1>
            </div>
            <p className="lead">Choose how many qubits, put gates on the wires, and read the state vector, the chance of every result, and where each qubit points.</p>
          </header>

          <section className="comp__bar" aria-label="Circuit settings">
            <SegmentedControl label="Number of qubits" size="lg" value={String(n)} onChange={(v) => { commit(setQubits(circuit, +v)); setPending(null); setSelected(null); }}>
              {Array.from({ length: MAX_QUBITS }, (_, i) => <SegmentedControlItem key={i} value={String(i + 1)} label={String(i + 1)} />)}
            </SegmentedControl>
            <div className="comp__bar-actions">
              <Button label="Undo" variant="secondary" onClick={undo} isDisabled={!past.length} />
              <Button label="Clear the circuit" variant="secondary" onClick={() => { commit({ qubits: n, gates: [] }); setSelected(null); setPending(null); }} isDisabled={!circuit.gates.length} />
              <Button label={copied ? 'Link copied' : 'Copy a link to this circuit'} variant="ghost" onClick={copyLink} />
            </div>
          </section>

          <section className="comp__palette" aria-label="Gates">
            <div className="palette" role="toolbar" aria-label="Choose a gate, then click a cell on a wire">
              {PALETTE.map((t) => (
                <button key={t} type="button" draggable
                  className={`tile${isDouble(t) ? ' tile--double' : ''}${GATE_INFO[t].angle ? ' tile--rot' : ''}`}
                  aria-pressed={tool === t} title={`${GATE_INFO[t].name}. ${GATE_INFO[t].blurb}`}
                  onClick={() => { setTool(t); setPending(null); setNotice(isDouble(t) ? `${GATE_INFO[t].name}: click the ${t === 'SWAP' ? 'first' : 'control'} wire, then the ${t === 'SWAP' ? 'second' : 'target'}.` : ''); }}
                  onDragStart={(e) => { setTool(t); e.dataTransfer.setData('text/plain', t); e.dataTransfer.effectAllowed = 'copy'; }}>
                  {GATE_INFO[t].label}
                </button>
              ))}
            </div>
            <div className="palette__side">
              <NumberInput label="Angle for Rx, Ry, Rz" value={angle} onChange={(v) => setAngle(v ?? 0)} min={-360} max={360} step={15} units="°" />
              <p className="palette__about"><b>{GATE_INFO[tool].name}.</b> {GATE_INFO[tool].blurb}</p>
            </div>
          </section>

          <section className="comp__circuit" aria-label="Circuit">
            <p className="sr-status" role="status" aria-live="polite">{notice}</p>
            <div className="circuit-scroll plate">
              <div className="grid" style={{ '--rows': n, '--cols': COLUMNS }}>
                {Array.from({ length: n }, (_, q) => (
                  <div className="row" key={q} style={{ gridRow: q + 1 }}>
                    <span className="wire-label mono">q{q} <span className="muted">|0⟩</span></span>
                  </div>
                ))}
                {Array.from({ length: n }, (_, q) => Array.from({ length: COLUMNS }, (_, col) => {
                  const pend = pending && pending.col === col && pending.q === q;
                  return (
                    <button key={`${q}-${col}`} type="button"
                      className={`cell${pend ? ' is-pending' : ''}${col > runTo ? ' is-after' : ''}`}
                      style={{ gridRow: q + 1, gridColumn: col + 2 }}
                      aria-label={`Wire q${q}, step ${col + 1}`}
                      onClick={() => cellClick(col, q)}
                      onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; }}
                      onDrop={(e) => { e.preventDefault(); const t = e.dataTransfer.getData('text/plain'); if (GATE_INFO[t]) { setTool(t); place(t, col, q); } }} />
                  );
                }))}
                {circuit.gates.map((g) => {
                  const ws = wiresOf(g);
                  const top = Math.min(...ws), bottom = Math.max(...ws);
                  const sel = g.id === selected;
                  const after = g.col > runTo;
                  if (!isDouble(g.type)) {
                    return (
                      <button key={g.id} type="button" className={`gate${sel ? ' is-selected' : ''}${after ? ' is-after' : ''}${GATE_INFO[g.type].angle ? ' gate--rot' : ''}`}
                        style={{ gridRow: g.q + 1, gridColumn: g.col + 2 }} aria-pressed={sel}
                        aria-label={`${GATE_INFO[g.type].name} on q${g.q}, step ${g.col + 1}. Press to select.`}
                        onClick={() => setSelected(sel ? null : g.id)}>{gateLabel(g)}</button>
                    );
                  }
                  return (
                    <div key={g.id} className={`gate2${sel ? ' is-selected' : ''}${after ? ' is-after' : ''}`} style={{ gridRow: `${top + 1} / ${bottom + 2}`, gridColumn: g.col + 2, '--from': g.q - top, '--to': g.target - top, '--span': bottom - top + 1 }}>
                      <span className="gate2__line" aria-hidden="true" />
                      <button type="button" className="gate2__hit" aria-pressed={sel}
                        aria-label={`${GATE_INFO[g.type].name}, ${g.type === 'SWAP' ? `between q${g.q} and q${g.target}` : `control q${g.q}, target q${g.target}`}, step ${g.col + 1}. Press to select.`}
                        onClick={() => setSelected(sel ? null : g.id)} />
                      <span className={`gate2__end gate2__end--a ${g.type === 'SWAP' ? 'is-x' : 'is-dot'}`} style={{ '--at': g.q - top }} aria-hidden="true" />
                      <span className={`gate2__end gate2__end--b ${g.type === 'CX' ? 'is-plus' : g.type === 'CZ' ? 'is-dot' : 'is-x'}`} style={{ '--at': g.target - top }} aria-hidden="true" />
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="comp__under">
              <div className="inspector" aria-live="polite">
                {selGate ? (
                  <>
                    <p><b>{GATE_INFO[selGate.type].name}</b> at step {selGate.col + 1}. <span className="muted">{GATE_INFO[selGate.type].blurb}</span></p>
                    <div className="inspector__row">
                      {GATE_INFO[selGate.type].angle && (
                        <NumberInput label="Angle" value={selGate.angle ?? 90} onChange={(v) => commit(updateGate(circuit, selGate.id, { angle: v ?? 0 }))} min={-360} max={360} step={15} units="°" />
                      )}
                      <Button label="Remove this gate" variant="destructive" onClick={() => { commit(removeGate(circuit, selGate.id)); setSelected(null); }} />
                    </div>
                  </>
                ) : pending ? (
                  <p>{notice}</p>
                ) : (
                  <p className="muted">Pick a gate above, then click a cell, or drag the gate onto the wire. Click a placed gate to change or remove it. Delete removes it; Ctrl+Z undoes.</p>
                )}
              </div>
              <div className="examples">
                <span className="label">Try</span>
                {Object.entries(EXAMPLES).map(([k, ex]) => (
                  <Button key={k} label={ex.name} variant="ghost" size="sm" onClick={() => { commit(ex.make()); setSelected(null); setPending(null); setUpto(COLUMNS - 1); }} />
                ))}
              </div>
            </div>
            <div className="stepper">
              <Slider label="Show the state after step" min={0} max={COLUMNS - 1} step={1} value={runTo} valueDisplay="text"
                formatValue={(v) => (v >= Math.max(lastCol, 0) ? `${v + 1} (the end)` : String(v + 1))} onChange={setUpto} />
            </div>
          </section>

          <section className="comp__out" aria-label="Results">
            <article className="out out--state">
              <div className="out__head">
                <h2 className="h3">State vector</h2>
                <Switch label={`Show all ${2 ** n} amplitudes`} value={showAll} onChange={setShowAll} />
              </div>
              <p className="state-eq" aria-live="polite">{eq}</p>
              <p className="muted small">Kets read q0 q1 … from left to right. (IBM's composer writes them in the opposite order.)</p>
              {showAll && (
                <div className="amp-table" role="region" aria-label="All amplitudes" tabIndex={0}>
                  <table>
                    <thead><tr><th scope="col">Basis state</th><th scope="col">Amplitude</th><th scope="col">Probability</th></tr></thead>
                    <tbody>
                      {table.map((t) => (
                        <tr key={t.index} className={t.p < 1e-9 ? 'is-zero' : ''}>
                          <td className="mono">|{t.bits}⟩</td><td className="mono">{t.text}</td><td className="mono">{(t.p * 100).toFixed(2)}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </article>

            <article className="out out--probs">
              <div className="out__head"><h2 className="h3">Probabilities</h2><span className="label">{2 ** n} possible results</span></div>
              <div className={`bars${dense ? ' is-dense' : ''}`} role="img"
                aria-label={`Probabilities: ${table.filter((t) => t.p > 1e-9).map((t) => `${t.bits} ${(t.p * 100).toFixed(1)}%`).join(', ')}`}>
                {probs.map((p, i) => (
                  <div className="bar" key={i} title={`|${state.label(i)}⟩  ${(p * 100).toFixed(2)}%`}>
                    <span className="bar__v mono">{p > 0.0005 && !dense ? `${(p * 100).toFixed(p > 0.0995 ? 0 : 1)}%` : ''}</span>
                    <span className="bar__fill" style={{ transform: `scaleY(${p.toFixed(4)})` }} />
                    <span className="bar__k mono">{dense ? '' : state.label(i)}</span>
                  </div>
                ))}
              </div>
              {dense && (
                <p className="mono small top-list">
                  {table.filter((t) => t.p > 1e-9).sort((a, b) => b.p - a.p).slice(0, 8).map((t) => `|${t.bits}⟩ ${(t.p * 100).toFixed(1)}%`).join('   ')}
                </p>
              )}
            </article>

            <article className="out out--bloch">
              <div className="out__head">
                <h2 className="h3">Each qubit on its Bloch sphere</h2>
                <div className="out__tools">
                  <span className="label">drag to turn them; the orange line is each qubit’s path</span>
                  {!reduceMotion && <Button label="Play the paths" variant="ghost" size="sm" isDisabled={!traj.steps.length} onClick={() => multi.current.glide(0)} />}
                </div>
              </div>
              <div className="spheres" ref={sphereBox} style={{ '--n': n }}>
                <canvas ref={sphereCanvas} className="spheres__canvas" aria-hidden="true" />
                {Array.from({ length: n }, (_, q) => {
                  const v = blochs[q];
                  const len = Math.hypot(...v);
                  return (
                    <figure className="sphere" key={q}>
                      <div className="sphere__view" ref={(el) => { cellRefs.current[q] = el; }} role="img"
                        aria-label={`q${q}: x ${v[0].toFixed(2)}, y ${v[1].toFixed(2)}, z ${v[2].toFixed(2)}, length ${len.toFixed(2)}`} />
                      <figcaption className="mono">
                        <b>q{q}</b> <span className="muted">({v.map((x) => (Math.abs(x) < 5e-4 ? 0 : x).toFixed(2)).join(', ')})</span>
                        <span className={len < 0.999 ? 'ent' : 'muted'}>{len < 0.999 ? (len < 0.01 ? 'fully entangled' : `length ${len.toFixed(2)}: entangled`) : 'pure'}</span>
                      </figcaption>
                    </figure>
                  );
                })}
              </div>
            </article>
          </section>
        </div>
      </main>
      <SiteFooter root="../" />
    </>
  );
}
