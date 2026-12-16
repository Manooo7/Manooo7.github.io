// node tests/previews.test.mjs
// Every page carries link-preview tags (Open Graph and Twitter), so a link pasted into LinkedIn, WhatsApp,
// X or Slack shows a picture, a title and a line of text. Crawlers need absolute URLs, so the tags point at
// the live site. The page list comes from vite.config.js, so a new page without tags fails here.
import { readFileSync, existsSync, statSync } from 'node:fs';

const SITE = 'https://manooo7.github.io/';
let pass = 0, fail = 0;
const check = (n, ok, info = '') => { if (ok) pass++; else { fail++; console.log('FAIL', n, info); } };

const config = readFileSync('vite.config.js', 'utf8');
const pages = [...config.matchAll(/resolve\(import\.meta\.dirname, '([^']*index\.html)'\)/g)].map((m) => m[1]);
check('vite config lists nine pages', pages.length === 9, pages.join(', '));

// private pages (marked noindex) must carry no preview tags at all; every other page gets a full preview
const isPrivate = (html) => /<meta name="robots" content="noindex/.test(html);
const privatePages = pages.filter((f) => isPrivate(readFileSync(f, 'utf8')));
check('exactly one private page, /review/', privatePages.length === 1 && privatePages[0] === 'review/index.html', privatePages.join(', '));
for (const f of privatePages) {
  const html = readFileSync(f, 'utf8');
  check(`[${f}] private page has no og: or twitter: tags`, !/property="og:|name="twitter:/.test(html));
  check(`[${f}] private page has no canonical link`, !/rel="canonical"/.test(html));
}

// the size of a baseline or progressive JPEG, read from its SOF marker
function jpegSize(file) {
  const b = readFileSync(file);
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  let i = 2;
  while (i < b.length) {
    if (b[i] !== 0xff) return null;
    const marker = b[i + 1];
    const len = b.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xc3) return { height: b.readUInt16BE(i + 5), width: b.readUInt16BE(i + 7) };
    i += 2 + len;
  }
  return null;
}

const meta = (html, attr, key) => {
  const re = new RegExp(`<meta ${attr}="${key.replace(/[:]/g, '\\:')}" content="([^"]*)">`);
  return html.match(re)?.[1];
};

const seenImages = new Set();
for (const file of pages.filter((f) => !privatePages.includes(f))) {
  const html = readFileSync(file, 'utf8');
  const dir = file.replace(/index\.html$/, '');
  const name = dir ? dir.replace(/\/$/, '') : 'home';
  const url = SITE + dir;
  const image = `${SITE}previews/${name}.jpg`;
  const t = `[${file}]`;

  const description = meta(html, 'name', 'description');
  check(`${t} has a description`, !!description);
  check(`${t} og:type website`, meta(html, 'property', 'og:type') === 'website');
  check(`${t} og:site_name QCsaber`, meta(html, 'property', 'og:site_name') === 'QCsaber');
  const title = meta(html, 'property', 'og:title');
  check(`${t} og:title`, !!title && title.length <= 70, title);
  check(`${t} og:description matches the description`, meta(html, 'property', 'og:description') === description);
  check(`${t} og:url`, meta(html, 'property', 'og:url') === url, meta(html, 'property', 'og:url'));
  check(`${t} canonical`, html.includes(`<link rel="canonical" href="${url}">`));
  check(`${t} og:image`, meta(html, 'property', 'og:image') === image, meta(html, 'property', 'og:image'));
  check(`${t} og:image:width`, meta(html, 'property', 'og:image:width') === '1200');
  check(`${t} og:image:height`, meta(html, 'property', 'og:image:height') === '630');
  check(`${t} og:image:alt`, (meta(html, 'property', 'og:image:alt') || '').length > 20);
  check(`${t} twitter:card`, meta(html, 'name', 'twitter:card') === 'summary_large_image');

  const local = `public/previews/${name}.jpg`;
  check(`${t} preview image exists`, existsSync(local), local);
  if (existsSync(local)) {
    const size = jpegSize(local);
    check(`${t} preview is a 1200x630 JPEG`, size && size.width === 1200 && size.height === 630, JSON.stringify(size));
    check(`${t} preview under 300 KB`, statSync(local).size < 300 * 1024, statSync(local).size);
  }
  check(`${t} preview image not shared with another page`, !seenImages.has(image));
  seenImages.add(image);
}

// the home description names every tool, not only the first three
const home = readFileSync('index.html', 'utf8');
const homeDescription = meta(home, 'name', 'description') || '';
for (const tool of ['Bloch sphere', 'circuit composer', 'teleportation', 'superdense coding', 'phase estimation', 'Trotterization', 'VQE']) {
  check(`home description mentions ${tool}`, homeDescription.includes(tool), homeDescription);
}

console.log(`previews: ${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
