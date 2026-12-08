// The CV part of the homepage, below the 3D world: research, education, interests, skills, contact.
// Source: Manohar's current CV (PhD researcher, 2026 onwards). Phone number and references are left off on
// purpose: the site is public, and references are available on request.

const PROJECTS = [
  {
    title: 'SHARC-based variational quantum algorithms',
    points: [
      'Investigating SHARC-based approaches for classifying Pauli operators in quantum Hamiltonians.',
      'Exploring efficient Hamiltonian simulation with variational quantum algorithms.',
      'Studying adaptive variational approaches that improve circuit expressibility and simulation performance.',
      'Implementing the simulation algorithms in Qiskit.',
    ],
  },
  {
    title: 'Projected Variational Quantum Dynamics (PVQD)',
    points: [
      'Studying PVQD for simulating time-dependent quantum systems.',
      'Implementing variational quantum circuits that approximate quantum time evolution.',
      'Investigating spin-chain dynamics under an XYZ Floquet Hamiltonian.',
      'Exploring how ansatz design and circuit optimisation shape variational quantum dynamics.',
    ],
  },
  {
    title: 'Hybrid Variational Monte Carlo (VMC)',
    points: [
      'Exploring hybrid quantum-classical approaches to Variational Monte Carlo.',
      'Studying trial wavefunctions, Jastrow correlation factors and Metropolis sampling.',
      'Investigating quantum-circuit approaches to variational energy estimation.',
      'Applying them to few-particle quantum systems.',
    ],
  },
];

const INTERESTS = ['Quantum information theory', 'Quantum computing and quantum algorithms', 'Variational quantum algorithms',
  'Quantum Hamiltonian simulation', 'Quantum dynamics and many-body physics', 'Quantum error correction', 'Quantum chemistry simulation'];

const COURSES = ['Quantum Mechanics', 'Quantum Information Theory', 'Statistical Mechanics', 'Mathematical Physics',
  'Group Theory', 'Electromagnetic Theory', 'Solid State Physics', 'Numerical Methods'];

export const LINKS = {
  email: 'mailto:ghoshmano007@gmail.com',
  emailText: 'ghoshmano007@gmail.com',
  linkedin: 'https://www.linkedin.com/in/manohar-ghosh-259009289/',
  github: 'https://github.com/Manooo7',
};

export default function Research() {
  return (
    <section className="cv" id="research" aria-labelledby="research-h">
      <div className="wrap">
        <header className="cv__head">
          <h2 id="research-h" className="h2">Research</h2>
          <p className="lead">Efficient quantum-classical algorithms for quantum many-body systems and quantum chemistry, built and tested with Python and Qiskit.</p>
        </header>

        <ol className="cv__projects">
          {PROJECTS.map((p) => (
            <li className="project" key={p.title}>
              <div className="project__body">
                <h3 className="h3">{p.title}</h3>
                <ul>{p.points.map((t) => <li key={t}>{t}</li>)}</ul>
              </div>
            </li>
          ))}
        </ol>

        <div className="cv__grid">
          <div className="cv__block">
            <h3 className="h3">Education</h3>
            <dl className="facts">
              <div><dt>2026 to now</dt><dd><b>Ph.D. in Physics</b>, Department of Physics, IIT Kharagpur. Supervised by Prof. Sonjoy Majumder and Prof. Sabyasachi Mishra</dd></div>
              <div><dt>2026</dt><dd><b>M.Sc. in Physics</b>, IIT Kharagpur</dd></div>
            </dl>
          </div>
          <div className="cv__block">
            <h3 className="h3">Research interests</h3>
            <ul className="tags">{INTERESTS.map((t) => <li key={t}>{t}</li>)}</ul>
          </div>
          <div className="cv__block">
            <h3 className="h3">Skills</h3>
            <dl className="facts">
              <div><dt>Programming</dt><dd>Python, MATLAB</dd></div>
              <div><dt>Quantum</dt><dd>Qiskit, Qiskit Nature</dd></div>
              <div><dt>Scientific</dt><dd>NumPy, SciPy, Matplotlib</dd></div>
              <div><dt>Methods</dt><dd>Quantum circuit construction and simulation, variational algorithms, Hamiltonian simulation, numerical methods, data analysis</dd></div>
              <div><dt>Other</dt><dd>LaTeX, Microsoft Word, Excel and PowerPoint</dd></div>
              <div><dt>Languages</dt><dd>English, Bengali, Hindi</dd></div>
            </dl>
          </div>
          <div className="cv__block">
            <h3 className="h3">Coursework</h3>
            <ul className="tags">{COURSES.map((c) => <li key={c}>{c}</li>)}</ul>
          </div>
        </div>

        <div className="cv__contact">
          <h3 className="h3">Get in touch</h3>
          <div className="ctas">
            <a className="action action--primary" href={LINKS.email}>Email {LINKS.emailText}</a>
            <a className="action action--plain" href={LINKS.linkedin} target="_blank" rel="noopener noreferrer">LinkedIn</a>
            <a className="action action--plain" href={LINKS.github} target="_blank" rel="noopener noreferrer">GitHub</a>
          </div>
        </div>
      </div>
    </section>
  );
}
