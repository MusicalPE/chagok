// 차곡! 저장소 — 시험용 가짜 저장소 (주소 뒤에 ?mock=1 을 붙이면 사용)
// 이 브라우저 안에만 저장되고 서버로는 아무것도 보내지 않습니다.
import { mockSeed } from './mock-seed.js';
const KEY = 'chagok-mock-db';
const CFG = window.CHAGOK_CONFIG;
let data = {};
let stored = null;
try { stored = localStorage.getItem(KEY); } catch (e) { stored = null; }
// 처음 들어오면 지어낸 반(햇살초등학교 5학년 2반) 자료를 채워 둡니다.
try { data = stored ? JSON.parse(stored) : mockSeed(); } catch (e) { data = mockSeed(); }
if (!stored) { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* 저장 못 해도 화면은 그대로 */ } }
const files = {};

const enc = (v) => {
  if (v instanceof Date) return { __d: v.toISOString() };
  if (Array.isArray(v)) return v.map(enc);
  if (v && typeof v === 'object') { const o = {}; for (const k in v) if (v[k] !== undefined) o[k] = enc(v[k]); return o; }
  return v;
};
const dec = (v) => {
  if (v && typeof v === 'object' && v.__d) return new Date(v.__d);
  if (Array.isArray(v)) return v.map(dec);
  if (v && typeof v === 'object') { const o = {}; for (const k in v) o[k] = dec(v[k]); return o; }
  return v;
};
function save() { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* 용량 초과 무시 */ } notify(); }

const watchers = new Set();
let pending = false;
function notify() {
  if (pending) return; pending = true;
  setTimeout(() => { pending = false; watchers.forEach((w) => w()); }, 0);
}
window.addEventListener('storage', (e) => { if (e.key === KEY) { try { data = JSON.parse(e.newValue || '{}'); } catch (x) { /**/ } notify(); } });

const segs = (p) => p.split('/').filter(Boolean);
function getVal(obj, f) { return f.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj); }
function cmp(a, b) { a = a instanceof Date ? a.getTime() : a; b = b instanceof Date ? b.getTime() : b; return a < b ? -1 : a > b ? 1 : 0; }
function match(doc, [f, op, v]) {
  const x = getVal(doc, f);
  switch (op) {
    case '==': return cmp(x, v) === 0;
    case '!=': return cmp(x, v) !== 0;
    case '<': return x != null && cmp(x, v) < 0;
    case '<=': return x != null && cmp(x, v) <= 0;
    case '>': return x != null && cmp(x, v) > 0;
    case '>=': return x != null && cmp(x, v) >= 0;
    case 'in': return v.some((y) => cmp(x, y) === 0);
    case 'array-contains': return Array.isArray(x) && x.some((y) => cmp(y, v) === 0);
    case 'array-contains-any': return Array.isArray(x) && x.some((y) => v.some((z) => cmp(y, z) === 0));
    default: return false;
  }
}
function listNow(col, opts = {}) {
  const n = segs(col).length + 1;
  let out = Object.keys(data).filter((p) => p.startsWith(col + '/') && segs(p).length === n)
    .map((p) => ({ id: segs(p).pop(), ...dec(data[p]) }));
  (opts.where || []).forEach((w) => { out = out.filter((d) => match(d, w)); });
  if (opts.orderBy) { const [f, dir] = opts.orderBy; out.sort((a, b) => cmp(getVal(a, f), getVal(b, f)) * (dir === 'desc' ? -1 : 1)); }
  if (opts.limit) out = out.slice(0, opts.limit);
  return out;
}

const USERS = {
  teacher: () => ({ uid: 'teacher1', email: (CFG.teacherEmail || 'teacher@example.com').toLowerCase(), name: '선생님', anon: false }),
  parent1: () => ({ uid: 'parent1', email: 'parent1@example.com', name: '김도윤 어머니', anon: false }),
  parent2: () => ({ uid: 'parent2', email: 'parent2@example.com', name: '박서준 아버지', anon: false })
};
const authCbs = new Set();
function curUser() { try { return JSON.parse(sessionStorage.getItem('chagok-mock-user') || 'null'); } catch (e) { return null; } }
function setUser(u) { sessionStorage.setItem('chagok-mock-user', JSON.stringify(u)); authCbs.forEach((cb) => cb(u)); }
const qs = new URLSearchParams(location.search);
const asParam = qs.get('as');
const studentUrl = !!(qs.get('r') && (qs.get('b') || qs.get('s')) && qs.get('k'));
// 시험 모드 줄의 선생님 · 학생 · 학부모 링크를 누르면 그 역할로 바로 바뀌게 합니다.
function wantedUser() {
  const u = curUser();
  if (studentUrl) return u && u.anon ? u : null;
  if (asParam && USERS[asParam]) { const w = USERS[asParam](); if (!u || u.uid !== w.uid) { sessionStorage.setItem('chagok-mock-user', JSON.stringify(w)); return w; } }
  if (u && u.anon) return null;
  return u;
}

export const S = {
  mock: true,
  onAuth(cb) { authCbs.add(cb); setTimeout(() => { const u = wantedUser(); if (!u) sessionStorage.removeItem('chagok-mock-user'); cb(u); }, 0); return () => authCbs.delete(cb); },
  async google() { const k = asParam && USERS[asParam] ? asParam : 'teacher'; setUser(USERS[k]()); },
  async anon() { let u = curUser(); if (!u || !u.anon) { u = { uid: 'anon-' + Math.random().toString(36).slice(2, 8), email: '', name: '', anon: true }; } setUser(u); },
  async signOut() { sessionStorage.removeItem('chagok-mock-user'); authCbs.forEach((cb) => cb(null)); },
  async get(path) { const v = data[path]; return v ? { id: segs(path).pop(), ...dec(v) } : null; },
  async set(path, d, merge = false) { data[path] = merge && data[path] ? { ...data[path], ...enc(d) } : enc(d); save(); },
  async update(path, d) {
    if (!data[path]) throw new Error('없는 문서: ' + path);
    const cur = data[path]; const e = enc(d);
    for (const k in e) {
      if (k.includes('.')) { const ks = k.split('.'); let o = cur; ks.slice(0, -1).forEach((x) => { o[x] = o[x] || {}; o = o[x]; }); o[ks.at(-1)] = e[k]; } else cur[k] = e[k];
    }
    save();
  },
  async del(path) { delete data[path]; save(); },
  async add(col, d) { const id = this.newId(col); data[col + '/' + id] = enc(d); save(); return id; },
  newId() { return 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); },
  async list(col, opts) { return listNow(col, opts); },
  watch(col, opts, cb) { const w = () => cb(listNow(col, opts)); watchers.add(w); setTimeout(w, 0); return () => watchers.delete(w); },
  watchDoc(path, cb) { const w = () => cb(data[path] ? { id: segs(path).pop(), ...dec(data[path]) } : null); watchers.add(w); setTimeout(w, 0); return () => watchers.delete(w); },
  async batch(ops) {
    for (const o of ops) {
      if (o.type === 'set') data[o.path] = o.merge && data[o.path] ? { ...data[o.path], ...enc(o.data) } : enc(o.data);
      else if (o.type === 'update') { if (data[o.path]) Object.assign(data[o.path], enc(o.data)); }
      else if (o.type === 'del') delete data[o.path];
    }
    save();
  },
  async upload(path, blob, onProg) {
    onProg && onProg(0.5);
    const url = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); });
    files[path] = url; onProg && onProg(1);
    return { url, path };
  },
  async removeFile(path) { delete files[path]; },
  reset() { data = {}; save(); },
  resetDemo() { data = mockSeed(); save(); }
};
window.__mockStore = S;
