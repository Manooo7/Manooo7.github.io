// node tests/suggestions.test.mjs
// The "Suggest a change" box: what the page sends must pass the same limits the Firestore rules enforce.
import { readFileSync } from 'node:fs';
import { LIMITS, TEXT_MIN, pageId, pageName, buildSuggestion, canSendAgain, COOLDOWN_MS, PAGE_PATTERN } from '../src/lib/suggestions.js';

let pass = 0, fail = 0;
const check = (n, ok, info = '') => { if (ok) pass++; else { fail++; console.log('FAIL', n, info); } };

// a minimal and a full suggestion
const min = buildSuggestion({ page: '/vqe/', text: '  Explain the dials more.  ' });
check('minimal ok', min.ok && min.data.text === 'Explain the dials more.' && min.data.page === '/vqe/' && min.data.status === 'new', JSON.stringify(min));
check('minimal has only the needed keys', min.ok && JSON.stringify(Object.keys(min.data).sort()) === '["page","status","text"]', JSON.stringify(min.data));
const full = buildSuggestion({ page: '/bloch/', part: ' Gates ', text: 'Add a Y gate example.', name: ' Asha ', email: ' asha@example.com ' });
check('full ok', full.ok && full.data.part === 'Gates' && full.data.name === 'Asha' && full.data.email === 'asha@example.com', JSON.stringify(full));

// empty optional fields are dropped, not sent as ""
const blanks = buildSuggestion({ page: '/', part: '   ', text: 'Typo in the hero.', name: '', email: ' ' });
check('blank optional fields dropped', blanks.ok && !('part' in blanks.data) && !('name' in blanks.data) && !('email' in blanks.data), JSON.stringify(blanks));

// limits
check('text too short', buildSuggestion({ page: '/', text: ' ab ' }).error === 'text-short');
check('text at the limit', buildSuggestion({ page: '/', text: 'x'.repeat(LIMITS.text) }).ok);
check('text too long', buildSuggestion({ page: '/', text: 'x'.repeat(LIMITS.text + 1) }).error === 'text-long');
check('part too long', buildSuggestion({ page: '/', text: 'fine text', part: 'p'.repeat(LIMITS.part + 1) }).error === 'part-long');
check('name too long', buildSuggestion({ page: '/', text: 'fine text', name: 'n'.repeat(LIMITS.name + 1) }).error === 'name-long');
check('email too long', buildSuggestion({ page: '/', text: 'fine text', email: `${'e'.repeat(LIMITS.email)}@x.io` }).error === 'email-long');
check('bad email', buildSuggestion({ page: '/', text: 'fine text', email: 'not an email' }).error === 'email-bad');
check('page too long', buildSuggestion({ page: '/'.repeat(LIMITS.page + 1), text: 'fine text' }).error === 'page-long');

// the hidden trap field: bots fill it, people never see it
check('trap filled is spam', buildSuggestion({ page: '/', text: 'buy now', trap: 'http://spam' }).error === 'spam');

// page ids: the site's own path, without the file name
check('page id home', pageId('/') === '/');
check('page id tool', pageId('/vqe/') === '/vqe/');
check('page id file', pageId('/vqe/index.html') === '/vqe/');
check('page id home file', pageId('/index.html') === '/');
check('page id no slash', pageId('/composer') === '/composer/');

// one suggestion a minute from one browser
check('cooldown blocks', !canSendAgain(1000, 1000 + COOLDOWN_MS - 1));
check('cooldown passes', canSendAgain(1000, 1000 + COOLDOWN_MS));
check('first send allowed', canSendAgain(null, 5));

// the Firestore rules enforce the same numbers
const rules = readFileSync('firestore.rules', 'utf8');
for (const [k, n] of Object.entries(LIMITS)) {
  check(`rules limit ${k} = ${n}`, new RegExp(`data\\.${k}\\.size\\(\\) <= ${n}\\b`).test(rules), k);
}
check(`rules minimum text = ${TEXT_MIN}`, new RegExp(`data\\.text\\.size\\(\\) >= ${TEXT_MIN}\\b`).test(rules));
check('rules never name a reviewer', !/@/.test(rules.replace(/\/\/.*$/gm, '')));

// a stored page value is shown on /review/: odd values must come back as plain text, never as objects
for (const p of ['__proto__', 'constructor', 'toString', 'hasOwnProperty']) check(`pageName(${p}) is plain text`, pageName(p) === p, typeof pageName(p));
check('pageName known page', pageName('/vqe/') === 'VQE');
check('pageName unknown page', pageName('/new-page/') === '/new-page/');

// only real page addresses are accepted, here and in the rules
for (const p of ['/', '/vqe/', '/dense-coding/']) check(`page ${p} accepted`, buildSuggestion({ page: p, text: 'fine text' }).ok);
for (const p of ['__proto__', '/vqe', 'vqe/', '/a/b/', '/../x/', '/<b>/']) check(`page ${p} refused`, buildSuggestion({ page: p, text: 'fine text' }).error === 'page-bad', JSON.stringify(buildSuggestion({ page: p, text: 'fine text' })));
check('rules use the same page pattern', rules.includes(`data.page.matches('${PAGE_PATTERN}')`), PAGE_PATTERN);

console.log(`suggestions: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
