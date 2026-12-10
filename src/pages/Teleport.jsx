import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { Slider } from '@astryxdesign/core/Slider';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { SiteHeader, SiteFooter } from '../components/Shell.jsx';
import ProtocolCircuit from '../components/ProtocolCircuit.jsx';
import { Correlations, SphereCaption, Channel } from '../components/Labs.jsx';
import { createMultiBloch } from '../three/multiBloch.js';
import { State, fromBloch } from '../lib/quantum.js';
import { equation } from '../lib/circuit.js';
import { teleportState, teleportBranches, bobShown, bobNote, mixSentence, matchWith, fixFor, correlations } from '../lib/protocols.js';

const D = Math.PI / 180;
const STEP_TITLES = ['The message', 'Share an entangled pair', 'Alice mixes the message in', 'Alice measures', 'Send the two bits', 'Bob fixes his qubit'];
const PRESETS = [
  { label: '|0⟩', theta: 0, phi: 0 },
  { label: '|1⟩', theta: 180, phi: 0 },
  { label: '|+⟩', theta: 90, phi: 0 },
  { label: '|−⟩', theta: 90, phi: 180 },
  { label: '|+i⟩', theta: 90, phi: 90 },
];
const OUTCOMES = ['00', '01', '10', '11'];
const FIX_WORDS = {
  none: 'nothing: his qubit is already the message',
  X: 'an X gate, a half turn about the x axis',
  Z: 'a Z gate, a half turn about the z axis',
  'X then Z': 'an X gate, then a Z gate',
};

const WIRES = [{ label: 'msg |ψ⟩' }, { label: 'A |0⟩' }, { label: 'B |0⟩' }];
const COLUMNS = [
  { step: 1, gates: [{ kind: 'H', wire: 1 }] },
  { step: 1, gates: [{ kind: 'cx', control: 1, wire: 2 }] },
  { step: 2, gates: [{ kind: 'cx', control: 0, wire: 1 }] },
  { step: 2, gates: [{ kind: 'H', wire: 0 }] },
  { step: 3, gates: [{ kind: 'measure', wire: 0 }, { kind: 'measure', wire: 1 }] },
  { step: 5, gates: [{ kind: 'cX', wire: 2, classical: 1 }] },
  { step: 5, gates: [{ kind: 'cZ', wire: 2, classical: 0 }] },
];

// Bob’s one-qubit part of the three-qubit state for Alice’s reading o (index 0..3), renormalised.
function bobPart(s, o, scale) {
  return State.fromAmplitudes(1, [[s.re[2 * o] * scale, s.im[2 * o] * scale], [s.re[2 * o + 1] * scale, s.im[2 * o + 1] * scale]]);
}

// A one-qubit state as a bare sum of kets, without the "|ψ⟩ =" in front.
const ket = (s) => equation(s).replace(/^\|ψ⟩ = /, '');

export default function Teleport() {
  const [theta, setTheta] = useState(60);
  const [phi, setPhi] = useState(45);
  const [step, setStep] = useState(0);
  const [outcome, setOutcome] = useState([1, 0]);
  const [shots, setShots] = useState(0); // Alice's measurements so far
  const [landed, setLanded] = useState(true); // have Alice's bits reached Bob?
  const [m1, m2] = outcome;
  const o = 2 * m1 + m2;

  const msg = useMemo(() => ({ theta: theta * D, phi: phi * D }), [theta, phi]);
  const full = useMemo(() => teleportState(msg, step, outcome), [msg, step, outcome]);
  const mixed = useMemo(() => teleportState(msg, 2, [0, 0]), [msg]);
  const branches = useMemo(() => teleportBranches(msg), [msg]);
  const bob = useMemo(() => bobShown(msg, step, outcome, landed), [msg, step, outcome, landed]);
  const strip = step >= 2;
  const vectors = useMemo(() => {
    const v = [full.bloch(0), full.bloch(1), bob];
    return strip ? [...v, ...branches.map((b) => b.vector)] : v;
  }, [full, bob, strip, branches]);
  const match = matchWith(teleportState(msg, 5, outcome).bloch(2), msg);
  const fix = fixFor(outcome);
  const msgEq = equation(fromBloch(msg.theta, msg.phi), { name: '|ψ⟩' });

  // one sphere canvas over both labs: Alice’s two qubits, Bob’s qubit, then the four possibilities
  const box = useRef(null), canvas = useRef(null), cells = useRef([]), multi = useRef(null);
  useEffect(() => { multi.current = createMultiBloch(canvas.current, box.current); return () => multi.current.dispose(); }, []);
  useEffect(() => {
    multi.current.setCount(vectors.length, cells.current.slice(0, vectors.length));
    multi.current.setVectors(vectors);
  }, [vectors]);

  const measure = () => { const k = Math.floor(Math.random() * 4); setOutcome([k >> 1, k & 1]); setShots((n) => n + 1); };
  const go = (i) => {
    const n = Math.max(0, Math.min(5, i));
    // reaching the measurement for the first time measures for real: the reading is random
    if (n >= 3 && step < 3) { measure(); setShots(1); }
    // the bits set off when the send step opens; Bob learns his state only when they land
    if (n === 4 && step !== 4) setLanded(matchMedia('(prefers-reduced-motion: reduce)').matches);
    setStep(n);
  };
  // if the landing is never seen (a background tab), let the bits arrive anyway
  useEffect(() => {
    if (step !== 4 || landed) return;
    const t = setTimeout(() => setLanded(true), 1600);
    return () => clearTimeout(t);
  }, [step, landed]);
  const cell = (i) => (el) => { cells.current[i] = el; };
  const vecLabel = (v) => `x ${v[0].toFixed(2)}, y ${v[1].toFixed(2)}, z ${v[2].toFixed(2)}`;

  return (
    <>
      <SiteHeader page="teleport" root="../" />
      <main id="main" className="proto">
        <div className="wrap">
          <header className="proto__head">
            <h1 className="h2">Send a qubit with two ordinary bits</h1>
            <p className="lead">Choose a qubit state for Alice to send. Then follow the protocol step by step, and watch Bob’s qubit become her message without the qubit itself ever making the trip.</p>
          </header>

          <section className="proto__inputs" aria-label="The message">
            <div className="proto__msg">
              <Slider label="Tilt θ (from |0⟩)" min={0} max={180} step={1} value={theta} valueDisplay="text" formatValue={(v) => `${v}°`} onChange={setTheta} />
              <Slider label="Phase φ (around z)" min={0} max={359} step={1} value={phi} valueDisplay="text" formatValue={(v) => `${v}°`} onChange={setPhi} />
              <div className="proto__presets">
                {PRESETS.map((p) => <Button key={p.label} label={p.label} size="sm" variant={p.theta === theta && p.phi === phi ? 'secondary' : 'ghost'} onClick={() => { setTheta(p.theta); setPhi(p.phi); }} />)}
                <Button label="Random" size="sm" variant="ghost" onClick={() => { setTheta(Math.round(Math.acos(1 - 2 * Math.random()) / D)); setPhi(Math.floor(Math.random() * 360)); }} />
              </div>
            </div>
            <div className="proto__side">
              <span className="label">Alice’s message</span>
              <p className="state-eq">{msgEq}</p>
              <p className="muted small">Alice does not know this state. You do, so you can check Bob’s result at the end.</p>
            </div>
          </section>

          <section className="labs" ref={box} aria-label="Alice’s lab and Bob’s lab">
            <canvas ref={canvas} className="labs__canvas" aria-hidden="true" />
            <div className="lab">
              <div className="lab__head"><h2 className="lab__name">Alice’s lab</h2><span className="label">drag to turn the spheres</span></div>
              <div className="lab__spheres" style={{ '--n': 2 }}>
                <figure className="sphere">
                  <div className="sphere__view" ref={cell(0)} role="img" aria-label={`Message qubit: ${vecLabel(vectors[0])}`} />
                  <SphereCaption name="message" vector={vectors[0]} />
                </figure>
                <figure className="sphere">
                  <div className="sphere__view" ref={cell(1)} role="img" aria-label={`Alice’s half of the pair: ${vecLabel(vectors[1])}`} />
                  <SphereCaption name="Alice’s half" vector={vectors[1]} />
                </figure>
              </div>
            </div>

            <Channel label="Ordinary channel" sent={step >= 4} onLanded={() => setLanded(true)} items={step >= 3 ? [{ key: 'm1', label: String(m1) }, { key: 'm2', label: String(m2) }] : []} />

            <div className="lab">
              <div className="lab__head"><h2 className="lab__name">Bob’s lab</h2><span className="label">far away</span></div>
              <div className="lab__spheres lab__spheres--one">
                <figure className="sphere">
                  <div className="sphere__view" ref={cell(2)} role="img" aria-label={`Bob’s qubit, as far as Bob knows: ${vecLabel(bob)}`} />
                  <SphereCaption name="Bob’s half" vector={bob} note={bobNote(step, landed)} />
                </figure>
              </div>
              {strip && (
                <div className="strip">
                  <span className="label">{step === 3 ? 'What Bob really holds, though he can’t tell which yet' : 'Bob’s qubit for each reading Alice could get'}</span>
                  <div className="strip__cells">
                    {branches.map((b, k) => (
                      <figure className={`sphere${step >= 3 && k === o ? ' is-hit' : ''}`} key={k}>
                        <div className="sphere__view" ref={cell(3 + k)} role="img" aria-label={`If Alice reads ${OUTCOMES[k]}: ${vecLabel(b.vector)}`} />
                        <figcaption className="mono"><b>{OUTCOMES[k]}</b><span className="sphere__note">fix: {b.fix}</span></figcaption>
                      </figure>
                    ))}
                  </div>
                </div>
              )}
            </div>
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
                  <p>Alice has a qubit in a state she does not know, and she wants Bob, far away, to have it. The orange arrow in her lab shows the state you chose.</p>
                  <p>She cannot just measure it and phone Bob the answer. A measurement gives one bit, 0 or 1, and wipes out the rest of the state. And no machine can copy an unknown qubit.</p>
                  <details className="deeper"><summary>The maths</summary>
                    <p className="math">|ψ⟩ = cos(θ/2)|0⟩ + e<sup>iφ</sup> sin(θ/2)|1⟩</p>
                    <p>With θ = {theta}° and φ = {phi}°: {msgEq}.</p>
                  </details>
                </>}

                {step === 1 && <>
                  <p>Before any message exists, Alice and Bob make a pair of qubits with a Hadamard and a CNOT. Alice keeps one half. Bob takes the other far away.</p>
                  <p>Look at the two halves: neither has an arrow, only a dot at the centre. An entangled qubit has no direction of its own. Its state lives in the pair: measure both the same way and the results are tied together, as the correlations show.</p>
                  <details className="deeper"><summary>The maths</summary>
                    <p className="math">|Φ<sup>+</sup>⟩ = (|00⟩ + |11⟩)/√2</p>
                    <p>ZZ = +1 means both halves always give the same bit in the 0/1 basis. XX = +1 means the same in the +/− basis.</p>
                  </details>
                </>}

                {step === 2 && <>
                  <p>Alice puts her message and her half of the pair through a CNOT, then a Hadamard on the message. Nothing at all happens in Bob’s lab.</p>
                  <p>Now regroup the three-qubit state by the two bits Alice could read. In every part, Bob’s qubit is already the message, scrambled in one of four known ways. The row under Bob’s sphere shows all four.</p>
                  <details className="deeper"><summary>The maths</summary>
                    <p className="math">½ Σ<sub>m₁m₂</sub> |m₁m₂⟩ ⊗ X<sup>m₂</sup>Z<sup>m₁</sup>|ψ⟩</p>
                    <p>{mixSentence(msg.theta)}</p>
                  </details>
                </>}

                {step === 3 && <>
                  <p>Alice measures her two qubits and gets two bits. All four readings are equally likely, whatever the message. Press Measure, or pick a reading to see each case.</p>
                  <div className="act">
                    <Button label="Measure" variant="primary" onClick={measure} />
                    <SegmentedControl label="Alice’s reading" value={OUTCOMES[o]} onChange={(v) => setOutcome([+v[0], +v[1]])}>
                      {OUTCOMES.map((k) => <SegmentedControlItem key={k} value={k} label={k} />)}
                    </SegmentedControl>
                  </div>
                  <p>Alice read <b className="mono">{OUTCOMES[o]}</b>{shots > 1 ? ` (measurement ${shots})` : ''}, so Bob’s qubit is now the version marked in orange. But Bob cannot tell which of the four he has. Mixed evenly, the four cancel out, so from where he stands his qubit still has no direction.</p>
                  <details className="deeper"><summary>The maths</summary>
                    <p>Each reading has probability |½|² = ¼, and the four versions of Bob’s qubit average to the centre of the sphere. That is why nothing reaches Bob faster than light.</p>
                  </details>
                </>}

                {step === 4 && <>
                  <p>Alice sends the two bits <b className="mono">{OUTCOMES[o]}</b> over an ordinary channel: a phone call, a radio signal. They travel no faster than light.</p>
                  <p>{landed
                    ? <>The bits have arrived, so Bob now knows which version he holds, and his sphere shows it: {fix === 'none' ? 'the message itself, as it happens.' : 'the message, still scrambled.'}</>
                    : <>Bob is waiting for them. Until they land he cannot know which version he holds, so his sphere still shows no direction.</>}</p>
                </>}

                {step === 5 && <>
                  <p>The bits were <b className="mono">{OUTCOMES[o]}</b>, so Bob applies {FIX_WORDS[fix]}.</p>
                  <p className="big">Match {Math.round(match * 100)}%</p>
                  <p>Bob’s qubit is now Alice’s message. Her message qubit is just |{m1}⟩: the original is gone, so the state moved rather than being copied. Only two ordinary bits travelled, plus the pair shared earlier.</p>
                  <div className="table-scroll">
                    <table className="cases">
                      <thead><tr><th scope="col">Alice reads</th><th scope="col">Bob holds</th><th scope="col">Bob applies</th><th scope="col">Bob ends with</th></tr></thead>
                      <tbody>
                        {branches.map((b, k) => (
                          <tr key={k} className={k === o ? 'is-hit' : undefined}>
                            <td>{OUTCOMES[k]}</td>
                            <td>{ket(bobPart(teleportState(msg, 3, b.bits), k, 1))}</td>
                            <td>{b.fix}</td>
                            <td>|ψ⟩</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <details className="deeper"><summary>The maths</summary>
                    <p className="math">Z<sup>m₁</sup>X<sup>m₂</sup> · X<sup>m₂</sup>Z<sup>m₁</sup>|ψ⟩ = |ψ⟩</p>
                    <p>Each fix undoes its scramble, because X·X = Z·Z = 1.</p>
                  </details>
                </>}
              </article>

              <div className="step-nav">
                <Button label="Back" variant="secondary" isDisabled={step === 0} onClick={() => go(step - 1)} />
                {step < 5 && <Button label={`Next: ${STEP_TITLES[step + 1].toLowerCase()}`} variant="primary" onClick={() => go(step + 1)} />}
              </div>
            </section>

            <section className="proto__viz" aria-label="The circuit and the state">
              <div className="panel plate">
                <div className="panel__head"><h2 className="h3">Circuit</h2><span className="label">3 qubits, 2 bits</span></div>
                <div className="circuit-scroll"><ProtocolCircuit wires={WIRES} columns={COLUMNS} stage={step} label="Teleportation circuit: a Bell pair, Alice’s CNOT and Hadamard, two measurements, and Bob’s X and Z switched by the bits" /></div>
              </div>

              {(step === 1 || step === 2) && (
                <div className="panel">
                  <div className="panel__head"><h2 className="h3">Correlations of the pair</h2><span className="label">Alice’s half and Bob’s half</span></div>
                  <Correlations values={correlations(full, 1, 2)} />
                </div>
              )}

              <div className="panel">
                <div className="panel__head"><h2 className="h3">{step === 2 ? 'The state, regrouped' : 'The state'}</h2><span className="label">qubits: message, Alice, Bob</span></div>
                {step === 2 ? (
                  <ul className="regroup">
                    {OUTCOMES.map((k, i) => (
                      <li key={k} className="mono">½ |{k}⟩ ⊗ ({ket(bobPart(mixed, i, 2))})</li>
                    ))}
                  </ul>
                ) : (
                  <p className="state-eq">{equation(full, { max: 8, name: '|Ψ⟩' })}</p>
                )}
              </div>
            </section>
          </div>

          <aside className="mirror">
            <span className="label">The mirror image</span>
            <p>Teleportation spends a shared pair and two ordinary bits to move one qubit. <a href="../dense-coding/">Superdense coding</a> does the reverse: it spends a shared pair and one qubit to move two ordinary bits.</p>
          </aside>
        </div>
      </main>
      <SiteFooter root="../" />
    </>
  );
}
