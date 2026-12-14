// 차곡! 공용 도구
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

export function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const DOW = ['일', '월', '화', '수', '목', '금', '토'];
export function toDate(v) {
  if (!v) return null;
  if (v instanceof Date) return v;
  if (typeof v === 'string') return new Date(v.length === 10 ? v + 'T00:00:00' : v);
  if (typeof v === 'number') return new Date(v);
  return null;
}
export function ymd(d = new Date()) {
  d = toDate(d);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function fmtDay(v) {
  const d = toDate(v); if (!d) return '';
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${DOW[d.getDay()]})`;
}
export function fmtShort(v) {
  const d = toDate(v); if (!d) return '';
  return `${d.getMonth() + 1}월 ${d.getDate()}일`;
}
export function fmtTime(v) {
  const d = toDate(v); if (!d) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
export function fmtWhen(v) {
  const d = toDate(v); if (!d) return '';
  const today = ymd(new Date());
  return ymd(d) === today ? `오늘 ${fmtTime(d)}` : `${fmtShort(d)} ${fmtTime(d)}`;
}
export function monthKey(v) { const d = toDate(v); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; }
export function monthLabel(key) { const [y, m] = key.split('-'); return `${y}년 ${Number(m)}월`; }

export function rid(n = 6) {
  const a = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  let s = ''; const arr = crypto.getRandomValues(new Uint8Array(n));
  for (const x of arr) s += a[x % a.length];
  return s;
}

// 소통 시간
export function hhmmToMin(s) { const [h, m] = String(s || '0:0').split(':').map(Number); return h * 60 + (m || 0); }
export function minToHHMM(n) { return `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`; }
export function hoursOf(st) {
  return { start: st?.startMin ?? 510, end: st?.endMin ?? 990, weekend: st?.weekendScheduleOnly !== false, vacation: !!st?.vacation };
}
export function inHours(d, st) {
  const h = hoursOf(st); d = d || new Date();
  const day = d.getDay();
  if ((day === 0 || day === 6) && h.weekend) return false;
  const m = d.getHours() * 60 + d.getMinutes();
  return m >= h.start && m < h.end;
}
export function nextOpen(from, st) {
  const h = hoursOf(st);
  const d = new Date(from || new Date());
  for (let i = 0; i < 14; i++) {
    const c = new Date(d); c.setDate(d.getDate() + i);
    c.setHours(Math.floor(h.start / 60), h.start % 60, 0, 0);
    const day = c.getDay();
    if ((day === 0 || day === 6) && h.weekend) continue;
    if (c > from) return c;
  }
  return new Date(from.getTime() + 86400000);
}
export function remainText(st) {
  const h = hoursOf(st); const d = new Date();
  const left = h.end - (d.getHours() * 60 + d.getMinutes());
  if (left <= 0) return '';
  return left >= 60 ? `${Math.floor(left / 60)}시간 ${left % 60}분 남음` : `${left}분 남음`;
}

// 알림
export function toast(msg, ms = 2400) {
  let t = $('#toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.textContent = msg; t.classList.add('show');
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), ms);
}

// 창
export function openModal(html, { wide = false, onMount } = {}) {
  const back = document.createElement('div');
  back.className = 'modal-back';
  back.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">${html}</div>`;
  document.body.appendChild(back);
  const close = () => { back.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  back.addEventListener('click', (e) => { if (e.target === back) close(); });
  $$('[data-close]', back).forEach((b) => b.addEventListener('click', close));
  const m = back.firstElementChild;
  onMount && onMount(m, close);
  const f = m.querySelector('input,textarea,select'); if (f && !f.dataset.nofocus) f.focus();
  return close;
}
export function confirmBox(msg, okLabel = '확인') {
  return new Promise((res) => {
    openModal(`<h2 class="h">${esc(msg)}</h2><div class="row end"><button class="btn" data-close>취소</button><button class="btn primary" id="cfOk">${esc(okLabel)}</button></div>`, {
      onMount: (m, close) => {
        m.querySelector('[data-close]').addEventListener('click', () => res(false));
        m.querySelector('#cfOk').addEventListener('click', () => { close(); res(true); });
      }
    });
  });
}

// 그림 줄이기
export async function resizeImage(file, max = 2000, quality = 0.85) {
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) {
    bmp = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = URL.createObjectURL(file); });
  }
  const w = bmp.width, hgt = bmp.height; const r = Math.min(1, max / Math.max(w, hgt));
  const c = document.createElement('canvas'); c.width = Math.round(w * r); c.height = Math.round(hgt * r);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', quality));
  return { blob, w: c.width, h: c.height };
}
export function videoThumb(file) {
  return new Promise((ok) => {
    const v = document.createElement('video'); const url = URL.createObjectURL(file);
    let done = false; const fin = (b) => { if (done) return; done = true; URL.revokeObjectURL(url); ok(b); };
    setTimeout(() => fin(null), 5000);
    v.muted = true; v.playsInline = true; v.preload = 'metadata'; v.src = url;
    v.addEventListener('loadedmetadata', () => { try { v.currentTime = Math.min(0.5, (v.duration || 1) / 2); } catch (e) { fin(null); } });
    v.addEventListener('seeked', () => {
      try {
        const r = Math.min(1, 480 / Math.max(v.videoWidth, v.videoHeight));
        const c = document.createElement('canvas'); c.width = Math.round(v.videoWidth * r); c.height = Math.round(v.videoHeight * r);
        c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
        c.toBlob((b) => fin(b ? { blob: b, duration: v.duration } : null), 'image/jpeg', 0.8);
      } catch (e) { fin(null); }
    });
    v.addEventListener('error', () => fin(null));
  });
}
export function fmtDur(s) { if (!s && s !== 0) return ''; s = Math.round(s); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
export function fmtSize(b) { if (!b) return '0MB'; return b > 1e9 ? `${(b / 1e9).toFixed(1)}GB` : `${Math.max(0.1, b / 1e6).toFixed(1)}MB`; }

// QR (qrcode-generator 라이브러리)
export function qrSvg(text, size = 260) {
  if (!window.qrcode) return `<div class="qr-missing" style="width:${size}px;height:${size}px">QR</div>`;
  const q = window.qrcode(0, 'M'); q.addData(text); q.make();
  const n = q.getModuleCount(); const cell = size / (n + 8);
  let rects = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) rects += `<rect x="${(c + 4) * cell}" y="${(r + 4) * cell}" width="${cell + 0.3}" height="${cell + 0.3}"/>`;
  return `<svg class="qr" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="QR 코드"><rect width="${size}" height="${size}" fill="#fff"/><g fill="#2B2F2A">${rects}</g></svg>`;
}

export const SUBJECT_COLORS = { '체육': '#DCEEDF', '미술': '#FBE4D6', '과학': '#E3ECF6', '체험학습': '#ECE3F4', '자치': '#FDF0D2' };
export const TINTS = ['#C9D8C5', '#E8D5B5', '#B9CFE0', '#D9CFE6', '#F0D9A8', '#C6D9CF', '#E9C3A8', '#D6E5EC'];
export function tintFor(s) { let h = 0; for (const ch of String(s || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return TINTS[h % TINTS.length]; }

export const BG_PRESETS = [
  { key: 'cork', name: '코르크판', url: 'img/bg/cork.jpg' },
  { key: 'grid', name: '모눈종이', url: 'img/bg/grid.jpg' },
  { key: 'chalk', name: '칠판', url: 'img/bg/chalk.jpg' },
  { key: 'grass', name: '운동장 잔디', url: 'img/bg/grass.jpg' },
  { key: 'gym', name: '체육관 마루', url: 'img/bg/gym.jpg' },
  { key: 'sky', name: '하늘', url: 'img/bg/sky.jpg' },
  { key: 'paper', name: '흰 종이', url: '' }
];
export function bgUrl(board) {
  if (!board) return '';
  if (board.bgUrl) return board.bgUrl;
  const p = BG_PRESETS.find((x) => x.key === (board.bg || 'cork'));
  return p ? p.url : '';
}

export const PERMS = [
  { key: 'off', name: '꺼짐', desc: '학생은 들어올 수 없어요' },
  { key: 'view', name: '보기만', desc: '보드를 볼 수만 있어요' },
  { key: 'comment', name: '댓글까지', desc: '보고, 친구들 기록에 댓글을 달 수 있어요' },
  { key: 'post', name: '올리기까지', desc: '사진·영상·링크·글을 올리고, 자기가 올린 것만 고치거나 지울 수 있어요' }
];
export const permName = (k) => (PERMS.find((p) => p.key === k) || PERMS[0]).name;

export const SCOPE_ITEMS = [
  { key: 'notice', name: '알림장' },
  { key: 'boards', name: '수업 기록' },
  { key: 'album', name: '사진첩' },
  { key: 'chat', name: '쪽지·채팅' },
  { key: 'studentComments', name: '학생 댓글 보기' },
  { key: 'studentPosts', name: '학생이 쓴 글' },
  { key: 'video', name: '영상 보기' },
  { key: 'download', name: '원본 열기·저장' }
];
export const DEFAULT_SETTINGS = {
  className: '우리 반', year: new Date().getFullYear(), roster: [],
  startMin: 510, endMin: 990, weekendScheduleOnly: true, vacation: false,
  scope: { notice: true, boards: true, album: true, chat: true, studentComments: false, studentPosts: false, video: true, download: false },
  rangeMode: 'perBoard'
};

// 공개 대상 계산: 학부모가 볼 수 있는 기록에 붙는 표
export function pubToFor(board, post, settings) {
  if (!board || !board.pub || post.hidden) return [];
  if ((settings?.rangeMode || 'perBoard') === 'mine') return (post.tags || []).map((n) => 'c' + n);
  return ['all'];
}
