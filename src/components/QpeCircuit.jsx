// The phase estimation circuit as SVG. Columns light up as the steps advance.
import { kickOrder, powerOf } from '../lib/qpe.js';

const ROW = 46, COL = 62, LEFT = 74;

export default function QpeCircuit({ t, stage, kicks }) {
  const wires = t + 1;
  const kickCols = kickOrder(t); // column k holds the gate on wire kickCols[k]
  const cols = 1 + t + 1 + 1; // H, t controlled gates, QFT†, measure
  const W = LEFT + cols * COL + 30, H = wires * ROW + 18;
  const y = (q) => 12 + q * ROW + ROW / 2;
  const x = (c) => LEFT + c * COL + COL / 2;
  const state = (c) => {
    // which stage each column belongs to
    const st = c === 0 ? 2 : c <= t ? 3 : c === t + 1 ? 4 : 5;
    if (stage > st || (st === 3 && stage === 3 && c - 1 < kicks)) return 'done';
    if (stage === st && st !== 3) return 'now';
    if (st === 3 && stage === 3 && c - 1 === kicks) return 'next';
    return 'later';
  };
  return (
    <svg className="qpe-circuit" viewBox={`0 0 ${W} ${H}`} role="img"
      aria-label={`Phase estimation circuit with ${t} counting qubits and one target qubit`}>
      {Array.from({ length: wires }, (_, q) => (
        <g key={q}>
          <text x={0} y={y(q) + 5} className="qc-name">{q < t ? `c${q} |0⟩` : 'ψ |1⟩'}</text>
          <line x1={LEFT - 8} y1={y(q)} x2={q < t ? x(cols - 1) : W - 10} y2={y(q)} className="qc-wire" />
          {q < t && <>
            <line x1={x(cols - 1)} y1={y(q) - 2} x2={W - 10} y2={y(q) - 2} className="qc-wire qc-wire--classical" />
            <line x1={x(cols - 1)} y1={y(q) + 2} x2={W - 10} y2={y(q) + 2} className="qc-wire qc-wire--classical" />
          </>}
        </g>
      ))}
      {/* Hadamards */}
      <g className={`qc-col is-${state(0)}`}>
        {Array.from({ length: t }, (_, q) => <Box key={q} cx={x(0)} cy={y(q)} label="H" />)}
      </g>
      {/* controlled U^(2^k) */}
      {kickCols.map((j, k) => (
        <g key={j} className={`qc-col is-${state(k + 1)}`}>
          <line x1={x(k + 1)} y1={y(j)} x2={x(k + 1)} y2={y(t)} className="qc-link" />
          <circle cx={x(k + 1)} cy={y(j)} r={5} className="qc-dot" />
          <Box cx={x(k + 1)} cy={y(t)} label={`U${sup(powerOf(t, j))}`} w={48} />
        </g>
      ))}
      {/* inverse QFT */}
      <g className={`qc-col is-${state(t + 1)}`}>
        <rect x={x(t + 1) - 24} y={y(0) - 18} width={48} height={y(t - 1) - y(0) + 36} rx={5} className="qc-box qc-box--tall" />
        <text x={x(t + 1)} y={(y(0) + y(t - 1)) / 2 + 5} textAnchor="middle" className="qc-glyph qc-glyph--small">QFT†</text>
      </g>
      {/* measurement */}
      <g className={`qc-col is-${state(t + 2)}`}>
        {Array.from({ length: t }, (_, q) => (
          <g key={q}>
            <rect x={x(t + 2) - 17} y={y(q) - 17} width={34} height={34} rx={5} className="qc-box" />
            <path d={`M${x(t + 2) - 10} ${y(q) + 7} A 11 11 0 0 1 ${x(t + 2) + 10} ${y(q) + 7}`} className="qc-link" fill="none" />
            <line x1={x(t + 2)} y1={y(q) + 7} x2={x(t + 2) + 7} y2={y(q) - 8} className="qc-link" />
          </g>
        ))}
      </g>
    </svg>
  );
}

function Box({ cx, cy, label, w = 34 }) {
  return (
    <g>
      <rect x={cx - w / 2} y={cy - 17} width={w} height={34} rx={5} className="qc-box" />
      <text x={cx} y={cy + 5} textAnchor="middle" className={`qc-glyph${label.length > 2 ? ' qc-glyph--small' : ''}`}>{label}</text>
    </g>
  );
}

const SUP = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
const sup = (n) => (n === 1 ? '' : String(n).split('').map((d) => SUP[d]).join(''));
