import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { SiteHeader, SiteFooter } from '../components/Shell.jsx';
import ProtocolCircuit from '../components/ProtocolCircuit.jsx';
import { Correlations, SphereCaption, Channel } from '../components/Labs.jsx';
import { createMultiBloch } from '../three/multiBloch.js';
import { equation } from '../lib/circuit.js';
import { denseState, aliceGate, bellName, correlations } from '../lib/protocols.js';

const STEP_TITLES = ['Share an entangled pair', 'Pick two bits', 'Alice encodes', 'Send one qubit', 'Bob decodes'];
const BITS = ['00', '01', '10', '11'];
const GATE_WORDS = {
  I: 'nothing at all (the identity)',
  X: 'an X gate',
  Z: 'a Z gate',
  ZX: 'an X gate, then a Z gate',
};
const WIRES = [{ label: 'A |0⟩' }, { label: 'B |0⟩' }];

export default function DenseCoding() {
  const [bits, setBits] = useState([1, 0]);
  const [step, setStep] = useState(0);
  const [b1, b2] = bits;
  const word = `${b1}${b2}`;
  const sent = step >= 3;

  const full = useMemo(() => denseState(bits, step), [bits, step]);
  const vectors = useMemo(() => [full.bloch(0), full.bloch(1)], [full]);
  const gate = aliceGate(bits);
  const bell = bellName(denseState(bits, 2));
  const columns = useMemo(() => [
    { step: 0, gates: [{ kind: 'H', wire: 0 }] },
    { step: 0, gates: [{ kind: 'cx', control: 0, wire: 1 }] },
    { step: 2, gates: [{ kind: gate, wire: 0 }] },
    { step: 4, gates: [{ kind: 'cx', control: 0, wire: 1 }] },
    { step: 4, gates: [{ kind: 'H', wire: 0 }] },
    { step: 4, gates: [{ kind: 'measure', wire: 0 }, { kind: 'measure', wire: 1 }] },
  ], [gate]);

  // one sphere canvas over both labs
  const box = useRef(null), canvas = useRef(null), cells = useRef([]), multi = useRef(null);
  useEffect(() => { multi.current = createMultiBloch(canvas.current, box.current); return () => multi.current.dispose(); }, []);
  useEffect(() => {
    multi.current.setCount(2, cells.current.slice(0, 2));
    multi.current.setVectors(vectors);
  }, [vectors, sent]);

  // Alice’s qubit travels: it is drawn in Alice’s lab before step 4 and in Bob’s lab after,
  // and slides from the old place to the new one (unless the visitor prefers less motion)
  const traveller = useRef(null), from = useRef(null);
  useLayoutEffect(() => {
    const el = traveller.current, was = from.current;
    from.current = null;
    if (!el || !was || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const now = el.getBoundingClientRect();
    const dx = was.left - now.left, dy = was.top - now.top;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
    el.style.transition = 'none';
    el.style.transform = `translate(${dx}px, ${dy}px)`;
    el.getBoundingClientRect();
    el.style.transition = 'transform .9s cubic-bezier(.2, .7, .2, 1)';
    el.style.transform = '';
    // redraw the spheres every frame until the slide really ends (frames can be throttled, so no fixed timer)
    let moving = true, raf = 0;
    const tick = () => { multi.current?.refresh(); if (moving) raf = requestAnimationFrame(tick); };
    const stop = () => { moving = false; cancelAnimationFrame(raf); el.style.transition = ''; multi.current?.refresh(); };
    el.addEventListener('transitionend', stop, { once: true });
    el.addEventListener('transitioncancel', stop, { once: true });
    tick();
  }, [sent]);

  const go = (i) => {
    from.current = traveller.current?.getBoundingClientRect() ?? null;
    setStep(Math.max(0, Math.min(4, i)));
  };
  const cell = (i) => (el) => { cells.current[i] = el; };
  const vecLabel = (v) => `x ${v[0].toFixed(2)}, y ${v[1].toFixed(2)}, z ${v[2].toFixed(2)}`;

  const aliceQubit = (
    <figure className="sphere" ref={traveller}>
      <div className="sphere__view" ref={cell(0)} role="img" aria-label={`Alice’s half of the pair: ${vecLabel(vectors[0])}`} />
      <SphereCaption name="Alice’s half" vector={vectors[0]} />
    </figure>
  );
  const bobQubit = (
    <figure className="sphere">
      <div className="sphere__view" ref={cell(1)} role="img" aria-label={`Bob’s half of the pair: ${vecLabel(vectors[1])}`} />
      <SphereCaption name="Bob’s half" vector={vectors[1]} />
    </figure>
  );

  return (
    <>
      <SiteHeader page="dense" root="../" />
      <main id="main" className="proto">
        <div className="wrap">
          <header className="proto__head">
            <h1 className="h2">Send two bits with one qubit</h1>
            <p className="lead">Choose two bits for Alice to send. Then follow the protocol step by step, and watch Bob read both bits from the single qubit she sends him.</p>
          </header>

          <section className="proto__inputs" aria-label="The two bits">
            <div className="proto__side">
              <SegmentedControl label="The two bits Alice wants to send" size="lg" value={word} onChange={(v) => setBits([+v[0], +v[1]])}>
                {BITS.map((k) => <SegmentedControlItem key={k} value={k} label={k} />)}
              </SegmentedControl>
            </div>
            <div className="proto__side">
              <span className="label">Alice’s gate for {word}</span>
              <p className="state-eq">{gate === 'I' ? 'I (do nothing)' : gate}</p>
              <p className="muted small">Change the bits at any step; everything below follows.</p>
            </div>
          </section>

          <section className="labs" ref={box} aria-label="Alice’s lab and Bob’s lab">
            <canvas ref={canvas} className="labs__canvas" aria-hidden="true" />
            <div className="lab">
              <div className="lab__head"><h2 className="lab__name">Alice’s lab</h2><span className="label">drag to turn the spheres</span></div>
              {sent
                ? <p className="lab__empty muted">Alice’s qubit has gone to Bob.</p>
                : <div className="lab__spheres lab__spheres--one">{aliceQubit}</div>}
            </div>

            <Channel label={sent ? 'One qubit sent' : 'Quantum channel'} sent={sent} items={[]} />

            <div className="lab">
              <div className="lab__head"><h2 className="lab__name">Bob’s lab</h2><span className="label">far away</span></div>
              {sent
                ? <div className="lab__spheres" style={{ '--n': 2 }}>{aliceQubit}{bobQubit}</div>
                : <div className="lab__spheres lab__spheres--one">{bobQubit}</div>}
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
                  <p>Long before any message, Alice and Bob make a pair of qubits with a Hadamard and a CNOT. Alice keeps one half. Bob takes the other far away.</p>
                  <p>Neither half has an arrow, only a dot at the centre: an entangled qubit has no direction of its own. The correlations show the two halves are tied together.</p>
                  <details className="deeper"><summary>The maths</summary>
                    <p className="math">|Φ<sup>+</sup>⟩ = (|00⟩ + |11⟩)/√2</p>
                  </details>
                </>}

                {step === 1 && <>
                  <p>Alice wants to send <b className="mono">{word}</b>. Pick other bits above if you like.</p>
                  <p>Two ordinary bits normally take two of something: two qubits, two flashes of light, two letters. Alice will send Bob just one qubit.</p>
                </>}

                {step === 2 && <>
                  <p>To send <b className="mono">{word}</b>, Alice applies {GATE_WORDS[gate]} to her qubit, and only to hers.</p>
                  <p>Look at the spheres: neither has moved. Yet the correlations have changed, and the pair is now in the Bell state <b className="mono">{bell}</b>. The two bits live in how the qubits relate, not in either qubit.</p>
                  <details className="deeper"><summary>The maths</summary>
                    <p className="math">00 → I → Φ<sup>+</sup> &nbsp; 01 → X → Ψ<sup>+</sup> &nbsp; 10 → Z → Φ<sup>−</sup> &nbsp; 11 → ZX → Ψ<sup>−</sup></p>
                    <p>These four Bell states are perfectly distinguishable, which is what lets Bob read two bits.</p>
                  </details>
                </>}

                {step === 3 && <>
                  <p>Alice sends her one qubit to Bob. Now he holds both halves of the pair.</p>
                  <p>Anyone who catches the qubit on the way sees no direction at all: whatever they measure gives 0 or 1 at random, so they learn nothing about the bits.</p>
                </>}

                {step === 4 && <>
                  <p>Bob applies a CNOT, then a Hadamard, and measures both qubits. The Bell state turns back into two ordinary bits.</p>
                  <p className="big">Bob reads {word}</p>
                  <p>With certainty: the chance of reading <span className="mono">{word}</span> is {Math.round(full.probabilities()[2 * b1 + b2] * 100)}%. One qubit carried two bits, because the pair was shared in advance.</p>
                  <div className="table-scroll">
                    <table className="cases">
                      <thead><tr><th scope="col">Bits</th><th scope="col">Alice applies</th><th scope="col">Pair becomes</th><th scope="col">Bob reads</th></tr></thead>
                      <tbody>
                        {BITS.map((k) => {
                          const bb = [+k[0], +k[1]];
                          return (
                            <tr key={k} className={k === word ? 'is-hit' : undefined}>
                              <td>{k}</td><td>{aliceGate(bb)}</td><td>{bellName(denseState(bb, 2))}</td><td>{k}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <details className="deeper"><summary>The maths</summary>
                    <p className="math">H₀ · CNOT₀₁: Φ<sup>+</sup> → |00⟩, Ψ<sup>+</sup> → |01⟩, Φ<sup>−</sup> → |10⟩, Ψ<sup>−</sup> → |11⟩</p>
                  </details>
                </>}
              </article>

              <div className="step-nav">
                <Button label="Back" variant="secondary" isDisabled={step === 0} onClick={() => go(step - 1)} />
                {step < 4 && <Button label={`Next: ${STEP_TITLES[step + 1].toLowerCase()}`} variant="primary" onClick={() => go(step + 1)} />}
              </div>
            </section>

            <section className="proto__viz" aria-label="The circuit and the state">
              <div className="panel plate">
                <div className="panel__head"><h2 className="h3">Circuit</h2><span className="label">2 qubits, 1 sent</span></div>
                <div className="circuit-scroll"><ProtocolCircuit wires={WIRES} columns={columns} stage={step} label={`Superdense coding circuit: a Bell pair, Alice’s ${gate} gate, then Bob’s CNOT, Hadamard and two measurements`} /></div>
              </div>

              {step <= 3 && (
                <div className="panel">
                  <div className="panel__head"><h2 className="h3">Correlations of the pair</h2><span className="label">Bell state {bellName(full)}</span></div>
                  <Correlations values={correlations(full, 0, 1)} />
                </div>
              )}

              <div className="panel">
                <div className="panel__head"><h2 className="h3">The state</h2><span className="label">qubits: Alice, Bob</span></div>
                <p className="state-eq">{equation(full, { name: '|Ψ⟩' })}</p>
              </div>
            </section>
          </div>

          <aside className="mirror">
            <span className="label">The mirror image</span>
            <p>Superdense coding spends a shared pair and one qubit to move two ordinary bits. <a href="../teleport/">Teleportation</a> does the reverse: it spends a shared pair and two ordinary bits to move one qubit.</p>
          </aside>
        </div>
      </main>
      <SiteFooter root="../" />
    </>
  );
}
