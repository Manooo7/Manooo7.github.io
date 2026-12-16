// Firebase for the "Suggest a change" box and the /review/ page. Everything is loaded on demand (dynamic
// import), so a visitor who never opens the box downloads no Firebase code. Firestore Lite: no live updates,
// smaller download.
import { firebaseConfig } from './firebaseConfig.js';

const EMAIL_KEY = 'qcsaber-review-email';
export const REVIEW_LIMIT = 200;
let appPromise = null;

function app() {
  // if the download fails (a weak connection), forget it, so the next try downloads again
  appPromise ??= import('firebase/app').then(({ initializeApp }) => initializeApp(firebaseConfig))
    .catch((e) => { appPromise = null; throw e; });
  return appPromise;
}
async function db() {
  const [a, fs] = await Promise.all([app(), import('firebase/firestore/lite')]);
  return { fs, store: fs.getFirestore(a) };
}
async function auth() {
  const [a, au] = await Promise.all([app(), import('firebase/auth')]);
  return { au, auth: au.getAuth(a) };
}

// ---------- visitors ----------

// data comes from buildSuggestion (already checked); the server sets the time
export async function sendSuggestion(data) {
  const { fs, store } = await db();
  await fs.addDoc(fs.collection(store, 'suggestions'), { ...data, createdAt: fs.serverTimestamp() });
}

// ---------- reviewers ----------

export async function sendSignInLink(email, url) {
  const { au, auth: a } = await auth();
  await au.sendSignInLinkToEmail(a, email, { url, handleCodeInApp: true });
  localStorage.setItem(EMAIL_KEY, email);
}

// If this page was opened from a sign-in email, finish signing in. Returns:
// 'none' (not a sign-in link), 'need-email' (opened on another device: ask for the email), or 'done'.
export async function finishSignIn(url, email) {
  const { au, auth: a } = await auth();
  if (!au.isSignInWithEmailLink(a, url)) return 'none';
  const e = email || localStorage.getItem(EMAIL_KEY);
  if (!e) return 'need-email';
  await au.signInWithEmailLink(a, e, url);
  localStorage.removeItem(EMAIL_KEY);
  return 'done';
}

export async function onUser(cb) {
  const { au, auth: a } = await auth();
  return au.onAuthStateChanged(a, cb);
}

export async function signOutReviewer() {
  const { au, auth: a } = await auth();
  await au.signOut(a);
}

// the newest REVIEW_LIMIT, newest first; throws a FirebaseError with code 'permission-denied' for anyone not on the reviewer list
export async function listSuggestions() {
  await auth(); // make sure Auth is registered, so Firestore sends the signed-in user's token
  const { fs, store } = await db();
  const snap = await fs.getDocs(fs.query(fs.collection(store, 'suggestions'), fs.orderBy('createdAt', 'desc'), fs.limit(REVIEW_LIMIT)));
  return snap.docs.map((d) => {
    const v = d.data();
    return { id: d.id, ...v, createdAt: v.createdAt?.toDate?.() ?? null };
  });
}

export async function setStatus(id, status) {
  const { fs, store } = await db();
  await fs.updateDoc(fs.doc(store, 'suggestions', id), { status });
}

export async function removeSuggestion(id) {
  const { fs, store } = await db();
  await fs.deleteDoc(fs.doc(store, 'suggestions', id));
}
