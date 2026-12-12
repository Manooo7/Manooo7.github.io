// The whole VQE algorithm in one picture: the problem (molecule, mapping, qubit Hamiltonian), the quantum
// computer (Hartree–Fock start, ansatz, measurement) and the classical computer (energy, optimiser), joined
// by the loop. Every box is a button that jumps to its step; the current step's boxes light up.
const BOXES = {
  molecule: { steps: [0], title: 'H₂ molecule', line: '2 electrons, 4 spin-orbitals', own: ['Your Hamiltonian', 'typed in step 8'] },
  mapping: { steps: [0], title: 'Mapping', line: 'Jordan–Wigner: 4 spin-orbitals, 4 qubits', own: ['No mapping', 'already Pauli strings'] },
  hamiltonian: { steps: [0], title: 'Qubit Hamiltonian', line: 'H = Σ cᵢ Pᵢ, 15 terms', own: ['Qubit Hamiltonian', 'H = Σ cᵢ Pᵢ'] },
  hf: { steps: [1], title: 'Hartree–Fock start', line: '|0000⟩ → X X → |1100⟩', own: ['Starting bits', 'your choice'] },
  ansatz: { steps: [2], title: 'Ansatz U(θ)', line: 'a circuit with dials', own: ['Ansatz U(θ)', 'rotation layers and CNOT links'] },
  measure: { steps: [3], title: 'Measure', line: 'each Pᵢ, many shots' },
  energy: { steps: [3, 4], title: 'Energy', line: 'E(θ) = Σ cᵢ ⟨Pᵢ⟩' },
  optimiser: { steps: [5], title: 'Optimiser', line: 'turns the dials downhill' },
};

const boxState = (b, step) => {
  if (step >= 6 || b.steps.includes(step)) return 'now';
  return Math.min(...b.steps) < step ? 'done' : 'later';
};

function Box({ id, step, own, onPick }) {
  const b = BOXES[id], st = boxState(b, step);
  const [title, line] = own && b.own ? b.own : [b.title, b.line];
  return (
    <button type="button" className={`vd-box is-${st}`} aria-current={st === 'now' ? 'step' : undefined}
      aria-label={`${title}: ${line}. Go to step ${b.steps[0] + 1}.`} onClick={() => onPick?.(b.steps[0])}>
      <b>{title}</b><span>{line}</span>
    </button>
  );
}
const Arrow = ({ dir = 'right' }) => <span className={`vd-arrow vd-arrow--${dir}`} aria-hidden="true" />;

export default function VqeDiagram({ step, own = false, onPick }) {
  const p = { step, own, onPick };
  return (
    <figure className="vd" aria-label="The VQE algorithm in one picture">
      <div className="vd-problem">
        <Box id="molecule" {...p} /><Arrow /><Box id="mapping" {...p} /><Arrow /><Box id="hamiltonian" {...p} />
      </div>
      <Arrow dir="down" />
      <div className="vd-loop">
        <section className="vd-zone vd-zone--quantum" aria-label="On the quantum computer">
          <span className="vd-zone__name">Quantum computer</span>
          <div className="vd-row"><Box id="hf" {...p} /><Arrow /><Box id="ansatz" {...p} /><Arrow /><Box id="measure" {...p} /></div>
        </section>
        <Arrow />
        <section className="vd-zone vd-zone--classical" aria-label="On the classical computer">
          <span className="vd-zone__name">Classical computer</span>
          <div className="vd-row"><Box id="energy" {...p} /><Arrow /><Box id="optimiser" {...p} /></div>
        </section>
      </div>
      <figcaption className="vd-back"><span className="vd-arrow vd-arrow--back" aria-hidden="true" /> The optimiser sends new dial settings back to the ansatz, and the loop repeats until the energy stops falling.</figcaption>
    </figure>
  );
}
