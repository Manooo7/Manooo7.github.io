# Review Section Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** A "Suggest a change" box on every public page that stores suggestions privately in Firebase, and a hidden `/review/` page where only listed reviewers can read and manage them.

**Architecture:** Pure validation in `src/lib/suggestions.js` (node-tested, limits mirrored in `firestore.rules`); lazy Firebase access in `src/lib/firebase.js`; `SuggestBox` rendered by `SiteFooter`; a new Vite page `review/index.html` with `src/pages/Review.jsx`.

**Tech Stack:** React 19, Astryx, Vite multi-page, `firebase` (Firestore Lite, Auth), plain Node tests.

**Spec:** `docs/superpowers/specs/2026-12-16-review-section-design.md`

## Global Constraints

- Limits: page ≤ 100, part ≤ 120, text 3 to 2000 (after trimming), name ≤ 80, email ≤ 120 and must look like an email when given; status `new` on create.
- No reviewer email in the repository. Firebase web config is public by design.
- Copy rules: typographic apostrophes, no "·", no dashes in copy. Don't commit.

## Review Focus

1. Rules: an anonymous client must not read, list, update or delete suggestions, nor create one with extra fields, a wrong status, a client-chosen `createdAt`, or over-size text.
2. A signed-in user who is not on the reviewer list sees a clear "not on the list" message, not a blank page.
3. Visitors who never open the box download no Firebase code.
4. Opening the email link on another device (no stored email) asks for the email instead of failing.
5. The 60-second wait and the trap field don't block a real second suggestion after the wait.

---

### Task 1: validation and rules
**Files:** create `src/lib/suggestions.js`, `firestore.rules`, `tests/suggestions.test.mjs`; add the test to `npm test`.
**Produces:** `LIMITS`; `pageId(pathname) -> string` (strip the base, keep `/`, `/vqe/`); `buildSuggestion({ page, part, text, name, email, trap }) -> { ok: true, data } | { ok: false, error }` (trimmed fields, empty optional fields dropped, `status: 'new'`; trap filled ⇒ `{ ok: false, error: 'spam' }`); `canSendAgain(lastSentMs, nowMs) -> boolean` (60 s).
- [ ] Tests first: valid minimal and full; text too short and too long; bad email; optional fields dropped when empty; trap; page ids for `/`, `/vqe/`, `/vqe/index.html`; cooldown; and every limit in `LIMITS` appears in `firestore.rules` with the same number. Run, FAIL, implement, PASS.

### Task 2: Firebase access
**Files:** create `src/lib/firebaseConfig.js` (placeholders until the project exists), `src/lib/firebase.js`; `npm install firebase`.
**Produces:** `sendSuggestion(data)`, `sendSignInLink(email, url)`, `finishSignIn(url, email?)`, `onUser(cb)`, `signOut()`, `listSuggestions()`, `setStatus(id, status)`, `removeSuggestion(id)`, all lazy (`await import('firebase/...')`), and `isConfigured()`.

### Task 3: the box on every page
**Files:** create `src/components/SuggestBox.jsx`, `src/styles/suggest.css` (imported by `site.css` or each entry); modify `src/components/Shell.jsx` (`SiteFooter` renders `<SuggestBox />` unless `hideSuggest`).
- [ ] Collapsed line "See something to fix or explain better?" with a "Suggest a change" button; open form; send; thanks state; error state; cooldown message; hidden trap field; `npm run build` OK.

### Task 4: the review page
**Files:** create `review/index.html` (noindex, no preview tags), `src/main-review.jsx`, `src/pages/Review.jsx`, `src/styles/review.css`; modify `vite.config.js`, `tests/previews.test.mjs` (pages with `noindex` are private: they must have no `og:` tags, others as before).
- [ ] Sign-in form (email → link sent), finishing sign-in from the link (asks for the email if not stored), list with filter by page, mark done or new, delete with confirm, sign out, "not on the reviewer list" message on permission-denied.
- [ ] `npm test`, `npm run build`.

### Task 5: live checks (after Manohar's Firebase setup)
**Files:** create `scripts/check_review_rules.mjs`.
- [ ] Against the real project, without signing in: a valid create succeeds; creates with an extra field, `status: 'done'`, a client `createdAt` or 2001-character text are denied; list, read, update and delete are denied. Expected: every line OK.
- [ ] Browser: send from `/vqe/` on localhost; Manohar signs in on `/review/` and sees it; mark done; delete; phone width; screenshot.

## Final checks
`npm test`, `npm run build`, sloplint on `/review/` and one page with the box, fresh reviewer with the Review Focus.
