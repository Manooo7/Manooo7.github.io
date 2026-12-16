import { useEffect, useState } from 'react';
import { Theme } from '@astryxdesign/core/theme';
import { neutralTheme } from '@astryxdesign/theme-neutral';
// The QCsaber logo (a square Q whose tail is a sabre), generated from brand/logo/make_kit.py.
import { Logo } from './Logo.jsx';
import { SuggestBox } from './SuggestBox.jsx';
import '../styles/suggest.css';

const LINKS = [
  { href: 'bloch/', key: 'bloch', label: 'Bloch sphere' },
  { href: 'composer/', key: 'composer', label: 'Composer' },
  { href: 'teleport/', key: 'teleport', label: 'Teleportation', short: 'Teleport' },
  { href: 'dense-coding/', key: 'dense', label: 'Dense coding', short: 'Dense' },
  { href: 'qpe/', key: 'qpe', label: 'Phase estimation', short: 'QPE' },
  { href: 'trotter/', key: 'trotter', label: 'Trotterization', short: 'Trotter' },
  { href: 'vqe/', key: 'vqe', label: 'VQE' },
  { href: '#about', key: 'about', label: 'About', homeOnly: true },
  { href: '#research', key: 'research', label: 'Research', homeOnly: true },
];

// A banner (site name and author) over a bar (the destinations). The banner retracts once the page scrolls.
export function SiteHeader({ page, root = './' }) {
  const [retracted, setRetracted] = useState(false);
  useEffect(() => {
    let last = -1;
    const on = () => { const r = window.scrollY > 48; if (r !== last) { last = r; setRetracted(r); } };
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  // on a phone the bar scrolls sideways: bring the current page's link into view
  useEffect(() => {
    const nav = document.querySelector('.site-nav'), cur = nav?.querySelector('[aria-current="page"]');
    if (nav && cur && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = cur.offsetLeft - (nav.clientWidth - cur.offsetWidth) / 2;
  }, []);
  return (
    <header className={`site-head${retracted ? ' is-retracted' : ''}`}>
      <a className="skip" href="#main">Skip to content</a>
      <div className="wrap site-head__banner">
        <a className="wordmark" href={root} aria-label="QCsaber, home"><Logo /></a>
        <span className="site-head__role">By Manohar Ghosh, PhD researcher in Physics, IIT Kharagpur</span>
      </div>
      <div className="wrap site-head__bar">
        <nav className="site-nav" aria-label="Main">
          {LINKS.map((l) => (
            <a key={l.key} href={l.homeOnly ? (page === 'home' ? l.href : `${root}${l.href}`) : `${root}${l.href}`}
               aria-current={page === l.key ? 'page' : undefined}>
              {l.short ? <><span className="nav-long">{l.label}</span><span className="nav-short" aria-hidden="true">{l.short}</span></> : l.label}
            </a>
          ))}
        </nav>
      </div>
    </header>
  );
}

// A letter close: the site name signed large, who made it, and the real links.
// hideSuggest: the private /review/ page has no "Suggest a change" box
export function SiteFooter({ root = './', hideSuggest = false }) {
  return (
    <>
    {!hideSuggest && <SuggestBox />}
    <footer className="site-foot">
      <div className="wrap">
        <div className="site-foot__grid">
          <div className="site-foot__sign">
            <p className="site-foot__name"><Logo /><span className="visually-hidden">QCsaber</span></p>
            <p className="site-foot__role">Built by Manohar Ghosh, PhD researcher in Physics, IIT Kharagpur</p>
          </div>
          <nav aria-label="Footer">
            <a href={`${root}bloch/`}>Bloch sphere</a>
            <a href={`${root}composer/`}>Composer</a>
            <a href={`${root}teleport/`}>Teleportation</a>
            <a href={`${root}dense-coding/`}>Superdense coding</a>
            <a href={`${root}qpe/`}>Phase estimation</a>
            <a href={`${root}trotter/`}>Trotterization</a>
            <a href={`${root}vqe/`}>Variational quantum eigensolver</a>
            <a href={`${root}#about`}>About</a>
            <a href={`${root}#research`}>Research</a>
            <a href="https://www.linkedin.com/in/manohar-ghosh-259009289/" target="_blank" rel="noopener noreferrer">LinkedIn</a>
            <a href="https://github.com/Manooo7" target="_blank" rel="noopener noreferrer">GitHub</a>
            <a href="mailto:ghoshmano007@gmail.com">Email</a>
          </nav>
        </div>
        <p className="site-foot__legal">© 2026 Manohar Ghosh</p>
      </div>
    </footer>
    </>
  );
}

export function AppTheme({ children }) {
  return <Theme theme={neutralTheme} mode="light">{children}</Theme>;
}
