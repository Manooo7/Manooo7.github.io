# Private suggestions ("Suggest a change") and a review page

## Intent

Visitors (students, colleagues) should be able to recommend changes to any page, and only Manohar and one reviewer should be able to read them. The site stays on GitHub Pages; the repository is public, so suggestions must live outside it.

## Goals

- On every public page, a "Suggest a change" box above the footer: the page is filled in automatically; "Which part? (optional)"; "What should change?"; optional name and email "only if you want a reply". After sending: "Thanks. Only Manohar and the site’s reviewer will read this."
- A hidden page `/review/` (not linked, `noindex`, no link preview): sign in with an email link; list suggestions newest first (page, part, text, name, email, date, status); filter by page; mark done or new; delete (spam).
- Only the people on a reviewer list can read, change or delete suggestions. The public can only add one, with the fields and sizes the rules allow.

## Non-goals

- No hosting change; no replies sent from the site; no public display of suggestions.

## Anti-goals

- Suggestions readable by anyone else; reviewer email addresses in the public repository; a heavier page for visitors who never open the box.

## Approaches

1. **Firebase: Firestore + Auth email link (chosen).** Free plan does not pause; rules enforce create-only for the public and reader access by a reviewer list; email-link sign-in needs no passwords.
2. Supabase: same shape, but free projects pause after 7 days of low activity, so the form could silently stop working.
3. Google Form to a private Sheet: free and private, but read outside the site and styled by Google (or posted to by an unofficial workaround).
4. A form-to-email service: the reviewer only sees what is forwarded.

## Decided

- Collections: `suggestions/{id}` with `page` (path such as `/vqe/`, ≤ 100), `part` (optional, ≤ 120), `text` (3 to 2000), `name` (optional, ≤ 80), `email` (optional, ≤ 120), `createdAt` (server time), `status` (`new` or `done`). `reviewers/{email}`: one document per allowed reader, id = lower-case email, created by Manohar in the Firebase console; nothing in the repository names them.
- Rules (`firestore.rules` in the repository): create by anyone if the keys and sizes match, `status == 'new'` and `createdAt == request.time`; read, update (only `status`, to `new` or `done`) and delete if signed in with a verified email that has a `reviewers` document; `reviewers` is never readable or writable from the site.
- Firebase web config (public by design) in `src/lib/firebaseConfig.js`. Firebase code is loaded only when the box is opened or on `/review/` (dynamic import, Firestore Lite).
- Spam: a hidden trap field; a 60-second wait between sends from one browser; size limits in the rules. App Check can be added later if spam appears.
- Manohar creates the Firebase project, turns on email-link sign-in, adds `manooo7.github.io` and `localhost` as authorized domains, pastes the rules, and adds the two reviewer documents.

## Left to the builder

Exact layout and wording of the box and the review list within the Formwork style; error messages.
