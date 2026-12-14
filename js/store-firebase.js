// 차곡! 저장소 — 파이어베이스
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {
  getAuth, onAuthStateChanged, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult,
  signInAnonymously, signOut as fbSignOut
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import {
  initializeFirestore, persistentLocalCache, doc, getDoc, setDoc, updateDoc, deleteDoc, addDoc, collection, query, where,
  orderBy, limit, getDocs, onSnapshot, writeBatch, Timestamp
} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { getStorage, ref, uploadBytesResumable, getDownloadURL, deleteObject } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js';

const CFG = window.CHAGOK_CONFIG;
const app = initializeApp(CFG.firebase);
const auth = getAuth(app);
let db;
try { db = initializeFirestore(app, { localCache: persistentLocalCache() }); } catch (e) { db = initializeFirestore(app, {}); }
const st = getStorage(app);
getRedirectResult(auth).catch(() => {});

function toFs(v) {
  if (v instanceof Date) return Timestamp.fromDate(v);
  if (Array.isArray(v)) return v.map(toFs);
  if (v && typeof v === 'object' && !(v instanceof Blob)) {
    const o = {}; for (const k in v) if (v[k] !== undefined) o[k] = toFs(v[k]); return o;
  }
  return v;
}
function fromFs(v) {
  if (v instanceof Timestamp) return v.toDate();
  if (Array.isArray(v)) return v.map(fromFs);
  if (v && typeof v === 'object') { const o = {}; for (const k in v) o[k] = fromFs(v[k]); return o; }
  return v;
}
const snapDoc = (d) => ({ id: d.id, ...fromFs(d.data()) });

function q(col, opts = {}) {
  const cs = [];
  (opts.where || []).forEach(([f, o, v]) => cs.push(where(f, o, toFs(v))));
  if (opts.orderBy) cs.push(orderBy(opts.orderBy[0], opts.orderBy[1] || 'asc'));
  if (opts.limit) cs.push(limit(opts.limit));
  return query(collection(db, col), ...cs);
}

export const S = {
  mock: false,
  onAuth(cb) {
    return onAuthStateChanged(auth, (u) => cb(u ? { uid: u.uid, email: (u.email || '').toLowerCase(), name: u.displayName || '', photo: u.photoURL || '', anon: u.isAnonymous } : null));
  },
  async google() {
    const p = new GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' });
    try { await signInWithPopup(auth, p); } catch (e) {
      if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/cancelled-popup-request'].includes(e.code)) return signInWithRedirect(auth, p);
      if (e.code === 'auth/popup-closed-by-user') return;
      throw e;
    }
  },
  anon() { return signInAnonymously(auth); },
  signOut() { return fbSignOut(auth); },
  async get(path) { const s = await getDoc(doc(db, path)); return s.exists() ? snapDoc(s) : null; },
  set(path, data, merge = false) { return setDoc(doc(db, path), toFs(data), { merge }); },
  update(path, data) { return updateDoc(doc(db, path), toFs(data)); },
  del(path) { return deleteDoc(doc(db, path)); },
  async add(col, data) { const r = await addDoc(collection(db, col), toFs(data)); return r.id; },
  newId(col) { return doc(collection(db, col)).id; },
  async list(col, opts) { const s = await getDocs(q(col, opts)); return s.docs.map(snapDoc); },
  watch(col, opts, cb, err) {
    return onSnapshot(q(col, opts), (s) => cb(s.docs.map(snapDoc)), (e) => { console.error(col, e); err && err(e); });
  },
  watchDoc(path, cb, err) {
    return onSnapshot(doc(db, path), (s) => cb(s.exists() ? snapDoc(s) : null), (e) => { console.error(path, e); err && err(e); });
  },
  async batch(ops) {
    for (let i = 0; i < ops.length; i += 400) {
      const b = writeBatch(db);
      ops.slice(i, i + 400).forEach((o) => {
        const r = doc(db, o.path);
        if (o.type === 'set') b.set(r, toFs(o.data), { merge: !!o.merge });
        else if (o.type === 'update') b.update(r, toFs(o.data));
        else if (o.type === 'del') b.delete(r);
      });
      await b.commit();
    }
  },
  upload(path, blob, onProg) {
    return new Promise((res, rej) => {
      const t = uploadBytesResumable(ref(st, path), blob, { contentType: blob.type || 'application/octet-stream' });
      t.on('state_changed', (s) => onProg && onProg(s.bytesTransferred / (s.totalBytes || 1)), rej,
        async () => res({ url: await getDownloadURL(t.snapshot.ref), path }));
    });
  },
  async removeFile(path) { if (!path) return; try { await deleteObject(ref(st, path)); } catch (e) { /* 이미 없음 */ } }
};
