// The "Suggest a change" box: checking what a visitor wrote before it is sent.
// Pure functions, no Firebase, so node tests can check them. The same limits are enforced again by the
// Firestore rules (firestore.rules), and a test fails if the two ever disagree.

export const LIMITS = { page: 100, part: 120, text: 2000, name: 80, email: 120 };
export const TEXT_MIN = 3;
export const COOLDOWN_MS = 60 * 1000;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// a page address on this site: "/" or one folder such as "/vqe/" (the rules check the same pattern)
export const PAGE_PATTERN = '^/([a-z0-9-]+/)?$';
const PAGE_RE = new RegExp(PAGE_PATTERN);

const PAGE_NAMES = {
  '/': 'Home', '/bloch/': 'Bloch sphere', '/composer/': 'Composer', '/teleport/': 'Teleportation',
  '/dense-coding/': 'Superdense coding', '/qpe/': 'Phase estimation', '/trotter/': 'Trotterization', '/vqe/': 'VQE',
};
// a page's readable name; anything else comes back as the plain text it is (never an inherited object property)
export function pageName(p) {
  return Object.hasOwn(PAGE_NAMES, p) ? PAGE_NAMES[p] : String(p);
}

// The page a suggestion is about, as the site's own path: "/", "/vqe/".
export function pageId(pathname) {
  let p = (pathname || '/').replace(/index\.html$/, '');
  if (!p.startsWith('/')) p = `/${p}`;
  if (!p.endsWith('/')) p = `${p}/`;
  return p;
}

// Trim every field, drop empty optional ones, and check the limits.
// Returns { ok: true, data } ready to store (without createdAt, which the server sets), or { ok: false, error }.
export function buildSuggestion({ page, part, text, name, email, trap } = {}) {
  if (trap && String(trap).trim()) return { ok: false, error: 'spam' };
  const clean = (v) => (v === undefined || v === null ? '' : String(v).trim());
  const data = { page: clean(page) || '/', text: clean(text), status: 'new' };
  for (const [k, v] of [['part', part], ['name', name], ['email', email]]) {
    const c = clean(v);
    if (c) data[k] = c;
  }
  if (data.page.length > LIMITS.page) return { ok: false, error: 'page-long' };
  if (!PAGE_RE.test(data.page)) return { ok: false, error: 'page-bad' };
  if (data.text.length < TEXT_MIN) return { ok: false, error: 'text-short' };
  if (data.text.length > LIMITS.text) return { ok: false, error: 'text-long' };
  if (data.part && data.part.length > LIMITS.part) return { ok: false, error: 'part-long' };
  if (data.name && data.name.length > LIMITS.name) return { ok: false, error: 'name-long' };
  if (data.email && data.email.length > LIMITS.email) return { ok: false, error: 'email-long' };
  if (data.email && !EMAIL.test(data.email)) return { ok: false, error: 'email-bad' };
  return { ok: true, data };
}

// One suggestion a minute from one browser (a nudge against floods; the rules hold the real limits).
export function canSendAgain(lastSentMs, nowMs) {
  return lastSentMs === null || lastSentMs === undefined || nowMs - lastSentMs >= COOLDOWN_MS;
}

// What to tell the visitor for each error.
export const ERROR_TEXT = {
  'text-short': `Please write at least ${TEXT_MIN} characters.`,
  'text-long': `Please keep it under ${LIMITS.text} characters.`,
  'part-long': `Please keep “Which part” under ${LIMITS.part} characters.`,
  'name-long': `Please keep your name under ${LIMITS.name} characters.`,
  'email-long': `That email is too long.`,
  'email-bad': `That email doesn’t look right. Leave it empty if you don’t want a reply.`,
  'page-long': `Something went wrong with this page’s address.`,
  'page-bad': `Something went wrong with this page’s address.`,
  spam: `Something went wrong. Please try again.`,
};
