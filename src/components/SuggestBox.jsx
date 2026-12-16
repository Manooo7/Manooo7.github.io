import { useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { TextArea } from '@astryxdesign/core/TextArea';
import { TextInput } from '@astryxdesign/core/TextInput';
import { LIMITS, pageId, buildSuggestion, canSendAgain, ERROR_TEXT } from '../lib/suggestions.js';

const LAST_KEY = 'qcsaber-suggest-last';
const lastSent = () => { const v = Number(localStorage.getItem(LAST_KEY)); return Number.isFinite(v) && v > 0 ? v : null; };

// "Suggest a change": a closed line above the footer that opens into a short form. Suggestions go to a
// private Firebase collection that only Manohar and the site's reviewer can read (see firestore.rules).
export function SuggestBox() {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState('idle'); // idle | sending | sent | error
  const [message, setMessage] = useState('');
  const [f, setF] = useState({ part: '', text: '', name: '', email: '', trap: '' });
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));

  async function send(e) {
    e.preventDefault();
    if (state === 'sending') return;
    const built = buildSuggestion({ ...f, page: pageId(location.pathname) });
    if (!built.ok) {
      // a bot that filled the trap gets the same "thanks" as a person, and nothing is sent
      if (built.error === 'spam') { setState('sent'); return; }
      setMessage(ERROR_TEXT[built.error]); setState('error'); return;
    }
    if (!canSendAgain(lastSent(), Date.now())) {
      setMessage('Thanks, you just sent one. Please wait a minute before sending another.'); setState('error'); return;
    }
    setState('sending'); setMessage('');
    try {
      const { sendSuggestion } = await import('../lib/firebase.js');
      await sendSuggestion(built.data);
      localStorage.setItem(LAST_KEY, String(Date.now()));
      setF({ part: '', text: '', name: '', email: '', trap: '' });
      setState('sent');
    } catch {
      setMessage('It didn’t send. Check your connection and try again.'); setState('error');
    }
  }

  return (
    <section className="suggest" aria-labelledby="suggest-h">
      <div className="wrap">
        {!open && state !== 'sent' && (
          <div className="suggest__closed">
            <p id="suggest-h" className="suggest__ask">See something to fix or explain better?</p>
            <Button label="Suggest a change" variant="secondary" onClick={() => setOpen(true)} />
          </div>
        )}
        {state === 'sent' && (
          <div className="suggest__closed" role="status">
            <p id="suggest-h" className="suggest__ask">Thanks. Only Manohar and the site’s reviewer will read this.</p>
            <Button label="Suggest another" variant="ghost" onClick={() => { setState('idle'); setOpen(true); }} />
          </div>
        )}
        {open && state !== 'sent' && (
          <form className="suggest__form" onSubmit={send} noValidate>
            <h2 id="suggest-h" className="h3">Suggest a change</h2>
            <p className="suggest__note">About this page. Only Manohar and the site’s reviewer will read it.</p>
            <div className="suggest__grid">
              <TextInput label="Which part?" isOptional value={f.part} onChange={set('part')} placeholder="For example: step 3, the circuit" />
              <TextArea label="What should change?" value={f.text} onChange={set('text')} rows={4} maxLength={LIMITS.text} isRequired />
              <TextInput label="Your name" isOptional value={f.name} onChange={set('name')} autoComplete="name" />
              <TextInput label="Your email" type="email" isOptional description="Only if you want a reply." value={f.email} onChange={set('email')} autoComplete="email" />
            </div>
            {/* a trap for bots: hidden from people and from screen readers */}
            <div className="suggest__trap" aria-hidden="true">
              <label>Website <input tabIndex={-1} autoComplete="off" value={f.trap} onChange={(e) => set('trap')(e.target.value)} /></label>
            </div>
            {state === 'error' && <p className="suggest__error" role="alert">{message}</p>}
            <div className="suggest__actions">
              <Button label={state === 'sending' ? 'Sending' : 'Send'} variant="primary" type="submit" isDisabled={state === 'sending'} />
              <Button label="Cancel" variant="ghost" onClick={() => { setOpen(false); setState('idle'); setMessage(''); }} />
            </div>
          </form>
        )}
      </div>
    </section>
  );
}
