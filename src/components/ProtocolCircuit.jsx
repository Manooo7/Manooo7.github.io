// A small circuit drawn from a list of columns. Each column belongs to one step and lights up
// like the phase estimation circuit: done (applied), now (this step) or later (faded).
//
//   wires:   [{ label }]
//   columns: [{ step, gates: [{ kind, wire, control?, classical? }] }]
//   kind:    'H' | 'X' | 'Z' | 'ZX' | 'I'  a gate box on `wire`
//            'cx'                          CNOT from `control` onto `wire`
//            'measure'                     a meter; the wire carries a classical bit afterwards
//            'cX' | 'cZ'                   X or Z on `wire`, switched by the bit measured on wire `classical`
//            'RY' | 'RZ'                   a rotation box; `label` (an angle) is shown as RY(label)
//            'cz'                          CZ between `control` and `wire` (two dots)
//            'block'                       one labelled box spanning every wire in `wires` (`wire` = the top one),
//                                          with a dot on each wire it acts on
//   Any box gate may carry `label`; boxes widen to fit and columns widen with them.
const ROW = 46, COL = 62, LEFT = 74;

const boxText = (g) => (g.kind === 'RY' || g.kind === 'RZ') && g.label ? `${g.kind}(${g.label})` : g.label ?? g.kind;
const boxWidth = (text) => Math.max(34, 8 * text.length + 14);
const isBox = (g) => !['cx', 'cz', 'measure', 'cX', 'cZ'].includes(g.kind);

export default function ProtocolCircuit({ wires, columns, stage, label }) {
  // each column is as wide as its widest box plus a gap (at least COL)
  const widths = columns.map((col) => Math.max(COL, ...col.gates.filter(isBox).map((g) => boxWidth(boxText(g)) + 24)));
  const starts = widths.reduce((acc, w, i) => [...acc, acc[i] + w], [LEFT]);
  const W = starts[columns.length] + 30, H = wires.length * ROW + 18;
  const y = (q) => 12 + q * ROW + ROW / 2;
  const x = (c) => starts[c] + widths[c] / 2;
  const state = (col) => (col.step < stage ? 'done' : col.step === stage ? 'now' : 'later');
  // the column where each wire is measured (it carries a classical bit from there on)
  const measuredAt = wires.map((_, q) => columns.findIndex((col) => col.gates.some((g) => g.kind === 'measure' && g.wire === q)));

  return (
    <svg className="proto-circuit" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      {wires.map((w, q) => {
        const m = measuredAt[q];
        const end = m >= 0 ? x(m) : W - 10;
        return (
          <g key={q}>
            <text x={0} y={y(q) + 5} className="qc-name">{w.label}</text>
            <line x1={LEFT - 8} y1={y(q)} x2={end} y2={y(q)} className="qc-wire" />
            {m >= 0 && <>
              <line x1={end} y1={y(q) - 2} x2={W - 10} y2={y(q) - 2} className="qc-wire qc-wire--classical" />
              <line x1={end} y1={y(q) + 2} x2={W - 10} y2={y(q) + 2} className="qc-wire qc-wire--classical" />
            </>}
          </g>
        );
      })}
      {columns.map((col, c) => (
        <g key={c} className={`qc-col is-${state(col)}`}>
          {col.gates.map((g, i) => <Gate key={i} g={g} cx={x(c)} y={y} />)}
        </g>
      ))}
    </svg>
  );
}

function Gate({ g, cx, y }) {
  const cy = y(g.wire);
  if (g.kind === 'block') {
    const top = y(Math.min(...g.wires)), bottom = y(Math.max(...g.wires));
    const w = boxWidth(g.label);
    return (
      <g>
        <rect x={cx - w / 2} y={top - 17} width={w} height={bottom - top + 34} className="qc-box" />
        {g.wires.map((q) => <circle key={q} cx={cx - w / 2} cy={y(q)} r={4} className="qc-dot" />)}
        <text x={cx} y={(top + bottom) / 2 + 5} textAnchor="middle" className="qc-glyph qc-glyph--small">{g.label}</text>
      </g>
    );
  }
  if (g.kind === 'cx') {
    return (
      <g>
        <line x1={cx} y1={y(g.control)} x2={cx} y2={cy + (cy > y(g.control) ? 11 : -11)} className="qc-link" />
        <circle cx={cx} cy={y(g.control)} r={5} className="qc-dot" />
        <circle cx={cx} cy={cy} r={11} className="qc-target" />
        <line x1={cx - 11} y1={cy} x2={cx + 11} y2={cy} className="qc-link" />
        <line x1={cx} y1={cy - 11} x2={cx} y2={cy + 11} className="qc-link" />
      </g>
    );
  }
  if (g.kind === 'cz') {
    return (
      <g>
        <line x1={cx} y1={y(g.control)} x2={cx} y2={cy} className="qc-link" />
        <circle cx={cx} cy={y(g.control)} r={5} className="qc-dot" />
        <circle cx={cx} cy={cy} r={5} className="qc-dot" />
      </g>
    );
  }
  if (g.kind === 'measure') {
    return (
      <g>
        <rect x={cx - 17} y={cy - 17} width={34} height={34} className="qc-box" />
        <path d={`M${cx - 10} ${cy + 7} A 11 11 0 0 1 ${cx + 10} ${cy + 7}`} className="qc-link" fill="none" />
        <line x1={cx} y1={cy + 7} x2={cx + 7} y2={cy - 8} className="qc-link" />
      </g>
    );
  }
  if (g.kind === 'cX' || g.kind === 'cZ') {
    const from = y(g.classical);
    const toward = cy > from ? -17 : 17;
    return (
      <g>
        <line x1={cx - 2} y1={from} x2={cx - 2} y2={cy + toward} className="qc-link qc-link--classical" />
        <line x1={cx + 2} y1={from} x2={cx + 2} y2={cy + toward} className="qc-link qc-link--classical" />
        <circle cx={cx} cy={from} r={4} className="qc-dot" />
        <Box cx={cx} cy={cy} label={g.kind.slice(1)} />
      </g>
    );
  }
  return <Box cx={cx} cy={cy} label={boxText(g)} />;
}

function Box({ cx, cy, label }) {
  const w = boxWidth(label);
  return (
    <g>
      <rect x={cx - w / 2} y={cy - 17} width={w} height={34} className="qc-box" />
      <text x={cx} y={cy + 5} textAnchor="middle" className={`qc-glyph${label.length > 1 ? ' qc-glyph--small' : ''}`}>{label}</text>
    </g>
  );
}
