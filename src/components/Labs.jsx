// Pieces shared by the teleportation and superdense coding pages.
import { arrowCaption, correlationGloss } from '../lib/protocols.js';

const signed = (v) => (Math.abs(v) < 0.005 ? '0.00' : `${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(2)}`);

// ⟨XX⟩, ⟨YY⟩, ⟨ZZ⟩ of a pair, with what each means in plain words.
export function Correlations({ values }) {
  return (
    <dl className="corr">
      {['ZZ', 'XX', 'YY'].map((k) => (
        <div key={k}>
          <dt className="mono">{k}</dt>
          <dd><span className="mono corr__v">{signed(values[k])}</span> <span className="corr__gloss">{correlationGloss(values[k])}</span></dd>
        </div>
      ))}
    </dl>
  );
}

// The caption under a Bloch sphere: its name and how much direction it has (or `note`, when the
// arrow's length means something else, such as Bob not yet knowing his state).
export function SphereCaption({ name, vector, note }) {
  const L = Math.hypot(...vector);
  return (
    <figcaption>
      <b className="mono">{name}</b>
      <span className="sphere__note">{note ?? arrowCaption(L)}</span>
    </figcaption>
  );
}

// The line between the labs. Tokens wait at Alice's end and move to Bob's when `sent`.
export function Channel({ items, sent, label, onLanded }) {
  return (
    <div className={`channel${sent ? ' is-sent' : ''}`} onTransitionEnd={(e) => { if (sent && e.propertyName === 'transform') onLanded?.(); }}>
      <span className="channel__label label">{label}</span>
      <div className="channel__track" aria-hidden="true">
        {items.map((it, i) => <span key={it.key} className="token mono" style={{ '--i': i }}>{it.label}</span>)}
      </div>
      <span className="visually-hidden">{items.length ? `${items.map((i) => i.label).join(', ')} ${sent ? 'have reached Bob' : 'are with Alice'}` : ''}</span>
    </div>
  );
}
