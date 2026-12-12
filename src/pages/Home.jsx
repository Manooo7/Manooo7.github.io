import { useEffect, useRef, useState } from 'react';
import { SiteHeader, SiteFooter } from '../components/Shell.jsx';
import { createWorld, CHAPTERS } from '../three/world.js';
import { createScrollConductor } from '../lib/scrollConductor.js';
import Research from '../components/Research.jsx';

const Arrow = () => <span className="arrow" aria-hidden="true">→</span>;

// The seven tools, each described with the line its own page already uses.
const TOOLS = [
  { href: 'bloch/', name: 'Bloch sphere', line: 'Drag a qubit on a 3D Bloch sphere, apply gates, and read its state, probabilities and angles.' },
  { href: 'composer/', name: 'Circuit composer', line: 'Build a circuit on up to six qubits and see its state vector, probabilities and each qubit on a Bloch sphere.' },
  { href: 'teleport/', name: 'Teleportation', line: "Send a qubit's state with one shared entangled pair and two ordinary bits, step by step." },
  { href: 'dense-coding/', name: 'Superdense coding', line: 'Send two ordinary bits by sending one qubit of a shared entangled pair.' },
  { href: 'qpe/', name: 'Phase estimation', line: 'Choose a hidden phase and the number of qubits, then watch the circuit read it out as binary digits.' },
  { href: 'trotter/', name: 'Trotterization', line: 'First- and second-order formulas, R_XX, R_YY and R_ZZ, the Ising chain, and your own Hamiltonian.' },
  { href: 'vqe/', name: 'VQE', line: 'Find the hydrogen molecule’s energy by turning a trial circuit’s dials, then run the same loop on your own Hamiltonian.' },
];

export default function Home() {
  const canvasRef = useRef(null);
  const [chapter, setChapter] = useState(0);
  const [noGL, setNoGL] = useState(false);
  const [inWorld, setInWorld] = useState(true);

  useEffect(() => {
    // ?still snaps every chapter into place (what reduced-motion visitors see; also handy for checking compositions)
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches || new URLSearchParams(location.search).has('still');
    let world;
    try { world = createWorld(canvasRef.current, { reducedMotion: reduced }); }
    catch { setNoGL(true); return; }
    const conductor = createScrollConductor({
      sections: document.querySelectorAll('[data-cam]'),
      damping: 4.6,
      reducedMotion: reduced,
      lastAtEnd: false,
      onUpdate: (s) => { world.setProgress(s.smooth); setChapter(Math.round(s.exact)); },
    });
    conductor.start();
    // stop rendering once the chapters have scrolled away (the tools, research and footer cover the world)
    const io = new IntersectionObserver(([e]) => { world.setRunning(e.isIntersecting); setInWorld(e.isIntersecting); }, { threshold: 0 });
    io.observe(document.querySelector('.chapters'));
    return () => { conductor.stop(); io.disconnect(); world.dispose(); };
  }, []);

  return (
    <>
      <SiteHeader page="home" root="./" />
      <canvas ref={canvasRef} className={`world${noGL ? ' is-off' : ''}`} aria-hidden="true" />
      <main id="main">
        <div className="chapters">
          {/* Corridor hero: one centred column over the sphere, which the camera sets below it */}
          <section className="chapter chapter--hero" data-cam="hero" aria-labelledby="c0">
            <div className="wrap hero">
              <h1 id="c0" className="display">Quantum computing you can pick up and turn.</h1>
              <p className="lead">I research quantum algorithms. Here, quantum states become objects you move.</p>
              <div className="ctas">
                <a className="action action--primary" href="bloch/">Open the Bloch sphere <Arrow /></a>
                <a className="action action--plain" href="composer/">Open the composer <Arrow /></a>
              </div>
              <p className="scroll-cue">Scroll to walk through one qubit.</p>
            </div>
          </section>

          {/* Pinned: the world stays put while these panels pass; each changes what the sphere shows */}
          <section className="chapter" data-cam="arrow" aria-labelledby="c1">
            <div className="wrap chapter__wrap">
              <div className={`panel-c${chapter === 1 ? ' is-on' : ''}`}>
                <h2 id="c1" className="h2">One qubit is one arrow.</h2>
                <p className="lead">Straight up is <span className="ket">|0⟩</span>, straight down is <span className="ket">|1⟩</span>. Anywhere between is a superposition: measuring it gives 0 or 1, with chances set only by the tilt.</p>
              </div>
            </div>
          </section>

          <section className="chapter" data-cam="phase" aria-labelledby="c2">
            <div className="wrap chapter__wrap">
              <div className={`panel-c${chapter === 2 ? ' is-on' : ''}`}>
                <h2 id="c2" className="h2">Spin it, and the odds stay put.</h2>
                <p className="lead">Turning the arrow around the vertical axis changes its phase. A measurement cannot see the phase, but when qubits combine, phases add up or cancel. That is where quantum algorithms get their edge.</p>
              </div>
            </div>
          </section>

          <section className="chapter" data-cam="gates" aria-labelledby="c3">
            <div className="wrap chapter__wrap">
              <div className={`panel-c${chapter === 3 ? ' is-on' : ''}`}>
                <h2 id="c3" className="h2">Every gate is a turn.</h2>
                <p className="lead">On one qubit, a gate rotates the arrow. H swings it half a turn about a diagonal; X flips it about the x axis. Watch both happen as you scroll, then try any gate yourself.</p>
                <div className="ctas"><a className="action action--plain" href="bloch/">Turn a qubit yourself <Arrow /></a></div>
              </div>
            </div>
          </section>

          <section className="chapter" data-cam="circuit" aria-labelledby="c4">
            <div className="wrap chapter__wrap">
              <div className={`panel-c${chapter === 4 ? ' is-on' : ''}`}>
                <h2 id="c4" className="h2">Wire up to six qubits.</h2>
                <p className="lead">A circuit is gates laid along wires, one wire per qubit. In the composer you choose the number of qubits, place gates, and read the state vector, every probability, and each qubit on its own sphere.</p>
                <div className="ctas">
                  <a className="action action--primary" href="composer/">Open the composer <Arrow /></a>
                  <a className="action action--plain" href="qpe/">Walk through phase estimation <Arrow /></a>
                  <a className="action action--plain" href="trotter/">Learn Trotterization <Arrow /></a>
                </div>
              </div>
            </div>
          </section>

          {/* About: the page's one cast plate */}
          <section className="chapter chapter--about" id="about" data-cam="about" aria-labelledby="c5">
            <div className="wrap chapter__wrap">
              <div className="plate about">
                <figure className="about__photo">
                  <img src="manohar.jpg" width="480" height="600" alt="Manohar Ghosh, arms crossed, in front of a lit fountain at night" />
                </figure>
                <div className="about__text">
                  <h2 id="c5" className="h2">Manohar Ghosh</h2>
                  <p className="lead">PhD researcher in Physics at IIT Kharagpur. I develop and implement quantum algorithms for simulating quantum systems: variational algorithms, Hamiltonian simulation and quantum dynamics, applied to many-body physics and quantum chemistry.</p>
                  <dl className="facts">
                    <div><dt>Now</dt><dd>PhD in Physics, IIT Kharagpur, since 2026</dd></div>
                    <div><dt>Supervisors</dt><dd>Prof. Sonjoy Majumder and Prof. Sabyasachi Mishra</dd></div>
                    <div><dt>Before</dt><dd>M.Sc in Physics, IIT Kharagpur, completed 2026</dd></div>
                    <div><dt>Away from work</dt><dd>Reading, solving Rubik’s cubes, and football</dd></div>
                  </dl>
                  <div className="ctas">
                    <a className="action action--primary" href="#research">See my research <Arrow /></a>
                    <a className="action action--plain" href="mailto:ghoshmano007@gmail.com">Email me</a>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Index: the seven tools, each a row with its own line */}
        <section className="tools" aria-labelledby="tools-h">
          <div className="wrap">
            <h2 id="tools-h" className="h2">Seven tools to try</h2>
            <ol className="tools__list">
              {TOOLS.map((t) => (
                <li key={t.href}>
                  <a className="tools__row" href={t.href}>
                    <span className="tools__name">{t.name}</span>
                    <span className="tools__line">{t.line}</span>
                    <span className="tools__go" aria-hidden="true">Open</span>
                  </a>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <Research />
      </main>
      <nav className={`chapter-nav${inWorld ? '' : ' is-hidden'}`} aria-label="Chapters">
        {CHAPTERS.map((c, i) => (
          <a key={c.id} href={i === 5 ? '#about' : undefined} className={i === chapter ? 'is-on' : ''} aria-label={`Chapter ${i + 1}`}
             aria-current={i === chapter ? 'step' : undefined}
             onClick={(e) => { e.preventDefault(); document.querySelectorAll('[data-cam]')[i]?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' }); }}>{i + 1}</a>
        ))}
      </nav>
      <SiteFooter root="./" />
    </>
  );
}
