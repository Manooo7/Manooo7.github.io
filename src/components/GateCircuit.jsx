// A general circuit drawing for the Trotter page. Gates are laid out as early as their wires allow.
//   { g: 'H'|'RX'|'RZ', q, angle }          single-qubit box
//   { g: 'CX', c, t }                        CNOT
//   { g: 'BOX', qs: [..], label, sel? }      a block over several wires (an R_ZZ, a Pauli exponential)
const ROW = 44, COL = 58, LEFT = 46;

const fmtA = (a) => {
  const r = a / Math.PI;
  for (const [v, s] of [[0.5, 'π/2'], [-0.5, '−π/2'], [1, 'π'], [0.25, 'π/4'], [-0.25, '−π/4']]) if (Math.abs(r - v) < 1e-9) return s;
  return (a < 0 ? '−' : '') + Math.abs(a).toFixed(2);
};

function wiresOf(x) {
  if (x.g === 'CX') { const lo = Math.min(x.c, x.t), hi = Math.max(x.c, x.t); return Array.from({ length: hi - lo + 1 }, (_, i) => lo + i); }
  if (x.g === 'BOX') { const lo = Math.min(...x.qs), hi = Math.max(...x.qs); return Array.from({ length: hi - lo + 1 }, (_, i) => lo + i); }
  return [x.q];
}

export default function GateCircuit({ n, gates, label, onSelect, selected }) {
  const free = new Array(n).fill(0);
  const placed = gates.map((x, i) => {
    const ws = wiresOf(x);
    const col = Math.max(...ws.map((w) => free[w]));
    ws.forEach((w) => { free[w] = col + 1; });
    return { ...x, col, i, ws };
  });
  const cols = Math.max(1, ...free);
  const W = LEFT + cols * COL + 20, H = n * ROW + 12;
  const y = (q) => 6 + q * ROW + ROW / 2, x = (c) => LEFT + c * COL + COL / 2;
  return (
    <svg className="gc" viewBox={`0 0 ${W} ${H}`} width={Math.round(W * 1.1)} height={Math.round(H * 1.1)} role="img" aria-label={label}>
      {Array.from({ length: n }, (_, q) => (
        <g key={q}>
          <text x={0} y={y(q) + 5} className="gc__name">q{q}</text>
          <line x1={LEFT - 10} x2={W - 8} y1={y(q)} y2={y(q)} className="gc__wire" />
        </g>
      ))}
      {placed.map((p) => {
        const cx = x(p.col);
        if (p.g === 'CX') return (
          <g key={p.i}>
            <line x1={cx} x2={cx} y1={y(p.c)} y2={y(p.t)} className="gc__link" />
            <circle cx={cx} cy={y(p.c)} r={4.5} className="gc__dot" />
            <circle cx={cx} cy={y(p.t)} r={11} className="gc__target" />
            <line x1={cx - 11} x2={cx + 11} y1={y(p.t)} y2={y(p.t)} className="gc__link" />
            <line x1={cx} x2={cx} y1={y(p.t) - 11} y2={y(p.t) + 11} className="gc__link" />
          </g>
        );
        if (p.g === 'BOX') {
          const lo = Math.min(...p.qs), hi = Math.max(...p.qs);
          const clickable = !!onSelect;
          return (
            <g key={p.i} className={`gc__block${p.sel || selected === p.key ? ' is-sel' : ''}${clickable ? ' is-click' : ''}`}
               onClick={clickable ? () => onSelect(p.key) : undefined}>
              <rect x={cx - 24} y={y(lo) - 16} width={48} height={y(hi) - y(lo) + 32} rx={4} className="gc__box gc__box--block" />
              {p.qs.map((q) => <circle key={q} cx={cx - 24} cy={y(q)} r={2.5} className="gc__dot" />)}
              <text x={cx} y={(y(lo) + y(hi)) / 2 + 4} textAnchor="middle" className="gc__glyph gc__glyph--sm">{p.label}</text>
            </g>
          );
        }
        const lab = p.g === 'H' ? 'H' : `${p.g === 'RX' ? 'Rx' : 'Rz'}`;
        return (
          <g key={p.i}>
            <rect x={cx - 22} y={y(p.q) - 16} width={44} height={32} rx={4} className={`gc__box${p.g === 'RZ' ? ' gc__box--rz' : ''}`} />
            <text x={cx} y={y(p.q) + (p.angle === undefined ? 5 : -1)} textAnchor="middle" className="gc__glyph">{lab}</text>
            {p.angle !== undefined && <text x={cx} y={y(p.q) + 11} textAnchor="middle" className="gc__glyph gc__glyph--xs">{fmtA(p.angle)}</text>}
          </g>
        );
      })}
    </svg>
  );
}
