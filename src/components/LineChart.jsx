// A small SVG line chart: several series, optional log axes, a legend. Colours come from the site's tokens.
const W = 560, H = 260, PAD = { l: 52, r: 16, t: 14, b: 40 };

function ticks(lo, hi, log) {
  if (log) {
    const out = [];
    for (let e = Math.floor(Math.log10(lo)); e <= Math.ceil(Math.log10(hi)); e++) out.push(10 ** e);
    return out.filter((v) => v >= lo * 0.999 && v <= hi * 1.001);
  }
  const span = hi - lo || 1;
  const step = 10 ** Math.floor(Math.log10(span / 4));
  const nice = [1, 2, 2.5, 5, 10].map((m) => m * step).find((s) => span / s <= 6) || step * 10;
  const out = [];
  for (let v = Math.ceil(lo / nice) * nice; v <= hi + 1e-9; v += nice) out.push(+v.toFixed(10));
  return out;
}
const fmt = (v, log) => (log ? (v >= 1 ? String(v) : `10${sup(Math.round(Math.log10(v)))}`) : Math.abs(v) < 1e-9 ? '0' : String(+v.toFixed(3)));
const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
const sup = (n) => String(n).split('').map((c) => SUP[c]).join('');

export default function LineChart({ series, xLabel, yLabel, yDomain, logX = false, logY = false, label }) {
  const pts = series.flatMap((s) => s.points).filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]) && (!logX || p[0] > 0) && (!logY || p[1] > 0));
  if (!pts.length) return null;
  let [x0, x1] = [Math.min(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[0]))];
  let [y0, y1] = yDomain || [Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[1]))];
  if (logY) { y0 = 10 ** Math.floor(Math.log10(y0)); y1 = 10 ** Math.ceil(Math.log10(y1)); }
  if (!logY && y1 - y0 < 1e-9) { y0 -= 1; y1 += 1; }
  const tx = (x) => PAD.l + ((logX ? Math.log10(x) - Math.log10(x0) : x - x0) / ((logX ? Math.log10(x1) - Math.log10(x0) : x1 - x0) || 1)) * (W - PAD.l - PAD.r);
  const ty = (y) => H - PAD.b - ((logY ? Math.log10(y) - Math.log10(y0) : y - y0) / ((logY ? Math.log10(y1) - Math.log10(y0) : y1 - y0) || 1)) * (H - PAD.t - PAD.b);
  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
        {ticks(y0, y1, logY).map((v) => (
          <g key={`y${v}`}>
            <line x1={PAD.l} x2={W - PAD.r} y1={ty(v)} y2={ty(v)} className="chart__grid" />
            <text x={PAD.l - 8} y={ty(v) + 4} textAnchor="end" className="chart__tick">{fmt(v, logY)}</text>
          </g>
        ))}
        {ticks(x0, x1, logX).map((v) => (
          <text key={`x${v}`} x={tx(v)} y={H - PAD.b + 18} textAnchor="middle" className="chart__tick">{fmt(v, logX)}</text>
        ))}
        <line x1={PAD.l} x2={W - PAD.r} y1={H - PAD.b} y2={H - PAD.b} className="chart__axis" />
        <text x={(PAD.l + W - PAD.r) / 2} y={H - 6} textAnchor="middle" className="chart__label">{xLabel}</text>
        <text x={14} y={(PAD.t + H - PAD.b) / 2} textAnchor="middle" className="chart__label" transform={`rotate(-90 14 ${(PAD.t + H - PAD.b) / 2})`}>{yLabel}</text>
        {series.map((s) => {
          const p = s.points.filter((q) => (!logX || q[0] > 0) && (!logY || q[1] > 0));
          return (
            <g key={s.name} className={`chart__series chart__series--${s.tone || 'ink'}`}>
              {!s.dotsOnly && <path d={p.map((q, i) => `${i ? 'L' : 'M'}${tx(q[0]).toFixed(1)} ${ty(q[1]).toFixed(1)}`).join(' ')} className={`chart__line${s.dashed ? ' is-dashed' : ''}`} />}
              {s.dots && p.map((q, i) => <circle key={i} cx={tx(q[0])} cy={ty(q[1])} r={3.2} className="chart__dot" />)}
            </g>
          );
        })}
      </svg>
      <figcaption className="chart__legend">
        {series.map((s) => <span key={s.name} className={`chart__key chart__series--${s.tone || 'ink'}${s.dashed ? ' is-dashed' : ''}`}><i aria-hidden="true" />{s.name}</span>)}
      </figcaption>
    </figure>
  );
}
