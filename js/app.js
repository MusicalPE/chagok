// 차곡! 시작점: 로그인 확인 후 선생님 / 학부모 / 학생 화면으로 나눕니다.
import { $, esc, toast, DEFAULT_SETTINGS } from './util.js';

const params = new URLSearchParams(location.search);
const useMock = params.has('mock');
const SETUP = params.has('setup');
const CONN = (window.CHAGOK_CONFIG && window.CHAGOK_CONFIG.conn) || '';
// 잠금: 실제 앱은 config.locked, 시험 모드는 ?lock=1 일 때만
const LOCKED = useMock ? params.has('lock') : !!(window.CHAGOK_CONFIG && window.CHAGOK_CONFIG.locked);
let lockNote = '';
export let S = SETUP ? { mock: useMock, onAuth() {} } : (await import(useMock ? './store-mock.js' : './store-firebase.js')).S;
export const ctx = { user: null, role: null, roomId: '', room: null, settings: structuredClone(DEFAULT_SETTINGS), parent: null, member: null, unsubs: [] };

// 방 안의 기록은 모두 rooms/{방}/... 아래에 저장됩니다.
const P = (p) => `rooms/${ctx.roomId}/${p}`;
export const DB = {
  get: (p) => S.get(P(p)),
  set: (p, d, m) => S.set(P(p), d, m),
  update: (p, d) => S.update(P(p), d),
  del: (p) => S.del(P(p)),
  add: (c, d) => S.add(P(c), d),
  list: (c, o) => S.list(P(c), o),
  watch: (c, o, cb, e) => S.watch(P(c), o, cb, e),
  watchDoc: (p, cb, e) => S.watchDoc(P(p), cb, e),
  batch: (ops) => S.batch(ops.map((o) => ({ ...o, path: P(o.path) }))),
  upload: (p, b, prog) => S.upload(P(p), b, prog),
  removeFile: (full) => S.removeFile(full),
  newId: (c) => S.newId(P(c || 'x'))
};

export function keep(fn) { ctx.unsubs.push(fn); return fn; }
export function cleanup() { ctx.unsubs.forEach((f) => { try { f(); } catch (e) { /**/ } }); ctx.unsubs = []; }
export function mergeSettings(s) {
  const d = structuredClone(DEFAULT_SETTINGS);
  if (!s) return d;
  return { ...d, ...s, scope: { ...d.scope, ...(s.scope || {}) }, roster: s.roster || [] };
}
export const app = () => $('#app');
export const studentLink = { r: params.get('r'), b: params.get('b'), s: params.get('s'), k: params.get('k') };
const isStudentUrl = !!(studentLink.r && (studentLink.b || studentLink.s) && studentLink.k);
if (params.get('r') && !isStudentUrl) localStorage.setItem('chagok-parent-room', params.get('r'));

export function baseUrl() { return location.origin + location.pathname; }
export const mockQ = () => (S.mock ? '&mock=1' : '');
// 다른 선생님 파이어베이스에 연결된 반이면, 만드는 링크(QR)마다 연결 정보를 붙여요.
export const connQ = () => (CONN && !S.mock ? '&c=' + CONN : '');
function disconnect() { try { localStorage.removeItem('chagok-conn'); localStorage.removeItem('chagok-parent-room'); localStorage.removeItem('chagok-teacher-room'); } catch (e) { /**/ } location.href = baseUrl(); }

function landing(note = '') {
  cleanup();
  if (!note && lockNote) note = lockNote;
  document.body.className = 'landing-body';
  app().innerHTML = `<main class="landing">
    <img class="land-logo" src="img/logo-vertical.png" alt="차곡!">
    <p class="land-sub">우리 반 이야기가 차곡차곡 쌓이는 곳</p>
    ${note ? `<p class="note">${esc(note)}</p>` : ''}
    ${LOCKED ? `<p class="${note ? 'muted small' : 'note'}" id="lockNote">지금은 준비 중이라 만든 선생님만 들어갈 수 있어요.</p>
    <a class="btn big" id="demoBtn" href="${baseUrl()}?mock=1&as=teacher">체험판 둘러보기</a>
    <button class="link-btn" id="gBtn">선생님 로그인</button>
    <p class="muted small">체험판은 이 기기 안에서만 움직이는 연습용 화면이에요.<br>올린 내용은 이 브라우저에만 남고 다른 사람에게는 보이지 않아요.</p>` : `
    <button class="btn primary big" id="gBtn">구글 계정으로 시작하기</button>
    <p class="muted small">선생님과 학부모님은 구글 계정으로 들어와요.<br>학생은 선생님이 보여 주는 QR을 찍어서 들어와요.</p>
    ${!S.mock && !localStorage.getItem('chagok-parent-room') ? `<p class="land-links"><a class="link-btn" id="demoBtn" href="${baseUrl()}?mock=1&as=teacher">처음 오셨나요? 체험판 둘러보기</a>${CONN ? '' : `<a class="btn yellow setup-cta" id="setupLink" href="${baseUrl()}?setup=1"><span>다른 반 선생님이신가요?</span><b>우리 반 차곡! 만들기</b></a>`}</p>` : ''}`}
    ${CONN && !S.mock ? `<p class="muted small conn-line">연결된 반: ${esc(window.CHAGOK_CONFIG.firebase.projectId)} · <a href="#" id="disconnect">연결 끊기</a></p>` : ''}
    <p class="credit">차곡! 1.2.3 · 만든 사람 음악적체육인</p>
    ${S.mock ? `<p class="mockbar">시험 모드 · <a href="?mock=1&as=teacher">선생님</a> · <a href="?mock=1&r=demo-room&b=b-bean&k=demo-key">학생</a> · <a href="?mock=1&as=parent1&r=demo-room">학부모</a> · <a href="#" id="mockReset">시험 자료 처음으로</a></p>` : ''}
  </main>`;
  const dc = $('#disconnect'); if (dc) dc.onclick = (e) => { e.preventDefault(); if (confirm('이 기기에서 이 반 연결을 끊을까요? 기록은 지워지지 않아요.')) disconnect(); };
  const mr = $('#mockReset'); if (mr) mr.onclick = (e) => { e.preventDefault(); S.resetDemo(); try { localStorage.removeItem('chagok-teacher-room'); } catch (x) { /**/ } toast('시험 자료를 처음 상태로 돌렸어요'); };
  $('#gBtn').onclick = async () => {
    try { await S.google(); } catch (e) {
      console.error(e);
      const code = (e && e.code) || '';
      if (code.includes('unauthorized-domain')) landing(`파이어베이스 Authentication → 설정 → 승인된 도메인에 ${location.host} 를 추가해 주세요.`);
      else if (code.includes('operation-not-allowed') || code.includes('configuration-not-found')) landing('파이어베이스 Authentication → 로그인 방법에서 Google을 켜 주세요.');
      else if (code.includes('api-key') || code.includes('invalid-api-key')) landing('연결 정보가 맞지 않아요. 설치 도우미에서 firebaseConfig를 다시 붙여 넣어 주세요.');
      else if (!code.includes('popup-closed') && !code.includes('cancelled-popup')) toast('로그인하지 못했어요. 다시 해 주세요.');
    }
  };
}

async function isTeacher(u) {
  if (S.mock) return u.uid === 'teacher1';
  try { await S.set('admin/teacher', { email: u.email, at: new Date() }, true); return true; } catch (e) { return false; }
}

let authSeq = 0;
if (!SETUP) S.onAuth(async (u) => {
  const my = ++authSeq; const stale = () => my !== authSeq;
  ctx.user = u; cleanup();
  if (!u) {
    if (isStudentUrl && LOCKED) { landing('아직 문을 열지 않은 반이에요. 선생님께 여쭤봐 주세요.'); return; }
    if (isStudentUrl) { try { await S.anon(); } catch (e) { landing('학생 입장에 실패했어요. 잠시 뒤 다시 QR을 찍어 주세요.'); } return; }
    landing(); return;
  }
  lockNote = '';
  if (u.anon) {
    if (LOCKED) { await S.signOut(); return; }
    if (isStudentUrl) { ctx.roomId = studentLink.r; const m = await import('./student.js'); if (stale()) return; return m.startStudent(); }
    await S.signOut(); return;
  }
  if (isStudentUrl) {
    landing('이 주소는 학생용 QR 주소예요. 학생 태블릿에서 열어 주세요.');
    $('#gBtn').textContent = '처음 화면으로'; $('#gBtn').onclick = () => { location.href = baseUrl() + (S.mock ? '?mock=1' : ''); };
    return;
  }
  app().innerHTML = '<div class="loading">불러오는 중…</div>';
  const teacher = await isTeacher(u); if (stale()) return;
  if (teacher) { ctx.role = 'teacher'; const m = await import('./teacher.js'); if (stale()) return; return m.startTeacher(); }
  if (LOCKED) { lockNote = '이 계정으로는 들어올 수 없어요. 지금은 만든 선생님만 쓸 수 있어요.'; await S.signOut(); return; }
  ctx.role = 'parent';
  ctx.roomId = localStorage.getItem('chagok-parent-room') || '';
  if (!ctx.roomId) {
    if (!CONN) {
      // 반 링크 없이 로그인한 사람: 처음 온 선생님일 수 있으니 로그아웃하고 길을 알려 줘요.
      lockNote = '어느 반인지 알 수 없어서 로그인을 멈췄어요. 학부모님은 선생님이 보내 주신 안내 QR(주소)로 다시 들어와 주세요. 차곡!을 처음 쓰시는 선생님은 아래 노란 단추로 우리 반을 먼저 만들어 주세요.';
      await S.signOut(); return;
    }
    landing(`선생님이 보내 주신 안내 QR(주소)로 들어와 주세요. 이 반을 만든 선생님이라면, 파이어스토어 규칙에 지금 로그인한 이메일(${u.email || ''})이 들어 있는지, 게시를 눌렀는지 확인해 주세요.`);
    $('#gBtn').textContent = '다른 계정으로 로그인'; $('#gBtn').onclick = async () => { await S.signOut(); };
    return;
  }
  const m = await import('./parent.js'); if (stale()) return; return m.startParent();
});

export async function logout() { cleanup(); await S.signOut(); location.hash = ''; }

if (SETUP) import('./setup.js').then((m) => m.startSetup());

if ('serviceWorker' in navigator && !S.mock) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
