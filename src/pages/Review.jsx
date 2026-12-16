import { useEffect, useMemo, useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { TextInput } from '@astryxdesign/core/TextInput';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { SiteHeader, SiteFooter } from '../components/Shell.jsx';
import {
  sendSignInLink, finishSignIn, onUser, signOutReviewer, listSuggestions, setStatus, removeSuggestion, REVIEW_LIMIT,
} from '../lib/firebase.js';
import { pageName } from '../lib/suggestions.js';

// The private page where Manohar and the reviewer read the "Suggest a change" messages.
// Not linked anywhere and not indexed. Access is decided by firestore.rules, not by this page:
// anyone can sign in, but only emails on the reviewer list can read anything.

const when = (d) => (d ? d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : 'just now');

export default function Review() {
  const [user, setUser] = useState(undefined); // undefined while loading, null when signed out
  const [phase, setPhase] = useState('checking'); // checking | need-email | ready
  const [email, setEmail] = useState('');
  const [note, setNote] = useState('');
  const [items, setItems] = useState(null);
  const [denied, setDenied] = useState(false);
  const [page, setPage] = useState('all');
  const [show, setShow] = useState('new');
  const [busyId, setBusyId] = useState(null);

  // finish a sign-in started from the email link, then follow who is signed in
  useEffect(() => {
    let stop = () => {};
    (async () => {
      try {
        const r = await finishSignIn(location.href);
        if (r === 'need-email') { setPhase('need-email'); return; }
        if (r === 'done') history.replaceState(null, '', location.pathname);
      } catch {
        setNote('That sign-in link didn’t work (it may have expired or been used). Ask for a new one below.');
        history.replaceState(null, '', location.pathname);
      }
      setPhase('ready');
      stop = await onUser((u) => setUser(u));
    })();
    return () => stop();
  }, []);

  async function load() {
    setDenied(false);
    try { setItems(await listSuggestions()); } catch (e) {
      if (e?.code === 'permission-denied') { setDenied(true); setItems([]); } else setNote('Couldn’t load the suggestions. Check your connection and try Refresh.');
    }
  }
  useEffect(() => { if (user) load(); else setItems(null); }, [user]);

  async function askLink(e) {
    e.preventDefault();
    const em = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) { setNote('Please type your email address.'); return; }
    try {
      await sendSignInLink(em, location.origin + location.pathname);
      setNote(`A sign-in link is on its way to ${em}. Open it on this device to come straight back here.`);
    } catch { setNote('Couldn’t send the link. Check the address and try again.'); }
  }
  async function confirmEmail(e) {
    e.preventDefault();
    try {
      await finishSignIn(location.href, email.trim());
      history.replaceState(null, '', location.pathname);
      setPhase('ready');
      await onUser((u) => setUser(u));
    } catch { setNote('That didn’t match the email the link was sent to.'); }
  }

  async function mark(it, status) {
    setBusyId(it.id);
    try { await setStatus(it.id, status); setItems((xs) => xs.map((x) => (x.id === it.id ? { ...x, status } : x))); } catch { setNote('Couldn’t change it. Try Refresh.'); }
    setBusyId(null);
  }
  async function remove(it) {
    if (!confirm('Delete this suggestion for good? This can’t be undone.')) return;
    setBusyId(it.id);
    try { await removeSuggestion(it.id); setItems((xs) => xs.filter((x) => x.id !== it.id)); } catch { setNote('Couldn’t delete it. Try Refresh.'); }
    setBusyId(null);
  }

  const pages = useMemo(() => {
    const counts = new Map();
    for (const it of items || []) counts.set(it.page, (counts.get(it.page) || 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [items]);
  const shown = (items || []).filter((it) => (page === 'all' || it.page === page) && (show === 'all' || it.status === show));
  const newCount = (items || []).filter((it) => it.status === 'new').length;

  return (
    <>
      <SiteHeader page="review" root="../" />
      <main id="main" className="review">
        <div className="wrap">
          <header className="review__head">
            <h1 className="h2">Suggestions</h1>
            <p className="lead">What visitors sent with “Suggest a change”. Only people on the reviewer list can read this.</p>
          </header>

          {note && <p className="review__note" role="status">{note}</p>}

          {phase === 'need-email' && (
            <form className="review__sign plate" onSubmit={confirmEmail}>
              <h2 className="h3">Confirm your email</h2>
              <p>You opened the sign-in link on a different device or browser. Type the email it was sent to.</p>
              <TextInput label="Email" type="email" value={email} onChange={setEmail} autoComplete="email" />
              <Button label="Finish signing in" variant="primary" type="submit" />
            </form>
          )}

          {phase === 'ready' && user === null && (
            <form className="review__sign plate" onSubmit={askLink}>
              <h2 className="h3">Sign in</h2>
              <p>Type your email and we’ll send you a sign-in link. No password needed.</p>
              <TextInput label="Email" type="email" value={email} onChange={setEmail} autoComplete="email" />
              <Button label="Send me a link" variant="primary" type="submit" />
            </form>
          )}

          {user && (
            <>
              <div className="review__bar">
                <p className="label">Signed in as <b>{user.email}</b></p>
                <div className="review__bar-actions">
                  <Button label="Refresh" variant="secondary" size="sm" onClick={load} />
                  <Button label="Sign out" variant="ghost" size="sm" onClick={() => signOutReviewer()} />
                </div>
              </div>

              {denied && (
                <p className="review__denied plate">This email isn’t on the reviewer list, so it can’t read the suggestions. If it should be, add it in the Firebase console under Firestore, collection <code>reviewers</code>.</p>
              )}

              {!denied && items && (
                <>
                  <div className="review__filters">
                    <SegmentedControl label="Show" value={show} onChange={setShow} size="sm">
                      <SegmentedControlItem value="new" label={`New (${newCount})`} />
                      <SegmentedControlItem value="done" label="Done" />
                      <SegmentedControlItem value="all" label="All" />
                    </SegmentedControl>
                    <div className="review__pages" role="group" aria-label="Page">
                      <Button label={`All pages (${items.length})`} variant={page === 'all' ? 'secondary' : 'ghost'} size="sm" onClick={() => setPage('all')} />
                      {pages.map(([p, n]) => (
                        <Button key={p} label={`${pageName(p)} (${n})`} variant={page === p ? 'secondary' : 'ghost'} size="sm" onClick={() => setPage(p)} />
                      ))}
                    </div>
                  </div>

                  {items.length >= REVIEW_LIMIT && <p className="review__note">Showing the latest {REVIEW_LIMIT}. Delete or clear older ones to see more.</p>}
                  {shown.length === 0 && <p className="review__empty">{items.length ? 'Nothing here with these filters.' : 'No suggestions yet.'}</p>}
                  <ol className="review__list">
                    {shown.map((it) => (
                      <li key={it.id} className={`review__item${it.status === 'done' ? ' is-done' : ''}`}>
                        <div className="review__meta">
                          <a href={`..${it.page}`}>{pageName(it.page)}</a>
                          {it.part && <span>{it.part}</span>}
                          <span className="muted">{when(it.createdAt)}</span>
                          <span className="review__status">{it.status === 'done' ? 'Done' : 'New'}</span>
                        </div>
                        <p className="review__text">{it.text}</p>
                        {(it.name || it.email) && (
                          <p className="review__from">From {it.name || 'someone'}{it.email && <> (<a href={`mailto:${it.email}`}>{it.email}</a>)</>}</p>
                        )}
                        <div className="review__item-actions">
                          {it.status === 'done'
                            ? <Button label="Mark as new" variant="secondary" size="sm" onClick={() => mark(it, 'new')} isDisabled={busyId === it.id} />
                            : <Button label="Mark done" variant="secondary" size="sm" onClick={() => mark(it, 'done')} isDisabled={busyId === it.id} />}
                          <Button label="Delete" variant="ghost" size="sm" onClick={() => remove(it)} isDisabled={busyId === it.id} />
                        </div>
                      </li>
                    ))}
                  </ol>
                </>
              )}
            </>
          )}
        </div>
      </main>
      <SiteFooter root="../" hideSuggest />
    </>
  );
}
