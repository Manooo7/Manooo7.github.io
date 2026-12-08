import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { Slider } from '@astryxdesign/core/Slider';
import { NumberInput } from '@astryxdesign/core/NumberInput';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { SiteHeader, SiteFooter } from '../components/Shell.jsx';
import QpeCircuit from '../components/QpeCircuit.jsx';
import { createMultiBloch } from '../three/multiBloch.js';
import { qpeState, countingState, readoutProbabilities, estimate, toBinaryFraction, powerOf, kickOrder } from '../lib/qpe.js';
import { equation } from '../lib/circuit.js';

const PRESETS = [
  { label: 'Z gate (½)', phi: 0.5 },
  { label: 'S gate (¼)', phi: 0.25 },
  { label: 'T gate (⅛)', phi: 0.125 },
  { label: '5/8', phi: 0.625 },
  { label: '1/3 (no exact answer)', phi: 1 / 3 },
];

const STEP_TITLES = ['The hidden phase', 'Prepare the qubits', 'Spread the counting qubits', 'Phase kickback', 'Inverse Fourier transform', 'Measure and read φ'];

const fmtPhi = (p) => {
  for (const d of [2, 4, 8, 16, 32, 64]) { const n = Math.round(p * d); if (Math.abs(n / d - p) < 1e-9) return `${n}/${d}`; }
  return p.toFixed(4);
};

function Dial({ phi }) {
  const a = 2 * Math.PI * phi - Math.PI / 2;
  const r = 34, c = 42;
  const large = phi > 0.5 ? 1 : 0;
  const ex = c + r * Math.cos(a), ey = c + r * Math.sin(a);
  return (
    <svg className="dial" viewBox="0 0 84 84" role="img" aria-label={`A dial turned by ${fmtPhi(phi)} of a full turn`}>
      <circle cx={c} cy={c} r={r} className="dial__ring" />
      {phi > 0.0005 && phi < 0.9995 && <path d={`M${c} ${c - r} A ${r} ${r} 0 ${large} 1 ${ex} ${ey}`} className="dial__arc" />}
      <line x1={c} y1={c} x2={ex} y2={ey} className="dial__hand" />
      <circle cx={c} cy={c} r={3} className="dial__hub" />
    </svg>
  );
}

export default function Qpe() {
  const [phi, setPhi] = useState(0.625);
  const [t, setT] = useState(3);
  const [step, setStep] = useState(0);
  const [kicks, setKicks] = useState(0);
  const [shots, setShots] = useState([]); // measured y values

  // a new input resets the measurements; a new t resets the kickback counter
  useEffect(() => { setShots([]); }, [phi, t]);
  useEffect(() => { setKicks((k) => Math.min(k, t)); }, [t]);

  const stage = step; // stages line up with steps
  const kickN = step === 3 ? kicks : t;
  const full = useMemo(() => qpeState(phi, t, stage, kickN), [phi, t, stage, kickN]);
  const reg = useMemo(() => countingState(full, t), [full, t]);
  const vectors = useMemo(() => Array.from({ length: t + 1 }, (_, q) => full.bloch(q)), [full, t]);
  const probs = useMemo(() => readoutProbabilities(phi, t), [phi, t]);
  const est = useMemo(() => estimate(phi, t), [phi, t]);
  const Q = 2 ** t;

  // the Bloch spheres: one per counting qubit plus the target
  const box = useRef(null), canvas = useRef(null), cells = useRef([]), multi = useRef(null);
  useEffect(() => { multi.current = createMultiBloch(canvas.current, box.current); return () => multi.current.dispose(); }, []);
  useEffect(() => { multi.current.setCount(t + 1, cells.current.slice(0, t + 1)); multi.current.setVectors(vectors); }, [t, vectors]);

  function measure(n) {
    const cdf = []; let acc = 0;
    for (const p of probs) { acc += p; cdf.push(acc); }
    const out = [];
    for (let k = 0; k < n; k++) { const r = Math.random() * acc; out.push(cdf.findIndex((c) => c >= r)); }
    setShots((s) => [...s, ...out].slice(-2000));
  }
  const counts = useMemo(() => { const c = new Array(Q).fill(0); shots.forEach((y) => { if (y >= 0 && y < Q) c[y]++; }); return c; }, [shots, Q]);
  const last = shots[shots.length - 1];

  const regEq = equation(reg, { max: 4, name: '|c⟩' });
  const nextJ = kickOrder(t)[kicks];

  // entering the kickback step always starts with no controlled gates applied
  const go = (i) => { const n = Math.max(0, Math.min(5, i)); if (n === 3 && step !== 3) setKicks(0); setStep(n); };

  return (
    <>
      <SiteHeader page="qpe" root="../" />
      <main id="main" className="qpe">
        <div className="wrap">
          <header className="qpe__head">
            <div>
              <h1 className="h2">Read a hidden phase, one step at a time</h1>
            </div>
            <p className="lead">Choose the phase a gate hides and how many qubits to read it with. Then walk through the circuit and watch the phase turn into binary digits.</p>
          </header>

          <section className="qpe__inputs" aria-label="Your inputs">
            <div className="qpe__phi">
              <Dial phi={phi} />
              <div className="qpe__phi-controls">
                <Slider label="Hidden phase φ (fraction of a full turn)" min={0} max={0.984375} step={1 / 64} value={phi}
                  valueDisplay="text" formatValue={fmtPhi} onChange={setPhi} />
                <div className="qpe__presets">
                  {PRESETS.map((p) => <Button key={p.label} label={p.label} variant={Math.abs(p.phi - phi) < 1e-9 ? 'secondary' : 'ghost'} size="sm" onClick={() => setPhi(p.phi)} />)}
                </div>
              </div>
              <NumberInput label="Or type φ (0 to 1)" value={Number(phi.toFixed(6))} min={0} max={0.999999} step={0.01} onChange={(v) => setPhi(Math.max(0, Math.min(0.999999, v ?? 0)))} />
            </div>
            <div className="qpe__t">
              <SegmentedControl label="Counting qubits (digits of precision)" size="lg" value={String(t)} onChange={(v) => setT(+v)}>
                {[1, 2, 3, 4, 5, 6].map((n) => <SegmentedControlItem key={n} value={String(n)} label={String(n)} />)}
              </SegmentedControl>
              <p className="muted small">With {t} qubit{t > 1 ? 's' : ''} the answer is a multiple of 1/{Q}. {est.exact ? `φ = ${fmtPhi(phi)} fits exactly.` : `φ = ${fmtPhi(phi)} does not fit exactly, so expect a best guess.`}</p>
            </div>
          </section>

          <div className="qpe__grid">
            <section className="qpe__steps" aria-label="Steps">
              <ol className="dots">
                {STEP_TITLES.map((s, i) => (
                  <li key={s}><button type="button" className={`dot${i === step ? ' is-on' : ''}${i < step ? ' is-done' : ''}`} aria-current={i === step ? 'step' : undefined} aria-label={`Step ${i + 1}: ${s}`} onClick={() => go(i)}>{i + 1}</button></li>
                ))}
              </ol>

              <article className="step" aria-live="polite">
                <h2 className="h3 step__title">{STEP_TITLES[step]}</h2>

                {step === 0 && <>
                  <p>Some gates leave one special state almost alone: they only multiply it by a phase, a turn of <b>φ</b> of a full circle. That state is called an <em>eigenstate</em> of the gate.</p>
                  <p>Phase estimation finds φ without being told it. You set φ above (the dial shows it); the circuit's job is to read it back as a binary fraction.</p>
                  <details className="deeper"><summary>The maths</summary>
                    <p className="math">U|ψ⟩ = e<sup>2πiφ</sup>|ψ⟩</p>
                    <p>Here U is the phase gate P(2πφ) and its eigenstate is |1⟩. The Z, S and T gates are phase gates with φ = ½, ¼ and ⅛.</p>
                  </details>
                </>}

                {step === 1 && <>
                  <p>There are two groups of qubits. The <b>{t} counting qubit{t > 1 ? 's' : ''}</b> start at |0⟩ and will hold the answer, one binary digit each. The <b>target</b> is put in the eigenstate |1⟩: its arrow points down.</p>
                  <p>More counting qubits give more digits, so a finer answer: {t} digit{t > 1 ? 's' : ''} resolve φ to the nearest 1/{Q}.</p>
                </>}

                {step === 2 && <>
                  <p>A Hadamard on each counting qubit tips its arrow onto the equator. Together the counting qubits now hold every number from 0 to {Q - 1} at once, all with the same size.</p>
                  <details className="deeper"><summary>The maths</summary>
                    <p className="math">|c⟩ = (1/√{Q}) Σ<sub>y</sub> |y⟩</p>
                  </details>
                </>}

                {step === 3 && <>
                  <p>Each counting qubit now controls U applied 1, 2, 4, … times. The target does not change, because it is an eigenstate. Instead the phase <b>kicks back</b> onto the control, which turns around the equator.</p>
                  <p>The bottom counting qubit turns by φ, the next by 2φ, the next by 4φ: each one holds a different binary digit of φ in its angle.</p>
                  <div className="kick">
                    <Slider label="Controlled gates applied" min={0} max={t} step={1} value={kicks} valueDisplay="text" formatValue={(v) => `${v} of ${t}`} onChange={setKicks} />
                    <div className="kick__btns">
                      <Button label={kicks < t ? `Apply U${powerOf(t, nextJ) > 1 ? '^' + powerOf(t, nextJ) : ''} on c${nextJ}` : 'All applied'} variant="primary" isDisabled={kicks >= t} onClick={() => setKicks((k) => Math.min(t, k + 1))} />
                      <Button label="Start again" variant="secondary" isDisabled={kicks === 0} onClick={() => setKicks(0)} />
                    </div>
                    {kicks > 0 && <p className="muted small mono">Last: c{kickOrder(t)[kicks - 1]} turned by {powerOf(t, kickOrder(t)[kicks - 1])}·φ = {((powerOf(t, kickOrder(t)[kicks - 1]) * phi) % 1).toFixed(3)} of a turn</p>}
                  </div>
                  <details className="deeper"><summary>The maths</summary>
                    <p className="math">|c⟩ = (1/√{Q}) Σ<sub>y</sub> e<sup>2πiφy</sup> |y⟩</p>
                    <p>Counting qubit c<sub>j</sub> picks up the phase e<sup>2πi·2<sup>t−1−j</sup>φ</sup> on its |1⟩ part.</p>
                  </details>
                </>}

                {step === 4 && <>
                  <p>The counting register now holds φ as a pattern of turning arrows, a Fourier pattern. The inverse quantum Fourier transform turns that pattern back into an ordinary number.</p>
                  <p>{est.exact
                    ? <>Because φ·{Q} = {Math.round(phi * Q)} is a whole number, the register becomes exactly |{est.best.toString(2).padStart(t, '0')}⟩: the arrows now point straight up (0) or down (1), spelling the digits.</>
                    : <>φ·{Q} = {(phi * Q).toFixed(3)} is not a whole number, so the register is a spread of numbers, peaked at the ones closest to it.</>}</p>
                  <details className="deeper"><summary>The maths</summary>
                    <p className="math">QFT<sup>†</sup>: (1/√{Q}) Σ<sub>y</sub> e<sup>2πiφy</sup>|y⟩ → |{'{'}φ·2<sup>t</sup>{'}'}⟩</p>
                  </details>
                </>}

                {step === 5 && <>
                  <p>Measure the counting qubits and read the digits as a binary fraction: y = {est.best.toString(2).padStart(t, '0')} means φ ≈ {toBinaryFraction(est.best, t)}<sub>2</sub> = {est.estimate.toFixed(4)}.</p>
                  <div className="measure">
                    <Button label="Measure once" variant="primary" onClick={() => measure(1)} />
                    <Button label="Measure 100 times" variant="secondary" onClick={() => measure(100)} />
                    <Button label="Clear" variant="ghost" isDisabled={!shots.length} onClick={() => setShots([])} />
                  </div>
                  {last !== undefined && (
                    <p className="result mono">Last reading: {last.toString(2).padStart(t, '0')} → φ ≈ {(last / Q).toFixed(4)} &nbsp;<span className="muted">(true φ = {phi.toFixed(4)})</span></p>
                  )}
                  <dl className="facts">
                    <div><dt>Best guess</dt><dd>{fmtPhi(est.estimate)} = {est.estimate.toFixed(4)}, off by {est.error.toFixed(4)}</dd></div>
                    <div><dt>Its chance</dt><dd>{(est.pBest * 100).toFixed(1)}% per run{est.exact ? ', a certain answer' : ''}</dd></div>
                    <div><dt>Runs so far</dt><dd>{shots.length}</dd></div>
                  </dl>
                  <details className="deeper"><summary>Why the guess is usually right</summary>
                    <p>Even when φ does not fit in {t} digits, the nearest t-digit value comes out at least 4/π² ≈ 40.5% of the time. Add counting qubits for a finer answer, or run a few times and take the most common reading.</p>
                  </details>
                </>}
              </article>

              <div className="step-nav">
                <Button label="Back" variant="secondary" isDisabled={step === 0} onClick={() => go(step - 1)} />
                {step < 5 && <Button label={`Next: ${STEP_TITLES[step + 1].toLowerCase()}`} variant="primary" onClick={() => go(step + 1)} />}
              </div>
            </section>

            <section className="qpe__viz" aria-label="What the qubits are doing">
              <div className="panel plate">
                <div className="panel__head"><h2 className="h3">Circuit</h2><span className="label">{t + 1} qubits</span></div>
                <div className="circuit-scroll"><QpeCircuit t={t} stage={step} kicks={kickN} /></div>
              </div>

              <div className="panel">
                <div className="panel__head"><h2 className="h3">Each qubit</h2><span className="label">drag to turn them</span></div>
                <div className="spheres" ref={box} style={{ '--n': t + 1 }}>
                  <canvas ref={canvas} className="spheres__canvas" aria-hidden="true" />
                  {Array.from({ length: t + 1 }, (_, q) => {
                    const v = vectors[q] || [0, 0, 1];
                    return (
                      <figure className="sphere" key={q}>
                        <div className="sphere__view" ref={(el) => { cells.current[q] = el; }} role="img"
                          aria-label={`${q < t ? `counting qubit c${q}` : 'target'}: x ${v[0].toFixed(2)}, y ${v[1].toFixed(2)}, z ${v[2].toFixed(2)}`} />
                        <figcaption className="mono"><b>{q < t ? `c${q}` : 'target'}</b>{q < t && step === 3 && kickOrder(t).indexOf(q) === kicks ? <span className="ent">next</span> : null}</figcaption>
                      </figure>
                    );
                  })}
                </div>
              </div>

              <div className="panel">
                <div className="panel__head"><h2 className="h3">{step >= 4 ? 'Chance of each reading' : 'Counting register'}</h2>
                  {step >= 4 && <span className="label">{Q} possible readings</span>}</div>
                {step < 4 ? (
                  <p className="state-eq">{step === 0 ? 'Set φ, then press Next.' : regEq}</p>
                ) : (
                  <div className={`bars${Q > 16 ? ' is-dense' : ''}`} role="img"
                    aria-label={`Readings: ${probs.map((p, y) => [p, y]).filter(([p]) => p > 0.01).map(([p, y]) => `${y.toString(2).padStart(t, '0')} ${(p * 100).toFixed(1)}%`).join(', ')}`}>
                    {probs.map((p, y) => {
                      const measured = shots.length ? counts[y] / shots.length : null;
                      return (
                        <div className={`bar${y === est.best ? ' is-best' : ''}`} key={y} title={`${y.toString(2).padStart(t, '0')} → ${(y / Q).toFixed(4)}: ${(p * 100).toFixed(1)}%`}>
                          <span className="bar__v mono">{Q <= 16 && p > 0.005 ? `${(p * 100).toFixed(p > 0.0995 ? 0 : 1)}%` : ''}</span>
                          <span className="bar__fill" style={{ transform: `scaleY(${p.toFixed(4)})` }} />
                          {measured !== null && <span className="bar__shot" style={{ '--m': measured.toFixed(4) }} />}
                          <span className="bar__k mono">{Q <= 16 ? y.toString(2).padStart(t, '0') : ''}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
                {step >= 4 && shots.length > 0 && <p className="muted small">Bars: the predicted chance. Ticks: the share of your {shots.length} measurements.</p>}
              </div>
            </section>
          </div>
        </div>
      </main>
      <SiteFooter root="../" />
    </>
  );
}
