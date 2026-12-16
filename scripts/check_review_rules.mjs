// Live check of firestore.rules against the real QCsaber Firebase project, as a stranger (not signed in).
// Run after publishing the rules:  node scripts/check_review_rules.mjs
// It adds ONE harmless suggestion (page "/rules-check/") to prove the public can add; delete it on /review/.
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, addDoc, getDocs, doc, getDoc, updateDoc, deleteDoc, serverTimestamp, Timestamp } from 'firebase/firestore/lite';
import { firebaseConfig } from '../src/lib/firebaseConfig.js';

const db = getFirestore(initializeApp(firebaseConfig));
const col = collection(db, 'suggestions');
const base = { page: '/rules-check/', text: 'Automatic check of the security rules. Safe to delete.', status: 'new' };
let bad = 0;

async function expect(name, shouldWork, fn) {
  try {
    await fn();
    if (shouldWork) console.log('OK  ', name); else { bad++; console.log('FAIL', name, '(was allowed, should be denied)'); }
  } catch (e) {
    if (!shouldWork && e.code === 'permission-denied') console.log('OK  ', name, '(denied)');
    else { bad++; console.log('FAIL', name, e.code || '', String(e.message).slice(0, 160)); }
  }
}

let added = null;
await expect('a stranger can add a valid suggestion', true, async () => { added = await addDoc(col, { ...base, createdAt: serverTimestamp() }); });
await expect('extra field is refused', false, () => addDoc(col, { ...base, createdAt: serverTimestamp(), admin: true }));
await expect('status "done" on create is refused', false, () => addDoc(col, { ...base, status: 'done', createdAt: serverTimestamp() }));
await expect('a client-chosen time is refused', false, () => addDoc(col, { ...base, createdAt: Timestamp.fromDate(new Date(2000, 0, 1)) }));
await expect('2001-character text is refused', false, () => addDoc(col, { ...base, text: 'x'.repeat(2001), createdAt: serverTimestamp() }));
await expect('missing text is refused', false, () => addDoc(col, { page: '/', status: 'new', createdAt: serverTimestamp() }));
await expect('a stranger cannot list suggestions', false, () => getDocs(col));
if (added) {
  await expect('a stranger cannot read one', false, () => getDoc(added));
  await expect('a stranger cannot mark one done', false, () => updateDoc(added, { status: 'done' }));
  await expect('a stranger cannot delete one', false, () => deleteDoc(added));
}
await expect('a stranger cannot read the reviewer list', false, () => getDocs(collection(db, 'reviewers')));
await expect('a stranger cannot add themselves as a reviewer', false, () => addDoc(collection(db, 'reviewers'), { x: 1 }));
await expect('a stranger cannot write a reviewer by id', false, () => updateDoc(doc(db, 'reviewers', 'someone@example.com'), { x: 1 }));

console.log(bad ? `\n${bad} check(s) failed` : '\nAll rules checks passed');
process.exit(bad ? 1 : 0);
